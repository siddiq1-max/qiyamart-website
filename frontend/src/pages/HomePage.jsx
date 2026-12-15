import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { FiMapPin, FiChevronDown, FiX, FiSliders, FiMap, FiAlertCircle, FiShoppingBag, FiTruck, FiZap, FiPercent } from 'react-icons/fi';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';
import { App } from '@capacitor/app';

import { SearchBar } from '../components/search/SearchBar';
import { ProductCard } from '../components/products/ProductCard';
import { SectionSkeleton } from '../components/products/ProductSection';
import { Footer } from '../components/common/Footer';
import { HeroBanners } from '../components/common/HeroBanners';
import { CategoryTileGrid, CategoryTileSkeleton, HeroCategoryStrip } from '../components/products/CategoryNav';
import { BestsellersSection } from '../components/products/BestsellersSection';
import { DealZoneSection } from '../components/products/DealZoneSection';
import { useCategoryTree } from '../hooks/useCategoryTree';
import { MapPickerModal } from '../components/auth/MapPickerModel';
import api from '../services/api';
import { showPopup, showWarning, showError } from '../context/PopupContext';
import { 
  fetchCartThunk, 
  updateCartThunk, 
  selectCartItems 
} from '../redux/cartSlice';

// Kozhikode delivery zone boundary check
const KOZHIKODE_BOUNDS = {
  south: 10.95,
  north: 11.65,
  west: 75.45,
  east: 76.30,
};

const insideKozhikode = (lat, lng) => {
  if (
    lat === null ||
    lat === undefined ||
    lng === null ||
    lng === undefined
  ) {
    return true;
  }

  const nLat = Number(lat);
  const nLng = Number(lng);

  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) {
    return false;
  }

  return (
    nLat >= KOZHIKODE_BOUNDS.south &&
    nLat <= KOZHIKODE_BOUNDS.north &&
    nLng >= KOZHIKODE_BOUNDS.west &&
    nLng <= KOZHIKODE_BOUNDS.east
  );
};

