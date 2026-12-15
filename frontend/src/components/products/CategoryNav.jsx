import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

/** Round-cornered image box with a lettered fallback, shared by tiles and the subcategory rail. */
const CategoryImage = ({ src, name, className = '' }) =>
  src ? (
    <img src={src} alt={name} loading="lazy" className={`w-full h-full object-contain ${className}`} />
  ) : (
    <span className="text-lg sm:text-xl font-black text-emerald-600/70 uppercase select-none">{name?.charAt(0)}</span>
  );

const HeroForYouIcon = () => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 drop-shadow-[0_4px_8px_rgba(0,0,0,0.2)]" fill="none" aria-hidden="true">
    <path d="M17 17v-3a7 7 0 0 1 14 0v3" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
    <rect x="10" y="16" width="28" height="24" rx="7" fill="#ffffff" fillOpacity="0.96" />
    <path d="M19.5 26.5c1.2 2 2.8 3 4.5 3s3.3-1 4.5-3" stroke="#059669" strokeWidth="2.8" strokeLinecap="round" />
  </svg>
);

const HeroDealsIcon = () => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 drop-shadow-[0_4px_8px_rgba(0,0,0,0.2)]" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="16" fill="#fde047" />
    <path d="M18 30L30 18" stroke="#065f46" strokeWidth="3.2" strokeLinecap="round" />
    <circle cx="19" cy="19" r="2.6" fill="#065f46" />
    <circle cx="29" cy="29" r="2.6" fill="#065f46" />
  </svg>
);

const HERO_DEPARTMENTS = [
  { key: 'for-you', name: 'For You', type: 'home' },
  { key: 'deals', name: 'Deals', type: 'deals' },
  { key: 'fresh', name: 'Fresh', slug: 'vegetables', fallbackSlugs: ['fruits'] },
  { key: 'grocery', name: 'Grocery', slug: 'rice-atta-flours', fallbackSlugs: ['dal-pulses-grains', 'oil-ghee'] },
  { key: 'dairy', name: 'Dairy', slug: 'dairy-eggs', fallbackSlugs: ['bakery-food'] },
  { key: 'snacks', name: 'Snacks', slug: 'chips-snacks', fallbackSlugs: ['biscuits', 'chocolates-sweets'] },
  { key: 'drinks', name: 'Drinks', slug: 'beverages', fallbackSlugs: ['tea-powder-coffee-powder-others'] },
  { key: 'home-care', name: 'Home Care', slug: 'cleaning-laundry', fallbackSlugs: ['househol-cleaning'] },
  { key: 'personal', name: 'Personal', slug: 'bath-body', fallbackSlugs: ['skin-grooming', 'hair-care'] },
];

/**
 * Flipkart-style horizontal department shortcut strip rendered inside the top emerald hero block,
 * distinct from Bestsellers tabs below (For You, Deals, Fresh, Grocery, Dairy, Snacks, etc.).
 */
