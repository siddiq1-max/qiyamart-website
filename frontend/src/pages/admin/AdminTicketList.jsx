import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiLifeBuoy, FiClock, FiSearch, FiMessageSquare, FiAlertCircle, FiImage } from 'react-icons/fi';
import api from '../../services/api';

export default function AdminTicketList() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchTickets = async (statusFilter = activeTab) => {
    try {
      setLoading(true);
      const params = statusFilter !== 'ALL' ? { status: statusFilter } : {};
      const res = await api.get('/support/admin/tickets/', { params });
      setTickets(res.data.results || res.data || []);
    } catch (err) {
      console.error('Failed to load admin support tickets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets(activeTab);
  }, [activeTab]);

  const filteredTickets = tickets.filter((t) => {
    const q = searchQuery.toLowerCase();
    return (
      t.ticket_number?.toLowerCase().includes(q) ||
      t.customer_name?.toLowerCase().includes(q) ||
      t.title?.toLowerCase().includes(q) ||
      t.issue_type?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 sm:space-y-6 font-poppins">
      {/* Title & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight flex items-center gap-2">
            <FiLifeBuoy className="text-emerald-500 shrink-0" /> Support Tickets
          </h1>
          <p className="text-[11px] sm:text-xs text-gray-400 font-medium mt-0.5">
            Manage customer inquiries, process wallet refunds, and resolve issues
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex bg-gray-100 p-1 rounded-2xl border border-gray-200/60 overflow-x-auto no-scrollbar max-w-full">
          {['ALL', 'OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 sm:py-2 rounded-xl text-[10px] font-extrabold uppercase tracking-wider transition cursor-pointer shrink-0 ${
                activeTab === tab
                  ? 'bg-white text-emerald-600 shadow-xs'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              {tab.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Search Input */}
      <div className="relative w-full sm:max-w-md">
        <input
          type="text"
          placeholder="Search by Ticket #, Customer, or Issue..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 sm:py-3 bg-white border border-gray-200/80 rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 shadow-xs"
        />
        <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
      </div>

      {/* List Container */}
      {loading ? (
        <div className="text-center py-12 text-xs font-bold text-gray-400">Loading support tickets...</div>
      ) : filteredTickets.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl sm:rounded-3xl border border-gray-100 text-center text-xs text-gray-400 font-bold">
          No support tickets found.
        </div>
      ) : (
        <>
          {/* Mobile Card View (< md) */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredTickets.map((t) => (
              <div key={t.id} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="font-mono font-black text-gray-800 text-xs">#{t.ticket_number}</span>
                    <h3 className="font-bold text-gray-800 text-xs mt-0.5">{t.title}</h3>
                    <p className="text-[10px] text-gray-400 font-medium">{t.customer_name || 'Customer'} • {t.issue_type}</p>
                    {t.attachments && t.attachments.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-md mt-1">
                        <FiImage className="shrink-0" /> {t.attachments.length} Proof{t.attachments.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                  <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase shrink-0 ${
                    t.priority === 'URGENT' ? 'bg-rose-100 text-rose-700' :
                    t.priority === 'HIGH' ? 'bg-amber-100 text-amber-700' :
                    'bg-gray-100 text-gray-600'
                  }`}>
                    {t.priority}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-gray-50 text-xs">
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${
                    t.status === 'RESOLVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                    t.status === 'OPEN' ? 'bg-blue-50 text-blue-700 border-blue-100' :
                    'bg-amber-50 text-amber-700 border-amber-100'
                  }`}>
                    {t.status.replace(/_/g, ' ')}
                  </span>
                  <span className="font-mono font-bold text-emerald-600 text-[11px]">
                    Refund: ₹{parseFloat(t.refund_amount || 0).toFixed(2)}
                  </span>
                </div>

                <button
                  onClick={() => navigate(`/admin/support/${t.id}`)}
                  className="w-full py-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <FiMessageSquare /> View & Reply
                </button>
              </div>
            ))}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block bg-white rounded-3xl border border-gray-100 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-gray-50/50 text-gray-400 font-extrabold uppercase text-[10px] border-b border-gray-100">
                    <th className="p-4">Ticket #</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Issue Category</th>
                    <th className="p-4">Priority</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Refunded</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredTickets.map((t) => (
                    <tr key={t.id} className="hover:bg-gray-50/60 transition">
                      <td className="p-4 font-mono font-black text-gray-800">#{t.ticket_number}</td>
                      <td className="p-4 font-bold text-gray-800">{t.customer_name || 'Customer'}</td>
                      <td className="p-4 font-medium text-gray-600">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-gray-800">{t.title}</span>
                            {t.attachments && t.attachments.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-md">
                                <FiImage className="shrink-0" /> {t.attachments.length}
                              </span>
                            )}
                          </div>
                          <span className="block text-[10px] text-gray-400">{t.issue_type}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                          t.priority === 'URGENT' ? 'bg-rose-100 text-rose-700' :
                          t.priority === 'HIGH' ? 'bg-amber-100 text-amber-700' :
                          'bg-gray-100 text-gray-600'
                        }`}>
                          {t.priority}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                          t.status === 'RESOLVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                          t.status === 'OPEN' ? 'bg-blue-50 text-blue-700 border-blue-100' :
                          'bg-amber-50 text-amber-700 border-amber-100'
                        }`}>
                          {t.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="p-4 font-mono font-bold text-emerald-600">
                        ₹{parseFloat(t.refund_amount || 0).toFixed(2)}
                      </td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => navigate(`/admin/support/${t.id}`)}
                          className="px-3 py-1.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ml-auto"
                        >
                          <FiMessageSquare /> View & Reply
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
