import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  FiPhone, FiMapPin, FiExternalLink, FiArrowLeft, FiCheck, 
  FiX, FiAlertCircle, FiLock, FiTruck, FiPrinter, FiFileText, FiTag, FiShoppingBag, FiNavigation 
} from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';

export default function OrderDetailsPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showMapModal, setShowMapModal] = useState(false);

  // OTP State
  const [otpInput, setOtpInput] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState('');
  
  // Status update state
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // 🛰️ GPS Tracking Ref
  const watchIdRef = useRef(null);
  const lastSyncTimeRef = useRef(0);

  const PLACEHOLDER_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80" fill="%23f3f4f6"><rect width="80" height="80" fill="%23f3f4f6"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="10" fill="%239ca3af" font-weight="bold">No Image</text></svg>`;
  
  const API_BASE_URL = api.defaults.baseURL 
    ? api.defaults.baseURL.replace(/\/api\/v1\/?$/, '').replace(/\/api\/?$/, '') 
    : 'https://api.qiyammart.com';

  const getProductImage = (item) => {
    if (!item) return PLACEHOLDER_SVG;

    let rawUrl =
      item.image ||
      item.product_image ||
      item.product?.image ||
      item.product_details?.image ||
      item.product_details?.images?.[0]?.image ||
      item.product?.images?.[0]?.image ||
      item.images?.[0]?.image;

    if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.includes('placeholder.png')) {
      return PLACEHOLDER_SVG;
    }

    if (rawUrl.startsWith('/')) {
      const cleanBase = API_BASE_URL.replace(/\/$/, '');
      return `${cleanBase}${rawUrl}`;
    }

    return rawUrl;
  };

  const getProductIdentifier = (item) => {
    return item.product?.slug || item.product_slug || (item.product?.id ? `ID: ${item.product.id}` : item.product_id ? `ID: ${item.product_id}` : 'N/A');
  };

  const fetchOrder = async () => {
    try {
      const res = await api.get('/orders/delivery/');
      
      const active = res.data?.my_active_orders || [];
      const available = res.data?.available_orders || [];
      const completed = res.data?.my_completed_orders || [];
      const cancelled = res.data?.my_cancelled_orders || [];
      
      const allOrders = [...active, ...available, ...completed, ...cancelled];
      
      let found = allOrders.find(
        (o) => String(o.id).toLowerCase() === String(orderId).toLowerCase()
      );

      if (!found) {
        try {
          const altRes = await api.get('/delivery/orders/');
          const altOrders = [
            ...(altRes.data?.my_active_orders || []),
            ...(altRes.data?.available_orders || []),
            ...(altRes.data?.my_completed_orders || []),
            ...(altRes.data?.my_cancelled_orders || []),
          ];
          found = altOrders.find((o) => String(o.id).toLowerCase() === String(orderId).toLowerCase());
        } catch {}
      }
      
      setOrder(found || null);
    } catch (err) {
      console.error('Failed to fetch order details:', err);
      setError(err.response?.data?.detail || 'Failed to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { 
    if (orderId) {
      fetchOrder(); 
    }
  }, [orderId]);

  // 🛰️ Start GPS Location Watcher when OUT_FOR_DELIVERY
  useEffect(() => {
    if (!order || order.status !== 'OUT_FOR_DELIVERY') {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (!('geolocation' in navigator)) {
      console.warn('Geolocation is not supported by this browser.');
      return;
    }

    const updateRiderLocation = async (position) => {
      const { latitude, longitude } = position.coords;
      const now = Date.now();

      // Throttle backend updates to once every 4 seconds to prevent excessive API hits
      if (now - lastSyncTimeRef.current < 4000) return;
      lastSyncTimeRef.current = now;

      try {
        await api.patch('/delivery/profile/', {
          current_lat: latitude,
          current_lng: longitude,
        });
      } catch (err) {
        console.error('Failed to sync rider GPS position:', err);
      }
    };

    const handleGpsError = (err) => {
      console.warn('GPS Watch Error:', err.message);
    };

    watchIdRef.current = navigator.geolocation.watchPosition(
      updateRiderLocation,
      handleGpsError,
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [order?.status]);

  const handleMarkOutForDelivery = async () => {
  const confirmed = await showConfirm({
      title: 'Picked Up Order?',
      message: 'Confirm you have picked up the package and are heading to the customer?',
      confirmText: 'Yes, Out For Delivery',
      cancelText: 'Not Yet',
    });
    if (!confirmed) return;
  setUpdatingStatus(true);
  try {
    // 🟢 Fix endpoint URL to match Django urls.py
    await api.post(`/delivery/${orderId}/out-for-delivery/`);
    await fetchOrder();
  } catch (err) {
    alert(err.response?.data?.detail || 'Failed to update status.');
  } finally {
    setUpdatingStatus(false);
  }
};

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    if (!otpInput.trim()) {
      setOtpError('Please enter the 4-digit OTP.');
      return;
    }
    setOtpError('');
    setVerifyingOtp(true);
    try {
      await api.post(`/orders/delivery/${orderId}/verify-otp/`, { otp: otpInput.trim() });
      await fetchOrder();
    } catch (err) {
      setOtpError(err.response?.data?.detail || 'Incorrect OTP. Please try again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-xs text-gray-400">Loading order details...</div>;

  if (error) {
    return (
      <div className="bg-rose-50 border border-rose-100 text-rose-600 p-4 rounded-2xl text-xs font-bold flex items-center gap-2 m-4 max-w-xl mx-auto">
        <FiAlertCircle className="text-base shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="p-8 text-center space-y-4 font-poppins max-w-xl mx-auto">
        <p className="text-xs text-gray-400 font-bold">Order not found.</p>
        <button 
          onClick={() => navigate(-1)} 
          className="px-4 py-2 bg-gray-100 text-gray-700 font-bold text-xs rounded-xl hover:bg-gray-200 transition"
        >
          Go Back
        </button>
      </div>
    );
  }

  const phone = order.phone_number || order.user?.phone_number || '';
  
  const addrObj = order.address_detail;
  const addressFormatted = addrObj ? [
    addrObj.house_name,
    addrObj.road,
    addrObj.area,
    addrObj.district || addrObj.city || 'Kozhikode',
    addrObj.pincode
  ].filter(Boolean).join(', ') : '';

  const address = addressFormatted || order.delivery_address || 'No Address Provided';
  const displayId = order.id ? String(order.id).slice(0, 8) : 'N/A';
  const isCancelled = order.status === 'CANCELLED';
  const isPacking = order.status === 'PACKING';
  const isOutForDelivery = order.status === 'OUT_FOR_DELIVERY';
  const isDelivered = order.status === 'DELIVERED';

  const rawLat = addrObj?.latitude || order.latitude || order.delivery_address_details?.latitude;
  const rawLng = addrObj?.longitude || order.longitude || order.delivery_address_details?.longitude;

  const latitude = rawLat ? parseFloat(rawLat) : null;
  const longitude = rawLng ? parseFloat(rawLng) : null;
  const hasValidCoords = latitude !== null && longitude !== null && !isNaN(latitude) && !isNaN(longitude);

  let mapQuery = '';
  let externalNavUrl = '';

  if (hasValidCoords) {
    mapQuery = `loc:${latitude},${longitude}`;
    externalNavUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  } else {
    mapQuery = encodeURIComponent(address);
    externalNavUrl = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;
  }

  const iframeSrc = `https://maps.google.com/maps?q=${mapQuery}&t=&z=16&ie=UTF8&iwloc=&output=embed`;

  const itemList = order.items || order.order_items || order.orderitems || [];

  const subtotal = itemList.reduce((acc, item) => {
    const price = parseFloat(
      item.price_at_purchase ?? item.price ?? item.unit_price ?? item.product_price ?? 0
    );
    const qty = item.quantity || 1;
    return acc + price * qty;
  }, 0);

  const deliveryFee = parseFloat(order.delivery_fee || 0);
  const taxAmount = parseFloat(order.tax || 0);
  const grandTotal = parseFloat(order.total || (subtotal + deliveryFee + taxAmount));

  return (
    <div className="space-y-4 sm:space-y-6 font-poppins pb-12 max-w-6xl mx-auto px-3 sm:px-6">
      {/* Top Header Controls */}
      <div className="flex items-center justify-between">
        <button 
          onClick={() => navigate(-1)} 
          className="flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-gray-800 transition cursor-pointer"
        >
          <FiArrowLeft /> Back
        </button>

        <button
          onClick={() => window.print()}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl transition cursor-pointer print:hidden"
        >
          <FiPrinter /> Print Invoice
        </button>
      </div>

      {/* Main Card */}
      <div className="bg-white p-5 sm:p-7 rounded-3xl border border-gray-100 shadow-sm space-y-6">
        
        {/* Header Summary */}
        <div className="flex justify-between items-center border-b border-gray-100 pb-4">
          <div>
            <span className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wide">Order ID</span>
            <h2 className="font-mono font-black text-gray-800 text-base sm:text-lg">#{displayId}</h2>
            {order.delivery_slot && (
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black mt-1 ${
                order.delivery_slot.toLowerCase().includes('express') || order.delivery_slot.toLowerCase().includes('10-15')
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-blue-50 text-blue-700 border border-blue-200'
              }`}>
                {order.delivery_slot.toLowerCase().includes('express') || order.delivery_slot.toLowerCase().includes('10-15') ? '⚡' : '🕒'}
                {order.delivery_slot}
              </span>
            )}
          </div>
          <span className={`px-3 py-1 text-xs font-black rounded-xl uppercase tracking-wider ${
            isCancelled ? 'bg-rose-100 text-rose-800 border border-rose-200' :
            isDelivered ? 'bg-emerald-100 text-emerald-800' :
            isOutForDelivery ? 'bg-purple-100 text-purple-800 animate-pulse' :
            isPacking ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-800'
          }`}>
            {isCancelled ? '❌ CANCELLED' : isOutForDelivery ? ' Out For Delivery (GPS Active)' : order.status}
          </span>
        </div>

        {/* Cancelled Alert Banner */}
        {isCancelled && (
          <div className="p-4 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-start gap-3 text-rose-700">
            <FiAlertCircle className="text-xl shrink-0 mt-0.5 text-rose-600" />
            <div className="space-y-1">
              <h4 className="font-extrabold text-sm text-rose-800">Order Cancelled</h4>
              <p className="text-xs text-rose-700 leading-relaxed">
                This order was cancelled by the customer or store administration after being claimed.
                <strong> Do not proceed with delivery.</strong> If you have already picked up items from the store, please return them to inventory.
              </p>
            </div>
          </div>
        )}

        {/* 12-Column Responsive Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column (5 Cols) */}
          <div className="lg:col-span-5 space-y-5">
            
            {/* Customer & Address Card */}
            <div className="bg-gray-50/70 p-4 rounded-2xl border border-gray-100 space-y-3">
              <h3 className="text-xs font-extrabold text-gray-400 uppercase tracking-wider">Customer & Delivery</h3>
              <div>
                <p className="font-bold text-gray-800 text-sm">{order.customer_name || 'Customer Name'}</p>
                <div className="text-xs text-gray-600 leading-relaxed flex items-start gap-1.5 mt-1.5">
                  <FiMapPin className="text-emerald-500 shrink-0 mt-0.5" />
                  <div className="break-words">
                    {addrObj ? (
                      <>
                        <p className="font-bold text-gray-800">{addrObj.house_name}</p>
                        <p>{[addrObj.road, addrObj.area].filter(Boolean).join(', ')}</p>
                        <p className="text-[11px] text-gray-500">{[addrObj.district || 'Kozhikode', addrObj.pincode].filter(Boolean).join(' - ')}</p>
                      </>
                    ) : (
                      <p>{address}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1 print:hidden">
                {phone && (
                  <a 
                    href={`tel:${phone}`}
                    className="flex-1 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-xl border border-emerald-200 flex items-center justify-center gap-2 transition"
                  >
                    <FiPhone /> Call Customer
                  </a>
                )}
                
                <button 
                  onClick={() => setShowMapModal(true)}
                  className="flex-1 py-2.5 bg-blue-50 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 flex items-center justify-center gap-2 cursor-pointer hover:bg-blue-100 transition"
                >
                  <FiMapPin /> View Location
                </button>
              </div>
            </div>

            {/* Delivery Process Actions */}
            <div className="space-y-3 print:hidden">
              <h3 className="text-xs font-extrabold text-gray-400 uppercase tracking-wider">Delivery Process</h3>

              {/* If Cancelled */}
              {isCancelled && (
                <div className="bg-rose-50/80 border border-rose-200 p-4 rounded-2xl space-y-2 text-rose-800">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <FiX className="text-rose-600 text-base" />
                    <span>Delivery Stopped</span>
                  </div>
                  <p className="text-[11px] text-rose-600 leading-relaxed">
                    No delivery actions or OTP verification required. This order has been cancelled.
                  </p>
                </div>
              )}

              {/* Step 1: Packing -> Out for Delivery */}
              {!isCancelled && isPacking && (
                <div className="space-y-2">
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-800 font-medium leading-relaxed">
                    📦 Items are ready to be packed. Click below once picked up and moving.
                  </div>
                  <button
                    onClick={handleMarkOutForDelivery}
                    disabled={updatingStatus}
                    className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <FiTruck className="text-sm" /> 
                    {updatingStatus ? 'Updating Status...' : 'Mark Out for Delivery'}
                  </button>
                </div>
              )}

              {/* Step 2: Enter Customer OTP */}
              {!isCancelled && isOutForDelivery && (
                <div className="bg-purple-50/60 border border-purple-200 p-4 rounded-2xl space-y-3">
                  <div className="bg-purple-100/70 text-purple-900 text-xs font-bold p-2.5 rounded-xl flex items-center gap-2">
                    <FiNavigation className="text-purple-600 animate-spin" />
                    <span>Live GPS Tracking active. Sharing location with customer.</span>
                  </div>

                  <div className="text-xs text-purple-900 font-medium flex items-center gap-2 pt-1">
                    <FiLock className="text-purple-600 shrink-0 text-sm" />
                    <span>Ask customer for their <strong>4-digit OTP</strong> to complete handover.</span>
                  </div>

                  <form onSubmit={handleVerifyOTP} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        maxLength={4}
                        autoFocus
                        placeholder="ENTER OTP"
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.slice(0, 4))}
                        className="w-full px-3 py-2.5 bg-white border border-purple-200 rounded-xl text-sm font-mono font-black tracking-widest text-center focus:outline-none focus:border-purple-600 shadow-xs placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-gray-300"
                      />
                      <button
                        type="submit"
                        disabled={verifyingOtp}
                        className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0"
                      >
                        <FiCheck className="text-sm" /> {verifyingOtp ? 'Verifying...' : 'Verify'}
                      </button>
                    </div>

                    {otpError && (
                      <p className="text-[11px] font-bold text-rose-500 flex items-center gap-1 mt-1">
                        <FiAlertCircle /> {otpError}
                      </p>
                    )}
                  </form>
                </div>
              )}

              {/* Step 3: Delivered Confirmation */}
              {isDelivered && (
                <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-2xl flex items-center gap-2 text-emerald-800 text-xs font-bold">
                  <FiCheck className="text-base text-emerald-600 shrink-0" />
                  Order successfully delivered & verified!
                </div>
              )}
            </div>

          </div>

          {/* Right Column (7 Cols) */}
          <div className="lg:col-span-7 space-y-5">
            
            {/* ORDERED PRODUCTS */}
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                <FiShoppingBag className="text-emerald-500" /> Ordered Products ({itemList.length})
              </h3>
              
              {itemList.length === 0 ? (
                <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                  <FiShoppingBag /> No individual items listed for this order.
                </div>
              ) : (
                <div className="space-y-2">
                  {itemList.map((item, idx) => {
                    const name = item.product_name || item.name || item.product?.name || 'Product Item';
                    const img = getProductImage(item);
                    const identifier = getProductIdentifier(item);
                    const qty = item.quantity || 1;
                    const price = parseFloat(
                      item.price_at_purchase ?? item.price ?? item.unit_price ?? item.product_price ?? 0
                    );
                    const totalItemPrice = price * qty;

                    return (
                      <div key={idx} className="p-3.5 bg-white border border-gray-100 rounded-2xl flex items-center justify-between gap-3 text-xs shadow-xs hover:border-emerald-200 transition">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                            <img 
                              src={img} 
                              alt={name} 
                              className="w-full h-full object-cover"
                              onError={(e) => { 
                                e.target.onerror = null;
                                e.target.src = PLACEHOLDER_SVG; 
                              }} 
                            />
                          </div>
                          <div className="space-y-1 min-w-0">
                            <p className="font-bold text-gray-800 text-xs truncate">{name}</p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="bg-emerald-50 text-emerald-700 font-mono text-[9px] px-1.5 py-0.5 rounded-md border border-emerald-100 flex items-center gap-1 shrink-0">
                                <FiTag className="text-[8px]" /> {identifier}
                              </span>
                              {item.product?.category && (
                                <span className="text-[9px] text-gray-400 font-medium truncate">{item.product.category}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono font-bold text-emerald-600 text-sm">
                            ₹{totalItemPrice.toFixed(2)}
                          </p>
                          <p className="text-[10px] text-gray-400 font-medium">
                            ₹{price.toFixed(2)} × <strong className="text-gray-700 font-extrabold">x{qty}</strong>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* TAX INVOICE CARD */}
            <div className="bg-gradient-to-b from-gray-50 to-gray-100/60 p-4 sm:p-5 rounded-2xl border border-gray-200/80 space-y-3">
              <div className="flex justify-between items-center border-b border-gray-200 pb-2">
                <span className="text-xs font-black text-gray-700 flex items-center gap-1">
                  <FiFileText className="text-emerald-600" /> Tax Invoice
                </span>
                <span className="text-[10px] font-mono text-gray-400">
                  {order.created_at ? new Date(order.created_at).toLocaleDateString() : 'Recent'}
                </span>
              </div>

              <div className="flex justify-between items-center text-[10px] text-gray-400">
                <span className="font-semibold text-gray-600">Qiyam Mart</span>
                <span className="font-mono">GSTIN: 32CLRPM8316H1ZT</span>
              </div>

              <div className="space-y-1.5 text-xs text-gray-600">
                <div className="flex justify-between">
                  <span>Items Subtotal</span>
                  <span className="font-mono font-bold text-gray-800">₹{subtotal.toFixed(2)}</span>
                </div>
                {deliveryFee > 0 && (
                  <div className="flex justify-between">
                    <span>Delivery Charge</span>
                    <span className="font-mono font-bold text-gray-800">₹{deliveryFee.toFixed(2)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Tax & Charges</span>
                    <span className="font-mono font-bold text-gray-800">₹{taxAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-gray-200 font-black text-sm text-gray-800">
                  <span>Grand Total</span>
                  <span className="text-emerald-600">₹{grandTotal.toFixed(2)}</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between text-[10px] text-gray-400 border-t border-gray-200/60">
                <span>Payment Method: {order.payment_method || 'Online / COD'}</span>
                <span className="font-bold text-emerald-600 uppercase">Paid</span>
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* Location Map Pop-up Modal */}
      {showMapModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs print:hidden">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl space-y-4 p-4 sm:p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm text-gray-800 flex items-center gap-1.5">
                <FiMapPin className="text-emerald-500" /> Delivery Location
              </h3>
              <button 
                onClick={() => setShowMapModal(false)} 
                className="p-1 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="w-full h-48 sm:h-64 rounded-2xl overflow-hidden border border-gray-100 bg-gray-50">
              <iframe
                title="Delivery Location"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                loading="lazy"
                allowFullScreen
                src={iframeSrc}
              />
            </div>

            <p className="text-xs text-gray-600 font-medium leading-relaxed break-words">
              {address}
            </p>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                onClick={() => setShowMapModal(false)}
                className="flex-1 py-2.5 bg-gray-100 text-gray-700 font-bold text-xs rounded-xl hover:bg-gray-200 transition cursor-pointer"
              >
                Close
              </button>
              <a
                href={externalNavUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md hover:bg-emerald-600 transition flex items-center justify-center gap-1.5"
              >
                <FiExternalLink /> Open Navigation
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}