export const HeroCategoryStrip = ({ categories = [], loading = false }) => {
  const navigate = useNavigate();
  const [activeKey, setActiveKey] = useState('for-you');

  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

  const items = HERO_DEPARTMENTS.map((dept) => {
    if (dept.type === 'home' || dept.type === 'deals') {
      return dept;
    }
    const matched =
      categoryBySlug.get(dept.slug) ||
      (dept.fallbackSlugs || []).map((s) => categoryBySlug.get(s)).find(Boolean);
    return {
      ...dept,
      icon: matched?.icon || null,
      targetSlug: matched?.slug || dept.slug,
    };
  }).filter((dept) => dept.type || categoryBySlug.size === 0 || dept.icon || categoryBySlug.has(dept.targetSlug));

  const handleSelect = (item) => {
    setActiveKey(item.key);
    if (item.type === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (item.type === 'deals') {
      const el = document.getElementById('deal-zone');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        navigate('/shop');
      }
      return;
    }
    navigate(`/shop?category=${encodeURIComponent(item.targetSlug || item.slug)}`);
  };

  if (loading && categories.length === 0) {
    return (
      <div className="flex gap-3 px-4 pt-2 pb-4 overflow-hidden" aria-busy="true">
        {[...Array(5)].map((_, idx) => (
          <div key={idx} className="shrink-0 w-[72px] flex flex-col items-center gap-1.5">
            <div className="w-14 h-12 rounded-2xl bg-white/20 animate-pulse" />
            <div className="h-2.5 w-12 rounded bg-white/25 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="relative pt-2">
      <div className="flex items-stretch gap-2.5 sm:gap-4 overflow-x-auto scrollbar-none px-3 snap-x snap-mandatory relative z-10">
        {items.map((cat) => {
          const isActive = activeKey === cat.key;

          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => handleSelect(cat)}
              aria-current={isActive ? 'true' : undefined}
              className="group relative shrink-0 snap-start flex flex-col items-center justify-between w-[72px] sm:w-[82px] pb-2 cursor-pointer select-none focus:outline-none"
            >
              <div className="flex flex-col items-center w-full">
                <div
                  className={`w-[62px] h-[50px] sm:w-[68px] sm:h-[54px] rounded-2xl flex items-center justify-center p-1.5 transition-all duration-200 ${
                    isActive
                      ? 'bg-radial from-white/40 via-white/20 to-transparent scale-105'
                      : 'bg-emerald-950/20 group-hover:bg-emerald-950/30 group-active:scale-95'
                  }`}
                >
                  {cat.type === 'home' ? (
                    <HeroForYouIcon />
                  ) : cat.type === 'deals' ? (
                    <HeroDealsIcon />
                  ) : cat.icon ? (
                    <img
                      src={cat.icon}
                      alt={cat.name}
                      loading="lazy"
                      className="w-full h-full object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.2)]"
                    />
                  ) : (
                    <span className="text-base font-black text-white uppercase">{cat.name?.charAt(0)}</span>
                  )}
                </div>

                <span
                  className={`mt-1 text-[11px] leading-tight text-center truncate w-full px-0.5 ${
                    isActive ? 'font-extrabold text-white' : 'font-semibold text-emerald-50/95'
                  }`}
                >
                  {cat.name}
                </span>
              </div>

              <span
                className={`mt-1.5 h-[3.5px] rounded-full transition-all duration-200 ${
                  isActive ? 'w-14 bg-white shadow-[0_0_8px_rgba(255,255,255,0.75)]' : 'w-0 bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Subtle wavy divider behind the bottom indicator */}
      <svg
        viewBox="0 0 390 10"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="w-full h-2.5 -mt-3 pointer-events-none opacity-35"
      >
        <path
          d="M0 5 Q 16 1, 32 5 T 65 5 T 98 5 T 130 5 T 162 5 T 195 5 T 228 5 T 260 5 T 292 5 T 325 5 T 358 5 T 390 5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.6"
        />
      </svg>
    </div>
  );
};

/**
 * One main-category tile (image + name). Clicking opens that category's page,
 * where the subcategories are listed on the left and products on the right.
 */
export const CategoryTile = ({ category }) => (
  <Link
    to={`/shop?category=${encodeURIComponent(category.slug)}`}
    className="group flex flex-col items-center text-center min-w-0"
  >
    <div className="w-full aspect-square rounded-2xl bg-emerald-50/70 border border-emerald-100/60 p-2 flex items-center justify-center overflow-hidden transition group-hover:shadow-md group-hover:bg-emerald-50 group-active:scale-95">
      <CategoryImage src={category.icon} name={category.name} />
    </div>
    <span className="mt-1.5 text-[11px] sm:text-xs font-semibold text-gray-700 leading-tight line-clamp-2">
      {category.name}
    </span>
  </Link>
);

export const CategoryTileGrid = ({ categories }) => (
  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-x-3 gap-y-4">
    {categories.map((cat) => (
      <CategoryTile key={cat.id} category={cat} />
    ))}
  </div>
);

export const CategoryTileSkeleton = ({ count = 10 }) => (
  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-x-3 gap-y-4" aria-busy="true">
    {[...Array(count)].map((_, i) => (
      <div key={i} className="space-y-1.5">
        <div className="w-full aspect-square rounded-2xl bg-gray-200 animate-pulse" />
        <div className="h-2.5 w-3/4 mx-auto rounded bg-gray-200 animate-pulse" />
      </div>
    ))}
  </div>
);

/**
 * Left-hand rail of subcategories (Blinkit style): image above the name, the selected one
 * highlighted with a green bar. The first entry ("All") shows every product of the main category.
 */
export const SubcategoryRail = ({ category, subcategories, selected = 'ALL', onSelect }) => {
  const item = (key, name, icon, active, onClick) => (
    <button
      key={key}
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={`relative w-full flex flex-col items-center gap-1 px-1 py-2.5 transition cursor-pointer ${
        active ? 'bg-emerald-50' : 'hover:bg-gray-50'
      }`}
    >
      <span
        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center overflow-hidden p-1 border ${
          active ? 'bg-white border-emerald-300' : 'bg-gray-50 border-gray-100'
        }`}
      >
        <CategoryImage src={icon} name={name} />
      </span>
      <span className={`text-[10px] sm:text-[11px] leading-tight text-center line-clamp-2 ${active ? 'font-bold text-emerald-700' : 'font-medium text-gray-500'}`}>
        {name}
      </span>
      {active && <span className="absolute right-0 top-2 bottom-2 w-1 rounded-l bg-emerald-500" />}
    </button>
  );

  return (
    <nav
      aria-label={`${category.name} subcategories`}
      className="w-[78px] sm:w-24 shrink-0 bg-white border-r border-gray-100 overflow-y-auto scrollbar-none sticky top-0 self-start max-h-screen"
    >
      {item('ALL', 'All', category.icon, selected === 'ALL', () => onSelect('ALL'))}
      {subcategories.map((sub) => item(sub.id, sub.name, sub.icon, selected === sub.slug, () => onSelect(sub.slug)))}
    </nav>
  );
};