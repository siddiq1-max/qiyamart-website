import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  FiArrowLeft, FiSend, FiDollarSign, FiCheckCircle, 
  FiUser, FiPhone, FiMail, FiMapPin, FiCreditCard,
  FiImage, FiEye, FiExternalLink, FiX, FiPaperclip
} from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';

export default function AdminTicketDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState('');
  const [replyFiles, setReplyFiles] = useState([]);
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);

  const chatContainerRef = useRef(null);
  const prevMessagesCount = useRef(0);
  const initialScrollDone = useRef(false);
  const fileInputRef = useRef(null);

  // Helper to safely format attachment URL
  const getAttachmentUrl = (url) => {
    if (!url) return '';
    if (typeof url !== 'string') return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('//')) return `https:${url}`;
    const baseURL = api.defaults.baseURL ? api.defaults.baseURL.replace(/\/api\/v1\/?$/, '') : '';
    return `${baseURL}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  // Scroll ONLY the inner chat box container without moving the outer page window
  const scrollToBottom = (smooth = true) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto'
      });
    }
  };

  const fetchDetails = async () => {
    try {
      const res = await api.get(`/support/admin/tickets/${id}/`);
      setTicket(res.data);
      const newMsgs = res.data.messages || [];
      setMessages((prev) => {
        // Keep reference unchanged if messages have not changed to prevent re-render loops
        if (
          prev.length === newMsgs.length &&
          prev.length > 0 &&
          prev[prev.length - 1]?.id === newMsgs[newMsgs.length - 1]?.id
        ) {
          return prev;
        }
        return newMsgs;
      });
    } catch (err) {
      console.error('Failed to fetch ticket details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
    const interval = setInterval(fetchDetails, 5000);
    return () => clearInterval(interval);
  }, [id]);

  // Scroll ONLY when new messages arrive or on first load
  useEffect(() => {
    if (messages.length === 0) return;

    if (!initialScrollDone.current) {
      initialScrollDone.current = true;
      prevMessagesCount.current = messages.length;
      setTimeout(() => scrollToBottom(false), 60);
      return;
    }

    if (messages.length > prevMessagesCount.current) {
      prevMessagesCount.current = messages.length;
      setTimeout(() => scrollToBottom(true), 60);
    }
  }, [messages]);

  // Handle keyboard escape to close image modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedImage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files);
    setReplyFiles((prev) => [...prev, ...files].slice(0, 4));
  };

  const removeFile = (index) => {
    setReplyFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (isSendingReply) return;
    if (!reply.trim() && replyFiles.length === 0) return;

    setIsSendingReply(true);
    try {
      if (replyFiles.length > 0) {
        const formData = new FormData();
        formData.append('message', reply.trim());
        if (isInternalNote) {
          formData.append('is_internal_note', 'true');
        }
        replyFiles.forEach((file) => {
          formData.append('uploaded_images', file);
        });
        await api.post(`/support/tickets/${id}/messages/`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        await api.post(`/support/tickets/${id}/messages/`, {
          message: reply.trim(),
          is_internal_note: isInternalNote
        });
      }
      setReply('');
      setReplyFiles([]);
      await fetchDetails();
      setTimeout(() => scrollToBottom(true), 60);
    } catch (err) {
      console.error('Failed to send reply:', err);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    try {
      await api.patch(`/support/admin/tickets/${id}/`, { status: newStatus });
      fetchDetails();
    } catch (err) {
      alert('Failed to update ticket status.');
    }
  };

  const handleProcessRefund = async (e) => {
    e.preventDefault();
    if (!refundAmount || parseFloat(refundAmount) <= 0) return alert('Enter a valid refund amount.');

    const confirmed = await showConfirm({
      title: 'Confirm Refund',
      message: `Are you sure you want to refund ₹${refundAmount} to customer's Qiyam Wallet?`,
      confirmText: 'Process Refund',
      cancelText: 'Cancel',
    });
    if (!confirmed) return;

    setSubmittingRefund(true);
    try {
      await api.patch(`/support/admin/tickets/${id}/`, { refund_amount: refundAmount });
      alert(`₹${refundAmount} successfully refunded to customer's Qiyam Wallet!`);
      setRefundAmount('');
      fetchDetails();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to process wallet refund.');
    } finally {
      setSubmittingRefund(false);
    }
  };

  if (loading || !ticket) {
    return <div className="text-center py-12 text-xs font-bold text-gray-400 font-poppins">Loading support ticket workspace...</div>;
  }

  const order = ticket.order_detail;

  // Any proof photos uploaded at ticket creation that are not attached to a chat message
  const unlinkedAttachments = (ticket?.attachments || []).filter(
    (att) => !messages.some((m) => m.attachments?.some((ma) => ma.id === att.id))
  );

  return (
    <div className="space-y-4 sm:space-y-6 font-poppins">
      {/* Lightbox Modal for Attachment Previews */}
      {selectedImage && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in"
          onClick={() => setSelectedImage(null)}
        >
          <div 
            className="relative max-w-4xl max-h-[90vh] bg-gray-900 rounded-3xl overflow-hidden p-3 flex flex-col items-center shadow-2xl border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between px-3 py-2 text-white/90">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <FiImage className="text-emerald-400" /> Proof Photo Preview
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={selectedImage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  <FiExternalLink /> Open Full Size
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedImage(null)}
                  className="p-1.5 bg-white/10 hover:bg-rose-500 text-white rounded-xl transition cursor-pointer"
                  title="Close preview"
                >
                  <FiX className="text-base" />
                </button>
              </div>
            </div>
            <div className="overflow-auto max-h-[75vh] flex items-center justify-center p-2">
              <img
                src={selectedImage}
                alt="Ticket Attachment Preview"
                className="max-h-[70vh] w-auto max-w-full rounded-2xl object-contain shadow-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs gap-4">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => navigate('/admin/support')} 
            className="p-2 sm:p-2.5 bg-gray-50 hover:bg-gray-100 rounded-xl sm:rounded-2xl transition cursor-pointer text-gray-700 shrink-0"
          >
            <FiArrowLeft className="text-base" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-black text-gray-800">Ticket #{ticket.ticket_number}</h1>
              <span className="text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-md uppercase">
                {ticket.issue_type}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-gray-400 font-medium mt-0.5">
              Raised on: {new Date(ticket.created_at).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Status Actions */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={ticket.status}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="flex-1 sm:flex-initial bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-extrabold text-gray-800 focus:outline-none cursor-pointer"
          >
            <option value="OPEN">OPEN</option>
            <option value="IN_PROGRESS">IN PROGRESS</option>
            <option value="WAITING_CUSTOMER">WAITING ON CUSTOMER</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="CLOSED">CLOSED</option>
          </select>

          <button
            onClick={() => handleStatusChange('RESOLVED')}
            className="flex-1 sm:flex-initial justify-center px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1 shadow-sm shadow-emerald-500/20"
          >
            <FiCheckCircle /> Mark Resolved
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Left: Chat Support Thread */}
        <div className="lg:col-span-7 bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs flex flex-col h-[500px] sm:h-[600px] lg:h-[650px]">
          <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider pb-3 border-b border-gray-100">Customer Communication Log</h3>

          {/* Messages Window (Scrollable Inner Container) */}
          <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-1 sm:p-2 space-y-3 my-2">
            {/* Proof Photos Uploaded at Ticket Creation (Visible if not in message bubble) */}
            {unlinkedAttachments.length > 0 && (
              <div className="bg-gray-50 border border-gray-200 rounded-2xl p-3 sm:p-3.5 space-y-2 mb-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                    <FiImage className="text-emerald-500 text-xs" /> 
                    Proof Photos Uploaded at Ticket Creation ({unlinkedAttachments.length})
                  </span>
                  <span className="text-[10px] text-gray-400 font-medium">Click photo to preview</span>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {unlinkedAttachments.map((att) => {
                    const fullUrl = getAttachmentUrl(att.image);
                    return (
                      <button 
                        key={att.id} 
                        type="button"
                        onClick={() => setSelectedImage(fullUrl)}
                        className="group relative w-16 h-16 rounded-xl border border-gray-200 overflow-hidden shrink-0 bg-white cursor-pointer hover:border-emerald-500 transition"
                      >
                        <img 
                          src={fullUrl} 
                          alt="Proof" 
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                          <FiEye className="text-xs" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {messages.map((m) => {
              const isAdmin = m.sender_name === 'Support System' || m.sender_name?.includes('Admin') || m.sender_name?.includes('Staff');
              return (
                <div
                  key={m.id}
                  className={`p-3 sm:p-3.5 rounded-2xl text-xs max-w-[90%] sm:max-w-[80%] ${
                    m.is_internal_note
                      ? 'bg-amber-50 border border-amber-200 text-amber-900 mx-auto w-full max-w-full'
                      : isAdmin
                      ? 'bg-emerald-500 text-white ml-auto shadow-sm shadow-emerald-500/10'
                      : 'bg-gray-100 text-gray-800 mr-auto'
                  }`}
                >
                  <div className="flex justify-between items-center gap-2 mb-1 opacity-80 text-[10px] font-black">
                    <span>{m.sender_name} {m.is_internal_note && '(Internal Private Note)'}</span>
                    <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  {m.message && <p className="leading-relaxed whitespace-pre-wrap">{m.message}</p>}

                  {/* Message Attachments */}
                  {m.attachments && m.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2 pt-2 border-t border-black/5">
                      {m.attachments.map((att) => {
                        const fullUrl = getAttachmentUrl(att.image);
                        return (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => setSelectedImage(fullUrl)}
                            className="group relative w-16 h-16 rounded-xl border border-black/10 overflow-hidden cursor-pointer hover:opacity-95 transition bg-black/5 flex items-center justify-center shrink-0"
                            title="Click to preview"
                          >
                            <img 
                              src={fullUrl} 
                              alt="Attachment" 
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300" 
                              onError={(e) => {
                                e.target.style.display = 'none';
                              }}
                            />
                            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                              <FiEye className="text-xs" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Reply Input Form */}
          <form onSubmit={handleSendReply} className="pt-3 border-t border-gray-100 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-bold text-gray-600">
                <input
                  type="checkbox"
                  id="internalNote"
                  checked={isInternalNote}
                  disabled={isSendingReply}
                  onChange={(e) => setIsInternalNote(e.target.checked)}
                  className="accent-amber-500 rounded cursor-pointer disabled:opacity-50"
                />
                <label htmlFor="internalNote" className="cursor-pointer">Internal Staff Note (Hidden from Customer)</label>
              </div>

              <input 
                type="file" 
                ref={fileInputRef} 
                multiple 
                accept="image/*" 
                disabled={isSendingReply}
                onChange={handleFileSelect} 
                className="hidden" 
              />
              <button
                type="button"
                disabled={isSendingReply}
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-bold text-gray-500 hover:text-emerald-600 disabled:opacity-50 transition flex items-center gap-1 cursor-pointer px-2 py-1 rounded-lg hover:bg-gray-50"
                title="Attach proof photo"
              >
                <FiPaperclip /> Attach Photo
              </button>
            </div>

            {/* Selected files preview */}
            {replyFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1 pb-1">
                {replyFiles.map((f, i) => (
                  <span key={i} className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-100 px-2 py-1 rounded-xl font-bold">
                    <span className="truncate max-w-[120px]">{f.name}</span>
                    <button type="button" disabled={isSendingReply} onClick={() => removeFile(i)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                      <FiX />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder={isInternalNote ? "Write a private note for staff..." : "Type customer response..."}
                value={reply}
                disabled={isSendingReply}
                onChange={(e) => setReply(e.target.value)}
                className="flex-1 bg-gray-50 border border-gray-200 rounded-xl sm:rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs font-medium focus:outline-none focus:border-emerald-500 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isSendingReply || (!reply.trim() && replyFiles.length === 0)}
                className={`w-full sm:w-auto px-5 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl text-white text-xs font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                  isInternalNote ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-500 hover:bg-emerald-600'
                }`}
              >
                {isSendingReply ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <FiSend /> Send
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Comprehensive Order & Ticket Workspace */}
        <div className="lg:col-span-5 space-y-4 sm:space-y-6">
          
          {/* Customer Details Card */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-3">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider flex items-center gap-2">
              <FiUser className="text-emerald-500" /> Customer Info
            </h3>
            <div className="space-y-1.5 text-xs text-gray-700">
              <p className="font-bold text-gray-900">{ticket.customer_name || 'Customer'}</p>
              {ticket.customer_email && (
                <p className="flex items-center gap-1.5 text-gray-500 break-all">
                  <FiMail className="text-emerald-500 shrink-0" /> {ticket.customer_email}
                </p>
              )}
              {ticket.customer_phone && (
                <p className="flex items-center gap-1.5 text-gray-500 font-mono">
                  <FiPhone className="text-emerald-500 shrink-0" /> {ticket.customer_phone}
                </p>
              )}
            </div>
          </div>

          {/* Ticket Information & Photos */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-3">
            <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">Ticket Info</h3>
            <div className="text-xs space-y-2 text-gray-600">
              <p><strong>Subject:</strong> {ticket.title}</p>
              <p><strong>Desired Resolution:</strong> <span className="text-emerald-600 font-bold">{ticket.desired_resolution}</span></p>
              <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 text-gray-700 leading-relaxed">
                {ticket.description || 'No additional description provided.'}
              </div>
            </div>

            {/* Proof Photos Gallery */}
            {ticket.attachments && ticket.attachments.length > 0 && (
              <div className="pt-3 border-t border-gray-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                    <FiImage className="text-emerald-500 text-xs" /> 
                    Uploaded Proof Photos ({ticket.attachments.length})
                  </span>
                  <span className="text-[10px] text-gray-400 font-medium">Click photo to preview</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                  {ticket.attachments.map((att, idx) => {
                    const fullUrl = getAttachmentUrl(att.image);
                    return (
                      <button 
                        key={att.id || idx} 
                        type="button"
                        onClick={() => setSelectedImage(fullUrl)}
                        className="group relative aspect-square bg-gray-50 rounded-2xl border-2 border-gray-100 overflow-hidden shrink-0 hover:border-emerald-500 hover:shadow-md transition cursor-pointer flex items-center justify-center"
                        title="Click to view full image"
                      >
                        <img 
                          src={fullUrl} 
                          alt={`Proof ${idx + 1}`} 
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.style.display = 'none';
                            if (e.target.parentElement) {
                              const fallback = document.createElement('span');
                              fallback.className = 'text-[9px] text-gray-400 font-bold p-1 text-center';
                              fallback.innerText = 'Preview Unavailable';
                              e.target.parentElement.appendChild(fallback);
                            }
                          }}
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                          <FiEye className="text-base" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Detailed Associated Order Breakdown */}
          {order ? (
            <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-gray-100">
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase">Associated Order</span>
                  <h4 className="text-xs font-black text-gray-800 font-mono">#{order.id.slice(0, 8)}...</h4>
                </div>
                <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100 uppercase">
                  {order.status}
                </span>
              </div>

              {/* Order Items List */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-gray-400 uppercase">Ordered Items ({order.items.length})</span>
                {order.items.map((item) => (
                  <div key={item.id} className="flex justify-between items-center bg-gray-50 p-3 rounded-2xl border border-gray-100 text-xs gap-2">
                    <div>
                      <p className="font-bold text-gray-800">{item.product_name}</p>
                      <span className="text-[10px] text-gray-400">Qty: {item.quantity} × ₹{item.price.toFixed(2)}</span>
                    </div>
                    <span className="font-mono font-bold text-gray-900 shrink-0">₹{item.total.toFixed(2)}</span>
                  </div>
                ))}
              </div>

              {/* Financial Calculation Breakdown */}
              <div className="bg-gray-50 p-3.5 rounded-2xl border border-gray-100 space-y-1.5 text-xs text-gray-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono">₹{order.subtotal.toFixed(2)}</span>
                </div>
                {order.discount_amount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Discount</span>
                    <span className="font-mono">-₹{order.discount_amount.toFixed(2)}</span>
                  </div>
                )}
                {order.gst_amount > 0 && (
                  <div className="flex justify-between text-gray-500">
                    <span>GST Tax</span>
                    <span className="font-mono">₹{order.gst_amount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Delivery Fee</span>
                  <span className="font-mono">{order.delivery_fee === 0 ? 'FREE' : `₹${order.delivery_fee.toFixed(2)}`}</span>
                </div>
                <div className="flex justify-between font-black text-sm text-gray-900 pt-2 border-t border-gray-200/60">
                  <span>Grand Total</span>
                  <span className="text-emerald-600 font-mono">₹{order.total_amount.toFixed(2)}</span>
                </div>
              </div>

              {/* Delivery Address & Payment Method */}
              <div className="space-y-1 text-xs text-gray-600 border-t border-gray-100 pt-3">
                <p className="flex items-start gap-1.5">
                  <FiMapPin className="text-emerald-500 shrink-0 mt-0.5" />
                  <span><strong>Delivery Address:</strong> {order.delivery_address}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <FiCreditCard className="text-emerald-500 shrink-0" />
                  <span><strong>Payment Method:</strong> {order.payment_method}</span>
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-white p-5 rounded-2xl sm:rounded-3xl border border-gray-100 text-center text-xs text-gray-400 font-bold">
              No specific order linked to this ticket.
            </div>
          )}

          {/* Instant Wallet Refund Card */}
          <div className="bg-emerald-50/60 border border-emerald-100 p-4 sm:p-5 rounded-2xl sm:rounded-3xl space-y-3">
            <div className="flex items-center gap-2 text-emerald-800 font-black text-xs uppercase tracking-wider">
              <FiDollarSign className="text-base text-emerald-600" /> Instant Wallet Refund
            </div>
            <p className="text-[11px] text-emerald-700 leading-relaxed font-medium">
              Credit customer's Qiyam Wallet directly for damaged or missing items.
            </p>

            <form onSubmit={handleProcessRefund} className="space-y-3 pt-1">
              <div className="relative">
                <span className="absolute left-3.5 top-3 text-xs font-black text-emerald-700">₹</span>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Refund Amount"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full pl-8 pr-4 py-2.5 bg-white border border-emerald-200 rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={submittingRefund}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-2xl transition shadow-md shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
              >
                {submittingRefund ? 'Processing Refund...' : 'Approve & Credit Wallet'}
              </button>
            </form>

            {parseFloat(ticket.refund_amount || 0) > 0 && (
              <div className="p-2.5 bg-emerald-100/80 rounded-xl text-emerald-800 text-[11px] font-bold text-center">
                Total Refunded: ₹{parseFloat(ticket.refund_amount).toFixed(2)}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
