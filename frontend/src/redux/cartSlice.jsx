import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getCart, updateCartItem } from '../services/cartServiece';
import {
  isGuestUser,
  getGuestCart,
  updateGuestCart,
  buildCartSummary,
} from '../utils/guestCart';

/**
 * Fetch cart:
 *  - If logged in → fetch from API
 *  - If guest → load from localStorage
 */
export const fetchCartThunk = createAsyncThunk('cart/fetchCart', async (_, { rejectWithValue }) => {
  try {
    if (isGuestUser()) {
      const guestCart = getGuestCart();
      return buildCartSummary(guestCart);
    }
    return await getCart();
  } catch (error) {
    return rejectWithValue(error.response?.data || 'Failed to fetch cart');
  }
});

/**
 * Update cart item:
 *  - If logged in → update via API
 *  - If guest → update localStorage guest cart
 *
 * The `product` param is needed for guest ADD so we can store product info.
 */
export const updateCartThunk = createAsyncThunk(
  'cart/updateCart',
  async ({ productId, action, product = null, variantWeight = '', variantPrice = null }, { rejectWithValue }) => {
    try {
      const vWeight = variantWeight || product?.variant_weight || product?.selectedVariant?.weight || '';
      const fallbackVariantPrice = product?.selectedVariant?.discount_price 
        ? product.selectedVariant.discount_price 
        : product?.selectedVariant?.price;
      const vPrice = variantPrice !== null && variantPrice !== undefined 
        ? variantPrice 
        : (product?.variant_price !== undefined ? product?.variant_price : fallbackVariantPrice);
      
      if (isGuestUser()) {
        return updateGuestCart(productId, action, product, vWeight, vPrice);
      }
      return await updateCartItem(productId, action, vWeight, vPrice);
    } catch (error) {
      return rejectWithValue(error.response?.data?.error || 'Failed to update cart');
    }
  }
);

const cartSlice = createSlice({
  name: 'cart',
  initialState: {
    cartData: null,
    loading: false,
    error: null,
  },
  reducers: {
    clearCartState: (state) => {
      state.cartData = null;
    },
    // Used after merging guest cart into server cart post-login
    setCartData: (state, action) => {
      state.cartData = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCartThunk.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchCartThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.cartData = action.payload;
      })
      .addCase(fetchCartThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(updateCartThunk.fulfilled, (state, action) => {
        state.cartData = action.payload;
      });
  },
});

export const { clearCartState, setCartData } = cartSlice.actions;

export const selectCart = (state) => state.cart.cartData;
export const selectCartItems = (state) => state.cart.cartData?.items || [];
export const selectCartItemCount = (state) => state.cart.cartData?.total_items || 0;
export const selectCartSubtotal = (state) => state.cart.cartData?.subtotal || 0;

export default cartSlice.reducer;
