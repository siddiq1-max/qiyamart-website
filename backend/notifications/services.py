import asyncio
import json
import logging
import time
from collections import namedtuple
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import Q
from .catalog import default_link, infer_audience, resolve_event
from .models import DeviceToken, Notification, NotificationChannelSetting, NotificationRule
from .serializers import NotificationSerializer
from .whatsapp import (
    send_whatsapp_order_placed,
    send_whatsapp_order_confirmed,
    send_whatsapp_order_packed,
    send_whatsapp_order_out_for_delivery,
    send_whatsapp_otp,
    send_whatsapp_order_delivered,
    send_whatsapp_order_cancelled,
    send_whatsapp_refund_processed,
    send_whatsapp_wallet_credit,
    send_whatsapp_admin_new_order,
    send_whatsapp_low_stock,
)

logger = logging.getLogger(__name__)
_firebase_ready = False


def _firebase_messaging():
    """Initialize Firebase lazily so local development works without a key."""
    global _firebase_ready
    try:
        import firebase_admin
        from firebase_admin import credentials, messaging
        if not _firebase_ready:
            credential_source = settings.FIREBASE_SERVICE_ACCOUNT_JSON or settings.FIREBASE_SERVICE_ACCOUNT_PATH
            if not credential_source:
                return None
            credential = credentials.Certificate(json.loads(credential_source)) if settings.FIREBASE_SERVICE_ACCOUNT_JSON else credentials.Certificate(credential_source)
            firebase_admin.initialize_app(credential)
            _firebase_ready = True
        return messaging
    except Exception:
        logger.exception('Firebase push notification could not be initialized.')
        return None


def ensure_rules():
    """Make sure every catalogue event has a saved rule (new events appear switched on)."""
    from .catalog import EVENTS
    existing = set(NotificationRule.objects.values_list('key', flat=True))
    for event in EVENTS:
        if event['key'] not in existing:
            NotificationRule.objects.create(key=event['key'], audience=event['audience'],
                                            label=event['label'], description=event['description'])


ANDROID_CHANNEL_ID = 'qiyam_default'   # created by the Android app (see frontend pushService.js)


def android_config(messaging):
    """High priority + the app's notification channel, so pushes appear as banners with sound on Android."""
    return messaging.AndroidConfig(
        priority='high',
        notification=messaging.AndroidNotification(channel_id=ANDROID_CHANNEL_ID),
    )


Policy = namedtuple('Policy', 'key in_app push whatsapp whatsapp_master')


def get_policy(user, title, audience=None):
    """
    Which channels may carry this automatic message? Admins control this in Admin > Push Alerts.
    Anything not listed in the catalogue (or without a saved rule) stays fully enabled, as before.
    """
    audience = audience or infer_audience(user)
    key = resolve_event(audience, title)
    channels = NotificationChannelSetting.get_solo()
    rule = NotificationRule.objects.filter(key=key).first() if key else None
    return Policy(
        key=key,
        in_app=rule.in_app_enabled if rule else True,
        push=(rule.push_enabled if rule else True) and channels.push_enabled,
        whatsapp=(rule.whatsapp_enabled if rule else True) and channels.whatsapp_enabled,
        whatsapp_master=channels.whatsapp_enabled,
    )


def is_dead_token_error(messaging, exc):
    """True when FCM says this device token is no longer valid (app uninstalled / token rotated)."""
    dead = tuple(c for c in (getattr(messaging, 'UnregisteredError', None), getattr(messaging, 'SenderIdMismatchError', None)) if c)
    return bool(dead) and isinstance(exc, dead)


# If the channel layer (Redis) cannot be reached, every attempt waits for a connection timeout. After one
# failure, live updates are skipped for a short while instead of delaying every request; notifications are
# still saved and pushed, and clients pick them up on their next refresh.
WEBSOCKET_RETRY_AFTER = 30   # seconds
_websocket_down_until = 0.0


