import React from 'react';
import { FiStar } from 'react-icons/fi';

export const RatingSummary = ({ averageRating = 0, totalReviews = 0, ratingBreakdown = {}, onWriteReviewClick }) => {
  const roundedRating = Number(averageRating || 0).toFixed(1);

  // Rating bar distribution calculation
  const getPercentage = (starCount) => {
    if (!totalReviews || totalReviews === 0) return 0;
    const count = ratingBreakdown[starCount] || 0;
    return Math.round((count / totalReviews) * 100);
  };

  return (
    <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-100 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-gray-100">
        <div>
          <h3 className="text-base sm:text-lg font-black text-gray-800">Customer Ratings & Reviews</h3>
          <p className="text-xs text-gray-400 font-medium mt-0.5">Verified buyers feedback</p>
        </div>
        <button
          onClick={onWriteReviewClick}
          className="self-start sm:self-auto bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold px-5 py-2.5 rounded-xl shadow-md shadow-emerald-500/20 transition cursor-pointer active:scale-95"
        >
          ★ Write a Review
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Left: Score Card */}
        <div className="md:col-span-4 flex flex-col items-center justify-center p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100/60 text-center">
          <span className="text-4xl font-black text-gray-900">{roundedRating}</span>
          <div className="flex items-center gap-1 my-1.5 text-amber-400">
            {[1, 2, 3, 4, 5].map((star) => (
              <FiStar
                key={star}
                className={`text-base ${star <= Math.round(averageRating) ? 'fill-amber-400' : 'text-gray-300'}`}
              />
            ))}
          </div>
          <span className="text-xs font-bold text-gray-500">{totalReviews} Ratings & Reviews</span>
        </div>

        {/* Right: Star Distribution Bars */}
        <div className="md:col-span-8 space-y-2">
          {[5, 4, 3, 2, 1].map((star) => {
            const pct = getPercentage(star);
            const count = ratingBreakdown[star] || 0;
            return (
              <div key={star} className="flex items-center gap-3 text-xs">
                <span className="w-8 font-bold text-gray-600 flex items-center gap-1 shrink-0">
                  {star} <FiStar className="text-[10px] fill-amber-400 text-amber-400" />
                </span>
                <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-12 text-right font-bold text-gray-400 shrink-0">{pct}% ({count})</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default RatingSummary;