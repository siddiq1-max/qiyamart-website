import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { FiHome, FiPackage, FiClock, FiUser, FiLogOut, FiBell } from 'react-icons/fi';
import useNotificationSummary from '../hooks/useNotificationSummary';

export default function DeliveryLayout() {
  const navigate = useNavigate();
  const { unreadCount } = useNotificationSummary();

  const navItems = [
    { path: '/delivery/dashboard', label: 'Dashboard', icon: FiHome },
    { path: '/delivery/orders', label: 'Assigned Orders', icon: FiPackage },
    { path: '/delivery/history', label: 'Delivery History', icon: FiClock },
    { path: '/delivery/notifications', label: 'Alerts', icon: FiBell, badge: unreadCount },
    { path: '/delivery/profile', label: 'Profile', icon: FiUser },
  ];

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 font-poppins pb-20 md:pb-0 md:pl-64">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col fixed left-0 top-0 bottom-0 w-64 bg-white border-r border-gray-100 p-6 z-30">
        <div className="mb-8 border-b border-gray-100 pb-5">
          <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-widest block mb-2">Partner Portal</span>
          <img src="/logo.webp" alt="Qiyam Mart" className="h-9 w-auto object-contain" />
        </div>

        <nav className="space-y-1.5 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold transition ${
                    isActive
                      ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                      : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                  }`
                }
              >
                <span className="relative">
                  <Icon className="text-base" />
                  {!!item.badge && item.badge > 0 && (
                    <span className="absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white ring-2 ring-white">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Desktop Logout Button at Sidebar Bottom */}
        <div className="border-t border-gray-100 pt-4">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold text-rose-500 hover:bg-rose-50 transition cursor-pointer"
          >
            <FiLogOut className="text-base shrink-0" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Top Header (with Logout Button) */}
      <header className="md:hidden flex justify-between items-center bg-white border-b border-gray-100 px-4 py-3 sticky top-0 z-30">
        <div className="flex items-center gap-2">
          <img src="/logo.webp" alt="Qiyam Mart" className="h-7 w-auto object-contain" />
          <span className="text-[9px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md uppercase">Partner</span>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 rounded-xl text-xs font-bold border border-rose-100 transition"
        >
          <FiLogOut />
          Logout
        </button>
      </header>

      {/* Main Content Area */}
      <main className="p-4 sm:p-6 max-w-4xl mx-auto">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 py-2 flex justify-around items-center z-40 shadow-lg">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition ${
                  isActive ? 'text-emerald-500 font-bold' : 'text-gray-400 font-medium'
                }`
              }
            >
              <span className="relative">
                <Icon className="text-lg" />
                {!!item.badge && item.badge > 0 && (
                  <span className="absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white ring-2 ring-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="text-[10px]">{item.label.split(' ')[0]}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