def broadcast_websocket(group_name, notification):
    """
    Send a serialized notification over the WebSocket channel group.
    Returns True when sent (or when no channel layer is configured), False when it was skipped or failed.
    """
    global _websocket_down_until
    if time.monotonic() < _websocket_down_until:
        return False
    try:
        channel_layer = get_channel_layer()
        if channel_layer:
            serialized_data = NotificationSerializer(notification).data
            async_to_sync(channel_layer.group_send)(
                group_name,
                {
                    "type": "send_notification",
                    "content": {
                        "event": "NEW_NOTIFICATION",
                        "notification": serialized_data
                    }
                }
            )
        return True
    except (Exception, asyncio.CancelledError) as e:   # a timed-out connection can surface as CancelledError
        _websocket_down_until = time.monotonic() + WEBSOCKET_RETRY_AFTER
        logger.error(
            f"WebSocket Broadcast Failed for {group_name}: {e}. "
            f"Live updates are paused for {WEBSOCKET_RETRY_AFTER}s (is Redis reachable?)."
        )
        return False


def notify_user(user, title, message, notification_type='SYSTEM', order=None, amount=None, balance=None,
                audience=None, link=None):
    """
    Central Notification Dispatcher. For each channel it first asks the admin-controlled switches
    (Admin > Push Alerts) whether this message may use it:
    1. Saves notification in DB            (in-app switch)
    2. Broadcasts real-time WebSocket event (in-app switch)
    3. Sends FCM Push Notification          (push switch)
    4. Dispatches WhatsApp Template message (WhatsApp switch)

    `link` is where tapping the notification opens; by default each message type has a sensible page.
    Returns the saved Notification, or None when the in-app switch for this message is off.
    """
    from datetime import timedelta
    from django.utils import timezone

    policy = get_policy(user, title, audience)
    link = link or default_link(policy.key, order)

    # 0. Deduplicate: prevent identical notification to the same user within 60 seconds
    recent_dup = Notification.objects.filter(
        user=user,
        title=title,
        message=message,
        created_at__gte=timezone.now() - timedelta(seconds=60),
    ).first()
    if recent_dup:
        logger.info(f"Deduplicated notification for user {user.id}: '{title}' was already sent recently.")
        return recent_dup

    notification = None
    if policy.in_app:
        notification = Notification.objects.create(
            user=user, title=title, message=message, type=notification_type,
            order_id=getattr(order, 'id', None), link=link or '',
        )
        # 1. Real-time WebSocket Push to User Channel
        broadcast_websocket(f"user_{user.id}", notification)

    # 2. Background Push Notification via FCM
    if policy.push:
        messaging = _firebase_messaging()
        if messaging:
            tokens = list(DeviceToken.objects.filter(user=user).values_list('token', flat=True))
            data = {
                'notification_id': str(notification.id) if notification else '',
                'type': notification_type,
                'order_id': str(getattr(order, 'id', '') or ''),
                'link': link or '',
            }
            for token in tokens:
                try:
                    messaging.send(messaging.Message(
                        notification=messaging.Notification(title=title, body=message),
                        data=data,
                        android=android_config(messaging),
                        token=token,
                    ))
                except Exception as exc:
                    if is_dead_token_error(messaging, exc):
                        DeviceToken.objects.filter(token=token).delete()   # stale device, stop trying it
                    else:
                        logger.exception('Unable to send FCM notification to a saved device token.')

    # 3. Official Meta WhatsApp Notification Dispatch
    user_phone = getattr(user, 'phone_number', None)
    # The delivery OTP message is functional (the customer needs it to receive the order), so it is
    # sent whenever WhatsApp as a whole is on, even if "Out for delivery" WhatsApp text is switched off.
    wants_whatsapp = policy.whatsapp or (title == 'Out for Delivery' and policy.whatsapp_master)
    if user_phone and wants_whatsapp:
        customer_name = getattr(user, 'first_name', '') or getattr(user, 'username', '') or 'Customer'
        try:
            if title == 'Order Placed' and order and policy.whatsapp:
                send_whatsapp_order_placed(user_phone, customer_name, order.id, order.total)
            elif title == 'Order Confirmed' and order and policy.whatsapp:
                send_whatsapp_order_confirmed(user_phone, customer_name, order.id)
            elif title == 'Order Packed' and order and policy.whatsapp:
                send_whatsapp_order_packed(user_phone, customer_name, order.id)
            elif title == 'Out for Delivery' and order:
                assignment = getattr(order, 'delivery_details', None)
                agent_user = getattr(getattr(assignment, 'agent', None), 'user', None)
                partner_name = (getattr(agent_user, 'full_name', '') or getattr(agent_user, 'username', '') or 'Qiyam Rider') if agent_user else 'Qiyam Rider'
                partner_phone = getattr(agent_user, 'phone_number', 'N/A') if agent_user else 'N/A'
                delivery_otp = getattr(order, 'delivery_otp', '') or ''
                if policy.whatsapp:
                    send_whatsapp_order_out_for_delivery(user_phone, customer_name, order.id, partner_name, partner_phone)
                if delivery_otp:
                    send_whatsapp_otp(user_phone, delivery_otp)
            elif title == 'Order Delivered' and order and policy.whatsapp:
                send_whatsapp_order_delivered(user_phone, customer_name, order.id)
            elif title == 'Order Cancelled' and order and policy.whatsapp:
                send_whatsapp_order_cancelled(user_phone, customer_name, order.id)
            elif title == 'Refund Processed' and policy.whatsapp:
                ref_amount = amount or (getattr(order, 'total', 0) if order else 0)
                order_id = getattr(order, 'id', 'N/A')
                send_whatsapp_refund_processed(user_phone, customer_name, ref_amount, order_id)
            elif (title in ['Wallet Credited', 'Wallet Top-up'] or notification_type == 'WALLET') and policy.whatsapp:
                cred_amt = amount or 0
                bal_amt = balance or 0
                send_whatsapp_wallet_credit(user_phone, customer_name, cred_amt, bal_amt)
        except Exception as e:
            logger.error(f"WhatsApp User Dispatch Failed for {user_phone}: {e}")

    return notification



