import React, { useState, useEffect } from 'react';
import { 
  FiPrinter, 
  FiRefreshCw, 
  FiPackage, 
  FiPhone, 
  FiMapPin, 
  FiUser, 
  FiX, 
  FiExternalLink,
  FiShoppingBag,
  FiTruck,
  FiStar,
  FiCheckCircle,
  FiClock,
  FiShield,
  FiEye,
  FiTag
} from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError, showWarning } from '../../context/PopupContext';
import ThermalReceiptModal from '../../components/admin/ThermalReceiptModal';
import { calculatePriceBreakdown, getItemPricing } from '../../utils/orderPricing';

export default function OrderManagementPage() {
  const [orders, setOrders] = useState([]);
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState(null);
  const [thermalOrder, setThermalOrder] = useState(null);
  const [showThermalModal, setShowThermalModal] = useState(false);

  // State for Map Modal Popup
  const [selectedMapAddress, setSelectedMapAddress] = useState(null);

  // State for Delivery Agent Detail Modal
  const [selectedAgent, setSelectedAgent] = useState(null);

  // State for Viewing Ordered Items Modal
  const [selectedItemsOrder, setSelectedItemsOrder] = useState(null);

  // Statuses matching Django Order.STATUS_CHOICES
  const statuses = [
    { code: 'PLACED', label: 'Placed', color: 'bg-blue-100 text-blue-700 border-blue-200' },
    { code: 'CONFIRMED', label: 'Confirmed', color: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
    { code: 'PACKING', label: 'Packing', color: 'bg-amber-100 text-amber-700 border-amber-200' },
    { code: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', color: 'bg-purple-100 text-purple-700 border-purple-200' },
    { code: 'DELIVERED', label: 'Delivered', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    { code: 'CANCELLED', label: 'Cancelled', color: 'bg-rose-100 text-rose-700 border-rose-200' },
  ];

  const fetchOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (channelFilter !== 'ALL') {
        params.order_type = channelFilter;
      }
      const res = await api.get('/orders/admin/', { params });
      const data = Array.isArray(res.data) ? res.data : res.data.results || [];
      console.log('Orders API Response:', data);
      setOrders(data);
    } catch (err) {
      console.error('Orders API error:', err);
      console.error('Request URL:', err.config?.baseURL, err.config?.url);
      console.error('HTTP status:', err.response?.status);
      console.error('Backend response:', err.response?.data);
      setError('Failed to fetch orders list.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { 
    fetchOrders(); 
  }, [channelFilter]);

  const handleStatusChange = async (orderId, newStatus, currentStatus) => {
    if (!['CONFIRMED', 'CANCELLED'].includes(newStatus)) {
      showWarning(`Status "${newStatus}" is managed automatically by the delivery agent flow.`, 'Status Restricted');
      return;
    }
    if (newStatus === 'CONFIRMED' && currentStatus !== 'PLACED') {
      showWarning(`Only PLACED orders can be confirmed. This order is already "${currentStatus}".`, 'Action Not Allowed');
      return;
    }
    const isConfirming = newStatus === 'CONFIRMED';
    const confirmed = await showConfirm({
      title: isConfirming ? 'Confirm Order?' : 'Cancel Order?',
      message: isConfirming
        ? 'Confirm this order? An OTP will be generated and all delivery agents will be alerted to pick it up.'
        : 'Cancel this order? Stock will be restored and payment refunded to customer wallet.',
      confirmText: isConfirming ? 'Yes, Confirm' : 'Yes, Cancel Order',
      cancelText: 'Go Back',
      isDestructive: !isConfirming,
    });
    if (!confirmed) return;

    setUpdatingId(orderId);
    try {
      const res = await api.patch(`/orders/admin/${orderId}/`, { status: newStatus });
      setOrders((prev) =>
        prev.map((ord) => (ord.id === orderId ? { ...ord, ...res.data } : ord))
      );
      if (newStatus === 'CONFIRMED') {
        showSuccess('Order confirmed! All online delivery agents have been alerted to pick up this order.', 'Order Confirmed');
      } else if (newStatus === 'CANCELLED') {
        showSuccess('Order cancelled successfully. Product stock has been restored and any paid amount has been refunded to the customer\'s wallet.', 'Order Cancelled');
      }
    } catch (err) {
      console.error('Failed to update status:', err);
      showError(err.response?.data?.detail || 'Failed to update order status.', 'Update Error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePrint = (order) => {
    setSelectedInvoiceOrder(order);
  };

  // Print only the invoice in an isolated document. This avoids the orders page,
  // modal scroll area, and application layout creating extra blank pages.
  const handleInvoicePrint = () => {
    const invoice = document.getElementById('printable-invoice');
    if (!invoice) return;

    const printFrame = document.createElement('iframe');
    printFrame.setAttribute('title', 'Invoice print');
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);

    const stylesheetMarkup = Array.from(
      document.querySelectorAll('link[rel="stylesheet"], style')
    ).map((node) => node.outerHTML).join('\n');

    printFrame.onload = () => {
      const printWindow = printFrame.contentWindow;
      if (!printWindow) {
        printFrame.remove();
        return;
      }
      printWindow.onafterprint = () => printFrame.remove();
      printWindow.focus();
      printWindow.print();
      // Fallback cleanup for browsers that do not fire afterprint reliably.
      window.setTimeout(() => {
        if (printFrame.isConnected) printFrame.remove();
      }, 30000);
    };

    const printDocument = printFrame.contentDocument;
    printDocument.open();
    printDocument.write(`<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Qiyam Mart Tax Invoice</title>
          ${stylesheetMarkup}
          <style>
            @page { size: A4; margin: 12mm; }
            html, body { margin: 0; padding: 0; width: 100%; background: #fff; }
            body { color: #1f2937; font-family: Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            #printable-invoice { display: block; position: static; width: 100%; height: auto; max-height: none; margin: 0; padding: 0; overflow: visible; box-sizing: border-box; }
            #printable-invoice .overflow-y-auto { overflow: visible !important; }
            #printable-invoice table { width: 100%; border-collapse: collapse; }
            #printable-invoice tr { break-inside: avoid; page-break-inside: avoid; }
            #printable-invoice .space-y-6 > :not([hidden]) ~ :not([hidden]) { margin-top: 14px !important; }
            #printable-invoice .p-6, #printable-invoice .p-4, #printable-invoice .p-3 { padding: 8px !important; }
            #printable-invoice .pb-6 { padding-bottom: 10px !important; }
            #printable-invoice .pt-5 { padding-top: 10px !important; }
            #printable-invoice img { max-width: 100%; }
          </style>
        </head>
        <body>${invoice.outerHTML}</body>
      </html>`);
    printDocument.close();
  };

  // Resolve product images returned by the API. Django ImageField values are
  // often relative paths (for example: /media/products/item.jpg), while some
  const PLACEHOLDER_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'%3E%3Crect width='80' height='80' fill='%23f3f4f6'/%3E%3Cpath d='M26 28h28v26H26z' fill='%23e5e7eb' rx='6'/%3E%3Cpath d='M34 28a6 6 0 0 1 12 0' stroke='%239ca3af' stroke-width='2.5' fill='none'/%3E%3Cpath d='M36 38h8M36 43h5' stroke='%239ca3af' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E";

  // API serializers return image_url or an object containing a url/src field.
  const getProductImage = (item) => {
    const product = item?.product || {};
    const imageValue =
      item?.image || item?.image_url || item?.product_image || item?.product_image_url ||
      product.image_url || product.image || product.thumbnail ||
      product.images?.[0]?.image_url || product.images?.[0]?.image ||
      product.images?.[0]?.url;

    let imagePath = imageValue;
    if (imagePath && typeof imagePath === 'object') {
      imagePath = imagePath.url || imagePath.src || imagePath.image || '';
    }
    if (typeof imagePath !== 'string' || !imagePath.trim()) return PLACEHOLDER_IMAGE;

    imagePath = imagePath.trim();
    if (/^(https?:)?\/\//i.test(imagePath) || imagePath.startsWith('data:') || imagePath.startsWith('blob:')) {
      return imagePath;
    }

    // Use the backend host for relative Django media paths, not the frontend host.
    const backendBase = api?.defaults?.baseURL || window.location.origin;
    try {
      const backendOrigin = new URL(backendBase, window.location.origin).origin;
      return new URL(imagePath.startsWith('/') ? imagePath : `/${imagePath}`, backendOrigin).href;
    } catch (error) {
      return imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
    }
  };

  const handleProductImageError = (event) => {
    event.currentTarget.onerror = null;
    event.currentTarget.src = PLACEHOLDER_IMAGE;
  };

  // Helper function to extract product identifier (Slug or ID)
  const getProductIdentifier = (item) => {
    return item.product?.slug || item.product_slug || (item.product?.id ? `ID: ${item.product.id}` : item.product_id ? `ID: ${item.product_id}` : 'N/A');
  };

  // Read the exact pin the customer saved on the Address Manager page
  const getOrderCoords = (ord) => {
    const details =
      (ord.address_detail && typeof ord.address_detail === 'object' && ord.address_detail) ||
      (ord.shipping_address_details && typeof ord.shipping_address_details === 'object' && ord.shipping_address_details) ||
      {};
    const shipObj = ord.shipping_address && typeof ord.shipping_address === 'object'
      ? ord.shipping_address
      : {};

    const rawLat = details.latitude ?? shipObj.latitude ?? ord.delivery_latitude ?? ord.latitude;
    const rawLng = details.longitude ?? shipObj.longitude ?? ord.delivery_longitude ?? ord.longitude;

    const lat = Number(rawLat);
    const lng = Number(rawLng);

    if (
      rawLat === null || rawLat === undefined || rawLat === '' ||
      rawLng === null || rawLng === undefined || rawLng === '' ||
      !Number.isFinite(lat) || !Number.isFinite(lng) ||
      (lat === 0 && lng === 0)
    ) {
      return null;
    }
    return { lat, lng };
  };

  const buildMapTarget = (ord, fullAddress) => {
    const coords = getOrderCoords(ord);
    return {
      label: fullAddress,
      lat: coords ? coords.lat : null,
      lng: coords ? coords.lng : null,
      hasCoords: !!coords,
    };
  };

  const getMapEmbedUrl = (target) =>
    target.hasCoords
      ? `https://maps.google.com/maps?q=${target.lat},${target.lng}&z=17&output=embed`
      : `https://maps.google.com/maps?q=${encodeURIComponent(target.label)}&output=embed`;

  const getMapLinkUrl = (target) =>
    target.hasCoords
      ? `https://www.google.com/maps/search/?api=1&query=${target.lat},${target.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(target.label)}`;

  return (
    <div className="space-y-4 sm:space-y-6 font-poppins">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-500 uppercase tracking-widest block">Operations</span>
          <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">Orders Management</h1>
        </div>
        
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          {/* Channel Filter Pills */}
          <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setChannelFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                channelFilter === 'ALL' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              All Orders
            </button>
            <button
              onClick={() => setChannelFilter('ONLINE')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                channelFilter === 'ONLINE' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Online
            </button>
            <button
              onClick={() => setChannelFilter('OFFLINE')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                channelFilter === 'OFFLINE' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Offline Store
            </button>
          </div>

          <button 
            onClick={fetchOrders}
            className="p-2 sm:px-3 sm:py-2 rounded-xl bg-white border border-gray-100 text-gray-600 hover:bg-gray-50 transition cursor-pointer flex items-center gap-1.5 text-xs font-bold shadow-xs shrink-0"
          >
            <FiRefreshCw className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 sm:p-4 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold">
          {error}
        </div>
      )}

      {/* Main Content Area */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-xs">
        
        {loading ? (
          <div className="p-4 space-y-4 animate-pulse">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-16 bg-gray-100 rounded-xl w-full" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <FiPackage className="mx-auto text-3xl mb-2 text-gray-300" />
            <p className="font-bold text-xs">No orders placed yet.</p>
          </div>
        ) : (
          <>
            <div className="lg:hidden divide-y divide-gray-100">
              {orders.map((ord) => {
                const addr = ord.address_detail || ord.shipping_address_details || (typeof ord.shipping_address === 'object' && ord.shipping_address) || {};
                const phone = addr.phone_number || ord.phone_number || ord.user?.phone_number || 'N/A';
                const fullAddress = ord.delivery_address || (typeof addr === 'object' && addr.street_address
                  ? `${addr.street_address}, ${addr.city || ''}`
                  : (typeof ord.shipping_address === 'string' ? ord.shipping_address : 'Address Not Provided'));
                const customerName = ord.customer_name || ord.user?.first_name || ord.user?.username || 'Customer';
                const createdDate = ord.created_at ? new Date(ord.created_at).toLocaleDateString() : '';
                const itemsList = ord.items || ord.order_items || [];
                const rawAgent = ord.delivery_details?.agent || ord.delivery_details || ord.delivery_agent || ord.assigned_agent || ord.agent;
                const agent = (rawAgent && typeof rawAgent === 'object' && (rawAgent.full_name || rawAgent.user || rawAgent.phone_number)) ? rawAgent : null;
                const st = statuses.find(s => s.code === (ord.status || 'PLACED'));

                return (
                  <div key={ord.id} className="p-4 space-y-3 hover:bg-gray-50/50 transition">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-gray-800 text-xs">
                          #{ord.id.toString().slice(0, 8)}
                        </span>
                        {ord.order_type === 'OFFLINE' ? (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">Offline</span>
                        ) : (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">Online</span>
                        )}
                        {createdDate && <span className="text-[10px] text-gray-400">{createdDate}</span>}
                      </div>
                      {ord.delivery_slot && (
                        <div className="w-full mt-1">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black ${
                            ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15')
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                            {ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15') ? '⚡' : '🕒'}
                            {ord.delivery_slot}
                          </span>
                        </div>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold border ${st?.color || ''}`}>
                        {st?.label || ord.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                      <div>
                        <p className="text-[9px] font-bold text-gray-400 uppercase">Customer</p>
                        <p className="font-semibold text-gray-800 flex items-center gap-1 mt-0.5 truncate">
                          <FiUser className="text-gray-400 text-xs shrink-0" />
                          <span className="truncate">{customerName}</span>
                        </p>
                        <a href={`tel:${phone}`} className="flex items-center gap-1 font-mono text-emerald-600 hover:underline text-[11px] mt-0.5">
                          <FiPhone className="text-emerald-500 text-[10px] shrink-0" />
                          {phone}
                        </a>
                      </div>

                      <div className="text-right">
                        <p className="text-[9px] font-bold text-gray-400 uppercase">Total Amount</p>
                        <p className="font-black text-emerald-600 text-sm mt-0.5">
                          ₹{parseFloat(ord.total || ord.total_amount || 0).toFixed(2)}
                        </p>
                        <button
                          onClick={() => setSelectedItemsOrder(ord)}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200 transition"
                        >
                          <FiShoppingBag className="text-emerald-600" />
                          <span>{itemsList.length} {itemsList.length === 1 ? 'Item' : 'Items'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                      <button
                        onClick={() => setSelectedMapAddress(buildMapTarget(ord, fullAddress))}
                        className="flex items-center gap-1 text-[11px] text-gray-600 hover:text-emerald-600 font-medium text-left truncate max-w-[60%]"
                        title="Click to open location in Map"
                      >
                        <FiMapPin className="text-emerald-500 shrink-0 text-xs" />
                        <span className="truncate underline decoration-dashed underline-offset-2 decoration-emerald-300">
                          {fullAddress}
                        </span>
                      </button>

                      {agent ? (
                        <button
                          onClick={() => setSelectedAgent({ ...agent, orderId: ord.id.toString().slice(0, 8), orderStatus: ord.status })}
                          className="flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px] px-2 py-1 rounded-lg hover:bg-emerald-100 transition shrink-0"
                        >
                          <FiTruck className="text-emerald-600 shrink-0" />
                          <span className="font-mono truncate max-w-[90px]">
                            {agent.phone_number || agent.full_name || agent.name || 'Agent'}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[9px] text-amber-600 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 inline-flex items-center gap-1 shrink-0">
                          <FiTruck className="text-amber-400" /> Unassigned
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {ord.status === 'PLACED' && (
                          <button
                            disabled={updatingId === ord.id}
                            onClick={() => handleStatusChange(ord.id, 'CONFIRMED', ord.status)}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold border bg-indigo-100 text-indigo-700 border-indigo-200 hover:bg-indigo-200 transition cursor-pointer disabled:opacity-50"
                          >
                            ✓ Confirm
                          </button>
                        )}
                        {!['DELIVERED', 'CANCELLED'].includes(ord.status) && (
                          <button
                            disabled={updatingId === ord.id}
                            onClick={() => handleStatusChange(ord.id, 'CANCELLED', ord.status)}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold border bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100 transition cursor-pointer disabled:opacity-50"
                          >
                            ✕ Cancel
                          </button>
                        )}
                        {['PACKING', 'OUT_FOR_DELIVERY'].includes(ord.status) && (
                          <span className="text-[10px] text-gray-400 italic">Managed by agent</span>
                        )}
                        {ord.status === 'DELIVERED' && (
                          <span className="text-[10px] text-emerald-600 font-bold">✓ Completed</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button 
                          onClick={() => {
                            setThermalOrder(ord);
                            setShowThermalModal(true);
                          }} 
                          className="p-1.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition cursor-pointer flex items-center gap-1 font-bold text-[10px]"
                          title="Print Thermal Receipt"
                        >
                          <FiPrinter /> Thermal
                        </button>
                        <button 
                          onClick={() => handlePrint(ord)} 
                          className="p-1.5 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition cursor-pointer flex items-center gap-1 font-bold text-[10px]"
                        >
                          <FiPrinter /> Invoice
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-4">Order ID & Date</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Contact No.</th>
                    <th className="p-4">Items Ordered</th>
                    <th className="p-4">Delivery Address</th>
                    <th className="p-4">Total</th>
                    <th className="p-4">Status Bar</th>
                    <th className="p-4">Delivery Agent</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {orders.map((ord) => {
                    const isOffline = ord.order_type === 'OFFLINE';
                    const addr = ord.address_detail || ord.shipping_address_details || (typeof ord.shipping_address === 'object' && ord.shipping_address) || {};
                    const phone = isOffline
                      ? (ord.offline_customer_phone || '-')
                      : (addr.phone_number || ord.phone_number || ord.user?.phone_number || 'N/A');
                    const fullAddress = ord.delivery_address || (typeof addr === 'object' && addr.street_address
                      ? `${addr.street_address}, ${addr.city || ''}`
                      : (typeof ord.shipping_address === 'string' ? ord.shipping_address : 'Address Not Provided'));
                    const customerName = isOffline
                      ? (ord.offline_customer_name || 'Walk-in Customer')
                      : (ord.customer_name || ord.user?.first_name || ord.user?.username || 'Customer');
                    const createdDate = ord.created_at ? new Date(ord.created_at).toLocaleDateString() : '';
                    const itemsList = ord.items || ord.order_items || [];
                    const rawAgent = ord.delivery_details?.agent || ord.delivery_details || ord.delivery_agent || ord.assigned_agent || ord.agent;
                    const agent = (rawAgent && typeof rawAgent === 'object' && (rawAgent.full_name || rawAgent.user || rawAgent.phone_number)) ? rawAgent : null;

                    return (
                      <tr key={ord.id} className="hover:bg-gray-50/50 transition">
                        <td className="p-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-mono font-bold text-gray-800">#{ord.id.toString().slice(0, 8)}</p>
                            {ord.order_type === 'OFFLINE' ? (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">Offline</span>
                            ) : (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">Online</span>
                            )}
                          </div>
                          {createdDate && <p className="text-[10px] text-gray-400 mt-0.5">{createdDate}</p>}
                          {ord.delivery_slot && (
                            <div className="mt-1.5">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black ${
                                ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15')
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                  : 'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}>
                                {ord.delivery_slot.toLowerCase().includes('express') || ord.delivery_slot.toLowerCase().includes('10-15') ? '⚡' : '🕒'}
                                {ord.delivery_slot}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="p-4 font-semibold text-gray-800">
                          <span className="flex items-center gap-1.5">
                            <FiUser className="text-gray-400 text-xs shrink-0" />
                            {customerName}
                          </span>
                        </td>

                        <td className="p-4 font-medium text-gray-700">
                          <a href={`tel:${phone}`} className="flex items-center gap-1.5 font-mono text-emerald-600 hover:underline">
                            <FiPhone className="text-emerald-500 text-[10px] shrink-0" />
                            {phone}
                          </a>
                        </td>

                        <td className="p-4">
                          {itemsList.length > 0 ? (
                            <button
                              onClick={() => setSelectedItemsOrder(ord)}
                              className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 hover:border-emerald-300 font-bold px-3 py-1.5 rounded-xl transition cursor-pointer group shadow-2xs"
                            >
                              <FiShoppingBag className="text-emerald-600 group-hover:scale-110 transition-transform" />
                              <span>{itemsList.length} {itemsList.length === 1 ? 'Item' : 'Items'}</span>
                              <span className="bg-emerald-200 text-emerald-900 text-[9px] px-1.5 py-0.5 rounded-md font-black">View</span>
                            </button>
                          ) : (
                            <span className="text-gray-400 text-[10px] italic flex items-center gap-1">
                              <FiShoppingBag /> No items detailed
                            </span>
                          )}
                        </td>

                        <td className="p-4 max-w-[180px]">
                          <button
                            onClick={() => setSelectedMapAddress(buildMapTarget(ord, fullAddress))}
                            className="flex items-start gap-1 text-[11px] text-gray-600 hover:text-emerald-600 font-medium text-left line-clamp-2 cursor-pointer group transition"
                            title="Click to open location in Map"
                          >
                            <FiMapPin className="text-emerald-500 shrink-0 mt-0.5 text-xs group-hover:scale-125 transition-transform" />
                            <span className="underline decoration-dashed underline-offset-2 decoration-emerald-300 group-hover:decoration-emerald-500">
                              {fullAddress}
                            </span>
                          </button>
                        </td>

                        <td className="p-4 font-bold text-emerald-600">
                          ₹{parseFloat(ord.total || ord.total_amount || 0).toFixed(2)}
                        </td>

                        <td className="p-4">
                          <div className="space-y-2">
                            <div>
                              {(() => {
                                const st = statuses.find(s => s.code === (ord.status || 'PLACED'));
                                return (
                                  <span className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border ${st?.color || ''}`}>
                                    {st?.label || ord.status}
                                  </span>
                                );
                              })()}
                            </div>

                            <div className="flex gap-1 flex-wrap">
                              {ord.status === 'PLACED' && (
                                <button
                                  disabled={updatingId === ord.id}
                                  onClick={() => handleStatusChange(ord.id, 'CONFIRMED', ord.status)}
                                  className="px-2.5 py-1 rounded-lg text-[9px] font-extrabold border bg-indigo-100 text-indigo-700 border-indigo-200 hover:bg-indigo-200 transition cursor-pointer disabled:opacity-50"
                                >
                                  ✓ Confirm Order
                                </button>
                              )}
                              {!['DELIVERED', 'CANCELLED'].includes(ord.status) && (
                                <button
                                  disabled={updatingId === ord.id}
                                  onClick={() => handleStatusChange(ord.id, 'CANCELLED', ord.status)}
                                  className="px-2.5 py-1 rounded-lg text-[9px] font-extrabold border bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100 transition cursor-pointer disabled:opacity-50"
                                >
                                  ✕ Cancel
                                </button>
                              )}
                              {['PACKING', 'OUT_FOR_DELIVERY'].includes(ord.status) && (
                                <span className="text-[9px] text-gray-400 italic">Managed by delivery agent</span>
                              )}
                              {ord.status === 'DELIVERED' && (
                                <span className="text-[9px] text-emerald-600 font-bold">✓ Completed</span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="p-4">
                          {agent ? (
                            <button
                              onClick={() => setSelectedAgent({ ...agent, orderId: ord.id.toString().slice(0, 8), orderStatus: ord.status })}
                              className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px] px-3 py-1.5 rounded-xl hover:bg-emerald-100 transition cursor-pointer group shadow-2xs"
                              title="Click to view full agent details"
                            >
                              <FiTruck className="text-emerald-600 group-hover:scale-110 transition-transform shrink-0" />
                              <span className="font-mono truncate max-w-[120px]">
                                {agent.phone_number || agent.full_name || agent.name || agent.user?.first_name || agent.user?.username || 'Agent Claimed'}
                              </span>
                            </button>
                          ) : (
                            <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 inline-flex items-center gap-1 shrink-0">
                              <FiTruck className="text-amber-400" /> Unassigned
                            </span>
                          )}
                        </td>

                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 ml-auto">
                            <button 
                              onClick={() => {
                                setThermalOrder(ord);
                                setShowThermalModal(true);
                              }} 
                              className="p-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition cursor-pointer flex items-center gap-1 font-bold text-[11px] shrink-0"
                              title="Print Thermal Receipt (80mm/58mm)"
                            >
                              <FiPrinter /> Thermal
                            </button>
                            <button 
                              onClick={() => handlePrint(ord)} 
                              className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition cursor-pointer flex items-center gap-1 font-bold text-[11px] shrink-0"
                              title="Print Order Invoice"
                            >
                              <FiPrinter /> Invoice
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* ORDERED PRODUCTS DETAILS MODAL */}
      {selectedItemsOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white w-full max-w-2xl rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-gray-100 flex flex-col max-h-[85vh]">
            <div className="p-4 sm:p-5 bg-emerald-600 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white/20 rounded-2xl flex items-center justify-center text-base sm:text-lg shrink-0">
                  <FiShoppingBag />
                </div>
                <div>
                  <p className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider opacity-80">Ordered Products</p>
                  <h3 className="text-xs sm:text-sm font-black">Order #{selectedItemsOrder.id.toString().slice(0, 8)}</h3>
                  {selectedItemsOrder.delivery_slot && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white/20 text-white rounded-full text-[10px] font-extrabold mt-1">
                      🕒 {selectedItemsOrder.delivery_slot}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setSelectedItemsOrder(null)}
                className="p-1.5 sm:p-2 bg-white/20 hover:bg-white/30 rounded-xl transition cursor-pointer text-white"
              >
                <FiX className="text-base sm:text-lg" />
              </button>
            </div>

            <div className="p-3 sm:p-5 overflow-y-auto space-y-3 sm:space-y-4">
              <div className="space-y-2 sm:hidden">
                {(selectedItemsOrder.items || selectedItemsOrder.order_items || []).map((item, idx) => {
                  const name = item.product_name || item.product?.name || 'Product';
                  const img = getProductImage(item);
                  const identifier = getProductIdentifier(item);
                  const qty = item.quantity || 1;
                  const price = parseFloat(item.price_at_purchase || item.price || 0);
                  const lineTotal = price * qty;

                  return (
                    <div key={idx} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img 
                          src={img} 
                          alt={name} 
                          className="w-10 h-10 rounded-lg object-cover bg-white border border-gray-100 shrink-0"
                          onError={handleProductImageError} 
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-gray-800 truncate">{name}</p>
                          <span className="text-[9px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100 inline-block mt-0.5 truncate max-w-[120px]">
                            {identifier}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[10px] font-bold text-gray-500">x{qty} @ ₹{price.toFixed(2)}</p>
                        <p className="font-black text-emerald-600 font-mono text-xs mt-0.5">₹{lineTotal.toFixed(2)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden sm:block border border-gray-100 rounded-2xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Product</th>
                      <th className="p-3">ID / Slug</th>
                      <th className="p-3 text-center">Qty</th>
                      <th className="p-3 text-right">Price</th>
                      <th className="p-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {(selectedItemsOrder.items || selectedItemsOrder.order_items || []).map((item, idx) => {
                      const name = item.product_name || item.product?.name || 'Product';
                      const img = getProductImage(item);
                      const identifier = getProductIdentifier(item);
                      const qty = item.quantity || 1;
                      const price = parseFloat(item.price_at_purchase || item.price || 0);
                      const lineTotal = price * qty;

                      return (
                        <tr key={idx} className="hover:bg-gray-50/50 transition">
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                                <img 
                                  src={img} 
                                  alt={name} 
                                  className="w-full h-full object-cover"
                                  onError={handleProductImageError} 
                                />
                              </div>
                              <div>
                                <p className="font-bold text-gray-800 text-xs">{name}</p>
                                {item.product?.category && (
                                  <span className="text-[9px] text-gray-400">{item.product.category}</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-3 font-mono text-[11px] text-emerald-700 font-medium">
                            <span className="bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100 inline-flex items-center gap-1">
                              <FiTag className="text-[10px]" />
                              {identifier}
                            </span>
                          </td>
                          <td className="p-3 text-center font-bold text-gray-800">x{qty}</td>
                          <td className="p-3 text-right font-mono text-gray-600">₹{price.toFixed(2)}</td>
                          <td className="p-3 text-right font-mono font-bold text-emerald-600">₹{lineTotal.toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-3 sm:p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between shrink-0">
              <span className="text-xs text-gray-500 font-medium">
                Total Products: <strong className="text-gray-800">{(selectedItemsOrder.items || selectedItemsOrder.order_items || []).length}</strong>
              </span>
              <div className="flex items-center gap-2">
                {!['DELIVERED', 'CANCELLED'].includes(selectedItemsOrder.status) && (
                  <button
                    disabled={updatingId === selectedItemsOrder.id}
                    onClick={async () => {
                      const id = selectedItemsOrder.id;
                      const status = selectedItemsOrder.status;
                      setSelectedItemsOrder(null);
                      await handleStatusChange(id, 'CANCELLED', status);
                    }}
                    className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs rounded-xl border border-rose-200 transition cursor-pointer disabled:opacity-50"
                  >
                    ✕ Cancel Order
                  </button>
                )}
                <button
                  onClick={() => setSelectedItemsOrder(null)}
                  className="px-4 py-2 sm:px-5 bg-gray-800 hover:bg-gray-900 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Close Details
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELIVERY AGENT DETAIL MODAL */}
      {selectedAgent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white w-full max-w-md rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-gray-100">
            <div className="p-4 sm:p-5 bg-emerald-500 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white/20 rounded-2xl flex items-center justify-center text-base sm:text-lg shrink-0">
                  <FiTruck />
                </div>
                <div>
                  <p className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider opacity-80">Assigned Delivery Partner</p>
                  <h3 className="text-xs sm:text-sm font-black">Order #{selectedAgent.orderId}</h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedAgent(null)}
                className="p-1.5 sm:p-2 bg-white/20 hover:bg-white/30 rounded-xl transition cursor-pointer"
              >
                <FiX />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-2.5 sm:space-y-3">
              <div className="flex items-center gap-3 bg-gray-50 rounded-2xl p-3 border border-gray-100">
                <div className="w-8 h-8 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
                  <FiUser />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase">Full Name</p>
                  <p className="text-xs font-black text-gray-800">
                    {selectedAgent.full_name || 
                    selectedAgent.name || 
                    (selectedAgent.user?.first_name ? `${selectedAgent.user.first_name} ${selectedAgent.user.last_name || ''}` : selectedAgent.user?.username) || 
                    'N/A'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-gray-50 rounded-2xl p-3 border border-gray-100">
                <div className="w-8 h-8 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                  <FiPhone />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-bold text-gray-400 uppercase">Contact Phone</p>
                  <p className="text-xs font-black text-gray-800 font-mono truncate">
                    {selectedAgent.phone_number || 'N/A'}
                  </p>
                </div>
                {selectedAgent.phone_number && (
                  <a
                    href={`tel:${selectedAgent.phone_number}`}
                    className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[10px] rounded-xl transition flex items-center gap-1 shrink-0"
                  >
                    <FiPhone className="text-[10px]" /> Call Now
                  </a>
                )}
              </div>
            </div>

            <div className="px-4 pb-4 sm:px-5 sm:pb-5">
              <button
                onClick={() => setSelectedAgent(null)}
                className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-2xl transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAP POPUP MODAL */}
      {selectedMapAddress && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white w-full max-w-xl rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-gray-100">
            <div className="p-3.5 sm:p-4 bg-white border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0 pr-2">
                <div className="p-2 bg-emerald-50 rounded-xl text-emerald-600 shrink-0">
                  <FiMapPin className="text-base sm:text-lg" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black text-gray-800 uppercase tracking-wide">Delivery Location Map</h3>
                  <p className="text-[10px] sm:text-[11px] text-gray-500 truncate">{selectedMapAddress.label}</p>
                </div>
              </div>
              <button 
                onClick={() => setSelectedMapAddress(null)}
                className="p-1.5 sm:p-2 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-50 hover:bg-gray-100 transition cursor-pointer shrink-0"
              >
                <FiX className="text-base" />
              </button>
            </div>

            <div className="w-full h-64 sm:h-80 bg-gray-100 relative">
              <iframe
                key={getMapEmbedUrl(selectedMapAddress)}
                title="Delivery Location Map"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                loading="lazy"
                allowFullScreen
                src={getMapEmbedUrl(selectedMapAddress)}
              />
            </div>

            <div className="p-3 sm:p-4 bg-gray-50 flex justify-between items-center border-t border-gray-100 gap-2">
              <span className="text-[9px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-wider hidden sm:inline">
                {selectedMapAddress.hasCoords
                  ? `Exact pin: ${selectedMapAddress.lat.toFixed(6)}, ${selectedMapAddress.lng.toFixed(6)}`
                  : 'Approximate (no saved pin for this order)'}
              </span>
              <a
                href={getMapLinkUrl(selectedMapAddress)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-md shadow-emerald-500/20 ml-auto"
              >
                Open in Google Maps App <FiExternalLink />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* TAX INVOICE MODAL */}
      {selectedInvoiceOrder && (() => {
        const invoiceBreakdown = calculatePriceBreakdown(
          selectedInvoiceOrder.items || [],
          selectedInvoiceOrder.discount_amount || 0,
          parseFloat(selectedInvoiceOrder.subtotal || selectedInvoiceOrder.total || 0)
        );

        return (
        <div className="fixed inset-0 h-screen w-screen z-50 flex items-center justify-center p-2 sm:p-6 bg-black/60 backdrop-blur-xs animate-fadeIn print-container">
          <div className="bg-white w-full max-w-3xl rounded-3xl p-6 sm:p-8 shadow-2xl border border-gray-100 max-h-[92vh] flex flex-col font-poppins overflow-hidden print-modal-box">
            
            <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-5 shrink-0 print:hidden">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <FiPrinter />
                </div>
                <h3 className="text-sm font-black text-gray-800">Official Tax Invoice</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setThermalOrder(selectedInvoiceOrder);
                    setShowThermalModal(true);
                  }}
                  className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-1.5"
                >
                  <FiPrinter /> Thermal Receipt
                </button>
                <button
                  onClick={handleInvoicePrint}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl transition shadow-md shadow-emerald-600/20 cursor-pointer flex items-center gap-1.5"
                >
                  <FiPrinter /> Print / Download PDF
                </button>
                <button 
                  onClick={() => setSelectedInvoiceOrder(null)} 
                  className="p-2 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-100 transition cursor-pointer"
                >
                  <FiX />
                </button>
              </div>
            </div>

            <div id="printable-invoice" className="space-y-6 text-gray-800 overflow-y-auto pr-1">
              
              <div className="flex justify-between items-start border-b border-gray-200/80 pb-6">
                <div>
                  <img src="/logo.png" alt="Qiyam Mart" className="h-9 w-auto object-contain mb-1" />
                  <p className="text-xs font-bold text-gray-600">10-Minute Superfast Grocery Delivery</p>
                  <p className="text-[10px] text-gray-500 font-mono mt-0.5 font-bold">GSTIN: 32CLRPM8316H1ZT</p>
                  <p className="text-[10px] text-gray-500 mt-0.5 max-w-sm">
                    50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323
                  </p>
                  <p className="text-[10px] text-gray-400 mt-0.5">Support: qiyammartonline@gmail.com | Helpline: +91 96453 45333</p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-3 py-1 bg-emerald-100 text-emerald-800 font-black text-[10px] rounded-lg uppercase tracking-wider border border-emerald-200">
                    Tax Invoice
                  </span>
                  <p className="text-xs font-mono font-bold text-gray-800 mt-2">
                    Invoice #{selectedInvoiceOrder.id.toString().slice(0, 8).toUpperCase()}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Date: {new Date(selectedInvoiceOrder.created_at || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-gray-50/80 p-4 rounded-2xl border border-gray-100 text-xs">
                <div>
                  <p className="text-[10px] font-black text-emerald-600 uppercase tracking-wider mb-1">Billed To (Customer):</p>
                  <p className="font-bold text-gray-900 text-sm">
                    {selectedInvoiceOrder.order_type === 'OFFLINE'
                      ? (selectedInvoiceOrder.offline_customer_name || 'Walk-in Customer')
                      : (selectedInvoiceOrder.customer_name || selectedInvoiceOrder.user?.first_name || selectedInvoiceOrder.user?.username || 'Valued Customer')}
                  </p>
                  <p className="font-mono text-gray-600 mt-0.5">
                    Phone: {selectedInvoiceOrder.order_type === 'OFFLINE'
                      ? (selectedInvoiceOrder.offline_customer_phone || '-')
                      : (selectedInvoiceOrder.user?.phone_number || selectedInvoiceOrder.phone_number || selectedInvoiceOrder.address_detail?.phone_number || selectedInvoiceOrder.shipping_address_details?.phone_number || 'N/A')}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-black text-emerald-600 uppercase tracking-wider mb-1">Delivery Address:</p>
                  <p className="text-gray-700 font-medium leading-relaxed">
                    {selectedInvoiceOrder.delivery_address || selectedInvoiceOrder.shipping_address || 'Customer Delivery Location'}
                  </p>
                  {selectedInvoiceOrder.delivery_slot && (
                    <p className="text-[11px] font-bold text-emerald-700 mt-1">
                      🕒 Time Slot: {selectedInvoiceOrder.delivery_slot}
                    </p>
                  )}
                </div>
              </div>

              <div className="border border-gray-200/80 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-100 text-gray-600 font-bold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="p-3 w-12 text-center">#</th>
                      <th className="p-3">Item Description</th>
                      <th className="p-3 text-center">Qty</th>
                      <th className="p-3 text-right">Unit Price</th>
                      <th className="p-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 font-medium">
                    {selectedInvoiceOrder.items && selectedInvoiceOrder.items.length > 0 ? (
                      selectedInvoiceOrder.items.map((item, idx) => {
                        const itemName = item.product_name || item.product?.name || 'Grocery Item';
                        const pricing = getItemPricing(item);
                        const qty = pricing.qty;
                        const unitPrice = pricing.unitPrice;
                        const lineTotal = pricing.lineTotal;

                        return (
                          <tr key={idx} className="hover:bg-gray-50/50">
                            <td className="p-3 text-center font-mono text-gray-400">{idx + 1}</td>
                            <td className="p-3 font-bold text-gray-800">
                              {itemName}
                              {item.variant_weight && (
                                <span className="text-[9px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-100 font-bold ml-1.5 inline-block">
                                  {item.variant_weight}
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center font-bold text-gray-700">{qty}</td>
                            <td className="p-3 text-right font-mono text-gray-600">
                              <div>₹{unitPrice.toFixed(2)}</div>
                              {pricing.hasDiscount && (
                                <div className="text-[9px] text-gray-400 line-through">MRP ₹{pricing.originalPrice.toFixed(2)}</div>
                              )}
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-gray-900">₹{lineTotal.toFixed(2)}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan="5" className="p-6 text-center text-gray-400 italic">Standard Order Items Package</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end pt-1">
                <div className="w-72 space-y-2 text-xs bg-gray-50/80 p-4 rounded-2xl border border-gray-100">
                  <div className="flex justify-between text-gray-600 font-medium">
                    <span>Total Price (MRP):</span>
                    <span className="font-mono font-semibold">₹{invoiceBreakdown.totalOriginalPrice.toFixed(2)}</span>
                  </div>
                  {invoiceBreakdown.totalDiscount > 0 && (
                    <div className="flex justify-between text-emerald-600 font-semibold">
                      <span>Total Discount:</span>
                      <span className="font-mono">-₹{invoiceBreakdown.totalDiscount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-gray-800 border-t border-dashed border-gray-200 pt-1.5 pb-0.5">
                    <span>Price After Discount:</span>
                    <span className="font-mono text-emerald-700 font-bold">₹{invoiceBreakdown.priceAfterDiscount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600 font-medium border-t border-gray-200/60 pt-1.5">
                    <span>Delivery Fee:</span>
                    <span className="font-mono">₹{parseFloat(selectedInvoiceOrder.delivery_fee || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600 font-medium">
                    <span>GST (Included):</span>
                    <span className="font-mono">₹{parseFloat(selectedInvoiceOrder.tax || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-black text-sm text-gray-900 border-t border-gray-200 pt-2.5">
                    <span>Grand Total:</span>
                    <span className="font-mono text-emerald-600 text-base">₹{parseFloat(selectedInvoiceOrder.total || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="text-center border-t border-gray-100 pt-5 text-[10px] text-gray-400 space-y-1">
                <p className="font-bold text-gray-700">Thank you for shopping with Qiyam Mart!</p>
                <p>This is a computer-generated tax invoice and requires no physical signature.</p>
              </div>

            </div>

          </div>
        </div>
        );
      })()}

      {/* Print only the invoice content; keep the rest of the application out of the print flow. */}
      <style dangerouslySetInnerHTML={{ __html: `
        @page {
          size: A4;
          margin: 10mm;
        }

        @media print {
          html, body {
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: #fff !important;
          }

          body * {
            visibility: hidden !important;
          }

          #printable-invoice,
          #printable-invoice * {
            visibility: visible !important;
          }

          /* Remove modal sizing/scroll constraints and print the invoice at the page origin. */
          .print-container,
          .print-modal-box {
            position: static !important;
            display: block !important;
            width: auto !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            transform: none !important;
            box-shadow: none !important;
            border: 0 !important;
            background: transparent !important;
          }

          #printable-invoice {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            display: block !important;
            width: 100% !important;
            height: auto !important;
            max-height: none !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: #fff !important;
            box-sizing: border-box !important;
            font-size: 10pt !important;
          }

          #printable-invoice table {
            width: 100% !important;
            border-collapse: collapse !important;
          }

          #printable-invoice tr,
          #printable-invoice .rounded-2xl {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          #printable-invoice .space-y-6 > :not([hidden]) ~ :not([hidden]) {
            margin-top: 12px !important;
          }

          #printable-invoice .p-6,
          #printable-invoice .p-4,
          #printable-invoice .p-3 {
            padding: 8px !important;
          }

          #printable-invoice .pb-6 {
            padding-bottom: 10px !important;
          }

          #printable-invoice .pt-5 {
            padding-top: 10px !important;
          }

          #printable-invoice .overflow-y-auto {
            overflow: visible !important;
          }
        }
      ` }} />

      {/* THERMAL RECEIPT MODAL */}
      <ThermalReceiptModal
        order={thermalOrder}
        isOpen={showThermalModal}
        onClose={() => {
          setShowThermalModal(false);
          setThermalOrder(null);
        }}
        autoPrint={false}
      />
    </div>
  );
}