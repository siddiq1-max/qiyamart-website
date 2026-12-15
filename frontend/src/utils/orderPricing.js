/**
 * Utility functions for computing and displaying consistent order pricing breakdowns:
 * - Total Price (MRP / Original Price)
 * - Total Discount (Product Savings + Coupon Discount)
 * - Price After Discount (Net Subtotal before delivery/GST)
 */

export const getItemPricing = (item) => {
  if (!item) return { unitPrice: 0, originalPrice: 0, lineTotal: 0, originalLineTotal: 0, hasDiscount: false, discountAmount: 0, discountPercent: 0 };

  const qty = parseInt(item.quantity, 10) || 1;
  const prod = item.product || {};

  // 1. Effective purchase price per unit
  let unitPrice = 0;
  if (item.price_at_purchase !== undefined && item.price_at_purchase !== null) {
    unitPrice = parseFloat(item.price_at_purchase);
  } else if (item.variant_price !== undefined && item.variant_price !== null) {
    unitPrice = parseFloat(item.variant_price);
  } else if (item.price !== undefined && item.price !== null) {
    unitPrice = parseFloat(item.price);
  } else if (item.item_total !== undefined && item.item_total !== null && qty > 0) {
    unitPrice = parseFloat(item.item_total) / qty;
  } else if (prod.discount_price !== undefined && prod.discount_price !== null && parseFloat(prod.discount_price) > 0) {
    unitPrice = parseFloat(prod.discount_price);
  } else if (prod.price !== undefined && prod.price !== null) {
    unitPrice = parseFloat(prod.price);
  }

  // 2. Original MRP price per unit
  let originalPrice = unitPrice;
  if (item.original_price !== undefined && item.original_price !== null && parseFloat(item.original_price) > 0) {
    originalPrice = parseFloat(item.original_price);
  } else if (item.variant_weight && Array.isArray(prod.variants) && prod.variants.length > 0) {
    const vWeight = String(item.variant_weight).trim().toLowerCase();
    const matchVar = prod.variants.find(
      (v) => String(v.weight || '').trim().toLowerCase() === vWeight
    );
    if (matchVar && matchVar.price) {
      originalPrice = parseFloat(matchVar.price);
    } else if (prod.price) {
      originalPrice = parseFloat(prod.price);
    }
  } else if (prod.price !== undefined && prod.price !== null && parseFloat(prod.price) > 0) {
    originalPrice = parseFloat(prod.price);
  }

  if (originalPrice < unitPrice) {
    originalPrice = unitPrice;
  }

  const lineTotal = unitPrice * qty;
  const originalLineTotal = originalPrice * qty;
  const hasDiscount = originalPrice > unitPrice;
  const discountAmount = Math.max(0, originalLineTotal - lineTotal);
  const discountPercent = originalPrice > 0 ? Math.round(((originalPrice - unitPrice) / originalPrice) * 100) : 0;

  return {
    qty,
    unitPrice,
    originalPrice,
    lineTotal,
    originalLineTotal,
    hasDiscount,
    discountAmount,
    discountPercent,
  };
};

export const calculatePriceBreakdown = (items = [], couponDiscount = 0, fallbackSubtotal = 0) => {
  let totalOriginalPrice = 0;
  let computedSubtotal = 0;

  (items || []).forEach((item) => {
    const pricing = getItemPricing(item);
    totalOriginalPrice += pricing.originalLineTotal;
    computedSubtotal += pricing.lineTotal;
  });

  const finalSubtotal = fallbackSubtotal > 0 ? parseFloat(fallbackSubtotal) : computedSubtotal;
  if (totalOriginalPrice < finalSubtotal) {
    totalOriginalPrice = finalSubtotal;
  }

  const productDiscount = Math.max(0, totalOriginalPrice - finalSubtotal);
  const couponDisc = Math.max(0, parseFloat(couponDiscount || 0));
  const totalDiscount = productDiscount + couponDisc;
  const priceAfterDiscount = Math.max(0, totalOriginalPrice - totalDiscount);
  const totalSavingsPercent = totalOriginalPrice > 0 ? Math.round((totalDiscount / totalOriginalPrice) * 100) : 0;

  return {
    totalOriginalPrice,
    productDiscount,
    couponDiscount: couponDisc,
    totalDiscount,
    priceAfterDiscount,
    subtotal: finalSubtotal,
    totalSavingsPercent,
  };
};
