import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  FiFileText, FiArrowLeft, FiChevronDown, FiChevronUp, 
  FiShield, FiDollarSign, FiTruck, FiRefreshCw, FiPhone 
} from 'react-icons/fi';
import api from '../services/api';

export default function TermsAndConditionsPage() {
  const navigate = useNavigate();

  const [storeInfo, setStoreInfo] = useState({
    store_name: 'QiyamMart',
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

  const sections = [
    {
      id: 'acceptance',
      title: '1. Acceptance of Terms',
      icon: <FiFileText className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            Welcome to {storeInfo.store_name}. These Terms and Conditions (&quot;Terms&quot;) constitute a legally binding agreement between you (&quot;User&quot;, &quot;Customer&quot;, or &quot;You&quot;) and {storeInfo.store_name} (&quot;We&quot;, &quot;Us&quot;, or &quot;Our&quot;), having its registered office at {storeInfo.shop_address}, operating under GSTIN {storeInfo.gst_number}.
          </p>
          <p>
            By accessing or using our mobile application, Progressive Web App (PWA), or website (the &quot;Platform&quot;), you agree to be bound by these Terms and our Privacy Policy and Refunds &amp; Cancellations Policy. If you do not agree, please refrain from using our Platform.
          </p>
        </div>
      )
    },
    {
      id: 'eligibility',
      title: '2. User Eligibility & Account Registration',
      icon: <FiShield className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            To use our Platform and place orders, you must be at least 18 years of age and competent to enter into a legally binding contract under the Indian Contract Act, 1872.
          </p>
          <p>
            You are responsible for maintaining the confidentiality of your login credentials (phone number, OTP, and account access) and for all activities that occur under your account. You agree to provide accurate, complete, and updated delivery and contact details.
          </p>
        </div>
      )
    },
    {
      id: 'products-pricing',
      title: '3. Products, Pricing & Currency (INR)',
      icon: <FiDollarSign className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            <strong className="text-gray-800">Listed Products &amp; Services:</strong> {storeInfo.store_name} lists a comprehensive range of daily grocery essentials including fresh fruits, vegetables, dairy products, bakery items, spices, pulses, beverages, packaged foods, and household care items.
          </p>
          <p>
            <strong className="text-gray-800">Pricing in Indian National Rupees (INR):</strong> All prices displayed on our Platform are denominated strictly in <strong>Indian Rupees (INR / ₹)</strong>. Prices are inclusive of applicable Goods and Services Tax (CGST and SGST) under GSTIN <strong>{storeInfo.gst_number}</strong>.
          </p>
          <p>
            While we strive to ensure accurate pricing and product imagery, weights of natural fresh produce (such as vegetables and fruits) may vary slightly within reasonable commercial standards. In case of any technical discrepancy, the final amount displayed at checkout will prevail.
          </p>
          <p>
            <strong className="text-gray-800">Product Images &amp; Descriptions:</strong> Product images displayed on our Platform are provided for illustrative and reference purposes only. Some images may be sourced from publicly available online references or suppliers and may not always represent the exact product supplied. Actual products may differ in packaging, colour, design, size, brand presentation, or appearance. Product availability, packaging, and brand variations may occur depending on supplier stock and availability.
          </p>
          <p>
            Customers are encouraged to review the product name, description, specifications, and other available details before placing an order. {storeInfo.store_name} aims to provide accurate product information and continuously improve the quality and accuracy of product images and descriptions.
          </p>
        </div>
      )
    },
    {
      id: 'payments',
      title: '4. Payment Methods & Gateway Security',
      icon: <FiShield className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            We offer multiple secure payment options for customer convenience:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-gray-600">
            <li><strong>Unified Payments Interface (UPI):</strong> Google Pay, PhonePe, Paytm, BHIM, and other bank UPI apps.</li>
            <li><strong>Credit &amp; Debit Cards:</strong> Visa, MasterCard, RuPay, Maestro, and American Express.</li>
            <li><strong>Net Banking:</strong> Major Indian commercial and nationalized banks.</li>
            <li><strong>QiyamMart Wallet:</strong> Fast one-click checkout with prepaid balances and instant refunds.</li>
            <li><strong>Cash on Delivery (COD):</strong> Cash or UPI on delivery at customer doorstep (within daily order limits).</li>
          </ul>
          <p>
            All online digital transactions are processed through <strong>RBI-authorized, PCI-DSS compliant payment aggregators (e.g., Cashfree / PayU)</strong> utilizing 256-bit encryption. {storeInfo.store_name} never stores your complete debit/credit card numbers or CVVs on its servers.
          </p>
        </div>
      )
    },
    {
      id: 'delivery',
      title: '5. Delivery Zone, Charges & OTP Protocol',
      icon: <FiTruck className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            <strong className="text-gray-800">Service Coverage:</strong> Delivery services are provided exclusively within designated delivery zones in Kozhikode (Calicut), Kerala. Orders placed for addresses outside our delivery perimeter will not be processed.
          </p>
          <p>
            <strong className="text-gray-800">Delivery Charges:</strong> Delivery fees consist of standard base fulfillment charges plus distance-based fees based on the delivery radius from our fulfillment hub, as calculated transparently on the Cart and Checkout pages. Orders exceeding the free delivery threshold qualify for waived base delivery charges.
          </p>
          <p>
            <strong className="text-gray-800">Delivery OTP Verification:</strong> To ensure parcel security and eliminate misdelivery, orders require a 4-digit One-Time Password (OTP) sent to the customer&apos;s phone/app to be verified by the delivery partner at the time of physical parcel handover.
          </p>
        </div>
      )
    },
    {
      id: 'cancellations-refunds',
      title: '6. Cancellations, Returns & Wallet Credits',
      icon: <FiRefreshCw className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            Customers may cancel an order free of charge at any time while the order status remains in <strong>&quot;Placed&quot;</strong> or <strong>&quot;Confirmed&quot;</strong> status.
          </p>
          <p>
            Once our store fulfillment team begins <strong>&quot;Packing&quot;</strong> perishable goods or hands the parcel to the delivery partner for <strong>&quot;Out for Delivery&quot;</strong>, orders cannot be cancelled to prevent food waste.
          </p>
          <p>
            All eligible refunds are processed immediately to your Qiyam Wallet or back to your original source payment method within 5–7 banking business days. Please refer to our complete <Link to="/refunds-and-cancellations" className="text-emerald-600 font-bold underline">Refunds &amp; Cancellations Policy</Link> for detailed timelines.
          </p>
        </div>
      )
    },
    {
      id: 'conduct',
      title: '7. User Conduct & Prohibited Uses',
      icon: <FiFileText className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            You agree not to use the Platform for any unlawful purposes, including but not limited to fraudulent transactions, abusing promotional coupon codes, submitting false claims, harassing delivery personnel, or attempting to reverse-engineer our proprietary systems.
          </p>
        </div>
      )
    },
    {
      id: 'governing-law',
      title: '8. Governing Law & Dispute Resolution',
      icon: <FiShield className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            These Terms shall be governed by and construed in accordance with the substantive laws of the Republic of India.
          </p>
          <p>
            Any disputes, controversies, or claims arising out of or relating to your use of {storeInfo.store_name} or transactions conducted through our payment gateways shall be subject to the exclusive jurisdiction of the competent courts located in <strong>Kozhikode (Calicut), Kerala, India</strong>.
          </p>
        </div>
      )
    },
    {
      id: 'contact',
      title: '9. Contact & Legal Inquiries',
      icon: <FiPhone className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            If you have questions, regulatory inquiries, or feedback regarding these Terms, please contact our administrative team:
          </p>
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 text-xs space-y-1">
            <p><strong>Entity Name:</strong> {storeInfo.store_name}</p>
            <p><strong>Registered Business Address:</strong> {storeInfo.shop_address}</p>
            <p><strong>Support Email:</strong> {storeInfo.support_email}</p>
            <p><strong>Helpline:</strong> {storeInfo.support_phone}</p>
            <p><strong>Offline Store Timings:</strong> {storeInfo.store_timing} (Mon – Sun)</p>
            <p><strong>GSTIN:</strong> {storeInfo.gst_number}</p>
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
              <h1 className="text-base sm:text-lg font-black text-gray-800">Terms &amp; Conditions</h1>
              <p className="text-[11px] text-gray-400 font-medium">User terms, payment policies, and legal agreements</p>
            </div>
          </div>
          <span className="text-[10px] font-bold font-mono text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            GSTIN: {storeInfo.gst_number}
          </span>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">

        {/* Hero Banner */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 rounded-3xl p-6 sm:p-8 text-white shadow-lg shadow-emerald-500/15 space-y-2">
          <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-extrabold uppercase tracking-wider inline-block">
            Customer Agreement • Kozhikode Jurisdiction
          </span>
          <h2 className="text-2xl sm:text-3xl font-black leading-tight">
            Terms of Service &amp; User Guidelines
          </h2>
          <p className="text-xs sm:text-sm text-emerald-50 leading-relaxed font-medium max-w-2xl">
            Please review these terms governing order placement, INR (₹) transactions, delivery zones, and customer rights when shopping with {storeInfo.store_name}.
          </p>
        </div>

        {/* Summary Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
            <p className="text-[10px] font-bold text-gray-400 uppercase">Billing Currency</p>
            <p className="text-sm font-black text-emerald-700 mt-0.5">INR (₹) Indian Rupee</p>
            <p className="text-[11px] text-gray-500 mt-1">Inclusive of applicable GST</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
            <p className="text-[10px] font-bold text-gray-400 uppercase">Authorized Gateways</p>
            <p className="text-sm font-black text-gray-800 mt-0.5">UPI, Cards, NetBanking</p>
            <p className="text-[11px] text-gray-500 mt-1">256-Bit SSL Encrypted</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
            <p className="text-[10px] font-bold text-gray-400 uppercase">Legal Jurisdiction</p>
            <p className="text-sm font-black text-gray-800 mt-0.5">Kozhikode, Kerala</p>
            <p className="text-[11px] text-gray-500 mt-1">Indian Consumer Rules 2020</p>
          </div>
        </div>

        {/* Policy Accordion Sections */}
        <div className="bg-white p-5 sm:p-7 rounded-3xl border border-gray-100 shadow-xs space-y-3">
          <div className="flex justify-between items-center border-b border-gray-100 pb-3">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">
              Terms &amp; Conditions Clauses
            </h3>
            <span className="text-[10px] text-gray-400">Tap clause to expand</span>
          </div>

          <div className="space-y-3 pt-2">
            {sections.map((sec, idx) => {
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

        {/* Footer Legal Notice */}
        <div className="text-center space-y-1 text-xs text-gray-400 pt-2">
          <p>Last Revised: November 2026 • Effective for all active users of {storeInfo.store_name}.</p>
          <div className="flex justify-center gap-4 text-emerald-700 font-semibold pt-1">
            <Link to="/contact-us" className="hover:underline">Contact Us</Link>
            <span>•</span>
            <Link to="/refunds-and-cancellations" className="hover:underline">Refunds &amp; Cancellations</Link>
            <span>•</span>
            <Link to="/privacypolicy" className="hover:underline">Privacy Policy</Link>
          </div>
        </div>

      </div>
    </div>
  );
}
