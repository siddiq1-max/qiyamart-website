import React, { useState, useEffect } from 'react';
import { FiTrendingUp, FiShoppingBag, FiBox, FiUsers, FiAlertTriangle, FiRefreshCw, FiPhone } from 'react-icons/fi';
import api from '../../services/api';

export const AdminDashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchStats = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/accounts/admin-dashboard-stats/');
      setStats(res.data);
    } catch (err) {
      console.error('Failed to load stats:', err);
      setError('Failed to fetch dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="space-y-4 sm:space-y-6 animate-pulse font-poppins">
        <div className="h-8 bg-gray-200 rounded-xl w-48" />
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 h-24" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          <div className="lg:col-span-2 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 h-64" />
          <div className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 h-64" />
        </div>
      </div>
    );
  }

  const cards = [
    { title: 'Total Sales', value: `₹${parseFloat(stats?.total_sales || 0).toFixed(2)}`, icon: FiTrendingUp, color: 'text-emerald-600 bg-emerald-50' },
    { title: 'Total Orders', value: stats?.total_orders || 0, icon: FiShoppingBag, color: 'text-blue-600 bg-blue-50' },
    { title: 'Total Products', value: stats?.total_products || 0, icon: FiBox, color: 'text-purple-600 bg-purple-50' },
    { title: 'Customers', value: stats?.total_customers || 0, icon: FiUsers, color: 'text-amber-600 bg-amber-50' },
  ];

  return (
    <div className="space-y-4 sm:space-y-6 font-poppins">
      <div className="flex justify-between items-center gap-3">
        <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">Dashboard Overview</h1>
        <button 
          onClick={fetchStats}
          className="p-2 sm:px-3 sm:py-2 rounded-xl bg-white border border-gray-100 text-gray-600 hover:bg-gray-50 transition cursor-pointer flex items-center gap-1.5 text-xs font-bold shadow-xs shrink-0"
        >
          <FiRefreshCw className={loading ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3 sm:p-4 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold">
          {error}
        </div>
      )}

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((c, i) => (
          <div key={i} className="bg-white p-3.5 sm:p-5 rounded-2xl border border-gray-100 shadow-xs flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4">
            <div className={`p-2.5 sm:p-3 rounded-xl text-lg sm:text-xl shrink-0 ${c.color}`}>
              <c.icon />
            </div>
            <div className="min-w-0">
              <p className="text-[9px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate">{c.title}</p>
              <h3 className="text-base sm:text-xl font-black text-gray-800 mt-0.5 truncate">{c.value}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Recent Orders Section */}
        <div className="lg:col-span-2 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-gray-800">Recent Orders</h3>

          {/* Mobile Card Layout (< sm) */}
          <div className="grid grid-cols-1 gap-3 sm:hidden">
            {stats?.recent_orders && stats.recent_orders.length > 0 ? (
              stats.recent_orders.map((ord) => (
                <div key={ord.id} className="p-3.5 bg-gray-50/60 rounded-xl border border-gray-100 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-gray-700">
                        #{ord.id.toString().slice(0, 8)}
                      </span>
                      {ord.order_type === 'OFFLINE' ? (
                        <span className="px-1.5 py-0.5 rounded text-[8px] font-black bg-emerald-100 text-emerald-800 uppercase tracking-wider">
                          Offline Bill
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[8px] font-black bg-blue-100 text-blue-800 uppercase tracking-wider">
                          Online
                        </span>
                      )}
                      {ord.delivery_slot && (
                        <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-black ${
                          ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15')
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}>
                          {ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15') ? '⚡' : '🕒'}
                          {ord.delivery_slot}
                        </span>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-white text-gray-600 border border-gray-200 uppercase">
                      {ord.status ? ord.status.replace(/_/g, ' ') : 'PLACED'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-gray-200/50">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-800 truncate">
                        {ord.customer_name || ord.user__username || ord.user_email || ord.user?.username || 'Customer'}
                      </p>
                      <p className="text-[10px] text-gray-500 font-mono flex items-center gap-1 mt-0.5">
                        <FiPhone className="text-emerald-500 text-[10px] shrink-0" />
                        {ord.phone_number || ord.user?.phone_number || 'N/A'}
                      </p>
                    </div>
                    <p className="font-black text-emerald-600 text-sm shrink-0">
                      ₹{parseFloat(ord.total || ord.total_amount || 0).toFixed(2)}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center text-gray-400 text-xs py-4">No recent orders found.</p>
            )}
          </div>

          {/* Desktop Table View (>= sm) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100 font-bold uppercase text-[10px]">
                  <th className="pb-3">Order / Bill ID</th>
                  <th className="pb-3">Type</th>
                  <th className="pb-3">Customer</th>
                  <th className="pb-3">Contact No.</th>
                  <th className="pb-3">Amount</th>
                  <th className="pb-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {stats?.recent_orders && stats.recent_orders.length > 0 ? (
                  stats.recent_orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-3 font-mono font-bold text-gray-700">
                        #{ord.id.toString().slice(0, 8)}
                        {ord.delivery_slot && (
                          <div className="mt-1">
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[8px] font-black ${
                              ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15')
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}>
                              {ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15') ? '⚡' : '🕒'}
                              {ord.delivery_slot}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3">
                        {ord.order_type === 'OFFLINE' ? (
                          <span className="px-2 py-0.5 rounded text-[9px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wide">
                            Offline Bill
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[9px] font-black bg-blue-50 text-blue-700 border border-blue-200 uppercase tracking-wide">
                            Online
                          </span>
                        )}
                      </td>
                      <td className="py-3 font-semibold text-gray-800">
                        {ord.customer_name || ord.user__username || ord.user_email || ord.user?.username || 'Customer'}
                      </td>
                      <td className="py-3 font-medium text-gray-600 font-mono">
                        <span className="flex items-center gap-1">
                          <FiPhone className="text-emerald-500 text-[10px]" />
                          {ord.phone_number || ord.user?.phone_number || 'N/A'}
                        </span>
                      </td>
                      <td className="py-3 font-bold text-emerald-600">
                        ₹{parseFloat(ord.total || ord.total_amount || 0).toFixed(2)}
                      </td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-600 uppercase">
                          {ord.status ? ord.status.replace(/_/g, ' ') : 'PLACED'}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="py-6 text-center text-gray-400 text-xs">
                      No recent orders found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Low Stock Alerts */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs">
          <div className="flex items-center gap-2 mb-4 text-amber-600 font-bold text-xs uppercase tracking-wider">
            <FiAlertTriangle className="text-base shrink-0" /> Low Stock Warning
          </div>
          <div className="space-y-2.5 sm:space-y-3">
            {stats?.low_stock_products && stats.low_stock_products.length > 0 ? (
              stats.low_stock_products.map((prod) => (
                <div key={prod.id} className="flex justify-between items-center p-3 bg-amber-50/50 rounded-xl border border-amber-100">
                  <div className="min-w-0 pr-2">
                    <p className="text-xs font-bold text-gray-800 truncate">{prod.name}</p>
                    <p className="text-[10px] text-gray-400">₹{parseFloat(prod.price || 0).toFixed(2)}</p>
                  </div>
                  <span className="text-xs font-black text-rose-500 bg-rose-50 px-2.5 py-1 rounded-lg shrink-0">
                    {prod.stock} left
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-gray-400 text-center py-4">All products have sufficient stock levels.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};