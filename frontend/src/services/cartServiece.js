import api from './api';

// GET: Fetch user's cart summary
export const getCart = async () => {
  const response = await api.get('/cart/');
  return response.data;
};

// POST: Update cart item (ADD, INCREMENT, DECREMENT, REMOVE)
export const updateCartItem = async (productId, action, variantWeight = '', variantPrice = null) => {
  const payload = {
    product_id: productId,
    action: action, // "ADD" | "INCREMENT" | "DECREMENT" | "REMOVE"
  };
  if (variantWeight) payload.variant_weight = variantWeight;
  if (variantPrice !== null && variantPrice !== undefined) payload.variant_price = variantPrice;
  const response = await api.post('/cart/update/', payload);
  return response.data;
};
