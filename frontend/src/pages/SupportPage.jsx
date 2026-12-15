import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  FiHeadphones, FiPhone, FiMail, FiHelpCircle, 
  FiChevronDown, FiChevronUp, FiArrowLeft, FiMessageSquare, FiClock,
  FiFileText, FiRefreshCw, FiShield 
} from 'react-icons/fi';
import api from '../services/api';

export default function SupportPage() {
  const navigate = useNavigate();

  // Support details fetched dynamically from StoreSetting model
  const [supportInfo, setSupportInfo] = useState({
    store_name: 'Qiyam Mart',
    support_phone: '+91 96453 45333',
    support_email: 'qiyammartonline@gmail.com',
    store_timing: '8:00 AM - 10:00 PM',
    gst_number: '32CLRPM8316H1ZT',
    store_address: 'Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323',
    is_store_open: true,
  });

  const [loading, setLoading] = useState(true);
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  // Fetch live store settings for dynamic contact info
  useEffect(() => {
    const fetchSupportDetails = async () => {
      try {
        setLoading(true);
        const res = await api.get('/adminpanel/settings/');
        if (res.data) {
          setSupportInfo({
            store_name: res.data.store_name || 'Qiyam Mart',
            support_phone: res.data.support_phone || '+91 96453 45333',
            support_email: res.data.support_email || 'qiyammartonline@gmail.com',
            store_timing: res.data.store_timing || '8:00 AM - 10:00 PM',
            gst_number: res.data.gst_number || '32CLRPM8316H1ZT',
            store_address: res.data.store_address || 'Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323',
            is_store_open: res.data.is_store_open ?? true,
          });
        }
      } catch (err) {
        console.error('Failed to fetch support details:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchSupportDetails();
  }, []);

  const toggleFaq = (index) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  const faqs = [
    {
      question: `How fast will my ${supportInfo.store_name} order arrive?`,
      answer: "Orders are typically delivered within 1 day (24 hours) from the time of order confirmation."
    },
    {
      question: "How can I track my live order status?",
      answer: "You can track your order status in real-time by going to 'My Orders' in your profile section. You will receive updates as your order is packed and dispatched."
    },
    {
      question: "What payment methods are accepted?",
      answer: "We accept Online Payments (Credit/Debit cards, UPI, Netbanking) via Cashfree, as well as Cash on Delivery (COD) and Qiyam Wallet."
    },
    {
      question: "How do I cancel an order or request a refund?",
      answer: "Orders can be cancelled before they are packed directly from your order detail view. Once cancelled, refunds for online payments are credited instantly back to your Qiyam Wallet or original payment method."
    },
    {
      question: "What are the store operating hours?",
      answer: `Our offline supermarket store is open from ${supportInfo.store_timing || '8:00 AM - 10:00 PM'} every day (Monday to Sunday). Orders placed online are packed and delivered during store hours.`
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50 font-poppins pb-36 sm:pb-10 p-4 max-w-lg mx-auto space-y-5">
      {/* Top Header */}
      <div className="flex items-center gap-3 pt-2">
        <button 
          onClick={() => navigate(-1)} 
          className="p-2.5 bg-white border border-gray-100 rounded-2xl text-gray-700 hover:bg-gray-50 transition cursor-pointer"
        >
          <FiArrowLeft className="text-base" />
        </button>
        <div>
          <h1 className="text-lg font-black text-gray-800">Help & Support</h1>
          <p className="text-[11px] text-gray-400 font-medium">Get in touch with us or browse FAQs</p>
        </div>
      </div>

      {/* Main Support Banner */}
      <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-6 rounded-3xl text-white shadow-lg shadow-emerald-500/20 space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-2xl font-black mb-3">
          <FiHeadphones />
        </div>
        <h2 className="text-xl font-extrabold">{supportInfo.store_name} Customer Care</h2>
        <p className="text-xs opacity-90 leading-relaxed font-medium">
          Have an issue with an ongoing order or product? Our support team is here to assist you.
        </p>
      </div>

      {/* Dynamic Direct Contact Options Card */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2 border-b border-gray-50 pb-3">
          <FiMessageSquare className="text-emerald-500" /> Direct Support Channels
        </h3>

        {loading ? (
          <div className="py-4 text-center text-xs text-gray-400 font-semibold">
            Loading contact details...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {/* Call Support Link */}
            {supportInfo.support_phone ? (
              <a
                href={`tel:${supportInfo.support_phone}`}
                className="p-3.5 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/60 rounded-2xl flex items-center justify-between text-emerald-800 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-emerald-500 text-white rounded-xl text-base shadow-sm shadow-emerald-500/30">
                    <FiPhone />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold">Call Customer Support</p>
                    <p className="text-[11px] font-mono font-bold text-emerald-700">{supportInfo.support_phone}</p>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold bg-emerald-500 text-white px-3 py-1 rounded-xl">
                  Call Now
                </span>
              </a>
            ) : (
              <div className="p-3 bg-gray-50 rounded-2xl text-xs text-gray-400 text-center font-medium">
                Phone support is currently unavailable.
              </div>
            )}

            {/* Email Support Link */}
            {supportInfo.support_email ? (
              <a
                href={`mailto:${supportInfo.support_email}`}
                className="p-3.5 bg-sky-50 hover:bg-sky-100/80 border border-sky-200/60 rounded-2xl flex items-center justify-between text-sky-800 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-sky-500 text-white rounded-xl text-base shadow-sm shadow-sky-500/30">
                    <FiMail />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold">Email Support Team</p>
                    <p className="text-[11px] font-medium text-sky-700 break-all">{supportInfo.support_email}</p>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold bg-sky-500 text-white px-3 py-1 rounded-xl shrink-0">
                  Send Email
                </span>
              </a>
            ) : (
              <div className="p-3 bg-gray-50 rounded-2xl text-xs text-gray-400 text-center font-medium">
                Email support is currently unavailable.
              </div>
            )}
          </div>
        )}

        {/* Operating Status Note */}
        <div className="flex items-center gap-2 text-[10px] text-gray-400 pt-1 font-semibold">
          <FiClock className="text-emerald-500 text-xs shrink-0" />
          <span>Support &amp; Offline store hours: Mon - Sun | {supportInfo.store_timing || '8:00 AM - 10:00 PM'}</span>
        </div>
        <div className="flex items-center justify-between text-[10px] text-gray-400 font-medium pt-1 border-t border-gray-50">
          <span>Official Registration</span>
          <span className="font-mono font-semibold text-gray-600">GSTIN: {supportInfo.gst_number || '32CLRPM8316H1ZT'}</span>
        </div>
        <div className="text-[10px] text-gray-400 font-medium pt-1 border-t border-gray-50">
          <p className="font-semibold text-gray-600">Registered Business Address:</p>
          <p className="text-gray-500 mt-0.5 leading-relaxed">{supportInfo.store_address}</p>
        </div>
      </div>

      {/* Policy & Legal Quick Cards */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
        <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2 border-b border-gray-50 pb-3">
          <FiFileText className="text-emerald-500" /> Policies & Legal Compliance
        </h3>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <Link
            to="/contact-us"
            className="p-3 bg-gray-50 hover:bg-emerald-50/60 border border-gray-100 hover:border-emerald-200 rounded-2xl transition flex items-center gap-2 font-bold text-gray-700 hover:text-emerald-800"
          >
            <FiPhone className="text-emerald-500 shrink-0" />
            <span>Contact Us</span>
          </Link>
          <Link
            to="/terms-and-conditions"
            className="p-3 bg-gray-50 hover:bg-emerald-50/60 border border-gray-100 hover:border-emerald-200 rounded-2xl transition flex items-center gap-2 font-bold text-gray-700 hover:text-emerald-800"
          >
            <FiFileText className="text-emerald-500 shrink-0" />
            <span>Terms & Conditions</span>
          </Link>
          <Link
            to="/refunds-and-cancellations"
            className="p-3 bg-gray-50 hover:bg-emerald-50/60 border border-gray-100 hover:border-emerald-200 rounded-2xl transition flex items-center gap-2 font-bold text-gray-700 hover:text-emerald-800"
          >
            <FiRefreshCw className="text-emerald-500 shrink-0" />
            <span>Refunds & Cancellations</span>
          </Link>
          <Link
            to="/privacypolicy"
            className="p-3 bg-gray-50 hover:bg-emerald-50/60 border border-gray-100 hover:border-emerald-200 rounded-2xl transition flex items-center gap-2 font-bold text-gray-700 hover:text-emerald-800"
          >
            <FiShield className="text-emerald-500 shrink-0" />
            <span>Privacy Policy</span>
          </Link>
        </div>
      </div>

      {/* FAQ Accordion Section */}
      <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2 border-b border-gray-50 pb-3">
          <FiHelpCircle className="text-emerald-500" /> Frequently Asked Questions
        </h3>

        <div className="space-y-2.5">
          {faqs.map((faq, index) => {
            const isOpen = openFaqIndex === index;
            return (
              <div 
                key={index} 
                className="border border-gray-100 rounded-2xl overflow-hidden transition"
              >
                <button
                  onClick={() => toggleFaq(index)}
                  className="w-full p-3.5 text-left bg-gray-50/60 hover:bg-gray-100/50 flex justify-between items-center gap-3 transition cursor-pointer"
                >
                  <span className="text-xs font-bold text-gray-800 leading-snug">
                    {faq.question}
                  </span>
                  <div className="text-gray-400 shrink-0 text-sm">
                    {isOpen ? <FiChevronUp /> : <FiChevronDown />}
                  </div>
                </button>

                {isOpen && (
                  <div className="p-3.5 bg-white text-xs text-gray-600 border-t border-gray-100 leading-relaxed font-medium">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}