from decimal import Decimal
from collections import defaultdict
import random

from django.db import transaction
from django.db.models import F

from .models import Order, OrderItem
from cart.models import Cart, CartItem
from accounts.models import Address
from products.models import Product, ProductDiscountUsage
from discounts.models import Coupon
from wallet.models import Wallet
from wallet.services import pay_via_wallet
from notifications.services import notify_admins, notify_user


class CheckoutError(Exception):
    def __init__(self, detail, status_code=400):
        self.detail = detail
        self.status_code = status_code
        super().__init__(detail)


def resolve_delivery_address(user, data):
    raw_address = data.get('delivery_address')
    address_id = data.get('shipping_address')
    delivery_address = None
    shipping_address_obj = None

    if address_id:
        try:
            shipping_address_obj = Address.objects.get(id=address_id, user=user)
        except Address.DoesNotExist:
            raise CheckoutError('The selected delivery address does not exist.')

        lat = shipping_address_obj.latitude
        lng = shipping_address_obj.longitude
        if lat and lng:
            if not (
                Decimal('10.95') <= Decimal(str(lat)) <= Decimal('11.65')
                and Decimal('75.45') <= Decimal(str(lng)) <= Decimal('76.30')
            ):
                raise CheckoutError('Selected address is outside Kozhikode delivery zone.')

        parts = [
            shipping_address_obj.house_name,
            shipping_address_obj.road,
            shipping_address_obj.area,
            shipping_address_obj.village or shipping_address_obj.panchayat,
            shipping_address_obj.city or shipping_address_obj.district,
            shipping_address_obj.pincode,
        ]
        delivery_address = ', '.join([p for p in parts if p and p.strip()])
    elif raw_address and raw_address != 'Default Address':
        delivery_address = raw_address

    if not delivery_address:
        raise CheckoutError('A valid Kozhikode delivery address is required to place an order.')

    return delivery_address, shipping_address_obj


