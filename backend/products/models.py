import uuid
import re
from decimal import Decimal
from django.core.exceptions import ValidationError
from django.utils.text import slugify
from django.db import models
from django.conf import settings


def calculate_unit_multiplier(variant_weight, stock_unit):
    """
    Calculates how much stock (in stock_unit) 1 unit of variant_weight represents.
    Example:
      stock_unit = 'kg', variant_weight = '1kg' -> 1.0
      stock_unit = 'kg', variant_weight = '500g' -> 0.5
      stock_unit = 'kg', variant_weight = '250g' -> 0.25
      stock_unit = 'L',  variant_weight = '500ml' -> 0.5
      stock_unit = 'g',  variant_weight = '1kg' -> 1000.0
      stock_unit = 'g',  variant_weight = '500g' -> 500.0
    """
    vw = str(variant_weight or '').lower().replace(' ', '')
    su = str(stock_unit or 'pcs').lower().strip()
    
    match = re.match(r'^([\d\.]+)\s*([a-zA-Z]+)?$', vw)
    if not match:
        return 1.0
    
    try:
        val = float(match.group(1))
    except (TypeError, ValueError):
        return 1.0
    unit = match.group(2) or ''
    
    if su == 'kg':
        if unit == 'kg':
            return val
        elif unit in ('g', 'gm', 'gms', 'gram', 'grams'):
            return val / 1000.0
    elif su in ('g', 'gm', 'gram'):
        if unit == 'kg':
            return val * 1000.0
        elif unit in ('g', 'gm', 'gms', 'gram', 'grams'):
            return val
    elif su in ('l', 'ltr', 'litre', 'liter'):
        if unit in ('l', 'ltr', 'litre', 'liter'):
            return val
        elif unit in ('ml', 'milliliter', 'millilitre'):
            return val / 1000.0
    elif su in ('ml',):
        if unit in ('l', 'ltr'):
            return val * 1000.0
        elif unit == 'ml':
            return val
            
    return val if unit == su else 1.0


def parse_variants(variants_input, stock_unit='pcs'):
    """
    Parses comma-separated variant string into a list of variant dicts.
    Supported formats:
      - '1kg: 60, 500g: 35'
      - '1kg: 60: 50, 500g: 35: 30' (weight: price: discount_price)
      - '1kg price 60 and 500g price 35'
      - '1kg - 60, 500g - 35'
    """
    if not variants_input:
        return []
    
    raw_chunks = [c.strip() for c in re.split(r'[,;]|\band\b', str(variants_input)) if c.strip()]
    results = []
    
    for chunk in raw_chunks:
        m = re.match(
            r'^([^:\-–₹]+?)(?::\s*|\s*price\s*|\s*[\-–]\s*|\s*₹\s*)(\d+(?:\.\d+)?)(?:\s*(?::|\s*[\-–]\s*)\s*(\d+(?:\.\d+)?))?$',
            chunk.strip(),
            re.IGNORECASE
        )
        if m:
            weight = m.group(1).strip()
            price = float(m.group(2).strip())
            disc = float(m.group(3).strip()) if m.group(3) else None
            mult = calculate_unit_multiplier(weight, stock_unit)
            var_dict = {
                'weight': weight,
                'price': price,
                'unit_multiplier': mult,
            }
            if disc is not None and disc > 0 and disc < price:
                var_dict['discount_price'] = disc
            results.append(var_dict)
    return results


