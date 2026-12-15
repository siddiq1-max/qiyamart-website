import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCheckCircle, FiClock, FiAlertCircle, FiXCircle, FiChevronRight } from 'react-icons/fi';
import api from '../../services/api';

export default function DeliveryHistoryPage() {
  const navigate = useNavigate();
  const [completedOrders, setCompletedOrders] = useState([]);
  const [cancelledOrders, setCancelledOrders] = useState([]);
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'DELIVERED' | 'CANCELLED'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await api.get('/orders/delivery/');
        setCompletedOrders(res.data?.my_completed_orders || []);
        setCancelledOrders(res.data?.my_cancelled_orders || []);
      } catch (err) {
        console.error('Failed to load delivery history:', err);
        setError(err.response?.data?.detail || 'Failed to connect to the server.');
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-xs text-gray-400">Loading history...</div>;
  }

  if (error) {
    return (
      <div className="bg-rose-50 border border-rose-100 text-rose-600 p-4 rounded-2xl text-xs font-bold flex items-center gap-2">
        <FiAlertCircle className="text-base shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  // Combine and sort by date for 'ALL'
  const allHistory = [
    ...completedOrders.map((o) => ({ ...o, historyType: 'DELIVERED' })),
    ...cancelledOrders.map((o) => ({ ...o, historyType: 'CANCELLED' })),
  ].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

  const displayedOrders = activeTab === 'DELIVERED'
    ? completedOrders.map((o) => ({ ...o, historyType: 'DELIVERED' }))
    : activeTab === 'CANCELLED'
    ? cancelledOrders.map((o) => ({ ...o, historyType: 'CANCELLED' }))
    : allHistory;

  return (
    <div className="space-y-6 font-poppins">
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-black text-gray-800">Delivery History</h1>
        <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-bold">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'ALL' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            All ({allHistory.length})
          </button>
          <button
            onClick={() => setActiveTab('DELIVERED')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'DELIVERED' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            Delivered ({completedOrders.length})
          </button>
          <button
            onClick={() => setActiveTab('CANCELLED')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'CANCELLED' ? 'bg-white text-rose-700 shadow-xs' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            Cancelled ({cancelledOrders.length})
          </button>
        </div>
      </div>

      {displayedOrders.length === 0 ? (
        <div className="bg-white p-8 rounded-3xl border border-gray-100 text-center space-y-2">
          <FiClock className="mx-auto text-2xl text-gray-300" />
          <p className="text-xs text-gray-400 font-bold">No orders in this history view.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayedOrders.map((ord, idx) => {
            const orderId = ord?.id ? String(ord.id).slice(0, 8) : `N/A-${idx}`;
            const totalAmount = typeof ord?.total === 'number' || typeof ord?.total === 'string'
              ? parseFloat(ord.total).toFixed(2)
              : '0.00';
            const isCancelled = ord.historyType === 'CANCELLED' || ord.status === 'CANCELLED';

            return (
              <div 
                key={ord?.id || idx}
                onClick={() => ord?.id && navigate(`/delivery/orders/${ord.id}`)}
                className={`p-4 rounded-2xl border flex items-center justify-between shadow-xs cursor-pointer transition ${
                  isCancelled 
                    ? 'bg-rose-50/40 border-rose-200 hover:border-rose-300' 
                    : 'bg-white border-gray-100 hover:border-emerald-200'
                }`}
              >
                <div className="space-y-0.5">
                  <span className="font-mono font-bold text-xs text-gray-800">#{orderId}</span>
                  <p className="text-xs font-bold text-gray-700">{ord?.customer_name || 'Customer'}</p>
                  <p className="text-[10px] text-gray-400">
                    {ord?.created_at ? new Date(ord.created_at).toLocaleDateString() : 'Recent'}
                  </p>
                </div>

                <div className="text-right space-y-1">
                  <span className={`text-xs font-black block ${isCancelled ? 'text-rose-600 line-through' : 'text-emerald-600'}`}>
                    ₹{totalAmount}
                  </span>
                  {isCancelled ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded-md border border-rose-200">
                      <FiXCircle /> Cancelled
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                      <FiCheckCircle /> Delivered
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}