
import { Capacitor, registerPlugin } from '@capacitor/core';

const CashfreeNative = registerPlugin('CashfreeNative');

let cashfreeSdkPromise = null;

export const loadCashfreeSdk = () => {
  if (window.Cashfree) {
    return Promise.resolve(window.Cashfree);
  }

  if (!cashfreeSdkPromise) {
    cashfreeSdkPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(
        'script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]'
      );

      if (existing) {
        if (window.Cashfree) {
          resolve(window.Cashfree);
          return;
        }

        existing.addEventListener('load', () => resolve(window.Cashfree));
        existing.addEventListener('error', reject);
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
      script.async = true;
      script.onload = () => resolve(window.Cashfree);
      script.onerror = () =>
        reject(new Error('Failed to load Cashfree Payment SDK.'));

      document.body.appendChild(script);
    });
  }

  return cashfreeSdkPromise;
};

export const triggerCashfreeCheckout = async ({
  paymentSessionId,
  orderId,
  environment = 'sandbox',
}) => {
  if (!paymentSessionId) {
    throw new Error('Cashfree payment session ID is required.');
  }

  // Android: use the native Cashfree Android SDK.
  if (
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === 'android'
  ) {
    if (!orderId) {
      throw new Error('Cashfree order ID is required for Android checkout.');
    }

    const result = await CashfreeNative.startPayment({
      paymentSessionId,
      orderId,
      environment,
    });

    if (result?.status === 'FAILED') {
      throw new Error(result.message || 'Cashfree payment failed.');
    }

    if (result?.status === 'VERIFY') {
      return result;
    }

    throw new Error('Unexpected Cashfree payment response.');
  }

  // Website: preserve the existing Cashfree Web SDK checkout.
  const CashfreeConstructor = await loadCashfreeSdk();

  if (typeof CashfreeConstructor !== 'function') {
    throw new Error('Cashfree SDK is not available.');
  }

  const mode =
    (environment || '').toLowerCase() === 'production'
      ? 'production'
      : 'sandbox';

  const cashfree = CashfreeConstructor({ mode });

  return cashfree.checkout({
    paymentSessionId,
    redirectTarget: '_self',
  });
};