class Category(models.Model):
    """
    Two-level catalog hierarchy:

        Main category (parent is NULL)  ->  Subcategory (parent = a main category)

    Existing rows keep working: they simply become main categories.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100, db_index=True)
    slug = models.SlugField(unique=True)
    # max_length is large so an externally hosted image URL can be stored instead of an uploaded file
    icon = models.ImageField(upload_to='categories/icons/', max_length=2000, blank=True, null=True)
    is_active = models.BooleanField(default=True)

    # --- hierarchy ---------------------------------------------------------
    parent = models.ForeignKey(
        'self',
        related_name='children',
        on_delete=models.PROTECT,   # a parent with subcategories cannot be deleted by accident
        null=True,
        blank=True,
        help_text="Leave empty for a main category. Select a main category to create a subcategory.",
    )
    description = models.TextField(blank=True, default='')
    display_order = models.PositiveIntegerField(default=0, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['display_order', 'name']
        verbose_name_plural = 'categories'

    def __str__(self):
        if self.parent_id:
            return f"{self.parent.name} > {self.name}"
        return self.name

    @property
    def is_subcategory(self):
        return self.parent_id is not None

    def clean(self):
        """Reject invalid parent/child relationships (also called from save())."""
        super().clean()
        if not self.parent_id:
            return

        if self.pk and self.parent_id == self.pk:
            raise ValidationError({'parent': 'A category cannot be its own parent.'})

        parent = self.parent
        # Only two levels are supported: Main category -> Subcategory.
        # This also makes circular relationships impossible.
        if parent.parent_id is not None:
            raise ValidationError({'parent': 'The parent must be a main category (subcategories cannot have subcategories).'})

        # A category that already has children cannot itself become a subcategory.
        if self.pk and Category.objects.filter(parent_id=self.pk).exists():
            raise ValidationError({'parent': 'This category already has subcategories, so it cannot be moved under another category.'})

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)


class Brand(models.Model):
    name = models.CharField(max_length=100, db_index=True)
    slug = models.SlugField(unique=True)

    def __str__(self):
        return self.name


class Product(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # Main category (always set, exactly as before). Deleting a category that still has
    # products is blocked instead of silently deleting the products.
    category = models.ForeignKey(Category, related_name='products', on_delete=models.PROTECT)
    # Subcategory (optional). Its parent must equal `category`.
    subcategory = models.ForeignKey(
        Category,
        related_name='subcategory_products',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
    )
    brand = models.ForeignKey(Brand, related_name='products', on_delete=models.SET_NULL, null=True, blank=True)
    
    name = models.CharField(max_length=255, db_index=True)
    slug = models.SlugField(max_length=255, unique=True)
    sku = models.CharField(max_length=64, unique=True, null=True, blank=True, db_index=True,
                           help_text="Stock keeping unit. Used to match products during bulk import.")
    description = models.TextField()
    
    price = models.DecimalField(max_digits=10, decimal_places=2)
    discount_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    # Discount limit per customer: max units each customer can buy at discount_price
    # 0 = unlimited (no limit enforced)
    discount_limit = models.PositiveIntegerField(
        default=0,
        help_text="Max units per customer at discount price. 0 = unlimited. Once reached for that customer, price reverts to full price."
    )
    gst_rate = models.DecimalField(
        max_digits=5, 
        decimal_places=2, 
        default=0.00,
        help_text="GST percentage (e.g., 0, 5, 12, 18, 28)"
    )
    
    stock = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        default=Decimal('0.00'),
        help_text="Stock quantity (supports decimals e.g. 10.0 or 9.5)"
    )
    stock_unit = models.CharField(
        max_length=20, 
        default='pcs', 
        blank=True,
        help_text="Scale/unit for stock (e.g. kg, g, L, ml, pcs, pack)"
    )
    barcode = models.CharField(max_length=100, unique=True, null=True, blank=True, db_index=True)
    weight = models.CharField(max_length=50, help_text="e.g., 500g, 1kg")
    
    # Comma-separated variants (e.g. "1kg: 60, 500g: 35") and structured JSON
    variants_text = models.CharField(
        max_length=500, 
        blank=True, 
        default='',
        help_text="Comma-separated variants e.g. '1kg: 60, 500g: 35'"
    )
    variants = models.JSONField(
        default=list, 
        blank=True,
        help_text="Structured variant list: [{'weight': '1kg', 'price': 60, 'unit_multiplier': 1.0}, ...]"
    )
    
    rating = models.DecimalField(max_digits=3, decimal_places=2, default=5.0)
    delivery_time = models.CharField(max_length=50, default="10-15 MINS")
    is_next_day_delivery = models.BooleanField(
        default=False, 
        db_index=True,
        help_text="Enable Next Day Delivery for this product"
    )
    
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [
            models.Index(fields=['name', 'category', 'is_active']),
            models.Index(fields=['category', 'subcategory', 'is_active'], name='prod_cat_sub_active_idx'),
            models.Index(fields=['is_next_day_delivery'], name='prod_next_day_idx'),
        ]

    def __str__(self):
        return self.name

    def clean(self):
        super().clean()
        errors = {}
        if self.category_id and self.category.parent_id is not None:
            errors['category'] = 'Select a main category here; use the subcategory field for subcategories.'
        if self.subcategory_id:
            sub = self.subcategory
            if sub.parent_id is None:
                errors['subcategory'] = 'The selected item is a main category, not a subcategory.'
            elif self.category_id and sub.parent_id != self.category_id:
                errors['subcategory'] = 'This subcategory does not belong to the selected main category.'
        if errors:
            raise ValidationError(errors)

    def get_user_discount_used(self, user):
        """Returns the number of discounted units already purchased by a specific user."""
        if not user or not user.is_authenticated:
            return 0
        prefetched = getattr(self, '_user_discount_usages', None)
        if prefetched is not None:
            return prefetched[0].discounted_quantity_used if prefetched else 0
        usage = ProductDiscountUsage.objects.filter(user=user, product=self).first()
        return usage.discounted_quantity_used if usage else 0

    def get_user_discount_remaining(self, user):
        """Returns the remaining discounted quota available for a specific user."""
        if not self.discount_price:
            return 0
        if self.discount_limit == 0:
            return None  # None indicates unlimited available discount
        used = self.get_user_discount_used(user)
        return max(0, self.discount_limit - used)

    def is_discount_available_for_user(self, user):
        """Checks if the discount is active and available for the specified user."""
        if not self.discount_price:
            return False
        if self.discount_limit == 0:
            return True
        remaining = self.get_user_discount_remaining(user)
        return remaining is None or remaining > 0

    @property
    def image(self):
        """Compatibility property returning the primary/first ProductImage FieldFile."""
        primary = self.images.filter(is_primary=True).first() or self.images.first()
        return primary.image if primary else None

    @property
    def primary_image_url(self):
        """Returns the absolute or raw URL of the primary/first product image."""
        primary = self.images.filter(is_primary=True).first() or self.images.first()
        if not primary or not primary.image:
            return None
        image_str = str(primary.image).strip()
        if image_str.startswith(('http://', 'https://', 'data:')):
            return image_str
        if hasattr(primary.image, 'url'):
            return primary.image.url
        return image_str

    def save(self, *args, **kwargs):
        # Normalise empty SKU/barcode to NULL so several products can have "no SKU".
        if not self.sku:
            self.sku = None
        # Convenience: a subcategory without an explicit main category inherits its parent.
        if self.subcategory_id and not self.category_id:
            self.category_id = self.subcategory.parent_id
        if self.category_id:
            self.clean()

        # Parse variants if text is provided
        if self.variants_text:
            parsed = parse_variants(self.variants_text, self.stock_unit)
            if parsed:
                self.variants = parsed
                self.variants_text = ', '.join(
                    f"{v.get('weight')}: {int(v.get('price')) if float(v.get('price', 0)).is_integer() else v.get('price')}"
                    + (f": {int(v.get('discount_price')) if float(v.get('discount_price', 0)).is_integer() else v.get('discount_price')}" if v.get('discount_price') is not None else "")
                    for v in self.variants if v.get('weight') and v.get('price')
                )
        elif self.variants and not self.variants_text:
            self.variants_text = ', '.join(
                f"{v.get('weight')}: {int(v.get('price')) if float(v.get('price', 0)).is_integer() else v.get('price')}"
                + (f": {int(v.get('discount_price')) if float(v.get('discount_price', 0)).is_integer() else v.get('discount_price')}" if v.get('discount_price') is not None else "")
                for v in self.variants if v.get('weight') and v.get('price')
            )

        # Synchronize default price and weight from first variant if available
        if self.variants and len(self.variants) > 0:
            first_v = self.variants[0]
            if (not self.price or self.price == Decimal('0.00')) and first_v.get('price'):
                self.price = Decimal(str(first_v['price']))
            if not self.weight and first_v.get('weight'):
                self.weight = first_v['weight']
            if first_v.get('discount_price') and not self.discount_price:
                self.discount_price = Decimal(str(first_v['discount_price']))

        if not self.slug:
            base_slug = slugify(self.name)
            slug = base_slug
            count = 1
            while Product.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base_slug}-{count}"
                count += 1
            self.slug = slug

        super().save(*args, **kwargs)


class ProductImage(models.Model):
    product = models.ForeignKey(Product, related_name='images', on_delete=models.CASCADE)
    image = models.ImageField(upload_to='products/', max_length=2000)
    is_primary = models.BooleanField(default=False)


class ProductDiscountUsage(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='discount_usages', on_delete=models.CASCADE)
    product = models.ForeignKey(Product, related_name='customer_discount_usages', on_delete=models.CASCADE)
    discounted_quantity_used = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('user', 'product')
        indexes = [
            models.Index(fields=['user', 'product']),
        ]

    def __str__(self):
        return f"{self.user} - {self.product.name}: {self.discounted_quantity_used} used"
