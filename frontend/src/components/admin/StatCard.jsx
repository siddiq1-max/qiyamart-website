import React from 'react';
import { motion } from 'framer-motion';
import { FiTrendingUp } from 'react-icons/fi';

const StatCard = ({ title, value, icon: Icon, trend, isAlert }) => (
  <motion.div 
    whileHover={{ y: -3 }}
    className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm transition-all"
  >
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{title}</p>
        <h3 className={`text-2xl font-black ${isAlert ? 'text-rose-600' : 'text-gray-800'}`}>
          {value}
        </h3>
        {trend && (
          <p className="text-xs font-bold text-emerald-500 mt-2 flex items-center gap-1">
            <FiTrendingUp /> {trend} this week
          </p>
        )}
      </div>
      <div className={`p-3.5 rounded-xl ${isAlert ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-500'}`}>
        <Icon className="text-xl" />
      </div>
    </div>
  </motion.div>
);

export default StatCard;