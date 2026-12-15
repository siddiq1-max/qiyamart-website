import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  FiUser, FiShoppingBag, FiMapPin, FiTruck, FiShield, 
  FiLogOut, FiChevronRight, FiPhone, FiMail, FiSave, 
  FiCheckCircle, FiAlertCircle, FiHeart, FiCreditCard, 
  FiHeadphones, FiBell, FiLock, FiFileText, FiRefreshCw 
} from 'react-icons/fi';
import api from '../services/api';
import { BackButton } from '../components/common/BackButton';

const ProfilePage = () => {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    // 1. Load basic user info from localStorage first for fast UI render
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        setUser(parsed);
      } catch (e) {
        setUser(null);
      }
    }

    // 2. Fetch fresh profile data from API
    const fetchProfile = async () => {
      try {
        setLoading(true);
        const response = await api.get('/accounts/auth/profile/');
        const data = response.data;

        setFormData({
          first_name: data.first_name || '',
          last_name: data.last_name || '',
          email: data.email || '',
          phone_number: data.phone_number || '',
        });

        // Sync local storage user state with latest server data
        setUser((prev) => ({ ...prev, ...data }));
        localStorage.setItem('user', JSON.stringify({ ...JSON.parse(storedUser || '{}'), ...data }));
      } catch (err) {
        console.error('Failed to load profile details:', err);
        setMessage({ type: 'error', text: 'Failed to sync latest profile data.' });
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: '', text: '' });

    try {
      const response = await api.patch('/accounts/auth/profile/', {
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        email: formData.email.trim(),
      });

      const updatedData = response.data;

      setFormData((prev) => ({
        ...prev,
        first_name: updatedData.first_name || '',
        last_name: updatedData.last_name || '',
        email: updatedData.email || '',
      }));

      // Update local storage user state
      const updatedUser = { ...user, ...updatedData };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));

      setMessage({ type: 'success', text: 'Profile updated successfully!' });
    } catch (err) {
      console.error('Failed to update profile:', err);
      const detail = err.response?.data?.detail || 'Failed to update profile details.';
      setMessage({ 
        type: 'error', 
        text: typeof detail === 'object' ? JSON.stringify(detail) : detail 
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    setUser(null);
    navigate('/login');
  };

  const isStaffOrAdmin = user?.is_staff || user?.is_superuser || user?.role === 'ADMIN';
  const isDelivery = user?.role === 'DELIVERY';

  const userInitial = (formData.first_name || user?.username || 'U').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-gray-50 p-4 font-poppins pb-36 sm:pb-10 max-w-lg mx-auto space-y-6">
      
      {/* Top Navigation Header */}
      <div className="flex items-center gap-3 pt-1">
        <BackButton />
        <h1 className="text-lg font-black text-gray-800">My Profile</h1>
      </div>

      {/* Header User Card */}
      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500 text-white flex items-center justify-center text-2xl font-black shadow-lg shadow-emerald-500/20 uppercase">
          {userInitial}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-black text-gray-800 truncate">
            {formData.first_name 
              ? `${formData.first_name} ${formData.last_name || ''}`.trim() 
              : user?.username || 'Customer'}
          </h2>
          <p className="text-xs text-gray-500 font-medium flex items-center gap-1 mt-0.5">
            <FiPhone className="text-emerald-500 text-[10px]" /> 
            {formData.phone_number || user?.phone_number || 'No phone recorded'}
          </p>
          <span className="inline-block mt-2 px-2.5 py-0.5 bg-emerald-50 text-emerald-600 font-extrabold text-[10px] rounded-lg uppercase border border-emerald-100">
            Role: {user?.role || 'Customer'}
          </span>
        </div>
      </div>

      {/* Alert Messages */}
      {message.text && (
        <div className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 ${
          message.type === 'success' 
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
            : 'bg-rose-50 text-rose-600 border border-rose-200'
        }`}>
          {message.type === 'success' ? <FiCheckCircle /> : <FiAlertCircle />}
          {message.text}
        </div>
      )}

      {/* Customer Details Editable Form */}
      <div className="bg-white rounded-3xl p-5 border border-gray-100 space-y-4 shadow-sm">
        <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2 border-b border-gray-50 pb-3">
          <FiUser className="text-emerald-500" /> Customer Details
        </h3>

        {loading ? (
          <div className="py-6 text-center text-xs text-gray-400 font-semibold">Loading details...</div>
        ) : (
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">First Name</label>
                <input
                  type="text"
                  name="first_name"
                  value={formData.first_name}
                  onChange={handleInputChange}
                  placeholder="Bruce"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">Last Name</label>
                <input
                  type="text"
                  name="last_name"
                  value={formData.last_name}
                  onChange={handleInputChange}
                  placeholder="Wayne"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-gray-400 uppercase">Email Address</label>
              <div className="relative">
                <FiMail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="bruce.wayne@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-gray-400 uppercase">Phone Number (Read Only)</label>
              <div className="relative">
                <FiPhone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={formData.phone_number}
                  disabled
                  className="w-full pl-10 pr-3.5 py-2.5 bg-gray-100 border border-gray-200 rounded-xl text-xs font-semibold text-gray-500 cursor-not-allowed"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full mt-2 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-2xl transition shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FiSave />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        )}
      </div>

      {/* Role-Based & Expanded Navigation Action Links */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden divide-y divide-gray-50">
        
        {/* Admin Panel Link */}
        {isStaffOrAdmin && (
          <Link 
            to="/admin/dashboard" 
            className="p-4 flex items-center justify-between hover:bg-emerald-50/50 transition"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl text-lg">
                <FiShield />
              </div>
              <div>
                <h3 className="font-bold text-xs text-gray-800">Admin Control Panel</h3>
                <p className="text-[10px] text-gray-400">Manage orders, products, customers & store settings</p>
              </div>
            </div>
            <FiChevronRight className="text-gray-400" />
          </Link>
        )}


        {/* My Orders */}
        <Link 
          to="/orders" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl text-lg">
              <FiShoppingBag />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">My Orders</h3>
              <p className="text-[10px] text-gray-400">Track current orders & past order history</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* My Wishlist */}
        <Link 
          to="/wishlist" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-50 text-rose-500 rounded-xl text-lg">
              <FiHeart />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">My Wishlist</h3>
              <p className="text-[10px] text-gray-400">Saved items for future purchases</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* My Wallet */}
        <Link 
          to="/wallet" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl text-lg">
              <FiCreditCard />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">My Wallet</h3>
              <p className="text-[10px] text-gray-400">Manage wallet balance & refund credits</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* Saved Addresses */}
        <Link 
          to="/addresses" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-orange-50 text-orange-600 rounded-xl text-lg">
              <FiMapPin />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">Saved Delivery Addresses</h3>
              <p className="text-[10px] text-gray-400">Manage Home, Work, and Custom map locations</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* Notifications */}
        <Link 
          to="/notifications" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-50 text-teal-600 rounded-xl text-lg">
              <FiBell />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">Notifications</h3>
              <p className="text-[10px] text-gray-400">Updates on orders, offers & activity</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* Help & Support */}
        <Link 
          to="/support" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl text-lg">
              <FiHeadphones />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">Help & Support</h3>
              <p className="text-[10px] text-gray-400">Contact customer support & read FAQs</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* Contact Us */}
        <Link 
          to="/contact-us" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl text-lg">
              <FiPhone />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">Contact Us</h3>
              <p className="text-[10px] text-gray-400">Reach our Kozhikode customer support hub</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* Terms & Conditions */}
        <Link 
          to="/terms-and-conditions" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl text-lg">
              <FiFileText />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">Terms &amp; Conditions</h3>
              <p className="text-[10px] text-gray-400">User terms, payment policies &amp; currency in INR</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* Refunds & Cancellations */}
        <Link 
          to="/refunds-and-cancellations" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl text-lg">
              <FiRefreshCw />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">Refunds &amp; Cancellations</h3>
              <p className="text-[10px] text-gray-400">Instant wallet refunds &amp; free order cancellation rules</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* Privacy Policy */}
        <Link 
          to="/privacypolicy" 
          className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-50 text-teal-600 rounded-xl text-lg">
              <FiLock />
            </div>
            <div>
              <h3 className="font-bold text-xs text-gray-800">Privacy Policy</h3>
              <p className="text-[10px] text-gray-400">Learn how we protect & handle your data</p>
            </div>
          </div>
          <FiChevronRight className="text-gray-400" />
        </Link>

        {/* Delivery Partner Link */}
        {isDelivery ? (
          <Link 
            to="/delivery/dashboard" 
            className="p-4 flex items-center justify-between hover:bg-emerald-50/50 transition"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl text-lg">
                <FiTruck />
              </div>
              <div>
                <h3 className="font-bold text-xs text-gray-800">Delivery Partner Workspace</h3>
                <p className="text-[10px] text-gray-400">View ready order pickups & live transit tasks</p>
              </div>
            </div>
            <FiChevronRight className="text-gray-400" />
          </Link>
        ) : (
          <Link 
            to="/delivery/register" 
            className="p-4 flex items-center justify-between hover:bg-emerald-50/50 transition"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl text-lg">
                <FiTruck />
              </div>
              <div>
                <h3 className="font-bold text-xs text-gray-800">Become a Delivery Partner</h3>
                <p className="text-[10px] text-gray-400">Earn per order with flexible delivery hours</p>
              </div>
            </div>
            <FiChevronRight className="text-gray-400" />
          </Link>
        )}

      </div>

      {/* Logout Button */}
      <button
        onClick={handleLogout}
        className="w-full py-4 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs rounded-2xl border border-rose-200 transition flex items-center justify-center gap-2 cursor-pointer"
      >
        <FiLogOut className="text-sm" /> Logout of Account
      </button>

    </div>
  );
};

export default ProfilePage;