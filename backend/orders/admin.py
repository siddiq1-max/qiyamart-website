from django.contrib import admin
from django.utils.html import format_html
from django.shortcuts import redirect
from .models import Order, OrderItem, OfflineBill


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    autocomplete_fields = ('product',)

    fields = (
        'product',
        'item_name_display',
        'variant_weight',
        'quantity',
        'price_at_purchase',
        'gst_rate',
        'item_total',
    )

    readonly_fields = (
        'item_name_display',
        'item_total',
    )

    def item_name_display(self, obj):
        if not obj:
            return ""
        return obj.product_name or (obj.product.name if obj.product else "Custom Item")
    item_name_display.short_description = 'Item / Description'

    def item_total(self, obj):
        if not obj or obj.price_at_purchase is None:
            return "₹0.00"
        return f"₹{(obj.price_at_purchase * obj.quantity):.2f}"

    item_total.short_description = 'Item Total'


@admin.register(OfflineBill)
class OfflineBillAdmin(admin.ModelAdmin):
    """
    Dedicated Django Admin page for Offline Bills (POS Counter Bills).
    Supports multi-select checkboxes, batch delete ("Delete selected offline bills"),
    status updates, customer/phone search, and quick filters.
    """
    list_display = (
        'short_order_id',
        'customer_display_name',
        'customer_phone_display',
        'formatted_total',
        'payment_method_badge',
        'is_paid',
        'status_badge',
        'items_count',
        'created_at',
    )

    list_filter = (
        'payment_method',
        'is_paid',
        'status',
        'created_at',
    )

    search_fields = (
        'id',
        'offline_customer_name',
        'offline_customer_phone',
    )

    ordering = (
        '-created_at',
    )

    list_editable = (
        'is_paid',
    )

    date_hierarchy = 'created_at'

    readonly_fields = (
        'id',
        'created_at',
    )

    inlines = [
        OrderItemInline,
    ]

    fieldsets = (
        (
            'Bill Information',
            {
                'fields': (
                    'id',
                    'offline_customer_name',
                    'offline_customer_phone',
                    'status',
                    'created_at',
                )
            },
        ),
        (
            'Payment Information',
            {
                'fields': (
                    'payment_method',
                    'is_paid',
                )
            },
        ),
        (
            'Price & Tax Breakdown',
            {
                'fields': (
                    'subtotal',
                    'discount_amount',
                    'taxable_amount',
                    'tax',
                    'cgst_amount',
                    'sgst_amount',
                    'total',
                )
            },
        ),
    )

    actions = [
        'delete_selected',
        'mark_as_delivered',
        'mark_as_cancelled',
    ]

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .filter(order_type='OFFLINE')
            .select_related('user')
            .prefetch_related('items__product')
        )

    def add_view(self, request, form_url='', extra_context=None):
        # Redirect to POS offline billing terminal when "+ Add Offline Bill" is clicked
        return redirect('/pos')

    @admin.display(description='Bill #')
    def short_order_id(self, obj):
        return f"#{str(obj.id)[:8].upper()}"

    @admin.display(description='Customer')
    def customer_display_name(self, obj):
        return obj.offline_customer_name or 'Walk-in Customer'

    @admin.display(description='Phone')
    def customer_phone_display(self, obj):
        return obj.offline_customer_phone or "-"

    @admin.display(description='Payment')
    def payment_method_badge(self, obj):
        method = str(obj.payment_method or '').upper()
        return format_html(
            '<span style="background-color: rgba(255,255,255,0.08); padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 600;">{}</span>',
            method
        )

    @admin.display(description='Items')
    def items_count(self, obj):
        cnt = len(obj.items.all())
        return f"{cnt} item{'s' if cnt != 1 else ''}"

    @admin.display(description='Total')
    def formatted_total(self, obj):
        return f"₹{obj.total:.2f}" if obj.total else "₹0.00"

    @admin.display(description='Status')
    def status_badge(self, obj):
        colors = {
            'PLACED': '#3b82f6',
            'CONFIRMED': '#8b5cf6',
            'PROCESSING': '#f59e0b',
            'DELIVERED': '#10b981',
            'CANCELLED': '#ef4444',
        }
        color = colors.get(str(obj.status).upper(), '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 2px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">{}</span>',
            color,
            obj.status
        )

    @admin.action(description='Mark selected bills as Delivered')
    def mark_as_delivered(self, request, queryset):
        updated = queryset.update(status='DELIVERED', is_paid=True)
        self.message_user(request, f'{updated} bill(s) marked as delivered.')

    @admin.action(description='Mark selected bills as Cancelled')
    def mark_as_cancelled(self, request, queryset):
        from .services import cancel_order_by_admin_or_system
        success_count = 0
        for bill in queryset.exclude(status='CANCELLED'):
            ok, _, _ = cancel_order_by_admin_or_system(bill)
            if ok:
                success_count += 1
        self.message_user(request, f'{success_count} bill(s) cancelled and refunded (if paid). Stock restored.')


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):

    list_display = (
        'short_order_id',
        'order_type_badge',
        'customer_display_name',
        'customer_phone_display',
        'status_badge',
        'payment_method_badge',
        'is_paid',
        'formatted_total',
        'items_count',
        'created_at',
    )

    list_filter = (
        'order_type',
        'status',
        'payment_method',
        'is_paid',
        'created_at',
        'delivery_slot',
    )

    search_fields = (
        'id',
        'offline_customer_name',
        'offline_customer_phone',
        'user__phone_number',
        'user__first_name',
        'user__last_name',
        'user__email',
        'user__username',
        'delivery_address',
        'delivery_slot',
    )

    ordering = (
        '-created_at',
    )

    # Enables inline status/payment toggling directly from list page
    list_editable = (
        'is_paid',
    )

    date_hierarchy = 'created_at'
    autocomplete_fields = ('user', 'shipping_address')

    readonly_fields = (
        'id',
        'created_at',
        'delivery_otp',
    )

    inlines = [
        OrderItemInline,
    ]

    fieldsets = (
        (
            'Order & Billing Information',
            {
                'fields': (
                    'id',
                    'order_type',
                    'offline_customer_name',
                    'offline_customer_phone',
                    'user',
                    'status',
                    'created_at',
                )
            },
        ),
        (
            'Payment Information',
            {
                'fields': (
                    'payment_method',
                    'is_paid',
                    'wallet_amount_used',
                    'remaining_payment_amount',
                )
            },
        ),
        (
            'Price & Tax Breakdown',
            {
                'fields': (
                    'subtotal',
                    'discount_amount',
                    'taxable_amount',
                    'tax',
                    'cgst_amount',
                    'sgst_amount',
                    'delivery_fee',
                    'total',
                )
            },
        ),
        (
            'Delivery Information',
            {
                'fields': (
                    'shipping_address',
                    'delivery_address',
                    'delivery_slot',
                    'delivery_otp',
                )
            },
        ),
    )

    actions = [
        'delete_selected',
        'mark_as_confirmed',
        'mark_as_delivered',
        'mark_as_cancelled',
    ]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user', 'shipping_address').prefetch_related('items__product')

    @admin.display(description='Order ID')
    def short_order_id(self, obj):
        return str(obj.id)[:8]

    @admin.display(description='Type', ordering='order_type')
    def order_type_badge(self, obj):
        if obj.order_type == 'OFFLINE':
            return format_html(
                '<span style="background-color: #059669; color: white; padding: 2px 7px; border-radius: 4px; font-weight: bold; font-size: 10px; letter-spacing: 0.5px; display: inline-block;">{}</span>',
                'OFFLINE BILL'
            )
        return format_html(
            '<span style="background-color: #2563eb; color: white; padding: 2px 7px; border-radius: 4px; font-weight: bold; font-size: 10px; letter-spacing: 0.5px; display: inline-block;">{}</span>',
            'ONLINE'
        )

    @admin.display(description='Customer')
    def customer_display_name(self, obj):
        if obj.order_type == 'OFFLINE':
            name = obj.offline_customer_name or 'Walk-in Customer'
            return format_html('<b>{}</b>', name)
        if obj.user:
            full = f"{obj.user.first_name} {obj.user.last_name}".strip()
            return full if full else obj.user.username
        return "Guest Customer"

    @admin.display(description='Phone')
    def customer_phone_display(self, obj):
        if obj.order_type == 'OFFLINE':
            return obj.offline_customer_phone or "-"
        if obj.shipping_address and getattr(obj.shipping_address, 'phone_number', None):
            return obj.shipping_address.phone_number
        if obj.user and getattr(obj.user, 'phone_number', None):
            return obj.user.phone_number
        return "-"

    @admin.display(description='Payment')
    def payment_method_badge(self, obj):
        method = str(obj.payment_method or '').upper()
        return format_html(
            '<span style="background-color: rgba(255,255,255,0.08); padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 600;">{}</span>',
            method
        )

    @admin.display(description='Items')
    def items_count(self, obj):
        cnt = len(obj.items.all())
        return f"{cnt} item{'s' if cnt != 1 else ''}"

    @admin.display(description='Total')
    def formatted_total(self, obj):
        return f"₹{obj.total:.2f}" if obj.total else "₹0.00"

    # Colored HTML Status Badge
    @admin.display(description='Status')
    def status_badge(self, obj):
        colors = {
            'PLACED': '#3b82f6',     # Blue
            'CONFIRMED': '#8b5cf6',  # Purple
            'PROCESSING': '#f59e0b', # Orange
            'DELIVERED': '#10b981',  # Green
            'CANCELLED': '#ef4444',  # Red
        }
        color = colors.get(str(obj.status).upper(), '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">{}</span>',
            color,
            obj.status
        )

    @admin.action(description='Mark selected orders as Confirmed')
    def mark_as_confirmed(self, request, queryset):
        updated = queryset.filter(status='PLACED').update(status='CONFIRMED')
        self.message_user(request, f'{updated} order(s) marked as confirmed.')

    @admin.action(description='Mark selected orders as Delivered')
    def mark_as_delivered(self, request, queryset):
        updated = queryset.update(status='DELIVERED', is_paid=True)
        self.message_user(request, f'{updated} order(s) marked as delivered.')

    @admin.action(description='Mark selected orders as Cancelled')
    def mark_as_cancelled(self, request, queryset):
        from .services import cancel_order_by_admin_or_system
        success_count = 0
        for order in queryset.exclude(status__in=['DELIVERED', 'CANCELLED']):
            ok, _, _ = cancel_order_by_admin_or_system(order)
            if ok:
                success_count += 1
        self.message_user(request, f'{success_count} order(s) cancelled and refunded (if paid). Stock restored.')

    def save_model(self, request, obj, form, change):
        if change and 'status' in form.changed_data and obj.status == 'CANCELLED':
            from .services import cancel_order_by_admin_or_system
            orig = Order.objects.get(pk=obj.pk)
            if orig.status not in ['DELIVERED', 'CANCELLED']:
                cancel_order_by_admin_or_system(orig)
                return
        super().save_model(request, obj, form, change)


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):

    list_display = (
        'order_short_id',
        'product',
        'variant_weight',
        'quantity',
        'formatted_price',
        'gst_rate',
        'item_total',
    )

    list_filter = (
        'gst_rate',
    )

    search_fields = (
        'order__id',
        'order__offline_customer_name',
        'product__name',
        'product__slug',
    )

    ordering = (
        '-order__created_at',
    )

    autocomplete_fields = ('order', 'product')

    readonly_fields = (
        'id',
        'item_total',
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('order', 'product')

    @admin.display(description='Order')
    def order_short_id(self, obj):
        return str(obj.order.id)[:8]

    @admin.display(description='Price')
    def formatted_price(self, obj):
        return f"₹{obj.price_at_purchase:.2f}" if obj.price_at_purchase else "₹0.00"

    @admin.display(description='Item Total')
    def item_total(self, obj):
        if not obj.price_at_purchase:
            return "₹0.00"
        return f"₹{(obj.price_at_purchase * obj.quantity):.2f}"
