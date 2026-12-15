import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FiArrowLeft,
  FiPlusCircle, 
  FiArrowUpRight, 
  FiArrowDownLeft, 
  FiLock, 
  FiRefreshCw, 
  FiX,
  FiClock,
  FiShield
} from 'react-icons/fi';
import { FaWallet } from 'react-icons/fa';
import api from '../services/api';
import { triggerCashfreeCheckout } from '../services/cashfree';

export default function WalletDashboardPage() {
  const navigate = useNavigate();

  const [wallet, setWallet] = useState({
    balance: 0.00,
    locked_balance: 0.00,
    currency: '₹',
    transactions: []
  });

  const [loading, setLoading] = useState(true);
  const [topUpAmount, setTopUpAmount] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch Wallet Balance & Transaction History
  const fetchWalletData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const response = await api.get('/wallet/');
      setWallet({
        balance: parseFloat(response.data.balance || 0),
        locked_balance: parseFloat(response.data.locked_balance || 0),
        currency: '₹',
        transactions: response.data.transactions || []
      });
    } catch (err) {
      console.error('Failed to load wallet:', err);
      setErrorMsg('Failed to load wallet data. Please refresh.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // The fetch helper updates loading/error/data state after the async request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchWalletData();
  }, []);

  // Handle Add Funds with Cashfree Checkout
  const handleTopUpSubmit = async (e) => {
    e.preventDefault();
    const amount = parseFloat(topUpAmount);

    if (!amount || amount <= 0) {
      setErrorMsg('Please enter a valid top-up amount.');
      return;
    }

    setIsProcessing(true);
    setErrorMsg('');

    try {
      const initRes = await api.post('/payments/cashfree/wallet/initiate/', { amount });
      const {
        payment_session_id,
        reference_id,
        environment,
      } = initRes.data;

      if (!payment_session_id) {
        throw new Error('Cashfree payment session was not returned.');
      }

      await triggerCashfreeCheckout({
        paymentSessionId: payment_session_id,
        orderId: reference_id,
        environment,
      });
    } catch (err) {
      console.error('Failed to initiate Cashfree wallet top-up:', err);
      setErrorMsg(err?.response?.data?.detail || err?.message || 'Failed to initialize payment.');
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-36 sm:pb-10 font-poppins">
      
      {/* Sticky Top Header */}
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button 
            onClick={() => navigate(-1)} 
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition cursor-pointer text-gray-700"
          >
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800 flex items-center gap-2">
            <FaWallet className="text-emerald-500" /> Digital Wallet
          </h1>
          <button 
            onClick={fetchWalletData} 
            disabled={loading}
            title="Refresh Wallet"
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition cursor-pointer text-gray-700"
          >
            <FiRefreshCw className={`text-sm ${loading ? 'animate-spin text-emerald-500' : ''}`} />
          </button>
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 space-y-4">
        
        {/* Error Notification Banner */}
        {errorMsg && (
          <div className="p-4 bg-rose-50 border border-rose-100 text-rose-600 text-xs font-semibold rounded-2xl flex items-center justify-between animate-fadeIn">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg('')} className="p-1 hover:text-rose-800 cursor-pointer">
              <FiX className="text-base" />
            </button>
          </div>
        )}

        {/* Primary Wallet Hero Card */}
        <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                <FiShield className="text-emerald-500" /> Total Balance
              </span>
              <div className="text-4xl sm:text-5xl font-black text-gray-900 mt-1 font-mono tracking-tight">
                {wallet.currency}{wallet.balance.toFixed(2)}
              </div>
              
              {wallet.locked_balance > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-100 text-amber-700 text-[11px] font-semibold mt-2">
                  <FiLock className="text-xs text-amber-500" />
                  <span>Locked in pending escrow: {wallet.currency}{wallet.locked_balance.toFixed(2)}</span>
                </div>
              )}
            </div>

            <button 
              onClick={() => {
                setErrorMsg('');
                setShowModal(true);
              }}
              className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-6 py-3 rounded-2xl transition text-xs shadow-xs flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <FiPlusCircle className="text-base" /> Add Funds
            </button>
          </div>
        </div>

        {/* Transaction History Section */}
        <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-xs space-y-4">
          <div className="flex justify-between items-center border-b border-gray-100 pb-3">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
              <FiClock className="text-gray-400" /> Recent Activity
            </h2>
            <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
              {wallet.transactions.length} Records
            </span>
          </div>

          <div className="space-y-2">
            {loading ? (
              <div className="py-12 text-center text-xs text-gray-400 animate-pulse flex flex-col items-center gap-2">
                <FiRefreshCw className="text-lg animate-spin text-emerald-500" />
                <span>Fetching transaction logs...</span>
              </div>
            ) : wallet.transactions.length === 0 ? (
              <div className="text-gray-400 text-xs text-center py-10 bg-gray-50 rounded-2xl border border-gray-100/60">
                No recent transactions found.
              </div>
            ) : (
              wallet.transactions.map((tx) => {
                const isCredit = tx.type === 'CREDIT' || tx.type === 'REFUND' || tx.type === 'TOPUP';
                const formattedAmount = parseFloat(tx.amount || 0).toFixed(2);
                const formattedDate = tx.created_at 
                  ? new Date(tx.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                  : tx.date;

                return (
                  <div 
                    key={tx.id || tx.tx_id} 
                    className="flex justify-between items-center bg-gray-50 p-3.5 rounded-2xl border border-gray-100/80 hover:bg-gray-100/60 transition"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2.5 rounded-xl text-base shrink-0 ${
                        isCredit 
                          ? 'bg-emerald-50 border border-emerald-100 text-emerald-600' 
                          : 'bg-rose-50 border border-rose-100 text-rose-500'
                      }`}>
                        {isCredit ? <FiArrowDownLeft /> : <FiArrowUpRight />}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-gray-800">{tx.description || tx.transaction_type}</h4>
                        <span className="text-[10px] text-gray-400">{formattedDate}</span>
                      </div>
                    </div>

                    <div className={`text-xs font-black font-mono ${isCredit ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {isCredit ? '+' : '-'}{wallet.currency}{formattedAmount}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Top-Up Modal Overlay */}
        {showModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
            <div className="p-6 rounded-3xl border border-gray-100 w-full max-w-md bg-white shadow-xl space-y-5 relative">
              
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <h3 className="text-xs font-extrabold text-gray-800 uppercase tracking-wider flex items-center gap-2">
                  <FiPlusCircle className="text-emerald-500 text-base" /> Top-Up Wallet
                </h3>
                <button 
                  onClick={() => setShowModal(false)}
                  className="p-1.5 text-gray-400 hover:text-gray-700 bg-gray-100 rounded-xl transition cursor-pointer"
                >
                  <FiX />
                </button>
              </div>

              <p className="text-gray-500 text-xs leading-relaxed">
                Enter the amount to credit your wallet balance securely via Cashfree (UPI, Card, NetBanking).
              </p>
              
              <form onSubmit={handleTopUpSubmit} className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
                    Amount ({wallet.currency})
                  </label>
                  <input 
                    type="number" 
                    min="1"
                    step="any"
                    value={topUpAmount}
                    onChange={(e) => setTopUpAmount(e.target.value)}
                    placeholder="e.g. 500" 
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-gray-800 focus:outline-none focus:border-emerald-500 text-xs font-semibold"
                    required
                  />
                </div>

                {/* Quick Select Preset Buttons */}
                <div className="grid grid-cols-4 gap-2">
                  {[100, 200, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTopUpAmount(amt.toString())}
                      className="py-2 bg-gray-50 hover:bg-emerald-50 text-gray-700 hover:text-emerald-600 border border-gray-200 hover:border-emerald-200 font-bold rounded-xl text-[11px] transition cursor-pointer"
                    >
                      +₹{amt}
                    </button>
                  ))}
                </div>

                <div className="flex gap-3 pt-2">
                  <button 
                    type="button" 
                    onClick={() => setShowModal(false)}
                    disabled={isProcessing}
                    className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-3 rounded-2xl transition text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    disabled={isProcessing}
                    className="flex-1 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold py-3 rounded-2xl transition text-xs shadow-xs cursor-pointer"
                  >
                    {isProcessing ? 'Processing...' : 'Proceed to Pay'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}