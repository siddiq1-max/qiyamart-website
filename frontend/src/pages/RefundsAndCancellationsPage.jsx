import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  FiRefreshCw, FiArrowLeft, FiCheckCircle, FiClock, 
  FiAlertCircle, FiShield, FiPhone, FiMail, FiFileText,
  FiChevronDown, FiChevronUp, FiDollarSign, FiPackage 
} from 'react-icons/fi';
import api from '../services/api';

export default function RefundsAndCancellationsPage() {
  const navigate = useNavigate();

  const [storeInfo, setStoreInfo] = useState({
    store_name: 'Qiyam Mart',
    support_phone: '+91 96453 45333',
    support_email: 'qiyammartonline@gmail.com',
    store_timing: '8:00 AM - 10:00 PM',
    gst_number: '32CLRPM8316H1ZT',
    shop_address: 'Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323',
  });

  const [openSectionIndex, setOpenSectionIndex] = useState(0);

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

  const toggleSection = (index) => {
    setOpenSectionIndex(openSectionIndex === index ? null : index);
  };

  const policySections = [
    {
      id: 'cancellation',
      title: '1. Order Cancellation Policy',
      icon: <FiClock className="text-emerald-500" />,
      content: (
        <div className="space-y-2.5">
          <p>
            At {storeInfo.store_name}, we understand that plans can change. We have designed a transparent, customer-friendly cancellation policy:
          </p>
          <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-100 space-y-1.5 text-xs text-emerald-900">
            <p className="font-bold">✅ When can you cancel?</p>
            <ul className="list-disc pl-5 space-y-1 text-emerald-800">
              <li>You can freely cancel your order while it is in <strong>&quot;Placed&quot;</strong> or <strong>&quot;Confirmed&quot;</strong> status.</li>
              <li>Cancellation is <strong>100% free of charge</strong>. No cancellation fees or penalty deductions are applied.</li>
            </ul>
          </div>
          <div className="bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200/70 space-y-1.5 text-xs text-amber-900">
            <p className="font-bold">⚠️ When are cancellations closed?</p>
            <ul className="list-disc pl-5 space-y-1 text-amber-800">
              <li>Once our local fulfillment team begins <strong>&quot;Packing&quot;</strong> perishable groceries or hands the package to our delivery partner for <strong>&quot;Out for Delivery&quot;</strong>, cancellations are closed.</li>
              <li>This restriction is necessary to prevent waste of fresh dairy, fruits, vegetables, and perishable items.</li>
            </ul>
          </div>
          <p className="text-xs text-gray-500">
            To cancel an eligible order, navigate to <Link to="/orders" className="text-emerald-600 font-bold underline">My Orders</Link> or the <Link to="/orders/track" className="text-emerald-600 font-bold underline">Order Tracking Page</Link> and tap the &quot;Cancel Order&quot; button.
          </p>
        </div>
      )
    },
    {
      id: 'refund-timeline',
      title: '2. Refund Settlement Timelines & Methods',
      icon: <FiDollarSign className="text-emerald-500" />,
      content: (
        <div className="space-y-3">
          <p>
            When an order is successfully cancelled or a return claim is approved, refunds are credited through the following settlement channels:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 bg-emerald-50/60 border border-emerald-100 rounded-2xl space-y-1">
              <span className="font-black text-emerald-800 uppercase tracking-wide text-[10px] bg-emerald-100 px-2 py-0.5 rounded-md">
                Fastest Method
              </span>
              <p className="font-extrabold text-gray-800 text-sm mt-1">Qiyam Mart Wallet</p>
              <p className="text-gray-600">
                <strong>Timeline: Instant (0 to 15 minutes)</strong>. Balance is immediately available for subsequent orders with one-click checkout.
              </p>
            </div>

            <div className="p-3.5 bg-teal-50/60 border border-teal-100 rounded-2xl space-y-1">
              <span className="font-black text-teal-800 uppercase tracking-wide text-[10px] bg-teal-100 px-2 py-0.5 rounded-md">
                Original Payment Source
              </span>
              <p className="font-extrabold text-gray-800 text-sm mt-1">UPI, Cards &amp; NetBanking</p>
              <p className="text-gray-600">
                <strong>Timeline: 5 to 7 Business Days</strong>. Credited directly back to your issuing bank account / card as per RBI &amp; payment gateway clearing cycles.
              </p>
            </div>
          </div>

          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 text-xs text-gray-600">
            <strong className="text-gray-800">Cash on Delivery (COD) Orders:</strong> In case a COD order has been paid for and returned, refunds will be credited instantly to your Qiyam Wallet or directly transferred to your bank account via NEFT/UPI upon verification.
          </div>
        </div>
      )
    },
    {
      id: 'returns-replacements',
      title: '3. Return & Replacement Quality Guarantee',
      icon: <FiPackage className="text-emerald-500" />,
      content: (
        <div className="space-y-2.5">
          <p>
            We take extreme care in quality inspection, packaging, and cold-chain handling. If you receive an unsatisfactory item, we offer hassle-free return and replacement:
          </p>
          <div className="space-y-2 text-xs">
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 space-y-0.5">
              <p className="font-bold text-gray-800">🍎 Fresh Produce &amp; Perishables (Fruits, Vegetables, Dairy, Bakery):</p>
              <p className="text-gray-600">Please report any quality defects, freshness issues, or damage within <strong>2 hours of delivery</strong>.</p>
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 space-y-0.5">
              <p className="font-bold text-gray-800">📦 Packaged Foods &amp; Non-Perishables (FMCG, Grains, Household):</p>
              <p className="text-gray-600">Return or replacement requests can be raised within <strong>48 hours of delivery</strong> with the original packaging intact.</p>
            </div>

            <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-100 space-y-0.5 text-rose-900">
              <p className="font-bold">❌ Damaged, Expired, or Wrong Item Received:</p>
              <p className="text-rose-800">We guarantee an immediate 100% free replacement or full refund with no return shipping fees.</p>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'how-to-claim',
      title: '4. How to Request a Refund or Replacement',
      icon: <FiCheckCircle className="text-emerald-500" />,
      content: (
        <div className="space-y-2 text-xs text-gray-600">
          <p>Raising a refund or replacement request is simple and fully digital:</p>
          <ol className="list-decimal pl-5 space-y-1.5 text-gray-700">
            <li>Open the {storeInfo.store_name} App and go to <Link to="/orders" className="text-emerald-600 font-bold underline">My Orders</Link>.</li>
            <li>Select the specific order containing the problematic item.</li>
            <li>Tap <strong>&quot;Raise a Ticket&quot;</strong> or navigate to the <Link to="/support" className="text-emerald-600 font-bold underline">Support Page</Link>.</li>
            <li>Attach a clear photograph of the damaged or defective item and submit your request.</li>
            <li>Our customer care team will verify your ticket and initiate an instant wallet refund or replacement delivery within <strong>2 to 4 hours</strong>.</li>
          </ol>
        </div>
      )
    },
    {
      id: 'compliance',
      title: '5. Regulatory Information & Merchant Details',
      icon: <FiShield className="text-emerald-500" />,
      content: (
        <div className="space-y-2 text-xs text-gray-600">
          <p>
            This policy complies with the <em>Consumer Protection (E-Commerce) Rules, 2020</em> and Reserve Bank of India (RBI) payment gateway settlement guidelines.
          </p>
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 space-y-1 font-mono text-[11px]">
            <p><strong>Merchant Trade Name:</strong> {storeInfo.store_name}</p>
            <p><strong>GST Identification Number (GSTIN):</strong> {storeInfo.gst_number}</p>
            <p><strong>Support Email:</strong> {storeInfo.support_email}</p>
            <p><strong>Customer Helpline:</strong> {storeInfo.support_phone}</p>
            <p><strong>Offline Store Timings:</strong> {storeInfo.store_timing} (Mon – Sun)</p>
            <p><strong>Registered Business Address:</strong> {storeInfo.shop_address}</p>
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50/50 font-poppins pb-24">
      {/* Top Header */}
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
              <h1 className="text-base sm:text-lg font-black text-gray-800">Refunds &amp; Cancellations</h1>
              <p className="text-[11px] text-gray-400 font-medium">Hassle-free cancellation and transparent refund policy</p>
            </div>
          </div>
          <span className="text-[10px] font-bold font-mono text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            GSTIN: {storeInfo.gst_number}
          </span>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">

        {/* Hero Banner */}
        <div className="bg-gradient-to-r from-teal-600 via-emerald-600 to-emerald-500 rounded-3xl p-6 sm:p-8 text-white shadow-lg shadow-emerald-500/15 space-y-2">
          <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-extrabold uppercase tracking-wider inline-block">
            100% Customer Satisfaction Guarantee
          </span>
          <h2 className="text-2xl sm:text-3xl font-black leading-tight">
            Transparent Cancellations &amp; Fast Refunds
          </h2>
          <p className="text-xs sm:text-sm text-emerald-50 leading-relaxed font-medium max-w-2xl">
            Free cancellation before packing, instant wallet refunds, and 5–7 day banking source reversals for all transactions processed in Indian Rupees (INR / ₹).
          </p>
        </div>

        {/* Highlights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-1">
            <div className="flex items-center gap-2 text-emerald-600 font-bold text-xs uppercase">
              <FiCheckCircle /> Zero Fee Cancellation
            </div>
            <p className="text-xs text-gray-700 font-semibold">100% Free before packing</p>
            <p className="text-[10px] text-gray-400">Cancel directly from order tracking</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-1">
            <div className="flex items-center gap-2 text-teal-600 font-bold text-xs uppercase">
              <FiDollarSign /> Instant Wallet Refund
            </div>
            <p className="text-xs text-gray-700 font-semibold">Credited within 0–15 mins</p>
            <p className="text-[10px] text-gray-400">Reuse immediately on checkout</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-1">
            <div className="flex items-center gap-2 text-blue-600 font-bold text-xs uppercase">
              <FiRefreshCw /> Bank Card Reversal
            </div>
            <p className="text-xs text-gray-700 font-semibold">5 to 7 Working Days</p>
            <p className="text-[10px] text-gray-400">Credited to original source account</p>
          </div>
        </div>

        {/* Policy Accordion */}
        <div className="bg-white p-5 sm:p-7 rounded-3xl border border-gray-100 shadow-xs space-y-3">
          <div className="flex justify-between items-center border-b border-gray-100 pb-3">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">
              Refund &amp; Cancellation Policy Sections
            </h3>
            <span className="text-[10px] text-gray-400">Tap section to expand</span>
          </div>

          <div className="space-y-3 pt-2">
            {policySections.map((sec, idx) => {
              const isOpen = openSectionIndex === idx;
              return (
                <div 
                  key={sec.id}
                  className="border border-gray-100 rounded-2xl overflow-hidden transition"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(idx)}
                    className="w-full p-4 text-left bg-gray-50/70 hover:bg-gray-100/60 flex justify-between items-center gap-3 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-base">{sec.icon}</span>
                      <span className="text-xs sm:text-sm font-bold text-gray-800">
                        {sec.title}
                      </span>
                    </div>
                    <div className="text-gray-400 text-sm shrink-0">
                      {isOpen ? <FiChevronUp /> : <FiChevronDown />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="p-4 sm:p-5 bg-white text-xs text-gray-600 border-t border-gray-100 leading-relaxed space-y-2">
                      {sec.content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Need Help CTA */}
        <div className="bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 p-5 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h4 className="text-sm font-black text-emerald-950">Need Help with an Order or Refund?</h4>
            <p className="text-xs text-emerald-800/80 mt-0.5">
              Our customer happiness team in Kozhikode is ready to assist you right now.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <Link
              to="/contact-us"
              className="px-4 py-2.5 bg-emerald-600 text-white font-bold text-xs rounded-xl hover:bg-emerald-700 transition shadow-sm"
            >
              Contact Support
            </Link>
            <Link
              to="/orders"
              className="px-4 py-2.5 bg-white border border-emerald-200 text-emerald-800 font-bold text-xs rounded-xl hover:bg-emerald-50 transition"
            >
              My Orders
            </Link>
          </div>
        </div>

        {/* Footer Legal Notice */}
        <div className="text-center space-y-1 text-xs text-gray-400 pt-2">
          <p>Last Revised: November 2026 • {storeInfo.store_name} Customer Care Policy.</p>
          <div className="flex justify-center gap-4 text-emerald-700 font-semibold pt-1">
            <Link to="/contact-us" className="hover:underline">Contact Us</Link>
            <span>•</span>
            <Link to="/terms-and-conditions" className="hover:underline">Terms &amp; Conditions</Link>
            <span>•</span>
            <Link to="/privacypolicy" className="hover:underline">Privacy Policy</Link>
          </div>
        </div>

      </div>
    </div>
  );
}
