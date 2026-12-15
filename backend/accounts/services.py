"""
Login OTP service.

The active code is stored in the database (hashed, with an expiry) - NOT in the server's memory cache.
A memory cache is private to one server process, so with more than one worker/instance the code saved by
one process could not be seen by the process that later checked it, and a correct code was rejected
(and counted as a failed attempt). The database is shared by every process.

Rules (unchanged): 60 s between requests, at most 5 codes per hour, a code is valid for 5 minutes, and 5 wrong
codes lock the number for 30 minutes.
"""
import hashlib
import hmac
import logging
import re
import secrets
import unicodedata

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from notifications.whatsapp import send_whatsapp_otp
from .models import OTPRateLimit

logger = logging.getLogger(__name__)

OTP_LENGTH = 6
OTP_TTL_SECONDS = 300
RESEND_COOLDOWN_SECONDS = 60
MAX_CODES_PER_HOUR = 5
MAX_WRONG_ATTEMPTS = 5
LOCKOUT_MINUTES = 30


# --------------------------------------------------------------------------- normalisation
def normalize_phone(raw):
    """'+91 98765-43210' -> '+919876543210' (spaces, dashes and brackets never change who someone is)."""
    value = str(raw or '').strip()
    digits = re.sub(r'\D', '', value)
    return ('+' if value.startswith('+') else '') + digits


def normalize_otp(raw):
    """'123 456', '123-456' or digits typed with another script (e.g. Arabic-Indic) -> '123456'."""
    digits = []
    for char in str(raw or ''):
        value = unicodedata.digit(char, None)
        if value is not None:
            digits.append(str(value))
    return ''.join(digits)


def _hash_otp(phone, otp):
    """Keyed hash, tied to the phone number, so a stored value is useless on its own."""
    return hmac.new(settings.SECRET_KEY.encode(), f'{phone}:{otp}'.encode(), hashlib.sha256).hexdigest()


def _new_code():
    return str(secrets.randbelow(900000) + 100000)    # 6 digits, cryptographically random


