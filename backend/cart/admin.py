from django.contrib import admin
from django.utils.html import format_html
from .models import Cart, CartItem


class CartItemInline(admin.TabularInline):
    model = CartItem
    extra = 0
    autocomplete_fields = ('product',)

    fields = (
        'product',
        'quantity',
        'get_unit_price',
        'get_total_price',
    )

    readonly_fields = (
        'get_unit_price',
        'get_total_price',
    )

    def get_unit_price(self, obj):
        if not obj or not obj.product:
            return "₹0.00"
        price = obj.product.discount_price if obj.product.discount_price else obj.product.price
        return f"₹{price:.2f}"

    get_unit_price.short_description = 'Unit Price'

    def get_total_price(self, obj):
        if not obj or not obj.pk:
            return "₹0.00"
        return f"₹{obj.get_total_price():.2f}"

    get_total_price.short_description = 'Total'


@admin.register(Cart)
class CartAdmin(admin.ModelAdmin):
    list_display = (
        'user',
        'total_items',
        'cart_subtotal',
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

    readonly_fields = (
        'id',
        'created_at',
        'updated_at',
    )

    inlines = [
        CartItemInline,
    ]

    # Prevents N+1 database queries on list page
    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user').prefetch_related('items__product')

    def total_items(self, obj):
        return sum(item.quantity for item in obj.items.all())

    total_items.short_description = 'Total Items'

    def cart_subtotal(self, obj):
        subtotal = sum(item.get_total_price() for item in obj.items.all())
        return f"₹{subtotal:.2f}"

    cart_subtotal.short_description = 'Cart Subtotal'


@admin.register(CartItem)
class CartItemAdmin(admin.ModelAdmin):
    list_display = (
        'cart',
        'product',
        'quantity',
        'unit_price',
        'total_price',
    )

    list_filter = (
        'created_at',
    ) if hasattr(CartItem, 'created_at') else ()

    search_fields = (
        'cart__user__phone_number',
        'cart__user__first_name',
        'product__name',
    )

    autocomplete_fields = ('cart', 'product')

    readonly_fields = (
        'id',
        'unit_price',
        'total_price',
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('cart__user', 'product')

    def unit_price(self, obj):
        if not obj.product:
            return "₹0.00"
        price = obj.product.discount_price if obj.product.discount_price else obj.product.price
        return f"₹{price:.2f}"

    unit_price.short_description = 'Unit Price'

    def total_price(self, obj):
        return f"₹{obj.get_total_price():.2f}"

    total_price.short_description = 'Total Price'