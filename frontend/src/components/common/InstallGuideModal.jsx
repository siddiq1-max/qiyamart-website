import React, { useState, useEffect } from 'react';
import { 
  FiX, 
  FiShare, 
  FiPlusSquare, 
  FiMoreVertical, 
  FiDownload, 
  FiSmartphone, 
  FiMonitor,
  FiCheckCircle
} from 'react-icons/fi';
import { showSuccess } from '../../context/PopupContext';

export default function InstallGuideModal({ isOpen, onClose }) {
  const [activeTab, setActiveTab] = useState('android');
  const [hasNativePrompt, setHasNativePrompt] = useState(false);

  // Detect user's OS
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const userAgent = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(userAgent) && !window.MSStream;
    const isAndroid = /Android/.test(userAgent);

    if (isIOS) {
      setActiveTab('ios');
    } else if (isAndroid) {
      setActiveTab('android');
    } else {
      setActiveTab('desktop');
    }

    setHasNativePrompt(Boolean(window.__deferredInstallPrompt));

    const handlePromptReady = () => setHasNativePrompt(true);
    window.addEventListener('pwa-install-ready', handlePromptReady);
    return () => window.removeEventListener('pwa-install-ready', handlePromptReady);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleNativePromptClick = async () => {
    const promptEvent = window.__deferredInstallPrompt;
    if (promptEvent && typeof promptEvent.prompt === 'function') {
      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === 'accepted') {
          window.__deferredInstallPrompt = null;
          setHasNativePrompt(false);
          showSuccess('Qiyam Mart has been installed successfully!', 'App Installed');
          onClose();
        }
      } catch (err) {
        console.warn('Native prompt failed:', err);
      }
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in font-poppins"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-gray-100 p-6 text-center animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-700 rounded-full hover:bg-gray-100 transition cursor-pointer"
          aria-label="Close"
        >
          <FiX className="w-5 h-5" />
        </button>

        {/* App Logo & Title */}
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-100 p-2 shadow-sm flex items-center justify-center mb-3">
            <img
              src="/favicon.png"
              alt="Qiyam Mart"
              className="w-full h-full object-contain"
            />
          </div>
          <h3 className="text-lg font-black text-gray-900">
            Install Qiyam Mart
          </h3>
          <p className="mt-1 text-xs text-gray-500 max-w-xs leading-relaxed">
            Add Qiyam Mart to your home screen for fast 1-tap grocery orders and instant delivery updates!
          </p>
        </div>

        {/* Native Install Button if browser supports it */}
        {hasNativePrompt && (
          <div className="mt-4 mb-2">
            <button
              type="button"
              onClick={handleNativePromptClick}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white rounded-2xl font-black text-xs shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <FiDownload className="text-base" />
              <span>Install App Directly</span>
            </button>
            <div className="relative my-3">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-100" /></div>
              <div className="relative flex justify-center text-[10px] text-gray-400 uppercase"><span className="bg-white px-2">or follow manual steps</span></div>
            </div>
          </div>
        )}

        {/* Platform Selection Tabs */}
        <div className="mt-4 flex rounded-xl bg-gray-100 p-1 text-xs font-bold text-gray-600">
          <button
            type="button"
            onClick={() => setActiveTab('android')}
            className={`flex-1 py-1.5 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'android' ? 'bg-white text-emerald-700 shadow-xs' : 'hover:text-gray-900'
            }`}
          >
            <FiSmartphone className="text-sm" /> Android
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ios')}
            className={`flex-1 py-1.5 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'ios' ? 'bg-white text-emerald-700 shadow-xs' : 'hover:text-gray-900'
            }`}
          >
            <FiSmartphone className="text-sm" /> iPhone / iPad
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('desktop')}
            className={`flex-1 py-1.5 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'desktop' ? 'bg-white text-emerald-700 shadow-xs' : 'hover:text-gray-900'
            }`}
          >
            <FiMonitor className="text-sm" /> PC / Mac
          </button>
        </div>

        {/* Step-by-Step Instructions based on active tab */}
        <div className="mt-3 text-left bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs text-gray-700 space-y-3">
          {activeTab === 'android' && (
            <>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">1</span>
                <div>
                  Tap the Chrome menu button <FiMoreVertical className="inline text-emerald-600 mx-0.5 text-sm" /> (three vertical dots at the top right).
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">2</span>
                <div>
                  Tap <b>"Install app"</b> or <b>"Add to Home screen"</b> from the menu list.
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">3</span>
                <div>
                  Tap <b>"Install"</b> to confirm. Qiyam Mart will appear on your home screen!
                </div>
              </div>
            </>
          )}

          {activeTab === 'ios' && (
            <>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">1</span>
                <div>
                  In Safari, tap the <b>Share</b> button <FiShare className="inline text-emerald-600 mx-1 text-sm" /> at the bottom of the screen.
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">2</span>
                <div>
                  Scroll down the share sheet and tap <b>"Add to Home Screen"</b> <FiPlusSquare className="inline text-emerald-600 mx-1 text-sm" />.
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">3</span>
                <div>
                  Tap <b>"Add"</b> in the top right corner. The app icon will be added to your home screen!
                </div>
              </div>
            </>
          )}

          {activeTab === 'desktop' && (
            <>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">1</span>
                <div>
                  Look at the right side of your browser URL/address bar for the <b>Install</b> icon <FiDownload className="inline text-emerald-600 mx-0.5 text-sm" />.
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">2</span>
                <div>
                  Click <b>"Install Qiyam Mart"</b> or open the browser menu (⋮) &rarr; <b>"Install Qiyam Mart"</b>.
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center shrink-0 text-[10px]">3</span>
                <div>
                  Qiyam Mart will open in its own clean window like a desktop app!
                </div>
              </div>
            </>
          )}
        </div>

        {/* Got It Button */}
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-3 px-4 bg-gray-900 hover:bg-black text-white rounded-xl font-bold text-xs shadow-md transition cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
