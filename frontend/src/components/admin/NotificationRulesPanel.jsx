import React, { useEffect, useState } from 'react';
import { FiAlertTriangle, FiBell, FiMessageCircle, FiSmartphone } from 'react-icons/fi';
import api from '../../services/api';

const errorText = (err) => {
  const d = err?.response?.data;
  if (!d) return 'Could not save. Please try again.';
  if (d.detail) return d.detail;
  return Object.values(d).flat()[0] || 'Could not save. Please try again.';
};

function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${checked ? 'bg-emerald-500' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}

const CHANNELS = [
  ['in_app_enabled', 'In-app', FiBell],
  ['push_enabled', 'Push', FiSmartphone],
  ['whatsapp_enabled', 'WhatsApp', FiMessageCircle],
];

/** Master switches + one on/off row per automatic message. Every change is saved immediately. */
export default function NotificationRulesPanel() {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let alive = true;
    api
      .get('/notifications/admin/settings/')
      .then((res) => { if (alive) { setData(res.data); setLoadError(''); } })
      .catch(() => alive && setLoadError('Failed to load notification settings.'));
    return () => { alive = false; };
  }, [reloadKey]);

  const flash = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(''), 3500);
  };

  const setChannel = async (field, value) => {
    const previous = data.channels;
    setData({ ...data, channels: { ...previous, [field]: value } });   // optimistic
    setSaving(field);
    try {
      await api.patch('/notifications/admin/channels/', { [field]: value });
      flash(`${field === 'push_enabled' ? 'Push notifications' : 'WhatsApp messages'} ${value ? 'turned on' : 'turned off'} for everyone.`);
    } catch (err) {
      setData((cur) => ({ ...cur, channels: previous }));
      alert(errorText(err));
    } finally {
      setSaving('');
    }
  };

  const setRule = async (rule, field, value) => {
    const patch = (cur, v) => ({
      ...cur,
      groups: cur.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (r.key === rule.key ? { ...r, [field]: v } : r)) })),
    });
    setData((cur) => patch(cur, value));   // optimistic
    setSaving(`${rule.key}:${field}`);
    try {
      await api.patch(`/notifications/admin/rules/${rule.key}/`, { [field]: value });
    } catch (err) {
      setData((cur) => patch(cur, !value));
      alert(errorText(err));
    } finally {
      setSaving('');
    }
  };

  if (loadError) {
    return (
      <div className="p-4 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium">
        {loadError} <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-bold underline cursor-pointer">Retry</button>
      </div>
    );
  }
  if (!data) return <div className="py-10 text-center text-xs font-bold text-gray-400">Loading...</div>;

  const { channels } = data;
  const channelOff = { push_enabled: !channels.push_enabled, whatsapp_enabled: !channels.whatsapp_enabled };

  return (
    <div className="space-y-5">
      {notice && <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs rounded-xl font-bold">{notice}</div>}

      {/* Master switches */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[
          ['push_enabled', 'Push notifications', 'Alerts on phones and browsers.', FiSmartphone, data.firebase_configured,
            'Firebase is not configured on the server, so push messages cannot be delivered yet.'],
          ['whatsapp_enabled', 'WhatsApp messages', 'Order and wallet messages to phone numbers.', FiMessageCircle, data.whatsapp_configured,
            'WhatsApp credentials are missing on the server, so messages are only logged (test mode).'],
        ].map(([field, title, text, Icon, configured, warning]) => (
          <div key={field} className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><Icon /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-gray-900">{title}</p>
                <p className="text-[11px] text-gray-400">{text}</p>
              </div>
              <Switch checked={channels[field]} disabled={saving === field} label={`${title} for everyone`} onChange={(v) => setChannel(field, v)} />
            </div>
            {!channels[field] && <p className="mt-2 text-[11px] font-bold text-amber-600">Switched off for every message below.</p>}
            {!configured && (
              <p className="mt-2 text-[11px] font-semibold text-amber-700 flex items-start gap-1.5"><FiAlertTriangle className="mt-0.5 shrink-0" /> {warning}</p>
            )}
          </div>
        ))}
      </div>

      <p className="text-[11px] text-gray-400 font-medium">
        Choose which automatic messages are sent, and how. <b>In-app</b> is the list under the bell, <b>Push</b> is the phone/browser alert, and <b>WhatsApp</b> is a message to the phone number.
        Changes apply immediately.
      </p>

      {data.groups.map((group) => (
        <section key={group.audience} className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
          <header className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center">
            <h3 className="text-xs font-black uppercase tracking-wider text-gray-500 flex-1">{group.label}</h3>
            <div className="hidden sm:flex items-center gap-4 pr-1">
              {CHANNELS.map(([, name]) => (
                <span key={name} className="w-11 text-center text-[10px] font-black uppercase text-gray-400">{name}</span>
              ))}
            </div>
          </header>
          <ul className="divide-y divide-gray-50">
            {group.rules.map((rule) => (
              <li key={rule.key} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-gray-800">{rule.label}</p>
                  <p className="text-[11px] text-gray-400 leading-snug">{rule.description}</p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  {CHANNELS.map(([field, name]) => {
                    const unavailable = field === 'whatsapp_enabled' && !rule.whatsapp_available;
                    const masterOff = channelOff[field];
                    return (
                      <div key={field} className="flex flex-col items-center gap-1 w-11">
                        <span className="sm:hidden text-[9px] font-black uppercase text-gray-400">{name}</span>
                        {unavailable ? (
                          <span className="h-6 flex items-center text-[10px] text-gray-300 font-bold" title="This message is not sent over WhatsApp">—</span>
                        ) : (
                          <div className={masterOff ? 'opacity-50' : ''}>
                            <Switch
                              checked={rule[field]}
                              disabled={saving === `${rule.key}:${field}`}
                              label={`${rule.label}: ${name}`}
                              onChange={(v) => setRule(rule, field, v)}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}