def calculate_checkout_quote(user, data, lock=False):
    cart = Cart.objects.filter(user=user).first()
    if not cart:
        raise CheckoutError('Your active cart is empty.')

    cart_items_qs = CartItem.objects.select_related('product').filter(cart=cart)
    if lock:
        cart_items_qs = cart_items_qs.select_for_update()
    cart_items = list(cart_items_qs)
    if not cart_items:
        raise CheckoutError('Your active cart is empty.')

    # Aggregate stock required per product taking variant unit_multipliers into account
    product_stock_needed = defaultdict(Decimal)
    for item in cart_items:
        mult = Decimal(str(getattr(item, 'unit_multiplier', 1.0) or 1.0))
        product_stock_needed[item.product_id] += Decimal(str(item.quantity)) * mult

    for item in cart_items:
        p = item.product
        if not p.is_active:
            raise CheckoutError(f"'{p.name}' is currently unavailable for online purchase.")
        current_stock = Decimal(str(p.stock or 0))
        if current_stock < product_stock_needed[p.id]:
            unit_str = f" {p.stock_unit}" if p.stock_unit else ""
            raise CheckoutError(f"Insufficient stock for {p.name}. Only {current_stock:g}{unit_str} remaining.")

    coupon_code = str(data.get('coupon_code') or '').strip().upper()
    discount_amount = Decimal('0.00')

    item_effective_prices = {}
    item_discounted_qtys = {}
    for item in cart_items:
        product = item.product
        qty = item.quantity
        item_key = f"{product.id}_{item.variant_weight}"
        item_base_price = Decimal(str(item.variant_price)) if getattr(item, 'variant_price', None) is not None else Decimal(str(product.price))

        if getattr(item, 'variant_price', None) is not None:
            item_effective_prices[item_key] = item_base_price
            item_discounted_qtys[item_key] = 0
        elif product.discount_price and product.discount_limit > 0:
            remaining = product.get_user_discount_remaining(user)
            remaining_quota = 0 if remaining is None else remaining
            discounted_qty = min(qty, remaining_quota)
            full_qty = qty - discounted_qty
            effective = (
                Decimal(str(product.discount_price)) * discounted_qty
                + item_base_price * full_qty
            ) / qty if qty > 0 else item_base_price
            item_effective_prices[item_key] = effective
            item_discounted_qtys[item_key] = discounted_qty
        elif product.discount_price:
            item_effective_prices[item_key] = Decimal(str(product.discount_price))
            item_discounted_qtys[item_key] = qty
        else:
            item_effective_prices[item_key] = item_base_price
            item_discounted_qtys[item_key] = 0

    subtotal = sum(
        item_effective_prices[f"{item.product.id}_{item.variant_weight}"] * item.quantity
        for item in cart_items
    )

    if coupon_code:
        coupon = Coupon.objects.filter(code__iexact=coupon_code, is_active=True).first()
        if not coupon:
            raise CheckoutError('Invalid or expired coupon code.')
        discount_amount = Decimal(str(coupon.calculate_discount(subtotal)))
    discount_amount = min(discount_amount, subtotal)
    taxable_amount = max(Decimal('0.00'), subtotal - discount_amount)
    discount_ratio = (taxable_amount / subtotal) if subtotal > 0 else Decimal('1.00')

    total_gst_amount = Decimal('0.00')
    for item in cart_items:
        item_key = f"{item.product.id}_{item.variant_weight}"
        price = item_effective_prices[item_key]
        item_total = price * item.quantity
        discounted_item_total = item_total * discount_ratio
        gst_rate = Decimal(str(item.product.gst_rate or 0.00))
        total_gst_amount += (discounted_item_total * gst_rate) / Decimal('100.00')

    total_gst_amount = round(total_gst_amount, 2)
    cgst_amount = round(total_gst_amount / Decimal('2.00'), 2)
    sgst_amount = round(total_gst_amount / Decimal('2.00'), 2)

    # Resolve customer coordinates for distance-based delivery charges
    customer_lat = None
    customer_lng = None
    shipping_address_id = data.get('shipping_address')
    if shipping_address_id:
        try:
            addr = Address.objects.filter(id=shipping_address_id, user=user).first()
            if addr:
                customer_lat = addr.latitude
                customer_lng = addr.longitude
        except Exception:
            pass

    if customer_lat is None and data.get('latitude') is not None:
        try:
            customer_lat = Decimal(str(data.get('latitude')))
            customer_lng = Decimal(str(data.get('longitude')))
        except Exception:
            pass

    # Resolve delivery time slot & extra charge
    slot_id = data.get('delivery_slot_id')
    slot_extra_charge = Decimal('0.00')
    slot_title = None
    if slot_id:
        try:
            from adminpanel.models import DeliverySlot
            slot_obj = DeliverySlot.objects.filter(id=slot_id, is_active=True).first()
            if slot_obj:
                slot_extra_charge = Decimal(str(slot_obj.extra_charge or '0.00'))
                slot_title = f"{slot_obj.name} ({slot_obj.time_window})"
        except Exception:
            pass
    elif data.get('delivery_slot'):
        try:
            from adminpanel.models import DeliverySlot
            raw_slot = str(data.get('delivery_slot')).strip()
            slot_obj = DeliverySlot.objects.filter(name__iexact=raw_slot, is_active=True).first()
            if not slot_obj:
                first_word = raw_slot.split('(')[0].strip()
                slot_obj = DeliverySlot.objects.filter(name__iexact=first_word, is_active=True).first()
            if slot_obj:
                slot_extra_charge = Decimal(str(slot_obj.extra_charge or '0.00'))
                slot_title = f"{slot_obj.name} ({slot_obj.time_window})"
            else:
                slot_title = raw_slot
        except Exception:
            pass

    if not slot_title:
        slot_title = data.get('delivery_slot') or 'Instant (10-15 mins)'

    from .delivery_pricing import calculate_full_delivery_fee
    delivery_calc = calculate_full_delivery_fee(
        subtotal=subtotal,
        customer_lat=customer_lat,
        customer_lng=customer_lng,
        slot_extra_charge=slot_extra_charge,
    )
    delivery_fee = delivery_calc['total_delivery_fee']
    base_delivery_charge = delivery_calc['base_delivery_charge']
    distance_delivery_charge = delivery_calc['distance_delivery_charge']
    delivery_distance_km = delivery_calc['delivery_distance_km']
    free_delivery_radius_km = delivery_calc['free_delivery_radius_km']
    shop_latitude = delivery_calc['shop_latitude']
    shop_longitude = delivery_calc['shop_longitude']
    is_within_free_radius = delivery_calc['is_within_free_radius']

    total = taxable_amount + total_gst_amount + delivery_fee

    use_wallet = bool(data.get('use_wallet', False))
    wallet_amount_used = Decimal('0.00')
    forced_wallet = data.get('forced_wallet_amount')
    if forced_wallet is not None:
        try:
            wallet_amount_used = Decimal(str(forced_wallet)).quantize(Decimal('0.01'))
        except Exception:
            raise CheckoutError('Invalid reserved wallet amount.')
        if wallet_amount_used < 0 or wallet_amount_used > total:
            raise CheckoutError('Invalid reserved wallet amount.')
    elif use_wallet:
        wallet = Wallet.objects.get_or_create(user=user)[0]
        wallet_amount_used = min(wallet.balance, total) if wallet.balance > 0 else Decimal('0.00')

    remaining_payment_amount = max(Decimal('0.00'), total - wallet_amount_used)

    return {
        'cart': cart,
        'cart_items': cart_items,
        'item_effective_prices': item_effective_prices,
        'item_discounted_qtys': item_discounted_qtys,
        'subtotal': subtotal,
        'discount_amount': discount_amount,
        'taxable_amount': taxable_amount,
        'total_gst_amount': total_gst_amount,
        'cgst_amount': cgst_amount,
        'sgst_amount': sgst_amount,
        'base_delivery_charge': base_delivery_charge,
        'distance_delivery_charge': distance_delivery_charge,
        'slot_delivery_charge': slot_extra_charge,
        'delivery_slot_title': slot_title,
        'delivery_fee': delivery_fee,
        'delivery_distance_km': delivery_distance_km,
        'free_delivery_radius_km': free_delivery_radius_km,
        'is_within_free_radius': is_within_free_radius,
        'shop_latitude': shop_latitude,
        'shop_longitude': shop_longitude,
        'customer_latitude': delivery_calc.get('customer_latitude'),
        'customer_longitude': delivery_calc.get('customer_longitude'),
        'total': total,
        'wallet_amount_used': wallet_amount_used,
        'remaining_payment_amount': remaining_payment_amount,
    }


