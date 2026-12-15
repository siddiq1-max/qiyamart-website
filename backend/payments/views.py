import json
from decimal import Decimal
from urllib.parse import urlencode

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.http import HttpResponseRedirect
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, AllowAny

from orders.services import CheckoutError, calculate_checkout_quote, create_order_from_checkout, resolve_delivery_address
from wallet.services import process_wallet_credit
from .models import Payment, PaymentIntent
from .cashfree import (
    CashfreeError,
    create_cashfree_order,
    get_cashfree_order,
    get_cashfree_order_payments,
    verify_cashfree_webhook_signature,
    clean_indian_phone,
)
from .payu import PayUError, create_hosted_payment, verify_payment


def _frontend_result_url(status_value, reference_id, order_id=None, purpose=None):
    params = {'status': status_value, 'reference_id': reference_id}
    if order_id:
        params['order_id'] = str(order_id)
    if purpose:
        params['purpose'] = purpose
    base_url = getattr(settings, 'CASHFREE_FRONTEND_RESULT_URL', None) or getattr(settings, 'PAYU_FRONTEND_RESULT_URL', 'https://qiyammart.com/payment-result')
    return f'{base_url}?{urlencode(params)}'


def _new_reference(prefix):
    import uuid
    return f'{prefix}_{uuid.uuid4().hex[:32]}'[:45]


def fulfill_successful_payment_intent(
    intent,
    provider_payment_id=None,
    provider_status='SUCCESS',
    payment_mode=None,
    bank_reference=None,
    raw_response=None,
    gateway='CASHFREE',
):
    """
    Safely and idempotently fulfills a paid PaymentIntent:
    - Credits wallet for WALLET_TOPUP
    - Creates order and records Payment for ORDER
    - Falls back to wallet credit if order creation encounters a fulfillment error
    """
    with transaction.atomic():
        intent = PaymentIntent.objects.select_for_update().get(pk=intent.pk)
        if intent.status == 'SUCCESS':
            return intent, intent.metadata.get('order_id')

        try:
            if intent.purpose == 'WALLET_TOPUP':
                process_wallet_credit(
                    user=intent.user,
                    amount=intent.amount,
                    transaction_type='TOPUP',
                    description=f'Wallet Top-Up via {gateway} ({provider_payment_id or intent.reference_id})',
                )
            else:
                checkout = intent.metadata.get('checkout', {})
                order_data = {
                    **checkout,
                    'payment_method': gateway,
                    'is_paid': True,
                    'forced_wallet_amount': checkout.get('wallet_amount_used', '0.00'),
                }
                order = create_order_from_checkout(intent.user, order_data, is_paid_override=True)
                if order.remaining_payment_amount != intent.amount:
                    raise CheckoutError('Order total changed while payment was processing.')

                Payment.objects.update_or_create(
                    order=order,
                    defaults={
                        'gateway': gateway,
                        'transaction_id': intent.reference_id,
                        'amount': intent.amount,
                        'status': 'SUCCESS',
                        'provider_payment_id': provider_payment_id,
                        'payment_mode': payment_mode,
                        'bank_reference': bank_reference,
                        'raw_response': raw_response or {},
                    },
                )
                intent.metadata = {**intent.metadata, 'order_id': str(order.id)}

            intent.status = 'SUCCESS'
            intent.provider_payment_id = provider_payment_id
            intent.provider_status = provider_status
            intent.raw_response = raw_response or {}
            intent.save(update_fields=['status', 'provider_payment_id', 'provider_status', 'raw_response', 'metadata', 'updated_at'])
            return intent, intent.metadata.get('order_id')

        except Exception as exc:
            # Fallback refund to wallet so customer never loses charged funds
            if intent.purpose == 'ORDER' and intent.amount > 0:
                try:
                    process_wallet_credit(
                        user=intent.user,
                        amount=intent.amount,
                        transaction_type='REFUND',
                        description=f'{gateway} payment fallback refund ({intent.reference_id})',
                    )
                except Exception:
                    pass
            intent.status = 'FAILED'
            intent.provider_status = 'FULFILLMENT_FAILED'
            intent.raw_response = {**(intent.raw_response or {}), 'fulfillment_error': str(exc)}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            raise