# --------------------------------------------------------------------------- sending
def request_otp(phone):
    """
    Create and send a fresh code. Returns (ok, payload, http_status).
    The limits check and the saving of the new code happen under one row lock, so two requests arriving at the
    same moment (double tap, retry) can never both pass and produce two different codes.
    """
    now = timezone.now()
    with transaction.atomic():
        limit, _ = OTPRateLimit.objects.select_for_update().get_or_create(phone_number=phone)
        limit.reset_hourly_if_needed()

        if limit.is_blocked():
            remaining = limit.remaining_block_seconds()
            minutes = max(1, remaining // 60)
            return False, {
                'error': f'Too many failed attempts or requests. Please try again in {minutes} minutes.',
                'retry_after': remaining,
            }, 429

        cooldown = limit.cooldown_seconds_left()
        if cooldown > 0:
            return False, {
                'error': f'Please wait {cooldown} seconds before requesting another OTP.',
                'retry_after': cooldown,
            }, 429

        if limit.otp_count >= MAX_CODES_PER_HOUR:
            limit.blocked_until = now + timezone.timedelta(hours=1)
            limit.save(update_fields=['blocked_until'])
            return False, {'error': 'Too many OTP requests. Account locked for 1 hour.', 'retry_after': 3600}, 429

        otp = _new_code()
        previous = (limit.otp_hash, limit.otp_expires_at, limit.last_otp_sent, limit.otp_count)
        limit.otp_hash = _hash_otp(phone, otp)
        limit.otp_expires_at = now + timezone.timedelta(seconds=OTP_TTL_SECONDS)
        limit.last_otp_sent = now
        limit.otp_count += 1
        limit.save(update_fields=['otp_hash', 'otp_expires_at', 'last_otp_sent', 'otp_count'])

    # The WhatsApp call happens outside the lock (it is a network request).
    wa_error = None
    try:
        result = send_whatsapp_otp(phone, otp)
        # send_whatsapp_otp returns (bool, error_detail) tuple
        if isinstance(result, tuple):
            delivered, wa_error = result
        else:
            delivered = bool(result)
    except Exception:  # noqa: BLE001
        logger.exception('Sending the login OTP failed for %s', phone)
        delivered = False

    if not delivered:
        # Nothing reached the customer: give the request back, so they can try again straight away.
        with transaction.atomic():
            limit = OTPRateLimit.objects.select_for_update().get(phone_number=phone)
            if limit.otp_hash == _hash_otp(phone, otp):     # still our code (nobody replaced it meanwhile)
                limit.otp_hash, limit.otp_expires_at, limit.last_otp_sent, limit.otp_count = previous[0], previous[1], previous[2], previous[3]
                limit.save(update_fields=['otp_hash', 'otp_expires_at', 'last_otp_sent', 'otp_count'])
        error_msg = 'We could not send the code on WhatsApp. Please try again.'
        if wa_error:
            logger.error('WhatsApp OTP send failure detail for %s: %s', phone, wa_error)
            error_msg = f'WhatsApp delivery failed: {wa_error}'
        return False, {'error': error_msg, 'code': 'send_failed'}, 502

    if settings.DEBUG:   # convenient while developing; never printed in production
        print(f"\n[DEV MODE] OTP for {phone}: {otp}\n")

    return True, {'message': 'New OTP sent successfully', 'retry_after': RESEND_COOLDOWN_SECONDS, 'reused': False}, 200


# --------------------------------------------------------------------------- checking
def verify_otp(phone, otp_input):
    """
    Check a code. Returns (ok, payload, http_status). Only a WRONG code counts against the customer: asking for
    a code that has expired, was never requested, or typing something that is not 6 digits does not.
    """
    code = normalize_otp(otp_input)
    if len(code) != OTP_LENGTH:
        return False, {'error': f'Enter the {OTP_LENGTH}-digit code.', 'code': 'otp_format'}, 400

    now = timezone.now()
    with transaction.atomic():
        limit, _ = OTPRateLimit.objects.select_for_update().get_or_create(phone_number=phone)

        if limit.is_blocked():
            remaining = limit.remaining_block_seconds()
            minutes = max(1, remaining // 60)
            return False, {
                'error': f'Account locked due to multiple failed attempts. Please try again in {minutes} minutes.',
                'retry_after': remaining,
            }, 429

        if not limit.otp_hash or not limit.otp_expires_at or now > limit.otp_expires_at:
            if limit.otp_hash:
                limit.otp_hash, limit.otp_expires_at = '', None
                limit.save(update_fields=['otp_hash', 'otp_expires_at'])
            return False, {'error': 'This code has expired. Please request a new one.', 'code': 'otp_expired'}, 400

        if hmac.compare_digest(limit.otp_hash, _hash_otp(phone, code)):
            # single use: the code is gone as soon as it has worked
            limit.otp_hash, limit.otp_expires_at = '', None
            limit.failed_attempts = 0
            limit.blocked_until = None
            limit.save(update_fields=['otp_hash', 'otp_expires_at', 'failed_attempts', 'blocked_until'])
            return True, None, 200

        limit.failed_attempts += 1
        if limit.failed_attempts >= MAX_WRONG_ATTEMPTS:
            limit.blocked_until = now + timezone.timedelta(minutes=LOCKOUT_MINUTES)
            limit.otp_hash, limit.otp_expires_at = '', None
            limit.save(update_fields=['failed_attempts', 'blocked_until', 'otp_hash', 'otp_expires_at'])
            return False, {
                'error': f'Account temporarily locked due to {MAX_WRONG_ATTEMPTS} failed OTP attempts. Try again in {LOCKOUT_MINUTES} minutes.',
                'retry_after': LOCKOUT_MINUTES * 60,
            }, 429

        limit.save(update_fields=['failed_attempts'])
        remaining_attempts = MAX_WRONG_ATTEMPTS - limit.failed_attempts
        return False, {
            'error': f'Invalid OTP. You have {remaining_attempts} attempt(s) remaining.',
            'failed_attempts': limit.failed_attempts,
            'code': 'otp_invalid',
        }, 400