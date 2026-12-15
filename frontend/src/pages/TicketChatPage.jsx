import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  FiArrowLeft, FiSend, FiPaperclip, FiImage, 
  FiEye, FiExternalLink, FiX, FiChevronDown, FiChevronUp 
} from 'react-icons/fi';
import api from '../services/api';

export default function TicketChatPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);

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

  const fetchTicketDetails = async () => {
    try {
      const res = await api.get(`/support/tickets/${id}/`);
      setTicket(res.data);
      const newMsgs = res.data.messages || [];
      setMessages((prev) => {
        // Prevent array reference change if contents haven't changed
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
      console.error('Failed to load ticket chat:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTicketDetails();
    const interval = setInterval(fetchTicketDetails, 5000); // Polling chat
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

  // Handle keyboard escape to close modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedImage(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    setSelectedFiles((prev) => [...prev, ...files].slice(0, 4));
  };

  const removeSelectedFile = (index) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (isSending) return; // Prevent double submission
    if (!newMessage.trim() && selectedFiles.length === 0) return;

    setIsSending(true);
    try {
      if (selectedFiles.length > 0) {
        const formData = new FormData();
        formData.append('message', newMessage.trim());
        selectedFiles.forEach((file) => {
          formData.append('uploaded_images', file);
        });
        await api.post(`/support/tickets/${id}/messages/`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        await api.post(`/support/tickets/${id}/messages/`, { message: newMessage.trim() });
      }
      setNewMessage('');
      setSelectedFiles([]);
      await fetchTicketDetails();
      setTimeout(() => scrollToBottom(true), 60);
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setIsSending(false);
    }
  };

  if (loading || !ticket) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center text-xs font-bold text-gray-400">Loading support chat...</div>;
  }

  // Any proof photos uploaded at ticket creation that are not attached to a chat message
  const unlinkedAttachments = (ticket?.attachments || []).filter(
    (att) => !messages.some((m) => m.attachments?.some((ma) => ma.id === att.id))
  );

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-poppins">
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
                <FiImage className="text-emerald-400" /> Photo Preview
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

      {/* Header */}
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30 shadow-xs">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate(-1)} className="p-2 rounded-xl bg-gray-50 text-gray-700 hover:bg-gray-100 transition cursor-pointer">
              <FiArrowLeft />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-black text-gray-800">Support Chat #{ticket.ticket_number}</h2>
                <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md font-bold uppercase border border-emerald-100">
                  {ticket.status}
                </span>
              </div>
              <p className="text-[10px] text-gray-400 font-medium truncate max-w-[200px] sm:max-w-xs">{ticket.title}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowInfo(!showInfo)}
            className="text-[11px] font-bold text-gray-500 hover:text-emerald-600 flex items-center gap-1 bg-gray-50 px-2.5 py-1.5 rounded-xl transition cursor-pointer"
          >
            Details {showInfo ? <FiChevronUp /> : <FiChevronDown />}
          </button>
        </div>

        {/* Collapsible Ticket Details and Uploaded Proof Photos */}
        {showInfo && (
          <div className="max-w-xl mx-auto mt-3 pt-3 border-t border-gray-100 text-xs space-y-2 animate-in fade-in">
            <p className="text-gray-700"><strong>Subject:</strong> {ticket.title}</p>
            {ticket.description && (
              <p className="text-gray-600 bg-gray-50 p-2.5 rounded-xl border border-gray-100 leading-relaxed">
                {ticket.description}
              </p>
            )}

            {ticket.attachments && ticket.attachments.length > 0 && (
              <div className="pt-2">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5 flex items-center gap-1">
                  <FiImage className="text-emerald-500" /> Attached Proof Photos ({ticket.attachments.length})
                </span>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {ticket.attachments.map((att, idx) => {
                    const fullUrl = getAttachmentUrl(att.image);
                    return (
                      <button
                        key={att.id || idx}
                        type="button"
                        onClick={() => setSelectedImage(fullUrl)}
                        className="group relative w-16 h-16 rounded-xl border border-gray-200 overflow-hidden shrink-0 bg-gray-50 cursor-pointer hover:border-emerald-500 transition"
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
          </div>
        )}
      </div>

      {/* Chat Messages (Scrollable Container) */}
      <div ref={chatContainerRef} className="flex-1 p-4 overflow-y-auto space-y-3 max-w-xl mx-auto w-full pb-32">
        {/* Proof Photos Uploaded at Ticket Creation (Visible if not in message bubble) */}
        {unlinkedAttachments.length > 0 && (
          <div className="bg-white border border-gray-100 rounded-2xl p-3.5 shadow-xs mb-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                <FiImage className="text-emerald-500" /> Attached Proof Photos ({unlinkedAttachments.length})
              </span>
              <span className="text-[10px] text-gray-400 font-medium">Click to preview</span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {unlinkedAttachments.map((att) => {
                const fullUrl = getAttachmentUrl(att.image);
                return (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => setSelectedImage(fullUrl)}
                    className="group relative w-16 h-16 rounded-xl border border-gray-200 overflow-hidden shrink-0 bg-gray-50 cursor-pointer hover:border-emerald-500 transition"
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
          const isMe = !m.is_bot && m.sender_name !== 'Qiyam Support Bot 🤖' && !m.is_internal_note;
          return (
            <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
              <span className="text-[9px] font-bold text-gray-400 mb-0.5 px-1">{m.sender_name}</span>
              <div
                className={`max-w-[85%] sm:max-w-[80%] p-3.5 rounded-2xl text-xs ${
                  isMe
                    ? 'bg-emerald-500 text-white rounded-br-none shadow-md shadow-emerald-500/10'
                    : 'bg-white border border-gray-100 text-gray-800 rounded-bl-none shadow-xs'
                }`}
              >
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
                )}
              </div>
              <span className="text-[9px] text-gray-300 mt-0.5 px-1">
                {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          );
        })}
      </div>

      {/* Input Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-3 z-30">
        <div className="max-w-xl mx-auto space-y-2">
          {/* Selected Files Preview Chips */}
          {selectedFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1 pb-1">
              {selectedFiles.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-100 px-2.5 py-1 rounded-xl font-bold">
                  <span className="truncate max-w-[120px]">{f.name}</span>
                  <button type="button" disabled={isSending} onClick={() => removeSelectedFile(i)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                    <FiX />
                  </button>
                </span>
              ))}
            </div>
          )}

          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input 
              type="file" 
              ref={fileInputRef} 
              multiple 
              accept="image/*" 
              disabled={isSending}
              onChange={handleFileChange} 
              className="hidden" 
            />
            <button
              type="button"
              disabled={isSending}
              onClick={() => fileInputRef.current?.click()}
              className="p-3 bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-gray-600 rounded-2xl transition cursor-pointer shrink-0"
              title="Attach photo"
            >
              <FiPaperclip className="text-base" />
            </button>

            <input
              type="text"
              placeholder={isSending ? "Sending message..." : "Type your reply..."}
              value={newMessage}
              disabled={isSending}
              onChange={(e) => setNewMessage(e.target.value)}
              className="flex-1 bg-gray-50 border border-gray-200/80 rounded-2xl px-4 py-3 text-xs font-medium focus:outline-none focus:border-emerald-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isSending || (!newMessage.trim() && selectedFiles.length === 0)}
              className="p-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-2xl transition cursor-pointer shrink-0 shadow-sm shadow-emerald-500/20 flex items-center justify-center"
            >
              {isSending ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <FiSend className="text-base" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
