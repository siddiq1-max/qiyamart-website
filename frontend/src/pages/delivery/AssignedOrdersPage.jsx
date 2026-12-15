import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiMapPin, FiChevronRight, FiAlertCircle, FiXCircle } from 'react-icons/fi';
import api from '../../services/api';

export default function AssignedOrdersPage() {
  const navigate = useNavigate();
  const [activeOrders, setActiveOrders] = useState([]);
  const [availableOrders, setAvailableOrders] = useState([]);
  const [cancelledOrders, setCancelledOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchOrders = async () => {
    try {
      // Fetch assigned, available, and cancelled orders
      const res = await api.get('/orders/delivery/');
      setActiveOrders(res.data?.my_active_orders || []);
      setAvailableOrders(res.data?.available_orders || []);
      setCancelledOrders(res.data?.my_cancelled_orders || []);
    } catch (err) {
      console.error('Failed to fetch assigned orders:', err);
      setError(err.response?.data?.detail || 'Failed to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchOrders(); }, []);

  const claimOrder = async (orderId) => {
    try {
      // FIX 2: Use the correct claim endpoint route (/orders/delivery/.../claim/)
      await api.post(`/orders/delivery/${orderId}/claim/`);
      fetchOrders();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to accept order.');
    }
  };

  if (loading) return <div className="p-8 text-center text-xs text-gray-400">Loading orders...</div>;

  if (error) {
    return (
      <div className="bg-rose-50 border border-rose-100 text-rose-600 p-4 rounded-2xl text-xs font-bold flex items-center gap-2">
        <FiAlertCircle className="text-base shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-poppins">
      <h1 className="text-xl font-black text-gray-800">Assigned Orders</h1>

      {/* Section: Currently Picked Up / Active */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider">In Progress</h2>
        {activeOrders.length === 0 ? (
          <p className="text-xs text-gray-400 bg-white p-4 rounded-2xl border border-gray-100">No ongoing orders.</p>
        ) : (
          activeOrders.map((ord, idx) => {
            const orderId = ord?.id ? String(ord.id).slice(0, 8) : `N/A-${idx}`;
            const totalAmount = typeof ord?.total === 'number' || typeof ord?.total === 'string'
              ? parseFloat(ord.total).toFixed(2)
              : '0.00';

            return (
              <div 
                key={ord?.id || idx}
                onClick={() => ord?.id && navigate(`/delivery/orders/${ord.id}`)}
                className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs hover:border-emerald-200 transition cursor-pointer space-y-3"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-xs text-gray-800">#{orderId}</span>
                      {ord?.delivery_slot && (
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
                    <p className="text-xs font-bold text-gray-700 mt-0.5">{ord?.customer_name || 'Customer'}</p>
                  </div>
                  <span className="text-emerald-600 font-black text-xs">₹{totalAmount}</span>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                  <FiMapPin className="text-emerald-500 shrink-0" />
                  <span className="truncate">{ord?.delivery_address || 'Address provided'}</span>
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-gray-50">
                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                    {ord?.status || 'IN_PROGRESS'}
                  </span>
                  <span className="text-xs text-emerald-600 font-bold flex items-center gap-0.5">
                    View Details <FiChevronRight />
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Section: Cancelled Deliveries (Claimed but subsequently cancelled) */}
      {cancelledOrders.length > 0 && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-xs font-bold text-rose-600 uppercase tracking-wider flex items-center gap-1.5">
              <FiXCircle className="text-sm" /> Cancelled Deliveries ({cancelledOrders.length})
            </h2>
            <span className="text-[10px] font-extrabold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">
              Do Not Deliver
            </span>
          </div>
          {cancelledOrders.map((ord, idx) => {
            const orderId = ord?.id ? String(ord.id).slice(0, 8) : `N/A-${idx}`;
            const totalAmount = typeof ord?.total === 'number' || typeof ord?.total === 'string'
              ? parseFloat(ord.total).toFixed(2)
              : '0.00';

            return (
              <div 
                key={ord?.id || idx}
                onClick={() => ord?.id && navigate(`/delivery/orders/${ord.id}`)}
                className="bg-rose-50/50 p-4 rounded-2xl border border-rose-200 shadow-xs hover:border-rose-300 transition cursor-pointer space-y-3"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-xs text-gray-800">#{orderId}</span>
                      {ord?.delivery_slot && (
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
                    <p className="text-xs font-bold text-gray-700 mt-0.5">{ord?.customer_name || 'Customer'}</p>
                  </div>
                  <span className="text-rose-600 font-black text-xs line-through">₹{totalAmount}</span>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                  <FiMapPin className="text-rose-400 shrink-0" />
                  <span className="truncate">{ord?.delivery_address || 'Address provided'}</span>
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-rose-100 text-xs">
                  <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <FiXCircle /> CANCELLED
                  </span>
                  <span className="text-xs text-rose-600 font-bold flex items-center gap-0.5">
                    View Details <FiChevronRight />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Section: Unclaimed / Ready to Accept */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Available to Accept</h2>
        {availableOrders.length === 0 ? (
          <p className="text-xs text-gray-400 bg-white p-4 rounded-2xl border border-gray-100">No orders waiting for pickup.</p>
        ) : (
          availableOrders.map((ord, idx) => {
            const orderId = ord?.id ? String(ord.id).slice(0, 8) : `N/A-${idx}`;
            const totalAmount = typeof ord?.total === 'number' || typeof ord?.total === 'string'
              ? parseFloat(ord.total).toFixed(2)
              : '0.00';

            return (
              <div key={ord?.id || idx} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-xs text-gray-800">#{orderId}</span>
                      {ord?.delivery_slot && (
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
                    <p className="text-xs font-bold text-gray-700 mt-0.5">{ord?.customer_name || 'Customer'}</p>
                  </div>
                  <span className="text-emerald-600 font-black text-xs">₹{totalAmount}</span>
                </div>

                <button
                  onClick={() => claimOrder(ord.id)}
                  className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl transition shadow-xs cursor-pointer"
                >
                  Accept Order
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}