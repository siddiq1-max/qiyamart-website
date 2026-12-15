import asyncio
import uuid
from types import SimpleNamespace
from unittest import mock

from channels.testing import WebsocketCommunicator

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIClient, APITestCase

from products.tests import make_main, make_product, make_sub
from . import services
from .middleware import JWTAuthMiddleware
from .catalog import EVENTS, default_link, infer_audience, normalize_title, resolve_event
from .models import (
    CustomNotification, DeviceToken, Notification, NotificationChannelSetting, NotificationRule,
)

User = get_user_model()
BASE = '/api/v1/notifications/'

WHATSAPP_FUNCS = [
    'send_whatsapp_order_placed', 'send_whatsapp_order_confirmed', 'send_whatsapp_order_packed',
    'send_whatsapp_order_out_for_delivery', 'send_whatsapp_otp', 'send_whatsapp_order_delivered',
    'send_whatsapp_order_cancelled', 'send_whatsapp_refund_processed', 'send_whatsapp_wallet_credit',
    'send_whatsapp_admin_new_order', 'send_whatsapp_low_stock',
]


class FakeMessaging:
    """Stands in for firebase_admin.messaging so no network call is made."""
    class UnregisteredError(Exception):
        pass

    class SenderIdMismatchError(Exception):
        pass

    class _Obj:
        def __init__(self, *args, **kwargs):
            self.__dict__.update(kwargs)

    Notification = _Obj
    Message = _Obj
    MulticastMessage = _Obj
    AndroidConfig = _Obj
    AndroidNotification = _Obj

    def __init__(self, dead_tokens=()):
        self.sent = []          # single sends
        self.multicasts = []    # multicast sends
        self.dead_tokens = set(dead_tokens)

    def send(self, message):
        if message.token in self.dead_tokens:
            raise self.UnregisteredError('gone')
        self.sent.append(message)

    def send_each_for_multicast(self, message):
        responses = []
        for token in message.tokens:
            if token in self.dead_tokens:
                responses.append(SimpleNamespace(success=False, exception=self.UnregisteredError('gone')))
            else:
                responses.append(SimpleNamespace(success=True, exception=None))
        self.multicasts.append(message)
        ok = sum(r.success for r in responses)
        return SimpleNamespace(success_count=ok, failure_count=len(responses) - ok, responses=responses)