def create_order_from_checkout(user, data, is_paid_override=None):
    delivery_address, shipping_address_obj = resolve_delivery_address(user, data)
    chosen_payment_method = data.get('payment_method', 'COD')

    with transaction.atomic():
        quote = calculate_checkout_quote(user, data, lock=True)
        delivery_slot = quote.get('delivery_slot_title') or data.get('delivery_slot', 'Instant (10-15 mins)')
        slot_delivery_charge = quote.get('slot_delivery_charge', Decimal('0.00'))
        cart_items = quote['cart_items']
        wallet_amount_used = quote['wallet_amount_used']
        total = quote['total']

        if wallet_amount_used == total:
            payment_method = 'WALLET'
            is_paid = True
        elif wallet_amount_used > 0:
            payment_method = 'WALLET_SPLIT'
            is_paid = bool(data.get('is_paid', False)) if is_paid_override is None else bool(is_paid_override)
        else:
            payment_method = chosen_payment_method
            is_paid = bool(data.get('is_paid', False)) if is_paid_override is None else bool(is_paid_override)

        # Fallback to shipping_address coordinates if not extracted
        cust_lat = quote.get('customer_latitude') or (shipping_address_obj.latitude if shipping_address_obj else None)
        cust_lng = quote.get('customer_longitude') or (shipping_address_obj.longitude if shipping_address_obj else None)

        order = Order.objects.create(
            user=user,
            subtotal=quote['subtotal'],
            discount_amount=quote['discount_amount'],
            taxable_amount=quote['taxable_amount'],
            tax=quote['total_gst_amount'],
            cgst_amount=quote['cgst_amount'],
            sgst_amount=quote['sgst_amount'],
            base_delivery_charge=quote.get('base_delivery_charge', Decimal('0.00')),
            distance_delivery_charge=quote.get('distance_delivery_charge', Decimal('0.00')),
            slot_delivery_charge=slot_delivery_charge,
            delivery_fee=quote['delivery_fee'],
            total=total,
            shop_latitude=quote.get('shop_latitude'),
            shop_longitude=quote.get('shop_longitude'),
            customer_latitude=cust_lat,
            customer_longitude=cust_lng,
            delivery_distance_km=quote.get('delivery_distance_km'),
            free_delivery_radius_km=quote.get('free_delivery_radius_km'),
            wallet_amount_used=wallet_amount_used,
            remaining_payment_amount=quote['remaining_payment_amount'],
            payment_method=payment_method,
            is_paid=is_paid,
            delivery_address=delivery_address,
            delivery_slot=delivery_slot,
            shipping_address=shipping_address_obj,
            status='PLACED',
        )

        if wallet_amount_used > 0:
            pay_via_wallet(user=user, amount=wallet_amount_used, order=order)

        order_items = []
        for item in cart_items:
            product = item.product
            qty = item.quantity
            mult = Decimal(str(getattr(item, 'unit_multiplier', 1.0) or 1.0))
            gst_rate = Decimal(str(product.gst_rate or 0.00))
            item_key = f"{product.id}_{item.variant_weight}"
            discounted_qty = quote['item_discounted_qtys'].get(item_key, 0)
            full_qty = qty - discounted_qty

            effective_price = quote['item_effective_prices'].get(
                item_key, 
                item.variant_price if getattr(item, 'variant_price', None) is not None else product.price
            )

            order_items.append(OrderItem(
                order=order, product=product,
                variant_weight=getattr(item, 'variant_weight', '') or '',
                unit_multiplier=mult,
                quantity=qty,
                price_at_purchase=effective_price,
                gst_rate=gst_rate,
            ))

            if discounted_qty > 0 and product.discount_price and product.discount_limit > 0:
                usage, _ = ProductDiscountUsage.objects.get_or_create(user=user, product=product)
                usage.discounted_quantity_used = F('discounted_quantity_used') + discounted_qty
                usage.save(update_fields=['discounted_quantity_used'])

            deduct_amount = Decimal(str(qty)) * mult
            Product.objects.filter(pk=product.pk).update(stock=F('stock') - deduct_amount)

        OrderItem.objects.bulk_create(order_items)
        quote['cart'].items.all().delete()

    transaction.on_commit(lambda: (
        notify_user(user, 'Order Placed', f'Your order #{str(order.id)[:8]} has been placed.', 'ORDER', order),
        notify_admins('New Order', f'Order #{str(order.id)[:8]} has been placed.', 'ORDER', order, exclude_user=user),
        notify_low_stock_products(order),
    ))
    if order.is_paid:
        transaction.on_commit(lambda: notify_user(
            user, 'Payment Successful', f'Payment for order #{str(order.id)[:8]} was successful.', 'PAYMENT', order
        ))

    return order


