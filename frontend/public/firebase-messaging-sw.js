// public/firebase-messaging-sw.js
importScripts('https://www.gstatic.com/firebasejs/9.14.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.14.0/firebase-messaging-compat.js');

// Initialize Firebase inside the Service Worker
firebase.initializeApp({
  apiKey: "AIzaSyAGrQFpeQKaQX-eYUSCFfOWFWqZbxeGuZ4",
  authDomain: "qiyammart-85561.firebaseapp.com",
  projectId: "qiyammart-85561",
  storageBucket: "qiyammart-85561.firebasestorage.app",
  messagingSenderId: "58784903569",
  appId: "1:58784903569:web:30ebbdad616537be5eea30"
});

const messaging = firebase.messaging();

// 1. Background messages (tab closed / minimised).
// Messages that carry a `notification` block (all of ours do) are already displayed by the Firebase
// SDK, so only data-only messages are displayed here - this avoids showing every alert twice.
messaging.onBackgroundMessage((payload) => {
  if (payload.notification) return;

  const data = payload.data || {};
  const title = data.title || "Qiyam Mart";
  const body = data.body || "You have a new update!";

  self.registration.showNotification(title, {
    body,
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    data: { link: data.link || "/notifications" },
    tag: data.notification_id || data.order_id || "general-notification",
    renotify: true
  });
});

// 2. Tap handler: open the page the notification points to (set by the admin, or the default for
// that kind of message). Works for notifications shown by the SDK as well as our own.
function targetFor(notification) {
  const d = notification.data || {};
  const fcm = (d.FCM_MSG && d.FCM_MSG.data) || {};
  const link = d.link || fcm.link || d.url || '/notifications';
  try {
    return new URL(link, self.location.origin).href;   // paths become full addresses on this site
  } catch (e) {
    return self.location.origin + '/notifications';
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = targetFor(event.notification);
  const sameSite = new URL(target).origin === self.location.origin;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      if (sameSite) {
        for (const client of windowClients) {
          if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
            // reuse the open tab and move it to the target page
            return client.focus().then((focused) => (focused && 'navigate' in focused ? focused.navigate(target) : focused));
          }
        }
      }
      return clients.openWindow ? clients.openWindow(target) : undefined;
    })
  );
});

// PWA installability fetch handler
self.addEventListener('fetch', () => {
  // Pass-through fetch handler for PWA criteria
});
