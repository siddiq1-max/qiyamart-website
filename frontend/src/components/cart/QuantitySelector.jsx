import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiPlus, FiMinus } from 'react-icons/fi';
import { useDispatch } from 'react-redux';
import { optimisticUpdateItem } from '../../redux/cartSlice';

export const QuantitySelector = ({ product, quantity }) => {
  const dispatch = useDispatch();

  const handleAdjust = (type) => {
    dispatch(optimisticUpdateItem({ product, type }));
    // Fire debounced background API sync here via standard middleware/thunk
  };

  return (
    <div className="flex items-center bg-emerald-500 text-white rounded-xl overflow-hidden h-9 px-2">
      <motion.button whileTap={{ scale: 0.8 }} onClick={() => handleAdjust('DOWN')} className="p-1">
        <FiMinus className="text-sm" />
      </motion.button>
      
      <div className="w-8 text-center font-poppins font-bold text-sm overflow-hidden relative">
        <AnimatePresence mode="popLayout">
          <motion.span
            key={quantity}
            initial={{ y: 15, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -15, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className="block"
          >
            {quantity}
          </motion.span>
        </AnimatePresence>
      </div>

      <motion.button whileTap={{ scale: 0.8 }} onClick={() => handleAdjust('UP')} className="p-1">
        <FiPlus className="text-sm" />
      </motion.button>
    </div>
  );
};