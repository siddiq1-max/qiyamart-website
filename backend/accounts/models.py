from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models
from django.utils import timezone
import uuid

class CustomUserManager(UserManager):
    def create_user(self, phone_number, password=None, **extra_fields):
        username = extra_fields.pop('username', phone_number)
        user = self.model(
            username=username,
            phone_number=phone_number,
            **extra_fields
        )
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, phone_number, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)
        extra_fields.setdefault('role', 'ADMIN')
        extra_fields.setdefault('is_verified', True)

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        return self.create_user(phone_number, password, **extra_fields)

class User(AbstractUser):
    objects = CustomUserManager()
    ROLE_CHOICES = (
        ('CUSTOMER', 'Customer'),
        ('ADMIN', 'Admin'),
        ('DELIVERY', 'Delivery Partner'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    phone_number = models.CharField(max_length=15, unique=True, db_index=True)
    is_verified = models.BooleanField(default=False)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='CUSTOMER')
    
    USERNAME_FIELD = 'phone_number'
    REQUIRED_FIELDS = []

class Address(models.Model):
    LABEL_CHOICES = [
        ('HOME', 'Home'),
        ('WORK', 'Work'),
        ('OTHER', 'Other')
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, related_name='addresses', on_delete=models.CASCADE)
    label = models.CharField(max_length=50, choices=LABEL_CHOICES, default='HOME')
    
    # Detailed address fields
    house_name = models.CharField(max_length=255, blank=True, null=True)
    road = models.CharField(max_length=255, blank=True, null=True)
    area = models.CharField(max_length=255, blank=True, null=True)
    village = models.CharField(max_length=100, blank=True, null=True)
    panchayat = models.CharField(max_length=100, blank=True, null=True)
    taluk = models.CharField(max_length=100, blank=True, null=True)
    district = models.CharField(max_length=100, default='Kozhikode')
    state = models.CharField(max_length=100, default='Kerala')
    country = models.CharField(max_length=100, default='India')
    
    # Existing fallback fields
    street_address = models.TextField(blank=True, null=True)
    city = models.CharField(max_length=100, default='Kozhikode')
    pincode = models.CharField(max_length=20, blank=True, null=True)
    
    # Accurate coordinates (up to 8 decimal places)
    latitude = models.DecimalField(max_digits=11, decimal_places=8)
    longitude = models.DecimalField(max_digits=11, decimal_places=8)
    
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class OTPRateLimit(models.Model):
    """Tracks OTP request limits, retry cooldowns, and failed attempt lockouts per phone number."""
    phone_number = models.CharField(max_length=15, unique=True, db_index=True)
    otp_count = models.PositiveIntegerField(default=0)
    failed_attempts = models.PositiveIntegerField(default=0)
    # Set explicitly when a code is sent. (It used to be auto_now, which stamped the row at creation, so the very
    # first request for a new phone number looked like a repeat request and was refused.)
    last_otp_sent = models.DateTimeField(null=True, blank=True)
    # The active code is kept here (hashed, with an expiry) so every server process / worker sees the same one.
    otp_hash = models.CharField(max_length=64, blank=True, default='')
    otp_expires_at = models.DateTimeField(null=True, blank=True)
    hourly_reset_at = models.DateTimeField(default=timezone.now)
    blocked_until = models.DateTimeField(null=True, blank=True)

    def is_blocked(self):
        """Returns True if the user is locked out due to excessive failed attempts or hourly request limit."""
        if self.blocked_until and timezone.now() < self.blocked_until:
            return True
        return False

    def remaining_block_seconds(self):
        """Returns remaining seconds if blocked, else 0."""
        if self.blocked_until and timezone.now() < self.blocked_until:
            return int((self.blocked_until - timezone.now()).total_seconds())
        return 0

    def cooldown_seconds_left(self):
        """Calculates 60-second cooldown remaining since last OTP sent."""
        if not self.last_otp_sent:
            return 0
        elapsed = (timezone.now() - self.last_otp_sent).total_seconds()
        remaining = 60 - int(elapsed)
        return max(0, remaining)

    def reset_hourly_if_needed(self):
        """Resets the hourly OTP counter if 1 hour has elapsed (and saves it)."""
        if timezone.now() >= self.hourly_reset_at:
            self.otp_count = 0
            self.hourly_reset_at = timezone.now() + timezone.timedelta(hours=1)
            self.save(update_fields=['otp_count', 'hourly_reset_at'])
