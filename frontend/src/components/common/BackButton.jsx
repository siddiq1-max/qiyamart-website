import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';

/**
 * Reusable BackButton component with smooth navigation fallback.
 * 
 * @param {Object} props
 * @param {string} [props.fallbackPath='/'] Path to navigate if history state isn't available
 * @param {string} [props.label] Optional label to render beside the arrow
 * @param {string} [props.className] Additional CSS styling
 * @param {Function} [props.onClick] Optional override click handler
 */
export const BackButton = ({
  fallbackPath = '/',
  label,
  className = '',
  onClick,
}) => {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onClick) {
      onClick();
      return;
    }

    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate(fallbackPath);
    }
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      className={`p-2.5 rounded-2xl bg-white border border-gray-100 text-gray-700 hover:bg-gray-50 transition cursor-pointer flex items-center gap-2 shadow-xs shrink-0 ${className}`}
      aria-label="Go Back"
    >
      <FiArrowLeft className="text-base text-gray-700" />
      {label && <span className="text-xs font-bold text-gray-800">{label}</span>}
    </button>
  );
};

export default BackButton;
