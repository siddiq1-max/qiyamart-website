# adminpanel/models.py
from decimal import Decimal
from django.db import models

class StoreSetting(models.Model):
    store_name = models.CharField(max_length=100, default='Qiyam Mart')
    delivery_charge = models.DecimalField(max_digits=6, decimal_places=2, default=40.00)
    min_order_amount = models.DecimalField(max_digits=6, decimal_places=2, default=200.00)
    free_delivery_above = models.DecimalField(max_digits=6, decimal_places=2, default=999.00)
    support_phone = models.CharField(max_length=20, blank=True, default='+91 96453 45333')
    support_email = models.EmailField(blank=True, default='qiyammartonline@gmail.com')
    store_timing = models.CharField(max_length=100, blank=True, default='8:00 AM – 10:00 PM', help_text="Offline Store / Operating Timing")
    gst_number = models.CharField(max_length=20, blank=True, default='32CLRPM8316H1ZT', help_text="Store GSTIN")
    store_address = models.CharField(
        max_length=300, 
        blank=True, 
        default='Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323',
        help_text="Registered Shop / Business Address"
    )
    is_store_open = models.BooleanField(default=True)

    # Distance-Based Delivery Settings
    shop_latitude = models.DecimalField(max_digits=11, decimal_places=8, default=Decimal('11.4293175'))
    shop_longitude = models.DecimalField(max_digits=11, decimal_places=8, default=Decimal('75.7572085'))
    free_delivery_radius_km = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('5.00'))
    distance_base_charge = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('30.00'))
    distance_per_km_charge = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('10.00'))
    is_distance_charge_enabled = models.BooleanField(default=True)

    # Banner & Frontend Customization Settings
    hero_banner_title = models.CharField(max_length=200, default='Superfast Grocery Delivery')
    hero_banner_subtitle = models.CharField(max_length=300, default='Fresh groceries delivered to your doorstep in 10 minutes.')
    hero_banner_image = models.TextField(blank=True, default='')
    promo_banner_text = models.CharField(max_length=250, default='⚡ FLAT 20% OFF on your first order! Use code QIYAM20')
    promo_banner_active = models.BooleanField(default=True)

    def save(self, *args, **kwargs):
        # Force a single row in database (Singleton Pattern)
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class Banner(models.Model):
    """
    A home-page banner card managed from Admin > Store Settings.
    Several can be active at once (shown as a swipeable carousel). The optional button can open a
    category/subcategory, a product, an app page, or any web address.
    """
    THEME_CHOICES = [
        ('emerald', 'Green'),
        ('orange', 'Orange'),
        ('blue', 'Blue'),
        ('purple', 'Purple'),
        ('rose', 'Rose'),
        ('dark', 'Dark'),
    ]

    LINK_NONE = 'NONE'
    LINK_CATEGORY = 'CATEGORY'
    LINK_PRODUCT = 'PRODUCT'
    LINK_PAGE = 'PAGE'
    LINK_URL = 'URL'
    LINK_CHOICES = [
        (LINK_NONE, 'No button'),
        (LINK_CATEGORY, 'Category / subcategory'),
        (LINK_PRODUCT, 'Product'),
        (LINK_PAGE, 'App page'),
        (LINK_URL, 'Web address'),
    ]

    badge_text = models.CharField(max_length=60, blank=True, default='')
    title = models.CharField(max_length=120)
    subtitle = models.CharField(max_length=250, blank=True, default='')
    # Uploaded file, or an externally hosted link stored as the file name (same approach as category images)
    image = models.ImageField(upload_to='banners/', max_length=2000, blank=True, null=True)
    theme = models.CharField(max_length=20, choices=THEME_CHOICES, default='emerald')

    button_text = models.CharField(max_length=40, blank=True, default='')
    link_type = models.CharField(max_length=10, choices=LINK_CHOICES, default=LINK_NONE)
    category = models.ForeignKey('products.Category', null=True, blank=True, on_delete=models.SET_NULL, related_name='banners')
    product = models.ForeignKey('products.Product', null=True, blank=True, on_delete=models.SET_NULL, related_name='banners')
    link_value = models.CharField(max_length=500, blank=True, default='')   # app page path or web address

    is_active = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['display_order', 'id']

    def __str__(self):
        return self.title


class DeliverySlot(models.Model):
    """
    Configurable delivery time slots (e.g. Express 10-15 mins, Morning 7-10, Afternoon 2-3, Evening 5-7).
    Admin can set extra charge (e.g. ₹20 for Express) and toggle availability on/off.
    """
    name = models.CharField(max_length=100, help_text="e.g. Express Delivery, Morning Slot, Evening Slot")
    time_window = models.CharField(max_length=100, help_text="e.g. 10-15 mins, 7:00 AM - 10:00 AM")
    extra_charge = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('0.00'), help_text="Extra surcharge for this slot in ₹")
    is_active = models.BooleanField(default=True, db_index=True, help_text="If turned off, hidden at checkout")
    display_order = models.PositiveIntegerField(default=0, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['display_order', 'id']

    def __str__(self):
        charge_str = f" (+₹{self.extra_charge})" if self.extra_charge > 0 else ""
        return f"{self.name} ({self.time_window}){charge_str}"

