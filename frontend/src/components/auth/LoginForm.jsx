import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { FiPhone, FiSend, FiAlertCircle } from 'react-icons/fi';
import api from '../../services/api';
import COUNTRY_CODES from './cuntryCode.json';

export const LoginForm = ({ onOtpSent }) => {
  const location = useLocation();
  const [selectedCountryCode, setSelectedCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const formatPhoneNumber = (rawPhone, countryCode) => {
    let clean = rawPhone.replace(/\D/g, '');
    if (clean.startsWith('0')) {
      clean = clean.replace(/^0+/, '');
    }
    const codeDigits = countryCode.replace('+', '');
    if (clean.startsWith(codeDigits)) {
      return `+${clean}`;
    }
    return `${countryCode}${clean}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const cleanInput = phone.replace(/\D/g, '');
    if (cleanInput.length < 7 || cleanInput.length > 12) {
      setError('Please enter a valid mobile number.');
      setLoading(false);
      return;
    }

    const formattedPhone = formatPhoneNumber(phone, selectedCountryCode);

    try {
      const response = await api.post('/accounts/auth/send-otp/', {
        phone_number: formattedPhone 
      });

      if (response.status === 200 || response.status === 201) {
        const retryAfter = response.data?.retry_after || 60;

        // Pass along the existing redirect state from router location
        onOtpSent(formattedPhone, retryAfter, location.state);
      }
    } catch (err) {
      console.error('OTP Send Error:', err.response?.data || err);
      setError(
        err.response?.data?.error || 
        err.response?.data?.detail || 
        err.response?.data?.phone_number?.[0] || 
        'Failed to send OTP. Please check your phone number.'
      );
    } finally {
      setLoading(false);
    }
  };

  const currentFormatted = phone ? formatPhoneNumber(phone, selectedCountryCode) : `${selectedCountryCode} ---`;

  return (
    <form onSubmit={handleSubmit} className="bg-white p-5 sm:p-7 rounded-3xl border border-gray-100/80 shadow-xs font-poppins space-y-5 w-full">
      
      {/* Title Header */}
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">Login to Qiyam Mart</h2>
        <p className="text-xs sm:text-sm text-gray-400 font-medium leading-relaxed">
          Enter your WhatsApp number to receive a 6-digit verification code.
        </p>
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold flex items-start gap-2.5">
          <FiAlertCircle className="text-base shrink-0 mt-0.5" />
          <span className="leading-tight">{error}</span>
        </div>
      )}

      {/* Input Group */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">
          Mobile / WhatsApp Number
        </label>
        
        <div className="flex items-center gap-2">
          {/* Country Code Select Dropdown */}
          <div className="relative w-28 sm:w-32 shrink-0">
            <select
              value={selectedCountryCode}
              onChange={(e) => setSelectedCountryCode(e.target.value)}
              className="w-full appearance-none pl-3 pr-7 py-3.5 bg-gray-50/80 border border-gray-200/80 rounded-2xl text-xs sm:text-sm font-bold text-gray-800 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 cursor-pointer transition truncate"
            >
              {COUNTRY_CODES.map((item) => (
                <option key={`${item.code}-${item.country}`} value={item.code}>
                  {item.flag} {item.code}
                </option>
              ))}
            </select>
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400 text-[10px]">
              ▼
            </div>
          </div>

          {/* Number Input */}
          <div className="relative flex-1 min-w-0">
            <input
              type="tel"
              placeholder="9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full pl-10 pr-4 py-3.5 bg-gray-50/80 border border-gray-200/80 rounded-2xl text-xs sm:text-sm font-bold text-gray-800 placeholder:text-gray-300 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
              required
            />
            <FiPhone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
          </div>
        </div>

        {/* Live Preview */}
        <p className="text-[11px] text-gray-400 mt-2 font-medium flex items-center justify-between">
          <span>OTP destination:</span>
          <span className="font-mono font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100/80">
            {currentFormatted}
          </span>
        </p>
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        disabled={loading || !phone.trim()}
        className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm rounded-2xl transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
      >
        <FiSend className="text-sm" />
        <span>{loading ? 'Sending WhatsApp OTP...' : 'Send WhatsApp OTP'}</span>
      </button>
    </form>
  );
};