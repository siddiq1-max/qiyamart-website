import base64
import hashlib
import hmac
import json
import re
from decimal import Decimal

import requests
from django.conf import settings


class CashfreeError(Exception):
    """Custom exception for Cashfree payment gateway errors."""
    pass


def _require_credentials():
    if not getattr(settings, 'CASHFREE_APP_ID', None) or not getattr(settings, 'CASHFREE_SECRET_KEY', None):
        raise CashfreeError('Cashfree credentials (CASHFREE_APP_ID, CASHFREE_SECRET_KEY) are not configured.')


def _auth_headers(extra_headers=None):
    _require_credentials()
    app_id = str(settings.CASHFREE_APP_ID).strip().strip('"').strip("'")
    secret_key = str(settings.CASHFREE_SECRET_KEY).strip().strip('"').strip("'")

    # Safety check: if app_id looks like a 40-char hex secret and secret_key looks like an ID, auto-correct
    if len(app_id) == 40 and len(secret_key) != 40 and secret_key.isalnum():
        app_id, secret_key = secret_key, app_id

    headers = {
        'Content-Type': 'application/json',
        'x-api-version': getattr(settings, 'CASHFREE_API_VERSION', '2023-08-01'),
        'x-client-id': app_id,
        'x-client-secret': secret_key,
    }
    if extra_headers:
        headers.update(extra_headers)
    return headers


def clean_indian_phone(phone_str):
    """
    Format phone number to 10 digits as required by Cashfree.
    Strips country code +91 or leading zeros.
    """
    if not phone_str:
        return '9999999999'
    digits = re.sub(r'\D', '', str(phone_str))
    if len(digits) >= 10:
        return digits[-10:]
    return digits.zfill(10)


def create_cashfree_order(
    *,
    reference_id: str,
    amount: Decimal,
    customer_details: dict,
    return_url: str = None,
    notify_url: str = None,
    order_note: str = 'Qiyam Mart Order',
):
    """
    Calls Cashfree PG v2023-08-01 Create Order API:
    POST /pg/orders
    Returns the parsed response dictionary containing `payment_session_id`, `order_id`, etc.
    """
    amount = Decimal(str(amount)).quantize(Decimal('0.01'))
    if amount <= Decimal('0.00'):
        raise CashfreeError('Order amount must be greater than zero.')

    # Cashfree order_id max length is 45 characters, alphanumeric, _ and -
    order_id = str(reference_id).strip()[:45]

    raw_phone = customer_details.get('customer_phone') or ''
    phone = clean_indian_phone(raw_phone)
    email = (customer_details.get('customer_email') or 'customer@qiyammart.com').strip()
    name = (customer_details.get('customer_name') or 'Customer').strip()[:100]
    cust_id = str(customer_details.get('customer_id') or 'guest').replace('-', '')[:45]

    ret_url = return_url or getattr(settings, 'CASHFREE_RETURN_URL', '')
    # Ensure placeholder {order_id} is present if needed or fallback
    if '{order_id}' not in ret_url and 'order_id=' not in ret_url:
        delimiter = '&' if '?' in ret_url else '?'
        ret_url = f'{ret_url}{delimiter}order_id={order_id}'

    order_meta = {
        'return_url': ret_url,
    }

    notif_url = notify_url or getattr(settings, 'CASHFREE_NOTIFY_URL', None)
    if notif_url:
        order_meta['notify_url'] = notif_url

    body = {
        'order_id': order_id,
        'order_amount': float(amount),
        'order_currency': 'INR',
        'customer_details': {
            'customer_id': cust_id,
            'customer_phone': phone,
            'customer_email': email,
            'customer_name': name,
        },
        'order_meta': order_meta,
        'order_note': order_note[:100],
    }

    url = f"{settings.CASHFREE_BASE_URL.rstrip('/')}/orders"
    headers = _auth_headers()

    try:
        response = requests.post(
            url,
            data=json.dumps(body, separators=(',', ':'), ensure_ascii=False).encode('utf-8'),
            headers=headers,
            timeout=30,
        )
    except requests.RequestException as exc:
        raise CashfreeError(f'Cashfree request failed: {exc}') from exc

    try:
        payload = response.json()
    except ValueError:
        raise CashfreeError(f'Cashfree returned non-JSON response (HTTP {response.status_code}): {response.text[:200]}')

    if not response.ok:
        message = (
            payload.get('message')
            or payload.get('msg')
            or payload.get('error')
            or json.dumps(payload, ensure_ascii=False)
        )
        if response.status_code == 401:
            current_env = getattr(settings, 'CASHFREE_ENVIRONMENT', 'TEST').upper()
            target_env = 'Production' if current_env in ('PROD', 'PRODUCTION') else 'Sandbox (Test)'
            raise CashfreeError(
                f"Cashfree HTTP 401: {message}. "
                f"Targeting {target_env} ({settings.CASHFREE_BASE_URL}). "
                f"Fix checklist: 1) If these are Live/Production keys, set CASHFREE_ENVIRONMENT=PROD in backend/.env. "
                f"2) If testing in Sandbox, use Test API Keys from the Cashfree Test dashboard. "
                f"3) Verify keys were generated under Payment Gateway (PG), not Payouts."
            )
        raise CashfreeError(f'Cashfree HTTP {response.status_code}: {message}')

    return payload


