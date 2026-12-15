import React, { useState } from 'react';
import { FiX, FiShare, FiPlusSquare, FiMoreVertical, FiCheck } from 'react-icons/fi';

export default function InstallPromptBanner({ onInstall, onDismiss, isIOS = false }) {
  const [showInstructions, setShowInstructions] = useState(false);

  const handleInstallClick = () => {
    // If the browser provides the native install prompt, onInstall will trigger it
    const handled = onInstall();
    // If native prompt wasn't available (e.g. iOS or manual browser), show instructions
    if (!handled) {
      setShowInstructions(true);
    }
  };

  return (
    <>
      {/* Floating Installation Notification Banner */}
      <div
        role="alert"
        aria-live="polite"
        className="fixed z-[70] left-3 right-3 bottom-36 sm:left-auto sm:right-4 sm:bottom-4 sm:w-96 rounded-2xl bg-white border border-emerald-100 shadow-2xl shadow-emerald-950/15 p-4 font-poppins animate-fade-in"
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close"
          className="absolute top-2.5 right-2.5 p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition cursor-pointer"
        >
          <FiX className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3 pr-5">
          <img
            src="/favicon.png"
            alt="Qiyam Mart App"
            className="w-11 h-11 rounded-2xl object-contain shrink-0 border border-emerald-100 shadow-xs bg-emerald-50"
          />
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-gray-900 tracking-tight">
              Install Qiyam Mart App
            </h3>
            <p className="mt-0.5 text-xs text-gray-500 leading-snug">
              Add shortcut to your home screen for fast 1-tap grocery orders and instant delivery updates!
            </p>
          </div>
        </div>

        <div className="mt-3.5 flex gap-2">
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-bold shadow-md shadow-emerald-600/25 transition cursor-pointer"
          >
            Add to Home Screen
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold transition cursor-pointer"
          >
            Later
          </button>
        </div>
      </div>

      {/* Manual Add to Home Screen Instructions Modal (for iOS or browsers without native prompt) */}
      {showInstructions && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-gray-100 p-6 text-center font-poppins">
            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition"
              aria-label="Close"
            >
              <FiX className="w-5 h-5" />
            </button>

            <img
              src="/favicon.png"
              alt="Qiyam Mart"
              className="w-14 h-14 rounded-2xl mx-auto mb-3 object-contain border border-emerald-100 shadow-sm bg-emerald-50"
            />

            <h3 className="text-lg font-extrabold text-gray-900">
              Install Qiyam Mart
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Follow these simple steps in your browser:
            </p>

            <div className="mt-4 text-left space-y-3 bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs text-gray-700">
              {isIOS ? (
                <>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-[11px]">1</span>
                    <span>Tap the <b>Share</b> button <FiShare className="inline text-emerald-600 mx-1" /> in Safari’s bottom bar.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-[11px]">2</span>
                    <span>Scroll down and tap <b>'Add to Home Screen'</b> <FiPlusSquare className="inline text-emerald-600 mx-1" />.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-[11px]">3</span>
                    <span>Tap <b>Add</b> in the top-right corner.</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-[11px]">1</span>
                    <span>Tap the browser menu <FiMoreVertical className="inline text-emerald-600 mx-0.5" /> (three dots at top right).</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-[11px]">2</span>
                    <span>Select <b>'Install App'</b> or <b>'Add to Home screen'</b>.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-[11px]">3</span>
                    <span>Confirm to create the app shortcut!</span>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowInstructions(false);
                onDismiss();
              }}
              className="mt-5 w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-600/25 transition cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
