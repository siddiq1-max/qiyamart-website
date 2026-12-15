import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { 
  FiArrowLeft, 
  FiMapPin, 
  FiCreditCard, 
  FiCheckCircle, 
  FiShoppingBag, 
  FiTag,
  FiChevronDown,
  FiPlus,
  FiInfo,
  FiAlertCircle,
  FiTruck,
  FiClock,
  FiZap,
} from 'react-icons/fi';
import { FaWallet } from 'react-icons/fa';
import { useDispatch, useSelector } from 'react-redux';
import { fetchCartThunk, selectCart, selectCartItems } from '../redux/cartSlice';
import api from '../services/api';
import { triggerCashfreeCheckout } from '../services/cashfree';
import { showWarning, showError, showSuccess } from '../context/PopupContext';
import { calculateFullDeliveryFee, DEFAULT_DELIVERY_SETTINGS } from '../utils/deliveryPricing';
import { calculatePriceBreakdown, getItemPricing } from '../utils/orderPricing';

const CheckoutPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  // Authentication check: redirect to /login if unauthenticated
  useEffect(() => {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!token) {
      navigate('/login', {
        replace: true,
        state: {
          from: '/checkout',
          checkoutState: location.state,
        },
      });
    }
  }, [navigate, location]);

  const cart = useSelector(selectCart);
  const items = useSelector(selectCartItems);

  // Coupon details passed from the cart. Keep them in state so the customer
  // can remove a coupon here if the backend rejects it during checkout.
  const [appliedCouponCode, setAppliedCouponCode] = useState(
    () => String(location.state?.couponCode || '').trim()
  );
  const [couponDiscount, setCouponDiscount] = useState(() => {
    const code = String(location.state?.couponCode || '').trim();
    return code ? Math.max(0, Number(location.state?.discount) || 0) : 0;
  });
  const [couponInput, setCouponInput] = useState(() => String(location.state?.couponCode || ''));
  const [couponError, setCouponError] = useState('');
  const [couponsList, setCouponsList] = useState([]);

  useEffect(() => {
    const fetchCoupons = async () => {
      try {
        const response = await api.get('/discounts/coupons/');
        const data = response.data?.results || (Array.isArray(response.data) ? response.data : []);
        setCouponsList(data);
      } catch (err) {
        // Coupon entry remains available; validation will show a useful message.
        console.warn('Could not load available coupons:', err?.response?.data || err);
      }
    };
    fetchCoupons();
  }, []);

  const handleApplyCoupon = (event) => {
    event?.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Please enter a coupon code.');
      return;
    }

    const matchedCoupon = couponsList.find(
      (coupon) => String(coupon.code || '').trim().toUpperCase() === code && coupon.is_active
    );

    if (!matchedCoupon) {
      setAppliedCouponCode('');
      setCouponDiscount(0);
      setCouponError('Invalid or expired coupon code. You can continue without a coupon.');
      return;
    }

    const currentSubtotal = Number(cart?.subtotal || 0);
    let amount = 0;
    if (matchedCoupon.discount_type === 'PERCENTAGE' || matchedCoupon.discount_percentage) {
      const percentage = Number(matchedCoupon.discount_percentage || matchedCoupon.value || 0);
      amount = (currentSubtotal * percentage) / 100;
    } else {
      amount = Number(matchedCoupon.discount_amount || matchedCoupon.value || 0);
    }
    amount = Math.min(Math.max(0, amount), currentSubtotal);

    setAppliedCouponCode(matchedCoupon.code);
    setCouponDiscount(amount);
    setCouponInput(matchedCoupon.code);
    setCouponError('');
    setErrorMsg('');
    navigate(location.pathname, {
      replace: true,
      state: { ...location.state, couponCode: matchedCoupon.code, discount: amount },
    });
  };

  const handleRemoveCoupon = () => {
    setAppliedCouponCode('');
    setCouponDiscount(0);
    setCouponInput('');
    setCouponError('');
    setErrorMsg('');
    // Also clear coupon data from router state so it cannot be reused on refresh/navigation.
    navigate(location.pathname, {
      replace: true,
      state: {
        ...location.state,
        couponCode: '',
        discount: 0,
      },
    });
  };
  const passedGstRate = location.state?.gstRate;
  const passedGstAmount = location.state?.gstAmount;
  const passedCgstAmount = location.state?.cgstAmount;
  const passedSgstAmount = location.state?.sgstAmount;
  const passedTaxableAmount = location.state?.taxableAmount;

  const [addresses, setAddresses] = useState([]);
  const [storeSettings, setStoreSettings] = useState(DEFAULT_DELIVERY_SETTINGS);
  
  // Initialize selectedAddressId from localStorage (synchronized with Navbar) or fallback to null
  const [selectedAddressId, setSelectedAddressId] = useState(() => {
    const storedId = localStorage.getItem('selected_address_id');
    return storedId ? Number(storedId) : null;
  });

  const [showGstBreakdown, setShowGstBreakdown] = useState(false);
  
  // Wallet State
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWallet, setUseWallet] = useState(false);

  // Payment Method & Details State
  const [deliverySlots, setDeliverySlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState(null);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [isPlacing, setIsPlacing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch Cart, Saved Addresses, and Wallet Balance on Load
  useEffect(() => {
    dispatch(fetchCartThunk());

    const fetchAddresses = async () => {
      try {
        const response = await api.get('/accounts/addresses/');
        const list = Array.isArray(response.data) ? response.data : response.data.results || [];
        setAddresses(list);
        
        if (list.length > 0) {
          const storedId = localStorage.getItem('selected_address_id');
          const matchingAddr = list.find((a) => String(a.id) === String(storedId));

          if (matchingAddr) {
            setSelectedAddressId(matchingAddr.id);
          } else {
            // Fallback to default or first address if none selected in navbar
            const defaultAddr = list.find((a) => a.is_default) || list[0];
            setSelectedAddressId(defaultAddr.id);
            // Sync navbar storage as well
            localStorage.setItem('selected_address_id', defaultAddr.id);
          }
        }
      } catch (err) {
        console.error('Failed to load addresses:', err);
      }
    };

    const fetchWallet = async () => {
      try {
        const response = await api.get('/wallet/');
        const balance = parseFloat(response.data?.balance || 0);
        setWalletBalance(balance);
      } catch (err) {
        console.error('Failed to load wallet balance:', err);
      }
    };

    fetchAddresses();
    fetchWallet();

    const fetchDeliverySlots = async () => {
      try {
        setSlotsLoading(true);
        const res = await api.get('/adminpanel/delivery-slots/');
        const list = Array.isArray(res.data) ? res.data.filter((s) => s && s.is_active !== false) : [];
        setDeliverySlots(list);
        if (list.length > 0) {
          setSelectedSlotId(list[0].id);
        }
      } catch (err) {
        console.error('Failed to load delivery slots:', err);
      } finally {
        setSlotsLoading(false);
      }
    };
    fetchDeliverySlots();

    api.get('/adminpanel/settings/')
      .then((res) => {
        if (res.data) {
          setStoreSettings((prev) => ({
            ...prev,
            ...res.data,
            free_delivery_above: parseFloat(res.data.free_delivery_above || 999),
            delivery_charge: parseFloat(res.data.delivery_charge || 40),
            shop_latitude: parseFloat(res.data.shop_latitude || DEFAULT_DELIVERY_SETTINGS.shop_latitude),
            shop_longitude: parseFloat(res.data.shop_longitude || DEFAULT_DELIVERY_SETTINGS.shop_longitude),
            free_delivery_radius_km: parseFloat(res.data.free_delivery_radius_km || 5),
            distance_base_charge: parseFloat(res.data.distance_base_charge || 30),
            distance_per_km_charge: parseFloat(res.data.distance_per_km_charge || 10),
            is_distance_charge_enabled: res.data.is_distance_charge_enabled !== false,
          }));
        }
      })
      .catch(() => {});
  }, [dispatch]);


  // Currently Selected Address Object
  const selectedAddress = addresses.find((addr) => String(addr.id) === String(selectedAddressId));
  const deliveryLocationText = selectedAddress 
    ? `${selectedAddress.label ? selectedAddress.label + ' - ' : ''}${
        selectedAddress.house_name && selectedAddress.house_name !== selectedAddress.street_address 
          ? `${selectedAddress.house_name}, ${selectedAddress.street_address}` 
          : selectedAddress.street_address || selectedAddress.city
      }`
    : 'Select Delivery Address';

  // --- GST & DYNAMIC DELIVERY CALCULATIONS ---
  const subtotal = parseFloat(cart?.subtotal || 0);

  const priceBreakdown = useMemo(() => {
    return calculatePriceBreakdown(items, couponDiscount, subtotal);
  }, [items, couponDiscount, subtotal]);

  const activeSlots = useMemo(() => deliverySlots.filter((s) => s && s.is_active !== false), [deliverySlots]);
  const selectedSlot = activeSlots.find((s) => s.id === selectedSlotId) || activeSlots[0] || null;
  const slotExtraCharge = selectedSlot ? parseFloat(selectedSlot.extra_charge || 0) : 0;

  const deliveryCalc = useMemo(() => {
    const coords = (selectedAddress?.latitude !== null && selectedAddress?.latitude !== undefined && selectedAddress?.longitude !== null && selectedAddress?.longitude !== undefined)
      ? { lat: Number(selectedAddress.latitude), lng: Number(selectedAddress.longitude) }
      : null;
    return calculateFullDeliveryFee(subtotal, coords, storeSettings, slotExtraCharge);
  }, [subtotal, selectedAddress, storeSettings, slotExtraCharge]);

  const baseDeliveryCharge = deliveryCalc.baseDeliveryCharge;
  const distanceCharge = deliveryCalc.distanceCharge;
  const deliveryFee = deliveryCalc.totalDeliveryFee;
  const distanceKm = deliveryCalc.distanceKm;
  const isWithinFreeRadius = deliveryCalc.isWithinFreeRadius;
  const freeRadiusKm = deliveryCalc.freeRadiusKm;

  const taxableAmount = Math.max(0, subtotal - couponDiscount);

  // Dynamic GST calculation fallback using item.item_total directly
  const discountRatio = subtotal > 0 ? Math.max(0, (subtotal - couponDiscount) / subtotal) : 1;
  let computedGstAmount = 0;

  items.forEach((item) => {
    const prod = item.product || {};
    const itemGstRate = parseFloat(prod.gst_rate || item.gst_rate || 0);
    const itemTotal = parseFloat(item.item_total || 0);
    const discountedItemTotal = itemTotal * discountRatio;
    computedGstAmount += (discountedItemTotal * itemGstRate) / 100;
  });

  const finalGstAmount = computedGstAmount;
  const cgstAmount = finalGstAmount / 2;
  const sgstAmount = finalGstAmount / 2;
  const effectiveGstRate = taxableAmount > 0
    ? ((finalGstAmount / taxableAmount) * 100).toFixed(1)
    : '0';

  const grandTotal = Math.max(0, taxableAmount + finalGstAmount + deliveryFee);

  // --- WALLET DEDUCTION CALCULATIONS ---
  const walletDeduction = useWallet ? Math.min(walletBalance, grandTotal) : 0;
  const remainingPayable = Math.max(0, grandTotal - walletDeduction);
  const isFullyCoveredByWallet = useWallet && walletDeduction >= grandTotal;
  const isCashfreePayment = !isFullyCoveredByWallet && (paymentMethod === 'CASHFREE' || paymentMethod === 'PAYU');

  // --- ORDER CREATION HELPER ---
  const createBackendOrder = async (isPaidStatus) => {
    const payload = {
      delivery_address: selectedAddress
        ? [selectedAddress.street_address, selectedAddress.city, selectedAddress.pincode].filter(Boolean).join(', ')
        : 'Default Address',
      shipping_address: selectedAddressId,
      latitude: selectedAddress?.latitude,
      longitude: selectedAddress?.longitude,
      delivery_slot: selectedSlot ? `${selectedSlot.name} (${selectedSlot.time_window})` : 'Instant (10-15 mins)',
      delivery_slot_id: selectedSlot?.id || null,
      use_wallet: useWallet,
      payment_method: isFullyCoveredByWallet ? 'WALLET' : paymentMethod,
      is_paid: isPaidStatus,
      discount_amount: couponDiscount,
      ...(appliedCouponCode && { coupon_code: appliedCouponCode }),
    };

    const response = await api.post('/orders/', payload);
    dispatch(fetchCartThunk());
    navigate('/orders', { state: { orderSuccess: true, orderId: response.data?.id } });
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      setErrorMsg('Please select a delivery address.');
      showWarning('Please select or add a delivery address to proceed.', 'Address Required');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Your cart is empty.');
      showWarning('Your cart is empty. Please add items before checking out.', 'Cart Empty');
      return;
    }

    setIsPlacing(true);
    setErrorMsg('');

    try {
      if (isFullyCoveredByWallet || paymentMethod === 'COD') {
        await createBackendOrder(isFullyCoveredByWallet);
        return;
      }

      const response = await api.post('/payments/cashfree/order/initiate/', {
        shipping_address: selectedAddressId,
        latitude: selectedAddress?.latitude,
        longitude: selectedAddress?.longitude,
        delivery_address: selectedAddress
          ? [selectedAddress.street_address, selectedAddress.city, selectedAddress.pincode].filter(Boolean).join(', ')
          : 'Default Address',
        delivery_slot: selectedSlot ? `${selectedSlot.name} (${selectedSlot.time_window})` : 'Instant (10-15 mins)',
      delivery_slot_id: selectedSlot?.id || null,
        use_wallet: useWallet,
        discount_amount: couponDiscount,
        ...(appliedCouponCode && { coupon_code: appliedCouponCode }),
      });

      if (!response.data?.payment_session_id) {
        throw new Error('Cashfree payment session was not returned.');
      }

      await triggerCashfreeCheckout({
        paymentSessionId: response.data.payment_session_id,
        orderId: response.data.reference_id,
        environment: response.data.environment,
      });
    } catch (err) {
      console.error('Failed to process payment/order:', err?.response?.data || err);
      const detail = err?.response?.data?.detail || err?.response?.data?.error || err?.message || 'Failed to process order. Please try again.';
      const formatted = typeof detail === 'object' ? JSON.stringify(detail) : detail;
      setErrorMsg(formatted);
      showError(formatted, 'Checkout Notice');
      setIsPlacing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-28 font-poppins">
      {/* Top Bar */}
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button onClick={() => navigate(-1)} className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 cursor-pointer">
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800">Checkout</h1>
          <div className="w-8" />
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 space-y-4">
        
        {/* 1. Order Items Preview */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 space-y-3">
          <h2 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
            <FiShoppingBag className="text-emerald-500" /> Items Summary ({items.length})
          </h2>
          <div className="divide-y divide-gray-50 max-h-56 overflow-y-auto">
            {items.map((item) => {
              const prod = item.product || {};
              const itemGst = parseFloat(prod.gst_rate || item.gst_rate || 0);
              const discountedQty = item.discounted_quantity || 0;
              const fullPriceQty = item.full_price_quantity || 0;
              const itemTotal = parseFloat(item.item_total || 0);
              const pricing = getItemPricing(item);

              return (
                <div key={item.id} className="py-2.5 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold text-gray-800">{prod.name}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="text-[10px] text-gray-400">Qty: {item.quantity}</span>
                      {item.variant_weight && (
                        <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-100 font-bold">
                          {item.variant_weight}
                        </span>
                      )}
                      <span className="text-[9px] bg-gray-100 text-gray-600 font-bold px-1.5 py-0.2 rounded-md">
                        GST {itemGst}%
                      </span>
                    </div>

                    {fullPriceQty > 0 && discountedQty > 0 && (
                      <span className="mt-1 inline-flex items-center gap-1 text-[9px] bg-amber-50 text-amber-800 font-bold px-1.5 py-0.5 rounded-md border border-amber-200">
                        <FiAlertCircle className="shrink-0" />
                        {discountedQty}x @ ₹{prod.discount_price} + {fullPriceQty}x @ ₹{prod.price}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-gray-900 block">₹{itemTotal.toFixed(2)}</span>
                    {pricing.hasDiscount && (
                      <span className="text-[10px] text-gray-400 line-through">₹{pricing.originalLineTotal.toFixed(2)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Delivery Address Header Setup (Synced with Navbar) */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 space-y-3">
          <div className="flex justify-between items-center border-b border-gray-50 pb-3">
            <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">Delivery Details</span>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => navigate('/addresses', { state: { fromCheckout: true } })}
                className="text-xs font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition"
              >
                <FiMapPin className="text-xs" /> Select Address
              </button>
              <button 
                onClick={() => navigate('/addresses', { state: { fromCheckout: true } })} 
                className="text-xs font-bold text-gray-600 hover:text-emerald-600 cursor-pointer"
              >
                Change
              </button>
            </div>
          </div>

          <div className="bg-white px-2 pt-2 pb-1 flex flex-col space-y-2.5 rounded-2xl">
            <div className="flex items-start space-x-3">
              <div className="h-9 w-9 bg-emerald-500 rounded-xl flex items-center justify-center text-white shadow-md shadow-emerald-500/20 shrink-0 mt-0.5">
                <FiMapPin className="text-lg" />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Delivering to</span>
                <button 
                  onClick={() => navigate('/addresses', { state: { fromCheckout: true } })} 
                  className="flex items-center text-xs font-bold text-gray-800 hover:text-emerald-600 transition cursor-pointer text-left"
                >
                  <span className="truncate max-w-[220px] sm:max-w-[320px]">{deliveryLocationText}</span>
                  <FiChevronDown className="ml-1 text-emerald-600 shrink-0 text-base" />
                </button>
              </div>
            </div>

            {/* Distance badge if coordinates available */}
            {distanceKm !== null && (
              <div className={`flex items-center justify-between p-2.5 rounded-xl border text-xs font-medium ${
                isWithinFreeRadius 
                  ? 'bg-emerald-50/80 border-emerald-200/70 text-emerald-800' 
                  : 'bg-amber-50/80 border-amber-200/70 text-amber-900'
              }`}>
                <div className="flex items-center gap-1.5">
                  <FiTruck className="text-sm shrink-0" />
                  <span>
                    <strong>{distanceKm} km</strong> from Qiyam Mart store
                  </span>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                  isWithinFreeRadius ? 'bg-emerald-200/60 text-emerald-900' : 'bg-amber-200/60 text-amber-900'
                }`}>
                  {isWithinFreeRadius ? 'Free Distance Zone' : `+₹${distanceCharge} Distance Charge`}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Choose Delivery Time Slot */}
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-gray-100 space-y-2.5">
          <div className="flex justify-between items-center gap-2">
            <h2 className="text-[11px] sm:text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
              <FiClock className="text-emerald-500 shrink-0" /> Choose Delivery Time Slot
            </h2>
            {selectedSlot && (
              <span className="text-[9px] sm:text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full border border-emerald-100 whitespace-nowrap">
                {selectedSlot.name}
              </span>
            )}
          </div>

          {slotsLoading ? (
            <div className="py-3 text-center text-xs text-gray-400">Loading delivery slots...</div>
          ) : activeSlots.length === 0 ? (
            <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-100 text-xs text-gray-600">
              Standard delivery (10-15 mins)
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {activeSlots.map((slot) => {
                const isSelected = selectedSlot?.id === slot.id;
                const extraChargeNum = parseFloat(slot.extra_charge || 0);
                const isExpress =
                  slot.name.toLowerCase().includes('express') ||
                  slot.time_window.toLowerCase().includes('10-15');

                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSelectedSlotId(slot.id)}
                    aria-pressed={isSelected}
                    className={`min-w-0 min-h-[62px] p-2 sm:p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-center gap-1 ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500'
                        : 'border-gray-200 hover:border-emerald-300 bg-white hover:bg-gray-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <div className="flex items-center gap-1 min-w-0">
                        {isExpress && <FiZap className="text-amber-500 text-[10px] shrink-0" />}
                        <span className="text-[10px] sm:text-[11px] font-bold text-gray-800 leading-tight break-words">
                          {slot.name}
                        </span>
                        {isExpress && (
                          <span className="px-1 py-0.5 bg-amber-100 text-amber-800 font-extrabold text-[7px] rounded uppercase shrink-0">
                            Fast
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] sm:text-[11px] font-black whitespace-nowrap shrink-0 ${
                        extraChargeNum > 0 ? 'text-amber-700' : 'text-emerald-600'
                      }`}>
                        {extraChargeNum > 0 ? `+₹${extraChargeNum.toFixed(2)}` : 'FREE'}
                      </span>
                    </div>
                    <p className="text-[9px] sm:text-[10px] text-gray-500 font-medium flex items-center gap-1 leading-tight">
                      <FiClock className="text-[9px] text-gray-400 shrink-0" />
                      <span className="break-words">{slot.time_window}</span>
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Wallet Balance Option */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
              <FaWallet className="text-emerald-500" /> Wallet Balance
            </h2>
            <span className="text-xs font-bold text-emerald-600">₹{walletBalance.toFixed(2)}</span>
          </div>

          <label className={`flex items-center justify-between p-3.5 rounded-2xl border transition cursor-pointer ${
            useWallet ? 'border-emerald-500 bg-emerald-50/50' : 'border-gray-200'
          }`}>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={useWallet}
                onChange={(e) => setUseWallet(e.target.checked)}
                disabled={walletBalance <= 0}
                className="text-emerald-500 focus:ring-emerald-500 rounded"
              />
              <span className="text-xs font-bold text-gray-700">
                Use Wallet Balance ({walletBalance <= 0 ? 'Insufficient Balance' : `₹${walletDeduction.toFixed(2)} applied`})
              </span>
            </div>
          </label>
        </div>

        {/* 4. Payment Method */}
        <div className={`bg-white rounded-3xl p-5 border border-gray-100 space-y-3 transition-opacity ${
          isFullyCoveredByWallet ? 'opacity-50 pointer-events-none' : ''
        }`}>
          <div className="flex justify-between items-center">
            <h2 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
              <FiCreditCard className="text-emerald-500" />
              {useWallet ? 'Payment Method for Remaining Balance' : 'Payment Method'}
            </h2>
          </div>

          {isFullyCoveredByWallet ? (
            <p className="text-[11px] text-emerald-600 font-bold bg-emerald-50 p-2.5 rounded-xl">
              ✓ Full payment is covered by your Qiyam Wallet. No additional payment is required.
            </p>
          ) : (
            <div className="space-y-2">
              {[
                { id: 'COD', label: 'Cash on Delivery (COD)', description: 'Pay when your order arrives.' },
                { id: 'CASHFREE', label: 'Online Payment (Cashfree)', description: 'UPI (GPay, PhonePe, Paytm), Cards, Netbanking.' },
              ].map((method) => (
                <label
                  key={method.id}
                  onClick={() => setPaymentMethod(method.id)}
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border transition cursor-pointer ${
                    paymentMethod === method.id
                      ? 'border-emerald-500 bg-emerald-50/50'
                      : 'border-gray-200 hover:border-emerald-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_method"
                    value={method.id}
                    checked={paymentMethod === method.id}
                    onChange={() => setPaymentMethod(method.id)}
                    className="mt-1 text-emerald-500 focus:ring-emerald-500"
                  />
                  <span className="flex-1">
                    <span className="block text-xs font-bold text-gray-800">{method.label}</span>
                    <span className="block text-[10px] text-gray-500 mt-0.5">{method.description}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Coupon controls: customers can apply, change, or remove a coupon at checkout. */}
        <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <FiTag className="text-emerald-600" />
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Have a coupon?</p>
          </div>
          {appliedCouponCode ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-100 p-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-800">{appliedCouponCode} applied</p>
                <p className="text-[10px] text-emerald-700">You save ₹{couponDiscount.toFixed(2)}</p>
              </div>
              <button
                type="button"
                onClick={handleRemoveCoupon}
                className="shrink-0 px-3 py-2 rounded-lg border border-rose-200 text-rose-600 text-[11px] font-bold hover:bg-rose-50"
              >
                Remove
              </button>
            </div>
          ) : (
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(event) => setCouponInput(event.target.value.toUpperCase())}
                placeholder="Enter coupon code"
                className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs font-semibold uppercase outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-600"
              >
                Apply
              </button>
            </form>
          )}
          {couponError && <p className="text-[10px] font-semibold text-rose-600">{couponError}</p>}
          {!appliedCouponCode && couponsList.filter((coupon) => coupon.is_active).length > 0 && (
            <div className="flex flex-wrap gap-2">
              {couponsList.filter((coupon) => coupon.is_active).map((coupon) => (
                <button
                  key={coupon.id || coupon.code}
                  type="button"
                  onClick={() => { setCouponInput(String(coupon.code || '').toUpperCase()); }}
                  className="rounded-lg border border-emerald-100 bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                >
                  {coupon.code}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 5. Total Price & Detailed GST Breakdown */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 space-y-2.5 text-xs">
          <h2 className="font-bold text-gray-800 uppercase tracking-wider text-[10px] mb-2">Price Details</h2>
          
          {/* 1. Total Price (Original MRP) */}
          <div className="flex justify-between text-gray-600">
            <span>Total Price (MRP)</span>
            <span className="font-semibold text-gray-800 font-mono">₹{priceBreakdown.totalOriginalPrice.toFixed(2)}</span>
          </div>

          {/* 2. Total Discount (Product Savings + Coupon) */}
          {priceBreakdown.totalDiscount > 0 && (
            <div className="flex justify-between text-emerald-600 font-semibold">
              <span className="flex items-center gap-1">
                <FiTag className="text-xs" /> Total Discount
                {priceBreakdown.couponDiscount > 0 && appliedCouponCode && (
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                    Incl. {appliedCouponCode}
                  </span>
                )}
              </span>
              <span className="font-mono">-₹{priceBreakdown.totalDiscount.toFixed(2)}</span>
            </div>
          )}

          {/* 3. Price After Discount */}
          <div className="flex justify-between font-bold text-gray-900 border-t border-dashed border-gray-200 pt-2 pb-0.5">
            <span>Price After Discount</span>
            <span className="text-emerald-700 font-mono text-xs">₹{priceBreakdown.priceAfterDiscount.toFixed(2)}</span>
          </div>

          {priceBreakdown.totalDiscount > 0 && (
            <div className="bg-emerald-50 text-emerald-800 text-[11px] font-bold px-3 py-1.5 rounded-xl border border-emerald-100 flex items-center justify-between">
              <span>🎉 Total Savings</span>
              <span className="font-mono">₹{priceBreakdown.totalDiscount.toFixed(2)} ({priceBreakdown.totalSavingsPercent}% OFF)</span>
            </div>
          )}

          <div className="space-y-1 bg-gray-50/80 p-3 rounded-2xl border border-gray-100 my-1">
            <div className="flex justify-between text-gray-500 text-[11px]">
              <span>Taxable Amount</span>
              <span>₹{taxableAmount.toFixed(2)}</span>
            </div>

            <div className="flex justify-between font-semibold items-center text-gray-800 pt-1 border-t border-gray-200/50">
              <button
                onClick={() => setShowGstBreakdown(!showGstBreakdown)}
                className="flex items-center gap-1 hover:text-emerald-600 transition text-xs cursor-pointer"
              >
                <span>Total GST ({effectiveGstRate}%)</span>
                <FiInfo className="text-gray-400" />
              </button>
              <span className="font-bold">₹{finalGstAmount.toFixed(2)}</span>
            </div>

            {showGstBreakdown && (
              <div className="pl-2 pt-1.5 border-t border-gray-200/60 text-[10px] space-y-1 text-gray-500">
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
                  <span className="font-semibold text-gray-600">{storeSettings?.gst_number || '32CLRPM8316H1ZT'}</span>
                </div>
              </div>
            )}
          </div>

          {/* Base Delivery Fee */}
          <div className="flex justify-between text-gray-600">
            <span>Base Delivery Fee</span>
            <span>
              {baseDeliveryCharge === 0 ? (
                <strong className="text-emerald-600 font-bold">FREE (Order ₹{deliveryCalc.freeDeliveryAbove}+)</strong>
              ) : (
                `₹${baseDeliveryCharge.toFixed(2)}`
              )}
            </span>
          </div>

          {/* Distance-based Delivery Charge */}
          <div className="flex justify-between text-gray-600">
            <span className="flex items-center gap-1">
              <span>Distance Delivery Charge</span>
              {distanceKm !== null && (
                <span className="text-[10px] text-gray-400">({distanceKm} km)</span>
              )}
            </span>
            <span>
              {distanceCharge === 0 ? (
                <strong className="text-emerald-600 font-bold">
                  ₹0.00 {distanceKm !== null ? `(Within ${freeRadiusKm} km)` : ''}
                </strong>
              ) : (
                <span className="text-amber-800 font-bold">+₹{distanceCharge.toFixed(2)}</span>
              )}
            </span>
          </div>

          {/* Slot Extra Charge (e.g. Express Delivery) */}
          {slotExtraCharge > 0 && (
            <div className="flex justify-between text-gray-600">
              <span className="flex items-center gap-1">
                <span>{selectedSlot?.name || 'Express'} Slot Fee</span>
              </span>
              <span className="text-amber-800 font-bold">+₹{slotExtraCharge.toFixed(2)}</span>
            </div>
          )}

          {/* Combined Total Delivery Fee if distance charge or slot fee applies */}
          {(distanceCharge > 0 || slotExtraCharge > 0) && (
            <div className="flex justify-between text-gray-500 text-[11px] bg-gray-50/60 px-2 py-1 rounded-lg">
              <span>Total Delivery Fee</span>
              <span className="font-bold text-gray-700">₹{deliveryFee.toFixed(2)}</span>
            </div>
          )}

          <div className="border-t border-gray-100 pt-3 flex justify-between font-bold text-xs text-gray-800">
            <span>Grand Total</span>
            <span>₹{grandTotal.toFixed(2)}</span>
          </div>

          {useWallet && walletDeduction > 0 && (
            <div className="flex justify-between text-emerald-600 font-bold text-xs">
              <span>Wallet Deduction</span>
              <span>-₹{walletDeduction.toFixed(2)}</span>
            </div>
          )}

          <div className="border-t border-gray-100 pt-2 flex justify-between font-black text-sm text-gray-900">
            <span>Remaining Payable</span>
            <span className="text-emerald-600">₹{remainingPayable.toFixed(2)}</span>
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {/* Place Order CTA */}
        <button
          onClick={handlePlaceOrder}
          disabled={isPlacing || items.length === 0}
          className={`w-full py-3.5 text-white font-bold rounded-2xl text-xs shadow-lg transition disabled:opacity-50 cursor-pointer ${
            isCashfreePayment 
              ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20' 
              : 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20'
          }`}
        >
          {isPlacing 
            ? 'Processing Order...' 
            : isFullyCoveredByWallet
              ? 'Pay with Wallet & Place Order'
              : isCashfreePayment 
                ? `Pay & Place Order (₹${remainingPayable.toFixed(2)})` 
                : `Place Order (₹${remainingPayable.toFixed(2)})`
          }
        </button>

        {/* Payment Gateway Compliance & Terms Notice */}
        <p className="text-[10px] text-gray-400 text-center leading-relaxed px-2">
          All transactions are processed in Indian Rupees (INR / ₹). By placing your order, you agree to Qiyam Mart&apos;s{' '}
          <Link to="/terms-and-conditions" className="text-emerald-600 font-semibold underline hover:text-emerald-700">
            Terms &amp; Conditions
          </Link>
          ,{' '}
          <Link to="/refunds-and-cancellations" className="text-emerald-600 font-semibold underline hover:text-emerald-700">
            Refunds &amp; Cancellations
          </Link>
          , and{' '}
          <Link to="/privacypolicy" className="text-emerald-600 font-semibold underline hover:text-emerald-700">
            Privacy Policy
          </Link>
          .
        </p>
      </div>


    </div>
  );
};

export default CheckoutPage;