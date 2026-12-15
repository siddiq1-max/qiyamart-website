import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FiShield, FiArrowLeft, FiChevronDown, FiChevronUp, 
  FiLock, FiEye, FiServer, FiCheckCircle 
} from 'react-icons/fi';
import api from '../services/api';

export default function PrivacyPolicyPage() {
  const navigate = useNavigate();

  // Store details fetched dynamically from StoreSetting model
  const [storeInfo, setStoreInfo] = useState({
    store_name: 'Qiyam Mart',
    support_email: 'qiyammartonline@gmail.com',
    store_address: 'Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323',
  });

  const [loading, setLoading] = useState(true);
  const [openSectionIndex, setOpenSectionIndex] = useState(0);

  // Fetch live store settings for dynamic app/store naming
  useEffect(() => {
    const fetchStoreDetails = async () => {
      try {
        setLoading(true);
        const res = await api.get('/adminpanel/settings/');
        if (res.data) {
          setStoreInfo({
            store_name: res.data.store_name || 'Qiyam Mart',
            support_email: res.data.support_email || 'qiyammartonline@gmail.com',
            store_address: res.data.store_address || 'Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323',
          });
        }
      } catch (err) {
        console.error('Failed to fetch store settings:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchStoreDetails();
  }, []);

  const toggleSection = (index) => {
    setOpenSectionIndex(openSectionIndex === index ? null : index);
  };

  const policySections = [
    {
      title: "1. Information We Collect",
      icon: <FiEye className="text-emerald-500" />,
      content: `When you use ${storeInfo.store_name}, we collect basic information required to process your delivery. This includes your name, phone number, delivery address, GPS location (to verify delivery boundary zones), and order history.`
    },
    {
      title: "2. How We Use Your Data",
      icon: <FiServer className="text-emerald-500" />,
      content: `Your data is strictly used to fulfill and track your grocery orders, calculate optimal delivery routes, send real-time order status updates, and provide customer support. We do not sell or trade your personal information to third-party marketers.`
    },
    {
      title: "3. Location Data & Permissions",
      icon: <FiLock className="text-emerald-500" />,
      content: `Location coordinates are collected only when you select or save a delivery address using our interactive map picker. This ensures accurate doorstep delivery inside our active service zones.`
    },
    {
      title: "4. Payment & Transaction Security",
      icon: <FiShield className="text-emerald-500" />,
      content: "All online payments are securely processed through encrypted payment gateways (such as Cashfree). We never store your raw card numbers, CVVs, or banking credentials on our servers."
    },
    {
      title: "5. Data Retention & Your Rights",
      icon: <FiCheckCircle className="text-emerald-500" />,
      content: `You have full control over your saved addresses and profile data within your account settings. You can request account deletion or data clarification at any time by contacting our support team at ${storeInfo.support_email || 'qiyammartonline@gmail.com'}.`
    },
    {
      title: "6. Grievance Officer & Registered Office",
      icon: <FiShield className="text-emerald-500" />,
      content: `In accordance with Information Technology Act 2000 and rules made there under, you may contact our Grievance Officer at ${storeInfo.support_email || 'qiyammartonline@gmail.com'} or write to our registered office: ${storeInfo.store_address}.`
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50 font-poppins pb-24 p-4 max-w-lg mx-auto space-y-5">
      {/* Top Header */}
      <div className="flex items-center gap-3 pt-2">
        <button 
          onClick={() => navigate(-1)} 
          className="p-2.5 bg-white border border-gray-100 rounded-2xl text-gray-700 hover:bg-gray-50 transition cursor-pointer"
        >
          <FiArrowLeft className="text-base" />
        </button>
        <div>
          <h1 className="text-lg font-black text-gray-800">Privacy Policy</h1>
          <p className="text-[11px] text-gray-400 font-medium">How we protect and use your data</p>
        </div>
      </div>

      {/* Main Privacy Banner */}
      <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-6 rounded-3xl text-white shadow-lg shadow-emerald-500/20 space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-2xl font-black mb-3">
          <FiShield />
        </div>
        <h2 className="text-xl font-extrabold">{storeInfo.store_name} Data Security</h2>
        <p className="text-xs opacity-90 leading-relaxed font-medium">
          Your privacy is essential to us. We are committed to processing your personal information transparently and securely.
        </p>
      </div>

      {/* Highlights Card */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
        <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2 border-b border-gray-50 pb-3">
          <FiLock className="text-emerald-500" /> Key Guarantees
        </h3>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div className="p-3 bg-emerald-50/70 border border-emerald-100 rounded-2xl space-y-1">
            <p className="text-xs font-extrabold text-emerald-800">Encrypted Payments</p>
            <p className="text-[10px] text-emerald-600 font-medium">256-Bit SSL protection</p>
          </div>
          <div className="p-3 bg-teal-50/70 border border-teal-100 rounded-2xl space-y-1">
            <p className="text-xs font-extrabold text-teal-800">No Data Selling</p>
            <p className="text-[10px] text-teal-600 font-medium">100% Private & safe</p>
          </div>
        </div>
      </div>

      {/* Policy Accordions */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider border-b border-gray-50 pb-3">
          Policy Clauses
        </h3>

        {loading ? (
          <div className="py-4 text-center text-xs text-gray-400 font-semibold">
            Loading privacy policies...
          </div>
        ) : (
          <div className="space-y-2.5">
            {policySections.map((section, index) => {
              const isOpen = openSectionIndex === index;
              return (
                <div 
                  key={index} 
                  className="border border-gray-100 rounded-2xl overflow-hidden transition"
                >
                  <button
                    onClick={() => toggleSection(index)}
                    className="w-full p-3.5 text-left bg-gray-50/60 hover:bg-gray-100/50 flex justify-between items-center gap-3 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm">{section.icon}</span>
                      <span className="text-xs font-bold text-gray-800 leading-snug">
                        {section.title}
                      </span>
                    </div>
                    <div className="text-gray-400 shrink-0 text-sm">
                      {isOpen ? <FiChevronUp /> : <FiChevronDown />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="p-3.5 bg-white text-xs text-gray-600 border-t border-gray-100 leading-relaxed font-medium">
                      {section.content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Disclaimer */}
      <p className="text-[10px] text-gray-400 text-center font-medium px-4">
        Last updated: August 2026 • By using {storeInfo.store_name}, you agree to our privacy terms.
      </p>
    </div>
  );
}