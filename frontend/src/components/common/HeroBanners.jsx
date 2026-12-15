import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { BANNER_THEMES } from './bannerThemes';

const buttonClass =
  'inline-block bg-white text-gray-900 hover:bg-gray-100 text-[11px] font-bold px-4 py-2 rounded-xl shadow-sm transition active:scale-95';

/** One banner card. `preview` renders the button as plain text (used in the admin editor). */
export const BannerSlide = ({ banner, preview = false }) => {
  const theme = BANNER_THEMES[banner.theme] || BANNER_THEMES.emerald;
  const hasButton = Boolean(banner.button_text) && Boolean(banner.link);

  let button = null;
  if (hasButton) {
    if (preview) {
      button = <span className={buttonClass}>{banner.button_text}</span>;
    } else if (banner.link_external) {
      button = (
        <a href={banner.link} target="_blank" rel="noopener noreferrer" className={buttonClass}>
          {banner.button_text}
        </a>
      );
    } else {
      button = (
        <Link to={banner.link} className={buttonClass}>
          {banner.button_text}
        </Link>
      );
    }
  }

  return (
    <div className={`w-full bg-gradient-to-r ${theme.base} rounded-3xl relative overflow-hidden shadow-lg shadow-emerald-900/10`}>
      {banner.image && (
        <>
          <img
            src={banner.image}
            alt=""
            aria-hidden="true"
            loading="lazy"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className={`absolute inset-0 bg-gradient-to-r ${theme.overlay}`} />
        </>
      )}
      <div className="relative z-10 p-6 min-h-[8.5rem] flex flex-col justify-center text-white max-w-[85%] space-y-2">
        <div>
          {banner.badge_text && (
            <span className="bg-orange-500 text-[9px] font-black tracking-widest uppercase px-2 py-0.5 rounded-md">
              {banner.badge_text}
            </span>
          )}
          <h2 className="text-lg font-black mt-2 leading-tight">{banner.title}</h2>
        </div>
        {banner.subtitle && <p className={`text-[11px] ${theme.sub} font-medium leading-snug`}>{banner.subtitle}</p>}
        {button && <div className="pt-1">{button}</div>}
      </div>
    </div>
  );
};

/** Swipeable banner carousel (auto-advances, pauses on hover/touch, respects reduced-motion). */
export const HeroBanners = ({ banners, fallback = null, loading = false }) => {
  const activeBanners = Array.isArray(banners) ? banners.filter((b) => b && b.is_active !== false) : [];
  const list = activeBanners.length > 0 ? activeBanners : fallback ? [fallback] : [];
  const trackRef = useRef(null);
  const pausedRef = useRef(false);
  const [index, setIndex] = useState(0);

  const slideTo = useCallback((i) => {
    const el = trackRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  }, []);

  const count = list.length;
  useEffect(() => {
    if (count < 2) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setInterval(() => {
      const el = trackRef.current;
      if (!el || pausedRef.current) return;
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % count;
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
    }, 5000);
    return () => clearInterval(timer);
  }, [count]);

  if (loading && count === 0) {
    return <div className="mx-4 my-4 h-36 rounded-3xl bg-gray-200 animate-pulse" aria-busy="true" />;
  }
  if (count === 0) return null;

  const pause = () => { pausedRef.current = true; };
  const resume = () => { pausedRef.current = false; };

  return (
    <section
      className="p-4"
      aria-roledescription="carousel"
      aria-label="Offers"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
      onTouchStart={pause}
      onTouchEnd={() => setTimeout(resume, 4000)}
    >
      <div
        ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / (el.clientWidth || 1)));
        }}
        className="flex overflow-x-auto snap-x snap-mandatory scrollbar-none rounded-3xl"
      >
        {list.map((banner, i) => (
          <div
            key={banner.id}
            className="shrink-0 w-full snap-center"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
          >
            <BannerSlide banner={banner} />
          </div>
        ))}
      </div>

      {count > 1 && (
        <div className="flex justify-center gap-1.5 mt-2.5">
          {list.map((banner, i) => (
            <button
              key={banner.id}
              type="button"
              aria-label={`Go to banner ${i + 1}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => slideTo(i)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${i === index ? 'w-5 bg-emerald-500' : 'w-1.5 bg-gray-300 hover:bg-gray-400'}`}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export default HeroBanners;