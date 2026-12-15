# cart/serializers.py
from rest_framework import serializers
from .models import Cart, CartItem
from products.serializers import ProductListSerializer

class CartItemSerializer(serializers.ModelSerializer):
    product = ProductListSerializer(read_only=True)
    discounted_quantity = serializers.SerializerMethodField()
    full_price_quantity = serializers.SerializerMethodField()
    item_total = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = [
            'id', 'product', 'variant_weight', 'variant_price', 'unit_multiplier',
            'quantity', 'discounted_quantity', 'full_price_quantity', 
            'item_total'
        ]

    def _get_pricing_split(self, obj):
        user = self.context.get('request').user if self.context.get('request') else None
        product = obj.product
        qty = obj.quantity
        base_price = obj.variant_price if obj.variant_price is not None else product.price

        if obj.variant_price is not None:
            return {'discounted_qty': 0, 'full_qty': qty, 'total': base_price * qty}

        if not product.discount_price:
            return {'discounted_qty': 0, 'full_qty': qty, 'total': base_price * qty}

        # Unlimited discount
        if product.discount_limit == 0:
            return {'discounted_qty': qty, 'full_qty': 0, 'total': product.discount_price * qty}

        # Per-customer remaining discount calculation
        remaining_discount = product.get_user_discount_remaining(user)
        if remaining_discount is None:
            remaining_discount = qty

        discounted_qty = min(qty, remaining_discount)
        full_qty = max(0, qty - discounted_qty)

        total = (discounted_qty * product.discount_price) + (full_qty * base_price)
        return {
            'discounted_qty': discounted_qty,
            'full_qty': full_qty,
            'total': total
        }

    def get_discounted_quantity(self, obj):
        return self._get_pricing_split(obj)['discounted_qty']

    def get_full_price_quantity(self, obj):
        return self._get_pricing_split(obj)['full_qty']

    def get_item_total(self, obj):
        return self._get_pricing_split(obj)['total']


class CartSerializer(serializers.ModelSerializer):
    items = CartItemSerializer(many=True, read_only=True)
    subtotal = serializers.SerializerMethodField()
    total_items = serializers.SerializerMethodField()

    class Meta:
        model = Cart
        fields = ['id', 'items', 'subtotal', 'total_items', 'updated_at']

    def get_subtotal(self, obj):
        request = self.context.get('request')
        subtotal = 0
        for item in obj.items.select_related('product').all():
            item_serializer = CartItemSerializer(item, context={'request': request})
            subtotal += item_serializer.get_item_total(item)
        return subtotal

    def get_total_items(self, obj):
        return sum(item.quantity for item in obj.items.all())
