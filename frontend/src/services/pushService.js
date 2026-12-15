import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import api from './api';
import { getWebPushStatus } from './firebase';

export const isNativeApp = () => Capacitor.isNativePlatform();

// One Android notification channel for everything (importance 5 = heads-up banner + sound).
// The server names the same channel in every push (see notifications.services).
export const ANDROID_CHANNEL_ID = 'qiyam_default';

const fromNative = (receive) => (receive === 'granted' ? 'granted' : receive === 'denied' ? 'denied' : 'default');

/** 'granted' | 'default' (not asked yet) | 'denied' (blocked) | 'unsupported' */
export async function getPushStatus() {
  if (isNativeApp()) {
    const permission = await PushNotifications.checkPermissions();
    return fromNative(permission.receive);
  }
  return getWebPushStatus();
}

/** Ask the user for permission. Call this from a button press. */
export async function requestPushPermission() {
  if (isNativeApp()) {
    const permission = await PushNotifications.requestPermissions();
    return fromNative(permission.receive);
  }
  if (!('Notification' in window)) return 'unsupported';
  const result = await Notification.requestPermission();
  return result === 'granted' ? 'granted' : result === 'denied' ? 'denied' : 'default';
}

let inFlight = null;

/** Save this device's push token for the logged-in user (skips if already saved for them). */
export async function saveDeviceToken(token, platform) {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const sessionToken = localStorage.getItem('access_token') || '';
  const userId = String(user.id || sessionToken);
  const tokenKey = `fcm_registered_token_${platform}`;
  const userKey = `fcm_registered_user_${platform}`;

  if (localStorage.getItem(tokenKey) === token && localStorage.getItem(userKey) === userId) return;
  if (inFlight) return inFlight;

  inFlight = api
    .post('/notifications/devices/', {
      token,
      platform,
      device_name: (isNativeApp() ? `Android app ${Capacitor.getPlatform()}` : navigator.userAgent).slice(0, 120),
    })
    .then(() => {
      localStorage.setItem(tokenKey, token);
      localStorage.setItem(userKey, userId);
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}