import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { getNotificationSocketUrl } from '../utils/wsUrl';

export default function useNotificationSummary() {
  const [unreadCount, setUnreadCount] = useState(0);

  // 1. Fetch unread count via REST API
  const refreshNotificationSummary = useCallback(async () => {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    if (!token) {
      setUnreadCount(0);
      return;
    }

    try {
      const response = await api.get('/notifications/summary/');
      setUnreadCount(response.data?.unread_count || 0);
    } catch (error) {
      // Keep existing count on API error
    }
  }, []);

  // 2. Poll & Listen for local updates
  useEffect(() => {
    refreshNotificationSummary();

    window.addEventListener('notificationsChanged', refreshNotificationSummary);
    const intervalId = window.setInterval(refreshNotificationSummary, 60000);

    return () => {
      window.removeEventListener('notificationsChanged', refreshNotificationSummary);
      window.clearInterval(intervalId);
    };
  }, [refreshNotificationSummary]);

  // 3. Real-Time WebSocket Connection with exponential back-off
  useEffect(() => {
    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token');

    if (!token) return;

    const wsUrl = getNotificationSocketUrl(token);

    let socket = null;
    let reconnectTimeout = null;
    let retryDelay = 3000;       // start at 3 s, doubles up to 30 s
    const MAX_DELAY = 30000;
    let unmounted = false;

    const connectWebSocket = () => {
      if (unmounted) return;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        retryDelay = 3000;       // reset back-off on successful connect
        console.log('Notification WebSocket Connected');
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.event === 'NEW_NOTIFICATION') {
            setUnreadCount((prev) => prev + 1);
            window.dispatchEvent(new CustomEvent('notificationsChanged'));
          }
        } catch (err) {
          console.error('Error parsing WebSocket message:', err);
        }
      };

      // onerror fires just before onclose — we only log in onclose to avoid
      // the noisy browser Event object being printed to the console.
      socket.onerror = () => {};  // handled via onclose

      socket.onclose = (event) => {
        if (!event.wasClean && !unmounted) {
          console.log(`Notification WebSocket Disconnected – retrying in ${retryDelay / 1000}s`);
          reconnectTimeout = setTimeout(connectWebSocket, retryDelay);
          retryDelay = Math.min(retryDelay * 2, MAX_DELAY);
        }
      };
    };

    connectWebSocket();

    return () => {
      unmounted = true;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (socket) socket.close(1000, 'Component unmounted');
    };
  }, []);

  return { unreadCount, refreshNotificationSummary };
}