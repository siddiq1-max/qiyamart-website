import React from 'react';
import { FiBell, FiBellOff, FiX } from 'react-icons/fi';

/**
 * Shown while notifications are not allowed on this device.
 *  - status 'default': we have not asked yet -> "Turn on" opens the system permission prompt
 *  - status 'denied' : the user (or system) blocked them -> explain how to switch them back on
 */
export default function NotificationPermissionBanner({ status, native, busy, onEnable, onRecheck, onDismiss }) {
  const blocked = status === 'denied';

  return (
    <div
      role="alert"
      className="fixed z-[70] left-3 right-3 bottom-20 sm:left-auto sm:right-4 sm:bottom-4 sm:w-96 rounded-2xl bg-white border border-emerald-100 shadow-2xl shadow-emerald-900/10 p-4 font-poppins"
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Remind me later"
        className="absolute top-2.5 right-2.5 p-1 rounded-lg text-gray-400 hover:bg-gray-100 cursor-pointer"
      >
        <FiX />
      </button>

      <div className="flex items-start gap-3 pr-5">
        <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${blocked ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'}`}>
          {blocked ? <FiBellOff /> : <FiBell />}
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-black text-gray-900">
            {blocked ? 'Notifications are turned off' : 'Turn on notifications'}
          </h3>
          <p className="mt-0.5 text-xs text-gray-500 leading-relaxed">
            {blocked
              ? 'You will miss order updates, delivery alerts and offers.'
              : 'Get order updates, delivery alerts and offers as soon as they happen.'}
          </p>
        </div>
      </div>

      {blocked ? (
        <div className="mt-3 space-y-3">
          <ol className="text-[11px] text-gray-600 leading-relaxed list-decimal pl-4 space-y-0.5 bg-gray-50 rounded-xl py-2.5 pr-3">
            {native ? (
              <>
                <li>Open your phone <b>Settings</b> → <b>Apps</b> → <b>Qiyam Mart</b></li>
                <li>Tap <b>Notifications</b></li>
                <li>Turn <b>Allow notifications</b> on</li>
              </>
            ) : (
              <>
                <li>Click the <b>lock / settings icon</b> next to the web address</li>
                <li>Set <b>Notifications</b> to <b>Allow</b></li>
                <li>Come back here and press <b>Check again</b></li>
              </>
            )}
          </ol>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onRecheck}
              disabled={busy}
              className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Checking…' : 'Check again'}
            </button>
            <button type="button" onClick={onDismiss} className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold cursor-pointer">
              Later
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onEnable}
            disabled={busy}
            className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-md shadow-emerald-500/20 disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Turning on…' : 'Turn on'}
          </button>
          <button type="button" onClick={onDismiss} className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold cursor-pointer">
            Not now
          </button>
        </div>
      )}
    </div>
  );
}