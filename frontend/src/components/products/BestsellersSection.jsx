import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FiChevronRight, FiShoppingBag, FiTrendingUp } from 'react-icons/fi';
import api from '../../services/api';
import { ProductCard } from './ProductCard';

const BESTSELLER_PRIORITY_SLUGS = [
  'noodles-pasta',
  'chips-snacks',
  'milk-icecream-cool-drinks',
  'vegetables',
  'fruits',
  'dairy-eggs',
  'bakery-food',
  'biscuits',
  'chocolates-sweets',
  'beverages',
  'skin-grooming',
  'hair-care',
];

const BESTSELLER_SHORT_LABELS = {
  'noodles-pasta': 'Instant & Noodles',
  'chips-snacks': 'Munchies & Snacks',
  'milk-icecream-cool-drinks': 'Ice Cream & Frozen',
  'skin-grooming': 'Beauty & Grooming',
  'tea-powder-coffee-powder-others': 'Tea & Coffee',
  'spices-cooking-essentials': 'Spices & Essentials',
};

const TOP_PICKS_KEY = 'TOP_PICKS';

const BestsellerProductSkeleton = () => (
  <div className="flex gap-3 px-4 pt-3 pb-2 overflow-hidden" aria-busy="true" aria-label="Loading bestsellers">
    {[...Array(4)].map((_, idx) => (
      <div
        key={idx}
        className="shrink-0 w-[132px] sm:w-[164px] md:w-48 h-56 rounded-2xl bg-white border border-gray-100 p-2.5 flex flex-col justify-between animate-pulse"
      >
        <div className="w-full aspect-square rounded-xl bg-gray-100" />
        <div className="space-y-1.5 mt-2">
          <div className="h-2.5 w-10 rounded bg-gray-100" />
          <div className="h-3 w-4/5 rounded bg-gray-200" />
          <div className="h-3.5 w-14 rounded bg-gray-200" />
        </div>
      </div>
    ))}
  </div>
);

