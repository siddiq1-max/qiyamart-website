# cart/views.py
from decimal import Decimal
from rest_framework import status, views
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
from .models import Cart, CartItem
from products.models import Product, calculate_unit_multiplier
from .serializers import CartSerializer

class CartSummaryView(views.APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        cart, _ = Cart.objects.get_or_create(user=request.user)
        serializer = CartSerializer(cart, context={'request': request})
        return Response(serializer.data)

class UpdateCartItemView(views.APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        product_id = request.data.get('product_id')
        action = request.data.get('action') # "ADD", "INCREMENT", "DECREMENT", "REMOVE"
        variant_weight = str(request.data.get('variant_weight') or '').strip()
        variant_price_input = request.data.get('variant_price')
        
        cart, _ = Cart.objects.get_or_create(user=request.user)
        product = get_object_or_404(Product, id=product_id)
        if action in ['ADD', 'INCREMENT'] and not product.is_active:
            return Response({'error': f"'{product.name}' is currently unavailable for online purchase."}, status=status.HTTP_400_BAD_REQUEST)
        
        # Calculate unit multiplier and variant price if variant_weight is specified
        unit_multiplier = Decimal('1.0000')
        variant_price = None
        
        if variant_weight and product.variants:
            matching_var = next((v for v in product.variants if str(v.get('weight', '')).strip().lower() == variant_weight.lower()), None)
            if matching_var:
                unit_multiplier = Decimal(str(matching_var.get('unit_multiplier', 1.0)))
                regular_p = matching_var.get('price', product.price)
                disc_p = matching_var.get('discount_price')
                if disc_p is not None and float(disc_p) > 0 and float(disc_p) < float(regular_p):
                    variant_price = Decimal(str(disc_p))
                else:
                    variant_price = Decimal(str(regular_p))
            else:
                unit_multiplier = Decimal(str(calculate_unit_multiplier(variant_weight, product.stock_unit)))
        elif variant_price_input is not None:
            try:
                variant_price = Decimal(str(variant_price_input))
            except Exception:
                pass

        defaults = {
            'quantity': 1,
            'unit_multiplier': unit_multiplier,
            'variant_price': variant_price,
        }
        
        cart_item, created = CartItem.objects.get_or_create(
            cart=cart, 
            product=product,
            variant_weight=variant_weight,
            defaults=defaults
        )
        
        # Keep unit_multiplier and variant_price up to date
        if not created and (cart_item.unit_multiplier != unit_multiplier or cart_item.variant_price != variant_price):
            if variant_price is not None:
                cart_item.variant_price = variant_price
            cart_item.unit_multiplier = unit_multiplier
            cart_item.save(update_fields=['variant_price', 'unit_multiplier'])

        mult = Decimal(str(cart_item.unit_multiplier or 1.0))
        current_stock = Decimal(str(product.stock or 0))

        if action in ["ADD", "INCREMENT"]:
            if not created:
                target_qty = cart_item.quantity + 1
                if (target_qty * mult) > current_stock:
                    return Response({"error": f"Insufficient stock available. Only {current_stock:g} {product.stock_unit} remaining."}, status=status.HTTP_400_BAD_REQUEST)
                cart_item.quantity += 1
                cart_item.save(update_fields=['quantity'])
            else:
                if (1 * mult) > current_stock:
                    cart_item.delete()
                    return Response({"error": f"Product is out of stock. Only {current_stock:g} {product.stock_unit} remaining."}, status=status.HTTP_400_BAD_REQUEST)

        elif action == "DECREMENT":
            if cart_item.quantity > 1:
                cart_item.quantity -= 1
                cart_item.save(update_fields=['quantity'])
            else:
                cart_item.delete()

        elif action == "REMOVE":
            cart_item.delete()
            
        return Response(CartSerializer(cart, context={'request': request}).data, status=status.HTTP_200_OK)
