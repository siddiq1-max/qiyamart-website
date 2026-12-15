import math
from decimal import Decimal, ROUND_HALF_UP

# Fixed Default Physical Shop Location for Qiyam Mart
DEFAULT_SHOP_LATITUDE = Decimal('11.4293175')
DEFAULT_SHOP_LONGITUDE = Decimal('75.7572085')
DEFAULT_FREE_RADIUS_KM = Decimal('5.00')
DEFAULT_DISTANCE_BASE_CHARGE = Decimal('30.00')
DEFAULT_DISTANCE_PER_KM_CHARGE = Decimal('10.00')


def calculate_haversine_distance(lat1, lon1, lat2, lon2) -> Decimal:
    """
    Calculates great-circle distance between two GPS coordinates using the Haversine formula.
    Returns distance in kilometres rounded to 2 decimal places.
    """
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return Decimal('0.00')

    try:
        f_lat1 = math.radians(float(lat1))
        f_lon1 = math.radians(float(lon1))
        f_lat2 = math.radians(float(lat2))
        f_lon2 = math.radians(float(lon2))

        dlat = f_lat2 - f_lat1
        dlon = f_lon2 - f_lon1

        a = (math.sin(dlat / 2.0) ** 2 +
             math.cos(f_lat1) * math.cos(f_lat2) * (math.sin(dlon / 2.0) ** 2))
        c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))

        # Earth's mean radius in kilometres
        r = 6371.0
        distance = r * c
        return Decimal(str(round(distance, 2))).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    except Exception:
        return Decimal('0.00')


def calculate_distance_delivery_charge(
    distance_km: Decimal | float | int,
    free_radius_km: Decimal | float | int = DEFAULT_FREE_RADIUS_KM,
    base_extra_charge: Decimal | float | int = DEFAULT_DISTANCE_BASE_CHARGE,
    per_km_charge: Decimal | float | int = DEFAULT_DISTANCE_PER_KM_CHARGE,
    is_enabled: bool = True
) -> Decimal:
    """
    Calculates additional distance-based delivery charge according to rules:
    - Distance <= free_radius_km: 0 extra distance charge.
    - First km beyond free_radius_km (e.g. >5km and <=6km): base_extra_charge (default ₹30).
    - Every additional km beyond that (e.g. >6km): +per_km_charge (default ₹10) per km.
    - Partial kilometres are always rounded UP to the next kilometre.
    """
    if not is_enabled:
        return Decimal('0.00')

    try:
        f_distance = float(distance_km)
        f_free_radius = float(free_radius_km)
        f_base_extra = float(base_extra_charge)
        f_per_km = float(per_km_charge)

        # Excess distance beyond free delivery radius (rounded to 4 decimal places to prevent IEEE 754 precision issues)
        excess = round(f_distance - f_free_radius, 4)

        if excess <= 0.0:
            return Decimal('0.00')

        if excess <= 1.0:
            charge = f_base_extra
        else:
            # First km beyond free radius is covered by base_extra.
            # Remaining kilometres round UP.
            additional_km = math.ceil(round(excess - 1.0, 4))
            charge = f_base_extra + (additional_km * f_per_km)

        return Decimal(str(charge)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    except Exception:
        return Decimal('0.00')


def calculate_full_delivery_fee(
    subtotal: Decimal | float | int,
    customer_lat: Decimal | float | int | None,
    customer_lng: Decimal | float | int | None,
    store_settings=None,
    slot_extra_charge: Decimal | float | int = Decimal('0.00'),
) -> dict:
    """
    Combines the existing ₹999 free-delivery rule with the dynamic distance-based delivery charges.

    Rules:
    - Subtotal < free_delivery_above: existing standard delivery charge applies.
    - Subtotal >= free_delivery_above (or 0): existing standard delivery charge is ₹0.
    - Additional distance charge applies if customer is beyond free_delivery_radius_km.
    - Final delivery fee = base_delivery_charge + distance_delivery_charge.
    """
    if store_settings is None:
        try:
            from adminpanel.models import StoreSetting
            store_settings = StoreSetting.load()
        except Exception:
            store_settings = None

    # Load store settings or defaults
    free_delivery_above = Decimal(str(getattr(store_settings, 'free_delivery_above', '999.00') or '999.00'))
    standard_delivery_charge = Decimal(str(getattr(store_settings, 'delivery_charge', '40.00') or '40.00'))
    
    shop_lat = Decimal(str(getattr(store_settings, 'shop_latitude', None) or DEFAULT_SHOP_LATITUDE))
    shop_lng = Decimal(str(getattr(store_settings, 'shop_longitude', None) or DEFAULT_SHOP_LONGITUDE))
    free_radius_km = Decimal(str(getattr(store_settings, 'free_delivery_radius_km', None) or DEFAULT_FREE_RADIUS_KM))
    distance_base_charge = Decimal(str(getattr(store_settings, 'distance_base_charge', None) or DEFAULT_DISTANCE_BASE_CHARGE))
    distance_per_km_charge = Decimal(str(getattr(store_settings, 'distance_per_km_charge', None) or DEFAULT_DISTANCE_PER_KM_CHARGE))
    is_distance_enabled = bool(getattr(store_settings, 'is_distance_charge_enabled', True))

    subtotal_dec = Decimal(str(subtotal or '0.00'))

    # 1. Existing delivery charge (Preserve ₹999 system)
    if subtotal_dec == Decimal('0.00') or (free_delivery_above > Decimal('0.00') and subtotal_dec >= free_delivery_above):
        base_delivery_charge = Decimal('0.00')
    else:
        base_delivery_charge = standard_delivery_charge

    # 2. Distance-based delivery charge
    cust_lat_dec = None
    cust_lng_dec = None
    distance_km = None
    is_within_free_radius = True
    distance_delivery_charge = Decimal('0.00')

    if customer_lat is not None and customer_lng is not None:
        try:
            cust_lat_dec = Decimal(str(customer_lat))
            cust_lng_dec = Decimal(str(customer_lng))
            distance_km = calculate_haversine_distance(shop_lat, shop_lng, cust_lat_dec, cust_lng_dec)
            is_within_free_radius = bool(distance_km <= free_radius_km)
            distance_delivery_charge = calculate_distance_delivery_charge(
                distance_km=distance_km,
                free_radius_km=free_radius_km,
                base_extra_charge=distance_base_charge,
                per_km_charge=distance_per_km_charge,
                is_enabled=is_distance_enabled,
            )
        except Exception:
            distance_km = None
            is_within_free_radius = True
            distance_delivery_charge = Decimal('0.00')

    try:
        slot_charge_dec = Decimal(str(slot_extra_charge or '0.00'))
    except Exception:
        slot_charge_dec = Decimal('0.00')

    total_delivery_fee = (base_delivery_charge + distance_delivery_charge + slot_charge_dec).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    return {
        'shop_latitude': shop_lat,
        'shop_longitude': shop_lng,
        'customer_latitude': cust_lat_dec,
        'customer_longitude': cust_lng_dec,
        'delivery_distance_km': distance_km,
        'free_delivery_radius_km': free_radius_km,
        'is_within_free_radius': is_within_free_radius,
        'base_delivery_charge': base_delivery_charge,
        'distance_delivery_charge': distance_delivery_charge,
        'slot_extra_charge': slot_charge_dec,
        'total_delivery_fee': total_delivery_fee,
        'free_delivery_above': free_delivery_above,
        'standard_delivery_charge': standard_delivery_charge,
        'distance_base_charge': distance_base_charge,
        'distance_per_km_charge': distance_per_km_charge,
        'is_distance_charge_enabled': is_distance_enabled,
    }
