import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FiPackage, FiCheckCircle, FiClock, FiToggleLeft, FiToggleRight,
  FiChevronRight, FiMapPin, FiPhone, FiUser, FiCheck, FiTruck, FiLock, FiXCircle
} from 'react-icons/fi';
import { Geolocation } from '@capacitor/geolocation';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';

export default function DeliveryDashboard() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [orders, setOrders] = useState({ active: [], completed: [], available: [], cancelled: [] });
  const [loading, setLoading] = useState(true);

  // Per-order UI states
  const [claimingId, setClaimingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [otpInputs, setOtpInputs] = useState({});       // { orderId: '1234' }
  const [verifyingId, setVerifyingId] = useState(null);
  const [otpErrors, setOtpErrors] = useState({});        // { orderId: 'Incorrect OTP...' }

  const fetchData = async () => {
    try {
      const [profRes, ordRes] = await Promise.all([
        api.get('/delivery/profile/'),
        api.get('/orders/delivery/'),
      ]);
      setProfile(profRes.data);
      setOrders({
        active: ordRes.data.my_active_orders || [],
        completed: ordRes.data.my_completed_orders || [],
        available: ordRes.data.available_orders || [],
        cancelled: ordRes.data.my_cancelled_orders || [],
      });
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // 📍 Send live GPS coordinates periodically when delivery partner is ONLINE and has OUT_FOR_DELIVERY orders
  useEffect(() => {
    if (!profile?.is_available) return;

    const hasOutForDelivery = orders.active?.some((o) => o.status === 'OUT_FOR_DELIVERY');
    if (!hasOutForDelivery) return;

    const sendLocation = async () => {
      try {
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              const lat = pos.coords.latitude;
              const lng = pos.coords.longitude;
              if (lat && lng) {
                await api.patch('/delivery/profile/', {
                  current_lat: Number(lat.toFixed(8)),
                  current_lng: Number(lng.toFixed(8))
                });
              }
            },
            (err) => console.log('Geolocation watch error:', err),
            { enableHighAccuracy: true, timeout: 10000 }
          );
        } else {
          const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true });
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (lat && lng) {
            await api.patch('/delivery/profile/', {
              current_lat: Number(lat.toFixed(8)),
              current_lng: Number(lng.toFixed(8))
            });
          }
        }
      } catch (err) {
        console.error('Failed to update live GPS coordinates:', err);
      }
    };

    sendLocation();
    const interval = setInterval(sendLocation, 8000);
    return () => clearInterval(interval);
  }, [profile?.is_available, orders.active]);

  const toggleAvailability = async () => {
    if (!profile) return;
    try {
      const updated = !profile.is_available;
      await api.patch('/delivery/profile/', { is_available: updated });
      setProfile((prev) => ({ ...prev, is_available: updated }));
    } catch {
      alert('Failed to update availability status.');
    }
  };

  // Step 1: Claim a CONFIRMED order → backend sets it to PACKING
  const handleClaimOrder = async (orderId) => {
    setClaimingId(orderId);
    try {
      await api.post(`/orders/delivery/${orderId}/claim/`);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to claim order. It may already be taken.');
    } finally {
      setClaimingId(null);
    }
  };

  // Step 2: Delivery agent picks up the package — PACKING → OUT_FOR_DELIVERY
  const handleMarkOutForDelivery = async (orderId) => {
    const confirmed = await showConfirm({
      title: 'Picked Up Order?',
      message: 'Confirm you have picked up the package and are heading to the customer?',
      confirmText: 'Yes, Out For Delivery',
      cancelText: 'Not Yet',
    });
    if (!confirmed) return;
    setUpdatingId(orderId);
    try {
      await api.patch(`/orders/delivery/${orderId}/status/`, { status: 'OUT_FOR_DELIVERY' });
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to update status.');
    } finally {
      setUpdatingId(null);
    }
  };

  // Step 3: Verify OTP from customer → backend sets DELIVERED
  const handleVerifyOTP = async (orderId) => {
    const otp = (otpInputs[orderId] || '').trim();
    if (!otp) { setOtpErrors((p) => ({ ...p, [orderId]: 'Please enter the OTP.' })); return; }
    setOtpErrors((p) => ({ ...p, [orderId]: '' }));
    setVerifyingId(orderId);
    try {
      await api.post(`/orders/delivery/${orderId}/verify-otp/`, { otp });
      await fetchData();
    } catch (err) {
      setOtpErrors((p) => ({ ...p, [orderId]: err.response?.data?.detail || 'Incorrect OTP. Try again.' }));
    } finally {
      setVerifyingId(null);
    }
  };

  if (loading) return <div className="p-8 text-center text-xs text-gray-400">Loading dashboard...</div>;

  return (
    <div className="space-y-6 font-poppins">

      {/* Availability Banner */}
      <div className={`p-4 rounded-3xl border flex items-center justify-between transition ${
        profile?.is_available ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-gray-800 text-white border-gray-700'
      }`}>
        <div>
          <p className="text-[10px] uppercase font-extrabold tracking-wider opacity-80">Current Duty Status</p>
          <h2 className="text-lg font-black">{profile?.is_available ? 'You are ONLINE' : 'You are OFFLINE'}</h2>
          {!profile?.is_available && (
            <p className="text-[10px] opacity-60 mt-0.5">Go online to see and claim available orders</p>
          )}
        </div>
        <button onClick={toggleAvailability} className="text-3xl cursor-pointer">
          {profile?.is_available ? <FiToggleRight /> : <FiToggleLeft className="text-gray-400" />}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
          <FiPackage className="text-emerald-500 mb-2 text-lg" />
          <p className="text-[10px] font-bold text-gray-400 uppercase">My Active</p>
          <p className="text-xl font-black text-gray-800">{orders.active.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
          <FiClock className="text-amber-500 mb-2 text-lg" />
          <p className="text-[10px] font-bold text-gray-400 uppercase">Available</p>
          <p className="text-xl font-black text-gray-800">{orders.available.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
          <FiCheckCircle className="text-blue-500 mb-2 text-lg" />
          <p className="text-[10px] font-bold text-gray-400 uppercase">Delivered</p>
          <p className="text-xl font-black text-gray-800">{orders.completed.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
          <FiXCircle className="text-rose-500 mb-2 text-lg" />
          <p className="text-[10px] font-bold text-gray-400 uppercase">Cancelled</p>
          <p className="text-xl font-black text-rose-600">{orders.cancelled?.length || 0}</p>
        </div>
      </div>

      {/* ── SECTION: Cancelled Orders Notice ── */}
      {orders.cancelled?.length > 0 && (
        <div className="bg-rose-50/70 border-2 border-rose-200 p-5 rounded-3xl space-y-3">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <FiXCircle className="text-rose-600 text-lg" />
              <h3 className="font-extrabold text-xs uppercase text-rose-800 tracking-wider">
                Cancelled Deliveries ({orders.cancelled.length})
              </h3>
            </div>
            <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 font-extrabold text-[10px] rounded-full border border-rose-200">
              Do Not Deliver
            </span>
          </div>
          <p className="text-xs text-rose-700">
            The following claimed order(s) were cancelled by the customer or store admin. Please do not proceed with delivery.
          </p>
          <div className="space-y-2">
            {orders.cancelled.map((ord) => (
              <div
                key={ord.id}
                onClick={() => navigate(`/delivery/orders/${ord.id}`)}
                className="p-3 bg-white border border-rose-200 rounded-2xl flex items-center justify-between cursor-pointer hover:border-rose-400 transition"
              >
                <div>
                  <span className="font-mono font-bold text-xs text-gray-800">#{ord.id.toString().slice(0, 8)}</span>
                  <p className="text-[11px] text-gray-600 font-medium mt-0.5">
                    {ord.customer_name || 'Customer'} • {ord.delivery_address?.slice(0, 35)}...
                  </p>
                </div>
                <div className="text-right flex items-center gap-2">
                  <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                    Cancelled
                  </span>
                  <FiChevronRight className="text-gray-400 text-sm" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── SECTION 1: Available Orders (CONFIRMED by admin, waiting to be claimed) ── */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="font-extrabold text-xs uppercase text-gray-800 tracking-wider">Available Orders</h3>
            <p className="text-[10px] text-gray-400">Confirmed by admin — claim one to start packing</p>
          </div>
          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 font-extrabold text-[10px] rounded-full">
            {orders.available.length} Ready
          </span>
        </div>

        {orders.available.length === 0 ? (
          <p className="text-xs text-gray-400 italic py-2">No confirmed orders available right now.</p>
        ) : (
          <div className="space-y-3">
            {orders.available.map((ord) => (
              <div key={ord.id} className="p-4 bg-amber-50/50 border border-amber-200/60 rounded-2xl space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-xs text-gray-800">#{ord.id.toString().slice(0, 8)}</span>
                      {ord.delivery_slot && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black ${
                          ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15')
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}>
                          {ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15') ? '⚡' : '🕒'}
                          {ord.delivery_slot}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-gray-700 mt-0.5 flex items-center gap-1">
                      <FiUser className="text-gray-400" /> {ord.customer_name || 'Customer'}
                    </p>
                  </div>
                  <span className="text-emerald-600 font-black text-xs">₹{parseFloat(ord.total || 0).toFixed(2)}</span>
                </div>
                <p className="text-xs text-gray-600 flex items-start gap-1">
                  <FiMapPin className="text-amber-600 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{ord.delivery_address || 'Address provided'}</span>
                </p>
                <button
                  onClick={() => handleClaimOrder(ord.id)}
                  disabled={claimingId === ord.id || !profile?.is_available}
                  className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <FiCheck /> {claimingId === ord.id ? 'Claiming...' : 'Claim & Start Packing'}
                </button>
                {!profile?.is_available && (
                  <p className="text-[10px] text-center text-amber-600 font-bold">Go ONLINE to claim orders</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── SECTION 2: My Active Deliveries (PACKING or OUT_FOR_DELIVERY) ── */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-xs uppercase text-gray-400 tracking-wider">My Active Deliveries</h3>
          <button onClick={() => navigate('/delivery/orders')} className="text-xs text-emerald-600 font-bold flex items-center gap-0.5">
            View All <FiChevronRight />
          </button>
        </div>

        {orders.active.length === 0 ? (
          <p className="text-xs text-gray-400 italic py-2">No active deliveries. Claim an order above to get started.</p>
        ) : (
          <div className="space-y-4">
            {orders.active.map((ord) => {
              const phone = ord.phone_number || '';
              const isPacking = ord.status === 'PACKING';
              const isOutForDelivery = ord.status === 'OUT_FOR_DELIVERY';

              return (
                <div key={ord.id} className="p-4 bg-emerald-50/40 border border-emerald-100 rounded-2xl space-y-3">
                  {/* Order header */}
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-xs text-gray-800">#{ord.id.toString().slice(0, 8)}</span>
                      {ord.delivery_slot && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black ${
                          ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15')
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}>
                          {ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15') ? '⚡' : '🕒'}
                          {ord.delivery_slot}
                        </span>
                      )}
                    </div>
                    <span className={`px-2.5 py-0.5 font-extrabold text-[10px] rounded-lg ${
                      isPacking ? 'bg-amber-100 text-amber-800' : 'bg-purple-100 text-purple-800'
                    }`}>
                      {isPacking ? '📦 Packing' : '🛵 Out for Delivery'}
                    </span>
                  </div>

                  {/* Customer info */}
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-gray-800 flex items-center gap-1">
                      <FiUser className="text-emerald-500" /> {ord.customer_name || 'Customer'}
                    </p>
                    <p className="text-gray-600 flex items-start gap-1">
                      <FiMapPin className="text-emerald-500 shrink-0 mt-0.5" />
                      <span>{ord.delivery_address}</span>
                    </p>
                    {phone && (
                      <a href={`tel:${phone}`} className="text-emerald-600 font-mono font-bold flex items-center gap-1 hover:underline">
                        <FiPhone /> {phone}
                      </a>
                    )}
                  </div>

                  {/* ── Step 2: PACKING → OUT_FOR_DELIVERY ── */}
                  {isPacking && (
                    <div className="space-y-2">
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 font-medium">
                        📦 Pack the items for this order, then tap below when you're ready to head out.
                      </div>
                      <button
                        onClick={() => handleMarkOutForDelivery(ord.id)}
                        disabled={updatingId === ord.id}
                        className="w-full py-2.5 bg-purple-500 hover:bg-purple-600 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                      >
                        <FiTruck /> {updatingId === ord.id ? 'Updating...' : 'I\'ve Picked Up — Mark Out for Delivery'}
                      </button>
                    </div>
                  )}

                  {/* ── Step 3: OUT_FOR_DELIVERY → OTP verify → DELIVERED ── */}
                  {isOutForDelivery && (
                    <div className="space-y-2">
                      <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 text-xs text-purple-800 font-medium">
                        🛵 You're on the way! Ask the customer for their 4-digit OTP to confirm delivery.
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1 relative">
                          <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs" />
                          <input
                            type="number"
                            maxLength={4}
                            placeholder="Enter customer OTP"
                            value={otpInputs[ord.id] || ''}
                            onChange={(e) => setOtpInputs((p) => ({ ...p, [ord.id]: e.target.value.slice(0, 4) }))}
                            className="w-full pl-8 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-mono font-bold tracking-widest focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <button
                          onClick={() => handleVerifyOTP(ord.id)}
                          disabled={verifyingId === ord.id}
                          className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                        >
                          <FiCheck /> {verifyingId === ord.id ? 'Verifying...' : 'Verify & Deliver'}
                        </button>
                      </div>
                      {otpErrors[ord.id] && (
                        <p className="text-[10px] font-bold text-rose-500 flex items-center gap-1">
                          ⚠️ {otpErrors[ord.id]}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── SECTION 3: Completed Deliveries ── */}
      {orders.completed.length > 0 && (
        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs space-y-3">
          <h3 className="font-bold text-xs uppercase text-gray-400 tracking-wider">Recently Delivered</h3>
          {orders.completed.slice(0, 3).map((ord) => (
            <div key={ord.id} className="p-3 bg-emerald-50/30 border border-emerald-100 rounded-2xl flex items-center justify-between">
              <div>
                <span className="font-mono font-bold text-xs text-gray-800">#{ord.id.toString().slice(0, 8)}</span>
                <p className="text-[10px] text-gray-500 mt-0.5">{ord.customer_name}</p>
              </div>
              <div className="text-right">
                <span className="text-xs font-black text-emerald-600">₹{parseFloat(ord.total || 0).toFixed(2)}</span>
                <p className="text-[10px] text-emerald-500 font-bold flex items-center justify-end gap-0.5 mt-0.5">
                  <FiCheckCircle /> Delivered
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}