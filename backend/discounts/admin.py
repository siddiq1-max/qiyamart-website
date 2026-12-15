from django.contrib import admin
from .models import Coupon


@admin.register(Coupon)
class CouponAdmin(admin.ModelAdmin):
    list_display = (
        'code',
        'discount_type',
        'get_discount_display',
        'is_active',
        'show_in_cart',
        'created_at',
    )

    list_filter = (
        'discount_type',
        'is_active',
        'show_in_cart',
        'created_at',
    )

    search_fields = (
        'code',
    )

    ordering = (
        '-created_at',
    )

    # Allows quick toggling directly from the list view
    list_editable = (
        'is_active',
        'show_in_cart',
    )

    readonly_fields = (
        'id',
        'created_at',
    )

    actions = [
        'activate_coupons',
        'deactivate_coupons',
    ]

    fieldsets = (
        (
            'Coupon Information',
            {
                'fields': (
                    'id',
                    'code',
                    'discount_type',
                )
            },
        ),
        (
            'Discount Value',
            {
                'fields': (
                    'discount_percentage',
                    'discount_amount',
                )
            },
        ),
        (
            'Visibility & Status',
            {
                'fields': (
                    'is_active',
                    'show_in_cart',
                )
            },
        ),
        (
            'Metadata',
            {
                'fields': (
                    'created_at',
                )
            },
        ),
    )

    # Clean combined discount display column
    def get_discount_display(self, obj):
        if obj.discount_type == 'PERCENTAGE' and obj.discount_percentage is not None:
            return f"{obj.discount_percentage}%"
        elif obj.discount_type == 'FLAT' and obj.discount_amount is not None:
            return f"₹{obj.discount_amount:.2f}"
        return "-"

    get_discount_display.short_description = 'Discount Value'

    # Auto-uppercase code and clean inactive discount fields
    def save_model(self, request, obj, form, change):
        if obj.code:
            obj.code = obj.code.strip().upper()

        if obj.discount_type == 'PERCENTAGE':
            obj.discount_amount = None
        elif obj.discount_type == 'FLAT':
            obj.discount_percentage = None

        super().save_model(request, obj, form, change)

    # Admin Bulk Actions
    @admin.action(description="Activate selected coupons")
    def activate_coupons(self, request, queryset):
        queryset.update(is_active=True)

    @admin.action(description="Deactivate selected coupons")
    def deactivate_coupons(self, request, queryset):
        queryset.update(is_active=False)