import re
import logging
import requests
from django.conf import settings

logger = logging.getLogger(__name__)


def normalize_phone_number(phone):
    """
    Format phone number to standard international number without '+'
    Example: '+91 94963 00233' -> '919496300233'
    '9496300233' (10 digits) -> '919496300233' (defaults to India code 91)
    '08086166091' (11 digits starting with 0) -> '918086166091'
    """
    if not phone:
        return ""
    digits = re.sub(r'\D', '', str(phone))
    if len(digits) == 10:
        return f"91{digits}"
    if len(digits) == 11 and digits.startswith('0'):
        return f"91{digits[1:]}"
    if len(digits) == 12 and digits.startswith('91'):
        return digits
    if len(digits) > 10 and digits.endswith(digits[-10:]):
        # Fallback for mistyped prefix like 9118086...
        return f"91{digits[-10:]}"
    return digits


def send_whatsapp_template(phone, template_name, language='en', parameters=None, button_parameters=None):
    """
    Core function to send a Meta WhatsApp Cloud API template message.
    Supports both body parameters and URL/Copy Code button component parameters.
    """
    recipient = normalize_phone_number(phone)
    if not recipient:
        logger.warning("WhatsApp send skipped: empty phone number provided.")
        return False, "Empty phone number"

    access_token = getattr(settings, 'WHATSAPP_ACCESS_TOKEN', None)
    phone_number_id = getattr(settings, 'WHATSAPP_PHONE_NUMBER_ID', None)
    api_version = getattr(settings, 'WHATSAPP_API_VERSION', 'v23.0')

    if not access_token or not phone_number_id:
        logger.warning(f"[DEV MODE] WhatsApp credentials missing in settings. Target: {recipient}, Params: {parameters}")
        print(f"[DEV MODE] TARGET: {recipient} | PARAMS: {parameters}")
        return True, None  # Dev mode bypass

    # Define URL right before headers & payload
    url = f"https://graph.facebook.com/{api_version}/{phone_number_id}/messages"
    
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json"
    }

    components = []

    if parameters:
        formatted_params = [
            {"type": "text", "text": str(param) if param is not None else ""}
            for param in parameters
        ]
        components.append({
            "type": "body",
            "parameters": formatted_params
        })

    if button_parameters:
        formatted_btn_params = [
            {"type": "text", "text": str(btn_param) if btn_param is not None else ""}
            for btn_param in button_parameters
        ]
        components.append({
            "type": "button",
            "sub_type": "url",
            "index": "0",
            "parameters": formatted_btn_params
        })

    template_payload = {
        "name": template_name,
        "language": {"code": language}
    }

    if components:
        template_payload["components"] = components

    payload = {
        "messaging_product": "whatsapp",
        "to": recipient,
        "type": "template",
        "template": template_payload
    }

    try:
        response = requests.post(url, json=payload, headers=headers, timeout=10)
        res_data = response.json()

        if response.status_code in [200, 201]:
            logger.info(f"WhatsApp message sent successfully to {recipient} (Template: {template_name}).")
            return True, None
        else:
            error_obj = res_data.get('error', {})
            error_code = error_obj.get('code')
            error_detail = error_obj.get('message') or str(error_obj)

            # Automatic Fallback Retry for URL button mismatch (#131008)
            if (error_code == 131008 or 'Button at index 0' in error_detail) and not button_parameters:
                logger.info(f"Retrying WhatsApp template {template_name} with URL button parameter at index 0...")
                fallback_btn_params = parameters if parameters else ["1"]
                return send_whatsapp_template(
                    phone, template_name, language=language,
                    parameters=parameters, button_parameters=fallback_btn_params
                )

            logger.error(f"WhatsApp API Error [{response.status_code}] (code={error_code}) for {recipient}: {res_data}")
            return False, f"WhatsApp API error {error_code}: {error_detail}"

    except Exception as e:
        logger.exception(f"Failed to send WhatsApp message to {recipient}: {e}")
        return False, str(e)

# ─────────────────────────────────────────────────────────────────────────────
# Specialized WhatsApp Dispatch Helpers for Approved Templates
# ─────────────────────────────────────────────────────────────────────────────

def send_whatsapp_otp(phone, otp):
    """
    Template: qiyammart_otp
    Body: {{1}} is your Qiyam Mart verification code.
    Button (Index 0): Dynamic URL or Copy Code variable {{1}}
    Returns: (success: bool, error_detail: str | None)
    """
    template = getattr(settings, 'WA_TEMPLATE_OTP', 'qiyammart_otp')
    return send_whatsapp_template(
        phone,
        template,
        language='en',
        parameters=[otp],
        button_parameters=[otp]
    )


