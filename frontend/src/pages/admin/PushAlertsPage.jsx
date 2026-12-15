import React, { useState } from 'react';
import { FiSliders, FiSend } from 'react-icons/fi';
import NotificationRulesPanel from '../../components/admin/NotificationRulesPanel';
import SendNotificationPanel from '../../components/admin/SendNotificationPanel';

const TABS = [
  ['rules', 'Automatic alerts', FiSliders],
  ['send', 'Send a notification', FiSend],
];

export default function PushAlertsPage() {
  const [tab, setTab] = useState('rules');

  return (
    <div className="font-poppins space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">Push Alerts</h1>
        <p className="text-[11px] sm:text-xs text-gray-400 font-medium mt-0.5">
          Choose which automatic messages are sent, or write your own notification and decide where it opens when a customer taps it.
        </p>
      </div>

      <div className="flex gap-2 border-b border-gray-100 pb-2 overflow-x-auto" role="tablist">
        {TABS.map(([key, text, Icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${tab === key ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' : 'bg-white text-gray-600 border border-gray-100 hover:bg-gray-50'}`}
          >
            <Icon /> {text}
          </button>
        ))}
      </div>

      {tab === 'rules' ? <NotificationRulesPanel /> : <SendNotificationPanel />}
    </div>
  );
}