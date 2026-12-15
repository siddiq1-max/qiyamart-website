import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  FiGrid, FiBox, FiFolder, FiShoppingBag, FiNavigation,
  FiUsers, FiTag, FiStar, FiSettings, FiLogOut, FiBell, FiLifeBuoy,
  FiMenu, FiX, FiSend, FiPrinter, FiChevronLeft, FiChevronRight
} from 'react-icons/fi';
import useNotificationSummary from '../hooks/useNotificationSummary';
import useAdminMenuBadges from '../hooks/useAdminMenuBadges';

export const AdminLayout = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { unreadCount } = useNotificationSummary();
  const { badges, markAsSeen } = useAdminMenuBadges();

  const navItems = [
    { name: 'Dashboard', path: '/admin/dashboard', icon: FiGrid },
    { name: 'Offline Billing', path: '/admin/pos', icon: FiPrinter },
    { name: 'Orders', path: '/admin/orders', icon: FiShoppingBag, badge: badges.orders, category: 'orders' },
    { name: 'Analytics', path: '/admin/analytics', icon: FiNavigation },
    { name: 'Products', path: '/admin/products', icon: FiBox },
    { name: 'Categories', path: '/admin/categories', icon: FiFolder },
    { name: 'Support', path: '/admin/support', icon: FiLifeBuoy, badge: badges.support, category: 'support' },
    { name: 'Customers', path: '/admin/customers', icon: FiUsers, badge: badges.customers, category: 'customers' },
    { name: 'Coupons', path: '/admin/coupons', icon: FiTag },
    { name: 'Reviews', path: '/admin/reviews', icon: FiStar, badge: badges.reviews, category: 'reviews' },
    { name: 'Alerts', path: '/admin/notifications', icon: FiBell, badge: unreadCount },
    { name: 'Push Alerts', path: '/admin/push-alerts', icon: FiSend },
    { name: 'Settings', path: '/admin/settings', icon: FiSettings },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 font-poppins md:flex-row">
      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-gray-100 bg-white px-4 py-3 shadow-xs md:hidden">
        <div className="flex items-center gap-2">
          <img src="/logo.webp" alt="Qiyam Mart" className="h-7 w-auto object-contain" />
          <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-800">
            Admin
          </span>
        </div>
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
          className="rounded-xl bg-gray-50 p-2 text-gray-600 transition hover:text-gray-900"
        >
          {mobileMenuOpen ? <FiX className="text-xl" /> : <FiMenu className="text-xl" />}
        </button>
      </header>

      {/* Mobile Backdrop Overlay */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed z-40 flex h-full flex-col justify-between border-r border-gray-100 bg-white p-3 transition-all duration-300 ease-in-out md:translate-x-0 ${
          sidebarCollapsed ? 'md:w-20' : 'md:w-64'
        } ${
          mobileMenuOpen ? 'translate-x-0 w-64' : '-translate-x-full w-64'
        }`}
      >
        <div className="min-h-0">
          <div
            className={`mb-4 hidden items-center border-b border-gray-100 py-4 md:flex ${
              sidebarCollapsed ? 'justify-center px-1' : 'justify-between px-2'
            }`}
          >
            {sidebarCollapsed ? (
              <img src="/logo.webp" alt="Qiyam Mart" title="Qiyam Mart" className="h-8 w-8 object-contain" />
            ) : (
              <>
                <img src="/logo.webp" alt="Qiyam Mart" className="h-8 w-auto max-w-[145px] object-contain" />
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-800">
                  Admin
                </span>
              </>
            )}
          </div>

          <div className="mb-3 hidden justify-end md:flex">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-900"
            >
              {sidebarCollapsed ? <FiChevronRight /> : <FiChevronLeft />}
            </button>
          </div>

          <nav className="max-h-[calc(100vh-140px)] space-y-1 overflow-y-auto md:max-h-[calc(100vh-150px)]">
            {navItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.path}
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (item.category) markAsSeen(item.category);
                }}
                title={sidebarCollapsed ? item.name : undefined}
                className={({ isActive }) =>
                  `flex items-center rounded-xl py-2.5 text-xs font-bold transition ${
                    sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                  } ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800'
                  }`
                }
              >
                <item.icon className="shrink-0 text-base" />
                <span className={`${sidebarCollapsed ? 'md:hidden' : ''} flex-1`}>
                  {item.name}
                </span>
                {!!item.badge && item.badge > 0 && (
                  <span className={`${sidebarCollapsed ? 'md:absolute md:ml-7 md:-mt-5' : ''} flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white shadow-xs animate-in zoom-in-75 duration-150`}>
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <button
          onClick={() => {
            localStorage.clear();
            window.location.href = '/login';
          }}
          title={sidebarCollapsed ? 'Logout' : undefined}
          className={`mt-4 flex items-center rounded-xl py-2.5 text-xs font-bold text-rose-500 transition hover:bg-rose-50 ${
            sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
          }`}
        >
          <FiLogOut className="shrink-0 text-base" />
          <span className={sidebarCollapsed ? 'md:hidden' : ''}>Logout</span>
        </button>
      </aside>

      {/* Main Content Viewport */}
      <main
        className={`min-w-0 flex-1 overflow-x-hidden p-4 transition-[margin] duration-300 sm:p-6 lg:p-8 ${
          sidebarCollapsed ? 'md:ml-20' : 'md:ml-64'
        }`}
      >
        <Outlet />
      </main>
    </div>
  );
};

export default AdminLayout;
