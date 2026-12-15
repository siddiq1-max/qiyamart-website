import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PushNotifications } from '@capacitor/push-notifications';
import { FiBell, FiCheckCircle } from 'react-icons/fi';
import { listenForForegroundMessages, requestPushToken } from '../../services/firebase';
import {
  ANDROID_CHANNEL_ID, getPushStatus, isNativeApp, requestPushPermission, saveDeviceToken,
} from '../../services/pushService';
import { openNotificationLink } from '../../utils/notificationLink';
import NotificationPermissionBanner from './NotificationPermissionBanner';

const SNOOZE_KEY = 'push_prompt_snooze_until';
const SNOOZE_MS = 24 * 60 * 60 * 1000;
const NO_PROMPT_PATHS = ['/login', '/delivery/register'];

const isSnoozed = () => Number(localStorage.getItem(SNOOZE_KEY) || 0) > Date.now();

/**
 * - Registers this device for push as soon as the user is logged in and has allowed notifications
 *   (web browser or the Android app), including right after logging in without a page reload.
 * - Shows a prompt while notifications are off, with the steps to turn them back on.
 * - Opens the page a notification points to when it is tapped (web, foreground and Android).
 */
export default function PushNotificationManager() {
  const navigate = useNavigate();
  const location = useLocation();
  const native = isNativeApp();

  // Re-read on every navigation, so logging in (which changes pages) switches push on straight away.
  const sessionToken = localStorage.getItem('access_token');
  const promptAllowedHere = !NO_PROMPT_PATHS.some((path) => location.pathname.startsWith(path));

  const [status, setStatus] = useState('checking'); // checking | granted | default | denied | unsupported
  const [snoozed, setSnoozed] = useState(isSnoozed());
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((next) => {
    setToast(next);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Make this device receive pushes (permission must already be granted).
  const activate = useCallback(async () => {
    try {
      if (native) {
        await PushNotifications.createChannel({
          id: ANDROID_CHANNEL_ID, name: 'Qiyam Mart', description: 'Orders, delivery and offers',
          importance: 5, visibility: 1, vibration: true,
        }).catch(() => {});
        await PushNotifications.register();   // the token arrives in the 'registration' listener below
      } else {
        const token = await requestPushToken({ askPermission: false });
        if (token) await saveDeviceToken(token, 'WEB');
      }
    } catch (error) {
      console.warn('Push registration failed.', error);
    }
  }, [native]);

  // Find out the permission state and, if allowed, register the device.
  useEffect(() => {
    if (!sessionToken) return undefined;
    let alive = true;
    (async () => {
      const current = await getPushStatus().catch(() => 'unsupported');
      if (!alive) return;
      setStatus(current);
      if (current === 'granted') await activate();
    })();
    return () => { alive = false; };
  }, [sessionToken, activate]);

  // Coming back from the browser / phone settings: pick up a permission that was just switched on.
  const recheck = useCallback(async () => {
    const current = await getPushStatus().catch(() => 'unsupported');
    setStatus((previous) => {
      if (previous !== 'granted' && current === 'granted') {
        activate();
        showToast({ title: 'Notifications are on', body: 'You will now get order updates and offers.', ok: true });
      }
      return current;
    });
  }, [activate, showToast]);

  useEffect(() => {
    if (!sessionToken) return undefined;
    const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [sessionToken, recheck]);

  // Incoming / tapped notifications.
  useEffect(() => {
    if (!sessionToken) return undefined;
    let cleanup = () => {};
    const chime = () => {
      try { new Audio('/notification.mp3').play().catch(() => {}); } catch { /* sound blocked */ }
    };

    (async () => {
      if (native) {
        const handles = await Promise.all([
          PushNotifications.addListener('registration', (result) => {
            saveDeviceToken(result.value, 'ANDROID').catch((error) => console.warn('Could not save device token.', error));
          }),
          PushNotifications.addListener('registrationError', (error) => console.warn('Push registration error.', error)),
          // app is open: Android does not draw a banner, so show our own
          PushNotifications.addListener('pushNotificationReceived', (notification) => {
            chime();
            window.dispatchEvent(new Event('notificationsChanged'));
            showToast({ title: notification.title, body: notification.body, link: notification.data?.link });
          }),
          // the user tapped a notification (app closed, in the background or open)
          PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
            window.dispatchEvent(new Event('notificationsChanged'));
            openNotificationLink(navigate, action.notification?.data?.link);
          }),
        ]);
        cleanup = () => handles.forEach((handle) => handle.remove());
        return;
      }

      try {
        const unsubscribe = await listenForForegroundMessages((payload) => {
          const notification = payload.notification;
          chime();
          if (notification && Notification.permission === 'granted') {
            const shown = new Notification(notification.title, { body: notification.body, icon: '/favicon.ico', data: payload.data });
            shown.onclick = () => {
              window.focus();
              openNotificationLink(navigate, payload.data?.link);
            };
          }
          window.dispatchEvent(new Event('notificationsChanged'));
        });
        cleanup = () => unsubscribe?.();
      } catch (error) {
        console.warn('Push notifications were not configured.', error);
      }
    })();

    return () => cleanup();
  }, [sessionToken, native, navigate, showToast]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const result = await requestPushPermission();
      setStatus(result);
      if (result === 'granted') {
        await activate();
        showToast({ title: 'Notifications are on', body: 'You will now get order updates and offers.', ok: true });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRecheck = async () => {
    setBusy(true);
    try { await recheck(); } finally { setBusy(false); }
  };

  const handleDismiss = () => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    setSnoozed(true);
  };

  const showBanner = Boolean(sessionToken) && promptAllowedHere && !snoozed && (status === 'default' || status === 'denied');

  return (
    <>
      {showBanner && (
        <NotificationPermissionBanner
          status={status}
          native={native}
          busy={busy}
          onEnable={handleEnable}
          onRecheck={handleRecheck}
          onDismiss={handleDismiss}
        />
      )}

      {toast && (
        <button
          type="button"
          onClick={() => {
            if (toast.link) openNotificationLink(navigate, toast.link);
            setToast(null);
          }}
          className="fixed z-[80] top-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-96 text-left flex items-start gap-3 rounded-2xl bg-white border border-emerald-100 shadow-2xl p-3.5 font-poppins cursor-pointer"
        >
          <span className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            {toast.ok ? <FiCheckCircle /> : <FiBell />}
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-black text-gray-900 truncate">{toast.title}</span>
            {toast.body && <span className="block text-[11px] text-gray-500 leading-snug line-clamp-2">{toast.body}</span>}
          </span>
        </button>
      )}
    </>
  );
}