import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { FiPlus, FiEdit2, FiTrash2, FiSearch, FiX, FiCornerDownRight } from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';

const EMPTY_FORM = { name: '', parent: '', display_order: 0, is_active: true, iconFile: null, iconPreview: '', iconUrl: '', removeIcon: false };
const MAX_ICON_BYTES = 3 * 1024 * 1024;

// Small round thumbnail used in the list (falls back to the first letter)
const Thumb = ({ cat }) =>
  cat.icon ? (
    <img src={cat.icon} alt="" className="w-9 h-9 rounded-lg object-contain bg-emerald-50 border border-emerald-100 shrink-0" />
  ) : (
    <span className="w-9 h-9 rounded-lg bg-gray-100 text-gray-400 text-xs font-black uppercase flex items-center justify-center shrink-0">
      {cat.name.charAt(0)}
    </span>
  );

const firstError = (details) => {
  if (typeof details === 'object' && details !== null) {
    if (details.detail) return details.detail;
    const key = Object.keys(details)[0];
    const msg = Array.isArray(details[key]) ? details[key][0] : details[key];
    return `${key.toUpperCase()}: ${msg}`;
  }
  return 'Failed to save category. Please try again.';
};

export default function CategoryManagementPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [urlInput, setUrlInput] = useState('');

  const fetchCategories = useCallback(async () => {
    setLoadError('');
    try {
      // level=all -> main categories AND subcategories (staff also receive inactive ones)
      const res = await api.get('/catalog/categories/', { params: { level: 'all' } });
      setCategories(res.data.results || res.data || []);
    } catch (err) {
      console.error(err);
      setLoadError('Failed to load categories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const mains = useMemo(() => categories.filter((c) => !c.parent), [categories]);

  // Flat list in display order: each main category followed by its subcategories
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const matches = (c) => c.name.toLowerCase().includes(needle) || (c.slug && c.slug.toLowerCase().includes(needle));
    const byOrder = (a, b) => (a.display_order - b.display_order) || a.name.localeCompare(b.name);
    const result = [];
    [...mains].sort(byOrder).forEach((main) => {
      const children = categories.filter((c) => c.parent === main.id).sort(byOrder);
      const visibleChildren = needle ? children.filter(matches) : children;
      if (!needle || matches(main) || visibleChildren.length > 0) {
        result.push({ cat: main, depth: 0 });
        (needle && !matches(main) ? visibleChildren : children).forEach((child) => result.push({ cat: child, depth: 1 }));
      }
    });
    return result;
  }, [categories, mains, search]);

  const openCreate = (parentId = '') => {
    setUrlInput('');
    setEditingId(null);
    setForm({ ...EMPTY_FORM, parent: parentId });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setUrlInput('');
    setEditingId(cat.id);
    setForm({
      name: cat.name,
      parent: cat.parent || '',
      display_order: cat.display_order ?? 0,
      is_active: cat.is_active,
      iconFile: null,
      iconPreview: cat.icon || '',
      iconUrl: '',
      removeIcon: false,
    });
    setError('');
    setModalOpen(true);
  };

  const editingCategory = categories.find((c) => c.id === editingId);
  const editingHasChildren = editingCategory ? (editingCategory.subcategory_count || 0) > 0 || categories.some((c) => c.parent === editingCategory.id) : false;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return;

    setSubmitting(true);
    try {
      // multipart so the category / subcategory image can be uploaded together with the fields
      const payload = new FormData();
      payload.append('name', form.name.trim());
      payload.append('parent', form.parent || '');
      payload.append('display_order', String(Number(form.display_order) || 0));
      payload.append('is_active', form.is_active ? 'true' : 'false');
      if (form.iconFile) payload.append('icon', form.iconFile);
      else if (form.iconUrl) payload.append('icon_url', form.iconUrl);
      else if (form.removeIcon) payload.append('icon', '');

      if (editingId) {
        await api.patch(`/catalog/categories/${editingId}/`, payload);
      } else {
        await api.post('/catalog/categories/', payload);
      }

      setModalOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      fetchCategories();
    } catch (err) {
      console.error('Error saving category:', err.response?.data);
      setError(firstError(err.response?.data));
    } finally {
      setSubmitting(false);
    }
  };

  const handleIconChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (PNG, JPG or WebP).');
      return;
    }
    if (file.size > MAX_ICON_BYTES) {
      setError('Image is too large (max 3 MB).');
      return;
    }
    setError('');
    setForm((prev) => ({ ...prev, iconFile: file, iconUrl: '', iconPreview: URL.createObjectURL(file), removeIcon: false }));
  };

  // Use an image link instead of uploading a file
  const handleUseImageUrl = () => {
    const url = urlInput.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setError('Image link must start with http:// or https://');
      return;
    }
    if (url.length > 2000) {
      setError('Image link is too long (max 2000 characters). Use a shorter link or upload the file.');
      return;
    }
    setError('');
    setForm((prev) => ({ ...prev, iconFile: null, iconUrl: url, iconPreview: url, removeIcon: false }));
    setUrlInput('');
  };

  const toggleActive = async (cat) => {
    try {
      await api.patch(`/catalog/categories/${cat.id}/`, { is_active: !cat.is_active });
      fetchCategories();
    } catch (err) {
      alert(firstError(err.response?.data));
    }
  };

  const handleDelete = async (cat) => {
    const what = cat.parent ? 'subcategory' : 'category';
    const confirmed = await showConfirm({
      title: `Delete ${what}?`,
      message: `Are you sure you want to delete this ${what}?`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;

    try {
      await api.delete(`/catalog/categories/${cat.id}/`);
      fetchCategories();
    } catch (err) {
      console.error('Delete error:', err.response);
      alert(err.response?.data?.detail || 'Failed to delete category.');
    }
  };

  const StatusButton = ({ cat }) => (
    <button
      onClick={() => toggleActive(cat)}
      title={cat.is_active ? 'Click to deactivate' : 'Click to activate'}
      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wide cursor-pointer transition ${
        cat.is_active ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
      }`}
    >
      {cat.is_active ? 'Active' : 'Inactive'}
    </button>
  );

  const ActionButtons = ({ cat, depth }) => (
    <>
      {depth === 0 && (
        <button
          onClick={() => openCreate(cat.id)}
          className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition cursor-pointer"
          title="Add subcategory"
        >
          <FiPlus />
        </button>
      )}
      <button
        onClick={() => openEdit(cat)}
        className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
        title="Edit Category"
      >
        <FiEdit2 />
      </button>
      <button
        onClick={() => handleDelete(cat)}
        className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer"
        title="Delete Category"
      >
        <FiTrash2 />
      </button>
    </>
  );

  return (
    <div className="font-poppins space-y-4 sm:space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight">Categories</h1>
          <p className="text-[11px] sm:text-xs text-gray-400 font-medium mt-0.5">
            Manage main categories and their subcategories. Customers browse Category → Subcategory → Products.
          </p>
        </div>
        <button
          onClick={() => openCreate('')}
          className="w-full sm:w-auto justify-center bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-emerald-600 transition shadow-lg shadow-emerald-500/20 cursor-pointer"
        >
          <FiPlus className="text-sm shrink-0" /> Add Category
        </button>
      </div>

      {/* Search Input */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 flex items-center gap-2 shadow-xs">
        <FiSearch className="text-gray-400 shrink-0" />
        <input
          type="text"
          placeholder="Search categories by name or slug..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full text-xs font-medium outline-none bg-transparent text-gray-800 placeholder-gray-400"
        />
      </div>

      {loadError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium">
          {loadError} <button onClick={fetchCategories} className="font-bold underline">Retry</button>
        </div>
      )}

      {/* Mobile View: Clean Card Layout (< sm) */}
      <div className="grid grid-cols-1 gap-3 sm:hidden">
        {loading ? (
          <div className="bg-white p-8 rounded-2xl border border-gray-100 text-center text-gray-400 text-xs font-bold">Loading...</div>
        ) : rows.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-gray-100 text-center text-gray-400 text-xs font-bold">No categories found.</div>
        ) : (
          rows.map(({ cat, depth }) => (
            <div
              key={cat.id}
              className={`bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex items-center justify-between gap-3 ${depth ? 'ml-5' : ''}`}
            >
              <Thumb cat={cat} />
              <div className="space-y-0.5 min-w-0 flex-1">
                <h3 className="font-bold text-gray-800 text-xs truncate">{cat.name}</h3>
                <p className="text-emerald-600 font-mono text-[11px] truncate">{cat.slug}</p>
                <div className="flex items-center gap-2 pt-1">
                  <StatusButton cat={cat} />
                  <span className="text-[10px] text-gray-400 font-bold">{cat.product_count ?? 0} products</span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <ActionButtons cat={cat} depth={depth} />
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop View: Full Table (>= sm) */}
      <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-xs">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-gray-50 border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px] tracking-wider">
            <tr>
              <th className="p-4">Name</th>
              <th className="p-4">Slug</th>
              <th className="p-4">Products</th>
              <th className="p-4">Order</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr>
                <td colSpan="6" className="p-8 text-center text-gray-400 text-xs font-bold">Loading...</td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan="6" className="p-8 text-center text-gray-400 text-xs font-bold">No categories found.</td>
              </tr>
            ) : (
              rows.map(({ cat, depth }) => (
                <tr key={cat.id} className="hover:bg-gray-50/50 transition">
                  <td className="p-4 font-bold text-gray-800">
                    <div className="flex items-center gap-2">
                      {depth > 0 && <FiCornerDownRight className="ml-3 text-gray-300 shrink-0" />}
                      <Thumb cat={cat} />
                      <span>
                        {cat.name}
                        {depth === 0 && (cat.subcategory_count ?? 0) > 0 && (
                          <span className="ml-2 text-[10px] text-gray-400 font-bold">{cat.subcategory_count} sub</span>
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="p-4 text-emerald-600 font-mono text-[11px]">{cat.slug}</td>
                  <td className="p-4 text-gray-600 font-bold">{cat.product_count ?? 0}</td>
                  <td className="p-4 text-gray-500">{cat.display_order}</td>
                  <td className="p-4"><StatusButton cat={cat} /></td>
                  <td className="p-4 text-right space-x-2 whitespace-nowrap">
                    <ActionButtons cat={cat} depth={depth} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Category Edit/Create Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSubmit} className="bg-white p-5 sm:p-6 rounded-3xl w-full max-w-sm space-y-4 shadow-2xl border border-gray-100">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-800">
                {editingId ? 'Edit Category' : form.parent ? 'Add Subcategory' : 'Add Category'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                <FiX />
              </button>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium">{error}</div>
            )}

            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Name</label>
              <input
                type="text"
                placeholder="e.g. Fresh Fruits"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className="w-full border border-gray-200 p-3 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 transition font-medium"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Parent Category</label>
              <select
                value={form.parent}
                onChange={(e) => setForm({ ...form, parent: e.target.value })}
                disabled={editingHasChildren}
                className="w-full border border-gray-200 p-3 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 transition font-medium disabled:opacity-60"
              >
                <option value="">None (main category)</option>
                {mains.filter((m) => m.id !== editingId).map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              {editingHasChildren && (
                <p className="text-[10px] text-gray-400 mt-1">This category has subcategories, so it must stay a main category.</p>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">
                {form.parent ? 'Subcategory Image' : 'Category Image'}
              </label>
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center overflow-hidden shrink-0">
                  {form.iconPreview && !form.removeIcon ? (
                    <img src={form.iconPreview} alt="Preview" className="w-full h-full object-contain p-1" />
                  ) : (
                    <span className="text-[10px] font-bold text-emerald-300 text-center leading-tight px-1">No image</span>
                  )}
                </div>
                <div className="flex flex-col gap-1.5 text-xs">
                  <label className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg font-bold text-gray-600 cursor-pointer text-center">
                    {form.iconPreview && !form.removeIcon ? 'Change image' : 'Upload image'}
                    <input type="file" accept="image/*" className="hidden" onChange={handleIconChange} />
                  </label>
                  {form.iconPreview && !form.removeIcon && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, iconFile: null, iconUrl: '', iconPreview: '', removeIcon: true })}
                      className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                    >
                      Remove image
                    </button>
                  )}
                </div>
              </div>
              <div className="flex gap-2 mt-2">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleUseImageUrl(); } }}
                  placeholder="Or paste image URL (https://...)"
                  className="flex-1 min-w-0 border border-gray-200 p-2.5 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 font-medium"
                />
                <button
                  type="button"
                  onClick={handleUseImageUrl}
                  className="px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-bold cursor-pointer shrink-0"
                >
                  Use link
                </button>
              </div>
              <p className="text-[10px] text-gray-400 mt-1">Square PNG/WebP with a transparent background looks best. Upload max 3 MB.</p>
            </div>

            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Display Order</label>
                <input
                  type="number"
                  min="0"
                  value={form.display_order}
                  onChange={(e) => setForm({ ...form, display_order: e.target.value })}
                  className="w-full border border-gray-200 p-3 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 transition font-medium"
                />
              </div>
              <label className="flex items-center gap-2 pb-3 text-xs font-bold text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="accent-emerald-500 w-4 h-4"
                />
                Active
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex-1 sm:flex-none px-4 py-2.5 text-xs font-bold text-gray-500 bg-gray-100 rounded-xl hover:bg-gray-200 transition cursor-pointer text-center"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 sm:flex-none px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 cursor-pointer text-center"
              >
                {submitting ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}