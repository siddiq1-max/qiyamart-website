import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiTrash2, FiPlus, FiMinus, FiArrowLeft, FiTag, FiCheckCircle, FiLock, FiTruck, FiMapPin } from 'react-icons/fi';
import { useDispatch, useSelector } from 'react-redux';
import { 
  fetchCartThunk, 
  updateCartThunk, 
  selectCart, 
  selectCartItems 
} from '../redux/cartSlice';
import { isGuestUser } from '../utils/guestCart';
import api from '../services/api';
import { calculateFullDeliveryFee, DEFAULT_DELIVERY_SETTINGS } from '../utils/deliveryPricing';
import { calculatePriceBreakdown, getItemPricing } from '../utils/orderPricing';

const CartPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const cart = useSelector(selectCart);
  const items = useSelector(selectCartItems);
  const loading = useSelector((state) => state.cart.loading);

  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponsList, setCouponsList] = useState([]);
  const [couponError, setCouponError] = useState('');

  const [storeSettings, setStoreSettings] = useState(DEFAULT_DELIVERY_SETTINGS);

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

  // Selected Address for distance-based calculations
  const [selectedAddress, setSelectedAddress] = useState(() => {
    try {
      const raw = localStorage.getItem('selected_address_data');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const fetchSelectedAddress = useCallback(async () => {
    try {
      const raw = localStorage.getItem('selected_address_data');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.latitude !== undefined || parsed.lat !== undefined)) {
          setSelectedAddress(parsed);
          return;
        }
      }
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      if (!token) return;

      const res = await api.get('/accounts/addresses/');
      const list = Array.isArray(res.data) ? res.data : (res.data?.results || []);
      if (list.length > 0) {
        const storedId = localStorage.getItem('selected_address_id');
        const matching = list.find((a) => String(a.id) === String(storedId));
        const chosen = matching || list.find((a) => a.is_default) || list[0];
        if (chosen) {
          setSelectedAddress(chosen);
          localStorage.setItem('selected_address_id', String(chosen.id));
          localStorage.setItem('selected_address_data', JSON.stringify(chosen));
        }
      }
    } catch (err) {
      console.error('Failed to load address for distance charge in cart page:', err);
    }
  }, []);

  useEffect(() => {
    fetchSelectedAddress();
    const handleStorage = () => fetchSelectedAddress();
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [fetchSelectedAddress]);

  // Fetch Cart and Available Coupons from Django /discounts/coupons/
  useEffect(() => {
    dispatch(fetchCartThunk());

    const fetchCoupons = async () => {
      try {
        const response = await api.get('/discounts/coupons/');
        const data = response.data.results || (Array.isArray(response.data) ? response.data : []);
        setCouponsList(data);
      } catch (err) {
        console.error('Error loading coupons:', err);
      }
    };

    fetchCoupons();
  }, [dispatch]);

  const handleUpdateCart = (productOrId, action) => {
    // Support both product object and plain ID
    const productId = typeof productOrId === 'object' ? productOrId.id : productOrId;
    const product = typeof productOrId === 'object' ? productOrId : null;
    dispatch(updateCartThunk({ productId, action, product }));
  };

  // Dynamic API Validation for Coupons
  const handleApplyCoupon = (e, codeToApply = null) => {
    if (e) e.preventDefault();
    const code = (codeToApply || couponCode).trim().toUpperCase();

    if (!code) return;

    setCouponError('');
    const matchedCoupon = couponsList.find((c) => c.code.toUpperCase() === code && c.is_active);

    if (matchedCoupon) {
      let discountAmount = 0;
      const subtotal = cart?.subtotal || 0;

      if (matchedCoupon.discount_type === 'PERCENTAGE' || matchedCoupon.discount_percentage) {
        const pct = matchedCoupon.discount_percentage || matchedCoupon.value;
        discountAmount = (subtotal * parseFloat(pct)) / 100;
      } else {
        discountAmount = parseFloat(matchedCoupon.discount_amount || matchedCoupon.value || 0);
      }

      setDiscount(discountAmount);
      setAppliedCoupon(matchedCoupon);
      setCouponCode(matchedCoupon.code);
    } else {
      // Ignore invalid/expired coupons and continue checkout at the normal price.
      setDiscount(0);
      setAppliedCoupon(null);
      setCouponCode('');
      setCouponError('Invalid or expired coupon. You can continue without a discount.');
    }
  };

  // Helper Function: Resolve Image URLs Safely
  const getImageUrl = (product) => {
    if (!product) return null;

    // Check single image string attribute
    let imgPath = product.image || product.primary_image;

    // Check nested images array
    if (!imgPath && Array.isArray(product.images) && product.images.length > 0) {
      const primaryObj = product.images.find((i) => i.is_primary) || product.images[0];
      imgPath = typeof primaryObj === 'string' ? primaryObj : primaryObj?.image;
    }

    if (!imgPath) return null;

    // Prepend API Base URL if it's a relative media path from Django
    if (imgPath.startsWith('http://') || imgPath.startsWith('https://')) {
      return imgPath;
    }
    
    const baseURL = api.defaults.baseURL ? api.defaults.baseURL.replace('/api/v1', '') : 'https://api.qiyammart.com';
    return `${baseURL}${imgPath.startsWith('/') ? '' : '/'}${imgPath}`;
  };

  if (loading && !cart) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center text-xs text-gray-500 font-bold">Loading Cart...</div>;
  }

  const subtotal = cart?.subtotal || 0;
  const priceBreakdown = useMemo(() => {
    return calculatePriceBreakdown(items, discount, subtotal);
  }, [items, discount, subtotal]);

  const deliveryCalc = useMemo(() => {
    const coords = (selectedAddress?.latitude !== null && selectedAddress?.latitude !== undefined && selectedAddress?.longitude !== null && selectedAddress?.longitude !== undefined)
      ? { lat: Number(selectedAddress.latitude), lng: Number(selectedAddress.longitude) }
      : (selectedAddress?.lat !== null && selectedAddress?.lat !== undefined && selectedAddress?.lng !== null && selectedAddress?.lng !== undefined)
      ? { lat: Number(selectedAddress.lat), lng: Number(selectedAddress.lng) }
      : null;
    return calculateFullDeliveryFee(subtotal, coords, storeSettings);
  }, [subtotal, selectedAddress, storeSettings]);

  const baseDeliveryCharge = deliveryCalc.baseDeliveryCharge;
  const distanceCharge = deliveryCalc.distanceCharge;
  const deliveryFee = deliveryCalc.totalDeliveryFee;
  const distanceKm = deliveryCalc.distanceKm;
  const isWithinFreeRadius = deliveryCalc.isWithinFreeRadius;
  const freeRadiusKm = deliveryCalc.freeRadiusKm;
  const total = Math.max(0, subtotal - discount + deliveryFee);

  return (
    <div className="min-h-screen bg-gray-50 pb-28 font-poppins">
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button onClick={() => navigate(-1)} className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 cursor-pointer">
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800">Shopping Cart ({cart?.total_items || 0})</h1>
          <div className="w-8" />
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 space-y-4">
        {items.length === 0 ? (
          <div className="bg-white rounded-3xl p-8 text-center border border-gray-100 my-8 space-y-3">
            <p className="text-4xl">🛍️</p>
            <h2 className="text-sm font-bold text-gray-800">Your Cart is Empty</h2>
            <p className="text-xs text-gray-400">Explore products and add them to your cart.</p>
            <Link
              to="/shop"
              className="inline-block mt-2 px-6 py-2.5 bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-500/20"
            >
              Start Shopping
            </Link>
          </div>
        ) : (
          <>
            {/* Distance / Radius Delivery Badge */}
            {distanceKm !== null && (
              <div className={`p-3 rounded-2xl border text-xs font-medium flex items-center justify-between ${
                isWithinFreeRadius 
                  ? 'bg-emerald-50/70 border-emerald-100 text-emerald-800' 
                  : 'bg-amber-50/80 border-amber-200/70 text-amber-900'
              }`}>
                <div className="flex items-center gap-1.5 truncate">
                  <FiMapPin className="text-sm shrink-0" />
                  <span className="truncate">
                    <strong>{distanceKm} km</strong> from store
                    {selectedAddress?.city || selectedAddress?.district || selectedAddress?.street_address ? ` • ${selectedAddress.city || selectedAddress.district || selectedAddress.street_address}` : ''}
                  </span>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                  isWithinFreeRadius ? 'bg-emerald-200/60 text-emerald-900' : 'bg-amber-200/60 text-amber-900'
                }`}>
                  {isWithinFreeRadius ? 'Free Radius Zone' : `+₹${distanceCharge.toFixed(2)} Radius Charge`}
                </span>
              </div>
            )}

            {/* Cart Items List */}
            <div className="bg-white rounded-3xl p-4 border border-gray-100 space-y-3 shadow-xs">
              {items.map((item) => {
                const imgUrl = getImageUrl(item.product);
                const pricing = getItemPricing(item);
                return (
                  <div key={item.id} className="flex items-center gap-3 pb-3 border-b border-gray-50 last:border-0 last:pb-0">
                    <div className="w-16 h-16 bg-gray-50 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden border border-gray-100">
                      {imgUrl ? (
                        <img 
                          src={imgUrl} 
                          alt={item.product?.name} 
                          className="w-full h-full object-cover" 
                          onError={(e) => { e.target.onerror = null; e.target.src = 'https://via.placeholder.com/64?text=Item'; }} 
                        />
                      ) : (
                        <span className="text-xl">📦</span>
                      )}
                    </div>
                    
                    <div className="flex-1">
                      <h3 className="text-xs font-bold text-gray-800 line-clamp-1">{item.product?.name}</h3>
                      <p className="text-[10px] text-gray-400 font-semibold">{item.variant_weight || item.product?.unit || item.product?.weight || '1 unit'}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-xs font-black text-gray-900">₹{item.item_total}</span>
                        {pricing.hasDiscount && (
                          <span className="text-[10px] text-gray-400 line-through">₹{pricing.originalLineTotal.toFixed(2)}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 bg-gray-50 p-1.5 rounded-xl border border-gray-200">
                      <button onClick={() => handleUpdateCart(item.product.id, 'DECREMENT', item.variant_weight, item.variant_price)} className="p-1 hover:bg-white rounded-lg cursor-pointer">
                        <FiMinus className="text-xs text-gray-600" />
                      </button>
                      <span className="text-xs font-bold px-1">{item.quantity}</span>
                      <button onClick={() => handleUpdateCart(item.product.id, 'INCREMENT', item.variant_weight, item.variant_price)} className="p-1 hover:bg-white rounded-lg cursor-pointer">
                        <FiPlus className="text-xs text-gray-600" />
                      </button>
                    </div>

                    <button onClick={() => handleUpdateCart(item.product.id, 'REMOVE', item.variant_weight)} className="text-gray-400 hover:text-rose-500 p-1 cursor-pointer">
                      <FiTrash2 />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Live Available Coupons Pills */}
            {couponsList.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Available Store Coupons</label>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {couponsList.map((c) => (
                    <button
                      key={c.id || c.code}
                      onClick={() => handleApplyCoupon(null, c.code)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border border-emerald-200 transition flex items-center gap-1 ${
                        appliedCoupon?.code === c.code ? 'bg-emerald-500 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      <FiTag className="text-[10px]" /> {c.code}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bill & Coupon Summary Input */}
            <div className="space-y-1">
              <form onSubmit={handleApplyCoupon} className="bg-white rounded-2xl p-3 border border-gray-100 flex gap-2">
                <div className="flex items-center gap-2 flex-1 bg-gray-50 rounded-xl px-3 border border-gray-200">
                  <FiTag className="text-emerald-500 text-xs" />
                  <input
                    type="text"
                    placeholder="Enter Promo Code"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    className="w-full bg-transparent text-xs py-2 focus:outline-none uppercase font-bold"
                  />
                </div>
                <button type="submit" className="px-4 bg-emerald-500 text-white font-bold text-xs rounded-xl cursor-pointer hover:bg-emerald-600 transition">
                  Apply
                </button>
              </form>
              {couponError && <p className="text-[10px] font-bold text-rose-500 px-2">{couponError}</p>}
              {appliedCoupon && (
                <p className="text-[10px] font-bold text-emerald-600 px-2 flex items-center gap-1">
                  <FiCheckCircle /> Coupon "{appliedCoupon.code}" Applied!
                </p>
              )}
            </div>

            {/* Bill Details */}
            <div className="bg-white rounded-3xl p-5 border border-gray-100 space-y-2 text-xs">
              <h3 className="font-bold text-gray-800 uppercase tracking-wider text-[10px] mb-2">Order Summary</h3>
              <div className="flex justify-between text-gray-600">
                <span>Total Price (MRP)</span>
                <span className="font-semibold text-gray-800 font-mono">₹{priceBreakdown.totalOriginalPrice.toFixed(2)}</span>
              </div>
              {priceBreakdown.totalDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Total Discount</span>
                  <span className="font-mono">-₹{priceBreakdown.totalDiscount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-gray-800 border-t border-dashed border-gray-200 pt-1.5 pb-0.5">
                <span>Price After Discount</span>
                <span className="text-emerald-700 font-bold font-mono">₹{priceBreakdown.priceAfterDiscount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Base Delivery Fee</span>
                <span>
                  {baseDeliveryCharge === 0 ? (
                    <strong className="text-emerald-600">FREE (Order ₹{deliveryCalc.freeDeliveryAbove}+)</strong>
                  ) : (
                    `₹${baseDeliveryCharge.toFixed(2)}`
                  )}
                </span>
              </div>

              {/* Distance Delivery Charge */}
              <div className="flex justify-between text-gray-600">
                <span className="flex items-center gap-1">
                  <span>Distance Delivery Charge</span>
                  {distanceKm !== null && (
                    <span className="text-[10px] text-gray-400">({distanceKm} km)</span>
                  )}
                </span>
                <span>
                  {distanceCharge === 0 ? (
                    <strong className="text-emerald-600">
                      ₹0.00 {distanceKm !== null ? `(Within ${freeRadiusKm} km)` : ''}
                    </strong>
                  ) : (
                    <span className="text-amber-800 font-bold">+₹{distanceCharge.toFixed(2)}</span>
                  )}
                </span>
              </div>

              {/* Combined Total Delivery Fee if distance charge applies */}
              {distanceCharge > 0 && (
                <div className="flex justify-between text-gray-500 text-[11px] bg-gray-50 px-2 py-1 rounded-lg">
                  <span>Total Delivery Fee</span>
                  <span className="font-bold text-gray-700">₹{deliveryFee.toFixed(2)}</span>
                </div>
              )}
              <div className="border-t border-gray-100 pt-3 flex justify-between font-black text-sm text-gray-900">
                <span>Total Amount</span>
                <span>₹{total.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={() => {
                if (isGuestUser()) {
                  navigate('/login?next=/checkout');
                } else {
                  navigate('/checkout', {
                    state: appliedCoupon
                      ? { discount, couponCode: appliedCoupon.code }
                      : { discount: 0, couponCode: '' },
                  });
                }
              }}
              className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-2xl text-xs shadow-lg shadow-emerald-500/20 transition cursor-pointer flex items-center justify-center gap-2"
            >
              {isGuestUser() && <FiLock className="text-sm" />}
              {isGuestUser() ? 'Login to Checkout' : `Proceed to Checkout (₹${total.toFixed(2)})`}
            </button>
            <p className="text-[10px] text-gray-400 text-center pt-2">
              All prices in INR (₹) inclusive of taxes. Protected by Qiyam Mart&apos;s{' '}
              <Link to="/terms-and-conditions" className="text-emerald-600 underline">Terms</Link> &amp;{' '}
              <Link to="/refunds-and-cancellations" className="text-emerald-600 underline">Refund Policy</Link>.
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default CartPage;