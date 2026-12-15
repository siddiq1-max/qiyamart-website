// Physical shop location for Qiyam Mart
export const DEFAULT_SHOP_LOCATION = {
  lat: 11.4293175,
  lng: 75.7572085,
  name: 'Qiyam Mart Store',
};

export const DEFAULT_DELIVERY_SETTINGS = {
  shop_latitude: 11.4293175,
  shop_longitude: 75.7572085,
  free_delivery_radius_km: 5.0,
  distance_base_charge: 30.0,
  distance_per_km_charge: 10.0,
  is_distance_charge_enabled: true,
  free_delivery_above: 999.0,
  delivery_charge: 40.0,
};

/**
 * Calculates great-circle distance between two GPS points using the Haversine formula.
 * @param {number} lat1 Latitude of point 1
 * @param {number} lon1 Longitude of point 1
 * @param {number} lat2 Latitude of point 2
 * @param {number} lon2 Longitude of point 2
 * @returns {number} Distance in kilometres rounded to 2 decimal places
 */
export function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  if (
    lat1 === null || lat1 === undefined ||
    lon1 === null || lon1 === undefined ||
    lat2 === null || lat2 === undefined ||
    lon2 === null || lon2 === undefined
  ) {
    return 0;
  }

  const nLat1 = Number(lat1);
  const nLon1 = Number(lon1);
  const nLat2 = Number(lat2);
  const nLon2 = Number(lon2);

  if (isNaN(nLat1) || isNaN(nLon1) || isNaN(nLat2) || isNaN(nLon2)) {
    return 0;
  }

  const toRad = (angle) => (angle * Math.PI) / 180.0;
  const dLat = toRad(nLat2 - nLat1);
  const dLon = toRad(nLon2 - nLon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(nLat1)) * Math.cos(toRad(nLat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const earthRadiusKm = 6371.0;
  const distance = earthRadiusKm * c;

  return Math.round(distance * 100) / 100;
}

/**
 * Calculates additional distance-based delivery charge according to business rules:
 * - Distance <= free_radius_km: ₹0
 * - First km beyond free_radius_km: base_extra_charge (₹30)
 * - Every additional km beyond that: +per_km_charge (₹10/km)
 * - Partial kilometres are always rounded UP.
 *
 * @param {number} distanceKm Distance in kilometres
 * @param {object} settings Store settings
 * @returns {number} Distance charge in ₹
 */
export function calculateDistanceDeliveryCharge(distanceKm, settings = {}) {
  const isEnabled = settings.is_distance_charge_enabled !== false;
  if (!isEnabled) return 0;

  const freeRadius = Number(settings.free_delivery_radius_km ?? DEFAULT_DELIVERY_SETTINGS.free_delivery_radius_km);
  const baseExtra = Number(settings.distance_base_charge ?? DEFAULT_DELIVERY_SETTINGS.distance_base_charge);
  const perKm = Number(settings.distance_per_km_charge ?? DEFAULT_DELIVERY_SETTINGS.distance_per_km_charge);

  const dist = Number(distanceKm || 0);
  // Prevent IEEE 754 float precision glitch by rounding excess to 4 decimals
  const excess = Math.round((dist - freeRadius) * 10000) / 10000;

  if (excess <= 0) {
    return 0;
  }

  if (excess <= 1.0) {
    return baseExtra;
  }

  const additionalKm = Math.ceil(Math.round((excess - 1.0) * 10000) / 10000);
  return baseExtra + additionalKm * perKm;
}

/**
 * Computes full delivery fee breakdown combining ₹999 free-delivery rule, distance charge, and slot fee.
 *
 * @param {number} subtotal Cart subtotal
 * @param {object|null} customerCoords { lat, lng }
 * @param {object} settings Store settings
 * @param {number} slotExtraCharge Extra charge for chosen delivery slot (e.g. Express)
 * @returns {object} Breakdown of charges
 */
export function calculateFullDeliveryFee(subtotal, customerCoords, settings = {}, slotExtraCharge = 0) {
  const mergedSettings = { ...DEFAULT_DELIVERY_SETTINGS, ...settings };
  const subtotalNum = Math.max(0, Number(subtotal || 0));

  const freeDeliveryAbove = Number(mergedSettings.free_delivery_above || 999);
  const standardDeliveryCharge = Number(mergedSettings.delivery_charge || 40);

  // 1. Base delivery charge (Preserve existing ₹999 rule)
  const isFreeBase = subtotalNum === 0 || (freeDeliveryAbove > 0 && subtotalNum >= freeDeliveryAbove);
  const baseDeliveryCharge = isFreeBase ? 0 : standardDeliveryCharge;

  // 2. Distance charge
  let distanceKm = null;
  let isWithinFreeRadius = true;
  let distanceCharge = 0;

  const shopLat = Number(mergedSettings.shop_latitude || DEFAULT_SHOP_LOCATION.lat);
  const shopLng = Number(mergedSettings.shop_longitude || DEFAULT_SHOP_LOCATION.lng);
  const freeRadius = Number(mergedSettings.free_delivery_radius_km || 5);

  if (
    customerCoords &&
    customerCoords.lat !== null && customerCoords.lat !== undefined &&
    customerCoords.lng !== null && customerCoords.lng !== undefined
  ) {
    distanceKm = calculateHaversineDistance(shopLat, shopLng, customerCoords.lat, customerCoords.lng);
    isWithinFreeRadius = distanceKm <= freeRadius;
    distanceCharge = calculateDistanceDeliveryCharge(distanceKm, mergedSettings);
  }

  const slotCharge = Math.max(0, Number(slotExtraCharge || 0));
  const totalDeliveryFee = baseDeliveryCharge + distanceCharge + slotCharge;

  return {
    distanceKm,
    freeRadiusKm: freeRadius,
    isWithinFreeRadius,
    baseDeliveryCharge,
    distanceCharge,
    slotCharge,
    totalDeliveryFee,
    freeDeliveryAbove,
    standardDeliveryCharge,
    shopLat,
    shopLng,
  };
}
