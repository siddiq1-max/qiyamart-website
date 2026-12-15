import React, { useState, useEffect, useMemo } from 'react';
import { 
  FiLock, FiUnlock, FiSearch, FiX, FiUserCheck, FiUserX, 
  FiUsers, FiShoppingBag, FiPhone, FiMail, FiEye, 
  FiTruck, FiCheck, FiAlertCircle, FiClock
} from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError, showWarning } from '../../context/PopupContext';

export default function CustomerManagementPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL, ACTIVE, BLOCKED
  
  // Selected Customer Modal
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // Tab navigation
  const [activeTab, setActiveTab] = useState('CUSTOMERS'); // 'CUSTOMERS' | 'DELIVERY_APPLICANTS'

  // Delivery applicants state
  const [applicants, setApplicants] = useState([]);
  const [applicantsLoading, setApplicantsLoading] = useState(false);
  const [selectedApplicant, setSelectedApplicant] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(null); // agent id being actioned

  const fetchCustomers = async () => {
    try {
      setLoading(true);
      const res = await api.get('/accounts/admin-customers/');
      const customerData = Array.isArray(res.data) ? res.data : (res.data.results || []);
      setCustomers(customerData);
    } catch (err) { 
      console.error('Failed to fetch customers:', err); 
    } finally {
      setLoading(false);
    }
  };

  const fetchApplicants = async () => {
    setApplicantsLoading(true);
    try {
      const res = await api.get('/delivery/admin/applicants/');
      setApplicants(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to fetch delivery applicants:', err);
    } finally {
      setApplicantsLoading(false);
    }
  };

  useEffect(() => { 
    fetchCustomers();
    fetchApplicants();
  }, []);

  // Block / Unblock customer with optimistic UI update
  const toggleBlock = async (id, isActive) => {
    const action = isActive ? 'block' : 'unblock';
    const confirmed = await showConfirm({
      title: `${action} Customer?`,
      message: `Are you sure you want to ${action} this customer?`,
      confirmText: action,
      cancelText: 'Cancel',
      isDestructive: action.toLowerCase() === 'block',
    });
    if (!confirmed) return;

    try {
      // Optimistic update
      setCustomers((prev) =>
        prev.map((c) => (c.id === id ? { ...c, is_active: !isActive } : c))
      );

      await api.patch(`/accounts/admin-customers/${id}/`, { is_active: !isActive });
    } catch (err) { 
      alert('Failed to update user status'); 
      fetchCustomers(); // Rollback on error
    }
  };

  // Approve or Reject a delivery applicant
  const handleApplicantAction = async (agentId, action, reason = '') => {
    if (action === 'REJECT' && !reason.trim()) {
      alert('Please enter a rejection reason.');
      return;
    }
    const confirmed = await showConfirm({
      title: `${action} Applicant?`,
      message: `Are you sure you want to ${action.toLowerCase()} this applicant?`,
      confirmText: action,
      cancelText: 'Cancel',
      isDestructive: action.toLowerCase() === 'reject',
    });
    if (!confirmed) return;
    setActionLoading(agentId);
    try {
      await api.post(`/delivery/admin/applicants/${agentId}/approve/`, { action, reason });
      await fetchApplicants();
      setSelectedApplicant(null);
      setRejectReason('');
    } catch (err) {
      alert(err.response?.data?.detail || `Failed to ${action} applicant.`);
    } finally {
      setActionLoading(null);
    }
  };

  // Filtered list
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const name = c.first_name || c.username || '';
      const email = c.email || '';
      const phone = c.phone_number || '';

      const matchesSearch = 
        name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        phone.includes(searchTerm);

      const matchesStatus = 
        statusFilter === 'ALL' ? true :
        statusFilter === 'ACTIVE' ? c.is_active : !c.is_active;

      return matchesSearch && matchesStatus;
    });
  }, [customers, searchTerm, statusFilter]);

  // KPI Statistics
  const stats = useMemo(() => {
    return {
      total: customers.length,
      active: customers.filter(c => c.is_active).length,
      blocked: customers.filter(c => !c.is_active).length,
    };
  }, [customers]);

  return (
    <div className="font-poppins space-y-4 sm:space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs">
        <div>
          <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-500 uppercase tracking-widest block">User Operations</span>
          <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">Customer Management</h1>
          <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5 font-medium">Manage customer accounts and delivery partner applications.</p>
        </div>
        {/* Tab Switcher */}
        <div className="flex bg-gray-50 p-1 rounded-xl border border-gray-200 gap-1 w-full sm:w-auto">
          <button
            onClick={() => setActiveTab('CUSTOMERS')}
            className={`flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'CUSTOMERS' ? 'bg-white text-emerald-600 shadow-xs' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            <FiUsers className="text-sm shrink-0" /> Customers
          </button>
          <button
            onClick={() => setActiveTab('DELIVERY_APPLICANTS')}
            className={`flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition relative cursor-pointer ${
              activeTab === 'DELIVERY_APPLICANTS' ? 'bg-white text-emerald-600 shadow-xs' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            <FiTruck className="text-sm shrink-0" /> Delivery Applicants
            {applicants.filter(a => !a.is_approved && !a.rejection_reason).length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white text-[9px] font-black rounded-full flex items-center justify-center">
                {applicants.filter(a => !a.is_approved && !a.rejection_reason).length}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'CUSTOMERS' && (<>
      {/* KPI Stats Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl text-lg shrink-0"><FiUsers /></div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Total Customers</p>
            <p className="text-lg font-black text-gray-800">{stats.total}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl text-lg shrink-0"><FiUserCheck /></div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Active Accounts</p>
            <p className="text-lg font-black text-emerald-600">{stats.active}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl text-lg shrink-0"><FiUserX /></div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Blocked Accounts</p>
            <p className="text-lg font-black text-rose-600">{stats.blocked}</p>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
        <div className="relative w-full md:w-80">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 shrink-0" />
          <input
            type="text"
            placeholder="Search by name, phone, or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500 transition"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600 cursor-pointer">
              <FiX />
            </button>
          )}
        </div>

        <div className="flex bg-gray-50 p-1 rounded-xl border border-gray-200">
          {['ALL', 'ACTIVE', 'BLOCKED'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`flex-1 md:flex-none px-3 py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer text-center ${
                statusFilter === status 
                  ? 'bg-white text-emerald-600 shadow-xs' 
                  : 'text-gray-400 hover:text-gray-700'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Customer Mobile Cards & Desktop Table */}
      {loading ? (
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-xs text-center text-xs font-semibold text-gray-400">Loading customers...</div>
      ) : filteredCustomers.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-xs text-center text-xs text-gray-400 font-medium">No customer records found.</div>
      ) : (
        <>
          {/* Mobile Card Layout (< sm) */}
          <div className="grid grid-cols-1 gap-3 sm:hidden">
            {filteredCustomers.map((c) => {
              const displayName = c.first_name 
                ? `${c.first_name} ${c.last_name || ''}`.trim() 
                : c.username || 'Customer';

              return (
                <div key={c.id} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center font-black uppercase shrink-0">
                        {displayName.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-gray-800 text-xs truncate">{displayName}</p>
                        <p className="text-[10px] text-gray-400">ID: {String(c.id).slice(0, 8)}...</p>
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                      c.is_active ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                    }`}>
                      {c.is_active ? 'Active' : 'Blocked'}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-gray-50 space-y-1 text-xs">
                    {c.phone_number && (
                      <p className="text-gray-700 font-medium flex items-center gap-1.5 truncate">
                        <FiPhone className="text-emerald-500 text-[10px] shrink-0" /> {c.phone_number}
                      </p>
                    )}
                    <p className="text-gray-400 text-[11px] flex items-center gap-1.5 truncate">
                      <FiMail className="text-gray-400 text-[10px] shrink-0" /> {c.email || 'No email registered'}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-gray-50 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 bg-gray-50 px-2.5 py-1 rounded-lg text-gray-700 font-bold text-[11px] border border-gray-100">
                      <FiShoppingBag className="text-emerald-500" />
                      {c.orders_count ?? c.total_orders ?? 0} orders
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setSelectedCustomer(c)}
                        title="View Profile Details"
                        className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                      >
                        <FiEye className="text-sm" />
                      </button>
                      <button 
                        onClick={() => toggleBlock(c.id, c.is_active)} 
                        title={c.is_active ? 'Block Account' : 'Unblock Account'}
                        className={`p-2 rounded-lg transition cursor-pointer ${
                          c.is_active 
                            ? 'bg-rose-50 text-rose-600 hover:bg-rose-100' 
                            : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                        }`}
                      >
                        {c.is_active ? <FiLock className="text-sm" /> : <FiUnlock className="text-sm" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View (>= sm) */}
          <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px] tracking-wider">
                    <th className="p-4">Customer</th>
                    <th className="p-4">Contact Information</th>
                    <th className="p-4">Orders</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredCustomers.map((c) => {
                    const displayName = c.first_name 
                      ? `${c.first_name} ${c.last_name || ''}`.trim() 
                      : c.username || 'Customer';

                    return (
                      <tr key={c.id} className="hover:bg-gray-50/50 transition">
                        {/* Name & Avatar */}
                        <td className="p-4 font-bold text-gray-800 flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center font-black uppercase shrink-0">
                            {displayName.charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-gray-800">{displayName}</p>
                            <p className="text-[10px] text-gray-400 font-normal">ID: {String(c.id).slice(0, 8)}...</p>
                          </div>
                        </td>

                        {/* Phone & Email */}
                        <td className="p-4">
                          <div className="space-y-0.5">
                            {c.phone_number && (
                              <p className="text-gray-700 font-medium flex items-center gap-1">
                                <FiPhone className="text-emerald-500 text-[10px]" /> {c.phone_number}
                              </p>
                            )}
                            <p className="text-gray-400 text-[11px] flex items-center gap-1">
                              <FiMail className="text-gray-400 text-[10px]" /> {c.email || 'No email registered'}
                            </p>
                          </div>
                        </td>

                        {/* Orders Count */}
                        <td className="p-4">
                          <span className="inline-flex items-center gap-1 bg-gray-50 px-2.5 py-1 rounded-lg text-gray-700 font-bold border border-gray-100">
                            <FiShoppingBag className="text-emerald-500" />
                            {c.orders_count ?? c.total_orders ?? 0} orders
                          </span>
                        </td>

                        {/* Account Status */}
                        <td className="p-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            c.is_active ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                          }`}>
                            {c.is_active ? 'Active' : 'Blocked'}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="p-4 text-right space-x-1">
                          <button
                            onClick={() => setSelectedCustomer(c)}
                            title="View Profile Details"
                            className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          >
                            <FiEye className="text-sm" />
                          </button>
                          <button 
                            onClick={() => toggleBlock(c.id, c.is_active)} 
                            title={c.is_active ? 'Block Account' : 'Unblock Account'}
                            className={`p-2 rounded-lg transition cursor-pointer ${
                              c.is_active 
                                ? 'bg-rose-50 text-rose-600 hover:bg-rose-100' 
                                : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                            }`}
                          >
                            {c.is_active ? <FiLock className="text-sm" /> : <FiUnlock className="text-sm" />}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      </>)}

      {/* ── DELIVERY APPLICANTS TAB ── */}
      {activeTab === 'DELIVERY_APPLICANTS' && (
        <div className="space-y-4">
          {/* Applicant Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3">
              <div className="p-3 bg-amber-50 text-amber-600 rounded-xl shrink-0"><FiClock /></div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Pending</p>
                <p className="text-lg font-black text-amber-600">{applicants.filter(a => !a.is_approved && !a.rejection_reason).length}</p>
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl shrink-0"><FiCheck /></div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Approved</p>
                <p className="text-lg font-black text-emerald-600">{applicants.filter(a => a.is_approved).length}</p>
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-3">
              <div className="p-3 bg-rose-50 text-rose-600 rounded-xl shrink-0"><FiAlertCircle /></div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Rejected</p>
                <p className="text-lg font-black text-rose-600">{applicants.filter(a => a.rejection_reason).length}</p>
              </div>
            </div>
          </div>

          {/* Applicants Mobile Cards & Desktop Table */}
          {applicantsLoading ? (
            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-xs text-center text-xs font-semibold text-gray-400">Loading applicants...</div>
          ) : applicants.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-xs text-center text-xs text-gray-400 font-medium">No delivery applicants yet.</div>
          ) : (
            <>
              {/* Mobile Card Layout (< sm) */}
              <div className="grid grid-cols-1 gap-3 sm:hidden">
                {applicants.map((agent) => {
                  const isApproved = agent.is_approved;
                  const isRejected = !!agent.rejection_reason;
                  return (
                    <div key={agent.id} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center font-black uppercase shrink-0">
                            {(agent.full_name || 'A').charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-gray-800 text-xs truncate">{agent.full_name || 'Unknown'}</p>
                            <p className="text-[10px] text-gray-400">{agent.city || 'No city'}</p>
                          </div>
                        </div>
                        <div>
                          {isApproved ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-600 flex items-center gap-1 shrink-0">
                              <FiCheck className="text-xs" /> Approved
                            </span>
                          ) : isRejected ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-600 flex items-center gap-1 shrink-0">
                              <FiAlertCircle className="text-xs" /> Rejected
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-600 flex items-center gap-1 shrink-0">
                              <FiClock className="text-xs" /> Pending
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-gray-50 flex items-center justify-between text-xs">
                        <div>
                          <p className="text-gray-700 font-medium flex items-center gap-1">
                            <FiPhone className="text-emerald-500 text-[10px]" /> {agent.phone_number}
                          </p>
                          <p className="text-[10px] text-gray-400 mt-0.5">{agent.user?.phone_number || ''}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-gray-800">{agent.vehicle_type}</p>
                          <p className="text-[10px] text-gray-400 font-mono">{agent.vehicle_number}</p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-gray-50 flex items-center justify-end gap-1">
                        <button
                          onClick={() => setSelectedApplicant(agent)}
                          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          title="View Full Details"
                        >
                          <FiEye className="text-sm" />
                        </button>

                        {!isApproved && (
                          <button
                            onClick={() => handleApplicantAction(agent.id, 'APPROVE')}
                            disabled={actionLoading === agent.id}
                            className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition disabled:opacity-50 cursor-pointer"
                            title="Approve Agent"
                          >
                            <FiCheck className="text-sm" />
                          </button>
                        )}

                        {!isRejected && (
                          <button
                            onClick={() => { 
                              setSelectedApplicant({ ...agent, showReject: true }); 
                              setRejectReason(''); 
                            }}
                            disabled={actionLoading === agent.id}
                            className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition disabled:opacity-50 cursor-pointer"
                            title={isApproved ? "Revoke Approval & Reject" : "Reject Agent"}
                          >
                            <FiX className="text-sm" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View (>= sm) */}
              <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px] tracking-wider">
                        <th className="p-4">Applicant</th>
                        <th className="p-4">Contact</th>
                        <th className="p-4">Vehicle</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {applicants.map((agent) => {
                        const isApproved = agent.is_approved;
                        const isRejected = !!agent.rejection_reason;
                        return (
                          <tr key={agent.id} className="hover:bg-gray-50/50 transition">
                            <td className="p-4">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center font-black uppercase shrink-0">
                                  {(agent.full_name || 'A').charAt(0)}
                                </div>
                                <div>
                                  <p className="font-bold text-gray-800">{agent.full_name || 'Unknown'}</p>
                                  <p className="text-[10px] text-gray-400">{agent.city || 'No city'}</p>
                                </div>
                              </div>
                            </td>
                            <td className="p-4">
                              <p className="text-gray-700 font-medium flex items-center gap-1">
                                <FiPhone className="text-emerald-500 text-[10px]" /> {agent.phone_number}
                              </p>
                              <p className="text-[10px] text-gray-400 mt-0.5">{agent.user?.phone_number || ''}</p>
                            </td>
                            <td className="p-4">
                              <p className="font-bold text-gray-800">{agent.vehicle_type}</p>
                              <p className="text-[10px] text-gray-400 font-mono">{agent.vehicle_number}</p>
                            </td>
                            <td className="p-4">
                              {isApproved ? (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-600 flex items-center gap-1 w-fit">
                                  <FiCheck className="text-xs" /> Approved
                                </span>
                              ) : isRejected ? (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-600 flex items-center gap-1 w-fit">
                                  <FiAlertCircle className="text-xs" /> Rejected
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-600 flex items-center gap-1 w-fit">
                                  <FiClock className="text-xs" /> Pending
                                </span>
                              )}
                            </td>
                            <td className="p-4 text-right space-x-1">
                              <button
                                onClick={() => setSelectedApplicant(agent)}
                                className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                                title="View Full Details"
                              >
                                <FiEye className="text-sm" />
                              </button>

                              {!isApproved && (
                                <button
                                  onClick={() => handleApplicantAction(agent.id, 'APPROVE')}
                                  disabled={actionLoading === agent.id}
                                  className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition disabled:opacity-50 cursor-pointer"
                                  title="Approve Agent"
                                >
                                  <FiCheck className="text-sm" />
                                </button>
                              )}

                              {!isRejected && (
                                <button
                                  onClick={() => { 
                                    setSelectedApplicant({ ...agent, showReject: true }); 
                                    setRejectReason(''); 
                                  }}
                                  disabled={actionLoading === agent.id}
                                  className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition disabled:opacity-50 cursor-pointer"
                                  title={isApproved ? "Revoke Approval & Reject" : "Reject Agent"}
                                >
                                  <FiX className="text-sm" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Delivery Applicant Detail / Reject Modal */}
      {selectedApplicant && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-800 flex items-center gap-2">
                <FiTruck className="text-emerald-500 shrink-0" /> Delivery Agent Application
              </h3>
              <button onClick={() => { setSelectedApplicant(null); setRejectReason(''); }} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-50 cursor-pointer">
                <FiX />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Profile */}
              <div className="flex items-center gap-3 p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center text-xl font-black shrink-0">
                  {(selectedApplicant.full_name || 'A').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-gray-800 text-sm truncate">{selectedApplicant.full_name}</h4>
                  <p className="text-[10px] text-emerald-600 font-bold">{selectedApplicant.city}</p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-2">
                <p><strong>Phone:</strong> {selectedApplicant.phone_number}</p>
                <p><strong>Emergency Contact:</strong> {selectedApplicant.emergency_contact || 'N/A'}</p>
                <p><strong>License No:</strong> <span className="font-mono">{selectedApplicant.driving_license_number}</span></p>
                <p><strong>Vehicle Type:</strong> {selectedApplicant.vehicle_type}</p>
                <p><strong>Vehicle No:</strong> <span className="font-mono">{selectedApplicant.vehicle_number}</span></p>
                {selectedApplicant.rejection_reason && (
                  <p className="text-rose-600 bg-rose-50 p-2 rounded-xl border border-rose-100">
                    <strong>Rejection Reason:</strong> {selectedApplicant.rejection_reason}
                  </p>
                )}
              </div>

              {/* Rejection reason textarea drawer */}
              {selectedApplicant.showReject && (
                <div className="space-y-2 animate-fadeIn">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Rejection Reason <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Enter reason for rejecting this agent (e.g. Invalid license, failed background check)..."
                    rows={3}
                    autoFocus
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-rose-400 resize-none font-medium"
                  />
                  {!rejectReason.trim() && (
                    <p className="text-[10px] text-rose-500 font-bold">Please state a reason before confirming rejection.</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-1">
              {/* Approve Option (If not already approved) */}
              {!selectedApplicant.is_approved && (
                <button
                  onClick={() => handleApplicantAction(selectedApplicant.id, 'APPROVE')}
                  disabled={actionLoading === selectedApplicant.id}
                  className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                >
                  <FiCheck /> Approve Agent
                </button>
              )}

              {/* Reject Options */}
              {!selectedApplicant.rejection_reason && (
                selectedApplicant.showReject ? (
                  <button
                    onClick={() => handleApplicantAction(selectedApplicant.id, 'REJECT', rejectReason)}
                    disabled={actionLoading === selectedApplicant.id || !rejectReason.trim()}
                    className="flex-1 py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <FiX /> {actionLoading === selectedApplicant.id ? 'Rejecting...' : 'Confirm Reject'}
                  </button>
                ) : (
                  <button
                    onClick={() => setSelectedApplicant(prev => ({ ...prev, showReject: true }))}
                    className="flex-1 py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <FiX /> {selectedApplicant.is_approved ? 'Revoke & Reject' : 'Reject'}
                  </button>
                )
              )}

              <button onClick={() => { setSelectedApplicant(null); setRejectReason(''); }} className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Details Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-800">Customer Profile</h3>
              <button 
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-50 cursor-pointer"
              >
                <FiX />
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3 p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center text-xl font-black shrink-0">
                  {(selectedCustomer.first_name || selectedCustomer.username || 'C').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-gray-800 text-sm truncate">
                    {selectedCustomer.first_name ? `${selectedCustomer.first_name} ${selectedCustomer.last_name || ''}` : selectedCustomer.username}
                  </h4>
                  <p className="text-xs text-emerald-600 font-bold capitalize">Role: {selectedCustomer.role || 'Customer'}</p>
                </div>
              </div>

              <div className="space-y-2 text-xs bg-gray-50 p-4 rounded-2xl border border-gray-100">
                <p className="text-gray-500"><strong>Phone:</strong> {selectedCustomer.phone_number || 'N/A'}</p>
                <p className="text-gray-500"><strong>Email:</strong> {selectedCustomer.email || 'N/A'}</p>
                <p className="text-gray-500"><strong>Verified Account:</strong> {selectedCustomer.is_verified ? 'Yes' : 'No'}</p>
                <p className="text-gray-500"><strong>Account Status:</strong> {selectedCustomer.is_active ? 'Active' : 'Blocked'}</p>
              </div>
            </div>

            <button
              onClick={() => setSelectedCustomer(null)}
              className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}