# Tests never talk to Redis (whatever the .env points at): live WebSocket updates use an in-memory layer.
IN_MEMORY_LAYER = {'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}}


@override_settings(CHANNEL_LAYERS=IN_MEMORY_LAYER)
class NotificationBase(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='9000000001', phone_number='9000000001', is_staff=True, role='ADMIN')
        self.customer = User.objects.create_user(username='9111111111', phone_number='9111111111', first_name='Asha')
        self.partner = User.objects.create_user(username='9222222222', phone_number='9222222222', role='DELIVERY')
        self.fake = FakeMessaging()
        patcher = mock.patch('notifications.services._firebase_messaging', return_value=self.fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.wa = {}
        for name in WHATSAPP_FUNCS:
            p = mock.patch(f'notifications.services.{name}')
            self.wa[name] = p.start()
            self.addCleanup(p.stop)
        DeviceToken.objects.create(user=self.customer, token='cust-token', platform='WEB')
        DeviceToken.objects.create(user=self.admin, token='admin-token', platform='WEB')
        self.order = SimpleNamespace(id=uuid.uuid4(), total=250, delivery_details=None, delivery_otp='4321', user=self.customer)
        services._websocket_down_until = 0.0   # the outage breaker must not leak between tests
        self.addCleanup(setattr, services, '_websocket_down_until', 0.0)

    def api(self, user):
        client = APIClient()
        if user:
            client.force_authenticate(user)
        return client

    def set_rule(self, key, **fields):
        NotificationRule.objects.filter(key=key).update(**fields)

    def set_channels(self, **fields):
        NotificationChannelSetting.objects.filter(pk=1).update(**fields)


# --------------------------------------------------------------------------- catalogue
class CatalogTests(APITestCase):
    def test_titles_are_matched_ignoring_case_emoji_and_punctuation(self):
        self.assertEqual(normalize_title('Refund Processed 🎉'), 'refund processed')
        self.assertEqual(resolve_event('CUSTOMER', 'Refund Processed 🎉'), 'customer.refund_processed')
        self.assertEqual(resolve_event('CUSTOMER', 'Review Approved! 🎉'), 'customer.review_approved')
        self.assertEqual(resolve_event('CUSTOMER', 'wallet top-up'), 'customer.wallet_credited')

    def test_same_title_for_different_audiences_is_separate(self):
        self.assertEqual(resolve_event('CUSTOMER', 'Order Cancelled'), 'customer.order_cancelled')
        self.assertEqual(resolve_event('ADMIN', 'Order Cancelled'), 'admin.order_cancelled')
        self.assertEqual(resolve_event('DELIVERY', 'Order Cancelled'), 'delivery.order_cancelled')

    def test_titles_used_by_one_audience_resolve_without_naming_it(self):
        self.assertEqual(resolve_event('CUSTOMER', 'New Order Assigned'), 'delivery.new_order_assigned')
        self.assertEqual(resolve_event(None, 'Low Stock Alert'), 'admin.low_stock_alert')

    def test_unknown_title_is_not_switchable(self):
        self.assertIsNone(resolve_event('CUSTOMER', 'Something Brand New'))

    def test_every_event_has_a_unique_key_and_a_link(self):
        keys = [e['key'] for e in EVENTS]
        self.assertEqual(len(keys), len(set(keys)))
        for e in EVENTS:
            self.assertTrue(e['link'].startswith('/'))

    def test_default_links(self):
        order = SimpleNamespace(id=uuid.UUID('11111111-1111-1111-1111-111111111111'))
        self.assertEqual(default_link('customer.order_placed', order), '/orders')
        self.assertEqual(default_link('delivery.new_order_assigned', order), '/delivery/orders/11111111-1111-1111-1111-111111111111')
        self.assertEqual(default_link('delivery.new_order_assigned', None), '/delivery/orders')   # no order id -> the orders list
        self.assertEqual(default_link(None), '')

    def test_audience_is_inferred_from_the_user(self):
        self.assertEqual(infer_audience(User(role='ADMIN')), 'ADMIN')
        self.assertEqual(infer_audience(User(role='CUSTOMER', is_staff=True)), 'ADMIN')
        self.assertEqual(infer_audience(User(role='DELIVERY')), 'DELIVERY')
        self.assertEqual(infer_audience(User(role='CUSTOMER')), 'CUSTOMER')
        self.assertEqual(infer_audience(None), 'CUSTOMER')

    def test_migration_seeded_every_rule_switched_on(self):
        self.assertEqual(NotificationRule.objects.count(), len(EVENTS))
        self.assertFalse(NotificationRule.objects.filter(push_enabled=False).exists())
        self.assertTrue(NotificationChannelSetting.get_solo().push_enabled)


# --------------------------------------------------------------------------- the switches
class SwitchBehaviourTests(NotificationBase):
    def place(self):
        return services.notify_user(self.customer, 'Order Placed', 'Your order is placed', 'ORDER', self.order)

    def test_defaults_keep_todays_behaviour_everything_is_sent(self):
        note = self.place()
        self.assertIsNotNone(note)
        self.assertEqual(Notification.objects.filter(user=self.customer).count(), 1)
        self.assertEqual(len(self.fake.sent), 1)
        self.wa['send_whatsapp_order_placed'].assert_called_once()

    def test_push_names_the_android_channel_and_is_high_priority(self):
        self.place()
        android = self.fake.sent[0].android
        self.assertEqual(android.priority, 'high')
        self.assertEqual(android.notification.channel_id, 'qiyam_default')

    def test_notification_carries_its_tap_destination_into_the_push(self):
        note = self.place()
        self.assertEqual(note.link, '/orders')
        self.assertEqual(self.fake.sent[0].data['link'], '/orders')
        self.assertEqual(self.fake.sent[0].data['notification_id'], str(note.id))

    def test_explicit_link_overrides_the_default(self):
        note = services.notify_user(self.customer, 'Order Placed', 'm', 'ORDER', self.order, link='/shop?category=dairy')
        self.assertEqual(note.link, '/shop?category=dairy')
        self.assertEqual(self.fake.sent[0].data['link'], '/shop?category=dairy')

    def test_push_off_for_one_event_keeps_in_app_and_whatsapp(self):
        self.set_rule('customer.order_placed', push_enabled=False)
        self.place()
        self.assertEqual(self.fake.sent, [])
        self.assertEqual(Notification.objects.count(), 1)
        self.wa['send_whatsapp_order_placed'].assert_called_once()
        # another event is unaffected
        services.notify_user(self.customer, 'Order Confirmed', 'm', 'ORDER', self.order)
        self.assertEqual(len(self.fake.sent), 1)

    def test_whatsapp_off_for_one_event_keeps_push(self):
        self.set_rule('customer.order_placed', whatsapp_enabled=False)
        self.place()
        self.wa['send_whatsapp_order_placed'].assert_not_called()
        self.assertEqual(len(self.fake.sent), 1)

    def test_in_app_off_skips_the_saved_notification_but_push_still_goes(self):
        self.set_rule('customer.order_placed', in_app_enabled=False)
        self.assertIsNone(self.place())
        self.assertEqual(Notification.objects.count(), 0)
        self.assertEqual(len(self.fake.sent), 1)
        self.assertEqual(self.fake.sent[0].data['notification_id'], '')

    def test_master_switches_silence_a_channel_for_every_message(self):
        self.set_channels(push_enabled=False)
        self.place()
        services.notify_user(self.customer, 'Order Confirmed', 'm', 'ORDER', self.order)
        self.assertEqual(self.fake.sent, [])
        self.assertEqual(Notification.objects.count(), 2)
        self.wa['send_whatsapp_order_placed'].reset_mock()
        self.fake.sent.clear()
        self.set_channels(push_enabled=True, whatsapp_enabled=False)
        self.place()
        self.assertEqual(self.wa['send_whatsapp_order_placed'].call_count, 0)
        self.assertEqual(len(self.fake.sent), 1)

    def test_same_title_for_another_audience_is_not_affected(self):
        self.set_rule('admin.order_cancelled', push_enabled=False, whatsapp_enabled=False)
        services.notify_user(self.customer, 'Order Cancelled', 'm', 'ORDER', self.order)
        self.assertEqual(len(self.fake.sent), 1)                           # the customer still gets theirs
        self.wa['send_whatsapp_order_cancelled'].assert_called_once()
        self.fake.sent.clear()
        services.notify_admins('Order Cancelled', 'Customer cancelled', 'ORDER', self.order)
        self.assertEqual(self.fake.sent, [])                               # the admin copy is switched off
        self.assertEqual(Notification.objects.filter(user=self.admin, title='Order Cancelled').count(), 1)

    def test_unknown_titles_keep_working(self):
        services.notify_user(self.customer, 'A New Kind Of Message', 'hello', 'SYSTEM')
        self.assertEqual(len(self.fake.sent), 1)

    def test_delivery_otp_is_sent_unless_whatsapp_as_a_whole_is_off(self):
        self.set_rule('customer.out_for_delivery', whatsapp_enabled=False)
        services.notify_user(self.customer, 'Out for Delivery', 'm', 'DELIVERY', self.order)
        self.wa['send_whatsapp_order_out_for_delivery'].assert_not_called()   # the status text is switched off
        self.wa['send_whatsapp_otp'].assert_called_once()                     # but the OTP the customer needs is not
        self.wa['send_whatsapp_otp'].reset_mock()
        self.set_channels(whatsapp_enabled=False)
        services.notify_user(self.customer, 'Out for Delivery', 'm', 'DELIVERY', self.order)
        self.wa['send_whatsapp_otp'].assert_not_called()

    def test_admin_whatsapp_for_new_order_follows_its_switch(self):
        services.notify_admins('New Order', 'm', 'ORDER', self.order)
        self.wa['send_whatsapp_admin_new_order'].assert_called_once()
        self.assertEqual(Notification.objects.filter(user=self.admin).first().link, '/admin/orders')
        self.wa['send_whatsapp_admin_new_order'].reset_mock()
        self.set_rule('admin.new_order', whatsapp_enabled=False)
        services.notify_admins('New Order', 'm', 'ORDER', self.order)
        self.wa['send_whatsapp_admin_new_order'].assert_not_called()

    def test_delivery_partner_helpers_use_the_delivery_rules(self):
        self.set_rule('delivery.new_order_assigned', push_enabled=False)
        DeviceToken.objects.create(user=self.partner, token='partner-token')
        services.notify_user(self.partner, 'New Order Assigned', 'm', 'ORDER', self.order)
        self.assertEqual(self.fake.sent, [])
        note = Notification.objects.get(user=self.partner)
        self.assertEqual(note.link, f'/delivery/orders/{self.order.id}')

    def test_stale_device_tokens_are_removed(self):
        self.fake.dead_tokens = {'cust-token'}
        self.place()
        self.assertFalse(DeviceToken.objects.filter(token='cust-token').exists())
        self.assertTrue(DeviceToken.objects.filter(token='admin-token').exists())

    def test_notification_api_returns_the_link(self):
        self.place()
        res = self.api(self.customer).get(BASE)
        self.assertEqual(res.status_code, 200)
        rows = res.data['results'] if isinstance(res.data, dict) else res.data
        self.assertEqual(rows[0]['link'], '/orders')


class WebSocketConnectionTests(SimpleTestCase):
    async def test_an_unreachable_channel_layer_refuses_the_connection_cleanly(self):
        async def broken_consumer(scope, receive, send):
            raise ConnectionError('Timeout connecting to server')

        communicator = WebsocketCommunicator(JWTAuthMiddleware(broken_consumer), '/ws/notifications/')
        with self.assertLogs('notifications.middleware', level='WARNING') as logs:
            connected, code = await communicator.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 1011)
        self.assertEqual(len(logs.records), 1)                     # one line, not a traceback
        self.assertIn('Timeout connecting to server', logs.output[0])
        self.assertIn('USE_INMEMORY_CHANNEL_LAYER', logs.output[0])

    async def test_a_working_consumer_is_untouched(self):
        async def ok_consumer(scope, receive, send):
            await receive()
            await send({'type': 'websocket.accept'})

        communicator = WebsocketCommunicator(JWTAuthMiddleware(ok_consumer), '/ws/notifications/')
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        await communicator.disconnect()


class WebSocketOutageTests(NotificationBase):
    def test_after_one_failure_live_updates_pause_but_everything_else_still_works(self):
        layer = mock.Mock()
        layer.group_send = mock.AsyncMock(side_effect=ConnectionError('Timeout connecting to server'))
        with mock.patch('notifications.services.get_channel_layer', return_value=layer), \
                self.assertLogs('notifications.services', level='ERROR'):
            first = services.notify_user(self.customer, 'Order Placed', 'm', 'ORDER', self.order)
            second = services.notify_user(self.customer, 'Order Confirmed', 'm', 'ORDER', self.order)
        self.assertEqual(layer.group_send.await_count, 1)            # the second message did not wait for another timeout
        self.assertIsNotNone(first)
        self.assertIsNotNone(second)
        self.assertEqual(Notification.objects.filter(user=self.customer).count(), 2)
        self.assertEqual(len(self.fake.sent), 2)                      # push is unaffected

    def test_a_cancelled_connection_attempt_never_crashes_the_request(self):
        layer = mock.Mock()
        layer.group_send = mock.AsyncMock(side_effect=asyncio.CancelledError())
        note = Notification.objects.create(user=self.customer, title='t', message='m')
        with mock.patch('notifications.services.get_channel_layer', return_value=layer), \
                self.assertLogs('notifications.services', level='ERROR'):
            self.assertFalse(services.broadcast_websocket('g', note))

    def test_broadcast_recovers_after_the_pause(self):
        layer = mock.Mock()
        layer.group_send = mock.AsyncMock()
        note = Notification.objects.create(user=self.customer, title='t', message='m')
        services._websocket_down_until = services.time.monotonic() + 1000
        with mock.patch('notifications.services.get_channel_layer', return_value=layer):
            self.assertFalse(services.broadcast_websocket('g', note))
            services._websocket_down_until = 0.0
            self.assertTrue(services.broadcast_websocket('g', note))
        self.assertEqual(layer.group_send.await_count, 1)

    def test_custom_send_stops_broadcasting_after_the_first_failure(self):
        for i in range(5):
            User.objects.create_user(username=f'98000000{i}', phone_number=f'98000000{i}')
        layer = mock.Mock()
        layer.group_send = mock.AsyncMock(side_effect=ConnectionError('Timeout connecting to server'))
        with mock.patch('notifications.services.get_channel_layer', return_value=layer), \
                self.assertLogs('notifications.services', level='ERROR'):
            res = self.api(self.admin).post(BASE + 'admin/send/', {'title': 'Hi', 'message': 'There', 'audience': 'ALL_CUSTOMERS'}, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(layer.group_send.await_count, 1)
        self.assertEqual(Notification.objects.filter(title='Hi').count(), 6)


# --------------------------------------------------------------------------- admin settings API
class AdminSettingsApiTests(NotificationBase):
    def test_only_admins_can_use_the_admin_endpoints(self):
        for method, url in (('get', 'admin/settings/'), ('patch', 'admin/channels/'), ('patch', 'admin/rules/customer.order_placed/'),
                            ('get', 'admin/audience/'), ('get', 'admin/send/'), ('post', 'admin/send/')):
            self.assertIn(getattr(self.api(None), method)(BASE + url).status_code, (401, 403), url)
            self.assertEqual(getattr(self.api(self.customer), method)(BASE + url).status_code, 403, url)

    def test_settings_lists_every_message_grouped_by_audience(self):
        res = self.api(self.admin).get(BASE + 'admin/settings/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual([g['audience'] for g in res.data['groups']], ['CUSTOMER', 'ADMIN', 'DELIVERY'])
        self.assertEqual(sum(len(g['rules']) for g in res.data['groups']), len(EVENTS))
        self.assertEqual(res.data['channels'], {'push_enabled': True, 'whatsapp_enabled': True})
        rows = {r['key']: r for g in res.data['groups'] for r in g['rules']}
        self.assertTrue(rows['customer.order_placed']['whatsapp_available'])
        self.assertFalse(rows['customer.payment_successful']['whatsapp_available'])
        self.assertIn('firebase_configured', res.data)

    def test_missing_rules_are_recreated_on_view(self):
        NotificationRule.objects.filter(key='admin.low_stock_alert').delete()
        res = self.api(self.admin).get(BASE + 'admin/settings/')
        keys = {r['key'] for g in res.data['groups'] for r in g['rules']}
        self.assertIn('admin.low_stock_alert', keys)

    def test_toggle_a_rule_and_it_takes_effect_immediately(self):
        admin = self.api(self.admin)
        res = admin.patch(BASE + 'admin/rules/customer.order_placed/', {'push_enabled': False}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertFalse(res.data['push_enabled'])
        services.notify_user(self.customer, 'Order Placed', 'm', 'ORDER', self.order)
        self.assertEqual(self.fake.sent, [])
        admin.patch(BASE + 'admin/rules/customer.order_placed/', {'push_enabled': True}, format='json')
        services.notify_user(self.customer, 'Order Placed', 'm', 'ORDER', self.order)
        self.assertEqual(len(self.fake.sent), 1)

    def test_whatsapp_cannot_be_toggled_for_messages_that_have_none(self):
        res = self.api(self.admin).patch(BASE + 'admin/rules/customer.payment_successful/', {'whatsapp_enabled': False}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('whatsapp_enabled', res.data)
        self.assertEqual(self.api(self.admin).patch(BASE + 'admin/rules/nope/', {}, format='json').status_code, 404)

    def test_master_switches_validate_and_save(self):
        admin = self.api(self.admin)
        res = admin.patch(BASE + 'admin/channels/', {'whatsapp_enabled': False}, format='json')
        self.assertEqual(res.data, {'push_enabled': True, 'whatsapp_enabled': False})
        self.assertEqual(admin.patch(BASE + 'admin/channels/', {'push_enabled': 'maybe'}, format='json').status_code, 400)
        self.assertFalse(NotificationChannelSetting.get_solo().whatsapp_enabled)


# --------------------------------------------------------------------------- custom notifications
class CustomNotificationTests(NotificationBase):
    def setUp(self):
        super().setUp()
        self.customer2 = User.objects.create_user(username='9333333333', phone_number='+91 93333 33333')
        self.no_device = User.objects.create_user(username='9444444444', phone_number='9444444444')
        self.inactive = User.objects.create_user(username='9555555555', phone_number='9555555555', is_active=False)
        DeviceToken.objects.create(user=self.customer2, token='cust2-token')
        DeviceToken.objects.create(user=self.customer2, token='cust2-second-device')
        DeviceToken.objects.create(user=self.inactive, token='inactive-token')
        self.dairy = make_main('Dairy')
        self.milk = make_sub(self.dairy, 'Milk')
        self.product = make_product(self.dairy, 'Full Cream Milk', subcategory=self.milk)

    def send(self, **payload):
        body = {'title': 'Weekend sale', 'message': '20% off dairy', 'audience': 'ALL_CUSTOMERS'}
        body.update(payload)
        return self.api(self.admin).post(BASE + 'admin/send/', body, format='json')

    def test_send_to_all_customers_saves_in_app_and_pushes_to_every_device(self):
        res = self.send(link_type='CATEGORY', category=str(self.milk.id))
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['recipients_count'], 3)                    # staff and inactive users are excluded
        self.assertEqual((res.data['devices_count'], res.data['push_sent'], res.data['push_failed']), (3, 3, 0))
        self.assertEqual(res.data['link'], f'/shop?category=dairy&subcategory={self.milk.slug}')
        self.assertEqual(res.data['push_status'], 'sent')
        notes = Notification.objects.filter(title='Weekend sale')
        self.assertEqual(notes.count(), 3)
        self.assertEqual(set(notes.values_list('type', flat=True)), {'OFFER'})
        self.assertEqual(set(notes.values_list('link', flat=True)), {res.data['link']})
        self.assertFalse(notes.filter(user__in=[self.admin, self.inactive]).exists())
        message = self.fake.multicasts[0]
        self.assertEqual(sorted(message.tokens), ['cust-token', 'cust2-second-device', 'cust2-token'])
        self.assertEqual(message.data['link'], res.data['link'])
        self.assertEqual(message.notification.title, 'Weekend sale')
        self.assertEqual(message.android.notification.channel_id, 'qiyam_default')

    def test_each_destination_type_resolves_to_a_path(self):
        cases = [
            ({'link_type': 'NONE'}, '/notifications'),
            ({'link_type': 'CATEGORY', 'category': str(self.dairy.id)}, '/shop?category=dairy'),
            ({'link_type': 'PRODUCT', 'product': str(self.product.id)}, f'/product/{self.product.slug}'),
            ({'link_type': 'PAGE', 'link_value': '/wallet'}, '/wallet'),
            ({'link_type': 'URL', 'link_value': 'https://example.com/offer'}, 'https://example.com/offer'),
        ]
        for extra, expected in cases:
            self.assertEqual(self.send(**extra).data['link'], expected, extra)

    def test_test_audience_only_reaches_the_admin(self):
        res = self.send(audience='TEST')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['recipients_count'], 1)
        self.assertEqual(list(Notification.objects.filter(title='Weekend sale').values_list('user', flat=True)), [self.admin.id])
        self.assertEqual(self.fake.multicasts[0].tokens, ['admin-token'])

    def test_selected_customers_match_on_the_last_ten_digits(self):
        res = self.send(audience='SELECTED', phones='9333333333, +91 91111 11111\n98989 89898')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['recipients_count'], 2)
        self.assertEqual(res.data['unmatched_phones'], ['9898989898'])
        self.assertEqual(set(Notification.objects.filter(title='Weekend sale').values_list('user', flat=True)),
                         {self.customer.id, self.customer2.id})

    def test_validation_errors_are_readable(self):
        self.assertIn('title', self.send(title='   ').data)
        self.assertIn('message', self.send(message='').data)
        self.assertIn('phones', self.send(audience='SELECTED', phones='').data)
        self.assertIn('phones', self.send(audience='SELECTED', phones='9000000099').data)      # nobody has that number
        self.assertIn('category', self.send(link_type='CATEGORY').data)
        self.assertIn('product', self.send(link_type='PRODUCT').data)
        for bad in ('wallet', '//evil.com', 'javascript:alert(1)'):
            self.assertIn('link_value', self.send(link_type='PAGE', link_value=bad).data, bad)
        self.assertIn('link_value', self.send(link_type='URL', link_value='ftp://x').data)
        self.assertIn('message', self.send(message='x' * 501).data)
        self.assertEqual(Notification.objects.filter(title='Weekend sale').count(), 0)

    def test_in_app_only_send_does_not_push(self):
        res = self.send(send_push=False)
        self.assertEqual(res.status_code, 201)
        self.assertEqual((res.data['push_status'], res.data['push_sent']), ('skipped', 0))
        self.assertEqual(self.fake.multicasts, [])
        self.assertEqual(Notification.objects.filter(title='Weekend sale').count(), 3)

    def test_master_push_switch_blocks_the_push_but_not_the_in_app_message(self):
        self.set_channels(push_enabled=False)
        res = self.send()
        self.assertEqual(res.data['push_status'], 'push_switched_off')
        self.assertEqual(self.fake.multicasts, [])
        self.assertEqual(Notification.objects.filter(title='Weekend sale').count(), 3)

    def test_firebase_not_configured_is_reported_not_crashed(self):
        with mock.patch('notifications.services._firebase_messaging', return_value=None):
            res = self.send()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['push_status'], 'firebase_not_configured')
        self.assertEqual(Notification.objects.filter(title='Weekend sale').count(), 3)

    def test_failed_devices_are_counted_and_dead_tokens_removed(self):
        self.fake.dead_tokens = {'cust2-token'}
        res = self.send()
        self.assertEqual((res.data['push_sent'], res.data['push_failed']), (2, 1))
        self.assertFalse(DeviceToken.objects.filter(token='cust2-token').exists())
        self.assertTrue(DeviceToken.objects.filter(token='cust2-second-device').exists())

    def test_large_sends_are_split_into_batches_of_500(self):
        DeviceToken.objects.bulk_create([DeviceToken(user=self.customer, token=f't{i}') for i in range(1100)])
        res = self.send()
        self.assertEqual(res.status_code, 201)
        self.assertEqual([len(m.tokens) for m in self.fake.multicasts], [500, 500, 103])

    def test_history_and_audience_counts(self):
        self.send()
        self.send(audience='TEST', title='Just testing')
        history = self.api(self.admin).get(BASE + 'admin/send/')
        self.assertEqual([h['title'] for h in history.data], ['Just testing', 'Weekend sale'])
        self.assertEqual(history.data[1]['recipients_count'], 3)
        counts = self.api(self.admin).get(BASE + 'admin/audience/').data
        self.assertEqual(counts, {'customers': 3, 'customers_with_devices': 2})
        check = self.api(self.admin).get(BASE + 'admin/audience/', {'phones': '9333333333, 9898989898'}).data
        self.assertEqual((check['matched'], check['with_devices'], check['unmatched_phones']), (1, 1, ['9898989898']))

    def test_customers_see_it_in_their_notification_list_with_the_link(self):
        self.send(link_type='PAGE', link_value='/wallet')
        res = self.api(self.customer).get(BASE)
        rows = res.data['results'] if isinstance(res.data, dict) else res.data
        self.assertEqual((rows[0]['title'], rows[0]['link'], rows[0]['type']), ('Weekend sale', '/wallet', 'OFFER'))
        self.assertEqual(CustomNotification.objects.get(title='Weekend sale').created_by, self.admin)


# --------------------------------------------------------------------------- basic models and endpoints
class NotificationModelTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='9000000090', phone_number='9000000090')

    def test_create_notification_defaults(self):
        n = Notification.objects.create(user=self.user, title='Test', message='Hello', type='SYSTEM')
        self.assertFalse(n.is_read)
        self.assertEqual(n.link, '')

    def test_device_token_is_unique_across_the_table(self):
        from django.db import IntegrityError, transaction
        DeviceToken.objects.create(user=self.user, token='tok-abc', platform='WEB')
        with self.assertRaises(IntegrityError), transaction.atomic():
            DeviceToken.objects.create(user=self.user, token='tok-abc', platform='ANDROID')

    def test_channel_settings_are_a_single_row_switched_on(self):
        first, second = NotificationChannelSetting.get_solo(), NotificationChannelSetting.get_solo()
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(NotificationChannelSetting.objects.count(), 1)
        self.assertTrue(first.push_enabled and first.whatsapp_enabled)


