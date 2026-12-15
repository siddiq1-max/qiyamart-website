import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';

const COUNTRY_CODES = [
  { code: '+91', country: 'India', flag: '🇮🇳' },
  { code: '+971', country: 'UAE', flag: '🇦🇪' },
  { code: '+966', country: 'Saudi Arabia', flag: '🇸🇦' },
  { code: '+974', country: 'Qatar', flag: '🇶🇦' },
  { code: '+968', country: 'Oman', flag: '🇴🇲' },
  { code: '+965', country: 'Kuwait', flag: '🇰🇼' },
  { code: '+973', country: 'Bahrain', flag: '🇧🇭' },
  { code: '+44', country: 'UK', flag: '🇬🇧' },
  { code: '+1', country: 'US', flag: '🇺🇸' },
];

const RegisterPage = () => {
  const [step, setStep] = useState(1);
  const [selectedCountryCode, setSelectedCountryCode] = useState('+91');
  const [formData, setFormData] = useState({
    name: '',
    phone_number: '',
    otp: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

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

  // Step 1: Request Registration OTP
  const handleSendOTP = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const formattedPhone = formatPhoneNumber(formData.phone_number, selectedCountryCode);

    try {
      await api.post('accounts/auth/send-otp/', { 
        phone_number: formattedPhone,
        name: formData.name 
      });
      setFormData(prev => ({ ...prev, phone_number: formattedPhone }));
      setStep(2);
    } catch (err) {
      const detail = err.response?.data?.detail || err.response?.data?.error || err.response?.data?.phone_number?.[0];
      setError(detail || 'Failed to send OTP. Please check your phone number.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP & Complete Registration
  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('accounts/auth/verify-otp/', {
        phone_number: formData.phone_number.trim(),
        otp: formData.otp.trim(),
        name: formData.name.trim()
      });
      
      if (response.data.access) {
        localStorage.setItem('access_token', response.data.access);
      }
      if (response.data.refresh) {
        localStorage.setItem('refresh_token', response.data.refresh);
      }

      navigate('/');
    } catch (err) {
      const detail = err.response?.data?.detail || err.response?.data?.error;
      setError(detail || 'Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-end sm:justify-center p-4">
      <div className="w-full max-w-md mx-auto mb-4 sm:mb-0">
        <div className="text-center mb-8 hidden sm:block">
          <h1 className="text-4xl font-extrabold text-emerald-500 font-poppins">Qiyam Mart</h1>
        </div>

        <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
          <h2 className="text-2xl font-bold text-gray-800 mb-2">
            {step === 1 ? 'Create Account' : 'Verify WhatsApp Phone'}
          </h2>
          <p className="text-sm text-gray-500 mb-6">
            {step === 1 
              ? 'Enter your details to register with Qiyam Mart.' 
              : `Enter the WhatsApp verification code sent to ${formData.phone_number}`}
          </p>

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium">
              {error}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleSendOTP} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Full Name</label>
                <input 
                  type="text" 
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Enter your name" 
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:border-emerald-500 text-sm bg-gray-50/50"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Mobile / WhatsApp Number</label>
                <div className="flex gap-2">
                  <select
                    value={selectedCountryCode}
                    onChange={(e) => setSelectedCountryCode(e.target.value)}
                    className="px-3 py-3 bg-gray-50/50 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    {COUNTRY_CODES.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.flag} {item.code} ({item.country})
                      </option>
                    ))}
                  </select>
                  <input 
                    type="tel" 
                    name="phone_number"
                    value={formData.phone_number}
                    onChange={handleChange}
                    placeholder="9876543210" 
                    className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:border-emerald-500 text-sm bg-gray-50/50"
                    required
                  />
                </div>
                <p className="text-[10px] text-gray-400 mt-1 font-medium">
                  WhatsApp OTP target: <span className="font-bold text-emerald-600">{formatPhoneNumber(formData.phone_number, selectedCountryCode)}</span>
                </p>
              </div>

              <button 
                type="submit" 
                disabled={loading || !formData.phone_number.trim()}
                className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors shadow-lg shadow-emerald-500/20 text-sm disabled:opacity-50 mt-2"
              >
                {loading ? 'Sending WhatsApp OTP...' : 'Continue with WhatsApp OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOTP} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Enter OTP Code</label>
                <input 
                  type="text" 
                  name="otp"
                  value={formData.otp}
                  onChange={handleChange}
                  placeholder="123456" 
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:border-emerald-500 text-sm bg-gray-50/50 text-center tracking-widest font-bold text-lg"
                  required
                />
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors shadow-lg shadow-emerald-500/20 text-sm disabled:opacity-50 mt-2"
              >
                {loading ? 'Verifying...' : 'Verify & Register'}
              </button>

              <button 
                type="button" 
                onClick={() => setStep(1)}
                className="w-full text-center text-xs text-gray-500 hover:text-gray-700 mt-2"
              >
                ← Back to change phone number
              </button>
            </form>
          )}

          <p className="text-center text-sm text-gray-500 mt-6">
            Already have an account?{' '}
            <Link to="/login" className="text-emerald-500 hover:text-emerald-600 hover:underline font-semibold transition-colors">
              Login here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;