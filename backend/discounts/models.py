import uuid
from django.db import models

class Coupon(models.Model):
    DISCOUNT_TYPE_CHOICES = (
        ('PERCENTAGE', 'Percentage'),
        ('FLAT', 'Flat Cash Amount'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=50, unique=True)
    discount_type = models.CharField(
        max_length=10, 
        choices=DISCOUNT_TYPE_CHOICES, 
        default='PERCENTAGE'
    )
    discount_percentage = models.DecimalField(
        max_digits=5, 
        decimal_places=2, 
        null=True, 
        blank=True
    )
    discount_amount = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        null=True, 
        blank=True,
        help_text="Flat cash discount amount (e.g., 100 for ₹100 off)"
    )
    is_active = models.BooleanField(default=True)
    show_in_cart = models.BooleanField(
            default=True, 
            help_text="If True, listed in cart drawer. If False, secret/hidden coupon (must be typed manually)."
        )
    created_at = models.DateTimeField(auto_now_add=True)
    

    def calculate_discount(self, order_total):
        """Helper method to calculate discount value for an order"""
        if self.discount_type == 'FLAT' and self.discount_amount:
            return min(self.discount_amount, order_total)
        elif self.discount_type == 'PERCENTAGE' and self.discount_percentage:
            return (order_total * self.discount_percentage) / 100
        return 0

    def __str__(self):
        if self.discount_type == 'FLAT':
            return f"{self.code} - ₹{self.discount_amount} OFF"
        return f"{self.code} - {self.discount_percentage}% OFF"