import React, { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import InstallPromptBanner from './InstallPromptBanner';

const INSTALL_SNOOZE_KEY = 'pwa_install_snooze_until';
const SNOOZE_MS = 2 * 24 * 60 * 60 * 1000; // Snooze for 2 days if dismissed
const NO_PROMPT_PATHS = ['/login', '/delivery', '/admin', '/checkout'];

const isSnoozed = () => {
  try {
    return Number(localStorage.getItem(INSTALL_SNOOZE_KEY) || 0) > Date.now();
  } catch (e) {
    return false;
  }
};

const isAlreadyInstalled = () => {
  if (typeof window === 'undefined') return false;
  // Check standalone display mode (PWA installed and opened from home screen)
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
  const isIOSStandalone = window.navigator?.standalone === true;
  return Boolean(isStandalone || isIOSStandalone);
};

export default function InstallPromptManager() {
  const location = useLocation();
  const [deferredPrompt, setDeferredPrompt] = useState(
    () => (typeof window !== 'undefined' ? window.__deferredInstallPrompt : null)
  );
  const [snoozed, setSnoozed] = useState(isSnoozed());
  const [visible, setVisible] = useState(false);
  const deferredPromptRef = useRef(
    typeof window !== 'undefined' ? window.__deferredInstallPrompt : null
  );

  // 1. ONLY show on website: Never show inside the native Android/iOS APK app
  const isNativeApp = Capacitor.isNativePlatform();

  // 2. Do not show if already running as installed shortcut on home screen
  const installed = isAlreadyInstalled();

  // 3. Exclude admin, checkout, partner, and login flows
  const promptAllowedHere = !NO_PROMPT_PATHS.some((path) => location.pathname.startsWith(path));

  // Detect iOS Safari
  const isIOS = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

  useEffect(() => {
    if (isNativeApp || installed) return;

    if (window.__deferredInstallPrompt) {
      deferredPromptRef.current = window.__deferredInstallPrompt;
      setDeferredPrompt(window.__deferredInstallPrompt);
      if (!isSnoozed()) {
        setVisible(true);
      }
    }

    const handleBeforeInstallPrompt = (e) => {
      // Prevent standard browser mini-infobar
      e.preventDefault();
      window.__deferredInstallPrompt = e;
      deferredPromptRef.current = e;
      setDeferredPrompt(e);
      // Ensure banner becomes visible once prompt event is caught
      if (!isSnoozed()) {
        setVisible(true);
      }
    };

    const handlePromptReady = (e) => {
      const evt = e.detail || window.__deferredInstallPrompt;
      deferredPromptRef.current = evt;
      setDeferredPrompt(evt);
      if (!isSnoozed()) {
        setVisible(true);
      }
    };

    const handleAppInstalled = () => {
      window.__deferredInstallPrompt = null;
      deferredPromptRef.current = null;
      setDeferredPrompt(null);
      setVisible(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pwa-install-ready', handlePromptReady);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Also show for website visitors after a gentle 2-second delay if not snoozed
    const timer = setTimeout(() => {
      if (!isSnoozed() && !isAlreadyInstalled() && !Capacitor.isNativePlatform()) {
        setVisible(true);
      }
    }, 2000);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pwa-install-ready', handlePromptReady);
      window.removeEventListener('appinstalled', handleAppInstalled);
      clearTimeout(timer);
    };
  }, [isNativeApp, installed]);

  const handleInstall = () => {
    const promptEvent = deferredPrompt || deferredPromptRef.current;
    if (promptEvent && typeof promptEvent.prompt === 'function') {
      promptEvent.prompt();
      promptEvent.userChoice
        .then(({ outcome }) => {
          if (outcome === 'accepted') {
            handleDismiss();
          }
        })
        .catch(() => {});
      setDeferredPrompt(null);
      deferredPromptRef.current = null;
      return true;
    }
    // Return false to indicate manual instructions should be shown
    return false;
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem(INSTALL_SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    } catch (e) {}
    setSnoozed(true);
    setVisible(false);
  };

  // Only show on the website, on allowed routes, when not snoozed and not already installed
  if (isNativeApp || installed || snoozed || !promptAllowedHere || !visible) {
    return null;
  }

  return (
    <InstallPromptBanner
      onInstall={handleInstall}
      onDismiss={handleDismiss}
      isIOS={isIOS}
    />
  );
}
