import React, { useState } from 'react';
import { FiX, FiStar, FiUploadCloud, FiAlertCircle } from 'react-icons/fi';
import api from '../../services/api';

export const WriteReviewModal = ({ isOpen, onClose, product, onReviewSubmitted }) => {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen || !product) return null;

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    setImages(files.slice(0, 4)); // Max 4 photos
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('product', product.id);
      formData.append('rating', rating);
      formData.append('title', title);
      formData.append('comment', comment);

      images.forEach((img) => {
        formData.append('uploaded_images', img);
      });

      await api.post(`/reviews/products/${product.slug}/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      onReviewSubmitted();
      onClose();
    } catch (err) {
      console.error('Error submitting review:', err);
      const detail =
        err.response?.data?.detail ||
        err.response?.data?.non_field_errors?.[0] ||
        'Failed to submit review. Ensure you have a delivered purchase.';
      setError(detail);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-poppins">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-gray-100 shadow-2xl space-y-4 relative animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div>
            <h3 className="text-base font-black text-gray-800">Write a Product Review</h3>
            <p className="text-xs text-gray-400 font-medium truncate max-w-[240px]">{product.name}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 bg-gray-50 rounded-xl transition cursor-pointer"
          >
            <FiX className="text-base" />
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold flex items-start gap-2">
            <FiAlertCircle className="text-base shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Star Selection */}
          <div className="text-center space-y-1">
            <label className="block text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">Overall Rating</label>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  className="p-1 text-2xl transition cursor-pointer transform active:scale-90"
                >
                  <FiStar
                    className={`${
                      star <= (hoverRating || rating) ? 'fill-amber-400 text-amber-400' : 'text-gray-200'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-[11px] font-extrabold text-gray-400 uppercase tracking-wider mb-1">
              Review Title
            </label>
            <input
              type="text"
              placeholder="e.g. Very Fresh & Fast Delivery"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200/80 rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              required
            />
          </div>

          {/* Comment */}
          <div>
            <label className="block text-[11px] font-extrabold text-gray-400 uppercase tracking-wider mb-1">
              Your Experience
            </label>
            <textarea
              rows={3}
              placeholder="Describe product quality, freshness, packaging, etc..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200/80 rounded-2xl text-xs font-medium text-gray-800 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              required
            />
          </div>

          {/* Photos Upload */}
          <div>
            <label className="block text-[11px] font-extrabold text-gray-400 uppercase tracking-wider mb-1">
              Attach Photos (Optional, Max 4)
            </label>
            <label className="flex flex-col items-center justify-center p-3 border-2 border-dashed border-gray-200 rounded-2xl bg-gray-50/50 hover:bg-emerald-50/50 hover:border-emerald-300 transition cursor-pointer">
              <FiUploadCloud className="text-xl text-emerald-500 mb-1" />
              <span className="text-xs font-bold text-gray-600">
                {images.length > 0 ? `${images.length} file(s) selected` : 'Click to upload photos'}
              </span>
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
              />
            </label>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold rounded-2xl transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Submitting Review...' : 'Submit Review'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default WriteReviewModal;