import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  FiTruck, 
  FiCheckCircle, 
  FiShield, 
  FiNavigation, 
  FiUser, 
  FiPhone, 
  FiFileText, 
  FiMapPin 
} from 'react-icons/fi';
import api from '../../services/api';

export default function DeliveryRegisterPage() {
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    full_name: '',
    phone_number: '',
    emergency_contact: '',
    city: '',
    driving_license_number: '',
    vehicle_type: 'BIKE',
    vehicle_number: ''
  });

  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();

    if (!formData.full_name.trim()) return setError('Please enter your full name.');
    if (!formData.phone_number.trim()) return setError('Please enter your phone number.');
    if (!formData.driving_license_number.trim()) return setError('Please enter your driving license number.');
    if (!formData.vehicle_number.trim()) return setError('Please enter your vehicle registration number.');
    if (!agreed) return setError('Please agree to the Delivery Partner terms and conditions.');

    setSubmitting(true);
    setError('');

    try {
      await api.post('/delivery/register/', formData);
      setSubmitted(true);
    } catch (err) {
      console.error('Registration failed:', err);
      setError(err.response?.data?.detail || 'Failed to register as Delivery Partner.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-emerald-50/50 font-poppins flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-md rounded-3xl p-8 shadow-xl border border-emerald-100 text-center space-y-5">
          <div className="w-20 h-20 bg-amber-50 border-2 border-amber-200 rounded-3xl mx-auto flex items-center justify-center text-4xl">
            ⏳
          </div>
          <div>
            <h2 className="text-xl font-black text-gray-800">Application Submitted!</h2>
            <p className="text-xs text-gray-500 mt-2 leading-relaxed">
              Your delivery partner application is under review. Our admin team will verify your details
              and approve your account shortly. You'll be able to access the delivery dashboard once approved.
            </p>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-800 font-medium text-left space-y-1">
            <p className="font-bold text-amber-900">What happens next?</p>
            <p>① Admin reviews your license & vehicle details</p>
            <p>② Your account gets approved or you'll be notified</p>
            <p>③ Once approved, you can log in and start delivering</p>
          </div>
          <button
            onClick={() => navigate('/')}
            className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm rounded-2xl transition cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-emerald-50/50 font-poppins flex items-center justify-center p-4 py-10">
      <div className="bg-white w-full max-w-xl rounded-3xl p-8 shadow-xl border border-emerald-100 space-y-6">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <Link to="/" className="inline-block hover:opacity-90 transition mb-1" aria-label="Qiyam Mart">
            <img src="/logo.webp" alt="Qiyam Mart" className="h-10 w-auto object-contain mx-auto" />
          </Link>
          <div className="w-14 h-14 bg-emerald-500 text-white rounded-2xl mx-auto flex items-center justify-center text-2xl shadow-lg shadow-emerald-500/25">
            <FiTruck />
          </div>
          <h1 className="text-2xl font-black text-gray-800">Become a Delivery Partner</h1>
          <p className="text-xs text-gray-500">Deliver groceries with Qiyam Mart & earn per order.</p>
        </div>

        <form onSubmit={handleRegister} className="space-y-5">
          
          {/* Section 1: Personal Info */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
              <FiUser className="text-emerald-500" /> Personal Details
            </h2>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Full Name *</label>
              <input
                type="text"
                name="full_name"
                value={formData.full_name}
                onChange={handleChange}
                placeholder="e.g. Bruce Wayne"
                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Phone Number *</label>
                <input
                  type="tel"
                  name="phone_number"
                  value={formData.phone_number}
                  onChange={handleChange}
                  placeholder="+91 9876543210"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Emergency Contact</label>
                <input
                  type="tel"
                  name="emergency_contact"
                  value={formData.emergency_contact}
                  onChange={handleChange}
                  placeholder="+91 9123456789"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Operating City / Area</label>
              <input
                type="text"
                name="city"
                value={formData.city}
                onChange={handleChange}
                placeholder="e.g. Kozhikode, Kerala"
                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Section 2: Vehicle & License Details */}
          <div className="space-y-3 pt-2">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
              <FiFileText className="text-emerald-500" /> License & Vehicle Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Driving License No. *</label>
                <input
                  type="text"
                  name="driving_license_number"
                  value={formData.driving_license_number}
                  onChange={handleChange}
                  placeholder="e.g. KL-1120230001234"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500 uppercase"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Vehicle Plate No. *</label>
                <input
                  type="text"
                  name="vehicle_number"
                  value={formData.vehicle_number}
                  onChange={handleChange}
                  placeholder="e.g. KL 11 AB 1234"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500 uppercase"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Select Your Vehicle Type *</label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { code: 'BIKE', label: 'Motorbike / Scooter', desc: 'Fastest delivery' },
                  { code: 'EV', label: 'Electric Bike', desc: 'Eco-friendly' },
                  { code: 'BICYCLE', label: 'Bicycle', desc: 'Short radius' },
                  { code: 'VAN', label: 'Delivery Van', desc: 'Bulk delivery' }
                ].map((v) => (
                  <button
                    type="button"
                    key={v.code}
                    onClick={() => setFormData((prev) => ({ ...prev, vehicle_type: v.code }))}
                    className={`p-3 rounded-2xl text-left border transition cursor-pointer ${
                      formData.vehicle_type === v.code
                        ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20'
                        : 'bg-gray-50 border-gray-100 hover:bg-gray-100'
                    }`}
                  >
                    <p className="font-bold text-xs text-gray-800">{v.label}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">{v.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Perks Summary */}
          <div className="space-y-2 bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs text-gray-600">
            <div className="flex items-center gap-2 font-bold text-gray-800">
              <FiCheckCircle className="text-emerald-500 shrink-0" />
              <span>Flexible Hours & Instant Weekly Payouts</span>
            </div>
            <div className="flex items-center gap-2 font-bold text-gray-800">
              <FiNavigation className="text-emerald-500 shrink-0" />
              <span>Smart In-App Route Guidance</span>
            </div>
            <div className="flex items-center gap-2 font-bold text-gray-800">
              <FiShield className="text-emerald-500 shrink-0" />
              <span>Accident Insurance Coverage</span>
            </div>
          </div>

          {/* Terms Agreement */}
          <div className="flex items-start gap-2 pt-1">
            <input
              type="checkbox"
              id="terms"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-emerald-600 rounded accent-emerald-500 cursor-pointer"
            />
            <label htmlFor="terms" className="text-[11px] text-gray-500 cursor-pointer leading-tight">
              I agree to the Qiyam Mart Delivery Partner terms, Code of Conduct, and live location tracking policy.
            </label>
          </div>

          {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-2xl font-bold">
            {error}
          </div>
        )}
        
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm rounded-2xl transition shadow-lg shadow-emerald-500/30 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {submitting ? 'Registering Partner Profile...' : 'Complete Registration & Start Delivering'}
          </button>
        </form>
      </div>
    </div>
  );
}