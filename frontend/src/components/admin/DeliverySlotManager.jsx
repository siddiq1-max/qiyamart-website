import React, { useState, useEffect } from 'react';
import { FiClock, FiPlus, FiEdit2, FiTrash2, FiCheck, FiX, FiZap, FiAlertCircle } from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';

const EMPTY_SLOT = {
  name: '',
  time_window: '',
  extra_charge: '0.00',
  is_active: true,
  display_order: 1,
};

export default function DeliverySlotManager() {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [formData, setFormData] = useState(EMPTY_SLOT);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const fetchSlots = async () => {
    try {
      setLoading(true);
      const res = await api.get('/adminpanel/delivery-slots/?all=true');
      setSlots(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to fetch delivery slots:', err);
      showError('Failed to load delivery slots.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSlots();
  }, []);

  const handleToggleActive = async (slot) => {
    const newStatus = !slot.is_active;
    setTogglingId(slot.id);
    try {
      await api.patch(`/adminpanel/delivery-slots/${slot.id}/`, { is_active: newStatus });
      setSlots((prev) =>
        prev.map((s) => (s.id === slot.id ? { ...s, is_active: newStatus } : s))
      );
      showSuccess(
        `"${slot.name}" is now ${newStatus ? 'ACTIVE (visible at checkout)' : 'TURNED OFF (hidden at checkout)'}.`,
        'Slot Updated'
      );
    } catch (err) {
      console.error('Failed to toggle slot active status:', err);
      showError('Failed to update slot status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleOpenAdd = () => {
    setEditingSlot(null);
    const nextOrder = slots.length > 0 ? Math.max(...slots.map((s) => s.display_order || 0)) + 1 : 1;
    setFormData({ ...EMPTY_SLOT, display_order: nextOrder });
    setModalOpen(true);
  };

  const handleOpenEdit = (slot) => {
    setEditingSlot(slot);
    setFormData({
      name: slot.name || '',
      time_window: slot.time_window || '',
      extra_charge: slot.extra_charge || '0.00',
      is_active: !!slot.is_active,
      display_order: slot.display_order ?? 1,
    });
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setEditingSlot(null);
    setFormData(EMPTY_SLOT);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showError('Please enter a slot name.');
      return;
    }
    if (!formData.time_window.trim()) {
      showError('Please enter a time window (e.g. "10-15 mins" or "7:00 AM - 10:00 AM").');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: formData.name.trim(),
        time_window: formData.time_window.trim(),
        extra_charge: parseFloat(formData.extra_charge || 0).toFixed(2),
        is_active: formData.is_active,
        display_order: parseInt(formData.display_order || 1, 10),
      };

      if (editingSlot) {
        const res = await api.patch(`/adminpanel/delivery-slots/${editingSlot.id}/`, payload);
        setSlots((prev) => prev.map((s) => (s.id === editingSlot.id ? res.data : s)));
        showSuccess('Delivery slot updated successfully.');
      } else {
        const res = await api.post('/adminpanel/delivery-slots/', payload);
        setSlots((prev) => [...prev, res.data].sort((a, b) => a.display_order - b.display_order));
        showSuccess('New delivery slot added successfully.');
      }
      handleCloseModal();
    } catch (err) {
      console.error('Failed to save slot:', err);
      showError(err.response?.data?.detail || 'Failed to save delivery slot.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (slot) => {
    const ok = await showConfirm({
      title: 'Delete Delivery Slot?',
      message: `Are you sure you want to delete "${slot.name}" (${slot.time_window})? Customers will no longer be able to select this slot.`,
      confirmText: 'Delete Slot',
      cancelText: 'Keep Slot',
    });
    if (!ok) return;

    try {
      await api.delete(`/adminpanel/delivery-slots/${slot.id}/`);
      setSlots((prev) => prev.filter((s) => s.id !== slot.id));
      showSuccess(`"${slot.name}" has been deleted.`);
    } catch (err) {
      console.error('Failed to delete slot:', err);
      showError('Failed to delete delivery slot.');
    }
  };

  return (
    <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-500 flex items-center gap-2">
            <FiClock className="text-emerald-500 text-sm shrink-0" /> Delivery Time Slots &amp; Express Delivery
          </h2>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Configure delivery time options customer can choose at checkout (e.g. 10-15 mins express, morning, evening).
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
        >
          <FiPlus className="text-sm" /> Add Delivery Slot
        </button>
      </div>

      {/* Info Banner */}
      {/* <div className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-xl sm:rounded-2xl flex items-start gap-2.5 text-xs text-amber-800">
        <FiZap className="text-amber-600 text-sm shrink-0 mt-0.5" />
        <div className="text-[11px] leading-relaxed">
          <span className="font-bold">Instant Toggle Control:</span> Turn OFF any slot (e.g. Express Delivery) during rain, driver shortages, or closed hours. When turned off, it <strong>instantly disappears from the customer checkout page</strong>. Extra charge configured here is automatically added to the delivery fee and bill total.
        </div>
      </div> */}

      {/* Slots List */}
      {loading ? (
        <div className="py-8 text-center text-xs text-gray-400">Loading delivery slots...</div>
      ) : slots.length === 0 ? (
        <div className="py-8 text-center text-xs text-gray-400">
          No delivery slots configured yet. Click "Add Delivery Slot" to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {slots.map((slot) => {
            const isExpress =
              slot.name.toLowerCase().includes('express') ||
              slot.time_window.toLowerCase().includes('10-15');
            const extraChargeNum = parseFloat(slot.extra_charge || 0);

            return (
              <div
                key={slot.id}
                className={`p-4 rounded-2xl border transition relative ${
                  slot.is_active
                    ? 'bg-gray-50/50 border-gray-200 hover:border-emerald-300'
                    : 'bg-gray-100/60 border-gray-200 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-xs text-gray-900">{slot.name}</span>
                      {isExpress && (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-800 font-black text-[9px] rounded-full border border-amber-200 flex items-center gap-0.5">
                          <FiZap className="text-[10px]" /> Express
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 text-[9px] font-extrabold rounded-full ${
                          slot.is_active
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-gray-200 text-gray-600'
                        }`}
                      >
                        {slot.is_active ? 'Active' : 'Turned Off'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-gray-600 font-medium">
                      <FiClock className="text-gray-400 text-xs shrink-0" />
                      <span>{slot.time_window}</span>
                    </div>

                    <div className="text-[11px] font-semibold text-gray-500 pt-1">
                      Extra Charge:{' '}
                      <span className={extraChargeNum > 0 ? 'text-emerald-700 font-bold' : 'text-gray-600'}>
                        {extraChargeNum > 0 ? `+₹${extraChargeNum.toFixed(2)}` : '₹0.00 (Free)'}
                      </span>
                      <span className="text-gray-300 mx-1.5">•</span>
                      Order: <span className="font-mono text-gray-700">{slot.display_order}</span>
                    </div>
                  </div>

                  {/* Actions & Active Toggle */}
                  <div className="flex flex-col items-end gap-2.5 shrink-0">
                    {/* Toggle button */}
                    <button
                      type="button"
                      disabled={togglingId === slot.id}
                      onClick={() => handleToggleActive(slot)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                        slot.is_active ? 'bg-emerald-500' : 'bg-gray-300'
                      }`}
                      title={slot.is_active ? 'Click to turn OFF slot' : 'Click to turn ON slot'}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          slot.is_active ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(slot)}
                        className="p-1.5 text-gray-500 hover:text-emerald-600 hover:bg-white rounded-lg border border-transparent hover:border-gray-200 transition cursor-pointer"
                        title="Edit slot"
                      >
                        <FiEdit2 className="text-xs" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(slot)}
                        className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-white rounded-lg border border-transparent hover:border-gray-200 transition cursor-pointer"
                        title="Delete slot"
                      >
                        <FiTrash2 className="text-xs" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-2xl sm:rounded-3xl shadow-2xl border border-gray-100 overflow-hidden animate-fadeIn">
            <div className="p-4 sm:p-5 bg-emerald-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center text-sm">
                  <FiClock />
                </div>
                <div>
                  <h3 className="font-black text-sm">{editingSlot ? 'Edit Delivery Slot' : 'Add New Delivery Slot'}</h3>
                  <p className="text-[10px] text-white/80">Customers can pick this delivery slot at checkout</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-1.5 bg-white/20 hover:bg-white/30 rounded-xl transition cursor-pointer text-white"
              >
                <FiX className="text-base" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1">
                  Slot Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Express Delivery, Morning Slot, Evening Slot"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1">
                  Time Window *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 10-15 mins, 7:00 AM - 10:00 AM, 5:00 PM - 7:00 PM"
                  value={formData.time_window}
                  onChange={(e) => setFormData({ ...formData, time_window: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1">
                    Extra Charge (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={formData.extra_charge}
                    onChange={(e) => setFormData({ ...formData, extra_charge: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">Set 0 for free delivery slots</p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-700 uppercase mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.display_order}
                    onChange={(e) => setFormData({ ...formData, display_order: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">Lower order appears first</p>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-gray-100">
                <label className="text-xs font-bold text-gray-700 cursor-pointer flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
                  />
                  Active (show to customers at checkout)
                </label>
              </div>

              <div className="pt-3 flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-extrabold text-xs rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingSlot ? 'Update Slot' : 'Create Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
