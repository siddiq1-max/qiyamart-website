import { showInfo, showSuccess } from '../../context/PopupContext';
import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Link } from 'react-router-dom';
import { FiTruck, FiShield, FiCheckCircle, FiPhone, FiMail, FiArrowUp, FiDownload } from 'react-icons/fi';
import InstallGuideModal from './InstallGuideModal';

const FooterLink = ({ to, children }) => (
  <li>
    <Link to={to} className="text-xs text-gray-500 hover:text-emerald-600 transition">
      {children}
    </Link>
  </li>
);

const Column = ({ title, children }) => (
  <div>
    <h4 className="text-[11px] font-black uppercase tracking-wider text-gray-800 mb-3">{title}</h4>
    <ul className="space-y-2">{children}</ul>
  </div>
);

/**
 * Site footer. Everything comes from existing data: store settings (name, support phone/email,
 * delivery thresholds) and the main categories from the catalog API.
 */
export const Footer = ({ storeSettings = {}, categories = [] }) => {
  const storeName = storeSettings.store_name || 'Qiyam Mart';
  const phone = (storeSettings.support_phone || '+91 96453 45333').trim();
  const email = (storeSettings.support_email || 'qiyammartonline@gmail.com').trim();
  const gstNumber = storeSettings.gst_number || '32CLRPM8316H1ZT';
  const storeTiming = storeSettings.store_timing || '8:00 AM - 10:00 PM';
  const storeAddress = storeSettings.store_address || 'Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323';
  const minOrder = Number(storeSettings.min_order_amount);
  const freeAbove = Number(storeSettings.free_delivery_above);
  const year = new Date().getFullYear();
  const isNativeApp = Capacitor.isNativePlatform();
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(
    () => (typeof window !== 'undefined' ? window.__deferredInstallPrompt : null)
  );
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  useEffect(() => {
    if (isNativeApp || typeof window === 'undefined') return undefined;

    if (window.__deferredInstallPrompt) {
      setDeferredInstallPrompt(window.__deferredInstallPrompt);
    }

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      window.__deferredInstallPrompt = event;
      setDeferredInstallPrompt(event);
    };

    const handlePromptReady = (event) => {
      setDeferredInstallPrompt(event.detail || window.__deferredInstallPrompt);
    };

    const handleAppInstalled = () => {
      window.__deferredInstallPrompt = null;
      setDeferredInstallPrompt(null);
      setShowInstallGuide(false);
      showSuccess('Qiyam Mart has been added to your home screen!', 'App Installed');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pwa-install-ready', handlePromptReady);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pwa-install-ready', handlePromptReady);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [isNativeApp]);

  const handleInstallWebApp = async () => {
    // 1. Check if already running in standalone PWA mode
    const isStandalone = typeof window !== 'undefined' && (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator?.standalone === true
    );
    if (isStandalone) {
      showInfo('Qiyam Mart is already installed and running on your device.', 'Already Installed');
      return;
    }

    // 2. Try the native browser install prompt if available
    const promptEvent = deferredInstallPrompt || window.__deferredInstallPrompt;
    if (promptEvent && typeof promptEvent.prompt === 'function') {
      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === 'accepted') {
          window.__deferredInstallPrompt = null;
          setDeferredInstallPrompt(null);
          showSuccess('Qiyam Mart web app has been installed successfully!', 'Installation Complete');
          return;
        }
      } catch (err) {
        console.warn('Native prompt failed:', err);
      }
    }

    // 3. Fallback: Show the guided Install modal with exact steps for Android/iOS/Desktop
    setShowInstallGuide(true);
  };

  const perks = [
    { icon: FiTruck, title: 'Fast Delivery', text: Number.isFinite(freeAbove) && freeAbove > 0 ? `Free delivery above ₹${freeAbove}` : 'Delivered to your doorstep' },
    { icon: FiCheckCircle, title: 'Quality . Goodness . Trust', text: 'Carefully picked groceries every day' },
    { icon: FiShield, title: 'Secure Payments', text: 'Safe and trusted checkout' },
  ];

  return (
    <footer className="mt-8 bg-white border-t border-gray-100 font-poppins pb-36 sm:pb-6" aria-label="Site footer">
      {/* Highlights */}
      <div className="max-w-6xl mx-auto px-4 pt-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {perks.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-center gap-3 rounded-2xl bg-emerald-50/60 border border-emerald-100/70 px-4 py-3">
              <span className="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <Icon />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-800">{title}</p>
                <p className="text-[11px] text-gray-500 leading-snug">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Link columns */}
      <div className="max-w-6xl mx-auto px-4 py-8 grid grid-cols-2 md:grid-cols-12 gap-x-6 gap-y-8">
        <div className="col-span-2 md:col-span-4">
          <Link to="/" className="inline-block hover:opacity-90 transition mb-2" aria-label="Qiyam Mart Home">
            <img src="/logo.webp" alt="Qiyam Mart" className="h-10 w-auto object-contain" />
          </Link>
          <p className="mt-2 text-xs text-gray-500 leading-relaxed max-w-xs">
            Your neighbourhood supermarket, online. Fresh fruits, vegetables, dairy and everyday essentials delivered to your door.
          </p>

          {(phone || email) && (
            <ul className="mt-4 space-y-2">
              {phone && (
                <li>
                  <a href={`tel:${phone.replace(/\s+/g, '')}`} className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 hover:text-emerald-600">
                    <FiPhone className="text-emerald-500" /> {phone}
                  </a>
                </li>
              )}
              {email && (
                <li>
                  <a href={`mailto:${email}`} className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 hover:text-emerald-600 break-all">
                    <FiMail className="text-emerald-500" /> {email}
                  </a>
                </li>
              )}
              <li className="text-[11px] font-mono text-gray-500 pt-1">
                GSTIN: <span className="font-semibold text-gray-700">{gstNumber}</span>
              </li>
              <li className="text-[11px] text-gray-500 pt-0.5">
                Offline Store: <span className="font-semibold text-gray-700">{storeTiming}</span>
              </li>
              <li className="text-[11px] text-gray-500 pt-1 leading-snug">
                {storeAddress}
              </li>
            </ul>
          )}
          {Number.isFinite(minOrder) && minOrder > 0 && (
            <p className="mt-3 text-[11px] text-gray-400">Minimum order ₹{minOrder}</p>
          )}
        </div>

        <div className="md:col-span-2">
          <Column title="Categories">
            {categories.slice(0, 6).map((cat) => (
              <FooterLink key={cat.id} to={`/shop?category=${encodeURIComponent(cat.slug)}`}>{cat.name}</FooterLink>
            ))}
            <FooterLink to="/shop"><span className="font-bold text-emerald-600">All categories</span></FooterLink>
          </Column>
        </div>

        <div className="md:col-span-2">
          <Column title="My Account">
            <FooterLink to="/orders">My Orders</FooterLink>
            <FooterLink to="/wishlist">Wishlist</FooterLink>
            <FooterLink to="/wallet">Wallet</FooterLink>
            <FooterLink to="/addresses">Saved Addresses</FooterLink>
            <FooterLink to="/profile">Profile</FooterLink>
          </Column>
        </div>

        <div className="md:col-span-2">
          <Column title="Help & Support">
            <FooterLink to="/contact-us">Contact Us</FooterLink>
            <FooterLink to="/support">Help Center</FooterLink>
            <FooterLink to="/tickets/new">Raise a Ticket</FooterLink>
            <FooterLink to="/tickets">My Tickets</FooterLink>
          </Column>
        </div>

        <div className="md:col-span-2">
          <Column title="Policy & Legal">
            <FooterLink to="/contact-us">Contact Us</FooterLink>
            <FooterLink to="/terms-and-conditions">Terms &amp; Conditions</FooterLink>
            <FooterLink to="/refunds-and-cancellations">Refunds &amp; Cancellations</FooterLink>
            <FooterLink to="/privacypolicy">Privacy Policy</FooterLink>
          </Column>
        </div>
      </div>

      {/* App download links: website only */}
      {!isNativeApp && (
        <div className="max-w-6xl mx-auto px-4 pb-6">
          <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h4 className="text-sm font-black text-gray-900">Get the Qiyam Mart App</h4>
              <p className="mt-1 text-xs text-gray-500">
                Shop faster and enjoy a smoother experience on your phone.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="https://play.google.com/store/apps/details?id=com.qiyammart.app"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Download Qiyam Mart on Google Play"
                className="inline-flex min-w-[150px] items-center gap-3 rounded-xl bg-black px-4 py-2.5 text-left text-white shadow-sm hover:bg-gray-800 transition"
              >
                <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" role="img" aria-label="Google Play logo">
                  <path fill="#34A853" d="M3.2 2.6c-.3.4-.5.9-.5 1.6v15.6c0 .7.2 1.2.5 1.6L12 12 3.2 2.6Z" />
                  <path fill="#4285F4" d="m3.2 21.4 11-6.3-2.2-3.1-8.8 9.4Z" />
                  <path fill="#FBBC04" d="m14.2 8.9-11-6.3L12 12l2.2-3.1Z" />
                  <path fill="#EA4335" d="m14.2 8.9 6.1 3.5c.9.5.9 1.4 0 1.9l-6.1 3.5L12 12l2.2-3.1Z" />
                </svg>
                <span className="flex flex-col leading-tight">
                  <span className="text-[9px] font-medium text-gray-300">GET IT ON</span>
                  <span className="text-sm font-bold">Google Play</span>
                </span>
              </a>
              <button
                type="button"
                onClick={handleInstallWebApp}
                aria-label="Install Qiyam Mart on your iPhone or iPad"
                className="inline-flex min-w-[150px] items-center gap-3 rounded-xl bg-black px-4 py-2.5 text-left text-white shadow-sm hover:bg-gray-800 transition"
              >
                <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" role="img" aria-label="Apple logo">
                  <path fill="currentColor" d="M16.7 12.8c0-2 1.6-3 1.7-3.1-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.2.8-.7 0-1.7-.8-2.8-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.8-.4 6.9 1.1 9.1.7 1.1 1.5 2.3 2.6 2.2 1-.1 1.4-.7 2.7-.7 1.2 0 1.6.7 2.7.7 1.1 0 1.8-1.1 2.5-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2.7-1-2.7-4.1ZM14.6 6.7c.6-.8 1-1.9.9-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.8 1 .1 2.1-.5 2.8-1.2Z" />
                </svg>
                <span className="flex flex-col leading-tight">
                  <span className="text-[9px] font-medium text-gray-300">INSTALL ON</span>
                  <span className="text-sm font-bold">iPhone / iPad</span>
                </span>
              </button>
              <button
                type="button"
                onClick={handleInstallWebApp}
                aria-label="Install Qiyam Mart website on your device"
                className="inline-flex min-w-[150px] items-center gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-left text-gray-800 shadow-sm hover:bg-emerald-50 transition"
              >
                <span className="h-7 w-7 shrink-0 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <FiDownload className="text-lg" />
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="text-[9px] font-medium text-gray-500">ADD TO HOME SCREEN</span>
                  <span className="text-sm font-bold">Install Web App</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom bar */}
      <div className="border-t border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
          <div className="space-y-1 text-center sm:text-left">
            <p className="text-[11px] text-gray-400">
              © {year} {storeName}. All rights reserved. • GSTIN: <span className="font-mono font-medium text-gray-500">{gstNumber}</span> • All prices in INR (₹)
            </p>
            <p className="text-[10px] text-gray-400 flex items-center justify-center sm:justify-start gap-1.5">
              <FiShield className="text-emerald-500 shrink-0" />
              <span>100% Secure 256-Bit SSL Encrypted Payments via UPI, Cards &amp; NetBanking</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gray-500 hover:text-emerald-600 transition cursor-pointer"
          >
            <FiArrowUp /> Back to top
          </button>
        </div>
      </div>
      {/* Install Guide Modal */}
      <InstallGuideModal
        isOpen={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
      />
    </footer>
  );
};

export default Footer;