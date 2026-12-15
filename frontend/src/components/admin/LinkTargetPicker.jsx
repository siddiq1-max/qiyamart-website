import React, { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { LINK_TYPES, PAGE_OPTIONS } from './linkTarget';

const field = 'w-full border border-gray-200 p-3 bg-white rounded-xl text-xs outline-none focus:border-emerald-500 transition font-medium';
const label = 'block text-[10px] font-bold text-gray-400 uppercase mb-1';

/**
 * "When tapped, open..." chooser: category / product / app page / web address.
 * `categories` is the flat list from /catalog/categories/?level=all.
 */
export default function LinkTargetPicker({ value, onChange, categories, heading = 'When tapped, open' }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);

  const mains = useMemo(() => categories.filter((c) => !c.parent), [categories]);
  const subsOf = (id) => categories.filter((c) => c.parent === id);

  const text = query.trim();
  useEffect(() => {
    if (text.length < 2) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      api
        .get('/catalog/products/', { params: { search: text, limit: 8 } })
        .then((res) => alive && setResults(res.data?.results || []))
        .catch(() => alive && setResults([]));
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [text]);
  const shown = text.length >= 2 ? results : [];

  return (
    <div className="space-y-3 p-3 rounded-2xl bg-gray-50 border border-gray-100">
      <div>
        <label className={label}>{heading}</label>
        <select value={value.link_type} onChange={(e) => onChange({ link_type: e.target.value })} className={field}>
          {LINK_TYPES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </div>

      {value.link_type === 'CATEGORY' && (
        <div>
          <label className={label}>Category or subcategory</label>
          <select value={value.category} onChange={(e) => onChange({ category: e.target.value })} className={field}>
            <option value="">-- Choose --</option>
            {mains.map((main) => (
              <optgroup key={main.id} label={main.name}>
                <option value={main.id}>{main.name} (whole category)</option>
                {subsOf(main.id).map((sub) => <option key={sub.id} value={sub.id}>{main.name} › {sub.name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      )}

      {value.link_type === 'PRODUCT' && (
        <div>
          <label className={label}>Product</label>
          {value.product && <p className="mb-1.5 text-xs font-bold text-emerald-700">Selected: {value.productName || 'product'}</p>}
          <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products by name..." className={field} />
          {shown.length > 0 && (
            <ul className="mt-1.5 max-h-40 overflow-y-auto border border-gray-100 rounded-xl bg-white divide-y divide-gray-50">
              {shown.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => { onChange({ product: p.id, productName: p.name, productSlug: p.slug }); setQuery(''); }}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-emerald-50 cursor-pointer">{p.name}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {value.link_type === 'PAGE' && (
        <div className="space-y-2">
          <label className={label}>App page</label>
          <select value={value.pageChoice} onChange={(e) => onChange({ pageChoice: e.target.value })} className={field}>
            {PAGE_OPTIONS.map(([path, t]) => <option key={path} value={path}>{t} ({path})</option>)}
            <option value="custom">Other path...</option>
          </select>
          {value.pageChoice === 'custom' && (
            <input type="text" value={value.link_value} onChange={(e) => onChange({ link_value: e.target.value })} placeholder="/shop?category=dairy" className={field} />
          )}
        </div>
      )}

      {value.link_type === 'URL' && (
        <div>
          <label className={label}>Web address</label>
          <input type="url" value={value.link_value} onChange={(e) => onChange({ link_value: e.target.value })} placeholder="https://example.com/offer" className={field} />
        </div>
      )}
    </div>
  );
}