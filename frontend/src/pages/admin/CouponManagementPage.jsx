import React, { useState, useEffect } from 'react';
import { FiPlus, FiEdit2, FiTrash2, FiTag, FiCheckCircle, FiAlertCircle, FiX, FiPercent, FiDollarSign, FiEye, FiEyeOff } from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';

export default function CouponManagementPage() {
  const [coupons, setCoupons] = useState([]);
  const [code, setCode] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [isActive, setIsActive] = useState(true);
  const [discountType, setDiscountType] = useState('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('');
  const [showInCart, setShowInCart] = useState(true);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState(null);

  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchCoupons = async () => {
    try {
      setLoading(true);
      const res = await api.get('/discounts/coupons/');
      setCoupons(res.data.results || res.data || []);
    } catch (err) {
      console.error('Failed to load coupons:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, []);

  const startEdit = (coupon) => {
    const isFlat = coupon.discount_type === 'FLAT' || Number(coupon.discount_amount) > 0;
    setEditingId(coupon.id);
    setCode(coupon.code || '');
    setDiscountType(isFlat ? 'FLAT' : 'PERCENTAGE');
    setDiscountValue(String(isFlat ? (coupon.discount_amount ?? 0) : (coupon.discount_percentage ?? 0)));
    setShowInCart(coupon.show_in_cart !== false);
    setIsActive(coupon.is_active !== false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setCode('');
    setDiscountType('PERCENTAGE');
    setDiscountValue('');
    setShowInCart(true);
    setIsActive(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!code.trim() || !discountValue) return;
    const value = Number(discountValue);
    if (!Number.isFinite(value) || value <= 0 || (discountType === 'PERCENTAGE' && value > 100)) {
      showNotification('error', 'Enter a valid discount (percentage must be between 1 and 100).');
      return;
    }

    setSubmitting(true);
    setNotification(null);
    const numericValue = parseFloat(discountValue);

    const payload = {
      code: code.trim().toUpperCase(),
      discount_type: discountType,
      discount_percentage: discountType === 'PERCENTAGE' ? numericValue : 0,
      discount_amount: discountType === 'FLAT' ? numericValue : 0,
      is_active: isActive,
      show_in_cart: showInCart
    };

    try {
      if (editingId !== null) {
        await api.patch(`/discounts/coupons/${editingId}/`, payload);
      } else {
        await api.post('/discounts/coupons/', payload);
      }
      showNotification('success', `Coupon '${payload.code}' ${editingId !== null ? 'updated' : 'created'} successfully!`);
      cancelEdit();
      fetchCoupons();
    } catch (err) {
      console.error('Failed to create coupon:', err.response?.data);
      showNotification('error', err.response?.data?.detail || JSON.stringify(err.response?.data || 'Failed to save coupon.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleShowInCart = async (coupon) => {
    try {
      const updatedValue = !coupon.show_in_cart;
      
      const payload = {
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_percentage: coupon.discount_percentage,
        discount_amount: coupon.discount_amount,
        is_active: coupon.is_active,
        show_in_cart: updatedValue
      };

      await api.patch(`/discounts/coupons/${coupon.id}/`, { show_in_cart: updatedValue });

      setCoupons((prev) =>
        prev.map((c) => (c.id === coupon.id ? { ...c, show_in_cart: updatedValue } : c))
      );
      showNotification('success', `Visibility for '${coupon.code}' updated!`);
    } catch (err) {
      console.error('Failed to update visibility:', err.response?.data);
      showNotification('error', 'Failed to update visibility.');
    }
  };

  const handleDelete = async (id, couponCode) => {
    const confirmed = await showConfirm({
      title: 'Delete Coupon?',
      message: `Are you sure you want to delete coupon '${couponCode}'?`,
      confirmText: 'Delete Coupon',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;
    try {
      await api.delete(`/discounts/coupons/${id}/`);
      setCoupons((prev) => prev.filter((c) => c.id !== id));
      showNotification('success', 'Coupon deleted successfully!');
    } catch (err) {
      showNotification('error', 'Failed to delete coupon.');
    }
  };

  return (
    <div className="font-poppins space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs">
        <div>
          <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-500 uppercase tracking-widest block">Promotions</span>
          <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">Coupon Management</h1>
          <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5 font-medium">Create and manage coupon codes for store checkout.</p>
        </div>
      </div>

      {/* Toast Notification */}
      {notification && (
        <div className={`p-3 sm:p-4 rounded-2xl border flex items-center justify-between transition-all ${
          notification.type === 'success' 
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700' 
            : 'bg-rose-50 border-rose-200 text-rose-700'
        }`}>
          <div className="flex items-center gap-2.5 text-xs font-bold">
            {notification.type === 'success' ? <FiCheckCircle className="text-base shrink-0" /> : <FiAlertCircle className="text-base shrink-0" />}
            <span>{notification.message}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-xs opacity-60 hover:opacity-100 cursor-pointer">
            <FiX />
          </button>
        </div>
      )}

      {/* Add Coupon Form */}
      <form onSubmit={handleCreate} className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-end">
        {editingId !== null && <div className="w-full md:w-auto text-xs font-bold text-emerald-700">Editing coupon</div>}
        {/* Code Input */}
        <div className="w-full md:flex-1">
          <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Coupon Code</label>
          <div className="relative">
            <FiTag className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 shrink-0" />
            <input 
              type="text" 
              placeholder="e.g. SECRET50 or SAVE20" 
              value={code} 
              onChange={(e) => setCode(e.target.value.toUpperCase())} 
              required 
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold uppercase focus:outline-none focus:border-emerald-500 transition" 
            />
          </div>
        </div>

        {/* Type Selector & Value Input Grid on Mobile */}
        <div className="grid grid-cols-2 md:flex gap-3 w-full md:w-auto">
          {/* Type Selector */}
          <div className="w-full md:w-36">
            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Type</label>
            <select
              value={discountType}
              onChange={(e) => {
                setDiscountType(e.target.value);
                setDiscountValue('');
              }}
              className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:border-emerald-500 cursor-pointer transition"
            >
              <option value="PERCENTAGE">% Percentage</option>
              <option value="FLAT">₹ Cash Flat</option>
            </select>
          </div>

          {/* Value Input */}
          <div className="w-full md:w-32">
            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">
              {discountType === 'PERCENTAGE' ? 'Discount %' : 'Amount (₹)'}
            </label>
            <input 
              type="number" 
              placeholder={discountType === 'PERCENTAGE' ? '20' : '100'} 
              min="1" 
              max={discountType === 'PERCENTAGE' ? '100' : undefined}
              value={discountValue} 
              onChange={(e) => setDiscountValue(e.target.value)} 
              required 
              className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold focus:outline-none focus:border-emerald-500 transition" 
            />
          </div>
        </div>

        {/* Checkbox for Listing in Cart Drawer */}
        <div className="flex items-center gap-2 py-1 md:py-0 md:mb-3 shrink-0">
          <label className="relative flex items-center cursor-pointer gap-2">
            <input 
              type="checkbox" 
              checked={showInCart}
              onChange={(e) => setShowInCart(e.target.checked)}
              className="w-4 h-4 text-emerald-500 accent-emerald-500 rounded border-gray-300 focus:ring-emerald-400 cursor-pointer shrink-0"
            />
            <span className="text-xs font-bold text-gray-700 select-none">List in Cart?</span>
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-gray-700 md:mb-3 shrink-0">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-emerald-500" /> Active
        </label>
        {editingId !== null && (
          <button type="button" onClick={cancelEdit} disabled={submitting} className="px-4 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold">Cancel Edit</button>
        )}
        {/* Submit Button */}
        <button 
          type="submit" 
          disabled={submitting}
          className="w-full md:w-auto bg-emerald-500 hover:bg-emerald-600 text-white px-6 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 shrink-0 cursor-pointer"
        >
          {editingId === null ? <FiPlus className="text-sm shrink-0" /> : <FiEdit2 className="text-sm shrink-0" />} {submitting ? 'Saving...' : editingId === null ? 'Add Coupon' : 'Save Changes'}
        </button>
      </form>

      {/* Coupons Display */}
      {loading ? (
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-xs text-center text-xs font-semibold text-gray-400">Loading coupons...</div>
      ) : coupons.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-xs text-center text-xs text-gray-400 font-medium">No coupons created yet.</div>
      ) : (
        <>
          {/* Mobile Card Layout (< sm) */}
          <div className="grid grid-cols-1 gap-3 sm:hidden">
            {coupons.map((c) => {
              const isFlat = c.discount_type === 'FLAT' || c.discount_amount > 0;
              const isListed = c.show_in_cart !== false;

              return (
                <div key={c.id} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100 text-xs">
                      {c.code}
                    </span>
                    <div className="flex gap-2">
                    <button type="button" onClick={() => startEdit(c)} title="Edit Coupon" className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer shrink-0"><FiEdit2 /></button>
                    <button 
                      onClick={() => handleDelete(c.id, c.code)} 
                      title="Delete Coupon"
                      className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer shrink-0"
                    >
                      <FiTrash2 />
                    </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-gray-50 text-xs">
                    <div>
                      {isFlat ? (
                        <span className="inline-flex items-center gap-1 text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded text-[11px]">
                          <FiDollarSign className="text-xs" /> Cash Discount
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded text-[11px]">
                          <FiPercent className="text-xs" /> Percentage
                        </span>
                      )}
                    </div>
                    <span className="font-extrabold text-gray-800 text-sm">
                      {isFlat 
                        ? `₹${parseFloat(c.discount_amount || c.discount_value || 0).toFixed(2)} OFF` 
                        : `${parseFloat(c.discount_percentage || c.discount || 0)}% OFF`}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-gray-50 flex items-center justify-between text-xs">
                    <span className="text-[11px] font-bold text-gray-400 uppercase">Cart Visibility</span>
                    <button
                      onClick={() => handleToggleShowInCart(c)}
                      title={isListed ? "Visible in Cart Drawer" : "Hidden (Manual entry only)"}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                        isListed 
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                          : 'bg-gray-100 text-gray-500 border border-gray-200'
                      }`}
                    >
                      {isListed ? <FiEye /> : <FiEyeOff />}
                      {isListed ? 'Listed' : 'Hidden'}
                    </button>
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
                    <th className="p-4">Coupon Code</th>
                    <th className="p-4">Type</th>
                    <th className="p-4">Discount</th>
                    <th className="p-4 text-center">Visible in Cart?</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {coupons.map((c) => {
                    const isFlat = c.discount_type === 'FLAT' || c.discount_amount > 0;
                    const isListed = c.show_in_cart !== false;

                    return (
                      <tr key={c.id} className="hover:bg-gray-50/50 transition">
                        <td className="p-4">
                          <span className="font-mono font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                            {c.code}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-gray-500">
                          {isFlat ? (
                            <span className="inline-flex items-center gap-1 text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded">
                              <FiDollarSign className="text-xs" /> Cash Discount
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded">
                              <FiPercent className="text-xs" /> Percentage
                            </span>
                          )}
                        </td>
                        <td className="p-4 font-extrabold text-gray-800 text-sm">
                          {isFlat 
                            ? `₹${parseFloat(c.discount_amount || c.discount_value || 0).toFixed(2)} OFF` 
                            : `${parseFloat(c.discount_percentage || c.discount || 0)}% OFF`}
                        </td>
                        <td className="p-4 text-center">
                          <button
                            onClick={() => handleToggleShowInCart(c)}
                            title={isListed ? "Visible in Cart Drawer" : "Hidden (Manual entry only)"}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                              isListed 
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                : 'bg-gray-100 text-gray-500 border border-gray-200'
                            }`}
                          >
                            {isListed ? <FiEye /> : <FiEyeOff />}
                            {isListed ? 'Listed' : 'Hidden'}
                          </button>
                        </td>
                        <td className="p-4 text-right">
                          <button type="button" onClick={() => startEdit(c)} title="Edit Coupon" className="p-2 mr-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"><FiEdit2 /></button>
                          <button 
                            onClick={() => handleDelete(c.id, c.code)} 
                            title="Delete Coupon"
                            className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer"
                          >
                            <FiTrash2 />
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
    </div>
  );
}