import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  FiArrowLeft, FiSearch, FiPackage, FiTruck, FiCheckCircle, 
  FiXCircle, FiClock, FiUser, FiPhone, FiShield, FiLock, 
  FiInfo, FiMapPin, FiNavigation, FiExternalLink, FiHelpCircle,
  FiAlertCircle, FiX
} from 'react-icons/fi';
import api from '../services/api';
import { showConfirm, showSuccess, showError } from '../context/PopupContext';
import { calculatePriceBreakdown, getItemPricing } from '../utils/orderPricing';



const riderMarkerIcon = L.divIcon({
  className: 'qiyam-rider-marker',
  html: '<div style="width:38px;height:38px;border-radius:50%;background:#7c3aed;border:3px solid white;box-shadow:0 2px 10px #0005;display:flex;align-items:center;justify-content:center;color:white;font-size:19px;">🛵</div>',
  iconSize: [38, 38],
  iconAnchor: [19, 19],
});

const destinationMarkerIcon = L.divIcon({
  className: 'qiyam-destination-marker',
  html: '<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#059669;border:3px solid white;box-shadow:0 2px 10px #0005;display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);color:white;font-size:16px;">⌂</span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

function FitTrackingBounds({ rider, destination }) {
  const map = useMap();
  const fittedRef = useRef(false);

  useEffect(() => {
    if (fittedRef.current || !rider || !destination) return;
    const bounds = L.latLngBounds([rider, destination]);
    map.fitBounds(bounds, { padding: [35, 35], maxZoom: 15 });
    fittedRef.current = true;
  }, [map, rider?.[0], rider?.[1], destination?.[0], destination?.[1]]);

  return null;
}

export default function OrderTrackingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const [orderId, setOrderId] = useState(searchParams.get('id') || '');
  const [order, setOrder] = useState(null);
  const [liveRiderLocation, setLiveRiderLocation] = useState(null);
  const trackingSocketRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showGstDetails, setShowGstDetails] = useState(false);

  const [existingTicket, setExistingTicket] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelPolicyModal, setShowCancelPolicyModal] = useState(false);

  const canCancelOrder = (ord) => {
    if (!ord) return false;
    if (typeof ord.can_cancel === 'boolean') return ord.can_cancel;
    return ['PLACED', 'CONFIRMED'].includes(ord.status);
  };

  const getOrderCancellationReason = (ord) => {
    if (!ord) return '';
    if (ord.cannot_cancel_reason) return ord.cannot_cancel_reason;
    switch (ord.status) {
      case 'PACKING':
        return 'Store staff is already packing your items. Orders cannot be cancelled once packing begins.';
      case 'OUT_FOR_DELIVERY':
        return 'Your order is already out for delivery with our delivery partner and cannot be cancelled.';
      case 'DELIVERED':
        return 'This order has already been delivered.';
      case 'CANCELLED':
        return 'This order is already cancelled.';
      default:
        return 'Orders can only be cancelled while in Placed or Confirmed status.';
    }
  };

  const handleCancelCurrentOrder = async () => {
    if (!order) return;
    const confirmed = await showConfirm({
      title: 'Cancel Order?',
      message: `Cancel order #${order.id.toString().slice(0, 8)}? Any eligible payment will be immediately refunded to your wallet.`,
      confirmText: 'Yes, Cancel Order',
      cancelText: 'Keep Order',
      isDestructive: true,
    });
    if (!confirmed) return;
    setCancelling(true);
    try {
      const response = await api.post(`/orders/${order.id}/cancel/`);
      setOrder(response.data);
      const agent = response.data?.delivery_details?.agent;
      const lat = agent?.current_lat;
      const lng = agent?.current_lng;
      if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
        setLiveRiderLocation({ lat: Number(lat), lng: Number(lng), updatedAt: Date.now() });
      }
      showSuccess('Order cancelled successfully. Any eligible payment has been refunded to your wallet.');
    } catch (err) {
      const msg = err.response?.data?.detail || 'Unable to cancel this order.';
      showError(msg, 'Cannot Cancel Order');
    } finally {
      setCancelling(false);
    }
  };

  // Django Order.STATUS_CHOICES mapping
  const steps = [
    { key: 'PLACED', label: 'Placed' },
    { key: 'CONFIRMED', label: 'Confirmed' },
    { key: 'PACKING', label: 'Packing' },
    { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
    { key: 'DELIVERED', label: 'Delivered' },
  ];

  const getStepStatusIndex = (currentStatus) => {
    switch (currentStatus) {
      case 'PLACED': return 0;
      case 'CONFIRMED': return 1;
      case 'PACKING': return 2;
      case 'OUT_FOR_DELIVERY': return 3;
      case 'DELIVERED': return 4;
      default: return 0;
    }
  };

  const fetchOrderDetails = async (idToFetch, silent = false) => {
    if (!idToFetch?.trim()) return;

    if (!silent) setLoading(true);
    setError('');
    
    try {
      // Calls Django backend endpoint: GET /api/v1/orders/<pk>/
      const response = await api.get(`/orders/${idToFetch.trim()}/`);
      setOrder(response.data);
    } catch (err) {
      console.error('Failed to fetch order details:', err);
      if (!silent) setOrder(null);
      if (err.response?.status === 404) {
        setError('Order not found. Please verify the Order ID.');
      } else {
        setError('Failed to fetch order details. Please check your connection.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Auto-fetch if ID is present in URL (e.g., /orders/track?id=...)
  useEffect(() => {
    const queryId = searchParams.get('id');
    if (queryId) {
      setOrderId(queryId);
      fetchOrderDetails(queryId);
    }
  }, [searchParams]);

  useEffect(() => {
    if (order?.id) {
      api.get(`/support/tickets/`)
        .then((res) => {
          const userTickets = res.data || [];
          const ticketForOrder = userTickets.find((t) => t.order === order.id || t.order_detail?.id === order.id);
          setExistingTicket(ticketForOrder || null);
        })
        .catch((err) => console.error('Failed to fetch existing tickets:', err));
    }
  }, [order?.id]);

  // 🗺️ Poll order details every 4 seconds when order is OUT_FOR_DELIVERY for live GPS tracking
  useEffect(() => {
    if (!order || order.status !== 'OUT_FOR_DELIVERY') return;

    const intervalId = setInterval(() => {
      fetchOrderDetails(order.id, true);
    }, 4000);

    return () => clearInterval(intervalId);
  }, [order?.status, order?.id]);

  // Receive rider GPS updates over WebSocket without reloading the map.
  useEffect(() => {
    if (!order?.id || order.status !== 'OUT_FOR_DELIVERY') return;

    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!token) return;

    const wsBase = (import.meta.env.VITE_WS_URL || 'wss://api.qiyammart.com').replace(/\/$/, '');
    const wsUrl = `${wsBase}/ws/track/order/${encodeURIComponent(order.id)}/?token=${encodeURIComponent(token)}`;
    const socket = new WebSocket(wsUrl);
    trackingSocketRef.current = socket;

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const lat = Number(data.latitude);
        const lng = Number(data.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setLiveRiderLocation({ lat, lng, updatedAt: Date.now() });
        }
      } catch (err) {
        console.error('Invalid rider tracking update:', err);
      }
    };

    socket.onerror = (err) => console.error('Tracking WebSocket error:', err);
    return () => {
      socket.close();
      if (trackingSocketRef.current === socket) trackingSocketRef.current = null;
    };
  }, [order?.id, order?.status]);

  const handleTrackOrder = (e) => {
    e.preventDefault();
    if (!orderId.trim()) return;
    fetchOrderDetails(orderId);
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-28 font-poppins">
      {/* Top Header */}
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button 
            onClick={() => navigate(-1)} 
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition cursor-pointer text-gray-700"
          >
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800">Track Order Status</h1>
          <div className="w-8" />
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 space-y-4">
        {/* Search Panel */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-xs space-y-3">
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Search Order</h2>
          <form onSubmit={handleTrackOrder} className="flex gap-2">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3.5 top-3.5 text-gray-400 text-sm" />
              <input 
                type="text" 
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="Enter Order ID (e.g., 8f3a1b...)" 
                className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-gray-800 focus:outline-none focus:border-emerald-500 font-medium"
              />
            </div>
            <button 
              type="submit" 
              disabled={loading}
              className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-5 py-2.5 rounded-2xl transition text-xs disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Searching...' : 'Track'}
            </button>
          </form>

          {error && (
            <p className="text-rose-500 text-xs font-semibold pt-1 text-center">{error}</p>
          )}
        </div>

        {/* Results Panel */}
        {order && (() => {
          // Calculations setup
          const subtotal = parseFloat(order.subtotal || order.total || 0);
          const discountAmount = parseFloat(order.discount_amount || 0);
          const priceBreakdown = calculatePriceBreakdown(order.items || [], discountAmount, subtotal);
          const deliveryFee = parseFloat(order.delivery_fee || 0);
          const totalAmount = parseFloat(order.total_amount || order.total || 0);

          let taxableAmount = parseFloat(order.taxable_amount || 0);
          let gstAmount = parseFloat(order.gst_amount || order.tax || 0);

          if (!taxableAmount && !gstAmount) {
            taxableAmount = Math.max(0, subtotal - discountAmount);
            gstAmount = Math.max(0, totalAmount - taxableAmount - deliveryFee);
          }

          const cgstAmount = parseFloat(order.cgst_amount || (gstAmount / 2));
          const sgstAmount = parseFloat(order.sgst_amount || (gstAmount / 2));

          const effectiveGstRate = taxableAmount > 0 
            ? ((gstAmount / taxableAmount) * 100).toFixed(1)
            : '0.0';

          // Rider's latest GPS position and the customer's saved delivery address.
          const addrObj = order.address_detail;
          const customerLatValue = addrObj?.latitude ?? order.latitude ?? order.customer_latitude;
          const customerLngValue = addrObj?.longitude ?? order.longitude ?? order.customer_longitude;
          const customerLat = customerLatValue !== null && customerLatValue !== undefined
            ? Number(customerLatValue) : null;
          const customerLng = customerLngValue !== null && customerLngValue !== undefined
            ? Number(customerLngValue) : null;

          const apiRiderLat = order.delivery_details?.agent?.current_lat;
          const apiRiderLng = order.delivery_details?.agent?.current_lng;
          const riderLat = liveRiderLocation?.lat ?? (apiRiderLat != null ? Number(apiRiderLat) : null);
          const riderLng = liveRiderLocation?.lng ?? (apiRiderLng != null ? Number(apiRiderLng) : null);

          const hasRiderCoords = Number.isFinite(riderLat) && Number.isFinite(riderLng);
          const hasCustomerCoords = Number.isFinite(customerLat) && Number.isFinite(customerLng);
          const riderPosition = hasRiderCoords ? [riderLat, riderLng] : null;
          const customerPosition = hasCustomerCoords ? [customerLat, customerLng] : null;
          const mapCenter = riderPosition || customerPosition || [11.2588, 75.7804];

          return (
            <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-xs space-y-5 animate-fadeIn">
              {/* Header Summary */}
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase">Order ID</span>
                  <h3 className="text-xs font-black text-gray-800">#{order.id}</h3>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-gray-400 uppercase">Order Date</span>
                  <p className="text-xs font-bold text-gray-700 flex items-center justify-end gap-1">
                    <FiClock className="text-gray-400" />
                    {order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN') : 'N/A'}
                  </p>
                </div>
              </div>

              {/* Cancelled Alert Banner */}
              {order.status === 'CANCELLED' ? (
                <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-center gap-3 text-rose-600">
                  <FiXCircle className="text-xl shrink-0" />
                  <div>
                    <p className="text-xs font-bold">This order was cancelled</p>
                    <p className="text-[10px] text-rose-500">Any eligible payment has been refunded to your Qiyam Wallet.</p>
                  </div>
                </div>
              ) : (
                /* Stepper Timeline */
                <div className="py-2">
                  <div className="flex justify-between items-center mb-4">
                    <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Live Status</h4>
                    <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 uppercase">
                      {order.status?.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {steps.map((step, idx) => {
                      const currentIndex = getStepStatusIndex(order.status);
                      const isCompleted = idx <= currentIndex;
                      return (
                        <div key={step.key} className="text-center">
                          <div 
                            className={`h-2 rounded-full mb-2 transition-all ${
                              isCompleted ? 'bg-emerald-500' : 'bg-gray-100'
                            }`} 
                          />
                          <span 
                            className={`text-[9px] font-bold block leading-tight ${
                              isCompleted ? 'text-emerald-700' : 'text-gray-400'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Active Order Cancellation Action / Ineligibility Explanation */}
                  {canCancelOrder(order) ? (
                    <div className="mt-3 p-3 bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-gray-800">Need to cancel?</p>
                        <p className="text-[11px] text-gray-400">Available before packing begins</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCancelCurrentOrder}
                        disabled={cancelling}
                        className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                      >
                        <FiXCircle className="text-sm" /> {cancelling ? 'Cancelling...' : 'Cancel Order'}
                      </button>
                    </div>
                  ) : !['CANCELLED', 'DELIVERED'].includes(order.status) ? (
                    <div className="mt-3 p-3.5 bg-amber-50/90 border border-amber-200/80 rounded-2xl flex items-start gap-3">
                      <FiAlertCircle className="text-amber-600 text-base shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-bold text-amber-900">Why can't I cancel this order?</h5>
                          <button
                            type="button"
                            onClick={() => setShowCancelPolicyModal(true)}
                            className="text-[10px] text-amber-700 font-bold underline hover:text-amber-900 cursor-pointer"
                          >
                            View Policy
                          </button>
                        </div>
                        <p className="text-xs text-amber-800 leading-relaxed">
                          {getOrderCancellationReason(order)}
                        </p>
                        <div className="pt-1 flex items-center justify-between">
                          <span className="text-[10px] text-amber-700/80">Orders can only be cancelled while in Placed or Confirmed status.</span>
                          <button
                            type="button"
                            onClick={() => navigate('/support')}
                            className="text-[11px] font-bold text-amber-900 underline hover:text-black cursor-pointer"
                          >
                            Contact Support
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : order.status === 'DELIVERED' ? (
                    <div className="mt-3 p-3 bg-gray-50 border border-gray-100 rounded-2xl flex items-start gap-2.5 text-xs text-gray-600">
                      <FiCheckCircle className="text-emerald-500 text-base shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="font-bold text-gray-800 text-xs">Delivered Order</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          This order has already been completed and delivered. For queries, please reach out via <button type="button" onClick={() => navigate('/support')} className="text-emerald-700 font-bold underline cursor-pointer">Support</button>.
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}

              {/* 🗺️ LIVE RIDER MAP DISPLAY (Only when OUT_FOR_DELIVERY) */}
              {order.status === 'OUT_FOR_DELIVERY' && (
                <div className="space-y-3 bg-purple-50/50 p-4 rounded-2xl border border-purple-100">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-purple-600 animate-ping" />
                      <span className="text-xs font-extrabold text-purple-900 uppercase tracking-wide">
                        Live Delivery Tracking
                      </span>
                    </div>
                    {hasRiderCoords && (
                      <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-lg font-mono">
                        Rider Moving
                      </span>
                    )}
                  </div>

                  {(hasRiderCoords || hasCustomerCoords) ? (
                    <div className="w-full h-64 rounded-xl overflow-hidden border border-purple-200 shadow-inner bg-gray-100 relative z-0">
                      <MapContainer
                        center={mapCenter}
                        zoom={14}
                        scrollWheelZoom={false}
                        className="w-full h-full"
                        style={{ height: '100%', width: '100%' }}
                      >
                        <TileLayer
                          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />
                        {customerPosition && (
                          <Marker position={customerPosition} icon={destinationMarkerIcon}>
                            <Popup>Customer's selected delivery location</Popup>
                          </Marker>
                        )}
                        {riderPosition && (
                          <Marker position={riderPosition} icon={riderMarkerIcon}>
                            <Popup>Delivery partner's current location</Popup>
                          </Marker>
                        )}
                        {riderPosition && customerPosition && (
                          <Polyline positions={[riderPosition, customerPosition]} pathOptions={{ color: '#7c3aed', weight: 4, opacity: 0.75, dashArray: '8 8' }} />
                        )}
                        <FitTrackingBounds rider={riderPosition} destination={customerPosition} />
                      </MapContainer>
                    </div>
                  ) : (
                    <div className="p-4 bg-purple-100/60 rounded-xl text-center text-xs text-purple-800 font-medium">
                      Waiting for location coordinates. The customer's saved delivery location will appear when available, and the rider marker will appear after the first GPS update.
                    </div>
                  )}

                  <div className="flex flex-wrap gap-4 text-[10px] font-semibold text-purple-900 pt-1">
                    {hasRiderCoords && <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-600" /> Rider's live location</span>}
                    {hasCustomerCoords && <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Your delivery location</span>}
                  </div>

                  {hasRiderCoords && (
                    <div className="flex justify-between items-center text-[11px] text-purple-800 font-medium pt-1">
                      <span className="flex items-center gap-1">
                        <FiNavigation className="text-purple-600" /> Rider GPS location received
                      </span>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${riderLat},${riderLng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-purple-700 font-bold hover:underline flex items-center gap-1"
                      >
                        Open Maps <FiExternalLink />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Delivery Info */}
              <div className="bg-gray-50 p-3.5 rounded-2xl space-y-1 text-xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Delivery Details</span>
                <p className="font-semibold text-gray-800">{order.delivery_slot || 'Standard Delivery'}</p>
                <p className="text-gray-500 text-[11px] leading-relaxed">{order.delivery_address || 'No address provided'}</p>
              </div>

              {/* 🆕 SUPPORT TICKET CTA (Shown only when status === 'DELIVERED') */}
              {order.status === 'DELIVERED' && (
                  <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                        <FiHelpCircle className="text-xl" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-amber-900">Need Help with this Order?</h4>
                        <p className="text-[10px] text-amber-700 font-medium">
                          {existingTicket
                            ? `Ticket #${existingTicket.ticket_number} raised (${existingTicket.status}).`
                            : 'Damaged, missing, or wrong items? Raise a support ticket.'}
                        </p>
                      </div>
                    </div>

                    {existingTicket ? (
                      <button
                        onClick={() => navigate(`/tickets/${existingTicket.id}`)}
                        className="bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs transition cursor-pointer shrink-0 shadow-sm shadow-emerald-500/20"
                      >
                        View Ticket
                      </button>
                    ) : (
                      <button
                        onClick={() => navigate(`/tickets/new?order_id=${order.id}`)}
                        className="bg-amber-500 hover:bg-amber-600 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs transition cursor-pointer shrink-0 shadow-sm shadow-amber-500/20"
                      >
                        Raise Ticket
                      </button>
                    )}
                  </div>
                )}

              {/* Delivery Agent Info */}
              {['PACKING', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status) && order.delivery_details?.agent && (
                <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-4 space-y-3">
                  <p className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
                    <FiTruck className="text-emerald-500" /> Your Delivery Partner
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-emerald-500 text-white rounded-2xl flex items-center justify-center text-base font-black shrink-0">
                      {(order.delivery_details.agent.full_name || 'D').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-black text-gray-800 flex items-center gap-1">
                        <FiUser className="text-emerald-500 shrink-0" />
                        {order.delivery_details.agent.full_name || 'Delivery Partner'}
                      </p>
                      {order.delivery_details.agent.phone_number && (
                        <a
                          href={`tel:${order.delivery_details.agent.phone_number}`}
                          className="text-xs font-bold text-emerald-600 font-mono flex items-center gap-1 mt-0.5 hover:underline"
                        >
                          <FiPhone className="text-emerald-500 shrink-0" />
                          {order.delivery_details.agent.phone_number}
                        </a>
                      )}
                      {order.delivery_details.agent.vehicle_type && (
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {order.delivery_details.agent.vehicle_type}
                          {order.delivery_details.agent.vehicle_number && ` · ${order.delivery_details.agent.vehicle_number}`}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* OTP Block */}
              {['CONFIRMED', 'PACKING', 'OUT_FOR_DELIVERY'].includes(order.status) && order.delivery_otp && (
                <div className="bg-indigo-50 border-2 border-indigo-200 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                      <FiShield className="text-base" />
                    </div>
                    <div>
                      <p className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-wider">Your Delivery OTP</p>
                      <p className="text-[10px] text-indigo-400 font-medium">Share this with your delivery partner on arrival</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <FiLock className="text-indigo-400 text-xs" />
                    <span className="font-mono font-black text-2xl text-indigo-800 tracking-widest">
                      {order.delivery_otp}
                    </span>
                  </div>
                </div>
              )}

              {/* Product Items Breakdown with Individual GST % */}
              <div className="border-t border-gray-100 pt-3">
                <h4 className="text-xs font-bold text-gray-700 mb-2 uppercase tracking-wider">Ordered Items</h4>
                <div className="space-y-2">
                  {order.items && order.items.length > 0 ? (
                    order.items.map((item) => {
                      const itemGst = parseFloat(item.gst_rate || item.product?.gst_rate || 0);
                      const itemPrice = parseFloat(item.price_at_purchase || item.price || 0);
                      const itemTotal = itemPrice * (item.quantity || 1);

                      return (
                        <div 
                          key={item.id || item.product_name} 
                          className="flex justify-between items-center bg-gray-50 p-3 rounded-2xl border border-gray-100/60 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-gray-800 truncate max-w-[200px]">
                              {item.product_name || item.product?.name || 'Product'}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-gray-400 text-[10px]">Qty: {item.quantity}</span>
                              {itemGst > 0 && (
                                <span className="text-[9px] bg-gray-200/70 text-gray-600 font-bold px-1.5 py-0.2 rounded-md">
                                  GST {itemGst}%
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="font-bold text-gray-900 font-mono">
                            ₹{itemTotal.toFixed(2)}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-xs text-gray-400 italic">No item details available.</p>
                  )}
                </div>
              </div>

              {/* Financial & Comprehensive GST Calculations Section */}
              <div className="border-t border-gray-100 pt-3 space-y-2 text-xs text-gray-600">
                <div className="flex justify-between items-center mb-1">
                  <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Payment & Tax Details</h4>
                  <span className="text-[10px] font-mono text-gray-400 font-medium">GSTIN: 32CLRPM8316H1ZT</span>
                </div>

                <div className="flex justify-between">
                  <span>Total Price (MRP)</span>
                  <span className="font-mono font-semibold text-gray-800">₹{priceBreakdown.totalOriginalPrice.toFixed(2)}</span>
                </div>

                {priceBreakdown.totalDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Total Discount</span>
                    <span className="font-mono">-₹{priceBreakdown.totalDiscount.toFixed(2)}</span>
                  </div>
                )}

                <div className="flex justify-between font-bold text-gray-800 border-t border-dashed border-gray-200 pt-1.5 pb-0.5">
                  <span>Price After Discount</span>
                  <span className="font-mono text-emerald-700">₹{priceBreakdown.priceAfterDiscount.toFixed(2)}</span>
                </div>

                {/* Taxable Base & Detailed GST Row */}
                <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100 space-y-1.5 my-1">
                  <div className="flex justify-between text-gray-500 text-[11px]">
                    <span>Taxable Amount</span>
                    <span className="font-mono">₹{taxableAmount.toFixed(2)}</span>
                  </div>

                  <div className="flex justify-between items-center font-bold text-gray-800 border-t border-gray-200/50 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowGstDetails(!showGstDetails)}
                      className="flex items-center gap-1 hover:text-emerald-600 transition text-xs cursor-pointer"
                    >
                      <span>Total GST ({effectiveGstRate}%)</span>
                      <FiInfo className="text-gray-400 text-xs" />
                    </button>
                    <span className="font-mono">₹{gstAmount.toFixed(2)}</span>
                  </div>

                  {/* CGST & SGST Split Expansion */}
                  {showGstDetails && (
                    <div className="pl-2 pt-1 border-t border-gray-200/60 text-[10px] space-y-1 text-gray-500 font-medium">
                      <div className="flex justify-between">
                        <span>Central Tax (CGST)</span>
                        <span className="font-mono">₹{cgstAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>State Tax (SGST)</span>
                        <span className="font-mono">₹{sgstAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-gray-400 pt-0.5 border-t border-gray-100">
                        <span>Store GSTIN</span>
                        <span className="font-mono font-semibold text-gray-600">32CLRPM8316H1ZT</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-between">
                  <span>Delivery Fee</span>
                  <span className="font-mono">{deliveryFee === 0 ? 'FREE' : `₹${deliveryFee.toFixed(2)}`}</span>
                </div>

                <div className="flex justify-between font-black text-sm text-gray-900 pt-2 border-t border-gray-100">
                  <span>Total Amount</span>
                  <span className="text-emerald-600 font-mono">₹{totalAmount.toFixed(2)}</span>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* CANCELLATION POLICY MODAL */}
      {showCancelPolicyModal && order && (() => {
        const reason = getOrderCancellationReason(order);
        return (
          <div className="fixed inset-0 h-screen w-screen z-150 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-gray-100 overflow-hidden relative p-6 space-y-4">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg">
                    <FiAlertCircle />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Why can't I cancel this order?</h3>
                    <p className="text-[11px] text-gray-400">Order #{order.id.toString().slice(0, 8)}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCancelPolicyModal(false)}
                  className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition cursor-pointer"
                >
                  <FiX className="text-lg" />
                </button>
              </div>

              {/* Current status pill */}
              <div className="bg-gray-50 border border-gray-100 rounded-2xl p-3 flex justify-between items-center text-xs">
                <span className="text-gray-500 font-medium">Current Order Status</span>
                <span className="font-black uppercase px-2.5 py-0.5 rounded-full text-[10px] bg-amber-50 text-amber-700 border border-amber-200">
                  {order.status ? order.status.replace(/_/g, ' ') : 'PLACED'}
                </span>
              </div>

              <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 space-y-1.5">
                <p className="text-xs font-bold text-amber-900">Cancellation Unavailable</p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  {reason}
                </p>
              </div>

              <div className="text-[11px] text-gray-500 space-y-1.5 bg-gray-50/60 p-3.5 rounded-2xl border border-gray-100">
                <p className="font-bold text-gray-700">Qiyam Mart Cancellation Policy:</p>
                <ul className="list-disc pl-4 space-y-1 text-gray-600">
                  <li>Orders can be cancelled freely while in <strong>Placed</strong> or <strong>Confirmed</strong> status.</li>
                  <li>Once our local fulfillment team begins <strong>Packing</strong> perishable items or hands the parcel to the rider for <strong>Out for Delivery</strong>, cancellations are closed to prevent food waste.</li>
                </ul>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelPolicyModal(false);
                    navigate('/support');
                  }}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm"
                >
                  <FiHelpCircle className="text-sm" /> Contact Support
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelPolicyModal(false)}
                  className="py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}