import React, { useEffect, useRef, useState } from 'react';
import { FiMic, FiSearch, FiX } from 'react-icons/fi';
import { showInfo } from '../../context/PopupContext';

export const SearchBar = ({ onSearch, variant = 'default' }) => {
  const [query, setQuery] = useState('');
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup error
        }
      }
    };
  }, []);

  const updateQuery = (next) => {
    setQuery(next);
    onSearch?.(next);
  };

  const handleVoiceSearch = () => {
    const SpeechRecognition =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      showInfo('Voice search is not supported in this browser. Please type your search instead.', 'Voice Search');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          updateQuery(transcript);
        }
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const isPill = variant === 'pill';

  return (
    <div className="w-full">
      <div
        className={`relative flex items-center w-full overflow-hidden transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-400 ${
          isPill
            ? 'bg-white rounded-full shadow-[0_4px_14px_rgba(0,0,0,0.12)] border border-white/80'
            : 'bg-slate-100/90 hover:bg-slate-100 rounded-2xl focus-within:bg-white border border-slate-200/60 focus-within:border-emerald-300 shadow-inner'
        }`}
      >
        <FiSearch className={`absolute left-4 text-lg pointer-events-none ${isPill ? 'text-gray-600' : 'text-slate-500'}`} />
        <input
          type="text"
          value={query}
          placeholder={isListening ? 'Listening...' : 'Search for "milk", "vegetables", "atta"...'}
          className={`w-full pl-11 pr-20 bg-transparent outline-none text-xs sm:text-sm font-poppins text-gray-800 placeholder-gray-500 font-medium ${
            isPill ? 'py-3' : 'py-3.5 pl-12'
          }`}
          onChange={(e) => updateQuery(e.target.value)}
        />
        <div className="absolute right-2.5 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => updateQuery('')}
              aria-label="Clear search"
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
            >
              <FiX className="text-sm" />
            </button>
          )}
          <button
            type="button"
            onClick={handleVoiceSearch}
            aria-label={isListening ? 'Stop voice search' : 'Search by voice'}
            title={isListening ? 'Listening...' : 'Search by voice'}
            className={`p-2 rounded-full transition cursor-pointer ${
              isListening
                ? 'bg-emerald-600 text-white animate-pulse shadow-sm'
                : 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            <FiMic className="text-base" />
          </button>
        </div>
      </div>
    </div>
  );
};