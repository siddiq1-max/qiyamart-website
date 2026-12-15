import React from 'react';
import { Link } from 'react-router-dom';
import { FiShieldOff, FiHome, FiLock } from 'react-icons/fi';

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 font-poppins">
      <div className="bg-white w-full max-w-md rounded-3xl p-8 shadow-xl border border-gray-100 text-center space-y-6">
        <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl mx-auto flex items-center justify-center text-3xl">
          <FiShieldOff />
        </div>

        <div className="space-y-2">
          <span className="px-3 py-1 bg-rose-50 text-rose-600 text-[10px] font-black uppercase rounded-lg">
            403 ACCESS DENIED
          </span>
          <h1 className="text-2xl font-black text-gray-800">Restricted Access</h1>
          <p className="text-xs text-gray-500 leading-relaxed">
            You do not have the required permissions to access this area. Please contact your store administrator if you believe this is an error.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-3">
          <Link
            to="/"
            className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl transition shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2"
          >
            <FiHome /> Return to Storefront
          </Link>
          <Link
            to="/login"
            className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition flex items-center justify-center gap-2"
          >
            <FiLock /> Switch Account
          </Link>
        </div>
      </div>
    </div>
  );
}
