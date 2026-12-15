import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4 font-poppins text-center">
      <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-lg max-w-sm w-full space-y-4">
        <div className="w-16 h-16 bg-emerald-50 text-emerald-500 rounded-2xl flex items-center justify-center text-2xl font-black mx-auto">
          404
        </div>
        <h1 className="text-xl font-black text-gray-800">Page Not Found</h1>
        <p className="text-xs text-gray-500 font-medium leading-relaxed">
          The page you are looking for does not exist or you do not have permission to view it.
        </p>
        <Link
          to="/"
          className="inline-block w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition cursor-pointer"
        >
          Return to Storefront
        </Link>
      </div>
    </div>
  );
}
