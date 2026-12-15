import React from 'react';
import { FiShoppingCart } from 'react-icons/fi';

/**
 * Floating pill-shaped Cart button anchored above the mobile bottom navigation bar.
 * Styled in QiyamMart's emerald green brand theme with dynamic item count badge.
 */
export const FloatingCart = ({ itemCount = 0, onClick, className = '' }) => {
  const count = Number(itemCount) || 0;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open cart, ${count} ${count === 1 ? 'item' : 'items'}`}
      className={`pointer-events-auto inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white px-5 py-2.5 border-[3px] border-white shadow-[0_10px_28px_rgba(5,150,105,0.34)] transition-all duration-200 cursor-pointer font-poppins ${className}`}
    >
      <FiShoppingCart className="w-[18px] h-[18px] shrink-0 stroke-[2.3]" />
      <span className="text-[13px] font-extrabold tracking-tight leading-none">
        Cart
      </span>
      <span
        data-testid="floating-cart-count"
        className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black leading-none transition-all duration-200 ${
          count > 0
            ? 'bg-white text-emerald-700 shadow-xs scale-100'
            : 'bg-white/20 text-emerald-50 scale-95'
        }`}
      >
        {count}
      </span>
    </button>
  );
};

export default FloatingCart;
