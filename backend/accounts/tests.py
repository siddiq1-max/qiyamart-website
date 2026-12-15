from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import OTPRateLimit
from .services import normalize_otp, normalize_phone

SEND = '/api/v1/accounts/auth/send-otp/'
VERIFY = '/api/v1/accounts/auth/verify-otp/'
PHONE = '+919876543210'


class OTPBase(TestCase):
    def setUp(self):
        patcher = mock.patch('accounts.services.send_whatsapp_otp', return_value=True)
        self.whatsapp = patcher.start()
        self.addCleanup(patcher.stop)
        self.client = APIClient()

    def send(self, phone=PHONE):
        return self.client.post(SEND, {'phone_number': phone}, format='json')

    def verify(self, otp, phone=PHONE, **extra):
        return self.client.post(VERIFY, {'phone_number': phone, 'otp': otp, **extra}, format='json')

    def last_code(self):
        """The code that was handed to WhatsApp (what the customer actually received)."""
        return self.whatsapp.call_args[0][1]

    def allow_resend(self, phone=PHONE):
        OTPRateLimit.objects.filter(phone_number=phone).update(last_otp_sent=timezone.now() - timedelta(seconds=120))


class NormalisationTests(TestCase):
    def test_phone_and_code_formats_are_tolerated(self):
        self.assertEqual(normalize_phone(' +91 98765-43210 '), '+919876543210')
        self.assertEqual(normalize_phone('(98765) 43210'), '9876543210')
        self.assertEqual(normalize_otp('123 456'), '123456')
        self.assertEqual(normalize_otp('123-456\n'), '123456')
        self.assertEqual(normalize_otp('\u0661\u0662\u0663\u0664\u0665\u0666'), '123456')   # Arabic-Indic digits
        self.assertEqual(normalize_otp(None), '')


class SendOTPTests(OTPBase):
    def test_the_first_request_for_a_brand_new_phone_is_accepted(self):
        # used to be refused with "Please wait 60 seconds": the row was stamped "just sent" when it was created
        res = self.send()
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['retry_after'], 60)
        self.whatsapp.assert_called_once()

    def test_the_code_is_six_digits_and_not_stored_in_plain_text(self):
        self.send()
        code = self.last_code()
        self.assertRegex(code, r'^[1-9]\d{5}$')
        row = OTPRateLimit.objects.get(phone_number=PHONE)
        self.assertNotIn(code, row.otp_hash)
        self.assertEqual(len(row.otp_hash), 64)
        self.assertGreater(row.otp_expires_at, timezone.now() + timedelta(seconds=290))

    def test_cooldown_blocks_a_second_request_and_sends_only_one_message(self):
        self.send()
        res = self.send()
        self.assertEqual(res.status_code, 429)
        self.assertIn('retry_after', res.data)
        self.assertEqual(self.whatsapp.call_count, 1)             # a double tap can never produce two codes

    def test_a_new_code_replaces_the_old_one(self):
        self.send()
        first = self.last_code()
        self.allow_resend()
        with mock.patch('accounts.services._new_code', return_value='654321'):
            self.send()
        self.assertEqual(self.verify(first).status_code, 400)                # the old code no longer works
        self.assertEqual(self.verify('654321').status_code, 200)

    def test_at_most_five_codes_per_hour_then_a_one_hour_lock(self):
        for _ in range(5):
            self.assertEqual(self.send().status_code, 200)
            self.allow_resend()
        res = self.send()
        self.assertEqual(res.status_code, 429)
        self.assertEqual(res.data['retry_after'], 3600)

    def test_whatsapp_failure_is_reported_and_does_not_use_up_the_cooldown(self):
        self.whatsapp.return_value = False
        res = self.send()
        self.assertEqual(res.status_code, 502)
        self.assertEqual(res.data['code'], 'send_failed')
        row = OTPRateLimit.objects.get(phone_number=PHONE)
        self.assertEqual((row.otp_hash, row.otp_count), ('', 0))
        self.assertIsNone(row.last_otp_sent)
        self.whatsapp.return_value = True
        self.assertEqual(self.send().status_code, 200)                       # can retry straight away
        self.assertEqual(self.verify(self.last_code()).status_code, 200)

    def test_whatsapp_exception_is_handled_too(self):
        self.whatsapp.side_effect = RuntimeError('network down')
        with self.assertLogs('accounts.services', level='ERROR'):          # logged on purpose
            self.assertEqual(self.send().status_code, 502)

    def test_phone_formatting_does_not_matter(self):
        self.assertEqual(self.send('+91 98765 43210').status_code, 200)
        self.assertEqual(self.whatsapp.call_args[0][0], '+919876543210')
        self.assertEqual(self.send('abc').status_code, 400)
        self.assertEqual(self.send('12').status_code, 400)


