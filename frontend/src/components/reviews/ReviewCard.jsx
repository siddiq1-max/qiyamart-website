import React from 'react';
import { FiStar, FiCheckCircle, FiThumbsUp, FiTrash2 } from 'react-icons/fi';

export const ReviewCard = ({ review, currentUserId, onHelpfulClick, onDeleteClick }) => {
  const isMyReview = currentUserId && String(review.user) === String(currentUserId);
  const formattedDate = review.created_at
    ? new Date(review.created_at).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      })
    : '';

  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-xs space-y-3">
      {/* User Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 font-black text-xs flex items-center justify-center uppercase shrink-0">
            {review.customer_name ? review.customer_name.charAt(0) : 'C'}
          </div>
          <div>
            <h4 className="text-xs font-bold text-gray-800 leading-tight">{review.customer_name || 'Customer'}</h4>
            <p className="text-[10px] text-gray-400 font-medium">{formattedDate}</p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {review.is_verified_purchase && (
            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] font-extrabold px-2 py-0.5 rounded-md border border-emerald-100">
              <FiCheckCircle className="text-emerald-600" /> Verified Purchase
            </span>
          )}
          {isMyReview && onDeleteClick && (
            <button
              onClick={() => onDeleteClick(review.id)}
              className="p-1.5 text-gray-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 transition cursor-pointer"
              title="Delete review"
            >
              <FiTrash2 className="text-xs" />
            </button>
          )}
        </div>
      </div>

      {/* Rating & Title */}
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-amber-400 text-white text-[10px] font-black px-1.5 py-0.5 rounded gap-0.5">
            <span>{review.rating}</span>
            <FiStar className="fill-white text-[9px]" />
          </div>
          {review.title && <h5 className="text-xs font-bold text-gray-900 truncate">{review.title}</h5>}
        </div>
        {review.comment && <p className="text-xs text-gray-600 leading-relaxed pt-0.5">{review.comment}</p>}
      </div>

      {/* Review Images */}
      {review.images && review.images.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pt-1">
          {review.images.map((imgObj) => (
            <a
              key={imgObj.id}
              href={imgObj.image}
              target="_blank"
              rel="noopener noreferrer"
              className="w-14 h-14 rounded-xl border border-gray-100 overflow-hidden bg-gray-50 shrink-0 hover:opacity-90 transition"
            >
              <img src={imgObj.image} alt="" className="w-full h-full object-cover" />
            </a>
          ))}
        </div>
      )}

      {/* Helpful Vote Button */}
      <div className="flex items-center justify-between pt-2 border-t border-gray-50 text-[11px] text-gray-400">
        <span>Was this helpful?</span>
        <button
          onClick={() => onHelpfulClick(review.id)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
            review.is_helpful_by_me
              ? 'bg-emerald-500 text-white'
              : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
          }`}
        >
          <FiThumbsUp className="text-xs" />
          <span>Helpful ({review.helpful_count || 0})</span>
        </button>
      </div>
    </div>
  );
};

export default ReviewCard;