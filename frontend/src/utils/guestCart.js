/**
 * Guest Cart Utility — Stores cart in localStorage for unauthenticated users.
 * Cart format: { items: [{ product, quantity, variant_weight, variant_price }] }
 */

const GUEST_CART_KEY = 'qiyam_guest_cart';

export const getGuestCart = () => {
  try {
    const stored = localStorage.getItem(GUEST_CART_KEY);
    return stored ? JSON.parse(stored) : { items: [] };
  } catch {
    return { items: [] };
  }
};

export const saveGuestCart = (cart) => {
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
};

export const clearGuestCart = () => {
  localStorage.removeItem(GUEST_CART_KEY);
};

/**
 * Update a product in the guest cart (ADD / INCREMENT / DECREMENT / REMOVE).
 * Returns updated cart object.
 */
export const updateGuestCart = (productId, action, product = null, variantWeight = '', variantPrice = null) => {
  const cart = getGuestCart();
  const vWeight = variantWeight || product?.variant_weight || product?.selectedVariant?.weight || '';
  const idx = cart.items.findIndex(
    (i) => String(i.product?.id) === String(productId) && String(i.variant_weight || '') === String(vWeight)
  );

  const fallbackVariantPrice = product?.selectedVariant?.discount_price 
    ? product.selectedVariant.discount_price 
    : product?.selectedVariant?.price;
  const priceToUse = variantPrice !== null && variantPrice !== undefined
    ? variantPrice
    : (product?.variant_price !== undefined ? product?.variant_price : fallbackVariantPrice);

  if (action === 'ADD' || action === 'INCREMENT') {
    if (idx >= 0) {
      cart.items[idx].quantity += 1;
    } else if (product) {
      cart.items.push({ 
        product, 
        quantity: 1,
        variant_weight: vWeight,
        variant_price: priceToUse
      });
    }
  } else if (action === 'DECREMENT') {
    if (idx >= 0) {
      cart.items[idx].quantity -= 1;
      if (cart.items[idx].quantity <= 0) {
        cart.items.splice(idx, 1);
      }
    }
  } else if (action === 'REMOVE') {
    if (idx >= 0) {
      cart.items.splice(idx, 1);
    }
  }

  saveGuestCart(cart);
  return buildCartSummary(cart);
};

/**
 * Build a cart summary object that mirrors the server cart shape.
 */
export const buildCartSummary = (cart) => {
  const items = cart.items.map((i) => {
    const effectivePrice = i.variant_price !== undefined && i.variant_price !== null 
      ? Number(i.variant_price)
      : Number(i.product.effective_price || i.product.discount_price || i.product.price || 0);
    return {
      ...i,
      id: i.variant_weight ? `${i.product.id}_${i.variant_weight}` : i.product.id,
      item_total: (effectivePrice * i.quantity).toFixed(2),
    };
  });

  const subtotal = items.reduce((sum, i) => sum + parseFloat(i.item_total), 0);

  return {
    items,
    subtotal: subtotal.toFixed(2),
    total_items: items.reduce((sum, i) => sum + i.quantity, 0),
    isGuestCart: true,
  };
};

export const isGuestUser = () => {
  const token = localStorage.getItem('access_token');
  return !token || token === 'null' || token === 'undefined';
};
