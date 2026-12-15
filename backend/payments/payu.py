import hashlib
import json
from datetime import datetime, timezone
from decimal import Decimal

import requests
from django.conf import settings


class PayUError(Exception):
    pass


def _require_credentials():
    if not settings.PAYU_MERCHANT_KEY or not settings.PAYU_MERCHANT_SECRET:
        raise PayUError('PayU merchant credentials are not configured.')


def _auth_headers(body_text, date_value=None, extra=None):
    _require_credentials()
    date_value = date_value or datetime.now(timezone.utc).strftime('%a, %d %b %Y %H:%M:%S GMT')
    signature_source = f'{body_text}|{date_value}|{settings.PAYU_MERCHANT_SECRET}'
    signature = hashlib.sha512(signature_source.encode('utf-8')).hexdigest()
    headers = {
        'Content-Type': 'application/json',
        'date': date_value,
        'authorization': (
            f'hmac username="{settings.PAYU_MERCHANT_KEY}", '
            f'algorithm="sha512", headers="date", signature="{signature}"'
        ),
    }
    if extra:
        headers.update(extra)
    return headers


def _post_json(url, body, extra_headers=None):
    body_text = json.dumps(body, separators=(',', ':'), ensure_ascii=False)
    headers = _auth_headers(body_text, extra=extra_headers)
    try:
        response = requests.post(url, data=body_text.encode('utf-8'), headers=headers, timeout=30)
    except requests.RequestException as exc:
        raise PayUError(f'PayU request failed: {exc}') from exc

    try:
        payload = response.json()
    except ValueError:
        raise PayUError(f'PayU returned an invalid response (HTTP {response.status_code}).')

    if not response.ok:
        message = (
            payload.get("message")
            or payload.get("msg")
            or payload.get("error")
            or payload.get("errorMessage")
        )

        if not message:
            message = json.dumps(payload, ensure_ascii=False)

        raise PayUError(
            f"PayU HTTP {response.status_code}: {message}"
        )
    return payload


def create_hosted_payment(*, reference_id, amount, billing_details, callback_urls, product_info='Qiyam Mart'):
    amount = Decimal(str(amount)).quantize(Decimal('0.01'))
    body = {
        'accountId': settings.PAYU_MERCHANT_KEY,
        'txnId': reference_id,
        'currency': 'INR',
        'paymentSource': 'WEB',
        'order': {
            'productInfo': product_info[:100],
            'paymentChargeSpecification': {
                'price': float(amount),
            },
        },
        'additionalInfo': {
            'txnFlow': 'nonseamless',
            'createOrder': True,
        },
        'callBackActions': {
            'successAction': callback_urls['success'],
            'failureAction': callback_urls['failure'],
            'cancelAction': callback_urls['cancel'],
        },
        'billingDetails': billing_details,
    }
    return _post_json(settings.PAYU_PAYMENT_URL, body)


def verify_payment(reference_id):
    body = {'txnId': [reference_id]}
    payload = _post_json(
        settings.PAYU_VERIFY_URL,
        body,
        extra_headers={'Info-Command': 'verify_payment'},
    )
    results = payload.get('result') or []
    result = results[0] if isinstance(results, list) and results else {}
    return payload, result