export const BestsellersSection = ({
  categories = [],
  categoriesLoading = false,
  cartItems = [],
  onAddToCart,
  onUpdateQuantity,
}) => {
  const [selectedTab, setSelectedTab] = useState(TOP_PICKS_KEY);
  const [productsByTab, setProductsByTab] = useState({});
  const [loadingTab, setLoadingTab] = useState(null);
  const [errorByTab, setErrorByTab] = useState({});
  const cacheRef = useRef({});

  const fetchTabProducts = useCallback(async (tabKey, force = false) => {
    if (!force && cacheRef.current[tabKey]) {
      setProductsByTab((prev) => ({ ...prev, [tabKey]: cacheRef.current[tabKey] }));
      return;
    }

    setLoadingTab(tabKey);
    setErrorByTab((prev) => ({ ...prev, [tabKey]: null }));

    try {
      let list = [];
      try {
        const bestRes = await api.get('/catalog/products/bestsellers/', {
          params: {
            ...(tabKey !== TOP_PICKS_KEY ? { category: tabKey } : {}),
            limit: 12,
          },
        });
        const bestData = Array.isArray(bestRes.data) ? bestRes.data : bestRes.data?.results || [];
        list = bestData.filter((p) => p && p.is_active !== false);
      } catch (bestErr) {
        // Fallback when running against a backend instance without /bestsellers/ deployed yet
        if (bestErr?.response?.status && bestErr.response.status !== 404) {
          throw bestErr;
        }
      }

      if (list.length === 0) {
        if (tabKey === TOP_PICKS_KEY) {
          const res = await api.get('/catalog/products/featured/');
          const data = Array.isArray(res.data) ? res.data : res.data?.results || [];
          list = data.filter((p) => p && p.is_active !== false);

          if (list.length === 0) {
            const fallbackRes = await api.get('/catalog/products/', {
              params: { ordering: '-rating', limit: 12, is_active: 'true', storefront: 'true' },
            });
            const fallbackData = fallbackRes.data?.results || (Array.isArray(fallbackRes.data) ? fallbackRes.data : []);
            list = fallbackData.filter((p) => p && p.is_active !== false);
          }
        } else {
          const res = await api.get('/catalog/products/', {
            params: {
              category: tabKey,
              ordering: '-rating',
              limit: 12,
              is_active: 'true',
              storefront: 'true',
            },
          });
          const data = res.data?.results || (Array.isArray(res.data) ? res.data : []);
          list = data.filter((p) => p && p.is_active !== false);
        }
      }

      cacheRef.current[tabKey] = list;
      setProductsByTab((prev) => ({ ...prev, [tabKey]: list }));
    } catch (err) {
      if (err?.code === 'ERR_CANCELED') return;
      setErrorByTab((prev) => ({ ...prev, [tabKey]: 'Could not load bestselling products.' }));
    } finally {
      setLoadingTab((prev) => (prev === tabKey ? null : prev));
    }
  }, []);

  useEffect(() => {
    fetchTabProducts(selectedTab);
  }, [selectedTab, fetchTabProducts]);

  const activeProducts = productsByTab[selectedTab] || [];
  const isLoading = loadingTab === selectedTab && !productsByTab[selectedTab];
  const activeError = errorByTab[selectedTab];

  const viewAllHref =
    selectedTab === TOP_PICKS_KEY
      ? '/shop'
      : `/shop?category=${encodeURIComponent(selectedTab)}`;

  const orderedCategories = [...categories].sort((a, b) => {
    const idxA = BESTSELLER_PRIORITY_SLUGS.indexOf(a.slug);
    const idxB = BESTSELLER_PRIORITY_SLUGS.indexOf(b.slug);
    const rankA = idxA === -1 ? 999 : idxA;
    const rankB = idxB === -1 ? 999 : idxB;
    return rankA - rankB;
  });

  const tabs = [
    { key: TOP_PICKS_KEY, name: 'Top Picks', isTopPicks: true },
    ...orderedCategories.map((cat) => ({
      key: cat.slug || cat.id,
      name: BESTSELLER_SHORT_LABELS[cat.slug] || cat.name,
      icon: cat.icon,
      isTopPicks: false,
    })),
  ];

  return (
    <section className="py-3 bg-white/60 border-y border-gray-100/80 my-1" aria-label="Bestsellers in your area">
      {/* Section Heading */}
      <div className="px-4 flex items-center justify-between mb-3">
        <h2 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight">
          Bestsellers in your area
        </h2>
        <Link
          to={viewAllHref}
          className="flex items-center text-[11px] font-bold text-emerald-600 hover:text-emerald-700 hover:underline shrink-0"
        >
          View all
          <FiChevronRight className="ml-0.5" />
        </Link>
      </div>

      {/* Horizontal Scrollable Category Tabs */}
      <div
        role="tablist"
        aria-label="Bestseller categories"
        className="flex items-stretch gap-3 sm:gap-4 overflow-x-auto px-4 scrollbar-none snap-x border-b border-gray-200/70"
      >
        {tabs.map((tab) => {
          const isActive = selectedTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedTab(tab.key)}
              className="group flex flex-col items-center shrink-0 w-[72px] sm:w-20 pt-0.5 cursor-pointer snap-start focus:outline-none"
            >
              <div
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center overflow-hidden p-1.5 transition-all ${
                  isActive
                    ? 'bg-emerald-50/90 scale-[1.03]'
                    : 'bg-transparent group-hover:bg-gray-50'
                }`}
              >
                {tab.isTopPicks ? (
                  <div className="w-full h-full rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
                    <FiTrendingUp className="text-xl sm:text-2xl stroke-[2.5]" />
                  </div>
                ) : tab.icon ? (
                  <img
                    src={tab.icon}
                    alt={tab.name}
                    loading="lazy"
                    className="w-full h-full object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.08)] transition-transform duration-200 group-hover:scale-105"
                  />
                ) : (
                  <span className="text-lg font-black text-emerald-600/80 uppercase select-none">
                    {tab.name?.charAt(0)}
                  </span>
                )}
              </div>

              <span
                className={`mt-1.5 text-[11px] leading-tight text-center line-clamp-2 min-h-[28px] flex items-center justify-center ${
                  isActive ? 'font-bold text-emerald-700' : 'font-medium text-gray-600 group-hover:text-gray-900'
                }`}
              >
                {tab.name}
              </span>

              {/* Active Green Underline Indicator */}
              <span
                className={`mt-1.5 h-[3px] w-full rounded-t-full transition-colors ${
                  isActive ? 'bg-emerald-600' : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}

        {categoriesLoading && categories.length === 0 && (
          <div className="flex items-center gap-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex flex-col items-center w-[72px] shrink-0 animate-pulse pb-2">
                <div className="w-14 h-14 rounded-2xl bg-gray-200" />
                <div className="mt-1.5 h-2.5 w-12 rounded bg-gray-200" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Horizontal Scrollable Bestselling Products */}
      {isLoading ? (
        <BestsellerProductSkeleton />
      ) : activeError ? (
        <div className="px-4 py-6 text-center text-xs text-rose-500">
          {activeError}{' '}
          <button
            type="button"
            onClick={() => fetchTabProducts(selectedTab, true)}
            className="font-bold text-emerald-600 underline ml-1"
          >
            Retry
          </button>
        </div>
      ) : activeProducts.length === 0 ? (
        <div className="mx-4 my-3 bg-gray-50 rounded-2xl border border-gray-100 py-6 px-4 text-center text-gray-400 flex flex-col items-center gap-1.5">
          <FiShoppingBag className="text-2xl text-gray-300" />
          <p className="text-xs font-semibold">No bestselling products available in this category yet.</p>
        </div>
      ) : (
        <div className="flex overflow-x-auto gap-3 px-4 pt-3 pb-2 scrollbar-none snap-x snap-mandatory">
          {activeProducts.map((product) => (
            <div
              key={product.id}
              className="shrink-0 w-[132px] sm:w-[164px] md:w-48 snap-start"
            >
              <ProductCard
                product={product}
                cartItem={cartItems.find((item) => String(item.product?.id) === String(product.id))}
                variant="grid"
                layout="minutes"
                onAddToCart={onAddToCart}
                onUpdateQuantity={onUpdateQuantity}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