# ═════════════════════════════════════════════════════════════════════════════
# CASHFREE PAYMENT GATEWAY INTEGRATION
# ═════════════════════════════════════════════════════════════════════════════

class CashfreeOrderInitiateView(APIView):
    """
    Creates a Cashfree PG order for checkout and returns a `payment_session_id`
    for the frontend Web SDK.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        data = request.data.copy()
        data['payment_method'] = 'CASHFREE'
        data['is_paid'] = False

        try:
            delivery_address, address = resolve_delivery_address(request.user, data)
            if not address:
                raise CheckoutError('A saved delivery address is required for online payment.')
            quote = calculate_checkout_quote(request.user, data, lock=False)
            amount = quote['remaining_payment_amount']
            if amount <= 0:
                raise CheckoutError('No online payment is required for this order.')
        except CheckoutError as exc:
            return Response({'detail': exc.detail}, status=exc.status_code)

        reference_id = _new_reference('QMORD')
        metadata = {
            'checkout': {
                'shipping_address': str(data.get('shipping_address') or ''),
                'delivery_address': delivery_address,
                'delivery_slot': data.get('delivery_slot', 'Instant (10-15 mins)'),
                'use_wallet': bool(data.get('use_wallet', False)),
                'payment_method': 'CASHFREE',
                'discount_amount': str(data.get('discount_amount', '0.00')),
                'coupon_code': data.get('coupon_code', ''),
                'wallet_amount_used': str(quote['wallet_amount_used']),
            },
            'quoted_amount': str(amount),
        }
        intent = PaymentIntent.objects.create(
            user=request.user,
            purpose='ORDER',
            reference_id=reference_id,
            amount=amount,
            metadata=metadata,
        )

        customer_details = {
            'customer_id': str(request.user.id),
            'customer_phone': request.user.phone_number,
            'customer_email': (request.user.email or '').strip() or 'customer@qiyammart.com',
            'customer_name': f"{request.user.first_name or ''} {request.user.last_name or ''}".strip() or 'Qiyam Customer',
        }

        try:
            response = create_cashfree_order(
                reference_id=reference_id,
                amount=amount,
                customer_details=customer_details,
                order_note='Qiyam Mart Order',
            )
        except CashfreeError as exc:
            intent.status = 'FAILED'
            intent.provider_status = 'INITIATION_FAILED'
            intent.raw_response = {'error': str(exc)}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            return Response({'detail': str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        payment_session_id = response.get('payment_session_id')
        if not payment_session_id:
            intent.status = 'FAILED'
            intent.raw_response = response
            intent.save(update_fields=['status', 'raw_response', 'updated_at'])
            return Response({'detail': 'Cashfree did not return a payment_session_id.', 'provider_response': response}, status=status.HTTP_502_BAD_GATEWAY)

        intent.raw_response = response
        intent.save(update_fields=['raw_response', 'updated_at'])

        env_mode = 'production' if getattr(settings, 'CASHFREE_ENVIRONMENT', 'TEST').upper() in ('PROD', 'PRODUCTION') else 'sandbox'

        return Response({
            'payment_session_id': payment_session_id,
            'reference_id': reference_id,
            'amount': str(amount),
            'environment': env_mode,
            'cf_order_id': str(response.get('cf_order_id') or ''),
        }, status=status.HTTP_200_OK)


class CashfreeWalletTopUpInitiateView(APIView):
    """
    Creates a Cashfree PG order for wallet top-up and returns `payment_session_id`.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            amount = Decimal(str(request.data.get('amount', '0'))).quantize(Decimal('0.01'))
        except Exception:
            amount = Decimal('0.00')
        if amount <= 0:
            return Response({'detail': 'Please enter a valid top-up amount.'}, status=status.HTTP_400_BAD_REQUEST)

        reference_id = _new_reference('QMWAL')
        intent = PaymentIntent.objects.create(
            user=request.user,
            purpose='WALLET_TOPUP',
            reference_id=reference_id,
            amount=amount,
            metadata={'requested_amount': str(amount)},
        )

        customer_details = {
            'customer_id': str(request.user.id),
            'customer_phone': request.user.phone_number,
            'customer_email': (request.user.email or '').strip() or 'customer@qiyammart.com',
            'customer_name': f"{request.user.first_name or ''} {request.user.last_name or ''}".strip() or 'Qiyam Customer',
        }

        try:
            response = create_cashfree_order(
                reference_id=reference_id,
                amount=amount,
                customer_details=customer_details,
                order_note='Qiyam Mart Wallet Top-Up',
            )
        except CashfreeError as exc:
            intent.status = 'FAILED'
            intent.provider_status = 'INITIATION_FAILED'
            intent.raw_response = {'error': str(exc)}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            return Response({'detail': str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        payment_session_id = response.get('payment_session_id')
        if not payment_session_id:
            intent.status = 'FAILED'
            intent.raw_response = response
            intent.save(update_fields=['status', 'raw_response', 'updated_at'])
            return Response({'detail': 'Cashfree did not return a payment_session_id.'}, status=status.HTTP_502_BAD_GATEWAY)

        intent.raw_response = response
        intent.save(update_fields=['raw_response', 'updated_at'])

        env_mode = 'production' if getattr(settings, 'CASHFREE_ENVIRONMENT', 'TEST').upper() in ('PROD', 'PRODUCTION') else 'sandbox'

        return Response({
            'payment_session_id': payment_session_id,
            'reference_id': reference_id,
            'amount': str(amount),
            'environment': env_mode,
            'cf_order_id': str(response.get('cf_order_id') or ''),
        }, status=status.HTTP_200_OK)


class CashfreeReturnView(APIView):
    """
    Endpoint where Cashfree redirects the customer after completing or aborting payment:
    GET/POST /api/v1/payments/cashfree/return/?order_id={order_id}
    """
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return self._handle(request)

    def post(self, request):
        return self._handle(request)

    def _handle(self, request):
        order_id = (
            request.query_params.get('order_id')
            or request.data.get('order_id')
            or request.query_params.get('reference_id')
            or request.data.get('reference_id')
        )
        if not order_id:
            return HttpResponseRedirect(_frontend_result_url('failed', 'unknown'))

        intent = get_object_or_404(PaymentIntent, reference_id=order_id)
        if intent.status == 'SUCCESS':
            return HttpResponseRedirect(_frontend_result_url(
                'success',
                order_id,
                order_id=intent.metadata.get('order_id'),
                purpose=intent.purpose,
            ))

        # Check with Cashfree API
        try:
            cf_order = get_cashfree_order(order_id)
            payments = get_cashfree_order_payments(order_id)
        except CashfreeError as exc:
            intent.status = 'PENDING'
            intent.provider_status = 'LOOKUP_ERROR'
            intent.raw_response = {'error': str(exc)}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            return HttpResponseRedirect(_frontend_result_url('pending', order_id, purpose=intent.purpose))

        order_status = str(cf_order.get('order_status') or '').upper()
        successful_payment = next((p for p in payments if str(p.get('payment_status') or '').upper() == 'SUCCESS'), None)

        if order_status == 'PAID' or successful_payment:
            cf_payment_id = str((successful_payment or {}).get('cf_payment_id') or '')
            payment_mode = (successful_payment or {}).get('payment_group') or 'ONLINE'
            bank_ref = (successful_payment or {}).get('bank_reference') or ''

            try:
                fulfill_successful_payment_intent(
                    intent=intent,
                    provider_payment_id=cf_payment_id,
                    provider_status=order_status,
                    payment_mode=payment_mode,
                    bank_reference=bank_ref,
                    raw_response={'order': cf_order, 'payment': successful_payment},
                    gateway='CASHFREE',
                )
                return HttpResponseRedirect(_frontend_result_url(
                    'success',
                    order_id,
                    order_id=intent.metadata.get('order_id'),
                    purpose=intent.purpose,
                ))
            except Exception:
                return HttpResponseRedirect(_frontend_result_url('failed', order_id, purpose=intent.purpose))

        # Check for user cancellation or failure
        user_dropped = any(str(p.get('payment_status') or '').upper() in ('USER_DROPPED', 'CANCELLED') for p in payments)
        if user_dropped or order_status == 'CANCELLED':
            intent.status = 'CANCELLED'
            intent.provider_status = 'CANCELLED'
            intent.raw_response = {'order': cf_order, 'payments': payments}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            return HttpResponseRedirect(_frontend_result_url('cancelled', order_id, purpose=intent.purpose))

        if order_status in ('EXPIRED', 'TERMINATED'):
            intent.status = 'FAILED'
            intent.provider_status = order_status
            intent.raw_response = {'order': cf_order, 'payments': payments}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            return HttpResponseRedirect(_frontend_result_url('failed', order_id, purpose=intent.purpose))

        return HttpResponseRedirect(_frontend_result_url('pending', order_id, purpose=intent.purpose))


class CashfreeWebhookView(APIView):
    """
    Webhook handler for Cashfree PG events (e.g. PAYMENT_SUCCESS_WEBHOOK, ORDER_PAID):
    POST /api/v1/payments/cashfree/webhook/
    """
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        signature = request.headers.get('x-webhook-signature')
        timestamp = request.headers.get('x-webhook-timestamp')

        try:
            raw_body = request.body.decode('utf-8')
        except UnicodeDecodeError:
            raw_body = ''

        # Verify signature
        if signature and timestamp:
            is_valid = verify_cashfree_webhook_signature(signature, raw_body, timestamp)
            if not is_valid:
                return Response({'error': 'Invalid webhook signature.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payload = json.loads(raw_body) if raw_body else request.data
        except ValueError:
            return Response({'error': 'Invalid JSON.'}, status=status.HTTP_400_BAD_REQUEST)

        event_type = str(payload.get('type') or payload.get('event') or '').upper()
        data = payload.get('data') or {}
        order_info = data.get('order') or {}
        payment_info = data.get('payment') or {}

        order_id = order_info.get('order_id') or payload.get('order_id')
        if not order_id:
            return Response({'status': 'ignored', 'reason': 'Missing order_id'}, status=status.HTTP_200_OK)

        payment_status = str(payment_info.get('payment_status') or order_info.get('order_status') or '').upper()

        if event_type in ('PAYMENT_SUCCESS_WEBHOOK', 'ORDER_PAID') or payment_status == 'SUCCESS':
            intent = PaymentIntent.objects.filter(reference_id=order_id).first()
            if intent and intent.status != 'SUCCESS':
                cf_payment_id = str(payment_info.get('cf_payment_id') or '')
                payment_mode = payment_info.get('payment_group') or 'ONLINE'
                bank_ref = payment_info.get('bank_reference') or ''
                try:
                    fulfill_successful_payment_intent(
                        intent=intent,
                        provider_payment_id=cf_payment_id,
                        provider_status='SUCCESS',
                        payment_mode=payment_mode,
                        bank_reference=bank_ref,
                        raw_response=payload,
                        gateway='CASHFREE',
                    )
                except Exception:
                    pass

        return Response({'status': 'ok'}, status=status.HTTP_200_OK)


# ═════════════════════════════════════════════════════════════════════════════
# LEGACY PAYU COMPATIBILITY ENDPOINTS
# ═════════════════════════════════════════════════════════════════════════════

def _payu_callback_urls(reference_id):
    base = getattr(settings, 'PAYU_CALLBACK_BASE_URL', '').rstrip('/')
    return {
        'success': f'{base}/s/',
        'failure': f'{base}/f/',
        'cancel': f'{base}/c/',
    }


def _payu_billing_details(user, address):
    email = (user.email or '').strip()
    if not email:
        raise CheckoutError('Please add an email address to your profile before using online payment.')
    return {
        'firstName': (user.first_name or 'Qiyam').strip()[:100],
        'lastName': (user.last_name or '').strip()[:100],
        'phone': user.phone_number,
        'email': email,
        'address1': (address.house_name or address.street_address or address.road or 'Kozhikode')[:255],
        'city': (address.city or address.district or 'Kozhikode')[:100],
        'state': (address.state or 'Kerala')[:100],
        'country': (address.country or 'India')[:100],
        'zipCode': (address.pincode or '')[:20],
    }


class PayUOrderInitiateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        # Redirect to Cashfree initiation if PayU credentials not provided
        if not getattr(settings, 'PAYU_MERCHANT_KEY', None) or not getattr(settings, 'PAYU_MERCHANT_SECRET', None):
            return CashfreeOrderInitiateView().post(request)

        data = request.data.copy()
        data['payment_method'] = 'PAYU'
        data['is_paid'] = False

        try:
            delivery_address, address = resolve_delivery_address(request.user, data)
            if not address:
                raise CheckoutError('A saved delivery address is required for online payment.')
            quote = calculate_checkout_quote(request.user, data, lock=False)
            amount = quote['remaining_payment_amount']
            if amount <= 0:
                raise CheckoutError('No online payment is required for this order.')
            billing = _payu_billing_details(request.user, address)
        except CheckoutError as exc:
            return Response({'detail': exc.detail}, status=exc.status_code)

        reference_id = _new_reference('QMORD')
        metadata = {
            'checkout': {
                'shipping_address': str(data.get('shipping_address') or ''),
                'delivery_address': delivery_address,
                'delivery_slot': data.get('delivery_slot', 'Instant (10-15 mins)'),
                'use_wallet': bool(data.get('use_wallet', False)),
                'payment_method': 'PAYU',
                'discount_amount': str(data.get('discount_amount', '0.00')),
                'coupon_code': data.get('coupon_code', ''),
                'wallet_amount_used': str(quote['wallet_amount_used']),
            },
            'quoted_amount': str(amount),
        }
        intent = PaymentIntent.objects.create(
            user=request.user,
            purpose='ORDER',
            reference_id=reference_id,
            amount=amount,
            metadata=metadata,
        )

        try:
            response = create_hosted_payment(
                reference_id=reference_id,
                amount=amount,
                billing_details=billing,
                callback_urls=_payu_callback_urls(reference_id),
                product_info='Qiyam Mart Order',
            )
        except PayUError as exc:
            intent.status = 'FAILED'
            intent.provider_status = 'INITIATION_FAILED'
            intent.raw_response = {'error': str(exc)}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            return Response({'detail': str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        checkout_url = (response.get('result') or {}).get('checkoutUrl') or (response.get('result') or {}).get('redirectUrl')
        if not checkout_url:
            intent.status = 'FAILED'
            intent.raw_response = response
            intent.save(update_fields=['status', 'raw_response', 'updated_at'])
            return Response({'detail': 'PayU did not return a checkout URL.', 'provider_response': response}, status=status.HTTP_502_BAD_GATEWAY)

        intent.raw_response = response
        intent.save(update_fields=['raw_response', 'updated_at'])
        return Response({'checkout_url': checkout_url, 'reference_id': reference_id, 'amount': str(amount)}, status=status.HTTP_200_OK)


class PayUWalletTopUpInitiateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not getattr(settings, 'PAYU_MERCHANT_KEY', None) or not getattr(settings, 'PAYU_MERCHANT_SECRET', None):
            return CashfreeWalletTopUpInitiateView().post(request)

        try:
            amount = Decimal(str(request.data.get('amount', '0'))).quantize(Decimal('0.01'))
        except Exception:
            amount = Decimal('0.00')
        if amount <= 0:
            return Response({'detail': 'Invalid top-up amount.'}, status=status.HTTP_400_BAD_REQUEST)

        reference_id = _new_reference('QMWAL')
        intent = PaymentIntent.objects.create(
            user=request.user,
            purpose='WALLET_TOPUP',
            reference_id=reference_id,
            amount=amount,
            metadata={'requested_amount': str(amount)},
        )
        billing = {
            'firstName': (request.user.first_name or 'Qiyam').strip()[:100],
            'lastName': (request.user.last_name or '').strip()[:100],
            'phone': request.user.phone_number,
            'email': (request.user.email or '').strip(),
        }
        if not billing['email']:
            intent.status = 'FAILED'
            intent.raw_response = {'error': 'Email address required'}
            intent.save(update_fields=['status', 'raw_response', 'updated_at'])
            return Response({'detail': 'Please add an email address to your profile before topping up the wallet.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            response = create_hosted_payment(
                reference_id=reference_id,
                amount=amount,
                billing_details=billing,
                callback_urls=_payu_callback_urls(reference_id),
                product_info='Qiyam Mart Wallet Top-Up',
            )
        except PayUError as exc:
            intent.status = 'FAILED'
            intent.provider_status = 'INITIATION_FAILED'
            intent.raw_response = {'error': str(exc)}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            return Response({'detail': str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        checkout_url = (response.get('result') or {}).get('checkoutUrl') or (response.get('result') or {}).get('redirectUrl')
        if not checkout_url:
            intent.status = 'FAILED'
            intent.raw_response = response
            intent.save(update_fields=['status', 'raw_response', 'updated_at'])
            return Response({'detail': 'PayU did not return a checkout URL.'}, status=status.HTTP_502_BAD_GATEWAY)

        intent.raw_response = response
        intent.save(update_fields=['raw_response', 'updated_at'])
        return Response({'checkout_url': checkout_url, 'reference_id': reference_id, 'amount': str(amount)}, status=status.HTTP_200_OK)


class PayUCallbackView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, outcome):
        return self._handle(request, outcome)

    def post(self, request, outcome):
        return self._handle(request, outcome)

    def _handle(self, request, outcome):
        reference_id = (
            request.data.get('referenceId')
            or request.data.get('reference_id')
            or request.data.get('txnId')
            or request.query_params.get('reference_id')
            or request.query_params.get('referenceId')
            or request.query_params.get('txnId')
        )
        if not reference_id:
            return HttpResponseRedirect(_frontend_result_url('failed', 'unknown'))

        intent = get_object_or_404(PaymentIntent, reference_id=reference_id)
        if intent.status == 'SUCCESS':
            return HttpResponseRedirect(_frontend_result_url('success', reference_id, order_id=intent.metadata.get('order_id'), purpose=intent.purpose))
        if intent.status in {'FAILED', 'CANCELLED'} and intent.provider_status in {'FULFILLMENT_FAILED', 'failed', 'failure', 'cancelled'}:
            final = 'cancelled' if intent.status == 'CANCELLED' else ('pending' if intent.status == 'PENDING' else 'failed')
            return HttpResponseRedirect(_frontend_result_url(final, reference_id, purpose=intent.purpose))

        try:
            provider_response, result = verify_payment(reference_id)
        except PayUError as exc:
            intent.status = 'FAILED' if outcome in {'failure', 'cancel'} else 'PENDING'
            intent.provider_status = 'VERIFY_ERROR'
            intent.raw_response = {'error': str(exc)}
            intent.save(update_fields=['status', 'provider_status', 'raw_response', 'updated_at'])
            return HttpResponseRedirect(_frontend_result_url('failed', reference_id, purpose=intent.purpose))

        status_value = str(result.get('status') or '').lower()
        provider_payment_id = str(result.get('mihpayId') or result.get('paymentId') or '') or None
        provider_status = result.get('unmappedStatus') or status_value

        if status_value != 'success':
            intent.status = 'CANCELLED' if outcome == 'cancel' else ('FAILED' if status_value in {'failure', 'failed'} else 'PENDING')
            intent.provider_payment_id = provider_payment_id
            intent.provider_status = provider_status
            intent.raw_response = provider_response
            intent.save(update_fields=['status', 'provider_payment_id', 'provider_status', 'raw_response', 'updated_at'])
            final = 'cancelled' if intent.status == 'CANCELLED' else ('pending' if intent.status == 'PENDING' else 'failed')
            return HttpResponseRedirect(_frontend_result_url(final, reference_id, purpose=intent.purpose))

        try:
            fulfill_successful_payment_intent(
                intent=intent,
                provider_payment_id=provider_payment_id,
                provider_status=provider_status,
                payment_mode=result.get('mode') or result.get('paymentSource'),
                bank_reference=result.get('bankReferenceNumber'),
                raw_response=result,
                gateway='PAYU',
            )
            return HttpResponseRedirect(_frontend_result_url('success', reference_id, order_id=intent.metadata.get('order_id'), purpose=intent.purpose))
        except Exception:
            return HttpResponseRedirect(_frontend_result_url('failed', reference_id, purpose=intent.purpose))