def notify_low_stock_products(order):
    seen_product_ids = set()
    for item in order.items.select_related('product'):
        if not item.product_id or item.product_id in seen_product_ids:
            continue
        seen_product_ids.add(item.product_id)
        product = item.product
        current_stock = Product.objects.only('stock', 'stock_unit').get(pk=item.product_id).stock
        if current_stock <= 10:
            unit_display = product.stock_unit if product.stock_unit and product.stock_unit != 'pcs' else 'item(s)'
            notify_admins(
                'Low Stock Alert',
                f'{product.name} has only {current_stock} {unit_display} remaining.',
                'SYSTEM',
                product=product,
            )


def get_order_cancellation_status(order):
    """
    Returns (can_cancel: bool, reason: str or None) from customer's perspective.
    Customers can only cancel while order is PLACED or CONFIRMED (before PACKING begins).
    """
    if order.status in {'PLACED', 'CONFIRMED'}:
        return True, None
    if order.status == 'PACKING':
        return False, 'Order cannot be cancelled because the store is already packing your items.'
    if order.status == 'OUT_FOR_DELIVERY':
        return False, 'Order cannot be cancelled because it is already out for delivery with our delivery partner.'
    if order.status == 'DELIVERED':
        return False, 'Delivered orders cannot be cancelled.'
    if order.status == 'CANCELLED':
        return False, 'This order is already cancelled.'
    return False, f'This order cannot be cancelled in {order.get_status_display()} status.'