def notify_admins(title, message, notification_type='SYSTEM', order=None, product=None, customer=None, exclude_user=None):
    """
    Notify registered admins through in-app notifications, push and WhatsApp.
    WhatsApp messages are sent only once per unique normalized phone number.
    """
    User = get_user_model()
    admins = User.objects.filter(
        Q(is_staff=True) | Q(is_superuser=True) | Q(role='ADMIN')
    ).distinct()

    if exclude_user:
        exclude_id = getattr(exclude_user, 'id', exclude_user)
        admins = admins.exclude(id=exclude_id)

    policy = get_policy(None, title, 'ADMIN')
    sent_whatsapp_phones = set()

    for admin in admins:
        # Keep individual admin dashboard and push notifications.
        notify_user(admin, title, message, notification_type, order, audience='ADMIN')

        admin_phone = getattr(admin, 'phone_number', None)

        if not admin_phone or not policy.whatsapp:
            continue

        # Normalize phone number: remove spaces and symbols, then add one '+'.
        digits = ''.join(ch for ch in str(admin_phone) if ch.isdigit())
        if not digits:
            continue

        normalized_phone = f'+{digits}'

        # Avoid sending duplicate WhatsApp messages to the same number.
        if normalized_phone in sent_whatsapp_phones:
            continue

        sent_whatsapp_phones.add(normalized_phone)

        try:
            if title in ['New Order', 'New Order Received'] and order:
                cust_name = (
                    getattr(order.user, 'first_name', '')
                    or getattr(order.user, 'username', 'Customer')
                ) if order.user else 'Customer'

                send_whatsapp_admin_new_order(
                    normalized_phone,
                    order.id,
                    cust_name,
                    order.total
                )

            elif title == 'Low Stock Alert' and product:
                send_whatsapp_low_stock(
                    normalized_phone,
                    product.name,
                    product.stock
                )

        except Exception:
            logger.exception(
                'WhatsApp Admin Dispatch Failed for %s',
                normalized_phone
            )



def notify_assigned_delivery_partner(order, title, message, notification_type='DELIVERY'):
    """Use for updates that only the partner assigned to this order needs."""
    assignment = getattr(order, 'delivery_details', None)
    if assignment and assignment.agent_id:
        return notify_user(assignment.agent.user, title, message, notification_type, order, audience='DELIVERY')
    return None


def notify_available_delivery_partners(order, title, message, notification_type='ORDER'):
    """Use for claimable work; only approved, currently available partners receive it."""
    from delivery.models import DeliveryAgent
    for agent in DeliveryAgent.objects.select_related('user').filter(is_approved=True, is_available=True):
        notify_user(agent.user, title, message, notification_type, order, audience='DELIVERY')
