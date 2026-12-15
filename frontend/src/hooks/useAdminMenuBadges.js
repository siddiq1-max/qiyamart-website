import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../services/api';

const STORAGE_KEYS = {
  orders: 'admin_seen_orders',
  support: 'admin_seen_support',
  customers: 'admin_seen_customers',
  reviews: 'admin_seen_reviews',
};

export default function useAdminMenuBadges() {
  const location = useLocation();
  const [badges, setBadges] = useState({
    orders: 0,
    support: 0,
    customers: 0,
    reviews: 0,
  });

  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  // Mark a specific category as seen and minimize its badge count
  const markAsSeen = useCallback((category) => {
    const key = STORAGE_KEYS[category];
    if (key) {
      localStorage.setItem(key, new Date().toISOString());
      setBadges((prev) => (prev[category] ? { ...prev, [category]: 0 } : prev));
    }
  }, []);

  // Fetch badge counters from backend API
  const fetchBadges = useCallback(async () => {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!token) return;

    try {
      const params = {};
      const ordersSince = localStorage.getItem(STORAGE_KEYS.orders);
      if (ordersSince) params.orders_since = ordersSince;

      const ticketsSince = localStorage.getItem(STORAGE_KEYS.support);
      if (ticketsSince) params.tickets_since = ticketsSince;

      const customersSince = localStorage.getItem(STORAGE_KEYS.customers);
      if (customersSince) params.customers_since = customersSince;

      const reviewsSince = localStorage.getItem(STORAGE_KEYS.reviews);
      if (reviewsSince) params.reviews_since = reviewsSince;

      const response = await api.get('/adminpanel/menu-badges/', { params });
      const data = response.data || {};

      const path = pathnameRef.current || '';
      const onOrders = path.startsWith('/admin/orders');
      const onSupport = path.startsWith('/admin/support');
      const onCustomers = path.startsWith('/admin/customers');
      const onReviews = path.startsWith('/admin/reviews');

      setBadges({
        orders: onOrders ? 0 : Math.max(0, Number(data.orders) || 0),
        support: onSupport ? 0 : Math.max(0, Number(data.support) || 0),
        customers: onCustomers ? 0 : Math.max(0, Number(data.customers) || 0),
        reviews: onReviews ? 0 : Math.max(0, Number(data.reviews) || 0),
      });
    } catch {
      // Keep existing counts on error to avoid UI flicker
    }
  }, []);

  // Whenever admin navigates to one of the watched pages, mark as seen and clear badge immediately
  useEffect(() => {
    const path = location.pathname;
    if (path.startsWith('/admin/orders')) {
      markAsSeen('orders');
    } else if (path.startsWith('/admin/support')) {
      markAsSeen('support');
    } else if (path.startsWith('/admin/customers')) {
      markAsSeen('customers');
    } else if (path.startsWith('/admin/reviews')) {
      markAsSeen('reviews');
    }
  }, [location.pathname, markAsSeen]);

  // Initial fetch, window focus, interval polling, and notification trigger listeners
  useEffect(() => {
    fetchBadges();

    const intervalId = window.setInterval(fetchBadges, 20000); // 20s polling
    const handleWindowFocus = () => fetchBadges();

    window.addEventListener('notificationsChanged', fetchBadges);
    window.addEventListener('adminBadgeRefresh', fetchBadges);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('notificationsChanged', fetchBadges);
      window.removeEventListener('adminBadgeRefresh', fetchBadges);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [fetchBadges]);

  return { badges, markAsSeen, refreshBadges: fetchBadges };
}
