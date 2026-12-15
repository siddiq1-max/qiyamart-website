import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { FiUser, FiLogIn, FiChevronDown, FiMapPin, FiX, FiCheck, FiPlus } from 'react-icons/fi';
import { useDispatch, useSelector } from 'react-redux';
import { fetchCartThunk, selectCart, selectCartItemCount } from '../../redux/cartSlice';
import { DEFAULT_DELIVERY_SETTINGS } from '../../utils/deliveryPricing';
import { CartDrawer } from '../cart/CartDrawer';
import { BottomNavigation } from './BottomNavigation';
import { FloatingCart } from './FloatingCart';
import api from '../../services/api';

export const BottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const cart = useSelector(selectCart);
  const totalItems = useSelector(selectCartItemCount);

  const [isLoggedIn, setIsLoggedIn] = useState(
    () => Boolean(localStorage.getItem('access_token') || localStorage.getItem('token'))
  );
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [deliveryLocation, setDeliveryLocation] = useState(
    () => localStorage.getItem('selected_delivery_location') || 'Select Location'
  );
  const [isAddressDropdownOpen, setIsAddressDropdownOpen] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [storeSettings, setStoreSettings] = useState(DEFAULT_DELIVERY_SETTINGS);

  useEffect(() => {
    if (!cart) {
      dispatch(fetchCartThunk());
    }
  }, [cart, dispatch]);

  useEffect(() => {
    api.get('/adminpanel/settings/')
      .then((res) => {
        if (res.data) {
          setStoreSettings((prev) => ({
            ...prev,
            ...res.data,
            free_delivery_above: parseFloat(res.data.free_delivery_above || 999),
            delivery_charge: parseFloat(res.data.delivery_charge || 40),
            free_delivery_radius_km: parseFloat(res.data.free_delivery_radius_km || 5),
            distance_base_charge: parseFloat(res.data.distance_base_charge || 30),
            distance_per_km_charge: parseFloat(res.data.distance_per_km_charge || 10),
            shop_latitude: parseFloat(res.data.shop_latitude || DEFAULT_DELIVERY_SETTINGS.shop_latitude),
            shop_longitude: parseFloat(res.data.shop_longitude || DEFAULT_DELIVERY_SETTINGS.shop_longitude),
            is_distance_charge_enabled: res.data.is_distance_charge_enabled !== false,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const dropdownRef = useRef(null);

  useEffect(() => {
    const syncAuthAndLocation = () => {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      setIsLoggedIn(Boolean(token));
      const savedLoc = localStorage.getItem('selected_delivery_location');
      if (savedLoc) setDeliveryLocation(savedLoc);
    };
    window.addEventListener('qiyam:auth-logout', syncAuthAndLocation);
    window.addEventListener('qiyam:auth-refreshed', syncAuthAndLocation);
    window.addEventListener('storage', syncAuthAndLocation);
    return () => {
      window.removeEventListener('qiyam:auth-logout', syncAuthAndLocation);
      window.removeEventListener('qiyam:auth-refreshed', syncAuthAndLocation);
      window.removeEventListener('storage', syncAuthAndLocation);
    };
  }, []);

  useEffect(() => {
    const syncLocation = () => {
      const saved = localStorage.getItem('selected_delivery_location');
      if (saved) setDeliveryLocation(saved);
    };
    window.addEventListener('storage', syncLocation);
    return () => window.removeEventListener('storage', syncLocation);
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsAddressDropdownOpen(false);
      }
    };
    if (isAddressDropdownOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isAddressDropdownOpen]);

  const fetchAddresses = async () => {
    setLoadingAddresses(true);
    try {
      const res = await api.get('/accounts/addresses/');
      const addrs = Array.isArray(res.data) ? res.data : (res.data?.results || []);
      setSavedAddresses(addrs);
    } catch {
      setSavedAddresses([]);
    } finally {
      setLoadingAddresses(false);
    }
  };

  const handleOpenAddressDropdown = () => {
    if (!isAddressDropdownOpen) {
      fetchAddresses();
    }
    setIsAddressDropdownOpen((prev) => !prev);
  };

  const formatAddressDisplay = (addr) => {
    if (!addr) return 'Select Location';
    const house = (addr.house_name && addr.house_name !== addr.street_address) ? addr.house_name : '';
    const street = addr.street_address || [addr.road, addr.area, addr.village].filter(Boolean).join(', ');
    const mainAddress = [house, street].filter(Boolean).join(', ') || addr.city || addr.district || 'Kozhikode';
    return addr.label ? `${addr.label} — ${mainAddress}` : mainAddress;
  };

  const handleSelectAddress = (addr) => {
    const display = formatAddressDisplay(addr);
    setDeliveryLocation(display);
    localStorage.setItem('selected_delivery_location', display);
    localStorage.setItem('selected_address_id', addr.id);
    localStorage.setItem('selected_address_data', JSON.stringify(addr));
    setIsAddressDropdownOpen(false);
  };

  const selectedAddressId = localStorage.getItem('selected_address_id');

  return (
    <>
      {/* Unified Top Header Bar */}
      <nav className="sticky top-0 z-50 bg-white border-b border-gray-100 shadow-xs font-poppins">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">

          {/* Left: Logo */}
          <NavLink to="/" className="shrink-0 flex items-center hover:opacity-95 transition" aria-label="Qiyam Mart Home">
            <img
              src="/logo.webp"
              alt="Qiyam Mart - Quality . Goodness . Trust"
              className="h-8 sm:h-10 w-auto object-contain"
            />
          </NavLink>

          {/* Delivery Info & Address Dropdown */}
          <div className="flex items-center gap-2 shrink-0 relative" ref={dropdownRef}>
            <div className="flex flex-col">
              <span className="text-[10px] sm:text-xs font-bold text-emerald-800 tracking-tight flex items-center gap-1">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Quality . Goodness . Trust
              </span>
              <button
                onClick={handleOpenAddressDropdown}
                className="flex items-center text-[11px] sm:text-xs text-gray-600 font-semibold truncate max-w-[130px] sm:max-w-[220px] text-left hover:text-emerald-700 transition cursor-pointer"
              >
                <span className="truncate">{deliveryLocation}</span>
                <FiChevronDown className={`ml-0.5 shrink-0 transition-transform duration-200 ${isAddressDropdownOpen ? 'rotate-180 text-emerald-600' : 'text-gray-700'}`} />
              </button>
            </div>

            {/* Address Dropdown Panel */}
            {isAddressDropdownOpen && (
              <div className="absolute top-full left-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <FiMapPin className="text-emerald-500 text-sm" />
                    <span className="text-xs font-bold text-gray-800">Select Delivery Address</span>
                  </div>
                  <button
                    onClick={() => setIsAddressDropdownOpen(false)}
                    className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-50 cursor-pointer"
                  >
                    <FiX className="text-sm" />
                  </button>
                </div>

                <div className="p-2 max-h-72 overflow-y-auto">
                  {loadingAddresses ? (
                    <div className="py-6 text-center text-xs text-gray-400 font-medium">
                      Loading addresses...
                    </div>
                  ) : savedAddresses.length === 0 ? (
                    <div className="py-6 text-center text-xs text-gray-400">
                      <FiMapPin className="text-2xl mx-auto mb-2 text-gray-300" />
                      <p className="font-medium">No saved addresses</p>
                      <p className="text-[10px] mt-0.5">Add one from your profile</p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {savedAddresses.map((addr) => {
                        const display = formatAddressDisplay(addr);
                        const isSelected = String(addr.id) === String(selectedAddressId) || deliveryLocation === display;
                        return (
                          <button
                            key={addr.id}
                            onClick={() => handleSelectAddress(addr)}
                            className={`w-full text-left px-3 py-2.5 rounded-xl transition flex items-start gap-2.5 cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-50 border border-emerald-200'
                                : 'hover:bg-gray-50 border border-transparent'
                            }`}
                          >
                            <div className={`mt-0.5 shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                              isSelected ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-400'
                            }`}>
                              {isSelected ? <FiCheck className="text-xs" /> : <FiMapPin className="text-xs" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              {addr.label && (
                                <span className={`text-[10px] font-black uppercase tracking-wider block mb-0.5 ${
                                  isSelected ? 'text-emerald-600' : 'text-gray-400'
                                }`}>
                                  {addr.label}
                                </span>
                              )}
                              <p className={`text-xs font-medium leading-snug ${isSelected ? 'text-emerald-800' : 'text-gray-700'}`}>
                                {[addr.house_name, addr.road, addr.area, addr.village].filter(Boolean).join(', ') || addr.street_address || addr.city}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="border-t border-gray-100 px-3 py-2">
                  <button
                    onClick={() => { setIsAddressDropdownOpen(false); navigate('/addresses'); }}
                    className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition cursor-pointer"
                  >
                    <FiPlus className="text-sm" /> Manage Addresses
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-3 ml-auto">

            {/* Account / Profile Button */}
            {isLoggedIn ? (
              <button
                onClick={() => navigate('/profile')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-100 transition cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center font-black">
                  <FiUser className="text-sm" />
                </div>
                <span className="hidden md:inline">Account</span>
              </button>
            ) : (
              <button
                onClick={() => navigate('/login')}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition cursor-pointer shadow-sm"
              >
                <FiLogIn className="text-sm" />
                <span>Login</span>
              </button>
            )}

            {/* Desktop Cart Button (Hidden on Mobile view) */}
            <button
              onClick={() => setIsCartOpen(true)}
              className="hidden sm:flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-md shadow-emerald-600/20 transition cursor-pointer shrink-0"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49c.08-.14.12-.31.12-.48 0-.55-.45-1-1-1H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z"/>
              </svg>
              <div className="flex flex-col text-left leading-tight">
                <span className="text-[10px] font-medium opacity-90">{totalItems} item{totalItems === 1 ? '' : 's'}</span>
                <span className="text-xs font-black">Cart</span>
              </div>
            </button>

          </div>
        </div>
      </nav>

      {/* Mobile Floating Cart Pill + Fixed Bottom Navigation Bar */}
      {!location.pathname.startsWith('/checkout') &&
        !location.pathname.startsWith('/cart') &&
        !location.pathname.startsWith('/payment-result') && (
          <div
            className="fixed inset-x-0 bottom-0 z-40 sm:hidden pointer-events-none px-3 pt-2 flex flex-col items-center gap-2.5"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            <FloatingCart itemCount={totalItems} onClick={() => setIsCartOpen(true)} />
            <BottomNavigation />
          </div>
        )}

      {/* Cart Side-Drawer */}
      <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} storeSettings={storeSettings} />
    </>
  );
};