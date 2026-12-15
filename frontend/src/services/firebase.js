import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAGrQFpeQKaQX-eYUSCFfOWFWqZbxeGuZ4',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'qiyammart-85561.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'qiyammart-85561',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'qiyammart-85561.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '58784903569',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:58784903569:web:30ebbdad616537be5eea30',
};

const app = initializeApp(firebaseConfig);
const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;

export async function getFirebaseMessaging() {
  return (await isSupported()) ? getMessaging(app) : null;
}

/** 'granted' | 'default' | 'denied' | 'unsupported' for this browser. */
export async function getWebPushStatus() {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
  if (!(await isSupported())) return 'unsupported';
  return Notification.permission;
}

/**
 * Returns this browser's FCM token (or null). Only asks the user for permission when
 * `askPermission` is true - that must happen from a button click so the browser allows the prompt.
 * Saving the token on the server is done by the push manager, not here.
 */
export async function requestPushToken({ askPermission = true } = {}) {
  if (!('Notification' in window)) return null;

  let permission = Notification.permission;
  if (permission === 'default' && askPermission) permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;

  const messaging = await getFirebaseMessaging();
  if (!messaging) return null;

  try {
    // 1. Ensure service worker is registered
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    await navigator.serviceWorker.ready;

    // 2. Obtain token from Firebase
    const tokenOptions = { serviceWorkerRegistration: registration };
    if (vapidKey) {
      tokenOptions.vapidKey = vapidKey;
    }
    return (await getToken(messaging, tokenOptions)) || null;
  } catch (err) {
    console.error('Error acquiring FCM token (is VITE_FIREBASE_VAPID_KEY set?):', err);
    return null;
  }
}

export async function listenForForegroundMessages(callback) {
  const messaging = await getFirebaseMessaging();
  return messaging ? onMessage(messaging, callback) : undefined;
}