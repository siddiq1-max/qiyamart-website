import React, { useState, useEffect } from 'react';
import { FiCheck, FiX, FiTrash2, FiStar, FiCheckCircle, FiSearch } from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';

export default function ReviewModerationPage() {
  const [reviews, setReviews] = useState([]);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'approved' | 'deleted'
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchReviews = async (statusFilter = activeTab) => {
    try {
      setLoading(true);
      const res = await api.get('/reviews/admin/', {
        params: { status: statusFilter }
      });
      setReviews(res.data.results || res.data || []);
    } catch (err) {
      console.error('Failed to load admin reviews:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews(activeTab);
  }, [activeTab]);

  const handleAction = async (id, action) => {
    // Optimistic UI update: Remove review from current view immediately
    const originalReviews = [...reviews];
    setReviews((prev) => prev.filter((rev) => rev.id !== id));

    try {
      await api.patch(`/reviews/admin/${id}/`, { action });
    } catch (err) {
      console.error(`Failed to ${action.toLowerCase()} review:`, err);
      setReviews(originalReviews); // Rollback on failure
      alert(`Failed to ${action.toLowerCase()} review.`);
    }
  };

  const handleDelete = async (id) => {
    const confirmed = await showConfirm({
      title: 'Delete Review?',
      message: 'Are you sure you want to delete this review?',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;

    // Optimistic UI update
    const originalReviews = [...reviews];
    setReviews((prev) => prev.filter((rev) => rev.id !== id));

    try {
      await api.delete(`/reviews/admin/${id}/`);
    } catch (err) {
      console.error('Failed to delete review:', err);
      setReviews(originalReviews); // Rollback on failure
      alert('Failed to delete review.');
    }
  };

  const filteredReviews = reviews.filter((rev) => {
    const q = searchQuery.toLowerCase();
    return (
      (rev.product_name && rev.product_name.toLowerCase().includes(q)) ||
      (rev.customer_name && rev.customer_name.toLowerCase().includes(q)) ||
      (rev.comment && rev.comment.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 font-poppins p-3 sm:p-6 max-w-7xl mx-auto min-h-screen">
      {/* Page Title & Tab Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">
            Review Moderation
          </h1>
          <p className="text-xs text-gray-400 font-medium mt-0.5">
            Approve, reject, or delete customer reviews
          </p>
        </div>

        {/* Filter Tabs - Horizontal Scrollable Container on Mobile */}
        <div className="w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
          <div className="flex bg-gray-100/80 p-1 rounded-2xl border border-gray-200/60 min-w-max">
            {['pending', 'approved', 'deleted'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-white text-emerald-600 shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative w-full sm:max-w-md">
        <input
          type="text"
          placeholder="Search product, customer, or comment..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200/80 rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 shadow-xs"
        />
        <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="text-center py-16 text-xs font-bold text-gray-400">
          Loading reviews...
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="bg-white p-8 sm:p-12 rounded-3xl border border-gray-100 text-center text-xs text-gray-400 font-bold shadow-xs">
          No {activeTab} reviews found.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReviews.map((rev) => (
            <div
              key={rev.id}
              className="bg-white p-4 sm:p-5 rounded-3xl border border-gray-100 shadow-xs flex flex-col md:flex-row md:items-start justify-between gap-4 transition hover:shadow-md/50"
            >
              {/* Review Details */}
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs sm:text-sm font-black text-gray-900 truncate max-w-xs">
                    {rev.product_name}
                  </span>
                  <div className="flex items-center bg-amber-400 text-white text-[10px] font-black px-2 py-0.5 rounded-lg gap-0.5 shrink-0">
                    <span>{rev.rating}</span>
                    <FiStar className="fill-white text-[9px]" />
                  </div>
                  {rev.is_verified_purchase && (
                    <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] font-extrabold px-2 py-0.5 rounded-md border border-emerald-100 shrink-0">
                      <FiCheckCircle className="text-emerald-600" /> Verified
                    </span>
                  )}
                </div>

                <p className="text-xs font-bold text-gray-700">
                  By: <span className="text-emerald-600">{rev.customer_name || 'Customer'}</span>
                </p>

                {rev.title && (
                  <h5 className="text-xs font-extrabold text-gray-800 break-words">
                    {rev.title}
                  </h5>
                )}

                {rev.comment && (
                  <p className="text-xs text-gray-500 leading-relaxed break-words">
                    {rev.comment}
                  </p>
                )}

                {/* Uploaded Images Grid */}
                {rev.images && rev.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {rev.images.map((imgObj) => (
                      <a
                        key={imgObj.id}
                        href={imgObj.image}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border border-gray-100 overflow-hidden bg-gray-50 shrink-0 hover:opacity-90 transition"
                      >
                        <img
                          src={imgObj.image}
                          alt="Review attachment"
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Mobile and Desktop Action Button Layout */}
              <div className="flex items-center justify-end gap-2 shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-gray-100 w-full md:w-auto">
                {activeTab === 'pending' && (
                  <>
                    <button
                      onClick={() => handleAction(rev.id, 'APPROVE')}
                      className="flex-1 md:flex-initial px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm shadow-emerald-500/20 active:scale-95"
                    >
                      <FiCheck className="text-sm" /> Approve
                    </button>
                    <button
                      onClick={() => handleAction(rev.id, 'REJECT')}
                      className="flex-1 md:flex-initial px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                    >
                      <FiX className="text-sm" /> Reject
                    </button>
                  </>
                )}

                {activeTab === 'approved' && (
                  <button
                    onClick={() => handleAction(rev.id, 'REJECT')}
                    className="flex-1 md:flex-initial px-4 py-2.5 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                  >
                    Unapprove
                  </button>
                )}

                <button
                  onClick={() => handleDelete(rev.id)}
                  className="p-2.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 shrink-0"
                  title="Delete Review"
                >
                  <FiTrash2 className="text-base" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}