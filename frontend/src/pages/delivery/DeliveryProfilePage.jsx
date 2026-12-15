import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiUser, FiPhone, FiTruck, FiLogOut, FiKey } from 'react-icons/fi';
import api from '../../services/api';

export default function DeliveryProfilePage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    api.get('/delivery/profile/').then((res) => setProfile(res.data)).catch(console.error);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('access');
    localStorage.removeItem('refresh');
    navigate('/login');
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-black text-gray-800">Partner Profile</h1>

      <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-6">
        <div className="flex items-center gap-4 border-b border-gray-100 pb-4">
          <div className="w-14 h-14 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center font-black text-xl">
            {profile?.full_name ? profile.full_name[0] : 'D'}
          </div>
          <div>
            <h2 className="font-bold text-gray-800 text-sm">{profile?.full_name || 'Delivery Agent'}</h2>
            <p className="text-xs text-gray-400">{profile?.city || 'Operating Area'}</p>
          </div>
        </div>

        {/* Info Grid */}
        <div className="space-y-3 text-xs">
          <div className="flex justify-between py-2 border-b border-gray-50">
            <span className="text-gray-400 font-bold">Phone Number</span>
            <span className="font-mono text-gray-800">{profile?.phone_number || 'N/A'}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-gray-50">
            <span className="text-gray-400 font-bold">Vehicle Type</span>
            <span className="text-gray-800 uppercase font-bold">{profile?.vehicle_type}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-gray-50">
            <span className="text-gray-400 font-bold">Vehicle Number</span>
            <span className="font-mono text-gray-800 uppercase">{profile?.vehicle_number || 'N/A'}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-gray-50">
            <span className="text-gray-400 font-bold">License Number</span>
            <span className="font-mono text-gray-800 uppercase">{profile?.driving_license_number || 'N/A'}</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-2">
          <button 
            onClick={() => alert('Change password flow')}
            className="w-full py-3 bg-gray-50 hover:bg-gray-100 text-gray-700 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2"
          >
            <FiKey /> Change Password
          </button>
          
          <button 
            onClick={handleLogout}
            className="w-full py-3 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <FiLogOut /> Logout
          </button>
        </div>
      </div>
    </div>
  );
}