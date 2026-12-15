import uuid

from django.db import models
from orders.models import Order


class Payment(models.Model):
    GATEWAY_CHOICES = [
        ('CASHFREE', 'Cashfree'),
        ('PAYU', 'PayU'),
        ('STRIPE', 'Stripe'),
        ('WALLET', 'Wallet'),
        ('COD', 'Cash on Delivery'),
    ]
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('SUCCESS', 'Success'),
        ('FAILED', 'Failed'),
        ('REFUNDED', 'Refunded'),
    ]

    order = models.OneToOneField(Order, on_delete=models.PROTECT, related_name='payment')
    gateway = models.CharField(max_length=20, choices=GATEWAY_CHOICES, default='CASHFREE')
    transaction_id = models.CharField(max_length=100, unique=True, null=True, blank=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    provider_payment_id = models.CharField(max_length=100, null=True, blank=True)
    payment_mode = models.CharField(max_length=30, null=True, blank=True)
    bank_reference = models.CharField(max_length=100, null=True, blank=True)
    raw_response = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.gateway} {self.transaction_id or self.id} - {self.status}'


class PaymentIntent(models.Model):
    PURPOSE_CHOICES = [
        ('ORDER', 'Order Payment'),
        ('WALLET_TOPUP', 'Wallet Top-Up'),
    ]
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('SUCCESS', 'Success'),
        ('FAILED', 'Failed'),
        ('CANCELLED', 'Cancelled'),
    ]

    id = models.UUIDField(primary_key=True, editable=False, default=uuid.uuid4)
    user = models.ForeignKey('accounts.User', on_delete=models.CASCADE, related_name='payment_intents')
    purpose = models.CharField(max_length=20, choices=PURPOSE_CHOICES)
    reference_id = models.CharField(max_length=50, unique=True, db_index=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    metadata = models.JSONField(default=dict, blank=True)
    provider_payment_id = models.CharField(max_length=100, null=True, blank=True)
    provider_status = models.CharField(max_length=50, null=True, blank=True)
    raw_response = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.purpose} {self.reference_id} - {self.status}'
