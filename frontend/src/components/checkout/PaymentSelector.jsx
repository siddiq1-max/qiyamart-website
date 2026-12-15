import React, { useState } from 'react';
import { FiCreditCard, FiSmartphone, FiDollarSign } from 'react-icons/fi';
import api from '../../services/api';
import { triggerCashfreeCheckout } from '../../services/cashfree';

export const PaymentSelector = ({ totalAmount, onSuccess }) => {
  const [processing, setProcessing] = useState(false);

  const handleCashfreeCheckout = async () => {
    setProcessing(true);
    try {
      const response = await api.post('/payments/cashfree/order/initiate/', {
        amount: totalAmount,
        payment_method: 'CASHFREE',
      });
      if (!response.data?.payment_session_id) throw new Error('Cashfree payment session was not returned.');
      await triggerCashfreeCheckout({
        paymentSessionId: response.data.payment_session_id,
        orderId: response.data.reference_id,
        environment: response.data.environment,
      });
      onSuccess?.(response.data.reference_id);
    } catch (error) {
      console.error('Cashfree checkout initialization failed:', error);
      setProcessing(false);
    }
  };

  return (
    <div className="bg-white rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.08)] p-6 pb-safe">
      <h3 className="text-lg font-black text-gray-900 mb-4 font-poppins">Select Payment Method</h3>
      <div className="space-y-3">
        <div className="w-full flex items-center p-4 border border-gray-200 rounded-2xl bg-gray-50">
          <div className="bg-white p-2 rounded-lg text-gray-700 mr-3"><FiDollarSign /></div>
          <div className="text-left flex-1">
            <p className="text-sm font-bold text-gray-900">Qiyam Wallet / COD</p>
            <p className="text-xs text-gray-500">Use the checkout page to apply wallet balance or choose COD.</p>
          </div>
        </div>

        <button
          onClick={handleCashfreeCheckout}
          disabled={processing}
          className="w-full flex items-center p-4 border border-gray-200 rounded-2xl hover:border-emerald-500 hover:bg-emerald-50 transition-all disabled:opacity-60 cursor-pointer"
        >
          <div className="bg-gray-100 p-2 rounded-lg text-gray-700 mr-3"><FiSmartphone /></div>
          <div className="text-left flex-1">
            <p className="text-sm font-bold text-gray-900">UPI / Cards / Netbanking</p>
            <p className="text-xs text-gray-500">Secure checkout powered by Cashfree</p>
          </div>
          <FiCreditCard className="text-emerald-500" />
        </button>
      </div>
    </div>
  );
};
