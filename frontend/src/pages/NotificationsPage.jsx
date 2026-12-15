import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiBell, FiClock, FiRefreshCw } from 'react-icons/fi';
import api from '../services/api';
import { openNotificationLink, safeLink } from '../utils/notificationLink';

const TYPE_STYLE = {
  ORDER: 'bg-blue-50 text-blue-700',
  PAYMENT: 'bg-violet-50 text-violet-700',
  DELIVERY: 'bg-emerald-50 text-emerald-700',
  OFFER: 'bg-pink-50 text-pink-700',
  COUPON: 'bg-fuchsia-50 text-fuchsia-700',
  REFUND: 'bg-amber-50 text-amber-700',
  SYSTEM: 'bg-gray-100 text-gray-700',
};

const PURPOSE_STYLE = {
  PLACED: 'bg-sky-50 text-sky-700',
  CONFIRMED: 'bg-indigo-50 text-indigo-700',
  PACKING: 'bg-cyan-50 text-cyan-700',
  ASSIGNED: 'bg-emerald-50 text-emerald-700',
  AVAILABLE: 'bg-lime-50 text-lime-700',
  OUT_FOR_DELIVERY: 'bg-purple-50 text-purple-700',
  DELIVERED: 'bg-green-50 text-green-700',
  CANCELLED: 'bg-rose-50 text-rose-700',
  PAYMENT_SUCCESSFUL: 'bg-violet-50 text-violet-700',
  PAYMENT_FAILED: 'bg-red-50 text-red-700',
  REFUND_COMPLETED: 'bg-amber-50 text-amber-700',
  LOW_STOCK: 'bg-orange-50 text-orange-700',
  NEW_CUSTOMER: 'bg-teal-50 text-teal-700',
  NEW_OFFER: 'bg-pink-50 text-pink-700',
  COUPON_AVAILABLE: 'bg-fuchsia-50 text-fuchsia-700',
  DELIVERY_DELAYED: 'bg-yellow-50 text-yellow-700',
  ADDRESS_UPDATED: 'bg-slate-100 text-slate-700',
};

const formatLabel = (value) => (value || 'SYSTEM').replace(/_/g, ' ');

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/notifications/');
      const nextNotifications = Array.isArray(response.data) ? response.data : response.data.results || [];
      setNotifications(nextNotifications);

      if (nextNotifications.some((notification) => !notification.is_read)) {
        await api.post('/notifications/mark-read/');
        window.dispatchEvent(new Event('notificationsChanged'));
        setNotifications(nextNotifications.map((notification) => ({ ...notification, is_read: true })));
      }
    } catch (requestError) {
      setError('Unable to load notifications. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadNotifications(); }, []);

  return (
    <div className="min-h-screen bg-gray-50 pb-36 sm:pb-10 font-poppins">
      <div className="sticky top-0 z-30 border-b border-gray-100 bg-white p-4">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          <button onClick={() => navigate(-1)} className="rounded-xl bg-gray-50 p-2 transition hover:bg-gray-100">
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800">Notifications</h1>
          <button onClick={loadNotifications} className="rounded-xl bg-gray-50 p-2 text-gray-600 transition hover:bg-gray-100">
            <FiRefreshCw className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-xl space-y-3 p-4">
        {error && (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-center text-xs font-bold text-rose-600">
            {error}
          </p>
        )}

        {loading ? (
          <p className="py-10 text-center text-xs font-bold text-gray-400">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <div className="rounded-3xl border border-gray-100 bg-white p-10 text-center">
            <FiBell className="mx-auto mb-3 text-3xl text-emerald-500" />
            <h2 className="text-sm font-bold text-gray-800">No notifications yet</h2>
            <p className="mt-1 text-xs text-gray-400">Order, delivery and payment updates will appear here.</p>
          </div>
        ) : notifications.map((notification) => (
          <article
            key={notification.id}
            onClick={safeLink(notification.link) ? () => openNotificationLink(navigate, notification.link) : undefined}
            onKeyDown={safeLink(notification.link) ? (e) => { if (e.key === 'Enter') openNotificationLink(navigate, notification.link); } : undefined}
            role={safeLink(notification.link) ? 'link' : undefined}
            tabIndex={safeLink(notification.link) ? 0 : undefined}
            className={`rounded-2xl border bg-white p-4 shadow-xs ${notification.is_read ? 'border-gray-100' : 'border-emerald-200 ring-2 ring-emerald-50'} ${safeLink(notification.link) ? 'cursor-pointer transition hover:border-emerald-300' : ''}`}
          >
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
                <FiBell />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-xs font-extrabold text-gray-800">{notification.title}</h2>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${PURPOSE_STYLE[notification.purpose] || TYPE_STYLE[notification.type] || TYPE_STYLE.SYSTEM}`}>
                      {formatLabel(notification.purpose)}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${TYPE_STYLE[notification.type] || TYPE_STYLE.SYSTEM}`}>
                      {formatLabel(notification.type)}
                    </span>
                  </div>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-gray-500">{notification.message}</p>
                <p className="mt-2 flex items-center gap-1 text-[10px] text-gray-400">
                  <FiClock /> {new Date(notification.created_at).toLocaleString()}
                  {safeLink(notification.link) && <span className="ml-auto font-bold text-emerald-600">Tap to open ›</span>}
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}