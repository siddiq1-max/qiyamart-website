import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { 
  FiCheckCircle, 
  FiAlertCircle, 
  FiAlertTriangle, 
  FiInfo, 
  FiHelpCircle,
  FiX 
} from 'react-icons/fi';

const PopupContext = createContext(null);

let globalPopupHandler = null;

/**
 * Global non-hook APIs callable anywhere (including event handlers, utils, or outside React tree).
 */
export const showPopup = (options) => {
  if (globalPopupHandler?.popup) {
    return globalPopupHandler.popup(options);
  }
  return Promise.resolve(true);
};

export const showConfirm = (options) => {
  if (globalPopupHandler?.confirm) {
    return globalPopupHandler.confirm(options);
  }
  return Promise.resolve(false);
};

export const showSuccess = (message, title = 'Success') => {
  return showPopup({ title, message, type: 'success' });
};

export const showError = (message, title = 'Attention') => {
  return showPopup({ title, message, type: 'error' });
};

export const showWarning = (message, title = 'Notice') => {
  return showPopup({ title, message, type: 'warning' });
};

export const showInfo = (message, title = 'Notice') => {
  return showPopup({ title, message, type: 'info' });
};

export const usePopup = () => {
  const context = useContext(PopupContext);
  if (!context) {
    return {
      showPopup,
      showConfirm,
      showSuccess,
      showError,
      showWarning,
      showInfo,
    };
  }
  return context;
};