class VerifyOTPTests(OTPBase):
    def test_correct_code_logs_in_and_creates_the_customer(self):
        self.send()
        res = self.verify(self.last_code(), name='Asha')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['access'] and res.data['refresh'])
        self.assertTrue(res.data['is_new_user'])
        self.assertEqual(res.data['user']['phone_number'], PHONE)
        self.assertEqual(res.data['user']['first_name'], 'Asha')

    def test_a_correct_code_works_even_when_another_server_process_handles_the_request(self):
        """The reported bug: the code lived in per-process memory, so a different worker rejected it."""
        self.send()
        code = self.last_code()
        cache.clear()                     # what a different worker's (empty) memory looks like
        res = self.verify(code)
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(OTPRateLimit.objects.get(phone_number=PHONE).failed_attempts, 0)

    def test_the_code_works_only_once(self):
        self.send()
        code = self.last_code()
        self.assertEqual(self.verify(code).status_code, 200)
        res = self.verify(code)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data['code'], 'otp_expired')

    def test_returning_customer_is_logged_in_not_duplicated(self):
        self.send()
        self.verify(self.last_code(), name='Asha')
        self.allow_resend()
        self.send()
        res = self.verify(self.last_code(), name='Different')
        self.assertEqual((res.status_code, res.data['is_new_user'], res.data['user']['first_name']), (200, False, 'Asha'))

    def test_pasted_code_with_spaces_and_a_differently_formatted_phone_still_verify(self):
        self.send('+91 98765 43210')
        code = self.last_code()
        res = self.verify(f'{code[:3]} {code[3:]}', phone='+919876543210')
        self.assertEqual(res.status_code, 200, res.data)

    def test_wrong_code_counts_down_and_five_wrong_codes_lock_the_number(self):
        self.send()
        wrong = '000000' if self.last_code() != '000000' else '111111'
        for expected_left in (4, 3, 2, 1):
            res = self.verify(wrong)
            self.assertEqual(res.status_code, 400)
            self.assertEqual(res.data['code'], 'otp_invalid')
            self.assertIn(f'{expected_left} attempt', res.data['error'])
        res = self.verify(wrong)
        self.assertEqual(res.status_code, 429)
        self.assertEqual(res.data['retry_after'], 1800)
        # locked: even the real code is refused, and a new one cannot be requested
        self.assertEqual(self.verify('123456').status_code, 429)
        self.assertEqual(self.send().status_code, 429)

    def test_expired_or_missing_codes_never_count_against_the_customer(self):
        for _ in range(10):                                                  # never requested a code
            res = self.verify('123456')
            self.assertEqual((res.status_code, res.data['code']), (400, 'otp_expired'))
        self.send()
        OTPRateLimit.objects.filter(phone_number=PHONE).update(otp_expires_at=timezone.now() - timedelta(seconds=1))
        for _ in range(10):
            self.assertEqual(self.verify(self.last_code()).data['code'], 'otp_expired')
        row = OTPRateLimit.objects.get(phone_number=PHONE)
        self.assertEqual(row.failed_attempts, 0)
        self.assertFalse(row.is_blocked())
        # and they can simply ask for a new one
        self.allow_resend()
        self.send()
        self.assertEqual(self.verify(self.last_code()).status_code, 200)

    def test_not_six_digits_is_a_format_message_not_a_failed_attempt(self):
        self.send()
        for bad in ('12345', '1234567', 'abcdef', ''):
            res = self.verify(bad)
            self.assertEqual(res.status_code, 400, bad)
        self.assertEqual(OTPRateLimit.objects.get(phone_number=PHONE).failed_attempts, 0)
        self.assertEqual(self.verify('12345').data['code'], 'otp_format')

    def test_a_code_is_only_good_for_its_own_phone_number(self):
        self.send()
        code = self.last_code()
        other = '+919111111111'
        self.client.post(SEND, {'phone_number': other}, format='json')
        res = self.verify(code, phone=other)
        self.assertEqual(res.status_code, 400)

    def test_success_clears_earlier_wrong_attempts(self):
        self.send()
        wrong = '000000' if self.last_code() != '000000' else '111111'
        self.verify(wrong)
        self.verify(wrong)
        self.assertEqual(self.verify(self.last_code()).status_code, 200)
        self.assertEqual(OTPRateLimit.objects.get(phone_number=PHONE).failed_attempts, 0)

    def test_staff_account_gets_the_admin_role(self):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        User.objects.create_user(username=PHONE, phone_number=PHONE, is_staff=True)
        self.send()
        res = self.verify(self.last_code())
        self.assertEqual(res.data['user']['role'], 'ADMIN')

    def test_otp_is_never_printed_unless_debug(self):
        with mock.patch('builtins.print') as printed, self.settings(DEBUG=False):
            self.send()
        printed.assert_not_called()


class TokenRefreshTests(OTPBase):
    REFRESH_URL = '/api/v1/accounts/auth/token/refresh/'

    def test_refresh_endpoint_returns_valid_access_token(self):
        self.send()
        login_res = self.verify(self.last_code(), name='Asha')
        self.assertEqual(login_res.status_code, 200)
        refresh_token = login_res.data['refresh']

        refresh_res = self.client.post(self.REFRESH_URL, {'refresh': refresh_token}, format='json')
        self.assertEqual(refresh_res.status_code, 200, refresh_res.data)
        new_access = refresh_res.data.get('access')
        self.assertTrue(new_access)

        # Fresh token works on both authenticated and public storefront endpoints
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {new_access}')
        self.assertEqual(self.client.get('/api/v1/accounts/auth/profile/').status_code, 200)
        self.assertEqual(self.client.get('/api/v1/catalog/categories/?tree=true').status_code, 200)

    def test_invalid_refresh_token_is_rejected(self):
        res = self.client.post(self.REFRESH_URL, {'refresh': 'not-a-valid-token'}, format='json')
        self.assertEqual(res.status_code, 401)