const HomePage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const cartItems = useSelector(selectCartItems);

  // Exit App Modal State
  const [showExitModal, setShowExitModal] = useState(false);

  // Handle Android Hardware Back Button / Gesture on Home Page
  useEffect(() => {
    let backButtonListener;

    const setupListener = async () => {
      backButtonListener = await App.addListener('backButton', ({ canGoBack }) => {
        if (location.pathname === '/') {
          setShowExitModal(true);
        } else if (canGoBack) {
          navigate(-1);
        } else {
          navigate('/');
        }
      });
    };

    setupListener();

    return () => {
      if (backButtonListener) {
        backButtonListener.remove();
      }
    };
  }, [location, navigate]);

  const handleConfirmExit = () => {
    App.exitApp();
  };

  const handleCancelExit = () => {
    setShowExitModal(false);
  };

  // Category-first catalog: main-category image tiles, then one product strip per category
  const { categories, loading: categoriesLoading, error: categoriesError, reload: reloadCategories } = useCategoryTree();

  // Search results (server-side) shown only while the customer is searching
  const [banners, setBanners] = useState(null); // null = still loading
  const [searchState, setSearchState] = useState({ query: null, results: [], error: null });

  // Dynamic Store Settings fetched from /adminpanel/settings/
  const [storeSettings, setStoreSettings] = useState({
    store_name: 'Qiyam Mart',
    hero_banner_title: 'Superfast Grocery Delivery',
    hero_banner_subtitle: 'Fresh groceries delivered to your doorstep in 10 minutes.',
    hero_banner_image: '',
    promo_banner_text: '⚡ FLAT 20% OFF on your first order! Use code QIYAM20',
    promo_banner_active: true,
    is_store_open: true,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('DEFAULT');

  // Location & Address States
  const [deliveryLocation, setDeliveryLocation] = useState(() => {
    return localStorage.getItem('selected_delivery_location') || 'Select A Location ';
  });
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [customLocation, setCustomLocation] = useState('');

  // Helper to build friendly display string from detailed address breakdown
  const formatAddressDisplay = (addr) => {
    if (!addr) return 'Select A Location';
    
    const house = (addr.house_name && addr.house_name !== addr.street_address) ? addr.house_name : '';
    const street = addr.street_address || [addr.road, addr.area, addr.village].filter(Boolean).join(', ');
    
    const mainAddress = [house, street].filter(Boolean).join(', ') || addr.city || addr.district || 'Kozhikode';
    return addr.label ? `${addr.label} - ${mainAddress}` : mainAddress;
  };

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 25 } }
  };

  // Fetch Settings, Cart and Saved Addresses
  useEffect(() => {
    const fetchHomeData = async () => {
      try {
        dispatch(fetchCartThunk());

        const [settingsRes, addressRes, bannersRes] = await Promise.allSettled([
          api.get('/adminpanel/settings/'),
          api.get('/accounts/addresses/'),
          api.get('/adminpanel/banners/?is_active=true'),
        ]);

        const rawBanners = bannersRes.status === 'fulfilled'
          ? (Array.isArray(bannersRes.value.data) ? bannersRes.value.data : bannersRes.value.data?.results || [])
          : [];
        setBanners(rawBanners.filter((b) => b && b.is_active !== false));

        if (settingsRes.status === 'fulfilled' && settingsRes.value.data) {
          setStoreSettings((prev) => ({ ...prev, ...settingsRes.value.data }));
        }

        if (addressRes.status === 'fulfilled' && addressRes.value.data) {
          const addrs = Array.isArray(addressRes.value.data) ? addressRes.value.data : addressRes.value.data.results || [];
          setSavedAddresses(addrs);
          if (addrs.length > 0) {
            setDeliveryLocation(formatAddressDisplay(addrs[0]));
          }
        }
      } catch (err) {
        console.error('Failed to load homepage data:', err);
      }
    };

    fetchHomeData();
  }, [dispatch]);

  // Server-side product search (debounced)
  const trimmedQuery = searchQuery.trim();
  useEffect(() => {
    if (!trimmedQuery) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api
        .get('/catalog/products/', { params: { search: trimmedQuery, limit: 40, is_active: 'true', storefront: 'true' }, signal: controller.signal })
        .then((res) => {
          const list = res.data?.results || (Array.isArray(res.data) ? res.data : []);
          setSearchState({
            query: trimmedQuery,
            results: list.filter((p) => p.is_active !== false),
            error: null,
          });
        })
        .catch((err) => {
          if (controller.signal.aborted || err?.code === 'ERR_CANCELED') return;
          setSearchState({ query: trimmedQuery, results: [], error: 'Search failed. Please try again.' });
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery]);
  const searchLoading = Boolean(trimmedQuery) && searchState.query !== trimmedQuery;
  const searchResults = searchState.query === trimmedQuery ? searchState.results : [];
  const searchError = searchState.query === trimmedQuery ? searchState.error : null;

  const handleSaveCustomAddress = async (selectedData) => {
    const { 
      streetAddress = '', 
      label = 'OTHER', 
      lat = null, 
      lng = null,
      house_name = '',
      road = '',
      area = '',
      village = '',
      panchayat = '',
      taluk = '',
      district = 'Kozhikode',
      pincode = ''
    } = typeof selectedData === 'object' ? selectedData : { streetAddress: selectedData };

    const hasCoordinates =
      lat !== null &&
      lat !== undefined &&
      lng !== null &&
      lng !== undefined;

    if (hasCoordinates) {
      const latitude = Number(lat);
      const longitude = Number(lng);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        showError("Invalid GPS coordinates.", "GPS Error");
        return;
      }

      if (!insideKozhikode(latitude, longitude)) {
        showWarning("Sorry, we currently deliver only inside Kozhikode District.", "Delivery Area Notice");
        return;
      }
    }

    if (!streetAddress && !house_name) {
      showWarning("Please provide a house name or street address.", "Address Required");
      return;
    }

    const validLabel = ['HOME', 'WORK', 'OTHER'].includes(String(label).toUpperCase())
      ? String(label).toUpperCase()
      : 'OTHER';

    const formattedLat = hasCoordinates ? Number(Number(lat).toFixed(8)) : null;
    const formattedLng = hasCoordinates ? Number(Number(lng).toFixed(8)) : null;

    try {
      const response = await api.post('/accounts/addresses/', {
        label: validLabel,
        house_name: house_name || '',
        road,
        area,
        village,
        panchayat,
        taluk,
        district: district || 'Kozhikode',
        state: 'Kerala',
        country: 'India',
        street_address: streetAddress,
        city: 'Kozhikode',
        pincode,
        latitude: formattedLat,
        longitude: formattedLng,
        is_default: true,
      });

      const newAddr = response.data;
      const formattedDisplay = formatAddressDisplay(newAddr);

      setSavedAddresses((prev) => [newAddr, ...prev]);
      setDeliveryLocation(formattedDisplay);

      localStorage.setItem('selected_delivery_location', formattedDisplay);
      localStorage.setItem('selected_address_id', newAddr.id);
      localStorage.setItem('selected_address_data', JSON.stringify(newAddr));

      setIsLocationModalOpen(false);
      setIsMapModalOpen(false);
      setCustomLocation('');

    } catch (err) {
      console.error('Django DB Save Error:', err?.response?.data || err);

      let errMsg = 'Failed to save address to DB.';
      const resData = err?.response?.data;

      if (resData && typeof resData === 'object') {
        const firstKey = Object.keys(resData)[0];
        const firstError = resData[firstKey];

        if (Array.isArray(firstError)) {
          errMsg = `${firstKey}: ${firstError[0]}`;
        } else if (typeof firstError === 'string') {
          errMsg = firstError;
        }
      }

      showError(errMsg, "Notice");
    }
  };

  const handleAddToCart = (product) => {
    if (!storeSettings.is_store_open) {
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

  const sortProducts = useCallback((list) => {
    if (sortBy === 'DEFAULT') return list;
    return [...list].sort((a, b) => {
      const priceA = parseFloat(a.effective_price || a.discount_price || a.price);
      const priceB = parseFloat(b.effective_price || b.discount_price || b.price);
      if (sortBy === 'PRICE_LOW_HIGH') return priceA - priceB;
      if (sortBy === 'PRICE_HIGH_LOW') return priceB - priceA;
      if (sortBy === 'NAME_ASC') return a.name.localeCompare(b.name);
      return 0;
    });
  }, [sortBy]);

  const sortedSearchResults = sortProducts(searchResults);

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="min-h-screen bg-gray-50 font-poppins relative"
    >
      {/* Store Closed Banner Notice */}
      {!storeSettings.is_store_open && (
        <div className="bg-amber-500 text-white text-xs font-bold py-2 px-4 text-center flex items-center justify-center gap-2">
          <FiAlertCircle className="text-base" />
          <span>We are currently closed and not accepting new orders right now.</span>
        </div>
      )}

      {/* Flipkart-style Emerald Gradient Top Hero: Pill Search + Category Strip + Wave + Offer Callout */}
      <div className="bg-gradient-to-b from-emerald-700 via-emerald-600 to-emerald-500 text-white shadow-sm">
        <div className="px-4 pt-3 pb-1.5 space-y-2.5 max-w-7xl mx-auto">
          <SearchBar variant="pill" onSearch={(val) => setSearchQuery(val)} />
          {trimmedQuery && (
            <div className="flex items-center justify-between text-xs pt-1">
              <div className="flex items-center gap-1 text-emerald-100 font-bold text-[10px] uppercase">
                <FiSliders className="text-white" /> Sort By:
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-white/95 border border-emerald-200 rounded-lg px-2.5 py-1 text-xs font-bold text-gray-800 outline-none focus:border-emerald-300"
              >
                <option value="DEFAULT">Featured</option>
                <option value="PRICE_LOW_HIGH">Price: Low to High</option>
                <option value="PRICE_HIGH_LOW">Price: High to Low</option>
                <option value="NAME_ASC">Name (A-Z)</option>
              </select>
            </div>
          )}
        </div>

        {!trimmedQuery && (
          <div className="max-w-7xl mx-auto">
            <HeroCategoryStrip categories={categories} loading={categoriesLoading} />

            {/* Bold Promo / Offer Callout inside Hero */}
            <div className="px-4 pt-1.5 pb-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-emerald-400/35 border border-white/25 flex items-center justify-center shrink-0 shadow-xs">
                  <FiPercent className="text-xl text-white stroke-[2.6]" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-xl font-black text-white leading-tight tracking-tight truncate">
                    {storeSettings.promo_banner_active &&
                    storeSettings.promo_banner_text &&
                    storeSettings.promo_banner_text.trim().toLowerCase() !== 'welcome'
                      ? storeSettings.promo_banner_text
                      : (storeSettings.hero_banner_title || 'Superfast Grocery Delivery')}
                  </p>
                  <p className="text-[11px] sm:text-xs font-semibold text-emerald-50/95 truncate">
                    {storeSettings.hero_banner_subtitle || 'Fresh groceries delivered to your doorstep'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Slim Delivery & Payment Offer Highlight Strip */}
      {!trimmedQuery && (
        <motion.div variants={itemVariants} className="px-4 pt-2.5 pb-1.5">
          <div className="bg-white border border-gray-200/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black tracking-wide shrink-0">
                <FiZap className="text-[10px]" /> FAST
              </span>
              <p className="text-[11px] sm:text-xs font-bold text-gray-800 truncate">
                {Number(storeSettings.free_delivery_above) > 0
                  ? `Free delivery above ₹${Number(storeSettings.free_delivery_above).toFixed(0)}`
                  : 'Express doorstep delivery'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md shrink-0">
              <FiTruck className="text-[11px]" /> UPI · COD
            </span>
          </div>
        </motion.div>
      )}

      {/* Promotional Banners */}
      {!trimmedQuery && (
        <motion.div variants={itemVariants}>
          <HeroBanners
            banners={banners}
            loading={banners === null}
            fallback={{
              id: 'classic-hero',
              badge_text: 'SPECIAL OFFER',
              title: storeSettings.hero_banner_title || 'Superfast Grocery Delivery',
              subtitle: storeSettings.hero_banner_subtitle || 'Fresh groceries delivered to your doorstep in 10 minutes.',
              image: storeSettings.hero_banner_image || '',
              theme: 'emerald',
            }}
          />
        </motion.div>
      )}

      {/* Bestsellers in your area */}
      {!trimmedQuery && (
        <motion.div variants={itemVariants}>
          <BestsellersSection
            categories={categories}
            categoriesLoading={categoriesLoading}
            cartItems={cartItems}
            onAddToCart={handleAddToCart}
            onUpdateQuantity={handleUpdateQuantity}
          />
        </motion.div>
      )}

      {/* Deal Zone */}
      {!trimmedQuery && (
        <motion.div variants={itemVariants}>
          <DealZoneSection
            cartItems={cartItems}
            onAddToCart={handleAddToCart}
            onUpdateQuantity={handleUpdateQuantity}
          />
        </motion.div>
      )}

      {/* Shop by Category */}
      {!trimmedQuery && (
        <motion.div variants={itemVariants} className="px-4 py-3">
          <h3 className="text-sm font-bold text-gray-900 mb-3">Shop by Category</h3>
          {categoriesLoading && categories.length === 0 ? (
            <CategoryTileSkeleton />
          ) : categoriesError && categories.length === 0 ? (
            <div className="text-xs text-rose-500">
              {categoriesError}{' '}
              <button onClick={reloadCategories} className="font-bold underline">Retry</button>
            </div>
          ) : categories.length === 0 ? (
            <p className="text-xs text-gray-400 font-medium">No categories yet.</p>
          ) : (
            <CategoryTileGrid categories={categories} />
          )}
        </motion.div>
      )}

      {/* Search Results */}
      <motion.div variants={itemVariants} className="py-2">
        {trimmedQuery ? (
          <>
            <div className="px-4 flex justify-between items-center mb-3">
              <h3 className="text-sm font-bold text-gray-900">Results for “{trimmedQuery}”</h3>
              {!searchLoading && <span className="text-[11px] text-gray-400 font-bold">{searchResults.length} items</span>}
            </div>
            {searchLoading ? (
              <SectionSkeleton rows={1} />
            ) : searchError ? (
              <div className="px-4 text-xs text-rose-500">{searchError}</div>
            ) : sortedSearchResults.length === 0 ? (
              <div className="mx-4 bg-white p-8 text-center rounded-3xl border border-gray-100 text-gray-400 space-y-2">
                <FiShoppingBag className="text-3xl mx-auto text-gray-300" />
                <p className="font-bold text-xs">No products matched “{trimmedQuery}”.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 px-4">
                {sortedSearchResults.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    cartItem={cartItems.find((item) => item.product?.id === product.id)}
                    variant="grid"
                    onAddToCart={handleAddToCart}
                    onUpdateQuantity={handleUpdateQuantity}
                  />
                ))}
              </div>
            )}
          </>
        ) : null}
      </motion.div>

      <Footer storeSettings={storeSettings} categories={categories} />

      {/* Location Selector Modal */}
      {isLocationModalOpen && (
        <div className="fixed inset-0 z-150 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl border-0 sm:border border-gray-100 flex flex-col max-h-[90vh] sm:max-h-[85vh]">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 shrink-0">
              <h3 className="text-sm font-bold text-gray-800">Select Delivery Location</h3>
              <button 
                type="button" 
                onClick={() => setIsLocationModalOpen(false)} 
                className="p-1 text-gray-400 hover:text-gray-700"
              >
                <FiX className="text-lg" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-4 py-3 pr-1">
              <button
                type="button"
                onClick={() => {
                  setIsLocationModalOpen(false);
                  setIsMapModalOpen(true);
                }}
                className="w-full py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-emerald-100 transition cursor-pointer"
              >
                <FiMap className="text-emerald-600 text-sm" /> Select Using Maps
              </button>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-gray-400 uppercase">Saved Addresses</label>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {savedAddresses.length > 0 ? (
                    savedAddresses.map((loc) => {
                      const fullText = formatAddressDisplay(loc);
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => { setDeliveryLocation(fullText); setIsLocationModalOpen(false); }}
                          className={`w-full text-left p-3 rounded-xl text-xs font-medium transition ${
                            deliveryLocation === fullText 
                              ? 'bg-emerald-50 text-emerald-700 font-bold border border-emerald-200' 
                              : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                          }`}
                        >
                          {fullText}
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-gray-400 italic p-2">No saved addresses yet.</p>
                  )}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-gray-100">
                <label className="block text-[10px] font-bold text-gray-400 uppercase">Or Type Custom Address</label>
                <input
                  type="text"
                  placeholder="Enter room/flat, street name..."
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:border-emerald-500 font-medium"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customLocation.trim()) {
                      handleSaveCustomAddress({ streetAddress: customLocation.trim() });
                    }
                  }}
                  disabled={!customLocation.trim()}
                  className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-md disabled:opacity-50 transition cursor-pointer active:scale-[0.99]"
                >
                  Set Custom Address
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Map Picker Modal Component */}
      <MapPickerModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        onSelectLocation={(selected) => {
          handleSaveCustomAddress({
            streetAddress: selected.street_address || selected.address || 'Selected Map Location',
            label: selected.label || 'OTHER',
            lat: selected.latitude !== undefined && selected.latitude !== null ? selected.latitude : selected.lat,
            lng: selected.longitude !== undefined && selected.longitude !== null ? selected.longitude : selected.lng,
            house_name: selected.house_name || '',
            road: selected.road || '',
            area: selected.area || '',
            village: selected.village || '',
            panchayat: selected.panchayat || '',
            taluk: selected.taluk || '',
            district: selected.district || 'Kozhikode',
            pincode: selected.pincode || '',
          });
        }}
      />

      {/* EXIT APP CONFIRMATION MODAL */}
      {showExitModal && (
        <div className="fixed inset-0 z-200 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-gray-100 text-center space-y-4">
            <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto text-2xl">
              <FiAlertCircle />
            </div>
            
            <div>
              <h3 className="text-base font-black text-gray-800">Exit Qiyam Mart?</h3>
              <p className="text-xs text-gray-500 mt-1">Are you sure you want to close the app?</p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={handleCancelExit}
                className="py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-2xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmExit}
                className="py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-2xl shadow-lg shadow-emerald-500/20 transition cursor-pointer"
              >
                Exit App
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default HomePage;