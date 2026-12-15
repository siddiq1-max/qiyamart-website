"""
Catalogue of every automatic message the system sends.

Each entry is one switchable "event" in Admin > Push Alerts. The `titles` are the notification
titles used by the code that raises them (see notify_user / notify_admins); matching is
case/punctuation/emoji insensitive, so "Refund Processed 🎉" matches "Refund Processed".

An event with no row in the database - or a brand new title that is not listed here - keeps working
exactly as before (everything on), so adding code that sends a new kind of message never silently
goes quiet.
"""
import re

CUSTOMER, ADMIN, DELIVERY = 'CUSTOMER', 'ADMIN', 'DELIVERY'

AUDIENCE_LABELS = {
    CUSTOMER: 'Customer messages',
    ADMIN: 'Admin alerts',
    DELIVERY: 'Delivery partner alerts',
}

# whatsapp=True  -> a WhatsApp template exists for this event, so the WhatsApp switch is meaningful
# link           -> where tapping the notification opens ({order_id} is filled in when known)
EVENTS = [
    # ---- customers ---------------------------------------------------------------------------
    dict(key='customer.order_placed', audience=CUSTOMER, label='Order placed', whatsapp=True, link='/orders',
         description='Right after the customer places an order.', titles=['Order Placed']),
    dict(key='customer.payment_successful', audience=CUSTOMER, label='Payment successful', whatsapp=False, link='/orders',
         description='When an online payment for an order succeeds.', titles=['Payment Successful']),
    dict(key='customer.order_confirmed', audience=CUSTOMER, label='Order confirmed', whatsapp=True, link='/orders',
         description='When the store confirms the order.', titles=['Order Confirmed']),
    dict(key='customer.order_packed', audience=CUSTOMER, label='Order packed', whatsapp=True, link='/orders',
         description='When a delivery partner starts packing the order.', titles=['Order Packed']),
    dict(key='customer.out_for_delivery', audience=CUSTOMER, label='Out for delivery', whatsapp=True, link='/orders',
         description='When the order leaves for delivery. (The delivery OTP message is always sent while WhatsApp is on.)',
         titles=['Out for Delivery']),
    dict(key='customer.order_delivered', audience=CUSTOMER, label='Order delivered', whatsapp=True, link='/orders',
         description='When the order is delivered.', titles=['Order Delivered', 'Delivered']),
    dict(key='customer.order_cancelled', audience=CUSTOMER, label='Order cancelled', whatsapp=True, link='/orders',
         description='When an order is cancelled.', titles=['Order Cancelled']),
    dict(key='customer.refund_processed', audience=CUSTOMER, label='Refund processed', whatsapp=True, link='/wallet',
         description='When a refund is credited to the wallet.', titles=['Refund Processed', 'Refund Completed']),
    dict(key='customer.wallet_credited', audience=CUSTOMER, label='Wallet credited', whatsapp=True, link='/wallet',
         description='When money is added to the wallet.', titles=['Wallet Credited', 'Wallet Top-up']),
    dict(key='customer.review_approved', audience=CUSTOMER, label='Review approved', whatsapp=False, link='/notifications',
         description='When a product review written by the customer is approved.', titles=['Review Approved!']),
    dict(key='customer.support_ticket_updated', audience=CUSTOMER, label='Support ticket reply', whatsapp=False, link='/tickets',
         description='When support replies to a ticket.', titles=['Support Ticket Updated']),
    # ---- admins ------------------------------------------------------------------------------
    dict(key='admin.new_order', audience=ADMIN, label='New order received', whatsapp=True, link='/admin/orders',
         description='Every time a customer places an order.', titles=['New Order', 'New Order Received']),
    dict(key='admin.order_cancelled', audience=ADMIN, label='Customer cancelled an order', whatsapp=True, link='/admin/orders',
         description='When a customer cancels an order (admins also get a WhatsApp message).', titles=['Order Cancelled']),
    dict(key='admin.low_stock_alert', audience=ADMIN, label='Low stock alert', whatsapp=True, link='/admin/products',
         description='When a product drops to 10 items or fewer.', titles=['Low Stock Alert']),
    dict(key='admin.new_customer_registration', audience=ADMIN, label='New customer registered', whatsapp=True, link='/admin/customers',
         description='When a new customer creates an account.', titles=['New Customer Registration']),
    dict(key='admin.new_product_review_pending', audience=ADMIN, label='New review waiting for approval', whatsapp=False, link='/admin/reviews',
         description='When a customer submits a product review.', titles=['New Product Review Pending']),
    # ---- delivery partners -------------------------------------------------------------------
    dict(key='delivery.new_order_available', audience=DELIVERY, label='New order available to claim', whatsapp=False, link='/delivery/dashboard',
         description='When a confirmed order is ready to be claimed.', titles=['New Order Available']),
    dict(key='delivery.new_order_assigned', audience=DELIVERY, label='Order assigned to the partner', whatsapp=False, link='/delivery/orders/{order_id}',
         description='When an order is assigned to a delivery partner.', titles=['New Order Assigned']),
    dict(key='delivery.order_cancelled', audience=DELIVERY, label='Assigned order cancelled', whatsapp=True, link='/delivery/orders',
         description='When an order assigned to a partner is cancelled (the partner also gets a WhatsApp message).', titles=['Order Cancelled']),
]

EVENTS_BY_KEY = {e['key']: e for e in EVENTS}


def normalize_title(title):
    """'Refund Processed 🎉' -> 'refund processed'"""
    return re.sub(r'[^a-z0-9]+', ' ', str(title or '').lower()).strip()


_BY_AUDIENCE_TITLE = {}
_TITLE_AUDIENCES = {}
for _event in EVENTS:
    for _title in _event['titles']:
        _norm = normalize_title(_title)
        _BY_AUDIENCE_TITLE[(_event['audience'], _norm)] = _event['key']
        _TITLE_AUDIENCES.setdefault(_norm, set()).add(_event['audience'])
# titles used by only one audience can be recognised even if the caller did not say who the audience is
_UNIQUE_TITLE = {n: next(k for (a, nn), k in _BY_AUDIENCE_TITLE.items() if nn == n)
                 for n, aud in _TITLE_AUDIENCES.items() if len(aud) == 1}


def resolve_event(audience, title):
    """Return the catalogue key for a notification title, or None for titles that are not switchable."""
    norm = normalize_title(title)
    return _BY_AUDIENCE_TITLE.get((audience, norm)) or _UNIQUE_TITLE.get(norm)


def default_link(key, order=None):
    """Where tapping an automatic notification should open."""
    event = EVENTS_BY_KEY.get(key)
    if not event:
        return ''
    link = event['link']
    if '{order_id}' in link:
        order_id = getattr(order, 'id', None)
        return link.replace('{order_id}', str(order_id)) if order_id else link.replace('/{order_id}', '')
    return link


def infer_audience(user):
    """Which kind of recipient is this user? (used when the caller does not say)"""
    if user is None:
        return CUSTOMER
    role = getattr(user, 'role', '')
    if role == 'ADMIN' or getattr(user, 'is_staff', False) or getattr(user, 'is_superuser', False):
        return ADMIN
    if role == 'DELIVERY':
        return DELIVERY
    return CUSTOMER