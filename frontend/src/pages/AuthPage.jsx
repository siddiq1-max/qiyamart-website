import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { 
  FiUser, FiShoppingBag, FiMapPin, FiTruck, FiShield, 
  FiLogOut, FiChevronRight, FiPhone, FiCheckCircle, FiLock
} from 'react-icons/fi';
import { LoginForm } from '../components/auth/LoginForm';
import { OTPVerification } from '../components/auth/OTPVerification';
import { BackButton } from '../components/common/BackButton';

const AuthPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('');
  const [cooldown, setCooldown] = useState(60);
  const [user, setUser] = useState(null);

  // Detect if user was redirected from checkout
  const nextPath = new URLSearchParams(location.search).get('next');
  const isCheckoutRedirect = nextPath === '/checkout';

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    const token = localStorage.getItem('access_token');
    if (storedUser && token) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);

        // Auto-redirect to delivery dashboard if role is DELIVERY
        if (parsedUser?.role === 'DELIVERY') {
          navigate('/delivery/dashboard', { replace: true });
        }
      } catch (e) {
        setUser(null);
      }
    }
  }, [navigate]);

  const handleOtpSent = (phoneNumber, retryAfter = 60, routerState = null) => {
    setPhone(phoneNumber);
    setCooldown(retryAfter);
    // Store router state if needed or forward it to OTPVerification
    setStep(2);
  };

  const handleLogout = () => {
    localStorage.clear();
    setUser(null);
    setStep(1);
    navigate('/login');
  };

  // Logged In Customer Profile View
  if (user) {
    const isStaffOrAdmin = user.is_staff || user.is_superuser || user.role === 'ADMIN';
    const isDelivery = user.role === 'DELIVERY';

    return (
      <div className="min-h-screen bg-gray-50/60 p-4 sm:p-6 md:p-10 font-poppins pb-24 max-w-6xl mx-auto space-y-6 md:space-y-8">
        
        {/* Top Header */}
        <div className="flex items-center gap-3">
          <BackButton />
          <h1 className="text-lg font-black text-gray-800">My Account</h1>
        </div>

        {/* User Banner / Header Card */}
        <div className="bg-white p-5 sm:p-8 rounded-3xl border border-gray-100 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-center gap-4 sm:gap-6 w-full sm:w-auto min-w-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-emerald-500 text-white flex items-center justify-center text-2xl sm:text-3xl font-black shadow-lg shadow-emerald-500/20 uppercase shrink-0">
              {(user.first_name || user.username || 'U').charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg sm:text-2xl font-black text-gray-800 truncate">
                {user.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : user.username || 'Customer'}
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 font-medium flex items-center gap-1.5 mt-1">
                <FiPhone className="text-emerald-500 text-xs shrink-0" /> {user.phone_number || 'No phone recorded'}
              </p>
              <div className="flex items-center gap-2 mt-2.5">
                <span className="px-3 py-1 bg-emerald-50 text-emerald-600 font-extrabold text-[10px] sm:text-xs rounded-xl uppercase border border-emerald-100/80 tracking-wider">
                  Role: {user.role || 'Customer'}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full sm:w-auto px-5 py-3 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs rounded-2xl border border-rose-200/80 transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <FiLogOut className="text-sm" /> Logout
          </button>
        </div>

        {/* Action Links Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          
          {/* Admin Panel Link */}
          {isStaffOrAdmin && (
            <Link 
              to="/admin/dashboard" 
              className="p-5 bg-white rounded-3xl border border-gray-100 shadow-xs hover:shadow-md hover:border-purple-200 transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-4">
                <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl text-xl shrink-0 group-hover:scale-105 transition-transform">
                  <FiShield />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-800">Admin Control Panel</h3>
                  <p className="text-xs text-gray-400 mt-0.5">Manage orders, products, customers & store settings</p>
                </div>
              </div>
              <FiChevronRight className="text-gray-400 group-hover:translate-x-1 transition-transform shrink-0 ml-2" />
            </Link>
          )}

          {/* Delivery Workspace Link */}
          {isDelivery ? (
            <Link 
              to="/delivery/dashboard" 
              className="p-5 bg-white rounded-3xl border border-gray-100 shadow-xs hover:shadow-md hover:border-amber-200 transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-4">
                <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl text-xl shrink-0 group-hover:scale-105 transition-transform">
                  <FiTruck />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-800">Delivery Partner Workspace</h3>
                  <p className="text-xs text-gray-400 mt-0.5">View ready order pickups & live transit tasks</p>
                </div>
              </div>
              <FiChevronRight className="text-gray-400 group-hover:translate-x-1 transition-transform shrink-0 ml-2" />
            </Link>
          ) : (
            <Link 
              to="/delivery/register" 
              className="p-5 bg-white rounded-3xl border border-gray-100 shadow-xs hover:shadow-md hover:border-blue-200 transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-4">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl text-xl shrink-0 group-hover:scale-105 transition-transform">
                  <FiTruck />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-800">Become a Delivery Partner</h3>
                  <p className="text-xs text-gray-400 mt-0.5">Earn per order with flexible delivery hours</p>
                </div>
              </div>
              <FiChevronRight className="text-gray-400 group-hover:translate-x-1 transition-transform shrink-0 ml-2" />
            </Link>
          )}

          {/* Orders Link */}
          <Link 
            to="/orders" 
            className="p-5 bg-white rounded-3xl border border-gray-100 shadow-xs hover:shadow-md hover:border-emerald-200 transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-4">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl text-xl shrink-0 group-hover:scale-105 transition-transform">
                <FiShoppingBag />
              </div>
              <div>
                <h3 className="font-bold text-sm text-gray-800">My Orders</h3>
                <p className="text-xs text-gray-400 mt-0.5">Track current orders & past order history</p>
              </div>
            </div>
            <FiChevronRight className="text-gray-400 group-hover:translate-x-1 transition-transform shrink-0 ml-2" />
          </Link>

          {/* Saved Addresses */}
          <Link 
            to="/addresses" 
            className="p-5 bg-white rounded-3xl border border-gray-100 shadow-xs hover:shadow-md hover:border-orange-200 transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-4">
              <div className="p-3 bg-orange-50 text-orange-600 rounded-2xl text-xl shrink-0 group-hover:scale-105 transition-transform">
                <FiMapPin />
              </div>
              <div>
                <h3 className="font-bold text-xs sm:text-sm text-gray-800">Saved Delivery Addresses</h3>
                <p className="text-[10px] sm:text-xs text-gray-400 mt-0.5">Manage Home, Work, and Custom map locations</p>
              </div>
            </div>
            <FiChevronRight className="text-gray-400 group-hover:translate-x-1 transition-transform shrink-0 ml-2" />
          </Link>
        </div>

      </div>
    );
  }

  // Login / OTP Flow View
  return (
    <div className="min-h-screen bg-gray-50/80 flex items-center justify-center p-4 sm:p-6 lg:p-8 font-poppins">
      <div className="w-full max-w-md lg:max-w-4xl bg-white rounded-3xl border border-gray-100 shadow-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        
        {/* Left Branding Hero Section */}
        <div className="hidden lg:flex lg:col-span-5 bg-emerald-600 p-8 flex-col justify-between text-white relative overflow-hidden">
          <div className="z-10 space-y-4">
            <div className="bg-white p-3 rounded-2xl inline-block shadow-sm">
              <img src="/logo.webp" alt="Qiyam Mart" className="h-9 w-auto object-contain" />
            </div>
            <p className="text-emerald-100 text-xs leading-relaxed font-medium">
              Your instant online grocery partner. Quality groceries delivered right to your doorstep.
            </p>
          </div>

          <div className="z-10 space-y-3">
            <div className="flex items-center gap-2 text-xs text-emerald-100 font-semibold">
              <FiCheckCircle className="text-emerald-300 shrink-0 text-sm" />
              <span>Quality . Goodness . Trust</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-100 font-semibold">
              <FiCheckCircle className="text-emerald-300 shrink-0 text-sm" />
              <span>Fast local delivery inside Kozhikode</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-100 font-semibold">
              <FiCheckCircle className="text-emerald-300 shrink-0 text-sm" />
              <span>We are serving only fresh products</span>
            </div>
          </div>

          <div className="absolute -bottom-12 -right-12 w-48 h-48 rounded-full bg-emerald-500/40 blur-2xl pointer-events-none" />
          <div className="absolute -top-12 -left-12 w-48 h-48 rounded-full bg-emerald-700/50 blur-2xl pointer-events-none" />
        </div>

        {/* Right Form Container */}
        <div className="lg:col-span-7 p-6 sm:p-8 md:p-10 flex flex-col justify-center relative">
          <div className="mb-4">
            <BackButton label="Back to Shop" />
          </div>

          <div className="text-center mb-6 lg:hidden flex flex-col items-center">
            <img src="/logo.webp" alt="Qiyam Mart" className="h-10 w-auto object-contain mx-auto mb-2" />
            <p className="text-xs text-gray-400">Sign in to manage your account and orders</p>
          </div>

          {/* Checkout context hint */}
          {isCheckoutRedirect && (
            <div className="mb-4 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-2.5 text-xs font-bold text-amber-800">
              <FiLock className="shrink-0 text-amber-600 text-sm" />
              <span>Login to complete your checkout. Your cart items will be saved!</span>
            </div>
          )}

          {step === 1 ? (
            <LoginForm onOtpSent={handleOtpSent} />
          ) : (
            <OTPVerification phone={phone} initialCooldown={cooldown} onBack={() => setStep(1)} />
          )}
        </div>

      </div>
    </div>
  );
};

export default AuthPage;