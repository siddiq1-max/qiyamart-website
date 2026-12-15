import React, { useEffect, useState } from 'react';
import { FiBell, FiSend, FiCheckCircle, FiAlertTriangle, FiEdit3 } from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';
import LinkTargetPicker from './LinkTargetPicker';
import { EMPTY_TARGET, describeTarget, targetPayload } from './linkTarget';

const field = 'w-full border border-gray-200 p-3 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 transition font-medium';
const label = 'block text-[10px] font-bold text-gray-400 uppercase mb-1';

const AUDIENCE_LABEL = { ALL_CUSTOMERS: 'All customers', SELECTED: 'Selected customers', TEST: 'Test (admin only)' };
const PUSH_STATUS_TEXT = {
  sent: '',
  skipped: 'Push was not requested - customers will see it in the app under the bell.',
  push_switched_off: 'Push notifications are switched off in "Automatic alerts", so it was saved in-app only.',
  firebase_not_configured: 'Firebase is not configured on the server, so no push could be sent. It was saved in-app only.',
};

const errorText = (err) => {
  const d = err?.response?.data;
  if (!d) return 'Could not send. Please try again.';
  if (typeof d === 'string') return d.length < 300 ? d : 'Could not send. Please try again.';
  if (d.detail) return d.detail;
  return Object.entries(d).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v[0] : v}`).join('\n');
};

export default function SendNotificationPanel() {
  const [form, setForm] = useState({ title: '', message: '', audience: 'ALL_CUSTOMERS', phones: '', send_push: true });
  const [target, setTarget] = useState(EMPTY_TARGET);
  const [categories, setCategories] = useState([]);
  const [counts, setCounts] = useState(null);
  const [phoneCheck, setPhoneCheck] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyKey, setHistoryKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    let alive = true;
    api.get('/catalog/categories/', { params: { level: 'all' } })
      .then((res) => alive && setCategories(Array.isArray(res.data) ? res.data : res.data.results || []))
      .catch(() => {});
    api.get('/notifications/admin/audience/').then((res) => alive && setCounts(res.data)).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    api.get('/notifications/admin/send/').then((res) => alive && setHistory(res.data || [])).catch(() => {});
    return () => { alive = false; };
  }, [historyKey]);

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const setTargetPart = (patch) => setTarget((prev) => ({ ...prev, ...patch }));
  const destination = describeTarget(target, categories);

  const checkNumbers = async () => {
    setPhoneCheck(null);
    try {
      const res = await api.get('/notifications/admin/audience/', { params: { phones: form.phones } });
      setPhoneCheck(res.data);
    } catch (err) {
      setError(errorText(err));
    }
  };

  // NEW: Handler to load a history item into the left-side form for editing/re-sending
  const handleLoadIntoForm = (h) => {
    setForm({
      title: h.title || '',
      message: h.message || '',
      audience: h.audience || 'ALL_CUSTOMERS',
      phones: h.phones || '',
      send_push: h.send_push ?? true,
    });
    // If the history item has a target link stored, parse or fall back to custom route behavior
    if (h.link) {
      setTarget({ type: 'url', url: h.link });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const send = async (audience) => {
    setError('');
    setResult(null);
    if (!form.title.trim() || !form.message.trim()) { setError('Please write a title and a message.'); return; }
    if (audience === 'SELECTED' && !form.phones.trim()) { setError('Enter at least one phone number.'); return; }

    if (audience === 'ALL_CUSTOMERS') {
      const n = counts?.customers;
      const confirmed = await showConfirm({
        title: 'Broadcast Notification?',
        message: `Send "${form.title.trim()}" to ${n ?? 'all'} customer${n === 1 ? '' : 's'}${form.send_push && counts ? ` (${counts.customers_with_devices} have push enabled)` : ''}? This cannot be undone.`,
        confirmText: 'Send Broadcast',
        cancelText: 'Cancel',
      });
      if (!confirmed) return;
    }

    setSending(true);
    try {
      const res = await api.post('/notifications/admin/send/', {
        title: form.title.trim(),
        message: form.message.trim(),
        audience,
        phones: audience === 'SELECTED' ? form.phones : '',
        send_push: form.send_push,
        ...targetPayload(target),
      });
      setResult(res.data);
      setHistoryKey((k) => k + 1);
      if (audience !== 'TEST') setForm((prev) => ({ ...prev, title: '', message: '' }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSending(false);
    }
  };

  const noPush = !form.send_push;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
      <form onSubmit={(e) => { e.preventDefault(); send(form.audience); }} className="lg:col-span-3 bg-white rounded-2xl border border-gray-100 shadow-xs p-4 sm:p-5 space-y-4">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 flex items-center gap-2">
          <FiSend className="text-emerald-500" /> New notification
        </h3>

        {error && <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium whitespace-pre-line">{error}</div>}

        {result && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl space-y-1">
            <p className="font-black flex items-center gap-1.5"><FiCheckCircle /> Sent to {result.recipients_count} customer{result.recipients_count === 1 ? '' : 's'}</p>
            {result.push_status === 'sent' ? (
              <p>Push delivered to {result.push_sent} of {result.devices_count} device{result.devices_count === 1 ? '' : 's'}{result.push_failed ? ` (${result.push_failed} failed)` : ''}.</p>
            ) : (
              <p className="text-amber-700 font-semibold flex items-start gap-1.5"><FiAlertTriangle className="mt-0.5 shrink-0" /> {PUSH_STATUS_TEXT[result.push_status]}</p>
            )}
            {result.unmatched_phones?.length > 0 && <p className="text-amber-700">Not customers: {result.unmatched_phones.join(', ')}</p>}
            <p>It is also in each customer’s notification list. Tapping it opens: <code className="font-bold">{result.link}</code></p>
          </div>
        )}

        <div>
          <label className={label}>Title</label>
          <input type="text" maxLength={160} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Weekend sale on dairy!" className={field} />
        </div>
        <div>
          <label className={label}>Message <span className="normal-case font-medium">({form.message.length}/500)</span></label>
          <textarea rows={3} maxLength={500} value={form.message} onChange={(e) => set({ message: e.target.value })} placeholder="Get 20% off milk, curd and paneer until Sunday." className={field} />
        </div>

        <LinkTargetPicker value={target} onChange={setTargetPart} categories={categories} />

        <div className="space-y-2">
          <span className={label}>Send to</span>
          <label className="flex items-start gap-2 text-xs font-bold text-gray-700 cursor-pointer">
            <input type="radio" name="audience" checked={form.audience === 'ALL_CUSTOMERS'} onChange={() => set({ audience: 'ALL_CUSTOMERS' })} className="accent-emerald-500 mt-0.5" />
            <span>
              All customers
              {counts && <span className="block text-[11px] font-medium text-gray-400">{counts.customers} customers · {counts.customers_with_devices} with push notifications turned on</span>}
            </span>
          </label>
          <label className="flex items-start gap-2 text-xs font-bold text-gray-700 cursor-pointer">
            <input type="radio" name="audience" checked={form.audience === 'SELECTED'} onChange={() => set({ audience: 'SELECTED' })} className="accent-emerald-500 mt-0.5" />
            <span>Specific customers (by phone number)</span>
          </label>
          {form.audience === 'SELECTED' && (
            <div className="pl-6 space-y-2">
              <textarea rows={3} value={form.phones} onChange={(e) => { set({ phones: e.target.value }); setPhoneCheck(null); }}
                placeholder="One per line, or separated by commas" className={field} />
              <button type="button" onClick={checkNumbers} className="text-[11px] font-bold text-emerald-600 hover:underline cursor-pointer">Check numbers</button>
              {phoneCheck && (
                <p className="text-[11px] text-gray-500">
                  <b>{phoneCheck.matched}</b> customer{phoneCheck.matched === 1 ? '' : 's'} found ({phoneCheck.with_devices} with push on).
                  {phoneCheck.unmatched_phones.length > 0 && <span className="text-amber-700"> Not found: {phoneCheck.unmatched_phones.join(', ')}</span>}
                </p>
              )}
            </div>
          )}
        </div>

        <label className="flex items-start gap-2 text-xs font-bold text-gray-700 cursor-pointer">
          <input type="checkbox" checked={form.send_push} onChange={(e) => set({ send_push: e.target.checked })} className="accent-emerald-500 w-4 h-4 mt-0.5" />
          <span>
            Also send as a push notification
            <span className="block text-[11px] font-medium text-gray-400">It is always saved in the customer’s notification list. Turn this off to skip the phone/browser alert.</span>
          </span>
        </label>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button type="submit" disabled={sending}
            className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-500/20 disabled:opacity-50 cursor-pointer">
            {sending ? 'Sending...' : form.audience === 'ALL_CUSTOMERS' ? 'Send to all customers' : 'Send to these customers'}
          </button>
          <button type="button" disabled={sending} onClick={() => send('TEST')}
            className="py-3 px-5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer">
            Send a test to me
          </button>
        </div>
      </form>

      <div className="lg:col-span-2 space-y-5">
        {/* Preview */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-4 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-400">Preview</h3>
          <div className="flex items-start gap-3 rounded-2xl bg-gray-100 p-3.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0"><FiBell /></span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-gray-400 uppercase">Qiyam Mart · now</p>
              <p className="text-xs font-black text-gray-900 break-words">{form.title || 'Your title'}</p>
              <p className="text-[11px] text-gray-600 leading-snug break-words">{form.message || 'Your message appears here.'}</p>
            </div>
          </div>
          <p className="text-[11px] text-gray-500">
            When tapped it opens: <code className="font-bold text-gray-700 break-all">{destination || 'choose a destination above'}</code>
          </p>
          {noPush && <p className="text-[11px] font-semibold text-amber-600">Push is off - this will only appear in the notification list.</p>}
        </div>

        {/* History */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 mb-3">Sent so far</h3>
          {history.length === 0 ? (
            <p className="text-xs text-gray-400 font-medium">Nothing sent yet.</p>
          ) : (
            <ul className="divide-y divide-gray-50 max-h-96 overflow-y-auto">
              {history.map((h) => (
                <li 
                  key={h.id} 
                  onClick={() => handleLoadIntoForm(h)}
                  className="py-3 space-y-0.5 cursor-pointer hover:bg-emerald-50/50 p-2 rounded-xl transition group"
                  title="Click to edit and re-send"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-gray-800 group-hover:text-emerald-700">{h.title}</p>
                    <span className="text-[10px] font-bold text-emerald-600 opacity-0 group-hover:opacity-100 transition flex items-center gap-1">
                      <FiEdit3 /> Edit & Resend
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 line-clamp-2">{h.message}</p>
                  <p className="text-[10px] text-gray-400">
                    {new Date(h.created_at).toLocaleString()} · {AUDIENCE_LABEL[h.audience] || h.audience} · {h.recipients_count} customers
                    {h.send_push ? ` · push ${h.push_sent}/${h.devices_count}` : ' · in-app only'}
                  </p>
                  {h.link && <p className="text-[10px] text-emerald-600 font-semibold break-all">Opens {h.link}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}