class NotificationEndpointTests(NotificationBase):
    """The customer-facing endpoints the apps call: list, summary (bell badge), mark-read and device registration."""

    def make(self, user=None, **kw):
        defaults = dict(user=user or self.customer, title='Hello', message='World', type='SYSTEM')
        defaults.update(kw)
        return Notification.objects.create(**defaults)

    def rows(self, res):
        return res.data['results'] if isinstance(res.data, dict) else res.data

    # ---- list ---------------------------------------------------------------------------------
    def test_list_returns_only_my_notifications_newest_first(self):
        old = self.make(title='Old')
        new = self.make(title='New')
        self.make(user=self.admin, title='Not mine')
        res = self.api(self.customer).get(BASE)
        self.assertEqual(res.status_code, 200)
        self.assertEqual([r['title'] for r in self.rows(res)], ['New', 'Old'])
        self.assertTrue(old.pk < new.pk)

    def test_login_is_required(self):
        for method, url in (('get', ''), ('get', 'summary/'), ('post', 'mark-read/'), ('post', 'devices/')):
            res = getattr(self.api(None), method)(BASE + url)
            self.assertIn(res.status_code, (401, 403), url)

    # ---- bell badge ---------------------------------------------------------------------------
    def test_summary_counts_only_my_unread_notifications(self):
        self.make()
        self.make(is_read=True)
        self.make(user=self.admin)
        res = self.api(self.customer).get(BASE + 'summary/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data, {'unread_count': 1})

    # ---- mark as read -------------------------------------------------------------------------
    def test_mark_read_marks_all_of_mine_and_nobody_elses(self):
        self.make()
        self.make(title='Another')
        theirs = self.make(user=self.admin)
        res = self.api(self.customer).post(BASE + 'mark-read/')
        self.assertEqual(res.status_code, 200)
        self.assertFalse(Notification.objects.filter(user=self.customer, is_read=False).exists())
        theirs.refresh_from_db()
        self.assertFalse(theirs.is_read)
        self.assertEqual(self.api(self.customer).get(BASE + 'summary/').data['unread_count'], 0)

    # ---- device registration (web token / Android token) ---------------------------------------
    def test_register_a_device_token(self):
        res = self.api(self.customer).post(BASE + 'devices/', {'token': 'fcm-test-token-xyz', 'platform': 'ANDROID', 'device_name': 'Pixel'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        saved = DeviceToken.objects.get(token='fcm-test-token-xyz')
        self.assertEqual((saved.user_id, saved.platform, saved.device_name), (self.customer.id, 'ANDROID', 'Pixel'))

    def test_registering_the_same_token_again_is_harmless(self):
        payload = {'token': 'fcm-duplicate-token', 'platform': 'WEB'}
        client = self.api(self.customer)
        self.assertEqual(client.post(BASE + 'devices/', payload, format='json').status_code, 200)
        self.assertEqual(client.post(BASE + 'devices/', payload, format='json').status_code, 200)
        self.assertEqual(DeviceToken.objects.filter(token='fcm-duplicate-token').count(), 1)

    def test_a_token_moves_to_whoever_logs_in_on_that_device_next(self):
        self.api(self.customer).post(BASE + 'devices/', {'token': 'shared-browser', 'platform': 'WEB'}, format='json')
        self.api(self.partner).post(BASE + 'devices/', {'token': 'shared-browser', 'platform': 'WEB'}, format='json')
        self.assertEqual(DeviceToken.objects.get(token='shared-browser').user_id, self.partner.id)   # no pushes to the previous user

    def test_a_token_is_required(self):
        res = self.api(self.customer).post(BASE + 'devices/', {'platform': 'WEB'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('token', res.data)

    def test_the_old_wrong_urls_really_do_not_exist(self):
        # Guards against a test file calling endpoints the app never had (these returned 404).
        for url in ('mark-all-read/', 'device-token/', 'unread-count/'):
            self.assertEqual(self.api(self.customer).post(BASE + url).status_code, 404, url)