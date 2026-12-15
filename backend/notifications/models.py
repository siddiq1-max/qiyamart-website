from django.conf import settings
from django.db import models


class DeviceToken(models.Model):
    PLATFORM_CHOICES = [('WEB', 'Web'), ('ANDROID', 'Android')]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='device_tokens')
    device_name = models.CharField(max_length=120, blank=True)
    platform = models.CharField(max_length=20, choices=PLATFORM_CHOICES, default='WEB')
    token = models.TextField(unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class Notification(models.Model):
    TYPE_CHOICES = [
        ('ORDER', 'Order'), ('PAYMENT', 'Payment'), ('DELIVERY', 'Delivery'),
        ('OFFER', 'Offer'), ('COUPON', 'Coupon'), ('REFUND', 'Refund'), ('SYSTEM', 'System'),
    ]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='notifications')
    title = models.CharField(max_length=160)
    message = models.TextField()
    type = models.CharField(max_length=20, choices=TYPE_CHOICES, default='SYSTEM')
    order_id = models.UUIDField(null=True, blank=True)
    # Where tapping the notification opens (an app path like /shop?category=dairy, or a web address)
    link = models.CharField(max_length=500, blank=True, default='')
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class NotificationChannelSetting(models.Model):
    """Master switches (one row). Turning one off silences that channel for every automatic message."""
    push_enabled = models.BooleanField(default=True)
    whatsapp_enabled = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return 'Notification channels'


class NotificationRule(models.Model):
    """On/off switches for one automatic message (see notifications.catalog.EVENTS)."""
    AUDIENCE_CHOICES = [('CUSTOMER', 'Customer'), ('ADMIN', 'Admin'), ('DELIVERY', 'Delivery partner')]
    key = models.CharField(max_length=80, unique=True)
    audience = models.CharField(max_length=10, choices=AUDIENCE_CHOICES)
    label = models.CharField(max_length=120)
    description = models.CharField(max_length=255, blank=True, default='')
    in_app_enabled = models.BooleanField(default=True)
    push_enabled = models.BooleanField(default=True)
    whatsapp_enabled = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['audience', 'id']

    def __str__(self):
        return f'{self.key} (in-app {self.in_app_enabled}, push {self.push_enabled}, whatsapp {self.whatsapp_enabled})'


class CustomNotification(models.Model):
    """A notification written and sent by an admin. Kept as a history of what was sent."""
    AUDIENCE_ALL = 'ALL_CUSTOMERS'
    AUDIENCE_SELECTED = 'SELECTED'
    AUDIENCE_TEST = 'TEST'
    AUDIENCE_CHOICES = [(AUDIENCE_ALL, 'All customers'), (AUDIENCE_SELECTED, 'Selected customers'), (AUDIENCE_TEST, 'Test (admin only)')]

    title = models.CharField(max_length=160)
    message = models.TextField()
    audience = models.CharField(max_length=20, choices=AUDIENCE_CHOICES, default=AUDIENCE_ALL)
    selected_phones = models.TextField(blank=True, default='')
    link_type = models.CharField(max_length=10, default='NONE')
    link = models.CharField(max_length=500, blank=True, default='')
    send_push = models.BooleanField(default=True)

    recipients_count = models.PositiveIntegerField(default=0)
    devices_count = models.PositiveIntegerField(default=0)
    push_sent = models.PositiveIntegerField(default=0)
    push_failed = models.PositiveIntegerField(default=0)

    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='custom_notifications')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.title