import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiUploadCloud, FiAlertCircle, FiCheck, FiX, FiImage } from 'react-icons/fi';
import api from '../services/api';

const ISSUE_TYPES = [
  { key: 'WRONG_PRODUCT', label: '📦 Wrong Product', desc: 'Received a different item than ordered' },
  { key: 'DAMAGED_PRODUCT', label: '🥫 Damaged Product', desc: 'Item or packaging arrived physically damaged' },
  { key: 'EXPIRED_PRODUCT', label: '🥛 Expired Product', desc: 'Item is past its expiration date' },
  { key: 'MISSING_ITEM', label: '🍎 Missing Item', desc: 'Order delivered with missing items' },
  { key: 'REFUND_ISSUE', label: '💸 Refund Issue', desc: 'Payment or refund status inquiry' },
  { key: 'PAYMENT_ISSUE', label: '💳 Payment Issue', desc: 'Deduction occurred for failed order' },
  { key: 'DELIVERY_ISSUE', label: '🚚 Delivery Issue', desc: 'Rider or delivery time concern' },
  { key: 'OTHER', label: '📞 Other', desc: 'General support query' },
];

export default function RaiseTicketPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const orderId = searchParams.get('order_id') || '';
  const productId = searchParams.get('product_id') || '';

  const [issueType, setIssueType] = useState('DAMAGED_PRODUCT');
  const [desiredResolution, setDesiredResolution] = useState('REFUND');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    setImages((prev) => [...prev, ...files].slice(0, 4));
  };

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const formData = new FormData();
      
      // ⚠️ ONLY append order / product if they are non-empty valid strings
      if (orderId && orderId.trim() !== '') {
        formData.append('order', orderId.trim());
      }
      if (productId && productId.trim() !== '') {
        formData.append('product', productId.trim());
      }

      formData.append('issue_type', issueType);
      formData.append('desired_resolution', desiredResolution);
      formData.append('title', title || `Issue: ${issueType}`);
      formData.append('description', description);

      images.forEach((img) => {
        formData.append('uploaded_images', img);
      });

      const res = await api.post('/support/tickets/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      navigate(`/tickets/${res.data.id}`);
    } catch (err) {
      console.error('Failed to raise ticket:', err);
      // Display field-specific validation errors from backend response
      const serverErr = err.response?.data;
      if (serverErr && typeof serverErr === 'object') {
        const firstKey = Object.keys(serverErr)[0];
        const errorMsg = Array.isArray(serverErr[firstKey]) ? serverErr[firstKey][0] : serverErr[firstKey];
        setError(`${firstKey.toUpperCase()}: ${errorMsg}`);
      } else {
        setError('Failed to submit support ticket.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-20 font-poppins">
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button 
            onClick={() => navigate(-1)} 
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition text-gray-700 cursor-pointer"
          >
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800">Raise Support Ticket</h1>
          <div className="w-8" />
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 space-y-6">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold flex items-center gap-2">
            <FiAlertCircle className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Issue Type Selection */}
          <div className="bg-white p-5 rounded-3xl border border-gray-100 space-y-3">
            <label className="block text-xs font-black text-gray-800 uppercase tracking-wider">Select Issue Category</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ISSUE_TYPES.map((type) => (
                <button
                  type="button"
                  key={type.key}
                  onClick={() => setIssueType(type.key)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    issueType === type.key
                      ? 'border-emerald-500 bg-emerald-50/50 text-emerald-900'
                      : 'border-gray-100 hover:border-gray-200 bg-gray-50/50 text-gray-700'
                  }`}
                >
                  <span className="text-xs font-extrabold">{type.label}</span>
                  <span className="text-[10px] text-gray-400 font-medium mt-1">{type.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Resolution Preference */}
          <div className="bg-white p-5 rounded-3xl border border-gray-100 space-y-3">
            <label className="block text-xs font-black text-gray-800 uppercase tracking-wider">Desired Resolution</label>
            <div className="flex gap-3">
              {[
                { key: 'REFUND', label: 'Wallet Refund' },
                { key: 'REPLACEMENT', label: 'Replacement Item' },
                { key: 'INFO', label: 'General Assistance' }
              ].map((res) => (
                <button
                  type="button"
                  key={res.key}
                  onClick={() => setDesiredResolution(res.key)}
                  className={`flex-1 py-2.5 px-3 rounded-2xl border text-xs font-bold transition cursor-pointer ${
                    desiredResolution === res.key
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {res.label}
                </button>
              ))}
            </div>
          </div>

          {/* Details */}
          <div className="bg-white p-5 rounded-3xl border border-gray-100 space-y-4">
            <div>
              <label className="block text-xs font-black text-gray-800 uppercase tracking-wider mb-1">Subject</label>
              <input
                type="text"
                placeholder="e.g. Received damaged milk packet"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-black text-gray-800 uppercase tracking-wider mb-1">Description</label>
              <textarea
                rows={4}
                placeholder="Please describe what went wrong with your order..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-xs font-medium text-gray-800 focus:outline-none focus:border-emerald-500"
                required
              />
            </div>

            {/* Photos */}
            <div>
              <label className="block text-xs font-black text-gray-800 uppercase tracking-wider mb-1">Attach Proof Images (Max 4)</label>
              <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-gray-200 rounded-2xl bg-gray-50 hover:bg-emerald-50/50 hover:border-emerald-300 transition cursor-pointer">
                <FiUploadCloud className="text-2xl text-emerald-500 mb-1" />
                <span className="text-xs font-bold text-gray-600">
                  {images.length > 0 ? `${images.length} file(s) selected (Click to add more)` : 'Click to upload proof photos'}
                </span>
                <input type="file" multiple accept="image/*" onChange={handleImageChange} className="hidden" />
              </label>

              {images.length > 0 && (
                <div className="flex gap-2.5 mt-3 overflow-x-auto pb-1">
                  {images.map((img, idx) => {
                    const objectUrl = URL.createObjectURL(img);
                    return (
                      <div key={idx} className="relative w-16 h-16 rounded-xl border border-gray-200 overflow-hidden shrink-0 group">
                        <img src={objectUrl} alt={`Selected ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 hover:bg-rose-500 transition cursor-pointer"
                          title="Remove image"
                        >
                          <FiX className="text-xs" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black rounded-2xl transition shadow-lg shadow-emerald-500/20 cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Submitting Ticket...' : 'Submit Support Ticket'}
          </button>
        </form>
      </div>
    </div>
  );
}
