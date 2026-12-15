import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiMessageSquare, FiClock, FiCheckCircle, FiImage } from 'react-icons/fi';
import api from '../services/api';

export default function MyTicketsPage() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTickets = async () => {
      try {
        const res = await api.get('/support/tickets/');
        setTickets(res.data || []);
      } catch (err) {
        console.error('Failed to load tickets:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTickets();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 pb-20 font-poppins">
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button 
            onClick={() => navigate(-1)} 
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition text-gray-700 cursor-pointer"
          >
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800">My Support Tickets</h1>
          <button
            onClick={() => navigate('/tickets/new')}
            className="text-xs font-extrabold text-emerald-600 hover:underline"
          >
            + New
          </button>
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 space-y-4">
        {loading ? (
          <div className="text-center py-12 text-xs font-bold text-gray-400">Loading tickets...</div>
        ) : tickets.length === 0 ? (
          <div className="bg-white p-8 rounded-3xl border border-gray-100 text-center text-xs text-gray-400 font-bold">
            No support tickets raised yet.
          </div>
        ) : (
          tickets.map((t) => (
            <div
              key={t.id}
              onClick={() => navigate(`/tickets/${t.id}`)}
              className="bg-white p-5 rounded-3xl border border-gray-100 shadow-xs hover:border-emerald-300 transition cursor-pointer space-y-3"
            >
              <div className="flex justify-between items-center">
                <span className="font-mono text-xs font-black text-gray-800">#{t.ticket_number}</span>
                <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase border ${
                  t.status === 'RESOLVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-amber-50 text-amber-700 border-amber-100'
                }`}>
                  {t.status}
                </span>
              </div>

              <div>
                <h3 className="text-xs font-bold text-gray-900">{t.title}</h3>
                <div className="flex items-center gap-2 mt-0.5">
                  <p className="text-[11px] text-gray-400">{t.issue_type}</p>
                  {t.attachments && t.attachments.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                      <FiImage className="text-xs" /> {t.attachments.length} Photo{t.attachments.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-between items-center text-[10px] text-gray-400 pt-2 border-t border-gray-50">
                <span className="flex items-center gap-1 font-medium">
                  <FiClock /> {new Date(t.created_at).toLocaleDateString('en-IN')}
                </span>
                <span className="flex items-center gap-1 text-emerald-600 font-bold">
                  <FiMessageSquare /> View Chat Log
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}