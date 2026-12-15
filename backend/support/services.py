import random
from decimal import Decimal
from .models import TicketMessage, TicketAttachment
from wallet.services import process_wallet_credit
from notifications.services import notify_user, notify_admins


BOT_RESPONSES = {
    'WRONG_PRODUCT': (
        "Hi! We're sorry you received the wrong product. "
        "We've received your complaint and our support team is reviewing the issue. "
        "We'll contact you shortly if any additional information is required."
    ),

    'DAMAGED_PRODUCT': (
        "Hi! We're sorry your product didn't arrive in perfect condition. "
        "We've received your complaint and our team is reviewing the issue. "
        "We'll update you as soon as possible."
    ),

    'EXPIRED_PRODUCT': (
        "Hi! We sincerely apologize for this experience. "
        "We've received your complaint and our quality assurance team is reviewing the issue. "
        "We'll get back to you shortly with the next steps."
    ),

    'MISSING_ITEM': (
        "Hi! We're sorry that an item was missing from your order. "
        "Your complaint has been received and our support team is reviewing it. "
        "We'll resolve this as quickly as possible."
    ),

    'REFUND_ISSUE': (
        "Hi! We've received your refund-related request. "
        "Our support team is reviewing the status of your refund and will update you shortly."
    ),

    'PAYMENT_ISSUE': (
        "Hi! We've received your payment-related concern. "
        "Our team is reviewing the transaction and will provide an update as soon as possible."
    ),

    'DELIVERY_ISSUE': (
        "Hi! We're sorry for the inconvenience caused during your delivery. "
        "Your complaint has been forwarded to our support team for review. "
        "We'll contact you with an update soon."
    ),

    'OTHER': (
        "Hi! Thank you for contacting Qiyam Mart Support. "
        "We've received your request and our support team is reviewing the issue. "
        "We'll get back to you as soon as possible."
    )
}

def trigger_bot_greeting(ticket):
    """Generates automated initial bot message based on issue type."""
    greeting = BOT_RESPONSES.get(ticket.issue_type, BOT_RESPONSES['OTHER'])
    
    msg = TicketMessage.objects.create(
        ticket=ticket,
        sender=None,
        message=greeting,
        is_bot=True
    )
    return msg


def trigger_bot_reply(ticket, user_message):
    """Generates automated bot responses whenever a customer messages in chat."""
    message_lower = user_message.lower()

    if any(word in message_lower for word in ['refund', 'money', 'wallet', 'return']):
        reply_text = "Thank you for the update. Our support team has logged your refund query. An agent will review the request and credit your Qiyam Wallet if applicable."
    elif any(word in message_lower for word in ['status', 'update', 'when', 'track']):
        reply_text = "We are currently checking the status of your ticket. Our executive will provide a direct update here shortly!"
    elif any(word in message_lower for word in ['thanks', 'thank you', 'ok', 'okay']):
        reply_text = "You're welcome! Let us know if you need any further help."
    else:
        reply_text = f"Thank you for reaching out. We have received your message: \"{user_message[:50]}...\". A customer support agent has been notified and will reply to you shortly."

    bot_msg = TicketMessage.objects.create(
        ticket=ticket,
        sender=None,
        message=reply_text,
        is_bot=True
    )
    return bot_msg


def process_admin_refund(ticket, amount, admin_user):
    """Processes instant wallet refund for a support ticket."""
    amount_decimal = Decimal(str(amount))
    if amount_decimal <= 0:
        raise ValueError("Refund amount must be greater than zero.")

    process_wallet_credit(
        user=ticket.customer,
        amount=amount_decimal,
        transaction_type='REFUND',
        description=f"Refund for Ticket #{ticket.ticket_number} ({ticket.get_issue_type_display()})",
        order=ticket.order
    )

    ticket.refund_amount = amount_decimal
    ticket.status = 'RESOLVED'
    ticket.save(update_fields=['refund_amount', 'status'])

    TicketMessage.objects.create(
        ticket=ticket,
        sender=admin_user,
        message=f"₹{amount_decimal} refund has been processed successfully to your Qiyam Wallet.",
        is_bot=False
    )

    notify_user(
        user=ticket.customer,
        title="Refund Processed 🎉",
        message=f"₹{amount_decimal} refund for Ticket #{ticket.ticket_number} was added to your wallet.",
        notification_type="REFUND",
        order=ticket.order
    )