import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FiCheckCircle, FiXCircle, FiClock, FiArrowRight } from 'react-icons/fi';

export default function PaymentResultPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = params.get('status');
  const purpose = params.get('purpose');
  const orderId = params.get('order_id');

  const isSuccess = status === 'success';
  const isPending = status === 'pending';
  const title = isSuccess
    ? (purpose === 'WALLET_TOPUP' ? 'Wallet Top-Up Successful' : 'Payment Successful')
    : isPending
      ? 'Payment Status Pending'
      : 'Payment Failed or Cancelled';

  const description = isSuccess
    ? (purpose === 'WALLET_TOPUP'
      ? 'Your Qiyam Wallet has been credited successfully.'
      : 'Your payment was verified via Cashfree and your order has been placed.')
    : isPending
      ? 'We are still waiting for Cashfree to confirm the transaction. Please check your orders or wallet again shortly.'
      : 'No amount should be treated as paid unless payment verification succeeds. If your bank was charged, please contact support with your transaction reference.';

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5 font-poppins">
      <div className="w-full max-w-md bg-white rounded-3xl border border-gray-100 shadow-sm p-7 text-center space-y-5">
        {isSuccess ? (
          <FiCheckCircle className="mx-auto text-emerald-500 text-6xl" />
        ) : isPending ? (
          <FiClock className="mx-auto text-amber-500 text-6xl" />
        ) : (
          <FiXCircle className="mx-auto text-rose-500 text-6xl" />
        )}
        <div>
          <h1 className="text-xl font-black text-gray-900">{title}</h1>
          <p className="text-sm text-gray-500 mt-2 leading-relaxed">{description}</p>
        </div>
        {orderId && (
          <p className="text-xs text-gray-400 break-all">Order ID: {orderId}</p>
        )}
        <div className="space-y-2">
          <button
            onClick={() => navigate(purpose === 'WALLET_TOPUP' ? '/wallet' : '/orders', { replace: true })}
            className="w-full py-3.5 rounded-2xl bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-emerald-600 transition"
          >
            {purpose === 'WALLET_TOPUP' ? 'Open Wallet' : 'View Orders'}
            <FiArrowRight />
          </button>
          <button
            onClick={() => navigate('/', { replace: true })}
            className="w-full py-3 rounded-2xl bg-gray-100 text-gray-700 text-xs font-bold"
          >
            Back to Qiyam Mart
          </button>
        </div>
      </div>
    </div>
  );
}
