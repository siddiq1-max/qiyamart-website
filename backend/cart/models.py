# apps/cart/models.py
import uuid
from decimal import Decimal
from django.db import models
from django.conf import settings
from products.models import Product

class Cart(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='cart')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Cart - {self.user.phone_number}"

class CartItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    variant_weight = models.CharField(max_length=50, blank=True, default='')
    variant_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    unit_multiplier = models.DecimalField(max_digits=10, decimal_places=4, default=Decimal('1.0000'))
    quantity = models.PositiveIntegerField(default=1)

    class Meta:
        unique_together = ('cart', 'product', 'variant_weight')
        
    def get_total_price(self):
        price = self.variant_price if self.variant_price is not None else (self.product.discount_price or self.product.price)
        return price * self.quantity
