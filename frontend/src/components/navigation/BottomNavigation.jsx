import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiHome, FiGrid, FiPackage } from 'react-icons/fi';

const BuyAgainIcon = ({ className = 'w-5 h-5', strokeWidth = 1.9 }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 7h12l1 12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L6 7z" />
    <path d="M9 7V5a3 3 0 0 1 6 0v2" />
    <path d="M14.5 13a2.75 2.75 0 1 1-1.9-2.6" />
    <path d="M14.8 9.2v2.2h-2.2" />
  </svg>
);

const NAV_ITEMS = [
  {
    key: 'home',
    label: 'Home',
    to: '/',
    isActive: (pathname) => pathname === '/',
    renderIcon: (active) => (
      <FiHome className={`w-5 h-5 transition-transform duration-200 ${active ? 'scale-105 stroke-[2.3]' : 'stroke-[1.9]'}`} />
    ),
  },
  {
    key: 'categories',
    label: 'Categories',
    to: '/shop',
    isActive: (pathname) => pathname.startsWith('/shop') || pathname.startsWith('/categories'),
    renderIcon: (active) => (
      <FiGrid className={`w-5 h-5 transition-transform duration-200 ${active ? 'scale-105 stroke-[2.3]' : 'stroke-[1.9]'}`} />
    ),
  },
  {
    key: 'buy-again',
    label: 'Buy Again',
    to: '/buy-again',
    isActive: (pathname) => pathname.startsWith('/buy-again'),
    renderIcon: (active) => (
      <BuyAgainIcon
        className={`w-5 h-5 transition-transform duration-200 ${active ? 'scale-105' : ''}`}
        strokeWidth={active ? 2.2 : 1.9}
      />
    ),
  },
  {
    key: 'orders',
    label: 'Orders',
    to: '/orders',
    isActive: (pathname) => pathname.startsWith('/orders'),
    renderIcon: (active) => (
      <FiPackage className={`w-5 h-5 transition-transform duration-200 ${active ? 'scale-105 stroke-[2.3]' : 'stroke-[1.9]'}`} />
    ),
  },
];

/**
 * Fixed mobile bottom navigation bar with 4 primary destinations:
 * Home, Categories, Buy Again, and Orders.
 */
export const BottomNavigation = ({ className = '' }) => {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className={`pointer-events-auto w-full max-w-md mx-auto bg-white/95 backdrop-blur-md rounded-[26px] border border-emerald-950/10 shadow-[0_8px_30px_rgba(15,23,42,0.12)] px-2 py-1.5 font-poppins ${className}`}
    >
      <div className="grid grid-cols-4 gap-1">
        {NAV_ITEMS.map((item) => {
          const active = item.isActive(location.pathname);

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (location.pathname !== item.to) {
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }
                navigate(item.to);
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-[20px] transition-all duration-200 active:scale-95 cursor-pointer select-none ${
                active
                  ? 'bg-emerald-50 text-emerald-700 shadow-2xs'
                  : 'text-gray-500 hover:text-emerald-600 hover:bg-gray-50/80'
              }`}
            >
              {item.renderIcon(active)}
              <span
                className={`text-[11px] leading-tight tracking-tight whitespace-nowrap transition-colors duration-200 ${
                  active ? 'font-bold text-emerald-700' : 'font-medium text-gray-600'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNavigation;