def send_whatsapp_order_placed(phone, customer_name, order_id, total_amount):
    """
    Template: qiyammart_order_placed
    Body: Hello {{1}}, Your order #{{2}} placed. Total: ₹{{3}}
    """
    template = getattr(settings, 'WA_TEMPLATE_ORDER_PLACED', 'qiyammart_order_placed')
    ok, _ = send_whatsapp_template(phone, template, language='en', parameters=[customer_name, str(order_id)[:8], f"{total_amount:.2f}"])
    return ok


def send_whatsapp_order_confirmed(phone, customer_name, order_id):
    """
    Template: qiyammart_order_confirmed
    Body: Hello {{1}}, Your order #{{2}} has been confirmed.
    """
    template = getattr(settings, 'WA_TEMPLATE_ORDER_CONFIRMED', 'qiyammart_order_confirmed')
    ok, _ = send_whatsapp_template(phone, template, language='en', parameters=[customer_name, str(order_id)[:8]])
    return ok


def send_whatsapp_order_packed(phone, customer_name, order_id):
    """
    Template: qiyammart_order_packed
    Body: Hello {{1}}, Your order #{{2}} has been packed.
    """
    template = getattr(settings, 'WA_TEMPLATE_ORDER_PACKED', 'qiyammart_order_packed')
    ok, _ = send_whatsapp_template(phone, template, language='en', parameters=[customer_name, str(order_id)[:8]])
    return ok


def send_whatsapp_order_out_for_delivery(phone, customer_name, order_id, delivery_partner, partner_phone):
    """
    Template: qiyammart_order_out_for_delivery
    Body: Hello {{1}}, Your order #{{2}} is out for delivery. Partner: {{3}} ({{4}})
    """
    template = getattr(settings, 'WA_TEMPLATE_ORDER_OUT_FOR_DELIVERY', 'qiyammart_order_out_for_delivery')
    ok, _ = send_whatsapp_template(
        phone, template, language='en',
        parameters=[customer_name, str(order_id)[:8], delivery_partner or 'Qiyam Rider', partner_phone or 'N/A']
    )
    return ok


def send_whatsapp_order_delivered(phone, customer_name, order_id):
    template = getattr(settings, 'WA_TEMPLATE_ORDER_DELIVERED', 'qiyammart_order_delivered')
    ok, _ = send_whatsapp_template(phone, template, language='en', parameters=[customer_name, str(order_id)[:8]])
    return ok


def send_whatsapp_order_cancelled(phone, customer_name, order_id):
    template = getattr(settings, 'WA_TEMPLATE_ORDER_CANCELLED', 'qiyammart_order_cancelled')
    ok, _ = send_whatsapp_template(phone, template, language='en', parameters=[customer_name, str(order_id)[:8]])
    return ok


def send_whatsapp_refund_processed(phone, customer_name, refund_amount, order_id):
    template = getattr(settings, 'WA_TEMPLATE_REFUND_PROCESSED', 'qiyammart_refund_processed')
    ok, _ = send_whatsapp_template(phone, template, language='en', parameters=[customer_name, f"{refund_amount:.2f}", str(order_id)[:8]])
    return ok


def send_whatsapp_wallet_credit(phone, customer_name, amount, balance):
    template = getattr(settings, 'WA_TEMPLATE_WALLET_CREDIT', 'qiyammart_wallet_credit')
    ok, _ = send_whatsapp_template(phone, template, language='en', parameters=[customer_name, f"{amount:.2f}", f"{balance:.2f}"])
    return ok


def send_whatsapp_admin_new_order(admin_phone, order_id, customer_name, total_amount):
    template = getattr(settings, 'WA_TEMPLATE_ADMIN_NEW_ORDER', 'qiyammart_admin_new_order')
    ok, _ = send_whatsapp_template(admin_phone, template, language='en', parameters=[str(order_id)[:8], customer_name, f"{total_amount:.2f}"])
    return ok


def send_whatsapp_low_stock(admin_phone, product_name, stock):
    template = getattr(settings, 'WA_TEMPLATE_LOW_STOCK', 'qiyammart_low_stock_alert')
    if not template or str(template).strip().lower() in ('none', 'false', '0', 'off', ''):
        return False
    ok, _ = send_whatsapp_template(admin_phone, template, language='en', parameters=[product_name, str(stock)])
    return ok