export const PopupProvider = ({ children }) => {
  const [currentModal, setCurrentModal] = useState(null);
  const queueRef = useRef([]);
  const confirmBtnRef = useRef(null);

  const processNextInQueue = useCallback(() => {
    if (queueRef.current.length > 0) {
      const next = queueRef.current.shift();
      setCurrentModal(next);
    } else {
      setCurrentModal(null);
    }
  }, []);

  const openModal = useCallback((config) => {
    return new Promise((resolve) => {
      const modalItem = {
        ...config,
        id: Math.random().toString(36).substring(2, 9),
        resolve,
      };

      setCurrentModal((existing) => {
        if (!existing) {
          return modalItem;
        }
        queueRef.current.push(modalItem);
        return existing;
      });
    });
  }, []);

  const handleClose = useCallback((result = false) => {
    if (currentModal?.resolve) {
      currentModal.resolve(result);
    }
    processNextInQueue();
  }, [currentModal, processNextInQueue]);

  const popup = useCallback((options) => {
    const opts = typeof options === 'string' ? { message: options } : (options || {});
    return openModal({
      type: opts.type || 'info',
      title: opts.title || (opts.type === 'error' ? 'Attention' : opts.type === 'success' ? 'Success' : 'Notice'),
      message: opts.message || '',
      confirmText: opts.confirmText || 'Got it',
      isConfirm: false,
    });
  }, [openModal]);

  const confirm = useCallback((options) => {
    const opts = typeof options === 'string' ? { message: options } : (options || {});
    return openModal({
      type: opts.type || 'confirm',
      title: opts.title || 'Please Confirm',
      message: opts.message || '',
      confirmText: opts.confirmText || 'Confirm',
      cancelText: opts.cancelText || 'Cancel',
      isDestructive: Boolean(opts.isDestructive),
      isConfirm: true,
    });
  }, [openModal]);

  // Register global handler & monkey-patch window.alert
  useEffect(() => {
    globalPopupHandler = { popup, confirm };

    const originalAlert = window.alert;
    window.alert = (message) => {
      const text = typeof message === 'object' ? JSON.stringify(message, null, 2) : String(message ?? '');
      const lower = text.toLowerCase();
      let type = 'info';
      let title = 'Notice';

      if (lower.includes('success') || lower.includes('confirmed') || lower.includes('refunded')) {
        type = 'success';
        title = 'Success';
      } else if (
        lower.includes('fail') ||
        lower.includes('error') ||
        lower.includes('invalid') ||
        lower.includes('sorry') ||
        lower.includes('cannot') ||
        lower.includes('rejected') ||
        lower.includes('problem')
      ) {
        type = 'error';
        title = 'Attention';
      } else if (lower.includes('warning') || lower.includes('caution') || lower.includes('closed') || lower.includes('only')) {
        type = 'warning';
        title = 'Notice';
      }

      popup({ title, message: text, type });
    };

    return () => {
      window.alert = originalAlert;
      globalPopupHandler = null;
    };
  }, [popup, confirm]);

  // Focus action button on modal open & handle Escape key
  useEffect(() => {
    if (currentModal) {
      const timer = setTimeout(() => {
        confirmBtnRef.current?.focus();
      }, 50);

      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          handleClose(false);
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [currentModal, handleClose]);

  const contextValue = {
    showPopup: popup,
    showConfirm: confirm,
    showSuccess: (msg, title) => popup({ message: msg, title: title || 'Success', type: 'success' }),
    showError: (msg, title) => popup({ message: msg, title: title || 'Attention', type: 'error' }),
    showWarning: (msg, title) => popup({ message: msg, title: title || 'Notice', type: 'warning' }),
    showInfo: (msg, title) => popup({ message: msg, title: title || 'Notice', type: 'info' }),
  };

  const getIconAndColors = (type, isDestructive) => {
    if (isDestructive) {
      return {
        badge: 'bg-rose-50 text-rose-600 border-rose-100',
        Icon: FiAlertCircle,
        confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/25',
      };
    }
    switch (type) {
      case 'success':
        return {
          badge: 'bg-emerald-50 text-emerald-600 border-emerald-100',
          Icon: FiCheckCircle,
          confirmBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25',
        };
      case 'error':
        return {
          badge: 'bg-rose-50 text-rose-600 border-rose-100',
          Icon: FiAlertCircle,
          confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/25',
        };
      case 'warning':
        return {
          badge: 'bg-amber-50 text-amber-600 border-amber-100',
          Icon: FiAlertTriangle,
          confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/25',
        };
      case 'confirm':
        return {
          badge: 'bg-emerald-50 text-emerald-600 border-emerald-100',
          Icon: FiHelpCircle,
          confirmBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25',
        };
      case 'info':
      default:
        return {
          badge: 'bg-blue-50 text-blue-600 border-blue-100',
          Icon: FiInfo,
          confirmBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25',
        };
    }
  };

  const currentTheme = currentModal ? getIconAndColors(currentModal.type, currentModal.isDestructive) : null;

  return (
    <PopupContext.Provider value={contextValue}>
      {children}

      <AnimatePresence>
        {currentModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => handleClose(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            {/* Modal Dialog */}
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              className="relative w-full max-w-sm sm:max-w-md bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-gray-100 p-6 sm:p-7 text-center overflow-hidden z-10"
              role="dialog"
              aria-modal="true"
            >
              {/* Top Close Button (for non-destructive or alerts) */}
              <button
                type="button"
                onClick={() => handleClose(false)}
                className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
                aria-label="Close"
              >
                <FiX className="w-5 h-5" />
              </button>

              {/* Icon Badge */}
              {currentTheme && (
                <div className={`w-14 h-14 mx-auto mb-4 rounded-2xl border flex items-center justify-center shadow-sm ${currentTheme.badge}`}>
                  <currentTheme.Icon className="w-7 h-7" />
                </div>
              )}

              {/* Title */}
              <h3 className="text-lg sm:text-xl font-extrabold text-gray-900 tracking-tight">
                {currentModal.title}
              </h3>

              {/* Message */}
              <div className="mt-2.5 text-sm sm:text-base text-gray-600 leading-relaxed max-h-60 overflow-y-auto px-1">
                {currentModal.message}
              </div>

              {/* Action Buttons */}
              <div className="mt-6">
                {currentModal.isConfirm ? (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => handleClose(false)}
                      className="w-full py-2.5 sm:py-3 px-4 rounded-xl font-bold text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 active:scale-[0.98] transition-all"
                    >
                      {currentModal.cancelText || 'Cancel'}
                    </button>
                    <button
                      ref={confirmBtnRef}
                      type="button"
                      onClick={() => handleClose(true)}
                      className={`w-full py-2.5 sm:py-3 px-4 rounded-xl font-bold text-sm shadow-md active:scale-[0.98] transition-all ${currentTheme.confirmBtn}`}
                    >
                      {currentModal.confirmText || 'Confirm'}
                    </button>
                  </div>
                ) : (
                  <button
                    ref={confirmBtnRef}
                    type="button"
                    onClick={() => handleClose(true)}
                    className={`w-full py-2.5 sm:py-3 px-4 rounded-xl font-bold text-sm shadow-md active:scale-[0.98] transition-all ${currentTheme.confirmBtn}`}
                  >
                    {currentModal.confirmText || 'Got it'}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </PopupContext.Provider>
  );
};
