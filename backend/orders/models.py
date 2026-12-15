import uuid
from decimal import Decimal
from django.db import models
from django.conf import settings
from products.models import Product

class Order(models.Model):
    ORDER_TYPE_CHOICES = [
        ('ONLINE', 'Online Store'),
        ('OFFLINE', 'Offline Store'),
    ]

    STATUS_CHOICES = [
        ('PLACED', 'Placed'),
        ('CONFIRMED', 'Confirmed'),
        ('PACKING', 'Packing'),
        ('OUT_FOR_DELIVERY', 'Out for Delivery'),
        ('DELIVERED', 'Delivered'),
        ('CANCELLED', 'Cancelled'),
    ]

    PAYMENT_METHOD_CHOICES = [
        ('COD', 'Cash on Delivery'),
        ('CASH', 'Cash'),
        ('UPI', 'UPI'),
        ('CARD', 'Card'),
        ('CASHFREE', 'Cashfree'),
        ('PAYU', 'PayU'),
        ('WALLET', 'Wallet'),
        ('WALLET_SPLIT', 'Wallet + Online/COD'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order_type = models.CharField(max_length=20, choices=ORDER_TYPE_CHOICES, default='ONLINE', db_index=True)
    offline_customer_name = models.CharField(max_length=150, blank=True, default='')
    offline_customer_phone = models.CharField(max_length=20, blank=True, default='')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='orders', null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PLACED')
    
    # Financial breakdown
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    taxable_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    tax = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    cgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    sgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    base_delivery_charge = models.DecimalField(max_digits=6, decimal_places=2, default=0.00)
    distance_delivery_charge = models.DecimalField(max_digits=6, decimal_places=2, default=0.00)
    slot_delivery_charge = models.DecimalField(max_digits=6, decimal_places=2, default=0.00)
    delivery_fee = models.DecimalField(max_digits=6, decimal_places=2, default=0.00)
    total = models.DecimalField(max_digits=10, decimal_places=2)

    # Distance and Location tracking
    shop_latitude = models.DecimalField(max_digits=11, decimal_places=8, null=True, blank=True)
    shop_longitude = models.DecimalField(max_digits=11, decimal_places=8, null=True, blank=True)
    customer_latitude = models.DecimalField(max_digits=11, decimal_places=8, null=True, blank=True)
    customer_longitude = models.DecimalField(max_digits=11, decimal_places=8, null=True, blank=True)
    delivery_distance_km = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    free_delivery_radius_km = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    
    # 🆕 Wallet & Payment tracking fields
    wallet_amount_used = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    remaining_payment_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHOD_CHOICES, default='COD')
    is_paid = models.BooleanField(default=False)
    
    shipping_address = models.ForeignKey(
        'accounts.Address', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='orders'
    )

    delivery_address = models.TextField()
    delivery_slot = models.CharField(max_length=100)
    
    delivery_otp = models.CharField(max_length=6, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True)
    variant_weight = models.CharField(max_length=50, blank=True, default='')
    unit_multiplier = models.DecimalField(max_digits=10, decimal_places=4, default=Decimal('1.0000'))
    quantity = models.PositiveIntegerField()
    price_at_purchase = models.DecimalField(max_digits=10, decimal_places=2)
    gst_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)

    @property
    def product_name(self):
        base_name = self.product.name if self.product else ''
        if self.variant_weight:
            return f"{base_name} ({self.variant_weight})"
        return base_name


class OfflineBill(Order):
    class Meta:
        proxy = True
        verbose_name = 'Offline Bill'
        verbose_name_plural = 'Offline Bills'