def cancel_order_by_customer(order, user):
    """
    Safely cancels an order requested by the customer.
    Rejects with clear human-readable reason if not in PLACED or CONFIRMED status.
    Executes safe stock restoration and wallet refund logic.
    """
    can_cancel, reason = get_order_cancellation_status(order)
    if not can_cancel:
        return False, Decimal('0.00'), reason

    refund_amount = Decimal('0.00')
    with transaction.atomic():
        # 1. Restore product stock & discount quotas
        for item in order.items.select_related('product').all():
            if not item.product_id:
                continue
            mult = Decimal(str(getattr(item, 'unit_multiplier', 1.0) or 1.0))
            restore_qty = Decimal(str(item.quantity)) * mult
            Product.objects.filter(id=item.product_id).update(stock=F('stock') + restore_qty)
            if (
                item.product.discount_price
                and item.product.discount_limit > 0
                and item.price_at_purchase == item.product.discount_price
            ):
                usage = ProductDiscountUsage.objects.filter(user=order.user, product=item.product).first()
                if usage and usage.discounted_quantity_used > 0:
                    restored_qty = min(usage.discounted_quantity_used, item.quantity)
                    usage.discounted_quantity_used = F('discounted_quantity_used') - restored_qty
                    usage.save(update_fields=['discounted_quantity_used'])

        # 2. Refund wallet if paid or if wallet used
        refund_amount = order.total if order.is_paid else order.wallet_amount_used
        if refund_amount > Decimal('0.00'):
            from wallet.services import process_wallet_credit
            process_wallet_credit(
                user=order.user,
                amount=refund_amount,
                transaction_type='REFUND',
                description=f"Refund for cancelled Order #{str(order.id)[:8]}",
                order=order,
            )

        order.status = 'CANCELLED'
        order.save(update_fields=['status'])

    # 3. Dispatches
    from notifications.services import notify_user, notify_admins, notify_assigned_delivery_partner
    transaction.on_commit(lambda: (
        notify_user(order.user, 'Order Cancelled', f'Your order #{str(order.id)[:8]} has been cancelled.', 'ORDER', order),
        notify_admins('Order Cancelled', f'Customer cancelled order #{str(order.id)[:8]}.', 'ORDER', order, exclude_user=order.user),
        notify_assigned_delivery_partner(order, 'Order Cancelled', f'Order #{str(order.id)[:8]} was cancelled by the customer.', 'ORDER'),
    ))
    if refund_amount > Decimal('0.00'):
        transaction.on_commit(lambda: notify_user(
            order.user, 'Refund Processed', f'₹{refund_amount} for order #{str(order.id)[:8]} was credited to your wallet.', 'REFUND', order
        ))

    return True, refund_amount, 'Order cancelled successfully.'


def cancel_order_by_admin_or_system(order, reason="Admin cancelled order"):
    """
    Safely cancel an order with all side-effects:
    - Validates order can be cancelled (rejects already DELIVERED or CANCELLED)
    - Restores inventory stock (considering unit_multiplier for variants)
    - Restores discount usage quota
    - Refunds paid amount or wallet amount to customer wallet
    - Dispatches notifications to customer and assigned delivery agent
    """
    if order.status == 'CANCELLED':
        return False, Decimal('0.00'), 'This order is already cancelled.'
    if order.status == 'DELIVERED':
        return False, Decimal('0.00'), 'Delivered orders cannot be cancelled.'

    refund_amount = Decimal('0.00')
    with transaction.atomic():
        # 1. Restore product stock & discount quotas
        for item in order.items.select_related('product').all():
            if not item.product_id:
                continue
            mult = Decimal(str(getattr(item, 'unit_multiplier', 1.0) or 1.0))
            restore_qty = Decimal(str(item.quantity)) * mult
            Product.objects.filter(id=item.product_id).update(stock=F('stock') + restore_qty)
            if (
                item.product.discount_price
                and item.product.discount_limit > 0
                and item.price_at_purchase == item.product.discount_price
            ):
                usage = ProductDiscountUsage.objects.filter(user=order.user, product=item.product).first()
                if usage and usage.discounted_quantity_used > 0:
                    restored_qty = min(usage.discounted_quantity_used, item.quantity)
                    usage.discounted_quantity_used = F('discounted_quantity_used') - restored_qty
                    usage.save(update_fields=['discounted_quantity_used'])

        # 2. Refund wallet if paid or if wallet used
        refund_amount = order.total if order.is_paid else order.wallet_amount_used
        if refund_amount > Decimal('0.00'):
            from wallet.services import process_wallet_credit
            process_wallet_credit(
                user=order.user,
                amount=refund_amount,
                transaction_type='REFUND',
                description=f"Refund for cancelled Order #{str(order.id)[:8]}",
                order=order,
            )

        order.status = 'CANCELLED'
        order.save(update_fields=['status'])

    # 3. Dispatches
    from notifications.services import notify_user, notify_assigned_delivery_partner
    transaction.on_commit(lambda: (
        notify_user(order.user, 'Order Cancelled', f'Your order #{str(order.id)[:8]} has been cancelled.', 'ORDER', order),
        notify_assigned_delivery_partner(order, 'Order Cancelled', f'Order #{str(order.id)[:8]} has been cancelled.', 'ORDER'),
    ))

    return True, refund_amount, 'Order cancelled successfully.'
