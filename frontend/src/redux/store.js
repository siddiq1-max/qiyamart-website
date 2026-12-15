import { configureStore } from '@reduxjs/toolkit';
import authReducer, { logout, setAccessToken } from './authSlice';
import cartReducer from './cartSlice';
import { authApi } from './authApi';
import { productApi } from './productApi';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    cart: cartReducer,
    [authApi.reducerPath]: authApi.reducer,
    [productApi.reducerPath]: productApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(authApi.middleware, productApi.middleware),
});

if (typeof window !== 'undefined') {
  window.addEventListener('qiyam:auth-refreshed', (event) => {
    store.dispatch(setAccessToken(event.detail?.access || null));
  });
  window.addEventListener('qiyam:auth-logout', () => {
    store.dispatch(logout());
  });
}
