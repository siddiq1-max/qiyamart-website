import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FiArrowLeft, 
  FiClock, 
  FiChevronRight, 
  FiPackage, 
  FiRefreshCw, 
  FiLock, 
  FiShield, 
  FiPrinter, 
  FiX, 
  FiFileText,
  FiXCircle,
  FiAlertCircle,
  FiHelpCircle,
  FiCheckCircle,
  FiInfo
} from 'react-icons/fi';
import api from '../services/api';
import { showConfirm, showSuccess, showError } from '../context/PopupContext';
import { calculatePriceBreakdown, getItemPricing } from '../utils/orderPricing';

const OrdersPage = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingOrderId, setCancellingOrderId] = useState(null);

  // Invoice Modal State
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState(null);

  // Cancellation Policy & Reason Modal State
  const [cancellationModalOrder, setCancellationModalOrder] = useState(null);

  const getOrderCancellationReason = (order) => {
    if (!order) return '';
    if (order.cannot_cancel_reason) return order.cannot_cancel_reason;
    switch (order.status) {
      case 'PACKING':
        return 'Store staff is already packing your items. Orders cannot be cancelled once packing begins.';
      case 'OUT_FOR_DELIVERY':
        return 'Your order is already out for delivery with our delivery partner and cannot be cancelled.';
      case 'DELIVERED':
        return 'This order has already been delivered.';
      case 'CANCELLED':
        return 'This order is already cancelled.';
      default:
        return 'Orders can only be cancelled while in Placed or Confirmed status.';
    }
  };

  const canCancelOrder = (order) => {
    if (!order) return false;
    if (typeof order.can_cancel === 'boolean') return order.can_cancel;
    return ['PLACED', 'CONFIRMED'].includes(order.status);
  };

  // Fetch past orders from Django REST API endpoint
  const fetchOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/orders/');
      // Handle both paginated response ({ results: [...] }) and direct list ([...])
      const data = Array.isArray(response.data) ? response.data : response.data.results || [];
      setOrders(data);
    } catch (err) {
      console.error('Failed to load orders:', err);
      setError('Failed to fetch orders. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const cancelOrder = async (order) => {
    const confirmed = await showConfirm({
      title: 'Cancel Order?',
      message: `Cancel order #${order.id.toString().slice(0, 8)}? Any eligible payment will be immediately refunded to your wallet.`,
      confirmText: 'Yes, Cancel Order',
      cancelText: 'Keep Order',
      isDestructive: true,
    });
    if (!confirmed) return;
    setError('');
    setCancellingOrderId(order.id);
    try {
      const response = await api.post(`/orders/${order.id}/cancel/`);
      setOrders((current) => current.map((item) => item.id === order.id ? response.data : item));
      showSuccess('Order cancelled successfully. Any eligible payment has been refunded to your wallet.');
    } catch (err) {
      const msg = err.response?.data?.detail || 'Unable to cancel this order.';
      setError(msg);
      showError(msg, 'Cannot Cancel Order');
    } finally {
      setCancellingOrderId(null);
    }
  };

  // Map choices defined in Order.STATUS_CHOICES to visual badge styles
  const getStatusBadge = (status) => {
    switch (status) {
      case 'DELIVERED':
        return 'bg-emerald-50 text-emerald-600 border border-emerald-100';
      case 'CANCELLED':
        return 'bg-rose-50 text-rose-600 border border-rose-100';
      case 'OUT_FOR_DELIVERY':
        return 'bg-blue-50 text-blue-600 border border-blue-100';
      case 'PACKING':
      case 'CONFIRMED':
      case 'PLACED':
      default:
        return 'bg-amber-50 text-amber-600 border border-amber-100';
    }
  };

  // Print only the invoice in a separate document.
  // This prevents the application page/modal layout from creating an extra blank page.
  const handlePrint = () => {
    const invoice = document.getElementById('printable-invoice');
    if (!invoice) {
      showError('Invoice content could not be found. Please close and reopen the invoice.');
      return;
    }

    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      showError('Please allow pop-ups for Qiyam Mart to print the invoice.');
      return;
    }

    const printStyles = `
      @page { size: A4; margin: 12mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      html, body { margin: 0; padding: 0; width: 100%; background: #fff; color: #1f2937; font-family: Arial, Helvetica, sans-serif; }
      body { font-size: 10px; line-height: 1.45; }
      #printable-invoice { width: 100%; margin: 0 auto; padding: 0; overflow: visible; }
      #printable-invoice table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      #printable-invoice th, #printable-invoice td { padding: 8px 7px; border-bottom: 1px solid #e5e7eb; vertical-align: top; overflow-wrap: anywhere; }
      #printable-invoice thead { display: table-header-group; }
      #printable-invoice tr { break-inside: avoid; page-break-inside: avoid; }
      #printable-invoice .rounded-2xl, #printable-invoice .rounded-xl { border-radius: 10px; }
      #printable-invoice .text-2xl { font-size: 22px; }
      #printable-invoice .text-sm { font-size: 12px; }
      #printable-invoice .text-xs { font-size: 10px; }
      #printable-invoice .text-\\[10px\\] { font-size: 9px; }
      #printable-invoice .p-6 { padding: 0; }
      #printable-invoice .p-4 { padding: 10px; }
      #printable-invoice .p-3 { padding: 7px; }
      #printable-invoice .space-y-6 > * + * { margin-top: 16px; }
      #printable-invoice .space-y-2 > * + * { margin-top: 6px; }
      #printable-invoice .space-y-1 > * + * { margin-top: 3px; }
      #printable-invoice .flex { display: flex; }
      #printable-invoice .grid { display: grid; }
      #printable-invoice .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #printable-invoice .justify-between { justify-content: space-between; }
      #printable-invoice .justify-end { justify-content: flex-end; }
      #printable-invoice .items-start { align-items: flex-start; }
      #printable-invoice .text-right { text-align: right; }
      #printable-invoice .text-center { text-align: center; }
      #printable-invoice .w-72 { width: 18rem; max-width: 100%; }
      #printable-invoice .border-b { border-bottom: 1px solid #e5e7eb; }
      #printable-invoice .border-t { border-top: 1px solid #e5e7eb; }
      #printable-invoice .bg-gray-50 { background: #f9fafb; }
      #printable-invoice .bg-white { background: #fff; }
      #printable-invoice .bg-emerald-100 { background: #d1fae5; }
      #printable-invoice .text-emerald-600 { color: #059669; }
      #printable-invoice .text-emerald-800 { color: #065f46; }
      #printable-invoice .text-gray-400 { color: #9ca3af; }
      #printable-invoice .text-gray-500 { color: #6b7280; }
      #printable-invoice .text-gray-600 { color: #4b5563; }
      #printable-invoice .text-gray-700 { color: #374151; }
      #printable-invoice .text-gray-800 { color: #1f2937; }
      #printable-invoice .text-gray-900 { color: #111827; }
      #printable-invoice .font-black, #printable-invoice .font-extrabold { font-weight: 800; }
      #printable-invoice .font-bold, #printable-invoice .font-semibold { font-weight: 700; }
      #printable-invoice .font-mono { font-family: Consolas, monospace; }
      #printable-invoice button { display: none !important; }
      @media print { html, body { height: auto; } }
    `;

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Qiyam Mart Tax Invoice</title>
          <style>${printStyles}</style>
        </head>
        <body>
          ${invoice.outerHTML}
        </body>
      </html>`);
    printWindow.document.close();

    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
  };

  // 🛠️ UPDATED: Financial breakdown calculation matching API response & Cart
  const calculateOrderFinancials = (order) => {
    if (!order) return {};

    const items = order.items || [];
    const discount = parseFloat(order.discount_amount || 0);
    const passedSubtotal = parseFloat(order.subtotal || 0);

    const breakdown = calculatePriceBreakdown(items, discount, passedSubtotal);
    const subtotal = breakdown.subtotal;

    // 3. Taxable Amount (Subtotal - Discount)
    const taxableAmount = order.taxable_amount !== undefined && order.taxable_amount !== null
      ? parseFloat(order.taxable_amount)
      : Math.max(0, subtotal - discount);

    // 4. Delivery Fee
    const freeDeliveryThreshold = 300;
    const standardDeliveryFee = 25;
    const isFreeDelivery = subtotal > freeDeliveryThreshold || subtotal === 0;
    const deliveryFee = order.delivery_fee !== undefined && order.delivery_fee !== null 
      ? parseFloat(order.delivery_fee) 
      : (isFreeDelivery ? 0 : standardDeliveryFee);

    // 5. Total GST Amount (Prefer backend fields -> fallback to itemized sum)
    let totalGstAmount = parseFloat(order.tax || order.gst_amount || 0);

    if (totalGstAmount <= 0) {
      const discountRatio = subtotal > 0 ? Math.max(0, (subtotal - discount) / subtotal) : 1;
      items.forEach((item) => {
        const prod = item.product || {};
        const gstRate = parseFloat(item.gst_rate || prod.gst_rate || 0);
        const itemPrice = parseFloat(item.price_at_purchase || item.price || prod.discount_price || prod.price || 0);
        const qty = item.quantity || 1;
        const itemTotal = itemPrice * qty;

        const discountedItemTotal = itemTotal * discountRatio;
        const itemGst = (discountedItemTotal * gstRate) / 100;
        totalGstAmount += itemGst;
      });
    }

    totalGstAmount = parseFloat(totalGstAmount.toFixed(2));

    // CGST & SGST Split
    const cgstAmount = order.cgst_amount !== undefined && order.cgst_amount !== null 
      ? parseFloat(order.cgst_amount) 
      : parseFloat((totalGstAmount / 2).toFixed(2));

    const sgstAmount = order.sgst_amount !== undefined && order.sgst_amount !== null 
      ? parseFloat(order.sgst_amount) 
      : parseFloat((totalGstAmount / 2).toFixed(2));

    // Effective Weighted GST Rate
    const effectiveGstRate = taxableAmount > 0 
      ? ((totalGstAmount / taxableAmount) * 100).toFixed(1) 
      : '0.0';

    // Grand Total Amount
    const totalAmount = parseFloat(
      order.total_amount || order.total || (taxableAmount + totalGstAmount + deliveryFee)
    );

    return {
      subtotal,
      discount,
      totalOriginalPrice: breakdown.totalOriginalPrice,
      productDiscount: breakdown.productDiscount,
      totalDiscount: breakdown.totalDiscount,
      priceAfterDiscount: breakdown.priceAfterDiscount,
      totalSavingsPercent: breakdown.totalSavingsPercent,
      deliveryFee,
      isFreeDelivery,
      taxableAmount,
      totalGstAmount,
      effectiveGstRate,
      cgstAmount,
      sgstAmount,
      totalAmount
    };
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-36 sm:pb-10 font-poppins">
      {/* Top Header */}
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30 print:hidden">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button 
            onClick={() => navigate(-1)} 
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition cursor-pointer"
          >
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800">My Orders</h1>
          <button 
            onClick={fetchOrders} 
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition text-gray-600 cursor-pointer"
          >
            <FiRefreshCw className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 space-y-3 print:hidden">
        {/* Error Alert */}
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl text-xs font-bold text-center">
            {error}
          </div>
        )}

        {/* Loading Skeleton */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white rounded-3xl p-5 border border-gray-100 space-y-3 animate-pulse">
                <div className="h-4 bg-gray-100 rounded w-1/3" />
                <div className="h-3 bg-gray-100 rounded w-2/3" />
                <div className="h-8 bg-gray-100 rounded-xl w-full" />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          /* Empty Order State */
          <div className="bg-white rounded-3xl p-8 border border-gray-100 text-center space-y-3">
            <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto text-emerald-500 text-xl">
              <FiPackage />
            </div>
            <h2 className="text-sm font-bold text-gray-800">No Orders Placed Yet</h2>
            <p className="text-xs text-gray-400">Looks like you haven't bought anything yet.</p>
            <button
              onClick={() => navigate('/')}
              className="mt-2 px-6 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl transition cursor-pointer"
            >
              Start Shopping
            </button>
          </div>
        ) : (
          /* Orders List */
          orders.map((order) => {
            const formattedDate = order.created_at
              ? new Date(order.created_at).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : 'N/A';

            const itemsCount = order.items?.length || 0;
            const financials = calculateOrderFinancials(order);

            return (
              <div key={order.id} className="bg-white rounded-3xl p-5 border border-gray-100 space-y-3 shadow-xs">
                {/* Header: Order ID & Status Badge */}
                <div className="flex justify-between items-center pb-2 border-b border-gray-50">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase">Order ID</span>
                    <p className="text-xs font-black text-gray-800">#{order.id.toString().slice(0, 8)}</p>
                  </div>
                  <span
                    className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase ${getStatusBadge(
                      order.status
                    )}`}
                  >
                    {order.status ? order.status.replace(/_/g, ' ') : 'PLACED'}
                  </span>
                </div>

                {/* OTP Block */}
                {order.delivery_otp && ['CONFIRMED', 'PACKING', 'OUT_FOR_DELIVERY'].includes(order.status) && (
                  <div className="flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-2xl px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center">
                        <FiShield className="text-sm" />
                      </div>
                      <div>
                        <p className="text-[10px] font-extrabold text-indigo-500 uppercase tracking-wider">Your Delivery OTP</p>
                        <p className="text-[10px] text-indigo-400 font-medium">Share this with the delivery agent on arrival</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <FiLock className="text-indigo-400 text-xs" />
                      <span className="font-mono font-black text-xl text-indigo-800 tracking-widest">{order.delivery_otp}</span>
                    </div>
                  </div>
                )}

                {/* Items Summary Preview */}
                {order.items && order.items.length > 0 && (
                  <div className="py-1 space-y-1">
                    {order.items.slice(0, 2).map((item, idx) => {
                      const gstRate = parseFloat(item.gst_rate || item.product?.gst_rate || 0);
                      const itemPrice = parseFloat(item.price_at_purchase || item.price || item.product?.discount_price || item.product?.price || 0);
                      return (
                        <div key={idx} className="text-xs text-gray-600 flex justify-between items-center">
                          <span className="truncate max-w-[200px] flex items-center gap-1.5">
                            {item.product_name || item.product?.name || 'Product'} × {item.quantity}
                            {gstRate > 0 && (
                              <span className="text-[9px] bg-gray-100 text-gray-500 font-bold px-1.5 py-0.2 rounded-sm">
                                {gstRate}% GST
                              </span>
                            )}
                          </span>
                          <span className="font-semibold text-gray-800">
                            ₹{(itemPrice * item.quantity).toFixed(2)}
                          </span>
                        </div>
                      );
                    })}
                    {order.items.length > 2 && (
                      <p className="text-[10px] text-gray-400 font-bold">
                        +{order.items.length - 2} more item(s)
                      </p>
                    )}
                  </div>
                )}

                {/* Meta details: Date, Item count, Grand Total */}
                <div className="flex justify-between items-center text-xs text-gray-500 pt-1">
                  <span className="flex items-center gap-1">
                    <FiClock className="text-gray-400" /> {formattedDate}
                  </span>
                  <span>{itemsCount} {itemsCount === 1 ? 'Item' : 'Items'}</span>
                  <div className="text-right">
                    <span className="font-bold text-gray-900 block">₹{financials.totalAmount.toFixed(2)}</span>
                    {financials.totalDiscount > 0 && (
                      <span className="text-[10px] text-emerald-600 block font-semibold">
                        Saved ₹{financials.totalDiscount.toFixed(2)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Cancellation Ineligibility Notice for active non-cancellable orders */}
                {!canCancelOrder(order) && !['CANCELLED', 'DELIVERED'].includes(order.status) && (
                  <div className="bg-amber-50/90 border border-amber-200/80 rounded-2xl p-3 flex items-start gap-2.5">
                    <FiAlertCircle className="text-amber-600 mt-0.5 shrink-0 text-sm" />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-900 text-xs">Cannot Cancel Order</span>
                        <button
                          type="button"
                          onClick={() => setCancellationModalOrder(order)}
                          className="text-[10px] text-amber-700 font-bold underline hover:text-amber-900 cursor-pointer"
                        >
                          Why?
                        </button>
                      </div>
                      <p className="text-[11px] text-amber-800 leading-snug mt-0.5">
                        {getOrderCancellationReason(order)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Cancelled Banner */}
                {order.status === 'CANCELLED' && (
                  <div className="bg-rose-50/80 border border-rose-100 rounded-2xl p-2.5 flex items-center gap-2 text-rose-700 text-xs">
                    <FiXCircle className="text-rose-500 shrink-0 text-sm" />
                    <span className="text-[11px] font-semibold">
                      This order was cancelled. Any eligible payment was credited to your wallet.
                    </span>
                  </div>
                )}

                {/* Action Buttons: Tracking, Invoice & Cancel / Ineligibility Info */}
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    onClick={() => navigate(`/orders/track?id=${order.id}`)}
                    className="flex-1 min-w-[120px] py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    Track Status <FiChevronRight />
                  </button>
                  <button
                    onClick={() => setSelectedInvoiceOrder(order)}
                    className="py-2.5 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <FiFileText className="text-sm" /> Invoice
                  </button>
                  {canCancelOrder(order) ? (
                    <button
                      onClick={() => cancelOrder(order)}
                      disabled={cancellingOrderId === order.id}
                      className="py-2.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-50"
                    >
                      <FiXCircle className="text-sm" /> {cancellingOrderId === order.id ? 'Cancelling...' : 'Cancel'}
                    </button>
                  ) : !['CANCELLED', 'DELIVERED'].includes(order.status) ? (
                    <button
                      type="button"
                      onClick={() => setCancellationModalOrder(order)}
                      className="py-2.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition cursor-pointer"
                      title={getOrderCancellationReason(order)}
                    >
                      <FiAlertCircle className="text-sm text-amber-600" /> Why can't I cancel?
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* TAX INVOICE MODAL */}
      {selectedInvoiceOrder && (() => {
        const fin = calculateOrderFinancials(selectedInvoiceOrder);

        return (
          <>
            <style>{`
              @page {
                size: A4;
                margin: 10mm;
              }

              @media print {
                html, body {
                  width: 100% !important;
                  height: auto !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  background: #ffffff !important;
                  overflow: visible !important;
                }

                body * {
                  visibility: hidden !important;
                }

                #invoice-print-shell,
                #invoice-print-shell * {
                  visibility: visible !important;
                }

                #invoice-print-shell {
                  display: block !important;
                  position: absolute !important;
                  inset: 0 auto auto 0 !important;
                  width: 100% !important;
                  height: auto !important;
                  min-height: 0 !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  background: #ffffff !important;
                  overflow: visible !important;
                  animation: none !important;
                  backdrop-filter: none !important;
                }

                #invoice-print-shell > div {
                  display: block !important;
                  position: static !important;
                  width: 100% !important;
                  max-width: none !important;
                  max-height: none !important;
                  height: auto !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  overflow: visible !important;
                  border: 0 !important;
                  border-radius: 0 !important;
                  box-shadow: none !important;
                }

                #printable-invoice {
                  display: block !important;
                  position: static !important;
                  width: 100% !important;
                  height: auto !important;
                  max-height: none !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  overflow: visible !important;
                  color: #1f2937 !important;
                  background: #ffffff !important;
                  font-size: 10px !important;
                }

                #printable-invoice table {
                  width: 100% !important;
                  border-collapse: collapse !important;
                  page-break-inside: auto !important;
                }

                #printable-invoice thead {
                  display: table-header-group !important;
                }

                #printable-invoice tr,
                #printable-invoice .invoice-section {
                  break-inside: avoid !important;
                  page-break-inside: avoid !important;
                }

                #printable-invoice button {
                  display: none !important;
                }

                * {
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
              }
            `}</style>
            <div id="invoice-print-shell" className="fixed inset-0 h-screen w-screen z-150 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn print:bg-white print:p-0 print:static print:h-auto print:w-auto">
            <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-gray-100 overflow-hidden relative print:shadow-none print:border-none print:w-full print:max-w-none print:max-h-none print:static">
              
              {/* Modal Controls Header */}
              <div className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-white p-4 flex justify-between items-center shrink-0 print:hidden">
                <div className="flex items-center gap-2">
                  <FiFileText className="text-emerald-400" />
                  <span className="text-xs font-bold uppercase tracking-wider">Tax Invoice</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handlePrint}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    <FiPrinter /> Print / Download
                  </button>
                  <button
                    onClick={() => setSelectedInvoiceOrder(null)}
                    className="p-1.5 text-gray-400 hover:text-white bg-gray-800 rounded-xl transition cursor-pointer"
                  >
                    <FiX className="text-lg" />
                  </button>
                </div>
              </div>

              {/* Invoice Printable Content */}
              <div id="printable-invoice" className="p-6 space-y-6 text-gray-800 bg-white overflow-y-auto print:overflow-visible print:p-0">
                <div className="flex justify-between items-start border-b border-gray-200 pb-4">
                  <div>
                    <h2 className="text-2xl font-black text-emerald-600">QIYAM MART</h2>
                    <p className="text-xs text-gray-500">10-Minute Grocery Delivery</p>
                    <p className="text-[10px] text-gray-500 font-mono mt-0.5 font-bold">GSTIN: 32CLRPM8316H1ZT</p>
                    <p className="text-[10px] text-gray-500 mt-0.5 max-w-sm">
                      50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323
                    </p>
                    <p className="text-[10px] text-gray-400 mt-0.5">Support: qiyammartonline@gmail.com | Helpline: +91 96453 45333</p>
                  </div>
                  <div className="text-right">
                    <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-extrabold text-xs rounded-lg uppercase">
                      TAX INVOICE
                    </span>
                    <p className="text-xs font-mono font-bold mt-2 text-gray-700">Order #{selectedInvoiceOrder.id.toString().slice(0, 8)}</p>
                    <p className="text-[10px] text-gray-500">
                      Date: {new Date(selectedInvoiceOrder.created_at || Date.now()).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs">
                  <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Customer Details</p>
                    <p className="font-bold text-gray-800">
                      {selectedInvoiceOrder.customer_name || selectedInvoiceOrder.user?.first_name || selectedInvoiceOrder.user?.username || 'Valued Customer'}
                    </p>
                    <p className="font-mono text-gray-600 mt-1">
                      Phone: {selectedInvoiceOrder.user?.phone_number || selectedInvoiceOrder.phone_number || selectedInvoiceOrder.shipping_address_details?.phone_number || 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Delivery Address</p>
                    <p className="text-gray-700 leading-relaxed font-medium">
                      {selectedInvoiceOrder.delivery_address || selectedInvoiceOrder.shipping_address || 'Customer Delivery Location'}
                    </p>
                  </div>
                </div>

                {/* Items Table */}
                <div className="border border-gray-200 rounded-2xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-100 text-gray-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="p-3">#</th>
                        <th className="p-3">Item Description</th>
                        <th className="p-3 text-center">GST %</th>
                        <th className="p-3 text-center">Qty</th>
                        <th className="p-3 text-right">Price</th>
                        <th className="p-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedInvoiceOrder.items && selectedInvoiceOrder.items.length > 0 ? (
                        selectedInvoiceOrder.items.map((item, idx) => {
                          const itemGst = parseFloat(item.gst_rate || item.product?.gst_rate || 0);
                          const pricing = getItemPricing(item);
                          const itemPrice = pricing.unitPrice;
                          const itemQty = pricing.qty;
                          const lineTotal = pricing.lineTotal;

                          return (
                            <tr key={idx}>
                              <td className="p-3 font-mono text-gray-400">{idx + 1}</td>
                              <td className="p-3 font-semibold text-gray-800">
                                {item.product_name || item.product?.name || 'Item'}
                                {item.variant_weight && (
                                  <span className="text-[9px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-100 font-bold ml-1.5 inline-block">
                                    {item.variant_weight}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-center font-bold text-gray-600">{itemGst}%</td>
                              <td className="p-3 text-center font-bold">{itemQty}</td>
                              <td className="p-3 text-right font-mono">
                                <div>₹{itemPrice.toFixed(2)}</div>
                                {pricing.hasDiscount && (
                                  <div className="text-[9px] text-gray-400 line-through">MRP ₹{pricing.originalPrice.toFixed(2)}</div>
                                )}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-gray-800">
                                ₹{lineTotal.toFixed(2)}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="6" className="p-4 text-center text-gray-400">Standard Order Items Package</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Summary Section */}
                <div className="flex justify-end pt-2">
                  <div className="w-72 space-y-2 text-xs bg-gray-50 p-4 rounded-2xl border border-gray-100">
                    <div className="flex justify-between text-gray-600">
                      <span>Total Price (MRP):</span>
                      <span className="font-mono font-semibold">₹{fin.totalOriginalPrice.toFixed(2)}</span>
                    </div>

                    {fin.totalDiscount > 0 && (
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span>Total Discount:</span>
                        <span className="font-mono">-₹{fin.totalDiscount.toFixed(2)}</span>
                      </div>
                    )}

                    <div className="flex justify-between font-bold text-gray-800 border-t border-dashed border-gray-200 pt-1.5 pb-0.5">
                      <span>Price After Discount:</span>
                      <span className="font-mono text-emerald-700 font-bold">₹{fin.priceAfterDiscount.toFixed(2)}</span>
                    </div>

                    <div className="flex justify-between text-gray-600 border-t border-gray-200/60 pt-1.5">
                      <span>Taxable Amount:</span>
                      <span className="font-mono font-semibold">₹{fin.taxableAmount.toFixed(2)}</span>
                    </div>

                    {/* Full GST & CGST/SGST Breakdown */}
                    <div className="bg-white p-2.5 rounded-xl border border-gray-200/80 space-y-1 my-1">
                      <div className="flex justify-between font-bold text-gray-800">
                        <span>Total GST ({fin.effectiveGstRate}%):</span>
                        <span className="font-mono">₹{fin.totalGstAmount.toFixed(2)}</span>
                      </div>
                      <div className="text-[10px] text-gray-500 pl-2 space-y-0.5 border-t border-gray-100 pt-1">
                        <div className="flex justify-between">
                          <span>Central Tax (CGST):</span>
                          <span className="font-mono">₹{fin.cgstAmount.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>State Tax (SGST):</span>
                          <span className="font-mono">₹{fin.sgstAmount.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between text-gray-600">
                      <span>Delivery Fee:</span>
                      <span className="font-mono font-semibold">{fin.deliveryFee === 0 ? 'FREE' : `₹${fin.deliveryFee.toFixed(2)}`}</span>
                    </div>

                    <div className="flex justify-between font-black text-sm text-gray-900 border-t border-gray-200 pt-2">
                      <span>Grand Total:</span>
                      <span className="font-mono text-emerald-600">₹{fin.totalAmount.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                <div className="text-center border-t border-gray-100 pt-4 text-[10px] text-gray-400 space-y-1">
                  <p className="font-bold text-gray-600">Thank you for shopping with Qiyam Mart!</p>
                  <p>This is a computer-generated invoice and requires no physical signature.</p>
                </div>
              </div>

            </div>
            </div>
          </>
        );
      })()}

      {/* CANCELLATION INFO / POLICY MODAL */}
      {cancellationModalOrder && (() => {
        const reason = getOrderCancellationReason(cancellationModalOrder);
        return (
          <div className="fixed inset-0 h-screen w-screen z-150 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-gray-100 overflow-hidden relative p-6 space-y-4">
              {/* Header */}
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg">
                    <FiAlertCircle />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Why can't I cancel this order?</h3>
                    <p className="text-[11px] text-gray-400">Order #{cancellationModalOrder.id.toString().slice(0, 8)}</p>
                  </div>
                </div>
                <button
                  onClick={() => setCancellationModalOrder(null)}
                  className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition cursor-pointer"
                >
                  <FiX className="text-lg" />
                </button>
              </div>

              {/* Current status pill */}
              <div className="bg-gray-50 border border-gray-100 rounded-2xl p-3 flex justify-between items-center text-xs">
                <span className="text-gray-500 font-medium">Current Order Status</span>
                <span className={`font-black uppercase px-2.5 py-0.5 rounded-full text-[10px] ${getStatusBadge(cancellationModalOrder.status)}`}>
                  {cancellationModalOrder.status ? cancellationModalOrder.status.replace(/_/g, ' ') : 'PLACED'}
                </span>
              </div>

              {/* Reason block */}
              <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 space-y-1.5">
                <p className="text-xs font-bold text-amber-900">Cancellation Unavailable</p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  {reason}
                </p>
              </div>

              {/* Policy Details */}
              <div className="text-[11px] text-gray-500 space-y-1.5 bg-gray-50/60 p-3.5 rounded-2xl border border-gray-100">
                <p className="font-bold text-gray-700">Qiyam Mart Cancellation Policy:</p>
                <ul className="list-disc pl-4 space-y-1 text-gray-600">
                  <li>Orders can be cancelled freely while in <strong>Placed</strong> or <strong>Confirmed</strong> status.</li>
                  <li>Once our local fulfillment team begins <strong>Packing</strong> perishable items or hands the parcel to the rider for <strong>Out for Delivery</strong>, cancellations are closed to prevent food waste.</li>
                </ul>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCancellationModalOrder(null);
                    navigate('/support');
                  }}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm"
                >
                  <FiHelpCircle className="text-sm" /> Contact Support
                </button>
                <button
                  type="button"
                  onClick={() => setCancellationModalOrder(null)}
                  className="py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default OrdersPage;
