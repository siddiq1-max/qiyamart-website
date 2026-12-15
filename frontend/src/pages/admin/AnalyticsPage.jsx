import React, { useState, useEffect } from 'react';
import { 
  FiTrendingUp, 
  FiShoppingBag, 
  FiUsers, 
  FiCalendar, 
  FiRefreshCw, 
  FiDollarSign, 
  FiCheckCircle, 
  FiXCircle, 
  FiClock, 
  FiPieChart, 
  FiPrinter,
  FiAward,
  FiArrowUpRight,
  FiLayers,
  FiGlobe
} from 'react-icons/fi';
import api from '../../services/api';

export default function AdminAnalyticsPage() {
  // Channel filter: 'ALL' | 'ONLINE' | 'OFFLINE'
  const [channel, setChannel] = useState('ALL');

  // Date Filter state: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'
  const [filterType, setFilterType] = useState('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);

  // Quick preset calculation for dates
  const applyPresetFilter = (type) => {
    setFilterType(type);
    const end = new Date();
    let start = new Date();

    if (type === 'daily') {
      start.setHours(0, 0, 0, 0);
    } else if (type === 'weekly') {
      start.setDate(end.getDate() - 7);
    } else if (type === 'monthly') {
      start.setDate(end.getDate() - 30);
    } else if (type === 'yearly') {
      start.setFullYear(end.getFullYear() - 1);
    }

    if (type !== 'custom') {
      setStartDate(start.toISOString().split('T')[0]);
      setEndDate(end.toISOString().split('T')[0]);
    }
  };

  const fetchAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      params.channel = channel;

      if (filterType === 'custom') {
        if (startDate) params.start_date = startDate;
        if (endDate) params.end_date = endDate;
      } else {
        params.period = filterType;
        if (startDate) params.start_date = startDate;
        if (endDate) params.end_date = endDate;
      }

      const res = await api.get('/adminpanel/analytics/', { params });
      setData(res.data);
    } catch (err) {
      console.error('Failed to load analytics:', err);
      setError(err.response?.data?.detail || 'Failed to fetch analytics data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    applyPresetFilter('monthly');
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [filterType, startDate, endDate, channel]);

  const revenue = data?.total_revenue || 0;
  const orders = data?.total_orders || 0;
  const aov = data?.average_order_value || (orders ? revenue / orders : 0);

  // Channel breakdown metrics
  const breakdown = data?.channel_breakdown || {};
  const onlineSales = breakdown.online_sales || 0;
  const offlineSales = breakdown.offline_sales || 0;
  const allSales = breakdown.all_sales || (onlineSales + offlineSales) || 0;

  const onlinePercent = allSales > 0 ? ((onlineSales / allSales) * 100).toFixed(0) : 0;
  const offlinePercent = allSales > 0 ? ((offlineSales / allSales) * 100).toFixed(0) : 0;

  return (
    <div className="space-y-4 sm:space-y-6 font-poppins">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-500 uppercase tracking-widest block">
            Reports & Analytics
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">
            Sales & Business Intelligence
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="flex-1 sm:flex-none justify-center p-2.5 bg-white border border-gray-100 text-gray-700 hover:bg-gray-50 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <FiPrinter /> Print Report
          </button>
          <button 
            onClick={fetchAnalytics}
            className="flex-1 sm:flex-none justify-center p-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition cursor-pointer"
          >
            <FiRefreshCw className={loading ? 'animate-spin' : ''} /> Refresh Data
          </button>
        </div>
      </div>

      {/* SALES CHANNEL SORTING / FILTER TABS */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-50 pb-2.5">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">
              Store Channel View
            </span>
            <p className="text-xs font-bold text-gray-700">Sort metrics by sales stream</p>
          </div>

          <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setChannel('ALL')}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                channel === 'ALL'
                  ? 'bg-white text-gray-900 shadow-xs font-black'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              <FiLayers className={channel === 'ALL' ? 'text-emerald-600' : ''} />
              All Sales
            </button>
            <button
              type="button"
              onClick={() => setChannel('ONLINE')}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                channel === 'ONLINE'
                  ? 'bg-white text-blue-700 shadow-xs font-black'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              <FiGlobe className={channel === 'ONLINE' ? 'text-blue-600' : ''} />
              Online Store
            </button>
            <button
              type="button"
              onClick={() => setChannel('OFFLINE')}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                channel === 'OFFLINE'
                  ? 'bg-white text-emerald-700 shadow-xs font-black'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              <FiShoppingBag className={channel === 'OFFLINE' ? 'text-emerald-600' : ''} />
              Offline Store
            </button>
          </div>
        </div>

        {/* Channel Breakdown Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          {/* Total Omnichannel */}
          <div
            onClick={() => setChannel('ALL')}
            className={`p-3 rounded-xl border transition cursor-pointer ${
              channel === 'ALL'
                ? 'bg-emerald-50/60 border-emerald-300 ring-2 ring-emerald-500/20'
                : 'bg-gray-50/60 border-gray-100 hover:border-gray-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-gray-500">
              <span className="flex items-center gap-1.5">
                <FiLayers className="text-emerald-600" /> All Combined Sales
              </span>
              <span className="text-[10px] bg-white px-2 py-0.5 rounded-md border border-gray-200">
                {breakdown.all_orders || 0} orders
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black text-gray-900 font-mono">
                ₹{parseFloat(allSales).toFixed(2)}
              </span>
              <span className="text-[10px] font-bold text-emerald-600">100% Total</span>
            </div>
          </div>

          {/* Online Store */}
          <div
            onClick={() => setChannel('ONLINE')}
            className={`p-3 rounded-xl border transition cursor-pointer ${
              channel === 'ONLINE'
                ? 'bg-blue-50/60 border-blue-300 ring-2 ring-blue-500/20'
                : 'bg-gray-50/60 border-gray-100 hover:border-gray-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-gray-500">
              <span className="flex items-center gap-1.5">
                <FiGlobe className="text-blue-600" /> Online Store Orders
              </span>
              <span className="text-[10px] bg-white px-2 py-0.5 rounded-md border border-gray-200">
                {breakdown.online_orders || 0} orders
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black text-blue-700 font-mono">
                ₹{parseFloat(onlineSales).toFixed(2)}
              </span>
              <span className="text-[10px] font-bold text-blue-600">{onlinePercent}% share</span>
            </div>
          </div>

          {/* Offline Store */}
          <div
            onClick={() => setChannel('OFFLINE')}
            className={`p-3 rounded-xl border transition cursor-pointer ${
              channel === 'OFFLINE'
                ? 'bg-emerald-50/60 border-emerald-300 ring-2 ring-emerald-500/20'
                : 'bg-gray-50/60 border-gray-100 hover:border-gray-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-gray-500">
              <span className="flex items-center gap-1.5">
                <FiShoppingBag className="text-emerald-600" /> Offline Counter Bills
              </span>
              <span className="text-[10px] bg-white px-2 py-0.5 rounded-md border border-gray-200">
                {breakdown.offline_orders || 0} bills
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black text-emerald-700 font-mono">
                ₹{parseFloat(offlineSales).toFixed(2)}
              </span>
              <span className="text-[10px] font-bold text-emerald-600">{offlinePercent}% share</span>
            </div>
          </div>
        </div>

        {/* Visual Channel Share Bar */}
        {allSales > 0 && (
          <div className="pt-2">
            <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden flex">
              <div
                style={{ width: `${onlinePercent}%` }}
                className="bg-blue-500 transition-all duration-500"
                title={`Online Store: ${onlinePercent}%`}
              />
              <div
                style={{ width: `${offlinePercent}%` }}
                className="bg-emerald-500 transition-all duration-500"
                title={`Offline Store: ${offlinePercent}%`}
              />
            </div>
            <div className="flex justify-between text-[10px] text-gray-400 font-bold mt-1">
              <span className="flex items-center gap-1 text-blue-600">
                <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" /> Online: {onlinePercent}%
              </span>
              <span className="flex items-center gap-1 text-emerald-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Offline Store: {offlinePercent}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Date Filter Toolbar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col lg:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1 bg-gray-50 p-1.5 rounded-xl border border-gray-100 w-full lg:w-auto overflow-x-auto no-scrollbar">
          {['daily', 'weekly', 'monthly', 'yearly', 'custom'].map((type) => (
            <button
              key={type}
              onClick={() => applyPresetFilter(type)}
              className={`flex-1 lg:flex-none px-3 sm:px-4 py-2 rounded-lg text-xs font-extrabold capitalize transition cursor-pointer shrink-0 text-center ${
                filterType === type 
                  ? 'bg-emerald-500 text-white shadow-sm' 
                  : 'text-gray-500 hover:text-gray-800 hover:bg-white'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        {/* Date Pickers */}
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 w-full lg:w-auto justify-end">
          <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-100 w-full sm:w-auto justify-between sm:justify-start">
            <div className="flex items-center gap-1.5">
              <FiCalendar className="text-gray-400 text-xs shrink-0" />
              <span className="text-[10px] font-bold text-gray-400 uppercase">From:</span>
            </div>
            <input 
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setFilterType('custom');
              }}
              className="bg-transparent text-xs font-bold text-gray-800 outline-none cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-100 w-full sm:w-auto justify-between sm:justify-start">
            <div className="flex items-center gap-1.5">
              <FiCalendar className="text-gray-400 text-xs shrink-0" />
              <span className="text-[10px] font-bold text-gray-400 uppercase">To:</span>
            </div>
            <input 
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setFilterType('custom');
              }}
              className="bg-transparent text-xs font-bold text-gray-800 outline-none cursor-pointer"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold">
          {error}
        </div>
      )}

      {/* Main Overview Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        
        {/* Revenue */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">
              {channel === 'ONLINE' ? 'Online Revenue' : channel === 'OFFLINE' ? 'Offline Store Revenue' : 'Total Revenue'}
            </span>
            <div className="p-2 sm:p-2.5 rounded-xl text-emerald-600 bg-emerald-50 text-base sm:text-lg">
              <FiDollarSign />
            </div>
          </div>
          <h3 className="text-xl sm:text-2xl font-black text-gray-800 mt-2">
            ₹{parseFloat(revenue).toFixed(2)}
          </h3>
          <p className="text-[10px] text-emerald-600 font-bold mt-1 flex items-center gap-0.5">
            <FiArrowUpRight /> {channel === 'ALL' ? 'All Channels' : channel === 'ONLINE' ? 'Online Orders' : 'Store POS Bills'}
          </p>
        </div>

        {/* Total Orders */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">
              {channel === 'ONLINE' ? 'Online Orders' : channel === 'OFFLINE' ? 'Store Bills' : 'Total Orders'}
            </span>
            <div className="p-2 sm:p-2.5 rounded-xl text-blue-600 bg-blue-50 text-base sm:text-lg">
              <FiShoppingBag />
            </div>
          </div>
          <h3 className="text-xl sm:text-2xl font-black text-gray-800 mt-2">{orders}</h3>
          <p className="text-[10px] text-gray-400 font-bold mt-1">Processed in Period</p>
        </div>

        {/* Average Order Value (AOV) */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">Avg Value / Bill</span>
            <div className="p-2 sm:p-2.5 rounded-xl text-purple-600 bg-purple-50 text-base sm:text-lg">
              <FiTrendingUp />
            </div>
          </div>
          <h3 className="text-xl sm:text-2xl font-black text-gray-800 mt-2">₹{parseFloat(aov).toFixed(2)}</h3>
          <p className="text-[10px] text-gray-400 font-bold mt-1">Average Ticket Size</p>
        </div>

        {/* Customer Growth */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">New Customers</span>
            <div className="p-2 sm:p-2.5 rounded-xl text-amber-600 bg-amber-50 text-base sm:text-lg">
              <FiUsers />
            </div>
          </div>
          <h3 className="text-xl sm:text-2xl font-black text-gray-800 mt-2">{data?.new_customers || 0}</h3>
          <p className="text-[10px] text-gray-400 font-bold mt-1">Registered Users</p>
        </div>
      </div>

      {/* Analytics Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        
        {/* Order Status Breakdown */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-gray-50 pb-3">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wide flex items-center gap-2">
              <FiPieChart className="text-emerald-500 shrink-0" /> Fulfillment Metrics
            </h3>
            <span className="text-[10px] font-bold text-gray-400 uppercase">{channel}</span>
          </div>

          <div className="space-y-3">
            {/* Completed */}
            <div className="flex items-center justify-between bg-emerald-50/50 border border-emerald-100 p-3 sm:p-3.5 rounded-xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg text-sm shrink-0">
                  <FiCheckCircle />
                </div>
                <div>
                  <p className="text-xs font-black text-gray-800">Delivered / Completed</p>
                  <p className="text-[10px] text-gray-400">Successfully fulfilled</p>
                </div>
              </div>
              <span className="text-sm font-black text-emerald-700">{data?.completed_orders || 0}</span>
            </div>

            {/* In Progress */}
            <div className="flex items-center justify-between bg-amber-50/50 border border-amber-100 p-3 sm:p-3.5 rounded-xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-100 text-amber-600 rounded-lg text-sm shrink-0">
                  <FiClock />
                </div>
                <div>
                  <p className="text-xs font-black text-gray-800">In Progress / Pending</p>
                  <p className="text-[10px] text-gray-400">Processing or out for delivery</p>
                </div>
              </div>
              <span className="text-sm font-black text-amber-700">{data?.pending_orders || 0}</span>
            </div>

            {/* Cancelled */}
            <div className="flex items-center justify-between bg-rose-50/50 border border-rose-100 p-3 sm:p-3.5 rounded-xl">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-100 text-rose-600 rounded-lg text-sm shrink-0">
                  <FiXCircle />
                </div>
                <div>
                  <p className="text-xs font-black text-gray-800">Cancelled Orders</p>
                  <p className="text-[10px] text-gray-400">Order voided</p>
                </div>
              </div>
              <span className="text-sm font-black text-rose-700">{data?.cancelled_orders || 0}</span>
            </div>
          </div>
        </div>

        {/* Top Selling Products */}
        <div className="lg:col-span-2 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-gray-50 pb-3">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wide flex items-center gap-2">
              <FiAward className="text-amber-500 shrink-0" /> Top Performing Products
            </h3>
            <span className="text-[10px] font-bold text-gray-400 uppercase">
              {channel === 'ONLINE' ? 'Online Top 5' : channel === 'OFFLINE' ? 'Offline Store Top 5' : 'Omnichannel Top 5'}
            </span>
          </div>

          {/* Mobile Card List View (< sm) */}
          <div className="grid grid-cols-1 gap-2.5 sm:hidden">
            {data?.top_products && data.top_products.length > 0 ? (
              data.top_products.map((prod, idx) => (
                <div key={prod.id || idx} className="bg-gray-50/70 p-3 rounded-xl border border-gray-100 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-gray-400">#{idx + 1}</span>
                    <span className="text-xs font-mono font-bold text-emerald-600">
                      ₹{parseFloat(prod.total_sales || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-gray-800 truncate">{prod.name}</p>
                    <span className="bg-white px-2 py-0.5 rounded-md text-[10px] font-bold text-gray-600 border border-gray-200/60 shrink-0">
                      {prod.sold_count} sold
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-gray-400 text-xs font-bold">
                No sales data available for the selected channel and date range.
              </div>
            )}
          </div>

          {/* Desktop Table View (>= sm) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px]">
                <tr>
                  <th className="p-3">Rank</th>
                  <th className="p-3">Product Name</th>
                  <th className="p-3 text-center">Units Sold</th>
                  <th className="p-3 text-right">Total Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data?.top_products && data.top_products.length > 0 ? (
                  data.top_products.map((prod, idx) => (
                    <tr key={prod.id || idx} className="hover:bg-gray-50/50 transition">
                      <td className="p-3 font-bold text-gray-400">#{idx + 1}</td>
                      <td className="p-3 font-bold text-gray-800">{prod.name}</td>
                      <td className="p-3 text-center font-bold text-gray-700">
                        <span className="bg-gray-100 px-2 py-0.5 rounded-md text-[11px] font-mono">{prod.sold_count}</span>
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-emerald-600">
                        ₹{parseFloat(prod.total_sales || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" className="p-6 text-center text-gray-400 text-xs font-bold">
                      No sales data available for the selected channel and date range.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>

    </div>
  );
}
