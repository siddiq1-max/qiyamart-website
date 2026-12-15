import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { FiPhone, FiBox } from 'react-icons/fi';

export const LiveTrackingMap = ({ orderId }) => {
  const [telemetry, setTelemetry] = useState({
    status: 'PACKING',
    lat: null,
    lng: null,
    eta: '-- mins'
  });

  const [connectionStatus, setConnectionStatus] = useState('CONNECTING');
  const socketRef = useRef(null);

  useEffect(() => {
    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token');

    if (!token || !orderId) {
      setConnectionStatus('AUTHENTICATION_REQUIRED');
      return;
    }

const wsBase = (
  import.meta.env.VITE_WS_URL || 'wss://api.qiyammart.com'
).replace(/\/$/, '');

const wsUrl =
  `${wsBase}/ws/track/order/` +
  `${encodeURIComponent(orderId)}/?token=${encodeURIComponent(token)}`;
    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      setConnectionStatus('CONNECTED');
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        setTelemetry((previous) => ({
          status: data.status ?? previous.status,
          lat: data.latitude ?? previous.lat,
          lng: data.longitude ?? previous.lng,
          eta: data.eta ?? previous.eta
        }));
      } catch (error) {
        console.error('Invalid tracking WebSocket message:', error);
      }
    };

    socket.onerror = () => {
      setConnectionStatus('ERROR');
    };

    socket.onclose = () => {
      setConnectionStatus('DISCONNECTED');
    };

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [orderId]);

  return (
    <div className="flex flex-col h-screen bg-gray-50 font-poppins">
      <div className="flex-1 w-full bg-gray-200 relative overflow-hidden">
        {telemetry.lat !== null && telemetry.lng !== null ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-500">
            Map Render Context Locked: [{telemetry.lat}, {telemetry.lng}]
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-emerald-50/40 p-6">
            <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-sm font-medium text-emerald-800">
              Locating your Delivery Agent...
            </p>
          </div>
        )}

        <p className="absolute top-4 left-4 text-xs bg-white px-3 py-2 rounded-lg shadow">
          Connection: {connectionStatus}
        </p>
      </div>

      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="bg-white rounded-t-[2.5rem] shadow-2xl p-6 border-t border-gray-100 pb-8 z-10"
      >
        <div className="flex justify-between items-center mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">
              {telemetry.status}
            </span>

            <h2 className="text-xl font-black text-gray-900 mt-2">
              Arriving in {telemetry.eta}
            </h2>
          </div>

          <motion.button
            whileTap={{ scale: 0.9 }}
            className="h-12 w-12 bg-gray-100 rounded-full flex items-center justify-center text-gray-700 hover:bg-emerald-50 hover:text-emerald-600 transition-colors"
          >
            <FiPhone className="text-lg" />
          </motion.button>
        </div>

        <div className="h-[1px] bg-gray-100 w-full mb-6" />

        <div className="flex items-center space-x-4">
          <div className="h-10 w-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white">
            <FiBox className="text-xl" />
          </div>

          <div>
            <p className="text-sm font-bold text-gray-800">
              Qiyam Partner Assigned
            </p>
            <p className="text-xs text-gray-400">
              Fresh products gathered and sanity checked
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
