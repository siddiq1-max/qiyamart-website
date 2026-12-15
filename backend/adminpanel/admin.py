from django.contrib import admin
from django.shortcuts import redirect
from django.urls import reverse
from django.utils.html import format_html
from .models import StoreSetting, Banner, DeliverySlot


@admin.register(StoreSetting)
class StoreSettingAdmin(admin.ModelAdmin):
    list_display = (
        'store_name',
        'delivery_charge',
        'min_order_amount',
        'free_delivery_above',
        'is_store_open',
        'promo_banner_active',
        'hero_banner_preview',
    )

    list_filter = (
        'is_store_open',
        'promo_banner_active',
    )

    search_fields = (
        'store_name',
        'support_phone',
        'support_email',
        'hero_banner_title',
        'hero_banner_subtitle',
        'promo_banner_text',
    )

    readonly_fields = ('image_preview',)

    fieldsets = (
        (
            'Store Information',
            {
                'fields': (
                    'store_name',
                    'support_phone',
                    'support_email',
                    'is_store_open',
                )
            },
        ),
        (
            'Delivery & Order Settings',
            {
                'fields': (
                    'delivery_charge',
                    'min_order_amount',
                    'free_delivery_above',
                )
            },
        ),
        (
            'Hero Banner',
            {
                'fields': (
                    'hero_banner_title',
                    'hero_banner_subtitle',
                    'hero_banner_image',
                    'image_preview',
                )
            },
        ),
        (
            'Promotional Banner',
            {
                'fields': (
                    'promo_banner_text',
                    'promo_banner_active',
                )
            },
        ),
    )

    # 1. Image Previews
    def hero_banner_preview(self, obj):
        if obj.hero_banner_image:
            return format_html('<img src="{}" style="max-height: 40px; border-radius: 4px;" />', obj.hero_banner_image.url)
        return "-"
    hero_banner_preview.short_description = "Banner"

    def image_preview(self, obj):
        if obj.hero_banner_image:
            return format_html('<img src="{}" style="max-height: 200px; border-radius: 8px;" />', obj.hero_banner_image.url)
        return "No image uploaded"
    image_preview.short_description = "Current Image Preview"

    # 2. Singleton Permissions
    def has_add_permission(self, request):
        return not StoreSetting.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False

    # 3. Singleton UX: Direct redirect to change page if setting already exists
    def changelist_view(self, request, extra_context=None):
        obj = StoreSetting.objects.first()
        if obj:
            opts = self.model._meta
            change_url = reverse(
                f'admin:{opts.app_label}_{opts.model_name}_change',
                args=(obj.pk,)
            )
            return redirect(change_url)
        return super().changelist_view(request, extra_context=extra_context)


@admin.register(Banner)
class BannerAdmin(admin.ModelAdmin):
    list_display = ('title', 'badge_text', 'link_type', 'theme', 'display_order', 'is_active')
    list_editable = ('display_order', 'is_active')
    list_filter = ('is_active', 'theme', 'link_type')
    search_fields = ('title', 'subtitle', 'badge_text')
    autocomplete_fields = ('category', 'product')

@admin.register(DeliverySlot)
class DeliverySlotAdmin(admin.ModelAdmin):
    list_display = ('name', 'time_window', 'extra_charge', 'is_active', 'display_order', 'updated_at')
    list_filter = ('is_active',)
    list_editable = ('is_active', 'extra_charge', 'display_order')
    search_fields = ('name', 'time_window')

