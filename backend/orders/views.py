import random
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, generics, permissions
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
from django.db import transaction
from django.db.models import F
from decimal import Decimal
from django.utils import timezone

from .models import Order, OrderItem
from .serializers import OrderSerializer, AdminOrderSerializer
from cart.models import Cart, CartItem
from accounts.models import Address
from products.models import Product, ProductDiscountUsage
from delivery.models import DeliveryAssignment, DeliveryAgent
from wallet.models import Wallet
from wallet.services import pay_via_wallet, process_wallet_credit
from notifications.services import (
    notify_admins,
    notify_assigned_delivery_partner,
    notify_available_delivery_partners,
    notify_user,
)


# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────

def generate_otp():
    return str(random.randint(1000, 9999))


# ─────────────────────────────────────────────────────────────────────────────
# Customer: list & create orders
# ─────────────────────────────────────────────────────────────────────────────

class OrderCreateListView(APIView):
    permission_classes = [IsAuthenticated] 

    def get(self, request):
        orders = (
            Order.objects.filter(user=request.user)
            .prefetch_related('items__product')
            .order_by('-created_at')
        ) 
        serializer = OrderSerializer(orders, many=True) 
        return Response(serializer.data, status=status.HTTP_200_OK) 

    def post(self, request):
        from .services import CheckoutError, create_order_from_checkout

        try:
            order = create_order_from_checkout(request.user, request.data)
        except CheckoutError as exc:
            return Response({'error': exc.detail}, status=exc.status_code)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        serializer = OrderSerializer(order, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class CheckoutQuoteView(APIView):
    """
    Returns dynamic financial breakdown including distance-based delivery charges,
    base delivery charges, taxes, discounts, and wallet deductions before order placement.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from .services import CheckoutError, calculate_checkout_quote
        try:
            quote = calculate_checkout_quote(request.user, request.data, lock=False)
            return Response({
                'subtotal': float(quote['subtotal']),
                'discount_amount': float(quote['discount_amount']),
                'taxable_amount': float(quote['taxable_amount']),
                'total_gst_amount': float(quote['total_gst_amount']),
                'cgst_amount': float(quote['cgst_amount']),
                'sgst_amount': float(quote['sgst_amount']),
                'base_delivery_charge': float(quote['base_delivery_charge']),
                'distance_delivery_charge': float(quote['distance_delivery_charge']),
                'slot_delivery_charge': float(quote.get('slot_delivery_charge', 0.0)),
                'delivery_slot_title': quote.get('delivery_slot_title'),
                'delivery_fee': float(quote['delivery_fee']),
                'delivery_distance_km': float(quote['delivery_distance_km']) if quote.get('delivery_distance_km') is not None else None,
                'free_delivery_radius_km': float(quote['free_delivery_radius_km']) if quote.get('free_delivery_radius_km') is not None else 5.0,
                'is_within_free_radius': quote.get('is_within_free_radius', True),
                'shop_latitude': float(quote['shop_latitude']) if quote.get('shop_latitude') is not None else 11.4293175,
                'shop_longitude': float(quote['shop_longitude']) if quote.get('shop_longitude') is not None else 75.7572085,
                'total': float(quote['total']),
                'wallet_amount_used': float(quote['wallet_amount_used']),
                'remaining_payment_amount': float(quote['remaining_payment_amount']),
            }, status=status.HTTP_200_OK)
        except CheckoutError as exc:
            return Response({'error': exc.detail}, status=exc.status_code)
        except Exception as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)


# ─────────────────────────────────────────────────────────────────────────────
# Customer: order detail
# ─────────────────────────────────────────────────────────────────────────────

class OrderDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        order = get_object_or_404(
            Order.objects.prefetch_related('items__product'),
            id=pk,
            user=request.user
        )
        serializer = OrderSerializer(order)
        return Response(serializer.data, status=status.HTTP_200_OK)




class CustomerOrderCancelView(APIView):
    """Allow a customer to cancel only before a delivery partner starts packing."""
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        order = get_object_or_404(
            Order.objects.select_for_update().prefetch_related('items__product'),
            id=pk,
            user=request.user,
        )
        from .services import cancel_order_by_customer
        ok, refund_amount, msg = cancel_order_by_customer(order, request.user)
        if not ok:
            return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response(OrderSerializer(order, context={'request': request}).data, status=status.HTTP_200_OK)


# ─────────────────────────────────────────────────────────────────────────────
# Admin: list all orders
# ─────────────────────────────────────────────────────────────────────────────

class AdminOrderListView(generics.ListAPIView):
    permission_classes = [permissions.IsAdminUser]
    serializer_class = AdminOrderSerializer

    def get_queryset(self):
        qs = (
            Order.objects.select_related('user', 'shipping_address')
            .prefetch_related('items__product')
            .order_by('-created_at')
        )
        channel = self.request.query_params.get('order_type') or self.request.query_params.get('channel')
        if channel and channel.upper() in ('ONLINE', 'OFFLINE'):
            qs = qs.filter(order_type=channel.upper())
        return qs


# ─────────────────────────────────────────────────────────────────────────────
# Admin: Create Offline Shop Invoice / POS Order
# ─────────────────────────────────────────────────────────────────────────────

class AdminOfflineOrderCreateView(APIView):
    """
    Creates an offline shop billing invoice / order.
    Allowed even if products are out of stock.
    Deducts stock based on quantity * unit_multiplier.
    """
    permission_classes = [permissions.IsAdminUser]

    def post(self, request):
        data = request.data
        items_data = data.get('items', [])
        if not items_data:
            return Response({'detail': 'No items provided for the bill.'}, status=status.HTTP_400_BAD_REQUEST)

        customer_name = str(data.get('customer_name') or 'Walk-in Customer').strip()
        customer_phone = str(data.get('customer_phone') or '').strip()
        payment_method = str(data.get('payment_method') or 'CASH').upper()
        if payment_method not in dict(Order.PAYMENT_METHOD_CHOICES):
            payment_method = 'CASH'

        try:
            discount_amount = Decimal(str(data.get('discount_amount') or '0.00')).quantize(Decimal('0.01'))
        except Exception:
            discount_amount = Decimal('0.00')

        from products.models import calculate_unit_multiplier

        with transaction.atomic():
            subtotal = Decimal('0.00')
            taxable_amount = Decimal('0.00')
            total_gst_amount = Decimal('0.00')
            cgst_amount = Decimal('0.00')
            sgst_amount = Decimal('0.00')

            order_items_to_create = []
            stock_updates = []

            for item_info in items_data:
                product_id = item_info.get('product_id') or item_info.get('id')
                is_custom = product_id == 'custom' or bool(item_info.get('is_custom'))

                if is_custom:
                    from products.models import Category
                    cat = Category.objects.first()
                    custom_name = str(item_info.get('name') or item_info.get('variant_weight') or 'Custom Item').strip()
                    product, _ = Product.objects.get_or_create(
                        slug='custom-offline-counter-item',
                        defaults={
                            'name': custom_name,
                            'price': Decimal('0.00'),
                            'stock': Decimal('999999'),
                            'stock_unit': 'pcs',
                            'category': cat,
                            'is_active': False
                        }
                    )
                    variant_weight = '' if product.name == custom_name else custom_name
                    multiplier = Decimal('0.0000')
                else:
                    if not product_id:
                        return Response({'detail': 'Product ID is missing on an item.'}, status=status.HTTP_400_BAD_REQUEST)
                    try:
                        product = Product.objects.get(pk=product_id)
                    except Product.DoesNotExist:
                        return Response({'detail': f'Product {product_id} not found.'}, status=status.HTTP_404_NOT_FOUND)
                    variant_weight = str(item_info.get('variant_weight') or product.weight or '').strip()

                # Quantity (number of packets/units of this variant/weight)
                try:
                    quantity = int(item_info.get('quantity', 1))
                    if quantity <= 0:
                        quantity = 1
                except (ValueError, TypeError):
                    quantity = 1

                # Unit multiplier: how much product.stock is deducted per 1 unit of quantity
                if not is_custom:
                    mult_val = item_info.get('unit_multiplier')
                    if mult_val is not None:
                        try:
                            multiplier = Decimal(str(mult_val))
                        except Exception:
                            multiplier = Decimal(str(calculate_unit_multiplier(variant_weight, product.stock_unit)))
                    else:
                        multiplier = Decimal(str(calculate_unit_multiplier(variant_weight, product.stock_unit)))

                # Price at purchase
                if item_info.get('price') is not None:
                    try:
                        unit_price = Decimal(str(item_info['price'])).quantize(Decimal('0.01'))
                    except Exception:
                        unit_price = product.discount_price if product.discount_price else product.price
                else:
                    unit_price = product.discount_price if product.discount_price else product.price

                line_total = (unit_price * quantity).quantize(Decimal('0.01'))
                subtotal += line_total

                # GST rate (from payload or product)
                item_gst_rate = item_info.get('gst_rate')
                if item_gst_rate is not None:
                    try:
                        gst_rate = Decimal(str(item_gst_rate))
                    except Exception:
                        gst_rate = Decimal(str(product.gst_rate or '0.00'))
                else:
                    gst_rate = Decimal(str(product.gst_rate or '0.00'))

                # Stock countdown (allows negative stock even if product is out of stock)
                if not is_custom:
                    deduct_amount = Decimal(str(quantity)) * multiplier
                    stock_updates.append((product.pk, deduct_amount))

                order_items_to_create.append(OrderItem(
                    product=product,
                    variant_weight=variant_weight,
                    unit_multiplier=multiplier,
                    quantity=quantity,
                    price_at_purchase=unit_price,
                    gst_rate=gst_rate,
                ))

            # Apply discount and calculate dynamic GST breakdown
            if discount_amount > subtotal:
                discount_amount = subtotal
            taxable_amount = (subtotal - discount_amount).quantize(Decimal('0.01'))
            discount_ratio = (taxable_amount / subtotal) if subtotal > Decimal('0.00') else Decimal('1.00')

            total_gst_amount = Decimal('0.00')
            for item in order_items_to_create:
                item_line = (item.price_at_purchase * item.quantity).quantize(Decimal('0.01'))
                discounted_line = item_line * discount_ratio
                tax_for_item = (discounted_line * item.gst_rate / Decimal('100.00')).quantize(Decimal('0.01'))
                total_gst_amount += tax_for_item

            cgst_amount = (total_gst_amount / Decimal('2.00')).quantize(Decimal('0.01'))
            sgst_amount = total_gst_amount - cgst_amount
            total = (taxable_amount + total_gst_amount).quantize(Decimal('0.01'))

            # Create Order
            order = Order.objects.create(
                order_type='OFFLINE',
                user=request.user,
                offline_customer_name=customer_name,
                offline_customer_phone=customer_phone,
                status='DELIVERED',
                subtotal=subtotal,
                discount_amount=discount_amount,
                taxable_amount=taxable_amount,
                tax=total_gst_amount,
                cgst_amount=cgst_amount,
                sgst_amount=sgst_amount,
                base_delivery_charge=Decimal('0.00'),
                distance_delivery_charge=Decimal('0.00'),
                delivery_fee=Decimal('0.00'),
                total=total,
                payment_method=payment_method,
                is_paid=True,
                delivery_address='Offline Store Counter',
                delivery_slot='In-Store Walk-in',
            )

            # Bulk create items
            for item in order_items_to_create:
                item.order = order
            OrderItem.objects.bulk_create(order_items_to_create)

            # Deduct stock (even when out of stock)
            for prod_pk, deduct_amount in stock_updates:
                Product.objects.filter(pk=prod_pk).update(stock=F('stock') - deduct_amount)

        serializer = AdminOrderSerializer(order)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


# ─────────────────────────────────────────────────────────────────────────────
# Admin: status updates (PLACED → CONFIRMED / CANCELLED)
# Auto-refunds cancelled orders to wallet.
# ─────────────────────────────────────────────────────────────────────────────

class AdminOrderStatusUpdateView(generics.UpdateAPIView):
    permission_classes = [permissions.IsAdminUser]
    queryset = Order.objects.all()
    serializer_class = AdminOrderSerializer

    def patch(self, request, *args, **kwargs):
        order = self.get_object()
        new_status = request.data.get('status')
        refund_amount = Decimal('0.00')

        ADMIN_ALLOWED = {'CONFIRMED', 'CANCELLED'}
        if new_status not in ADMIN_ALLOWED:
            return Response(
                {'detail': f'Admin can only set status to CONFIRMED or CANCELLED. Got: {new_status}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status == 'CONFIRMED' and order.status != 'PLACED':
            return Response(
                {'detail': f'Order is already {order.status}. Only PLACED orders can be confirmed.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status == 'CANCELLED':
            from .services import cancel_order_by_admin_or_system
            ok, refund_amount, msg = cancel_order_by_admin_or_system(order)
            if not ok:
                return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)
            serializer = AdminOrderSerializer(order)
            return Response(serializer.data, status=status.HTTP_200_OK)

        if new_status == 'CONFIRMED':
            with transaction.atomic():
                order.delivery_otp = generate_otp()
                order.status = 'CONFIRMED'
                order.save(update_fields=['status', 'delivery_otp'])

            transaction.on_commit(lambda: (
                notify_user(order.user, 'Order Confirmed', f'Your order #{str(order.id)[:8]} has been confirmed.', 'ORDER', order),
                notify_available_delivery_partners(order, 'New Order Available', f'Order #{str(order.id)[:8]} is ready to be claimed.', 'ORDER'),
            ))
            serializer = AdminOrderSerializer(order)
            return Response(serializer.data, status=status.HTTP_200_OK)


# ─────────────────────────────────────────────────────────────────────────────
# Delivery: claim a CONFIRMED order → sets status to PACKING
# ─────────────────────────────────────────────────────────────────────────────

class DeliveryClaimOrderView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            agent = DeliveryAgent.objects.get(user=request.user)
        except DeliveryAgent.DoesNotExist:
            return Response({'detail': 'Not registered as a delivery partner.'}, status=status.HTTP_403_FORBIDDEN)

        if not agent.is_approved:
            return Response({'detail': 'Account pending admin approval.'}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            order = get_object_or_404(
                Order.objects.select_for_update(),
                id=pk,
                status='CONFIRMED'
            )

            assignment, _ = DeliveryAssignment.objects.get_or_create(order=order)
            assignment.agent = agent
            assignment.pickup_time = timezone.now()
            assignment.save()

            order.status = 'PACKING'
            order.save(update_fields=['status'])

        transaction.on_commit(lambda: (
            notify_user(order.user, 'Order Packed', f'Your order #{str(order.id)[:8]} is being packed.', 'ORDER', order),
            notify_user(request.user, 'New Order Assigned', f'You have been assigned order #{str(order.id)[:8]}.', 'ORDER', order),
        ))

        serializer = OrderSerializer(order)
        return Response(serializer.data, status=status.HTTP_200_OK)


# ─────────────────────────────────────────────────────────────────────────────
# Delivery: advance status
# ─────────────────────────────────────────────────────────────────────────────

class DeliveryStatusUpdateView(APIView):
    permission_classes = [IsAuthenticated]

    DELIVERY_TRANSITIONS = {
        'PACKING': 'OUT_FOR_DELIVERY',
    }

    def patch(self, request, pk):
        order = get_object_or_404(Order, id=pk)
        new_status = request.data.get('status')

        allowed_next = self.DELIVERY_TRANSITIONS.get(order.status)
        if new_status != allowed_next:
            return Response(
                {'detail': f'From {order.status}, you can only move to {allowed_next}. Got: {new_status}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        order.status = new_status
        order.save(update_fields=['status'])
        notification = {
            'OUT_FOR_DELIVERY': ('Out for Delivery', f'Order #{str(order.id)[:8]} is out for delivery.'),
            'DELIVERED': ('Order Delivered', f'Order #{str(order.id)[:8]} has been delivered.'),
        }.get(new_status)
        if notification:
            transaction.on_commit(lambda: notify_user(order.user, notification[0], notification[1], 'DELIVERY', order))
        serializer = OrderSerializer(order)
        return Response(serializer.data, status=status.HTTP_200_OK)


# ─────────────────────────────────────────────────────────────────────────────
# Delivery: verify OTP → marks order DELIVERED
# ─────────────────────────────────────────────────────────────────────────────

class DeliveryVerifyOTPView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        order = get_object_or_404(Order, id=pk)

        if order.status != 'OUT_FOR_DELIVERY':
            return Response(
                {'detail': 'Order must be OUT_FOR_DELIVERY before OTP can be verified.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        submitted_otp = str(request.data.get('otp', '')).strip()
        if not submitted_otp:
            return Response({'detail': 'OTP is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if submitted_otp != str(order.delivery_otp):
            return Response({'detail': 'Incorrect OTP. Please ask the customer again.'}, status=status.HTTP_400_BAD_REQUEST)

        order.status = 'DELIVERED'
        order.delivery_otp = None
        order.save(update_fields=['status', 'delivery_otp'])
        transaction.on_commit(lambda: notify_user(
            order.user, 'Order Delivered', f'Order #{str(order.id)[:8]} has been delivered.', 'DELIVERY', order
        ))

        serializer = OrderSerializer(order)
        return Response(serializer.data, status=status.HTTP_200_OK)


# ─────────────────────────────────────────────────────────────────────────────
# Delivery: list orders relevant to this agent
# ─────────────────────────────────────────────────────────────────────────────

class DeliveryOrderListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        try:
            agent = DeliveryAgent.objects.get(user=request.user)
        except DeliveryAgent.DoesNotExist:
            return Response({'detail': 'Not registered as a delivery partner.'}, status=status.HTTP_403_FORBIDDEN)

        if not agent.is_approved:
            return Response({'detail': 'Your account is pending admin approval.'}, status=status.HTTP_403_FORBIDDEN)

        all_orders = Order.objects.prefetch_related('items__product').select_related('user', 'shipping_address', 'delivery_details__agent')

        available = all_orders.filter(
            status__in=['CONFIRMED', 'PACKING'],
            delivery_details__agent__isnull=True
        )

        my_active = all_orders.filter(
            status__in=['PACKING', 'OUT_FOR_DELIVERY'],
            delivery_details__agent=agent
        )

        my_completed = all_orders.filter(
            status='DELIVERED',
            delivery_details__agent=agent
        )

        my_cancelled = all_orders.filter(
            status='CANCELLED',
            delivery_details__agent=agent
        ).order_by('-created_at')

        return Response({
            'available_orders': OrderSerializer(available, many=True, context={'request': request}).data,
            'my_active_orders': OrderSerializer(my_active, many=True, context={'request': request}).data,
            'my_completed_orders': OrderSerializer(my_completed, many=True, context={'request': request}).data,
            'my_cancelled_orders': OrderSerializer(my_cancelled, many=True, context={'request': request}).data,
        }, status=status.HTTP_200_OK)