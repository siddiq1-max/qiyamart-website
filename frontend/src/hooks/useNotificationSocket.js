import { useEffect, useRef } from 'react';
import { getNotificationSocketUrl } from '../utils/wsUrl';

export const useNotificationSocket = (onNotificationReceived) => {
  const ws = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem('access_token') || localStorage.getItem('token');
    
    // Do not attempt connection if unauthenticated
    if (!token) return;

    // Use current host or environment configuration
    const wsUrl = getNotificationSocketUrl(token);

    const connect = () => {
      ws.current = new WebSocket(wsUrl);

      ws.current.onopen = () => {
        console.log('Real-time Notifications Connected');
      };

      ws.current.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.event === 'NEW_NOTIFICATION' && onNotificationReceived) {
            onNotificationReceived(data.notification);
          }
        } catch (err) {
          console.error('Error parsing WebSocket message:', err);
        }
      };

      ws.current.onerror = (error) => {
        console.error('Notification WebSocket Error:', error);
      };

      ws.current.onclose = (e) => {
        // Auto-reconnect after 3 seconds if disconnected abruptly
        if (!e.wasClean) {
          setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      if (ws.current) {
        ws.current.close(1000, 'Component unmounted');
      }
    };
  }, [onNotificationReceived]);
};