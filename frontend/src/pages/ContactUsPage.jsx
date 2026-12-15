import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  FiArrowLeft, FiMail, FiPhone, FiMapPin, FiClock, 
  FiShield, FiFileText, FiRefreshCw, FiExternalLink,
  FiShoppingBag, FiLifeBuoy, FiCheckCircle
} from 'react-icons/fi';
import api from '../services/api';

export default function ContactUsPage() {
  const navigate = useNavigate();

  const [storeInfo, setStoreInfo] = useState({
    store_name: 'Qiyam Mart',
    support_phone: '+91 96453 45333',
    support_email: 'qiyammartonline@gmail.com',
    store_timing: '8:00 AM - 10:00 PM',
    gst_number: '32CLRPM8316H1ZT',
    shop_address: 'Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323',
  });

  useEffect(() => {
    api.get('/adminpanel/settings/')
      .then((res) => {
        if (res.data) {
          setStoreInfo((prev) => ({
            ...prev,
            store_name: res.data.store_name || prev.store_name,
            support_phone: res.data.support_phone || prev.support_phone,
            support_email: res.data.support_email || prev.support_email,
            store_timing: res.data.store_timing || prev.store_timing,
            gst_number: res.data.gst_number || prev.gst_number,
            shop_address: res.data.store_address || prev.shop_address,
          }));
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-gray-50/50 font-poppins pb-24">
      {/* Top Breadcrumb & Header */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => navigate(-1)} 
              className="p-2 rounded-xl border border-gray-100 hover:bg-gray-50 text-gray-700 transition cursor-pointer"
              aria-label="Back"
            >
              <FiArrowLeft className="text-base" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-black text-gray-800">Contact Us</h1>
              <p className="text-[11px] text-gray-400 font-medium">Customer support, business details &amp; legal helpline</p>
            </div>
          </div>
          <span className="text-[10px] font-bold font-mono text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            GSTIN: {storeInfo.gst_number}
          </span>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">

        {/* Hero Banner */}
        <div className="bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 rounded-3xl p-6 sm:p-8 text-white shadow-lg shadow-emerald-500/15 relative overflow-hidden">
          <div className="relative z-10 space-y-2 max-w-xl">
            <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-extrabold uppercase tracking-wider inline-block">
              Customer Support &amp; Help Desk
            </span>
            <h2 className="text-2xl sm:text-3xl font-black leading-tight">
              Get in Touch with {storeInfo.store_name}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-50 leading-relaxed font-medium">
              We are committed to delivering fresh groceries and everyday essentials with top-tier service. Have questions regarding orders, product quality, refunds, or business partnerships? Reach us directly below.
            </p>
          </div>
          <div className="absolute right-4 -bottom-6 w-36 h-36 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        </div>

        {/* Direct Communication Channels Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Phone Helpline */}
          <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg">
                <FiPhone />
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Helpline &amp; Support</p>
                <p className="text-sm font-black text-gray-800 font-mono mt-0.5">{storeInfo.support_phone}</p>
                <p className="text-[11px] text-gray-500 mt-1">Direct phone &amp; WhatsApp support</p>
              </div>
            </div>
            <a 
              href={`tel:${storeInfo.support_phone.replace(/\s+/g, '')}`}
              className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl text-center transition shadow-xs flex items-center justify-center gap-1.5"
            >
              <FiPhone className="text-xs" /> Call Customer Care
            </a>
          </div>

          {/* Official Email */}
          <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center text-lg">
                <FiMail />
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Email Assistance</p>
                <p className="text-sm font-black text-gray-800 break-all mt-0.5">{storeInfo.support_email}</p>
                <p className="text-[11px] text-gray-500 mt-1">Response within 2–4 business hours</p>
              </div>
            </div>
            <a 
              href={`mailto:${storeInfo.support_email}`}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl text-center transition shadow-xs flex items-center justify-center gap-1.5"
            >
              <FiMail className="text-xs" /> Send Us an Email
            </a>
          </div>

          {/* Working Hours */}
          <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg">
                <FiClock />
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Offline Store Hours</p>
                <p className="text-sm font-black text-gray-800 mt-0.5">{storeInfo.store_timing} IST</p>
                <p className="text-[11px] text-emerald-600 font-semibold mt-1">Open 7 days a week (Mon – Sun)</p>
              </div>
            </div>
            <div className="py-2.5 bg-gray-50 text-gray-600 font-semibold text-xs rounded-xl text-center border border-gray-100">
              ⚡ 10-Minute Rapid Delivery
            </div>
          </div>
        </div>

        {/* Business Office & Hub Details */}
        <div className="bg-white p-6 sm:p-7 rounded-3xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex justify-between items-center border-b border-gray-100 pb-3">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider flex items-center gap-2">
              <FiMapPin className="text-emerald-600" /> Registered Business &amp; Principal Place of Business
            </h3>
            <span className="text-[10px] text-gray-400 font-mono">Kerala, India</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="bg-gray-50/80 p-4 rounded-2xl border border-gray-100 space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-extrabold text-gray-800 text-sm">{storeInfo.store_name}</p>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  GST Registered
                </span>
              </div>
              <p className="text-gray-700 leading-relaxed font-medium">
                {storeInfo.shop_address}
              </p>
              <div className="text-[11px] text-gray-500 pt-1 border-t border-gray-200/60 space-y-0.5">
                <p><span className="font-semibold text-gray-700">Landmark:</span> Near GLPS Puthanchery</p>
                <p><span className="font-semibold text-gray-700">Location:</span> Ulliyeri, Kozhikode, Kerala - 673323</p>
              </div>
            </div>

            <div className="bg-gray-50/80 p-4 rounded-2xl border border-gray-100 space-y-2 text-gray-600">
              <div className="flex justify-between items-center py-1 border-b border-gray-200/60">
                <span className="text-gray-500">Legal Entity:</span>
                <span className="font-bold text-gray-800">Supermarket / Retail Merchant</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-gray-200/60">
                <span className="text-gray-500">GSTIN:</span>
                <span className="font-mono font-bold text-emerald-700">{storeInfo.gst_number}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-gray-200/60">
                <span className="text-gray-500">Billing Currency:</span>
                <span className="font-bold text-emerald-700">INR (₹) Indian Rupee</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-gray-500">Jurisdiction:</span>
                <span className="font-bold text-gray-800">Kozhikode, Kerala</span>
              </div>
            </div>
          </div>
        </div>

        {/* Grievance Redressal (Mandatory under Consumer Protection Rules 2020) */}
        <div className="bg-white p-6 sm:p-7 rounded-3xl border border-gray-100 shadow-xs space-y-3">
          <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider flex items-center gap-2 border-b border-gray-50 pb-3">
            <FiShield className="text-emerald-600" /> Grievance Redressal Officer
          </h3>

          <p className="text-xs text-gray-500 leading-relaxed">
            In compliance with the <em>Information Technology Act, 2000</em> and the <em>Consumer Protection (E-Commerce) Rules, 2020</em>, the designated Grievance Officer details are published below for prompt issue escalation:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div className="p-3.5 bg-emerald-50/60 rounded-2xl border border-emerald-100 space-y-1">
              <p className="font-bold text-gray-800">Designation &amp; Address:</p>
              <p className="text-gray-700 font-medium">Customer Grievance &amp; Compliance Cell</p>
              <p className="text-[11px] text-gray-500 mt-1">
                Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323
              </p>
            </div>

            <div className="p-3.5 bg-emerald-50/60 rounded-2xl border border-emerald-100 space-y-1">
              <p className="font-bold text-gray-800">Contact Details:</p>
              <p className="text-gray-700 font-medium font-mono">Email: {storeInfo.support_email}</p>
              <p className="text-[11px] text-emerald-700 font-semibold">Response Time: Within 48 hours (Resolution in 30 days)</p>
            </div>
          </div>
        </div>

        {/* Quick In-App Self-Service Options */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            to="/orders"
            className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs hover:border-emerald-200 transition flex items-center gap-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg group-hover:scale-105 transition">
              <FiShoppingBag />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-800">Manage Orders</p>
              <p className="text-[10px] text-gray-400">Track live orders or view invoices</p>
            </div>
          </Link>

          <Link
            to="/tickets/new"
            className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs hover:border-emerald-200 transition flex items-center gap-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center text-lg group-hover:scale-105 transition">
              <FiLifeBuoy />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-800">Raise a Ticket</p>
              <p className="text-[10px] text-gray-400">Report product or delivery issue</p>
            </div>
          </Link>

          <Link
            to="/support"
            className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs hover:border-emerald-200 transition flex items-center gap-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center text-lg group-hover:scale-105 transition">
              <FiCheckCircle />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-800">Browse FAQs</p>
              <p className="text-[10px] text-gray-400">Instant answers to top questions</p>
            </div>
          </Link>
        </div>

        {/* Footer Legal & Policy Navigation */}
        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs text-center space-y-2">
          <p className="text-xs font-bold text-gray-700">Official Qiyam Mart Legal &amp; Policy Pages:</p>
          <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-1 text-xs font-semibold text-emerald-700">
            <Link to="/terms-and-conditions" className="hover:underline flex items-center gap-1">
              <FiFileText /> Terms &amp; Conditions
            </Link>
            <span className="text-gray-300">•</span>
            <Link to="/refunds-and-cancellations" className="hover:underline flex items-center gap-1">
              <FiRefreshCw /> Refunds &amp; Cancellations
            </Link>
            <span className="text-gray-300">•</span>
            <Link to="/privacypolicy" className="hover:underline flex items-center gap-1">
              <FiShield /> Privacy Policy
            </Link>
          </div>
          <p className="text-[10px] text-gray-400 pt-1">
            © {new Date().getFullYear()} {storeInfo.store_name} • GSTIN: {storeInfo.gst_number} • Kozhikode, Kerala
          </p>
        </div>

      </div>
    </div>
  );
}
