import React, { useState, useEffect, useMemo } from 'react';
import { FiPlus, FiEdit2, FiTrash2, FiX, FiArrowUp, FiArrowDown, FiImage, FiAlertTriangle } from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';
import { BannerSlide } from '../common/HeroBanners';
import { BANNER_THEMES } from '../common/bannerThemes';

const PAGE_OPTIONS = [
  ['/shop', 'All categories'],
  ['/orders', 'My orders'],
  ['/wishlist', 'Wishlist'],
  ['/wallet', 'Wallet'],
  ['/addresses', 'Saved addresses'],
  ['/support', 'Help & support'],
  ['/profile', 'Profile'],
];
const LINK_TYPES = [
  ['NONE', 'No button'],
  ['CATEGORY', 'Open a category / subcategory'],
  ['PRODUCT', 'Open a product'],
  ['PAGE', 'Open an app page'],
  ['URL', 'Open a web address'],
];
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const EMPTY_FORM = {
  badge_text: '', title: '', subtitle: '', theme: 'emerald',
  button_text: '', link_type: 'NONE', category: '', product: '', productName: '',
  pageChoice: '/shop', link_value: '', is_active: true,
  imageFile: null, imagePreview: '', imageUrl: '', removeImage: false,
};

const errorMessage = (data) => {
  if (!data) return 'Something went wrong. Please try again.';
  if (typeof data === 'string') return data.length < 300 ? data : 'Something went wrong. Please try again.';
  if (data.detail) return data.detail;
  return Object.entries(data)
    .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v[0] : v}`)
    .join('\n');
};

const describeLink = (b) => {
  switch (b.link_type) {
    case 'CATEGORY': return `Opens category: ${b.category_name || '(deleted)'}`;
    case 'PRODUCT': return `Opens product: ${b.product_name || '(deleted)'}`;
    case 'PAGE': return `Opens page: ${b.link_value}`;
    case 'URL': return `Opens: ${b.link_value}`;
    default: return 'No button';
  }
};

const Thumb = ({ banner }) => {
  const theme = BANNER_THEMES[banner.theme] || BANNER_THEMES.emerald;
  return (
    <div className={`relative w-28 sm:w-36 h-16 sm:h-20 shrink-0 rounded-xl overflow-hidden bg-gradient-to-r ${theme.base}`}>
      {banner.image && (
        <>
          <img src={banner.image} alt="" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          <div className={`absolute inset-0 bg-gradient-to-r ${theme.overlay}`} />
        </>
      )}
      <span className="relative z-10 block p-2 text-[9px] sm:text-[10px] font-black text-white leading-tight line-clamp-3">{banner.title}</span>
    </div>
  );
};

export default function BannerManager() {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [categories, setCategories] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [urlInput, setUrlInput] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState([]);

  // Banners (admins receive inactive ones too) and the categories used by the button picker
  useEffect(() => {
    let alive = true;
    api
      .get('/adminpanel/banners/?all=true')
      .then((res) => {
        if (!alive) return;
        setBanners(Array.isArray(res.data) ? res.data : res.data.results || []);
        setLoadError('');
      })
      .catch(() => alive && setLoadError('Failed to load banners.'))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [reloadKey]);

  useEffect(() => {
    let alive = true;
    api
      .get('/catalog/categories/', { params: { level: 'all' } })
      .then((res) => alive && setCategories(Array.isArray(res.data) ? res.data : res.data.results || []))
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Product picker (debounced server search)
  const query = productQuery.trim();
  useEffect(() => {
    if (query.length < 2) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      api
        .get('/catalog/products/', { params: { search: query, limit: 8 } })
        .then((res) => alive && setProductResults(res.data?.results || []))
        .catch(() => alive && setProductResults([]));
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);
  const shownProducts = query.length >= 2 ? productResults : [];

  const mains = useMemo(() => categories.filter((c) => !c.parent), [categories]);
  const subsOf = (id) => categories.filter((c) => c.parent === id);

  const refresh = () => setReloadKey((k) => k + 1);

  // ---------------------------------------------------------------- modal
  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setUrlInput('');
    setProductQuery('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (b) => {
    const isListedPage = PAGE_OPTIONS.some(([path]) => path === b.link_value);
    setEditingId(b.id);
    setForm({
      badge_text: b.badge_text || '', title: b.title, subtitle: b.subtitle || '', theme: b.theme || 'emerald',
      button_text: b.button_text || '', link_type: b.link_type,
      category: b.category || '', product: b.product || '', productName: b.product_name || '',
      pageChoice: b.link_type === 'PAGE' ? (isListedPage ? b.link_value : 'custom') : '/shop',
      link_value: b.link_type === 'PAGE' || b.link_type === 'URL' ? b.link_value : '',
      is_active: b.is_active,
      imageFile: null, imagePreview: b.image || '', imageUrl: '', removeImage: false,
    });
    setUrlInput('');
    setProductQuery('');
    setError('');
    setModalOpen(true);
  };

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const handleImageFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Please choose an image file (PNG, JPG or WebP).'); return; }
    if (file.size > MAX_IMAGE_BYTES) { setError('Image is too large (max 3 MB).'); return; }
    setError('');
    set({ imageFile: file, imageUrl: '', imagePreview: URL.createObjectURL(file), removeImage: false });
  };

  const applyImageUrl = () => {
    const url = urlInput.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) { setError('Image link must start with http:// or https://'); return; }
    if (url.length > 2000) { setError('Image link is too long (max 2000 characters). Use a shorter link or upload the file.'); return; }
    setError('');
    set({ imageFile: null, imageUrl: url, imagePreview: url, removeImage: false });
    setUrlInput('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.title.trim()) { setError('Title is required.'); return; }

    const fd = new FormData();
    fd.append('badge_text', form.badge_text.trim());
    fd.append('title', form.title.trim());
    fd.append('subtitle', form.subtitle.trim());
    fd.append('theme', form.theme);
    fd.append('is_active', form.is_active ? 'true' : 'false');
    fd.append('link_type', form.link_type);
    fd.append('button_text', form.link_type === 'NONE' ? '' : form.button_text.trim());
    fd.append('category', form.link_type === 'CATEGORY' ? form.category : '');
    fd.append('product', form.link_type === 'PRODUCT' ? form.product : '');
    const pageValue = form.pageChoice === 'custom' ? form.link_value.trim() : form.pageChoice;
    fd.append('link_value', form.link_type === 'PAGE' ? pageValue : form.link_type === 'URL' ? form.link_value.trim() : '');
    if (form.imageFile) fd.append('image', form.imageFile);
    else if (form.imageUrl) fd.append('image_url', form.imageUrl);
    else if (form.removeImage) fd.append('image', '');
    if (!editingId) fd.append('display_order', String(banners.length));

    setSaving(true);
    try {
      if (editingId) await api.patch(`/adminpanel/banners/${editingId}/`, fd);
      else await api.post('/adminpanel/banners/', fd);
      setModalOpen(false);
      refresh();
    } catch (err) {
      setError(errorMessage(err.response?.data));
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------- list actions
  const toggleActive = async (b) => {
    setBusyId(b.id);
    try {
      await api.patch(`/adminpanel/banners/${b.id}/`, { is_active: !b.is_active });
      refresh();
    } catch (err) {
      alert(errorMessage(err.response?.data));
    } finally {
      setBusyId(null);
    }
  };

  const move = async (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= banners.length) return;
    const reordered = [...banners];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setBusyId('order');
    try {
      // write the new position of every banner whose position changed (also fixes equal order values)
      await Promise.all(
        reordered.map((b, i) => (b.display_order === i ? null : api.patch(`/adminpanel/banners/${b.id}/`, { display_order: i })))
      );
      refresh();
    } catch (err) {
      alert(errorMessage(err.response?.data));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (b) => {
    const confirmed = await showConfirm({
      title: 'Delete Banner?',
      message: `Delete the banner "${b.title}"?`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;
    setBusyId(b.id);
    try {
      await api.delete(`/adminpanel/banners/${b.id}/`);
      refresh();
    } catch (err) {
      alert(errorMessage(err.response?.data));
    } finally {
      setBusyId(null);
    }
  };

  // ---------------------------------------------------------------- preview
  const previewBanner = {
    badge_text: form.badge_text, title: form.title || 'Banner title', subtitle: form.subtitle,
    image: form.removeImage ? '' : form.imagePreview, theme: form.theme,
    button_text: form.link_type === 'NONE' ? '' : form.button_text.trim() || 'Shop now',
    link: form.link_type === 'NONE' ? null : '#',
  };

  const field = 'w-full border border-gray-200 p-3 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 transition font-medium';
  const label = 'block text-[10px] font-bold text-gray-400 uppercase mb-1';

  return (
    <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 flex items-center gap-2">
            <FiImage className="text-emerald-500 text-sm shrink-0" /> Home Page Banners
          </h2>
          <p className="text-[11px] text-gray-400 font-medium mt-1">
            Add as many banners as you like. They appear at the top of the home page (swipeable, in the order below). Each can have a button that opens a category, product, page or web address.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="w-full sm:w-auto justify-center bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-emerald-600 transition shadow-lg shadow-emerald-500/20 cursor-pointer shrink-0"
        >
          <FiPlus className="text-sm" /> Add Banner
        </button>
      </div>

      {loadError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium">
          {loadError} <button type="button" onClick={refresh} className="font-bold underline cursor-pointer">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs font-bold text-gray-400">Loading banners...</div>
      ) : banners.length === 0 ? (
        <div className="py-8 text-center text-xs font-bold text-gray-400 border border-dashed border-gray-200 rounded-2xl">
          No banners yet. The classic hero banner from the fields below is shown until you add one.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {banners.map((b, i) => (
            <li key={b.id} className={`flex items-center gap-3 p-3 rounded-2xl border ${b.is_active ? 'border-gray-100 bg-white' : 'border-gray-100 bg-gray-50 opacity-70'}`}>
              <div className="flex flex-col gap-1 shrink-0">
                <button type="button" aria-label="Move up" disabled={i === 0 || busyId === 'order'} onClick={() => move(i, -1)}
                  className="p-1 rounded-md text-gray-400 hover:bg-gray-100 disabled:opacity-30 cursor-pointer"><FiArrowUp /></button>
                <button type="button" aria-label="Move down" disabled={i === banners.length - 1 || busyId === 'order'} onClick={() => move(i, 1)}
                  className="p-1 rounded-md text-gray-400 hover:bg-gray-100 disabled:opacity-30 cursor-pointer"><FiArrowDown /></button>
              </div>
              <Thumb banner={b} />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs font-bold text-gray-800 truncate">{b.title}</p>
                <p className="text-[11px] text-gray-500 truncate">{describeLink(b)}</p>
                {b.link_type !== 'NONE' && !b.link && (
                  <p className="text-[10px] font-bold text-amber-600 flex items-center gap-1">
                    <FiAlertTriangle /> Button hidden: its target is unavailable
                  </p>
                )}
                <button type="button" onClick={() => toggleActive(b)} disabled={busyId === b.id}
                  className={`mt-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wide cursor-pointer ${b.is_active ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-gray-200 text-gray-500 hover:bg-gray-300'}`}>
                  {b.is_active ? 'Visible' : 'Hidden'}
                </button>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => openEdit(b)} title="Edit banner"
                  className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"><FiEdit2 /></button>
                <button type="button" onClick={() => remove(b)} disabled={busyId === b.id} title="Delete banner"
                  className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer"><FiTrash2 /></button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50">
          <form onSubmit={handleSubmit} className="bg-white rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl border border-gray-100">
            <div className="flex justify-between items-center p-5 border-b border-gray-100 shrink-0">
              <h3 className="text-base font-bold text-gray-800">{editingId ? 'Edit Banner' : 'Add Banner'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer"><FiX /></button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {error && <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium whitespace-pre-line">{error}</div>}

              <div>
                <span className={label}>Live preview</span>
                <BannerSlide banner={previewBanner} preview />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={label}>Badge (optional)</label>
                  <input type="text" maxLength={60} value={form.badge_text} onChange={(e) => set({ badge_text: e.target.value })} placeholder="SPECIAL OFFER" className={field} />
                </div>
                <div className="sm:col-span-2">
                  <label className={label}>Title</label>
                  <input type="text" maxLength={120} required value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Superfast Grocery Delivery" className={field} />
                </div>
              </div>
              <div>
                <label className={label}>Subtitle (optional)</label>
                <input type="text" maxLength={250} value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} placeholder="Fresh groceries delivered to your doorstep." className={field} />
              </div>

              <div>
                <span className={label}>Colour</span>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(BANNER_THEMES).map(([key, t]) => (
                    <button key={key} type="button" onClick={() => set({ theme: key })} aria-pressed={form.theme === key}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${form.theme === key ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                      <span className={`w-3.5 h-3.5 rounded-full ${t.swatch}`} /> {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={label}>Background image (optional)</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-bold text-gray-600 cursor-pointer">
                    {form.imagePreview && !form.removeImage ? 'Change image' : 'Upload image'}
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageFile} />
                  </label>
                  {form.imagePreview && !form.removeImage && (
                    <button type="button" onClick={() => set({ imageFile: null, imageUrl: '', imagePreview: '', removeImage: true })}
                      className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer">Remove image</button>
                  )}
                </div>
                <div className="flex gap-2 mt-2">
                  <input type="url" value={urlInput} onChange={(e) => setUrlInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyImageUrl(); } }}
                    placeholder="Or paste image URL (https://...)" className={`${field} flex-1 min-w-0`} />
                  <button type="button" onClick={applyImageUrl}
                    className="px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-bold cursor-pointer shrink-0">Use link</button>
                </div>
                <p className="text-[10px] text-gray-400 mt-1">A wide image (about 3:1) works best. Upload max 3 MB.</p>
              </div>

              <div className="space-y-3 p-3 rounded-2xl bg-gray-50 border border-gray-100">
                <div>
                  <label className={label}>Button</label>
                  <select value={form.link_type} onChange={(e) => set({ link_type: e.target.value })} className={field}>
                    {LINK_TYPES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                  </select>
                </div>

                {form.link_type !== 'NONE' && (
                  <div>
                    <label className={label}>Button text</label>
                    <input type="text" maxLength={40} value={form.button_text} onChange={(e) => set({ button_text: e.target.value })} placeholder="Shop now" className={field} />
                  </div>
                )}

                {form.link_type === 'CATEGORY' && (
                  <div>
                    <label className={label}>Category or subcategory</label>
                    <select required value={form.category} onChange={(e) => set({ category: e.target.value })} className={field}>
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

                {form.link_type === 'PRODUCT' && (
                  <div>
                    <label className={label}>Product</label>
                    {form.product && (
                      <p className="mb-1.5 text-xs font-bold text-emerald-700">Selected: {form.productName || 'product'}</p>
                    )}
                    <input type="text" value={productQuery} onChange={(e) => setProductQuery(e.target.value)} placeholder="Search products by name..." className={field} />
                    {shownProducts.length > 0 && (
                      <ul className="mt-1.5 max-h-40 overflow-y-auto border border-gray-100 rounded-xl bg-white divide-y divide-gray-50">
                        {shownProducts.map((p) => (
                          <li key={p.id}>
                            <button type="button" onClick={() => { set({ product: p.id, productName: p.name }); setProductQuery(''); }}
                              className="w-full text-left px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-emerald-50 cursor-pointer">{p.name}</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {form.link_type === 'PAGE' && (
                  <div className="space-y-2">
                    <label className={label}>App page</label>
                    <select value={form.pageChoice} onChange={(e) => set({ pageChoice: e.target.value })} className={field}>
                      {PAGE_OPTIONS.map(([path, text]) => <option key={path} value={path}>{text} ({path})</option>)}
                      <option value="custom">Other path...</option>
                    </select>
                    {form.pageChoice === 'custom' && (
                      <input type="text" value={form.link_value} onChange={(e) => set({ link_value: e.target.value })} placeholder="/shop?category=dairy" className={field} />
                    )}
                  </div>
                )}

                {form.link_type === 'URL' && (
                  <div>
                    <label className={label}>Web address</label>
                    <input type="url" required value={form.link_value} onChange={(e) => set({ link_value: e.target.value })} placeholder="https://example.com/offer" className={field} />
                    <p className="text-[10px] text-gray-400 mt-1">Opens in a new tab.</p>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
                <input type="checkbox" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} className="accent-emerald-500 w-4 h-4" />
                Show this banner on the home page
              </label>
            </div>

            <div className="p-4 border-t border-gray-100 flex justify-end gap-2 shrink-0">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 text-xs font-bold text-gray-500 bg-gray-100 rounded-xl hover:bg-gray-200 transition cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 cursor-pointer">
                {saving ? 'Saving...' : 'Save Banner'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}