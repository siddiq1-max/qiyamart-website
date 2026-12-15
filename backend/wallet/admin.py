from django.contrib import admin
from django.utils.html import format_html
from .models import Wallet, WalletTransaction


class WalletTransactionInline(admin.TabularInline):
    model = WalletTransaction
    extra = 0
    can_delete = False
    
    fields = (
        'short_id',
        'type_badge',
        'formatted_amount',
        'status_badge',
        'order',
        'created_at',
    )

    readonly_fields = (
        'short_id',
        'type_badge',
        'formatted_amount',
        'status_badge',
        'order',
        'created_at',
    )

    @admin.display(description='Transaction ID')
    def short_id(self, obj):
        return str(obj.id)[:8] if obj and obj.id else "-"

    @admin.display(description='Amount')
    def formatted_amount(self, obj):
        return f"₹{obj.amount:.2f}" if obj and obj.amount is not None else "₹0.00"

    @admin.display(description='Type')
    def type_badge(self, obj):
        if not obj:
            return "-"
        is_credit = str(obj.transaction_type).upper() == 'CREDIT'
        color = '#10b981' if is_credit else '#ef4444'
        return format_html(
            '<span style="color: {}; font-weight: bold;">{}</span>',
            color,
            obj.transaction_type
        )

    @admin.display(description='Status')
    def status_badge(self, obj):
        if not obj or not obj.status:
            return "-"
        status_str = str(obj.status).upper()
        colors = {'SUCCESS': '#10b981', 'PENDING': '#f59e0b', 'FAILED': '#ef4444'}
        color = colors.get(status_str, '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 2px 6px; border-radius: 4px; font-weight: bold; font-size: 10px;">{}</span>',
            color,
            obj.status
        )


@admin.register(Wallet)
class WalletAdmin(admin.ModelAdmin):

    list_display = (
        'user',
        'formatted_balance',
        'formatted_locked',
        'available_balance',
        'is_active',
        'updated_at',
    )

    list_filter = (
        'is_active',
        'created_at',
        'updated_at',
    )

    search_fields = (
        'user__phone_number',
        'user__first_name',
        'user__last_name',
        'user__email',
    )

    ordering = (
        '-updated_at',
    )

    list_editable = (
        'is_active',
    )

    autocomplete_fields = ('user',)

    readonly_fields = (
        'created_at',
        'updated_at',
        'available_balance',
    )

    inlines = [
        WalletTransactionInline,
    ]

    fieldsets = (
        (
            'Wallet Information',
            {
                'fields': (
                    'user',
                    'balance',
                    'locked_balance',
                    'available_balance',
                    'is_active',
                )
            },
        ),
        (
            'Timestamps',
            {
                'fields': (
                    'created_at',
                    'updated_at',
                )
            },
        ),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user')

    @admin.display(description='Total Balance')
    def formatted_balance(self, obj):
        return f"₹{obj.balance:.2f}" if obj.balance is not None else "₹0.00"

    @admin.display(description='Locked Balance')
    def formatted_locked(self, obj):
        return f"₹{obj.locked_balance:.2f}" if obj.locked_balance is not None else "₹0.00"

    @admin.display(description='Available Balance')
    def available_balance(self, obj):
        balance = obj.balance or 0
        locked = obj.locked_balance or 0
        available = balance - locked
        return f"₹{available:.2f}"


@admin.register(WalletTransaction)
class WalletTransactionAdmin(admin.ModelAdmin):

    list_display = (
        'short_id',
        'wallet_user',
        'type_badge',
        'formatted_amount',
        'status_badge',
        'order',
        'created_at',
    )

    list_filter = (
        'transaction_type',
        'status',
        'created_at',
    )

    search_fields = (
        'id',
        'wallet__user__phone_number',
        'wallet__user__first_name',
        'wallet__user__last_name',
        'wallet__user__email',
        'description',
        'order__id',
    )

    ordering = (
        '-created_at',
    )

    date_hierarchy = 'created_at'
    autocomplete_fields = ('wallet', 'order')

    readonly_fields = (
        'id',
        'wallet',
        'order',
        'amount',
        'transaction_type',
        'description',
        'status',
        'created_at',
    )

    fieldsets = (
        (
            'Transaction Details',
            {
                'fields': (
                    'id',
                    'wallet',
                    'order',
                    'amount',
                    'transaction_type',
                    'description',
                    'status',
                    'created_at',
                )
            },
        ),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('wallet__user', 'order')

    @admin.display(description='Transaction ID')
    def short_id(self, obj):
        return str(obj.id)[:8]

    @admin.display(description='Customer')
    def wallet_user(self, obj):
        return obj.wallet.user

    @admin.display(description='Amount')
    def formatted_amount(self, obj):
        return f"₹{obj.amount:.2f}" if obj.amount is not None else "₹0.00"

    @admin.display(description='Type')
    def type_badge(self, obj):
        is_credit = str(obj.transaction_type).upper() == 'CREDIT'
        color = '#10b981' if is_credit else '#ef4444'
        return format_html(
            '<span style="color: {}; font-weight: bold;">{}</span>',
            color,
            obj.transaction_type
        )

    @admin.display(description='Status')
    def status_badge(self, obj):
        status_str = str(obj.status).upper() if obj.status else ""
        colors = {'SUCCESS': '#10b981', 'PENDING': '#f59e0b', 'FAILED': '#ef4444'}
        color = colors.get(status_str, '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">{}</span>',
            color,
            obj.status
        )