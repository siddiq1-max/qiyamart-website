from rest_framework import serializers
from django.db import transaction
from .models import Order, OrderItem
from cart.models import Cart
from products.models import Product
from decimal import Decimal
from accounts.serializers import UserSerializer, AddressSerializer
from accounts.models import Address
from delivery.serializers import DeliveryAssignmentSerializer

class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True, default='', allow_null=True)
    product_slug = serializers.CharField(source='product.slug', read_only=True, default='', allow_null=True)
    image = serializers.SerializerMethodField()
    category = serializers.CharField(source='product.category', read_only=True, default='', allow_null=True)
    original_price = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            'id', 
            'product_name', 
            'product_slug', 
            'variant_weight',
            'quantity', 
            'price_at_purchase', 
            'original_price',
            'gst_rate',
            'image',
            'category'
        ]

    def get_original_price(self, obj):
        purchase_price = float(obj.price_at_purchase or 0)
        if not obj.product:
            return purchase_price

        if obj.variant_weight and getattr(obj.product, 'variants', None):
            v_weight = str(obj.variant_weight).strip().lower()
            matching_var = next(
                (v for v in obj.product.variants if str(v.get('weight', '')).strip().lower() == v_weight),
                None
            )
            if matching_var and matching_var.get('price') is not None:
                try:
                    var_p = float(matching_var['price'])
                    if var_p > 0:
                        return max(var_p, purchase_price)
                except (ValueError, TypeError):
                    pass

        if getattr(obj.product, 'price', None) is not None:
            try:
                base_p = float(obj.product.price)
                if base_p > 0:
                    return max(base_p, purchase_price)
            except (ValueError, TypeError):
                pass

        return purchase_price

    def get_image(self, obj):
        if not obj.product:
            return None
        primary_img = obj.product.images.filter(is_primary=True).first() or obj.product.images.first()
        if primary_img and primary_img.image:
            image_str = str(primary_img.image).strip()
            if image_str.startswith(('http://', 'https://', 'data:')):
                return image_str

            request = self.context.get('request')
            if request and hasattr(primary_img.image, 'url'):
                try:
                    return request.build_absolute_uri(primary_img.image.url)
                except Exception:
                    return primary_img.image.url
            if hasattr(primary_img.image, 'url'):
                return primary_img.image.url
            return image_str
        if getattr(obj.product, 'image', None):
            request = self.context.get('request')
            try:
                img_url = obj.product.image.url
                return request.build_absolute_uri(img_url) if request else img_url
            except Exception:
                return str(obj.product.image)
        return None


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True) 
    delivery_details = DeliveryAssignmentSerializer(read_only=True) 
    address_detail = AddressSerializer(source='shipping_address', read_only=True)

    total_amount = serializers.DecimalField(source='total', max_digits=10, decimal_places=2, read_only=True) 
    gst_amount = serializers.DecimalField(source='tax', max_digits=10, decimal_places=2, read_only=True) 
    can_cancel = serializers.SerializerMethodField()
    cannot_cancel_reason = serializers.SerializerMethodField()
    customer_name = serializers.SerializerMethodField()
    phone_number = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = '__all__' 
        read_only_fields = [
            'status', 'subtotal', 'discount_amount', 'taxable_amount', 
            'tax', 'cgst_amount', 'sgst_amount', 
            'base_delivery_charge', 'distance_delivery_charge', 'slot_delivery_charge', 'delivery_fee', 'total',
            'delivery_distance_km', 'free_delivery_radius_km',
            'shop_latitude', 'shop_longitude', 'customer_latitude', 'customer_longitude',
            'wallet_amount_used', 'remaining_payment_amount', 'is_paid'
        ] 

    def get_can_cancel(self, obj):
        from .services import get_order_cancellation_status
        can_cancel, _ = get_order_cancellation_status(obj)
        return can_cancel

    def get_cannot_cancel_reason(self, obj):
        from .services import get_order_cancellation_status
        _, reason = get_order_cancellation_status(obj)
        return reason 

    def get_customer_name(self, obj):
        if not obj.user:
            return 'Customer'
        full = f"{obj.user.first_name} {obj.user.last_name}".strip()
        return full or obj.user.username or 'Customer'

    def get_phone_number(self, obj):
        if not obj.user:
            return ''
        return getattr(obj.user, 'phone_number', '') or getattr(obj.user, 'phone', '') or '' 

    def create(self, validated_data):
        user = self.context['request'].user
        
        with transaction.atomic():
            try:
                cart = Cart.objects.prefetch_related('items__product').get(user=user)
            except Cart.DoesNotExist:
                raise serializers.ValidationError("Your shopping cart is completely empty.")
                
            cart_items = cart.items.all()
            if not cart_items.exists():
                raise serializers.ValidationError("Your shopping cart is completely empty.")

            subtotal = sum(
                (item.variant_price if getattr(item, 'variant_price', None) is not None else (item.product.discount_price or item.product.price)) * item.quantity 
                for item in cart_items
            )
            try:
                from adminpanel.models import StoreSetting
                _st = StoreSetting.load()
                _free = Decimal(str(_st.free_delivery_above or '999.00'))
                _charge = Decimal(str(_st.delivery_charge or '40.00'))
            except Exception:
                _free = Decimal('999.00')
                _charge = Decimal('40.00')
            delivery_fee = Decimal('0.00') if (_free > Decimal('0.00') and subtotal >= _free) or subtotal == 0 else _charge
            tax = Decimal(str(subtotal)) * Decimal('0.05')
            total = Decimal(str(subtotal)) + delivery_fee + tax

            order = Order.objects.create(
                user=user,
                subtotal=subtotal,
                delivery_fee=delivery_fee,
                tax=tax,
                total=total,
                delivery_address=validated_data['delivery_address'],
                delivery_slot=validated_data['delivery_slot']
            )

            order_items_to_create = []
            for item in cart_items:
                product = item.product
                mult = Decimal(str(getattr(item, 'unit_multiplier', 1.0) or 1.0))
                deduct_qty = Decimal(str(item.quantity)) * mult
                if Decimal(str(product.stock or 0)) < deduct_qty:
                    unit_str = f" {product.stock_unit}" if product.stock_unit else ""
                    raise serializers.ValidationError(
                        f"Sorry, {product.name} just went out of stock or lacks sufficient quantities (only {product.stock:g}{unit_str} left)."
                    )
                
                product.stock = Decimal(str(product.stock or 0)) - deduct_qty
                product.save()

                order_items_to_create.append(
                    OrderItem(
                        order=order,
                        product=product,
                        variant_weight=getattr(item, 'variant_weight', '') or '',
                        unit_multiplier=mult,
                        quantity=item.quantity,
                        price_at_purchase=item.variant_price if getattr(item, 'variant_price', None) is not None else (product.discount_price or product.price)
                    )
                )

            OrderItem.objects.bulk_create(order_items_to_create)
            cart_items.delete()

            return order
        
class OrderCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = ['delivery_address', 'delivery_slot']

    def create(self, validated_data):
        user = self.context['request'].user
        cart = user.cart
        
        subtotal = sum(
            (item.variant_price if getattr(item, 'variant_price', None) is not None else item.product.price) * item.quantity 
            for item in cart.items.all()
        )
        try:
            from adminpanel.models import StoreSetting
            _st = StoreSetting.load()
            _free = Decimal(str(_st.free_delivery_above or '999.00'))
            _charge = Decimal(str(_st.delivery_charge or '40.00'))
        except Exception:
            _free = Decimal('999.00')
            _charge = Decimal('40.00')
        delivery_fee = Decimal('0.00') if (_free > Decimal('0.00') and subtotal >= _free) or subtotal == 0 else _charge
        tax = (subtotal * Decimal('0.05')).quantize(Decimal('0.01'))
        total = subtotal + delivery_fee + tax

        order = Order.objects.create(
            user=user,
            subtotal=subtotal,
            delivery_fee=delivery_fee,
            tax=tax,
            total=total,
            **validated_data
        )
        return order
    
class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = [
            'id',
            'label',
            'house_name',
            'road',
            'area',
            'village',
            'panchayat',
            'taluk',
            'district',
            'state',
            'country',
            'street_address',
            'city',
            'pincode',
            'latitude',
            'longitude',
        ]
        
class DeliveryDetailsSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = '__all__'

class AdminOrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True) 
    delivery_details = DeliveryAssignmentSerializer(read_only=True) 
    address_detail = AddressSerializer(source='shipping_address', read_only=True)
    customer_name = serializers.SerializerMethodField() 
    phone_number = serializers.SerializerMethodField() 
    delivery_otp = serializers.SerializerMethodField() 

    class Meta:
        model = Order
        fields = [
            'id', 'user', 'order_type', 'offline_customer_name', 'offline_customer_phone',
            'customer_name', 'phone_number',
            'status', 'subtotal', 'discount_amount', 'taxable_amount',
            'tax', 'cgst_amount', 'sgst_amount',
            'base_delivery_charge', 'distance_delivery_charge', 'delivery_fee', 'total',
            'delivery_distance_km', 'free_delivery_radius_km',
            'shop_latitude', 'shop_longitude', 'customer_latitude', 'customer_longitude',
            'wallet_amount_used', 'remaining_payment_amount',
            'payment_method', 'is_paid',
            'shipping_address', 'address_detail', 'delivery_address', 'delivery_slot',
            'delivery_otp', 'created_at',
            'items', 'delivery_details',
        ] 

    def get_delivery_otp(self, obj):
        if obj.status in ('CONFIRMED', 'PACKING', 'OUT_FOR_DELIVERY'):
            return obj.delivery_otp
        return None

    def get_customer_name(self, obj):
        if getattr(obj, 'order_type', 'ONLINE') == 'OFFLINE':
            return obj.offline_customer_name or "Walk-in Customer"
        if obj.user:
            name = f"{obj.user.first_name} {obj.user.last_name}".strip()
            return name if name else obj.user.username
        return "Guest Customer"

    def get_phone_number(self, obj):
        if getattr(obj, 'order_type', 'ONLINE') == 'OFFLINE':
            return obj.offline_customer_phone or ''
        if obj.shipping_address and getattr(obj.shipping_address, 'phone_number', None):
            return obj.shipping_address.phone_number
        if obj.user and getattr(obj.user, 'phone_number', None):
            return obj.user.phone_number
        if obj.user and getattr(obj.user, 'phone', None):
            return obj.user.phone
        return 'N/A'
