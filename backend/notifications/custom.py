"""
Admin-written ("custom") notifications: a title + message + where a tap should open, sent to all
customers, to a list of customers, or only to the admin as a test.
"""
import logging
import re

from django.contrib.auth import get_user_model
from django.db.models import Q

from . import services
from .links import resolve_link
from .models import CustomNotification, DeviceToken, Notification, NotificationChannelSetting

logger = logging.getLogger(__name__)

PUSH_BATCH = 500            # FCM accepts at most 500 tokens per multicast call
WEBSOCKET_LIVE_LIMIT = 200  # live in-app (WebSocket) updates are skipped for very large sends
MAX_SELECTED_PHONES = 500


def parse_phones(raw):
    """'98765 43210, +91 98765 11111\\n...' -> ['9876543210', '9876511111'] (last 10 digits, de-duplicated)."""
    if isinstance(raw, (list, tuple)):
        raw = ','.join(str(x) for x in raw)
    phones, seen = [], set()
    for chunk in re.split(r'[,\n;]+', raw or ''):
        digits = re.sub(r'\D', '', chunk)
        if not digits:
            continue
        tail = digits[-10:]
        if tail not in seen:
            seen.add(tail)
            phones.append(tail)
    return phones


def customers_queryset():
    User = get_user_model()
    return User.objects.filter(is_active=True, is_staff=False, is_superuser=False, role='CUSTOMER')


def audience_counts():
    """Numbers shown in the composer before sending."""
    customers = customers_queryset()
    return {
        'customers': customers.count(),
        'customers_with_devices': customers.filter(device_tokens__isnull=False).distinct().count(),
    }


def find_selected_customers(phones):
    """Match customers by the last 10 digits of their phone. Returns (users, unmatched_phones)."""
    if not phones:
        return [], []
    # Stored numbers may contain spaces, dashes or a +91 prefix, so allow separators between the digits.
    query = Q()
    for tail in phones:
        query |= Q(phone_number__regex=r'\D*'.join(tail) + r'$')
    users = list(customers_queryset().filter(query))
    stored = [re.sub(r'\D', '', u.phone_number or '') for u in users]
    matched = {tail for tail in phones if any(digits.endswith(tail) for digits in stored)}
    return users, [p for p in phones if p not in matched]


def _push(messaging, users, title, message, data):
    """Send one push to every device of `users` in batches. Returns (devices, sent, failed)."""
    tokens = list(DeviceToken.objects.filter(user__in=[u.id for u in users]).values_list('token', flat=True))
    sent = failed = 0
    for start in range(0, len(tokens), PUSH_BATCH):
        batch = tokens[start:start + PUSH_BATCH]
        try:
            response = messaging.send_each_for_multicast(messaging.MulticastMessage(
                tokens=batch,
                notification=messaging.Notification(title=title, body=message),
                data=data,
                android=services.android_config(messaging),
            ))
        except Exception:
            logger.exception('Custom push batch failed.')
            failed += len(batch)
            continue
        sent += response.success_count
        failed += response.failure_count
        dead = [batch[i] for i, r in enumerate(response.responses)
                if not r.success and services.is_dead_token_error(messaging, r.exception)]
        if dead:
            DeviceToken.objects.filter(token__in=dead).delete()   # forget devices FCM says are gone
    return len(tokens), sent, failed


def send_custom_notification(admin, title, message, *, audience, phones=None, link_type='NONE',
                             category=None, product=None, link_value='', send_push=True):
    """
    Create the in-app notification for every recipient (so it appears in their bell/list) and,
    if `send_push`, push it to their devices. Returns (CustomNotification, details dict).
    """
    link = resolve_link(link_type, category, product, link_value)
    unmatched = []
    if audience == CustomNotification.AUDIENCE_TEST:
        recipients = [admin]
    elif audience == CustomNotification.AUDIENCE_SELECTED:
        recipients, unmatched = find_selected_customers(phones or [])
    else:
        recipients = list(customers_queryset())

    notifications = Notification.objects.bulk_create([
        Notification(user=u, title=title, message=message, type='OFFER', link=link) for u in recipients
    ], batch_size=500)

    if 0 < len(notifications) <= WEBSOCKET_LIVE_LIMIT and all(n.pk for n in notifications):
        for n in notifications:
            if not services.broadcast_websocket(f'user_{n.user_id}', n):
                break   # channel layer unreachable: stop here, everyone still gets it in their list / by push

    devices = sent = failed = 0
    push_status = 'skipped'
    if send_push and recipients:
        if not NotificationChannelSetting.get_solo().push_enabled:
            push_status = 'push_switched_off'
        else:
            messaging = services._firebase_messaging()
            if messaging is None:
                push_status = 'firebase_not_configured'
            else:
                devices, sent, failed = _push(messaging, recipients, title, message, {
                    'type': 'OFFER', 'link': link, 'order_id': '', 'notification_id': '',
                })
                push_status = 'sent'

    record = CustomNotification.objects.create(
        title=title, message=message, audience=audience,
        selected_phones=','.join(phones or []) if audience == CustomNotification.AUDIENCE_SELECTED else '',
        link_type=link_type, link=link, send_push=send_push,
        recipients_count=len(recipients), devices_count=devices, push_sent=sent, push_failed=failed,
        created_by=admin,
    )
    return record, {'unmatched_phones': unmatched, 'push_status': push_status}