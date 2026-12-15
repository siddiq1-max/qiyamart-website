import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { 
  FiX, 
  FiShoppingBag, 
  FiPlus, 
  FiMinus, 
  FiTrash2, 
  FiArrowRight, 
  FiTruck, 
  FiTag, 
  FiCheckCircle, 
  FiInfo, 
  FiAlertCircle, 
  FiChevronUp, 
  FiChevronDown,
  FiMapPin
} from 'react-icons/fi';
import { selectCart, updateCartThunk } from '../../redux/cartSlice';
import api from '../../services/api';
import { calculateFullDeliveryFee, DEFAULT_DELIVERY_SETTINGS } from '../../utils/deliveryPricing';
import { calculatePriceBreakdown, getItemPricing } from '../../utils/orderPricing';

export function CartDrawer({ isOpen, onClose, storeSettings }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const cart = useSelector(selectCart);

  const [internalSettings, setInternalSettings] = useState(DEFAULT_DELIVERY_SETTINGS);

  useEffect(() => {
    if (storeSettings && storeSettings.shop_latitude !== undefined) return;
    api.get('/adminpanel/settings/')
      .then((res) => {
        if (res.data) {
          setInternalSettings((prev) => ({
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
  }, [storeSettings]);

  const activeSettings = useMemo(() => {
    return { ...DEFAULT_DELIVERY_SETTINGS, ...(internalSettings || {}), ...(storeSettings || {}) };
  }, [storeSettings, internalSettings]);

  // Selected Address for distance-based delivery calculations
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
      console.error('Failed to load address for distance charge in cart:', err);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetchSelectedAddress();

    const handleStorage = () => {
      fetchSelectedAddress();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [isOpen, fetchSelectedAddress]);

  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponsList, setCouponsList] = useState([]);
  const [couponError, setCouponError] = useState('');
  const [showGstBreakdown, setShowGstBreakdown] = useState(false);
  const [showFullSummary, setShowFullSummary] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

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
  }, [isOpen]);

  const items = cart?.items || [];
  const totalItems = cart?.total_items || 0;
  const subtotal = parseFloat(cart?.subtotal || 0);

  const priceBreakdown = useMemo(() => {
    return calculatePriceBreakdown(items, discount, subtotal);
  }, [items, discount, subtotal]);

  // Dynamic Distance & Base Delivery Calculations
  const deliveryCalc = useMemo(() => {
    const coords = (selectedAddress?.latitude !== null && selectedAddress?.latitude !== undefined && selectedAddress?.longitude !== null && selectedAddress?.longitude !== undefined)
      ? { lat: Number(selectedAddress.latitude), lng: Number(selectedAddress.longitude) }
      : (selectedAddress?.lat !== null && selectedAddress?.lat !== undefined && selectedAddress?.lng !== null && selectedAddress?.lng !== undefined)
      ? { lat: Number(selectedAddress.lat), lng: Number(selectedAddress.lng) }
      : null;
    return calculateFullDeliveryFee(subtotal, coords, activeSettings);
  }, [subtotal, selectedAddress, activeSettings]);

  if (!isOpen) return null;

  const baseDeliveryCharge = deliveryCalc.baseDeliveryCharge;
  const distanceCharge = deliveryCalc.distanceCharge;
  const deliveryFee = deliveryCalc.totalDeliveryFee;
  const distanceKm = deliveryCalc.distanceKm;
  const isWithinFreeRadius = deliveryCalc.isWithinFreeRadius;
  const freeRadiusKm = deliveryCalc.freeRadiusKm;
  const freeDeliveryThreshold = deliveryCalc.freeDeliveryAbove;
  const isFreeDelivery = baseDeliveryCharge === 0;
  const amountNeeded = Math.max(0, freeDeliveryThreshold - subtotal);
  const progressPercent = freeDeliveryThreshold > 0 ? Math.min(100, (subtotal / freeDeliveryThreshold) * 100) : 100;

  const discountRatio = subtotal > 0 ? Math.max(0, (subtotal - discount) / subtotal) : 1;

  let totalGstAmount = 0;
  items.forEach((item) => {
    const prod = item.product || {};
    const gstRate = parseFloat(prod.gst_rate || item.gst_rate || 0);
    const itemTotal = parseFloat(item.item_total || 0);

    const discountedItemTotal = itemTotal * discountRatio;
    const itemGst = (discountedItemTotal * gstRate) / 100;
    totalGstAmount += itemGst;
  });

  const taxableAmount = Math.max(0, subtotal - discount);
  const effectiveGstRate = taxableAmount > 0 ? ((totalGstAmount / taxableAmount) * 100).toFixed(1) : '0';
  
  const cgstAmount = totalGstAmount / 2;
  const sgstAmount = totalGstAmount / 2;
  const total = taxableAmount + totalGstAmount + deliveryFee;

  const handleUpdateQuantity = (productId, action, variantWeight = '', variantPrice = null) => {
    dispatch(updateCartThunk({ productId, action, variantWeight, variantPrice }));
  };

  const handleRemoveItem = (productId, variantWeight = '') => {
    dispatch(updateCartThunk({ productId, action: 'REMOVE', variantWeight }));
  };

  const handleCheckout = () => {
    onClose();
    
    const checkoutState = {
      discount,
      appliedCoupon,
      couponCode: appliedCoupon?.code || couponCode,
      gstRate: effectiveGstRate,
      gstAmount: totalGstAmount,
      cgstAmount,
      sgstAmount,
      taxableAmount,
    };

    // Check if user is logged in
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!token) {
      // Redirect to login, saving the target route & checkout state
      navigate('/login', {
        state: {
          from: '/checkout',
          checkoutState,
        },
      });
      return;
    }

    navigate('/checkout', { state: checkoutState });
  };

  const handleApplyCoupon = (e, codeToApply = null) => {
    if (e) e.preventDefault();
    const code = (codeToApply || couponCode).trim().toUpperCase();

    if (!code) return;

    setCouponError('');
    const matchedCoupon = couponsList.find((c) => c.code.toUpperCase() === code && c.is_active);

    if (matchedCoupon) {
      let discountAmount = 0;
      const percentageVal = parseFloat(matchedCoupon.discount_percentage || 0);
      const flatAmountVal = parseFloat(matchedCoupon.discount_amount || matchedCoupon.discount_value || matchedCoupon.value || 0);
      const discountType = matchedCoupon.discount_type ? matchedCoupon.discount_type.toUpperCase() : null;

      if (discountType === 'FLAT' || (percentageVal === 0 && flatAmountVal > 0)) {
        discountAmount = flatAmountVal;
      } else if (discountType === 'PERCENTAGE' || percentageVal > 0) {
        discountAmount = (subtotal * percentageVal) / 100;
      }

      discountAmount = Math.min(discountAmount, subtotal);

      setDiscount(discountAmount);
      setAppliedCoupon(matchedCoupon);
      setCouponCode(matchedCoupon.code);
    } else {
      setDiscount(0);
      setAppliedCoupon(null);
      setCouponError('Invalid or expired coupon code');
    }
  };

  const getImageUrl = (product) => {
    if (!product) return null;
    let imgPath = product.image || product.primary_image;
    if (!imgPath && Array.isArray(product.images) && product.images.length > 0) {
      const primaryObj = product.images.find((i) => i.is_primary) || product.images[0];
      imgPath = typeof primaryObj === 'string' ? primaryObj : primaryObj?.image;
    }
    if (!imgPath) return null;
    if (imgPath.startsWith('http://') || imgPath.startsWith('https://')) return imgPath;
    const baseURL = api.defaults.baseURL ? api.defaults.baseURL.replace('/api/v1', '') : 'https://api.qiyammart.com';
    return `${baseURL}${imgPath.startsWith('/') ? '' : '/'}${imgPath}`;
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden font-poppins">
      <div onClick={onClose} className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity" />

      <div className="fixed bottom-0 inset-x-0 sm:inset-y-0 sm:right-0 sm:left-auto max-w-full flex">
        <div className="w-full sm:w-screen sm:max-w-md h-[70vh] sm:h-full bg-white shadow-2xl flex flex-col justify-between border-t sm:border-t-0 sm:border-l border-gray-100 rounded-t-3xl sm:rounded-none overflow-hidden transition-all duration-300">
          
          {/* Mobile Sheet Handle Visual */}
          <div className="sm:hidden w-full flex justify-center pt-2.5 pb-1 bg-white">
            <div className="w-12 h-1 bg-gray-300 rounded-full" />
          </div>

          {/* Header */}
          <div className="px-4 py-3 sm:p-5 border-b border-gray-100 flex items-center justify-between bg-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-2xl text-base sm:text-lg">
                <FiShoppingBag />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-black text-gray-800 leading-tight">Your Cart</h2>
                <p className="text-[11px] sm:text-xs text-gray-400 font-medium">{totalItems} items</p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close cart" className="p-2 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-50 hover:bg-gray-100 transition cursor-pointer">
              <FiX className="text-base sm:text-lg" />
            </button>
          </div>

          {/* Delivery Progress Bar */}
          <div className="bg-emerald-50/70 px-4 py-2.5 sm:p-4 border-b border-emerald-100/60 space-y-1.5 shrink-0">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-950">
              <span className="flex items-center gap-1.5 truncate">
                <FiTruck className="text-emerald-600 shrink-0 text-sm" />
                <span className="truncate">
                  {isFreeDelivery 
                    ? (distanceCharge > 0 ? '🎉 Free Base Delivery Unlocked!' : '🎉 Free Delivery Unlocked!') 
                    : `Add ₹${amountNeeded.toFixed(2)} for FREE Delivery`}
                </span>
              </span>
            </div>
            <div className="w-full bg-emerald-200/80 h-1.5 sm:h-2 rounded-full overflow-hidden">
              <div className="bg-emerald-500 h-full transition-all duration-500 rounded-full" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>

          {/* Place Radius / Distance Extra Charge Badge */}
          {distanceKm !== null && (
            <div className={`px-4 py-2 border-b text-xs font-medium flex items-center justify-between shrink-0 ${
              isWithinFreeRadius 
                ? 'bg-emerald-50/50 border-emerald-100 text-emerald-800' 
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
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 divide-y divide-gray-100/70">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-3 py-10">
                <div className="w-14 h-14 sm:w-16 sm:h-16 bg-gray-50 rounded-2xl flex items-center justify-center text-2xl text-gray-300">
                  <FiShoppingBag />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-800">Your cart is empty</h3>
                  <p className="text-xs text-gray-400 mt-0.5">Add fresh items to your basket!</p>
                </div>
              </div>
            ) : (
              <>
                {items.map((item) => {
                  const prod = item.product || {};
                  const imageUrl = getImageUrl(prod) || 'https://via.placeholder.com/80';
                  const displayTotal = parseFloat(item.item_total || 0);
                  const pricing = getItemPricing(item);

                  const discountedQty = item.discounted_quantity || 0;
                  const fullPriceQty = item.full_price_quantity || 0;
                  const itemGstRate = parseFloat(prod.gst_rate || item.gst_rate || 0);

                  return (
                    <div key={item.id || prod.id} className="pt-3.5 first:pt-0 flex gap-3 items-center">
                      <img src={imageUrl} alt={prod.name} className="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-2xl border border-gray-100 bg-gray-50 shrink-0" onError={(e) => { e.target.onerror = null; e.target.src = 'https://via.placeholder.com/80?text=Item'; }} />
                      
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <h4 className="font-bold text-xs text-gray-800 truncate">{prod.name}</h4>
                        <p className="text-[10px] text-gray-400 font-medium">{item.variant_weight || prod.unit || prod.weight || '1 unit'}</p>
                        
                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                          <p className="text-xs font-black text-emerald-600">₹{displayTotal.toFixed(2)}</p>
                          {pricing.hasDiscount && (
                            <span className="text-[10px] text-gray-400 line-through">₹{pricing.originalLineTotal.toFixed(2)}</span>
                          )}
                          <span className="text-[9px] bg-gray-100 text-gray-600 font-bold px-1.5 py-0.5 rounded-md">
                            GST {itemGstRate}%
                          </span>
                        </div>

                        {fullPriceQty > 0 && discountedQty > 0 && (
                          <div className="inline-flex items-center gap-1 text-[9px] bg-amber-50 text-amber-800 border border-amber-200 font-bold px-1.5 py-0.5 rounded-md">
                            <FiAlertCircle className="shrink-0" />
                            {discountedQty}x @ ₹{prod.discount_price} + {fullPriceQty}x @ ₹{prod.price}
                          </div>
                        )}
                      </div>

                      {/* Quantity Controls */}
                      <div className="flex items-center bg-gray-50 border border-gray-200/80 rounded-xl p-1 shrink-0 gap-1">
                        <button onClick={() => handleUpdateQuantity(prod.id, 'DECREMENT', item.variant_weight, item.variant_price)} className="w-6 h-6 rounded-lg bg-white border border-gray-200/60 text-gray-700 hover:bg-gray-100 flex items-center justify-center text-xs font-bold transition cursor-pointer">
                          <FiMinus />
                        </button>
                        <span className="w-6 text-center text-xs font-bold text-gray-800">{item.quantity}</span>
                        <button onClick={() => handleUpdateQuantity(prod.id, 'INCREMENT', item.variant_weight, item.variant_price)} className="w-6 h-6 rounded-lg bg-emerald-500 text-white flex items-center justify-center text-xs font-bold transition cursor-pointer hover:bg-emerald-600 shadow-xs">
                          <FiPlus />
                        </button>
                      </div>

                      {/* Remove Item */}
                      <button type="button" onClick={() => handleRemoveItem(prod.id, item.variant_weight)} aria-label="Remove item" className="text-gray-300 hover:text-rose-500 p-1 shrink-0 transition cursor-pointer">
                        <FiTrash2 className="text-sm" />
                      </button>
                    </div>
                  );
                })}

                {/* Available Coupons */}
                {couponsList.filter((c) => c.show_in_cart !== false && c.is_active).length > 0 && (
                  <div className="pt-3 space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Available Store Coupons</label>
                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                      {couponsList
                        .filter((c) => c.show_in_cart !== false && c.is_active)
                        .map((c) => (
                          <button key={c.id || c.code} onClick={() => handleApplyCoupon(null, c.code)} className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border border-emerald-200 transition flex items-center gap-1.5 cursor-pointer ${appliedCoupon?.code === c.code ? 'bg-emerald-500 text-white shadow-xs' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}>
                            <FiTag className="text-[10px]" /> {c.code}
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {/* Coupon Input Form */}
                <div className="pt-3 space-y-1">
                  <form onSubmit={handleApplyCoupon} className="bg-white rounded-2xl border border-gray-200/80 p-1 flex gap-2">
                    <div className="flex items-center gap-2 flex-1 bg-gray-50 rounded-xl px-3 border border-transparent">
                      <FiTag className="text-emerald-500 text-xs" />
                      <input type="text" placeholder="Promo Code" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} className="w-full bg-transparent text-xs py-2 focus:outline-none uppercase font-bold text-gray-800" />
                    </div>
                    <button type="submit" className="px-4 bg-emerald-500 text-white font-bold text-xs rounded-xl cursor-pointer hover:bg-emerald-600 transition shadow-xs">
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
              </>
            )}
          </div>

          {/* Sticky Expandable Footer Checkout Summary */}
          {items.length > 0 && (
            <div className="p-3 sm:p-5 border-t border-gray-100 bg-white shadow-lg space-y-2 shrink-0">
              
              {/* Mobile Quick Expandable Summary */}
              <div className="sm:hidden">
                <button
                  onClick={() => setShowFullSummary(!showFullSummary)}
                  className="w-full flex items-center justify-between text-xs font-bold text-gray-700 bg-gray-50 px-3 py-2 rounded-xl"
                >
                  <span className="flex items-center gap-1">
                    Bill Summary {distanceCharge > 0 && <span className="text-[10px] text-amber-700 font-bold">(+₹{distanceCharge.toFixed(0)} radius fee)</span>} {showFullSummary ? <FiChevronDown /> : <FiChevronUp />}
                  </span>
                  <span className="text-emerald-600 font-black">₹{total.toFixed(2)}</span>
                </button>
              </div>

              {/* Full Detailed Summary */}
              <div className={`${showFullSummary ? 'block' : 'hidden'} sm:block space-y-2 text-xs text-gray-600 pt-1 sm:pt-0`}>
                <div className="flex justify-between font-medium text-gray-600">
                  <span>Total Price (MRP)</span>
                  <span className="font-bold text-gray-800 font-mono">₹{priceBreakdown.totalOriginalPrice.toFixed(2)}</span>
                </div>

                {priceBreakdown.totalDiscount > 0 && (
                  <div className="flex justify-between font-semibold text-emerald-600">
                    <span>Total Discount</span>
                    <span className="font-mono">-₹{priceBreakdown.totalDiscount.toFixed(2)}</span>
                  </div>
                )}

                <div className="flex justify-between font-bold text-gray-800 border-t border-dashed border-gray-200 pt-1.5 pb-0.5">
                  <span>Price After Discount</span>
                  <span className="text-emerald-700 font-bold font-mono">₹{priceBreakdown.priceAfterDiscount.toFixed(2)}</span>
                </div>

                <div className="space-y-1 bg-gray-50/80 p-2 rounded-xl border border-gray-100">
                  <div className="flex justify-between font-semibold items-center">
                    <button
                      onClick={() => setShowGstBreakdown(!showGstBreakdown)}
                      className="flex items-center gap-1 text-gray-700 hover:text-emerald-600 transition text-[11px] cursor-pointer"
                    >
                      <span>GST ({effectiveGstRate}%)</span>
                      <FiInfo className="text-gray-400" />
                    </button>
                    <span className="font-bold text-gray-800">₹{totalGstAmount.toFixed(2)}</span>
                  </div>

                  {showGstBreakdown && (
                    <div className="pl-2 pt-1 border-t border-gray-200/60 text-[10px] space-y-0.5 text-gray-500">
                      <div className="flex justify-between">
                        <span>CGST</span>
                        <span>₹{cgstAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>SGST</span>
                        <span>₹{sgstAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-gray-400 pt-0.5 border-t border-gray-100 font-mono">
                        <span>GSTIN</span>
                        <span className="font-semibold text-gray-600">{activeSettings?.gst_number || '32CLRPM8316H1ZT'}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Base Delivery Fee */}
                <div className="flex justify-between font-semibold">
                  <span>Base Delivery Fee</span>
                  <span>
                    {baseDeliveryCharge === 0 ? (
                      <strong className="text-emerald-600">FREE (Order ₹{deliveryCalc.freeDeliveryAbove}+)</strong>
                    ) : (
                      `₹${baseDeliveryCharge.toFixed(2)}`
                    )}
                  </span>
                </div>

                {/* Distance / Place Radius Delivery Charge */}
                <div className="flex justify-between font-semibold">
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

                <div className="flex justify-between text-sm font-black text-gray-900 pt-2 border-t border-gray-100">
                  <span>Total Amount</span>
                  <span className="text-emerald-600">₹{total.toFixed(2)}</span>
                </div>
              </div>

              {/* Action Button */}
              <button
                onClick={handleCheckout}
                className="w-full py-3.5 sm:py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs sm:text-xs rounded-2xl transition shadow-lg shadow-emerald-500/20 flex items-center justify-between px-5 cursor-pointer"
              >
                <div className="text-left sm:hidden">
                  <span className="block text-[10px] text-emerald-100 uppercase tracking-wider font-bold">Total</span>
                  <span className="text-sm font-black">₹{total.toFixed(2)}</span>
                </div>
                <span className="flex items-center gap-2 mx-auto sm:mx-0">
                  <span>Proceed to Checkout</span>
                  <FiArrowRight className="text-sm" />
                </span>
              </button>
              <p className="text-[10px] text-gray-400 text-center pt-2">
                All prices in INR (₹) inclusive of GST. Orders subject to Qiyam Mart&apos;s{' '}
                <a href="/terms-and-conditions" onClick={(e) => { e.preventDefault(); onClose(); navigate('/terms-and-conditions'); }} className="text-emerald-600 underline">
                  Terms
                </a>
                {' '}&amp;{' '}
                <a href="/refunds-and-cancellations" onClick={(e) => { e.preventDefault(); onClose(); navigate('/refunds-and-cancellations'); }} className="text-emerald-600 underline">
                  Refund Policy
                </a>.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}