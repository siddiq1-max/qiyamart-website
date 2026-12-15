import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  FiRefreshCw,
  FiShoppingBag,
  FiLogIn,
  FiGrid,
  FiAlertCircle,
  FiClock,
} from 'react-icons/fi';

import api from '../services/api';
import { ProductCard } from '../components/products/ProductCard';
import { fetchCartThunk, updateCartThunk, selectCartItems } from '../redux/cartSlice';
import { showWarning } from '../context/PopupContext';

export default function BuyAgainPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const cartItems = useSelector(selectCartItems) || [];

  const [isLoggedIn, setIsLoggedIn] = useState(
    () => Boolean(localStorage.getItem('access_token') || localStorage.getItem('token'))
  );
  const [isStoreOpen, setIsStoreOpen] = useState(true);
  const [pastProducts, setPastProducts] = useState([]);
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    (async () => {
      const hasToken = Boolean(localStorage.getItem('access_token') || localStorage.getItem('token'));

      try {
        dispatch(fetchCartThunk());

        const requests = [
          api.get('/adminpanel/settings/', { signal }).catch(() => null),
          api.get('/catalog/products/featured/', { params: { storefront: 'true' }, signal }).catch(() => null),
        ];
        if (hasToken) {
          requests.push(api.get('/orders/', { signal }));
        }

        const [settingsRes, featuredRes, ordersRes] = await Promise.all(requests);
        if (signal.aborted) return;

        setIsLoggedIn(hasToken);

        if (settingsRes?.data) {
          setIsStoreOpen(settingsRes.data.is_store_open ?? true);
        }

        const featuredList = Array.isArray(featuredRes?.data)
          ? featuredRes.data
          : featuredRes?.data?.results || [];
        setFeaturedProducts(featuredList.filter((p) => p && p.is_active !== false));

        if (hasToken && ordersRes?.data) {
          const orders = Array.isArray(ordersRes.data)
            ? ordersRes.data
            : ordersRes.data?.results || [];

          const orderedMeta = new Map();
          orders.forEach((order) => {
            (order.items || []).forEach((item) => {
              const slug = item.product_slug;
              if (!slug) return;
              const prev = orderedMeta.get(slug);
              orderedMeta.set(slug, {
                slug,
                orderCount: (prev?.orderCount || 0) + 1,
                lastOrderedAt: prev?.lastOrderedAt || order.created_at,
              });
            });
          });

          const uniqueSlugs = Array.from(orderedMeta.keys()).slice(0, 16);

          if (uniqueSlugs.length > 0) {
            const featuredBySlug = new Map(featuredList.map((p) => [p.slug, p]));
            const resolved = await Promise.allSettled(
              uniqueSlugs.map(async (slug) => {
                if (featuredBySlug.has(slug)) {
                  return featuredBySlug.get(slug);
                }
                const res = await api.get(`/catalog/products/${slug}/`, {
                  params: { storefront: 'true' },
                  signal,
                });
                return res.data;
              })
            );

            if (signal.aborted) return;

            const liveProducts = resolved
              .filter((r) => r.status === 'fulfilled' && r.value && r.value.is_active !== false)
              .map((r) => ({
                ...r.value,
                _reorderMeta: orderedMeta.get(r.value.slug),
              }));

            setPastProducts(liveProducts);
          } else {
            setPastProducts([]);
          }
        } else {
          setPastProducts([]);
        }
        setError('');
      } catch (err) {
        if (signal.aborted || err?.code === 'ERR_CANCELED') return;
        console.error('Failed to load Buy Again items:', err);
        setError('Could not load your previous items right now.');
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [dispatch, refreshKey]);

  const handleRefresh = () => {
    setLoading(true);
    setError('');
    setRefreshKey((k) => k + 1);
  };

  const handleAddToCart = (product) => {
    if (!isStoreOpen) {
      showWarning('Store is currently closed for new orders. Please check back later!', 'Store Closed');
      return;
    }
    dispatch(updateCartThunk({ productId: product.id, action: 'ADD', product }));
  };

  const handleUpdateQuantity = (product, newQuantity) => {
    const existingItem = cartItems.find((item) => String(item.product?.id) === String(product.id));
    const currentQuantity = existingItem ? existingItem.quantity : 0;
    const action = newQuantity > currentQuantity ? 'INCREMENT' : 'DECREMENT';
    dispatch(updateCartThunk({ productId: product.id, action, product }));
  };

  return (
    <div className="min-h-screen bg-gray-50 font-poppins pb-36 sm:pb-12">
      {/* Page Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div>
            <h1 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <FiRefreshCw className="text-sm" />
              </span>
              Buy Again
            </h1>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Quickly reorder your daily essentials in one tap
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            aria-label="Refresh buy again items"
            className="p-2.5 rounded-xl bg-gray-50 hover:bg-emerald-50 text-gray-600 hover:text-emerald-700 border border-gray-100 transition cursor-pointer"
          >
            <FiRefreshCw className={`text-sm ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-4 space-y-6">
        {!isStoreOpen && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2">
            <FiAlertCircle className="text-amber-600 shrink-0 text-base" />
            <span>Store is currently closed for new orders.</span>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl p-3 text-xs font-bold text-center">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {[...Array(6)].map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-gray-100 p-3 space-y-2.5 animate-pulse"
              >
                <div className="aspect-square rounded-xl bg-gray-100" />
                <div className="h-3 w-3/4 rounded bg-gray-100" />
                <div className="h-3 w-1/2 rounded bg-gray-100" />
                <div className="h-8 rounded-xl bg-emerald-50" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Previously Ordered Section */}
            {isLoggedIn && pastProducts.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
                    <FiClock className="text-emerald-600" />
                    Ordered Previously ({pastProducts.length})
                  </h2>
                  <Link
                    to="/orders"
                    className="text-xs font-bold text-emerald-600 hover:text-emerald-700"
                  >
                    View all orders
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {pastProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      cartItem={cartItems.find((item) => String(item.product?.id) === String(product.id))}
                      variant="grid"
                      onAddToCart={handleAddToCart}
                      onUpdateQuantity={handleUpdateQuantity}
                    />
                  ))}
                </div>
              </section>
            ) : (
              <section className="bg-white rounded-3xl border border-emerald-100/80 p-6 text-center shadow-xs space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto text-xl">
                  <FiShoppingBag />
                </div>
                {isLoggedIn ? (
                  <>
                    <div className="space-y-1">
                      <h2 className="text-sm font-black text-gray-900">No past orders yet</h2>
                      <p className="text-xs text-gray-500 max-w-sm mx-auto">
                        Items you order from QiyamMart will appear here for fast one-tap reordering.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/shop')}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
                    >
                      <FiGrid className="text-sm" />
                      Browse Categories
                    </button>
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <h2 className="text-sm font-black text-gray-900">
                        Sign in to see your Buy Again items
                      </h2>
                      <p className="text-xs text-gray-500 max-w-sm mx-auto">
                        Log in with your phone number to quickly reorder products from your past orders.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('/login', { state: { from: '/buy-again' } })}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
                      >
                        <FiLogIn className="text-sm" />
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/shop')}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition cursor-pointer"
                      >
                        <FiGrid className="text-sm" />
                        Explore Categories
                      </button>
                    </div>
                  </>
                )}
              </section>
            )}

            {/* Popular / Featured Essentials Fallback */}
            {featuredProducts.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-gray-900">
                    Popular Daily Essentials
                  </h2>
                  <Link
                    to="/shop"
                    className="text-xs font-bold text-emerald-600 hover:text-emerald-700"
                  >
                    See all
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {featuredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      cartItem={cartItems.find((item) => String(item.product?.id) === String(product.id))}
                      variant="grid"
                      onAddToCart={handleAddToCart}
                      onUpdateQuantity={handleUpdateQuantity}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
