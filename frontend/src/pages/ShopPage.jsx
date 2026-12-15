
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  FiGrid,
  FiList,
  FiShoppingBag,
  FiChevronDown,
  FiCheck,
  FiArrowLeft,
} from 'react-icons/fi';

import { ProductCard } from '../components/products/ProductCard';
import {
  CategoryTileGrid,
  CategoryTileSkeleton,
  SubcategoryRail,
} from '../components/products/CategoryNav';
import { SearchBar } from '../components/search/SearchBar';
import {
  fetchCartThunk,
  updateCartThunk,
  selectCartItems,
} from '../redux/cartSlice';
import { useCategoryTree } from '../hooks/useCategoryTree';
import api from '../services/api';

const PAGE_SIZE = 20;

const ORDERING = {
  DEFAULT: undefined,
  PRICE_LOW_HIGH: 'price',
  PRICE_HIGH_LOW: '-price',
  NAME_ASC: 'name',
};

export default function ShopPage() {
  const dispatch = useDispatch();
  const cartItems = useSelector(selectCartItems);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Selection lives in the URL.
  const selectedCategory = searchParams.get('category') || 'ALL';
  const selectedSubcategory = searchParams.get('subcategory') || 'ALL';

  const {
    categories,
    loading: categoriesLoading,
    error: categoriesError,
    reload: reloadCategories,
  } = useCategoryTree();

  const [data, setData] = useState({
    key: null,
    products: [],
    page: 1,
    hasMore: false,
    error: null,
  });

  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState('DEFAULT');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  const [categoryViewMode, setCategoryViewMode] = useState('grid');

  // Refs for controlling page and independent scrolling areas.
  const pageRootRef = useRef(null);
  const categoryScrollRef = useRef(null);
  const productsScrollRef = useRef(null);
  const sortMenuRef = useRef(null);
  const sentinelRef = useRef(null);
  const loadingMoreRef = useRef(false);
  const prevCategoryRef = useRef(selectedCategory);

  const sortOptions = [
    {
      value: 'DEFAULT',
      label: 'Featured',
      description: 'Recommended products',
    },
    {
      value: 'PRICE_LOW_HIGH',
      label: 'Price: Low to High',
      description: 'Lowest price first',
    },
    {
      value: 'PRICE_HIGH_LOW',
      label: 'Price: High to Low',
      description: 'Highest price first',
    },
    {
      value: 'NAME_ASC',
      label: 'Name (A–Z)',
      description: 'Alphabetical order',
    },
  ];

  const selectedSortLabel =
    sortOptions.find((option) => option.value === sortBy)?.label ||
    'Featured';

  // Close the sort menu when clicking outside or pressing Escape.
  useEffect(() => {
    const handlePointerDown = (event) => {
      if (
        sortMenuRef.current &&
        !sortMenuRef.current.contains(event.target)
      ) {
        setSortMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSortMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // IMPORTANT:
  // Reset scroll containers when entering Shop or changing filters.
  useEffect(() => {
    const resetScrollPositions = () => {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: 'auto',
      });

      // Reset any parent element that controls page scrolling.
      let parent = pageRootRef.current?.parentElement;

      while (parent) {
        if (parent.scrollTop !== 0) {
          parent.scrollTop = 0;
        }

        parent = parent.parentElement;
      }

      // Reset category sidebar only if the main category changed.
      if (categoryScrollRef.current && prevCategoryRef.current !== selectedCategory) {
        categoryScrollRef.current.scrollTop = 0;
      }
      prevCategoryRef.current = selectedCategory;

      if (productsScrollRef.current) {
        productsScrollRef.current.scrollTop = 0;
      }
    };

    resetScrollPositions();

    // Run once more after the browser completes layout.
    const frameId = requestAnimationFrame(resetScrollPositions);

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [selectedCategory, selectedSubcategory, debouncedSearch, sortBy]);

  // Fetch cart.
  useEffect(() => {
    dispatch(fetchCartThunk());
  }, [dispatch]);

  // Debounce search.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  const activeCategory = categories.find(
    (category) => category.slug === selectedCategory
  );

  const activeSubcategory = activeCategory?.subcategories?.find(
    (subcategory) => subcategory.slug === selectedSubcategory
  );

  const searching = Boolean(debouncedSearch);

  const categoryNotFound =
    !searching &&
    selectedCategory !== 'ALL' &&
    !categoriesLoading &&
    !activeCategory;

  const isSplitMode =
    !searching &&
    selectedCategory !== 'ALL' &&
    !categoryNotFound;

  const buildParams = useCallback(
    (pageNumber) => {
      const params = {
        limit: PAGE_SIZE,
        page: pageNumber,
        is_active: 'true',
        storefront: 'true',
      };

      if (searching) {
        params.search = debouncedSearch;
      } else {
        if (selectedCategory !== 'ALL') {
          params.category = selectedCategory;
        }

        if (selectedSubcategory !== 'ALL') {
          params.subcategory = selectedSubcategory;
        }
      }

      if (ORDERING[sortBy]) {
        params.ordering = ORDERING[sortBy];
      }

      return params;
    },
    [
      searching,
      selectedCategory,
      selectedSubcategory,
      debouncedSearch,
      sortBy,
    ]
  );

  const filterKey = `${JSON.stringify(buildParams(1))}|${reloadKey}`;

  // Fetch products.
  useEffect(() => {
    let cancelled = false;

    api
      .get('/catalog/products/', {
        params: buildParams(1),
      })
      .then((res) => {
        if (cancelled) return;

        const rawResults =
          res.data?.results ||
          (Array.isArray(res.data) ? res.data : []);

        const results = rawResults.filter(
          (product) => product.is_active !== false
        );

        setMoreError(null);

        setData({
          key: filterKey,
          products: results,
          page: 1,
          hasMore: Boolean(res.data?.next && results.length > 0),
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;

        console.error('Failed to load products:', err);

        setData({
          key: filterKey,
          products: [],
          page: 1,
          hasMore: false,
          error: 'Could not load products. Please try again.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [filterKey]);

  const loading = data.key !== filterKey;
  const products = loading ? [] : data.products;
  const hasMore = !loading && data.hasMore;
  const error = loading ? null : data.error || moreError;

  // Check stock availability.
  const isOutOfStock = (product) => {
    if (product?.is_out_of_stock === true) return true;
    if (product?.is_available === false) return true;

    const stockValue =
      product?.stock ??
      product?.stock_quantity ??
      product?.available_stock;

    return (
      stockValue !== null &&
      stockValue !== undefined &&
      Number(stockValue) <= 0
    );
  };

  const availableProducts = products.filter(
    (product) => !isOutOfStock(product)
  );

  const outOfStockProducts = products.filter(isOutOfStock);

  // Load more products automatically on scroll.
  const loadMore = useCallback(() => {
    if (loadingMoreRef.current || !data.hasMore || data.key !== filterKey) {
      return;
    }

    const next = data.page + 1;
    const currentKey = data.key;

    setLoadingMore(true);
    loadingMoreRef.current = true;
    setMoreError(null);

    api
      .get('/catalog/products/', {
        params: buildParams(next),
      })
      .then((res) => {
        const rawResults =
          res.data?.results ||
          (Array.isArray(res.data) ? res.data : []);

        const results = rawResults.filter(
          (product) => product.is_active !== false
        );

        setData((prev) => {
          if (prev.key !== currentKey) return prev;

          const seen = new Set(
            prev.products.map((product) => String(product.id))
          );

          const newProducts = results.filter(
            (product) => !seen.has(String(product.id))
          );

          return {
            ...prev,
            products: [...prev.products, ...newProducts],
            page: next,
            hasMore: Boolean(res.data?.next && results.length > 0),
          };
        });
      })
      .catch((err) => {
        console.error('Failed to load more products:', err);
        setMoreError('Could not load more products. Tap to retry.');
      })
      .finally(() => {
        setLoadingMore(false);
        loadingMoreRef.current = false;
      });
  }, [data.hasMore, data.key, data.page, filterKey, buildParams]);

  // Dual infinite scroll detection:
  // 1. IntersectionObserver on the bottom sentinel
  useEffect(() => {
    if (!hasMore || loadingMore || loading || moreError) return;

    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const rootElement = isSplitMode ? productsScrollRef.current : null;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && entry.isIntersecting) {
          loadMore();
        }
      },
      {
        root: rootElement,
        rootMargin: '350px 0px',
        threshold: 0,
      }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, [hasMore, loadingMore, loading, moreError, isSplitMode, loadMore]);

  // 2. Continuous scroll listener as immediate backup:
  // For the split-view right products container
  const handleProductsScroll = useCallback(() => {
    if (!productsScrollRef.current || !hasMore || loadingMore || loading || moreError) {
      return;
    }
    const { scrollTop, scrollHeight, clientHeight } = productsScrollRef.current;
    if (scrollHeight - (scrollTop + clientHeight) < 400) {
      loadMore();
    }
  }, [hasMore, loadingMore, loading, moreError, loadMore]);

  // For the whole-window scroll (All categories or Search mode)
  useEffect(() => {
    if (isSplitMode || !hasMore || loadingMore || loading || moreError) {
      return;
    }

    const handleWindowScroll = () => {
      const scrollY = window.scrollY || window.pageYOffset;
      const windowHeight = window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight - (scrollY + windowHeight) < 500) {
        loadMore();
      }
    };

    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleWindowScroll);
    };
  }, [isSplitMode, hasMore, loadingMore, loading, moreError, loadMore]);

  // Update category selection.
  const updateSelection = (category, subcategory) => {
    const next = new URLSearchParams();

    if (category && category !== 'ALL') {
      next.set('category', category);
    }

    if (subcategory && subcategory !== 'ALL') {
      next.set('subcategory', subcategory);
    }

    const query = next.toString();

    navigate(query ? `/shop?${query}` : '/shop');
  };

  const handleBack = () => {
    // 1. If search is active, clear search first
    if (search.trim()) {
      setSearch('');
      return;
    }

    // 2. If a subcategory is selected, redirect to the parent category
    if (selectedSubcategory && selectedSubcategory !== 'ALL') {
      updateSelection(selectedCategory, 'ALL');
      return;
    }

    // 3. If a main category is selected, redirect to All Categories
    if (selectedCategory && selectedCategory !== 'ALL') {
      updateSelection('ALL');
      return;
    }

    // 4. On the main shop page (All categories), redirect back to the previous page
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const backButtonTitle = useMemo(() => {
    if (search.trim()) return 'Clear search';
    if (selectedSubcategory && selectedSubcategory !== 'ALL') {
      return activeCategory ? `Back to ${activeCategory.name}` : 'Back to parent category';
    }
    if (selectedCategory && selectedCategory !== 'ALL') {
      return 'Back to all categories';
    }
    return 'Back to previous page';
  }, [search, selectedSubcategory, selectedCategory, activeCategory]);

  const handleAddToCart = (product) => {
    dispatch(
      updateCartThunk({
        productId: product.id,
        action: 'ADD',
        product,
      })
    );
  };

  const handleUpdateQuantity = (product, newQuantity) => {
    const existingItem = cartItems.find(
      (item) => String(item.product?.id) === String(product.id)
    );

    const currentQuantity = existingItem
      ? existingItem.quantity
      : 0;

    const action =
      newQuantity > currentQuantity ? 'INCREMENT' : 'DECREMENT';

    dispatch(
      updateCartThunk({
        productId: product.id,
        action,
        product,
      })
    );
  };

  const heading = useMemo(() => {
    if (searching) {
      return `Results for “${debouncedSearch}”`;
    }

    if (activeSubcategory) {
      return activeSubcategory.name;
    }

    if (activeCategory) {
      return `All ${activeCategory.name}`;
    }

    return 'All Products';
  }, [
    searching,
    activeCategory,
    activeSubcategory,
    debouncedSearch,
  ]);

  // Product rendering.
  const renderProducts = (gridClass) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-gray-900">
          {heading}
        </h3>

        {!loading && !error && (
          <span className="text-[11px] font-bold text-gray-400">
            {products.length}
            {hasMore ? '+' : ''} products
          </span>
        )}
      </div>

      {loading ? (
        <div className={`grid ${gridClass} gap-3`}>
          {[...Array(8)].map((_, index) => (
            <div
              key={index}
              className="h-64 animate-pulse rounded-3xl border border-gray-100 bg-white"
            />
          ))}
        </div>
      ) : error && products.length === 0 ? (
        <div className="space-y-2 rounded-3xl border border-gray-100 bg-white p-8 text-center text-gray-400">
          <p className="text-xs font-bold text-rose-500">
            {error}
          </p>

          <button
            onClick={() => setReloadKey((key) => key + 1)}
            className="text-xs font-bold text-emerald-600 hover:underline"
          >
            Try again
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="space-y-2 rounded-3xl border border-gray-100 bg-white p-8 text-center text-gray-400">
          <FiShoppingBag className="mx-auto text-3xl text-gray-300" />

          <p className="text-xs font-bold">
            {searching
              ? `No products matched “${debouncedSearch}”.`
              : 'No products here yet.'}
          </p>

          {searching && (
            <p className="text-[11px]">
              Check the spelling or try a different word.
            </p>
          )}
        </div>
      ) : (
        <>
          {availableProducts.length > 0 && (
            <div className="space-y-3">
              <div className={`grid ${gridClass} gap-3`}>
                {availableProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    cartItem={cartItems.find(
                      (item) =>
                        String(item.product?.id) === String(product.id)
                    )}
                    onAddToCart={handleAddToCart}
                    onUpdateQuantity={handleUpdateQuantity}
                    variant="grid"
                  />
                ))}
              </div>
            </div>
          )}

          {outOfStockProducts.length > 0 && (
            <section className="mt-8 space-y-3 border-t border-gray-200 pt-5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-500">
                  Out of stock
                </h4>

                <span className="text-[11px] font-semibold text-gray-400">
                  {outOfStockProducts.length}{' '}
                  {outOfStockProducts.length === 1
                    ? 'product'
                    : 'products'}
                </span>
              </div>

              <div className={`grid ${gridClass} gap-3`}>
                {outOfStockProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    cartItem={cartItems.find(
                      (item) =>
                        String(item.product?.id) === String(product.id)
                    )}
                    onAddToCart={handleAddToCart}
                    onUpdateQuantity={handleUpdateQuantity}
                    variant="grid"
                  />
                ))}
              </div>
            </section>
          )}

          {error && (
            <p className="text-center text-xs text-rose-500">
              {error}
            </p>
          )}

          {/* Infinite Scroll Sentinel */}
          {hasMore && !moreError && (
            <div ref={sentinelRef} className="h-10 w-full" />
          )}

          {/* Loading more feed indicator */}
          {loadingMore && (
            <div className="flex items-center justify-center gap-2 py-4 text-xs font-semibold text-emerald-600">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
              <span>Loading more products...</span>
            </div>
          )}

          {/* Error loading more with manual retry */}
          {moreError && (
            <div className="flex flex-col items-center justify-center gap-2 py-4">
              <p className="text-xs font-semibold text-rose-500">
                {moreError}
              </p>
              <button
                type="button"
                onClick={loadMore}
                className="cursor-pointer rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-600"
              >
                Retry
              </button>
            </div>
          )}

          {/* End of results message */}
          {!hasMore && !loading && products.length > 0 && (
            <div className="py-6 text-center text-xs font-medium text-gray-400">
              <span>You've seen all {products.length} products</span>
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <div
      ref={pageRootRef}
      className={
        isSplitMode
          ? 'flex h-[calc(100dvh-64px)] max-h-[calc(100dvh-64px)] flex-col overflow-hidden bg-gray-50 font-poppins'
          : 'min-h-screen bg-gray-50 pb-36 sm:pb-10 font-poppins'
      }
    >
      {/* Search Header */}
      <div className="shrink-0 border-b border-gray-100 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            aria-label={backButtonTitle}
            title={backButtonTitle}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:bg-gray-50 active:scale-95"
          >
            <FiArrowLeft className="text-lg" />
          </button>

          <div className="flex-1">
            <SearchBar onSearch={(value) => setSearch(value)} />
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 text-xs">
          {!searching && selectedCategory === 'ALL' && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-gray-500">
                Categories ({categories.length})
              </span>

              <div className="flex items-center rounded-md border border-gray-200 bg-gray-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setCategoryViewMode('grid')}
                  className={`rounded p-1 transition ${
                    categoryViewMode === 'grid'
                      ? 'bg-white text-emerald-600 shadow-xs'
                      : 'text-gray-400 hover:text-gray-600'
                  }`}
                  title="Grid view"
                  aria-label="Category grid view"
                >
                  <FiGrid className="text-xs" />
                </button>

                <button
                  type="button"
                  onClick={() => setCategoryViewMode('list')}
                  className={`rounded p-1 transition ${
                    categoryViewMode === 'list'
                      ? 'bg-white text-emerald-600 shadow-xs'
                      : 'text-gray-400 hover:text-gray-600'
                  }`}
                  title="List view"
                  aria-label="Category list view"
                >
                  <FiList className="text-xs" />
                </button>
              </div>
            </div>
          )}

          <div
            className={`flex items-center gap-2 ${
              searching || selectedCategory !== 'ALL'
                ? 'ml-auto'
                : ''
            }`}
            ref={sortMenuRef}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
              Sort
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setSortMenuOpen((open) => !open)
                }
                aria-haspopup="listbox"
                aria-expanded={sortMenuOpen}
                aria-label={`Sort products: ${selectedSortLabel}`}
                className="inline-flex min-w-[120px] items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-left text-xs font-semibold text-gray-700 transition hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              >
                <span className="truncate">
                  {selectedSortLabel}
                </span>

                <FiChevronDown
                  className={`shrink-0 text-gray-400 transition-transform ${
                    sortMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {sortMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Sort products"
                  className="absolute right-0 top-full z-50 mt-1 w-48 overflow-hidden rounded-lg border border-gray-200 bg-white p-1 shadow-lg"
                >
                  {sortOptions.map((option) => {
                    const active = sortBy === option.value;

                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setSortBy(option.value);
                          setSortMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition ${
                          active
                            ? 'bg-emerald-50 font-semibold text-emerald-700'
                            : 'text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <span>{option.label}</span>

                        {active && (
                          <FiCheck className="text-emerald-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Search results */}
      {searching ? (
        <div className="p-4">
          {renderProducts(
            'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
          )}
        </div>
      ) : selectedCategory === 'ALL' ? (
        <>
          <div className="border-b border-gray-100 bg-white p-4">
            <h2 className="mb-3 text-xs font-black uppercase tracking-wider text-gray-400">
              Explore Categories
            </h2>

            {categoriesLoading && categories.length === 0 ? (
              <CategoryTileSkeleton />
            ) : categoriesError && categories.length === 0 ? (
              <p className="text-xs text-rose-500">
                {categoriesError}{' '}
                <button
                  onClick={reloadCategories}
                  className="font-bold underline"
                >
                  Retry
                </button>
              </p>
            ) : categoryViewMode === 'grid' ? (
              <CategoryTileGrid categories={categories} />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {categories.map((cat) => {
                  const imageUrl =
                    cat.image || cat.image_url || cat.icon;

                  return (
                    <div
                      key={cat.id || cat.slug}
                      onClick={() =>
                        updateSelection(cat.slug, 'ALL')
                      }
                      className="group flex cursor-pointer items-center justify-between rounded-2xl border border-gray-100 bg-gray-50 p-3.5 transition hover:border-emerald-200 hover:bg-emerald-50"
                    >
                      <div className="flex min-w-0 items-center space-x-3">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={cat.name}
                            className="h-12 w-12 shrink-0 rounded-xl object-cover shadow-xs"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-sm font-bold text-emerald-600 shadow-xs">
                            {cat.name?.[0]}
                          </div>
                        )}

                        <div className="truncate">
                          <h4 className="truncate text-xs font-bold text-gray-800 group-hover:text-emerald-700">
                            {cat.name}
                          </h4>

                          <p className="text-[10px] text-gray-400">
                            {cat.subcategories?.length || 0}{' '}
                            subcategories
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 pl-2 text-xs font-bold text-gray-400 group-hover:text-emerald-600">
                        →
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-4">
            {renderProducts(
              'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
            )}
          </div>
        </>
      ) : categoryNotFound ? (
        <div className="space-y-2 p-8 text-center text-xs font-bold text-gray-400">
          <p>This category is not available.</p>

          <button
            onClick={() => updateSelection('ALL')}
            className="cursor-pointer text-emerald-600 hover:underline"
          >
            Browse all categories
          </button>
        </div>
      ) : (
        <>
          <div className="flex shrink-0 items-center justify-between border-b border-gray-100 bg-white px-4 py-3">
            {selectedSubcategory && selectedSubcategory !== 'ALL' && activeSubcategory ? (
              <div className="flex min-w-0 items-center gap-1.5 text-sm font-black text-gray-900 truncate">
                <button
                  type="button"
                  onClick={() => updateSelection(selectedCategory, 'ALL')}
                  className="cursor-pointer hover:text-emerald-600 transition truncate"
                  title={`Back to ${activeCategory?.name}`}
                >
                  {activeCategory?.name}
                </button>
                <span className="text-gray-300 font-normal">/</span>
                <span className="text-emerald-700 truncate">{activeSubcategory.name}</span>
              </div>
            ) : (
              <h1 className="truncate text-sm font-black text-gray-900">
                {activeCategory?.name || 'Loading…'}
              </h1>
            )}

            {selectedSubcategory && selectedSubcategory !== 'ALL' ? (
              <button
                type="button"
                onClick={() => updateSelection(selectedCategory, 'ALL')}
                className="shrink-0 cursor-pointer text-[11px] font-bold text-emerald-600 hover:underline"
              >
                All {activeCategory?.name || 'category'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => updateSelection('ALL')}
                className="shrink-0 cursor-pointer text-[11px] font-bold text-emerald-600 hover:underline"
              >
                All categories
              </button>
            )}
          </div>

          {/* Category and product panels */}
          <div className="flex flex-1 min-h-0 items-start overflow-hidden">
            {/* Independent category sidebar */}
            <div
              ref={categoryScrollRef}
              className="h-full shrink-0 overflow-y-auto overscroll-contain pb-36 sm:pb-8 scrollbar-none border-r border-gray-100 bg-white"
            >
              {activeCategory ? (
                <SubcategoryRail
                  category={activeCategory}
                  subcategories={activeCategory.subcategories || []}
                  selected={selectedSubcategory}
                  onSelect={(slug) =>
                    updateSelection(selectedCategory, slug)
                  }
                />
              ) : (
                <div className="h-64 w-[78px] animate-pulse bg-white sm:w-24" />
              )}
            </div>

            {/* Independent product scrolling area */}
            <div
              ref={productsScrollRef}
              onScroll={handleProductsScroll}
              className="h-full min-w-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-36 sm:pb-8"
            >
              {renderProducts(
                'grid-cols-2 md:grid-cols-3 xl:grid-cols-4'
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
