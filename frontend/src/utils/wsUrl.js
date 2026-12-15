// Address of the notifications WebSocket (the server listens on /ws/notifications/).
// VITE_WS_URL may be given with or without the trailing "/ws"; if it is not set at all, the address is
// derived from VITE_API_URL (http -> ws, "/api/v1" removed).

export const getNotificationSocketUrl = (token) => {
  let base = (import.meta.env.VITE_WS_URL || '').trim();

  if (!base) {
    const api = (import.meta.env.VITE_API_URL || '').trim();
    base = api ? api.replace(/^http/i, 'ws').replace(/\/api\/v\d+\/?$/i, '') : 'wss://api.qiyammart.com';
  }

  base = base.replace(/\/+$/, '');
  if (!/\/ws$/i.test(base)) base += '/ws';

  return `${base}/notifications/?token=${encodeURIComponent(token)}`;
};