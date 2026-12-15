import React, { useState, useEffect, useRef } from 'react';
import { FiPrinter, FiX, FiCheck, FiSettings } from 'react-icons/fi';
import api from '../../services/api';
import { calculatePriceBreakdown, getItemPricing } from '../../utils/orderPricing';

export default function ThermalReceiptModal({ order, isOpen, onClose, autoPrint = false }) {
  const [paperWidth, setPaperWidth] = useState(() => {
    return localStorage.getItem('preferred_thermal_width') || '80mm';
  });
  const [storeSettings, setStoreSettings] = useState(null);
  const printTriggeredRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      api.get('/adminpanel/settings/')
        .then((res) => setStoreSettings(res.data))
        .catch(() => {});
    }
  }, [isOpen]);

  const handleWidthChange = (width) => {
    setPaperWidth(width);
    localStorage.setItem('preferred_thermal_width', width);
  };

  const handlePrint = () => {
    const receiptElement = document.getElementById('thermal-receipt-content');
    if (!receiptElement) return;

    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', 'Thermal Receipt Print');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const is58mm = paperWidth === '58mm';
    // Exact printable widths for thermal paper rolls (576 dots / 384 dots)
    const printWidth = is58mm ? '48mm' : '72mm';
    const fontSize = is58mm ? '9px' : '11px';
    const headerFontSize = is58mm ? '12px' : '15px';

    const printDocument = iframe.contentDocument || iframe.contentWindow.document;
    printDocument.open();
    printDocument.write(`<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Receipt #${order?.id ? order.id.toString().slice(0, 8).toUpperCase() : 'BILL'}</title>
          <style>
            @page {
              size: ${paperWidth} auto;
              margin: 0mm;
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
            }
            html, body {
              width: ${printWidth};
              max-width: ${printWidth};
              margin: 0 auto;
              padding: 1.5mm 1mm 8mm 1mm;
              background: #fff;
              color: #000;
              font-family: 'Courier New', Courier, monospace;
              font-size: ${fontSize};
              line-height: 1.3;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .flex {
              display: flex !important;
              justify-content: space-between !important;
              align-items: flex-start !important;
            }
            .justify-between {
              justify-content: space-between !important;
            }
            .text-center { text-align: center !important; }
            .text-right { text-align: right !important; }
            .text-left { text-align: left !important; }
            .font-bold { font-weight: bold !important; }
            .font-black { font-weight: 900 !important; }
            .uppercase { text-transform: uppercase !important; }
            .divider {
              border-top: 1px dashed #000 !important;
              margin: 3px 0 !important;
            }
            .double-divider {
              border-top: 2px solid #000 !important;
              margin: 4px 0 !important;
            }
            .title {
              font-size: ${headerFontSize} !important;
              font-weight: 900 !important;
              letter-spacing: 0.5px !important;
              line-height: 1.2 !important;
            }
            table {
              width: 100% !important;
              border-collapse: collapse !important;
              margin: 2px 0 !important;
              font-size: inherit !important;
            }
            th {
              border-bottom: 1px dashed #000 !important;
              padding: 2px 0 !important;
              font-weight: bold !important;
            }
            td {
              padding: 2px 0 !important;
              vertical-align: top !important;
            }
            .item-variant {
              font-size: 85% !important;
              color: #222 !important;
              padding-left: 2px !important;
            }
            .feed-space {
              height: 10mm !important;
              display: block !important;
            }
          </style>
        </head>
        <body>
          ${receiptElement.innerHTML}
          <div class="feed-space"></div>
        </body>
      </html>
    `);
    printDocument.close();

    iframe.onload = () => {
      const printWin = iframe.contentWindow;
      if (!printWin) {
        iframe.remove();
        return;
      }
      printWin.onafterprint = () => iframe.remove();
      printWin.focus();
      printWin.print();
      setTimeout(() => {
        if (iframe.isConnected) iframe.remove();
      }, 30000);
    };
  };

  useEffect(() => {
    if (isOpen && autoPrint && order && !printTriggeredRef.current) {
      printTriggeredRef.current = true;
      const timer = setTimeout(() => {
        handlePrint();
      }, 400);
      return () => clearTimeout(timer);
    }
    if (!isOpen) {
      printTriggeredRef.current = false;
    }
  }, [isOpen, autoPrint, order]);

  if (!isOpen || !order) return null;

  const storeName = 'QiyamMart';
  const storeAddress = storeSettings?.store_address || 'Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323';
  const supportPhone = storeSettings?.support_phone || '+91 96453 45333';
  const gstNumber = storeSettings?.gst_number || '';

  const orderDate = new Date(order.created_at || Date.now());
  const formattedDate = orderDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const formattedTime = orderDate.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const orderNum = order.id ? order.id.toString().slice(0, 8).toUpperCase() : 'OFFLINE';
  const isOffline = order.order_type === 'OFFLINE';
  const customerName = isOffline
    ? (order.offline_customer_name || 'Walk-in Customer')
    : (order.customer_name || (order.user?.username ? order.user.username : 'Walk-in Customer'));
  const customerPhone = isOffline
    ? (order.offline_customer_phone || '')
    : (order.phone_number && order.phone_number !== 'N/A' ? order.phone_number : (order.user?.phone_number || ''));

  const subtotal = parseFloat(order.subtotal || order.total || 0);
  const deliveryFee = parseFloat(order.delivery_fee || 0);
  const discount = parseFloat(order.discount_amount || 0);
  const priceBreakdown = calculatePriceBreakdown(order.items || [], discount, subtotal);
  const walletUsed = parseFloat(order.wallet_amount_used || 0);
  const grandTotal = parseFloat(order.total || 0);
  const tax = parseFloat(order.tax || 0);
  const cgst = parseFloat(order.cgst_amount || (tax > 0 ? tax / 2 : 0));
  const sgst = parseFloat(order.sgst_amount || (tax > 0 ? tax / 2 : 0));

  const totalQty = (order.items || []).reduce((acc, it) => acc + (parseInt(it.quantity) || 1), 0);

  const is58mm = paperWidth === '58mm';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-fadeIn font-poppins">
      <div className="bg-white w-full max-w-lg rounded-3xl p-5 sm:p-6 shadow-2xl border border-gray-100 max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4 shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <FiPrinter className="text-lg" />
            </div>
            <div>
              <h2 className="text-base font-black text-gray-900 tracking-tight">Thermal Receipt Preview</h2>
              <p className="text-[11px] text-gray-500 font-medium">Bill #{orderNum}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-100 transition cursor-pointer"
            aria-label="Close"
          >
            <FiX />
          </button>
        </div>

        {/* Printer Width Selector */}
        <div className="bg-gray-50 p-2.5 rounded-2xl border border-gray-100 mb-4 shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
            <FiSettings className="text-gray-400 text-sm" />
            <span>Thermal Paper Width:</span>
          </div>
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-gray-200">
            <button
              onClick={() => handleWidthChange('80mm')}
              className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1 ${
                paperWidth === '80mm'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {paperWidth === '80mm' && <FiCheck className="text-xs" />}
              80mm (3")
            </button>
            <button
              onClick={() => handleWidthChange('58mm')}
              className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1 ${
                paperWidth === '58mm'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {paperWidth === '58mm' && <FiCheck className="text-xs" />}
              58mm (2")
            </button>
          </div>
        </div>

        {/* Scrollable Receipt Preview (properly wrapping all content inside white receipt card) */}
        <div className="flex-1 overflow-y-auto p-4 bg-gray-100 rounded-2xl border border-gray-200/80 flex flex-col items-center">
          <div
            id="thermal-receipt-content"
            style={{ width: is58mm ? '230px' : '290px' }}
            className="bg-white p-3.5 sm:p-4 text-black font-mono text-[11px] leading-tight shadow-md border border-gray-300 rounded-sm h-fit shrink-0 mb-4"
          >
            {/* Header */}
            <div className="text-center space-y-0.5">
              <h1 className="title text-base sm:text-lg font-black tracking-wider uppercase">{storeName}</h1>
              <p className="text-[10px] text-gray-800 leading-snug">{storeAddress}</p>
              <p className="text-[10px] text-gray-800">Phone: {supportPhone}</p>
              {gstNumber && (
                <p className="text-[10px] font-bold text-gray-900">GSTIN: {gstNumber}</p>
              )}
            </div>

            <div className="divider my-2 border-t border-dashed border-black" />

            <div className="text-center font-bold text-[11px] uppercase tracking-wide">
              {order.order_type === 'OFFLINE' ? 'OFFLINE STORE RECEIPT' : 'RETAIL TAX INVOICE'}
            </div>

            <div className="divider my-1.5 border-t border-dashed border-black" />

            {/* Bill Info */}
            <div className="space-y-0.5 text-[10px]">
              <div className="flex justify-between">
                <span>Bill No: <strong className="font-mono">#{orderNum}</strong></span>
                <span>{formattedDate}</span>
              </div>
              <div className="flex justify-between">
                <span>Customer: <strong>{customerName || 'Walk-in'}</strong></span>
                <span>{formattedTime}</span>
              </div>
              {customerPhone && (
                <div>Phone: <strong>{customerPhone}</strong></div>
              )}
              <div className="flex justify-between">
                <span>Billed By: <strong>Store Admin</strong></span>
                <span>Mode: <strong>{order.payment_method || 'CASH'}</strong></span>
              </div>
            </div>

            <div className="divider my-2 border-t border-dashed border-black" />

            {/* Items Table */}
            <table className="w-full text-left text-[10px]">
              <thead>
                <tr className="border-b border-dashed border-black">
                  <th className="pb-1 text-left font-bold">ITEM</th>
                  <th className="pb-1 text-center font-bold">QTY</th>
                  <th className="pb-1 text-right font-bold">RATE</th>
                  <th className="pb-1 text-right font-bold">AMT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dotted divide-gray-200">
                {(order.items || []).map((it, idx) => {
                  const name = it.product_name || it.product?.name || 'Item';
                  const variant = it.variant_weight || '';
                  const pricing = getItemPricing(it);
                  const qty = pricing.qty;
                  const rate = pricing.unitPrice;
                  const lineTotal = pricing.lineTotal.toFixed(2);

                  return (
                    <tr key={idx} className="align-top">
                      <td className="py-1 pr-1 font-bold">
                        <div>{name}</div>
                        {variant && (
                          <div className="text-[9px] font-normal text-gray-600 pl-1">
                            [{variant}]
                          </div>
                        )}
                        {parseFloat(it.gst_rate || 0) > 0 && (
                          <div className="text-[8.5px] font-semibold text-gray-700 pl-1">
                            [GST {parseFloat(it.gst_rate)}%]
                          </div>
                        )}
                      </td>
                      <td className="py-1 text-center">{qty}</td>
                      <td className="py-1 text-right">
                        <div>{rate.toFixed(2)}</div>
                        {pricing.hasDiscount && (
                          <div className="text-[8px] text-gray-500 line-through">MRP {pricing.originalPrice.toFixed(2)}</div>
                        )}
                      </td>
                      <td className="py-1 text-right font-bold">{lineTotal}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="divider my-2 border-t border-dashed border-black" />

            {/* Financial Summary */}
            <div className="space-y-1 text-[10.5px]">
              <div className="flex justify-between">
                <span>Total Items / Qty:</span>
                <span>{(order.items || []).length} items ({totalQty} units)</span>
              </div>
              <div className="flex justify-between">
                <span>Total Price (MRP):</span>
                <span>₹{priceBreakdown.totalOriginalPrice.toFixed(2)}</span>
              </div>
              {priceBreakdown.totalDiscount > 0 && (
                <div className="flex justify-between font-bold">
                  <span>Total Discount:</span>
                  <span>-₹{priceBreakdown.totalDiscount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold border-t border-dashed border-black pt-0.5">
                <span>Price After Discount:</span>
                <span>₹{priceBreakdown.priceAfterDiscount.toFixed(2)}</span>
              </div>
              {deliveryFee > 0 && (
                <div className="flex justify-between">
                  <span>Delivery Fee:</span>
                  <span>₹{deliveryFee.toFixed(2)}</span>
                </div>
              )}
              {walletUsed > 0 && (
                <div className="flex justify-between">
                  <span>Wallet Paid:</span>
                  <span>-₹{walletUsed.toFixed(2)}</span>
                </div>
              )}
              {tax > 0 && (
                <>
                  <div className="flex justify-between font-bold">
                    <span>Total GST:</span>
                    <span>+₹{tax.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[9.5px] text-gray-600 pl-1">
                    <span>CGST:</span>
                    <span>₹{cgst.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[9.5px] text-gray-600 pl-1">
                    <span>SGST:</span>
                    <span>₹{sgst.toFixed(2)}</span>
                  </div>
                </>
              )}
            </div>

            <div className="double-divider my-2 border-t-2 border-black" />

            {/* Grand Total */}
            <div className="flex justify-between items-center text-xs sm:text-sm font-black py-0.5">
              <span>GRAND TOTAL:</span>
              <span>₹{grandTotal.toFixed(2)}</span>
            </div>

            <div className="double-divider my-2 border-t-2 border-black" />

            <div className="flex justify-between text-[10px] font-bold">
              <span>Payment Status:</span>
              <span className="uppercase text-emerald-800">[ PAID - {order.payment_method || 'CASH'} ]</span>
            </div>

            <div className="divider my-2 border-t border-dashed border-black" />

            {/* Footer */}
            <div className="text-center space-y-0.5 pt-1 text-[9.5px]">
              <p className="font-bold">THANK YOU FOR YOUR VISIT!</p>
              <p className="text-[8.5px] text-gray-600">Items once sold cannot be returned without bill.</p>
              <p className="text-[8.5px] text-gray-500">{storeName} Kozhikode</p>
              <p className="font-mono text-[9px] pt-1">*** {orderNum} ***</p>
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 font-bold text-xs transition cursor-pointer"
          >
            Close
          </button>
          <button
            onClick={handlePrint}
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/25 flex items-center gap-2 transition cursor-pointer"
          >
            <FiPrinter className="text-base" /> Print Thermal Receipt ({paperWidth})
          </button>
        </div>

      </div>
    </div>
  );
}
