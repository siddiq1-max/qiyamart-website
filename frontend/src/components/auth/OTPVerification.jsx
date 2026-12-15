import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { FiArrowLeft, FiAlertCircle, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { getGuestCart, clearGuestCart } from '../../utils/guestCart';

export const OTPVerification = ({ phone, initialCooldown = 60, onBack }) => {
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [countdown, setCountdown] = useState(initialCooldown);
  const navigate = useNavigate();
  const location = useLocation();

  // ⏱️ 60-second Resend Cooldown Countdown Timer
  useEffect(() => {
    if (countdown <= 0) return;

    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [countdown]);

  /** Merge items from guest cart into the server cart after login */
  const mergeGuestCart = async () => {
    const guestCart = getGuestCart();
    if (!guestCart.items || guestCart.items.length === 0) return;

    // Add each guest cart item to server cart sequentially
    for (const item of guestCart.items) {
      try {
        for (let i = 0; i < item.quantity; i++) {
          await api.post('/cart/update/', {
            product_id: item.product.id,
            action: 'ADD',
          });
        }
      } catch (err) {
        console.warn(`Failed to sync guest cart item ${item.product?.name}:`, err);
      }
    }

    clearGuestCart();
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await api.post('/accounts/auth/verify-otp/', {
        phone_number: phone,
        otp: otp
      });

      const { access, refresh, user } = response.data;

      // 1. Save all auth tokens to localStorage
      localStorage.setItem('access_token', access);
      localStorage.setItem('token', access);
      if (refresh) localStorage.setItem('refresh_token', refresh);

      // 2. Save user profile & role to localStorage
      if (user) {
        const role = user.role || (user.is_staff ? 'ADMIN' : 'CUSTOMER');
        localStorage.setItem('user_role', role);
        localStorage.setItem('user', JSON.stringify(user));

        // 3. Merge guest cart items into server cart
        await mergeGuestCart();

        // 4. Redirect based on ?next= param or role
        const params = new URLSearchParams(location.search);
        const next = params.get('next');

        if (next) {
          navigate(next);
        } else if (role === 'ADMIN' || user.is_staff) {
          navigate('/admin');
        } else {
          navigate('/');
        }
      } else {
        navigate('/');
      }

    } catch (err) {
      console.error('OTP Verification Error:', err.response?.data || err);
      const serverErr = err.response?.data;
      
      if (serverErr?.retry_after) {
        setCountdown(serverErr.retry_after);
      }
      
      setError(serverErr?.error || serverErr?.otp?.[0] || serverErr?.phone_number?.[0] || 'Could not verify the code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0 || resending) return;

    setResending(true);
    setError('');

    try {
      const response = await api.post('/accounts/auth/send-otp/', {
        phone_number: phone
      });

      const nextCooldown = response.data?.retry_after || 60;
      setCountdown(nextCooldown);
    } catch (err) {
      console.error('Resend OTP Error:', err.response?.data || err);
      const serverErr = err.response?.data;
      if (serverErr?.retry_after) {
        setCountdown(serverErr.retry_after);
      }
      setError(serverErr?.error || 'Failed to resend OTP. Please try again.');
    } finally {
      setResending(false);
    }
  };

  return (
    <form onSubmit={handleVerify} className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-xs font-poppins space-y-5 w-full">
      <button 
        type="button" 
        onClick={onBack} 
        className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-emerald-600 font-bold transition cursor-pointer"
      >
        <FiArrowLeft /> Back to phone number
      </button>

      <div>
        <h2 className="text-xl sm:text-2xl font-black text-gray-800">Verify OTP</h2>
        <p className="text-xs sm:text-sm text-gray-400 font-medium mt-0.5">
          OTP sent to <span className="font-mono font-bold text-gray-700">{phone}</span>
        </p>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold flex items-start gap-2.5">
          <FiAlertCircle className="text-base shrink-0 mt-0.5" />
          <span className="leading-tight">{error}</span>
        </div>
      )}

      <div>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="0 0 0 0 0 0"
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-center tracking-widest text-xl font-mono font-bold text-gray-800 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          required
        />
      </div>

      <button
        type="submit"
        disabled={loading || otp.length < 6}
        className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm rounded-2xl transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        {loading ? 'Verifying...' : 'Verify & Login'}
      </button>

      {/* 🔄 Resend OTP Button with Countdown */}
      <div className="text-center pt-2">
        <button
          type="button"
          onClick={handleResendOtp}
          disabled={countdown > 0 || resending}
          className="text-xs font-bold text-emerald-600 hover:text-emerald-700 disabled:text-gray-400 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition cursor-pointer"
        >
          <FiRefreshCw className={`text-xs ${resending ? 'animate-spin' : ''}`} />
          {countdown > 0 ? `Resend OTP in ${countdown}s` : resending ? 'Resending...' : 'Resend OTP'}
        </button>
      </div>
    </form>
  );
};