from django.contrib import admin
from django.utils.html import format_html
from .models import Payment, PaymentIntent


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):

    list_display = (
        'short_order_id',
        'gateway',
        'transaction_id',
        'formatted_amount',
        'status_badge',
        'created_at',
    )

    list_filter = (
        'gateway',
        'status',
        'created_at',
    )

    search_fields = (
        'transaction_id',
        'order__id',
        'order__user__phone_number',
        'order__user__first_name',
        'order__user__last_name',
        'order__user__email',
    )

    ordering = (
        '-created_at',
    )

    date_hierarchy = 'created_at'
    autocomplete_fields = ('order',)

    readonly_fields = (
        'created_at',
        'transaction_id',
    )

    fieldsets = (
        (
            'Payment Information',
            {
                'fields': (
                    'order',
                    'gateway',
                    'transaction_id',
                    'amount',
                    'status',
                    'created_at',
                )
            },
        ),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('order', 'order__user')

    @admin.display(description='Order')
    def short_order_id(self, obj):
        if not obj.order:
            return "-"
        return str(obj.order.id)[:8]

    @admin.display(description='Amount')
    def formatted_amount(self, obj):
        return f"₹{obj.amount:.2f}" if obj.amount is not None else "₹0.00"

    # Colored HTML Status Badge
    @admin.display(description='Status')
    def status_badge(self, obj):
        status_str = str(obj.status).upper() if obj.status else ""
        colors = {
            'SUCCESS': '#10b981',  # Green
            'PAID': '#10b981',     # Green
            'COMPLETED': '#10b981',# Green
            'PENDING': '#f59e0b',  # Orange/Yellow
            'FAILED': '#ef4444',   # Red
            'REFUNDED': '#6b7280', # Gray
        }
        color = colors.get(status_str, '#3b82f6')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">{}</span>',
            color,
            obj.status
        )

@admin.register(PaymentIntent)
class PaymentIntentAdmin(admin.ModelAdmin):
    list_display = ('reference_id', 'purpose', 'user', 'amount', 'status', 'provider_payment_id', 'created_at')
    list_filter = ('purpose', 'status', 'created_at')
    search_fields = ('reference_id', 'provider_payment_id', 'user__phone_number', 'user__email')
    readonly_fields = ('reference_id', 'created_at', 'updated_at', 'raw_response')
    ordering = ('-created_at',)
