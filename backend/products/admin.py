from django.contrib import admin
from django.utils.html import format_html
from .models import (
    Category,
    Brand,
    Product,
    ProductImage,
    ProductDiscountUsage,
)


# =========================================================
# PRODUCT IMAGE INLINE
# =========================================================

class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 1

    fields = (
        'image',
        'image_preview',
        'is_primary',
    )

    readonly_fields = (
        'image_preview',
    )

    def image_preview(self, obj):
        if not obj or not obj.image:
            return "No Image"
        
        # Safely handle raw URLs vs standard Django FileFields
        image_str = str(obj.image)
        if image_str.startswith(('http://', 'https://', 'data:')):
            url = image_str
        else:
            try:
                url = obj.image.url
            except Exception:
                return "No Image"

        return format_html('<img src="{}" style="max-height: 60px; border-radius: 4px;" />', url)

    image_preview.short_description = 'Preview'


# =========================================================
# CATEGORY ADMIN
# =========================================================

@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):

    list_display = (
        'name',
        'parent',
        'slug',
        'display_order',
        'is_active',
    )

    list_filter = (
        'is_active',
        ('parent', admin.EmptyFieldListFilter),
    )

    search_fields = (
        'name',
        'slug',
    )

    ordering = (
        'parent__name',
        'display_order',
        'name',
    )

    list_editable = (
        'display_order',
        'is_active',
    )

    prepopulated_fields = {
        'slug': ('name',),
    }

    autocomplete_fields = ('parent',)

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('parent')

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        # only main categories can be a parent
        if db_field.name == 'parent':
            kwargs['queryset'] = Category.objects.filter(parent__isnull=True)
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


# =========================================================
# BRAND ADMIN
# =========================================================

@admin.register(Brand)
class BrandAdmin(admin.ModelAdmin):

    list_display = (
        'name',
        'slug',
    )

    search_fields = (
        'name',
        'slug',
    )

    ordering = (
        'name',
    )

    prepopulated_fields = {
        'slug': ('name',),
    }


# =========================================================
# PRODUCT ADMIN
# =========================================================

@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):

    list_display = (
        'primary_image_preview',
        'name',
        'category',
        'subcategory',
        'sku',
        'brand',
        'price',
        'discount_price',
        'stock_badge',
        'is_next_day_delivery',
        'gst_rate',
        'is_active',
        'created_at',
    )

    list_filter = (
        'is_active',
        'is_next_day_delivery',
        ('category', admin.RelatedOnlyFieldListFilter),
        ('subcategory', admin.RelatedOnlyFieldListFilter),
        'gst_rate',
    )

    search_fields = (
        'name',
        'slug',
        'description',
        'barcode',
        'sku',
        'brand__name',
        'category__name',
        'subcategory__name',
    )

    ordering = (
        '-created_at',
    )

    # Performance optimizations: avoid request timeout on large tables
    list_per_page = 25
    show_full_result_count = False
    list_select_related = ('category', 'subcategory', 'brand')

    # list_editable kept empty to prevent inline formset crash / 500 errors
    list_editable = ()

    autocomplete_fields = ('category', 'subcategory', 'brand')

    readonly_fields = (
        'id',
        'created_at',
    )

    prepopulated_fields = {
        'slug': ('name',),
    }

    fieldsets = (
        (
            'Basic Information',
            {
                'fields': (
                    'id',
                    'category',
                    'subcategory',
                    'brand',
                    'name',
                    'slug',
                    'sku',
                    'description',
                )
            },
        ),
        (
            'Pricing & Variants',
            {
                'fields': (
                    'price',
                    'discount_price',
                    'discount_limit',
                    'variants_text',
                ),
                'description': "Variants format (comma-separated): e.g. 1kg: 60, 500g: 35 or 1kg: 60: 50, 500g: 35: 30",
            },
        ),
        (
            'Tax & Inventory',
            {
                'fields': (
                    'gst_rate',
                    'stock',
                    'stock_unit',
                    'barcode',
                    'weight',
                )
            },
        ),
        (
            'Product Information & Delivery',
            {
                'fields': (
                    'rating',
                    'delivery_time',
                    'is_next_day_delivery',
                    'is_active',
                    'created_at',
                )
            },
        ),
    )

    inlines = [
        ProductImageInline,
    ]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('category', 'subcategory', 'brand').prefetch_related('images')

    @admin.display(description='Image')
    def primary_image_preview(self, obj):
        # Uses prefetched images cache to prevent N+1 database queries
        try:
            images = list(obj.images.all())
            if not images:
                return "-"
            primary_img = next((img for img in images if img.is_primary), images[0])
            if not primary_img or not primary_img.image:
                return "-"

            image_str = str(primary_img.image)
            if image_str.startswith(('http://', 'https://', 'data:')):
                url = image_str
            else:
                try:
                    url = primary_img.image.url
                except Exception:
                    return "-"

            return format_html('<img src="{}" style="max-height: 40px; width: 40px; object-fit: cover; border-radius: 4px;" loading="lazy" />', url)
        except Exception:
            return "-"

    @admin.display(description='Stock')
    def stock_badge(self, obj):
        try:
            stock_val = float(obj.stock or 0)
        except (ValueError, TypeError):
            stock_val = 0.0
        unit_str = f" {obj.stock_unit}" if obj.stock_unit else ""
        formatted = f"{stock_val:g}{unit_str}"
        if stock_val <= 0:
            return format_html('<span style="color: #ef4444; font-weight: bold;">Out of stock ({})</span>', formatted)
        elif stock_val <= 5:
            return format_html('<span style="color: #f59e0b; font-weight: bold;">Low ({})</span>', formatted)
        return formatted


# =========================================================
# PRODUCT IMAGE ADMIN
# =========================================================

@admin.register(ProductImage)
class ProductImageAdmin(admin.ModelAdmin):

    list_display = (
        'image_thumbnail',
        'product',
        'is_primary',
    )

    list_filter = (
        'is_primary',
    )

    search_fields = (
        'product__name',
        'product__slug',
    )

    autocomplete_fields = ('product',)

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('product')

    @admin.display(description='Preview')
    def image_thumbnail(self, obj):
        if not obj or not obj.image:
            return "-"
        
        image_str = str(obj.image)
        if image_str.startswith(('http://', 'https://', 'data:')):
            url = image_str
        else:
            try:
                url = obj.image.url
            except Exception:
                return "-"

        return format_html('<img src="{}" style="max-height: 50px; border-radius: 4px;" loading="lazy" />', url)


# =========================================================
# PRODUCT DISCOUNT USAGE ADMIN
# =========================================================

@admin.register(ProductDiscountUsage)
class ProductDiscountUsageAdmin(admin.ModelAdmin):

    list_display = (
        'user',
        'product',
        'discounted_quantity_used',
        'created_at',
        'updated_at',
    )

    list_filter = (
        'created_at',
        'updated_at',
    )

    search_fields = (
        'user__phone_number',
        'user__first_name',
        'user__last_name',
        'user__email',
        'product__name',
    )

    ordering = (
        '-updated_at',
    )

    autocomplete_fields = ('user', 'product')

    readonly_fields = (
        'created_at',
        'updated_at',
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user', 'product')