def get_cashfree_order(order_id: str):
    """
    Fetch an order from Cashfree:
    GET /pg/orders/{order_id}
    """
    url = f"{settings.CASHFREE_BASE_URL.rstrip('/')}/orders/{order_id}"
    headers = _auth_headers()
    try:
        response = requests.get(url, headers=headers, timeout=20)
    except requests.RequestException as exc:
        raise CashfreeError(f'Cashfree order lookup failed: {exc}') from exc

    try:
        payload = response.json()
    except ValueError:
        raise CashfreeError(f'Cashfree returned non-JSON response (HTTP {response.status_code})')

    if not response.ok:
        message = payload.get('message') or json.dumps(payload, ensure_ascii=False)
        raise CashfreeError(f'Cashfree HTTP {response.status_code}: {message}')

    return payload


def get_cashfree_order_payments(order_id: str):
    """
    Fetch all payment transactions associated with an order:
    GET /pg/orders/{order_id}/payments
    """
    url = f"{settings.CASHFREE_BASE_URL.rstrip('/')}/orders/{order_id}/payments"
    headers = _auth_headers()
    try:
        response = requests.get(url, headers=headers, timeout=20)
    except requests.RequestException as exc:
        raise CashfreeError(f'Cashfree payments lookup failed: {exc}') from exc

    try:
        payload = response.json()
    except ValueError:
        raise CashfreeError(f'Cashfree returned non-JSON response (HTTP {response.status_code})')

    if not response.ok:
        message = payload.get('message') or json.dumps(payload, ensure_ascii=False)
        raise CashfreeError(f'Cashfree HTTP {response.status_code}: {message}')

    return payload if isinstance(payload, list) else []


def verify_cashfree_webhook_signature(signature: str, raw_body_str: str, timestamp: str) -> bool:
    """
    Verifies Cashfree webhook signature header using HMAC-SHA256.
    Signed payload = f"{timestamp}{raw_body_str}"
    Key = CASHFREE_SECRET_KEY
    """
    if not signature or not timestamp or not getattr(settings, 'CASHFREE_SECRET_KEY', None):
        return False

    signed_payload = f"{timestamp}{raw_body_str}".encode('utf-8')
    computed_hmac = hmac.new(
        settings.CASHFREE_SECRET_KEY.encode('utf-8'),
        signed_payload,
        hashlib.sha256,
    ).digest()
    computed_signature = base64.b64encode(computed_hmac).decode('utf-8')
    return hmac.compare_digest(computed_signature, signature)
