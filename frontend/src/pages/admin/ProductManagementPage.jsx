import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  FiPlus, FiTrash2, FiEdit2, FiX, FiCheck, FiPower, 
  FiSearch, FiPackage, FiCheckCircle, FiAlertTriangle, FiXCircle,
  FiImage, FiMove, FiStar
} from 'react-icons/fi';
import api from '../../services/api';
import { showConfirm, showSuccess, showError } from '../../context/PopupContext';
import BulkImportModal from '../../components/admin/BulkImportModal';

export const ProductManagementPage = () => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [editingSlug, setEditingSlug] = useState(null);

  // Filters & Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); 
  const [selectedSubcategory, setSelectedSubcategory] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const requestId = useRef(0);

  // Bulk "move to subcategory" for several products at once
  const [selectedIds, setSelectedIds] = useState([]);
  const [assignTarget, setAssignTarget] = useState(''); // subcategory id or 'cat:<mainId>'
  const [assigning, setAssigning] = useState(false);
  const [deletingSelected, setDeletingSelected] = useState(false);
  
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catSubmitting, setCatSubmitting] = useState(false);
  const [catError, setCatError] = useState('');
  const [catParent, setCatParent] = useState(''); // '' = create a main category, else the parent id

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
    price: '',
    discount_price: '',
    gst_rate: '0',
    discount_limit: '0',
    weight: '',
    stock: '',
    stock_unit: 'pcs',
    variants_text: '',
    category: '',
    subcategory: '',
    sku: '',
    is_active: true,
    is_next_day_delivery: false,
  });
  // Unified image list: each entry = { id, type:'existing'|'file'|'url', src, file? }
  // Order = display order; index 0 is always the primary image
  const [imageList, setImageList] = useState([]);
  const [imageUrlInput, setImageUrlInput] = useState('');

  // Returns an error message, or '' when the link is acceptable
  const imageUrlProblem = (url) => {
    if (!/^https?:\/\/\S+$/i.test(url)) return 'Image links must start with http:// or https://';
    if (url.length > 2000) return 'This image link is too long (max 2000 characters). Use a shorter link or upload the file.';
    return '';
  };

  const addImageUrl = () => {
    const url = imageUrlInput.trim();
    if (!url) return;
    const problem = imageUrlProblem(url);
    if (problem) {
      alert(problem);
      return;
    }
    setImageList((prev) => [...prev, { id: `url-${Date.now()}`, type: 'url', src: url }]);
    setImageUrlInput('');
  };
  const [dragIdx, setDragIdx] = useState(null);

  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);

  // Main categories + subcategories (staff also receive inactive ones)
  const fetchCategories = async () => {
    try {
      const res = await api.get('/catalog/categories/', { params: { level: 'all' } });
      setCategories(Array.isArray(res.data) ? res.data : (res.data.results || []));
    } catch (err) {
      console.error('Failed to load categories:', err.response?.data || err);
    }
  };

  const mainCategories = useMemo(() => categories.filter((c) => !c.parent), [categories]);
  const subcategoriesOf = (mainId) => categories.filter((c) => c.parent === mainId);

  // Products are filtered and paged by the server (search, category, subcategory, status)
  const buildParams = (pageNumber) => {
    const params = { limit: 30, page: pageNumber };
    if (debouncedSearch) params.search = debouncedSearch;
    if (selectedCategory) params.category = selectedCategory;
    if (selectedSubcategory) params.subcategory = selectedSubcategory;
    if (unassignedOnly) params.has_subcategory = 'false';
    if (statusFilter !== 'ALL') {
      params.is_active = statusFilter === 'ACTIVE' ? 'true' : 'false';
    } else {
      params.include_inactive = 'true';
    }
    return params;
  };

  // Re-fetch the first page after saving / importing
  const fetchData = async () => {
    await fetchCategories();
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadError('');
    setSelectedIds([]);
    api
      .get('/catalog/products/', { params: buildParams(1) })
      .then((res) => {
        if (id !== requestId.current) return;
        setProducts(Array.isArray(res.data) ? res.data : (res.data.results || []));
        setHasMore(Boolean(res.data?.next));
        setPage(1);
      })
      .catch((err) => {
        if (id !== requestId.current) return;
        console.error('Failed to load products:', err.response?.data || err);
        setProducts([]);
        setHasMore(false);
        setLoadError('Failed to load products.');
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, selectedCategory, selectedSubcategory, unassignedOnly, statusFilter, refreshKey]);

  const handleLoadMore = async () => {
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const res = await api.get('/catalog/products/', { params: buildParams(page + 1) });
      if (id !== requestId.current) return;
      const next = res.data.results || [];
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...next.filter((p) => !seen.has(p.id))];
      });
      setPage((n) => n + 1);
      setHasMore(Boolean(res.data?.next));
    } catch {
      setLoadError('Failed to load more products.');
    } finally {
      setLoadingMore(false);
    }
  };

  const filteredProducts = products;

  const toggleSelected = (id) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // Select or clear every product currently loaded in the product list.
  const allProductsSelected = filteredProducts.length > 0 &&
    filteredProducts.every((product) => selectedIds.includes(product.id));

  const toggleSelectAll = () => {
    const visibleIds = filteredProducts.map((product) => product.id);
    setSelectedIds((prev) => {
      if (visibleIds.length > 0 && visibleIds.every((id) => prev.includes(id))) {
        return prev.filter((id) => !visibleIds.includes(id));
      }
      return [...new Set([...prev, ...visibleIds])];
    });
  };

  const handleBulkAssign = async () => {
    if (!assignTarget || selectedIds.length === 0) return;
    setAssigning(true);
    try {
      const body = assignTarget.startsWith('cat:')
        ? { product_ids: selectedIds, category: assignTarget.slice(4), subcategory: null }
        : { product_ids: selectedIds, subcategory: assignTarget };
      const res = await api.post('/catalog/products/bulk-assign/', body);
      alert(`${res.data.updated} product(s) moved.`);
      setAssignTarget('');
      setSelectedIds([]);
      fetchData();
    } catch (err) {
      const d = err.response?.data;
      alert(d?.detail || (d && Object.values(d)[0]) || 'Failed to move products.');
    } finally {
      setAssigning(false);
    }
  };


  // Delete only the products explicitly selected in the currently loaded list.
  // Uses the existing product detail endpoint so no new backend endpoint is required.
  const handleBulkDelete = async () => {
    if (selectedIds.length === 0 || deletingSelected) return;

    const selectedProducts = products.filter((product) => selectedIds.includes(product.id));
    if (selectedProducts.length === 0) {
      setSelectedIds([]);
      return;
    }

    const confirmed = await showConfirm({
      title: `Delete ${selectedProducts.length} selected product(s)?`,
      message: 'This will permanently delete all selected products. This action cannot be undone.',
      confirmText: `Delete ${selectedProducts.length}`,
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;

    setDeletingSelected(true);
    const failedIds = [];
    let deletedCount = 0;

    // Delete sequentially to avoid sending a large burst of requests to the API.
    for (const product of selectedProducts) {
      try {
        await api.delete(`/catalog/products/${product.slug}/`);
        deletedCount += 1;
      } catch (error) {
        console.error(`Failed to delete product ${product.name}:`, error.response?.data || error);
        failedIds.push(product.id);
      }
    }

    setProducts((prev) => prev.filter((product) => failedIds.includes(product.id)));
    setSelectedIds(failedIds);
    setRefreshKey((key) => key + 1);
    setDeletingSelected(false);

    if (failedIds.length === 0) {
      alert(`${deletedCount} product(s) deleted successfully.`);
    } else {
      alert(
        `${deletedCount} product(s) deleted. ${failedIds.length} product(s) could not be deleted and remain selected. Please try again.`
      );
    }
  };

  // Inventory KPI summary is loaded independently from the paginated/filtered table.
  // This keeps the cards accurate for the entire catalogue, not only the 30 visible rows.
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    lowStock: 0,
    outOfStock: 0,
  });

  useEffect(() => {
    let cancelled = false;

    const loadInventorySummary = async () => {
      try {
        let nextUrl = '/catalog/products/';
        let firstRequest = true;
        const allProducts = [];

        // Match the selected category/subcategory, but include every stock/status
        // state so the KPI cards describe the complete selected inventory.
        const summaryParams = { limit: 100, page: 1 };
        if (selectedCategory) summaryParams.category = selectedCategory;
        if (selectedSubcategory) summaryParams.subcategory = selectedSubcategory;

        // Follow every server pagination link to count the complete selection.
        while (nextUrl && !cancelled) {
          const response = await api.get(
            nextUrl,
            firstRequest ? { params: summaryParams } : undefined
          );

          const rows = Array.isArray(response.data)
            ? response.data
            : (response.data?.results || []);

          allProducts.push(...rows);
          nextUrl = Array.isArray(response.data) ? null : (response.data?.next || null);
          firstRequest = false;
        }

        if (cancelled) return;

        setStats({
          total: allProducts.length,
          active: allProducts.filter((product) => product.is_active === true).length,
          lowStock: allProducts.filter((product) => {
            const stock = Number(product.stock ?? 0);
            return stock > 0 && stock <= 10;
          }).length,
          outOfStock: allProducts.filter(
            (product) => Number(product.stock ?? 0) <= 0
          ).length,
        });
      } catch (error) {
        console.error(
          'Failed to load complete inventory summary:',
          error.response?.data || error
        );
      }
    };

    loadInventorySummary();

    return () => {
      cancelled = true;
    };
  }, [refreshKey, selectedCategory, selectedSubcategory]);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => {
      const updated = { 
        ...prev, 
        [name]: type === 'checkbox' ? checked : value 
      };
      if (name === 'category') {
        // subcategories belong to one main category - drop a selection that no longer fits
        const stillValid = categories.some((c) => c.id === prev.subcategory && c.parent === value);
        if (!stillValid) updated.subcategory = '';
      }
      if (name === 'name') {
        updated.slug = value
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)+/g, '');
      }
      return updated;
    });
  };

  // Open Modal for Editing an existing product
  const handleOpenEdit = (product) => {
    setEditingId(product.id);
    setEditingSlug(product.slug);

    const categoryId = typeof product.category === 'object' && product.category !== null
      ? product.category.id 
      : (product.category || product.category_detail?.id || '');

    setFormData({
      name: product.name || '',
      slug: product.slug || '',
      description: product.description || '',
      price: product.price || '',
      discount_price: product.discount_price || '',
      gst_rate: product.gst_rate !== undefined && product.gst_rate !== null ? String(product.gst_rate) : '0',
      discount_limit: product.discount_limit !== undefined ? String(product.discount_limit) : '0',
      weight: product.weight || '',
      stock: product.stock !== undefined && product.stock !== null ? String(product.stock) : '',
      stock_unit: product.stock_unit || 'pcs',
      variants_text: product.variants_text || (Array.isArray(product.variants) ? product.variants.map(v => v.discount_price ? `${v.weight}: ${v.price}: ${v.discount_price}` : `${v.weight}: ${v.price}`).join(', ') : ''),
      category: categoryId,
      subcategory: product.subcategory_detail?.id || (typeof product.subcategory === 'string' ? product.subcategory : '') || '',
      sku: product.sku || '',
      is_active: product.is_active ?? true,
      is_next_day_delivery: product.is_next_day_delivery ?? false,
    });

    const imgs = product.images || [];
    const sorted = [...imgs].sort((a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0));
    setImageList(sorted.map((img, i) => ({
      id: img.id || `existing-${i}`,
      type: 'existing',
      src: img.image,
    })));
    setImageUrlInput('');
    setIsModalOpen(true);
  };

  // Reset Modal state for creating a new product
  const handleOpenCreate = () => {
    setEditingId(null);
    setEditingSlug(null);
    setFormData({
      name: '',
      slug: '',
      description: '',
      price: '',
      discount_price: '',
      gst_rate: '0',
      discount_limit: '0',
      weight: '',
      stock: '',
      stock_unit: 'pcs',
      variants_text: '',
      category: mainCategories[0]?.id || '',
      subcategory: '',
      sku: '',
      is_active: true,
      is_next_day_delivery: false,
    });
    setImageList([]);
    setImageUrlInput('');
    setIsModalOpen(true);
  };

  const handleToggleActive = async (product) => {
    try {
      const newStatus = !product.is_active;
      await api.patch(`/catalog/products/${product.slug}/`, {
        is_active: newStatus
      });

      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, is_active: newStatus } : p))
      );
      setRefreshKey((key) => key + 1);
    } catch (err) {
      console.error('Failed to update product status:', err);
    }
  };

  const handleDeleteProduct = async (product) => {
    const confirmed = await showConfirm({
      title: 'Delete Product?',
      message: 'Are you sure you want to delete this product? This action cannot be undone.',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;

    try {
      await api.delete(`/catalog/products/${product.slug}/`);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setRefreshKey((key) => key + 1);
      alert('Product deleted successfully!');
    } catch (err) {
      console.error('Failed to delete product:', err);
      const d = err.response?.data;
      const msg = d?.detail || (d && typeof d === 'object' ? Object.values(d)[0] : null) || 'Failed to delete product. Please try again.';
      alert(msg);
    }
  };

  const handleOpenCreateCategory = (parentId = '') => {
    setCatParent(parentId);
    setNewCatName('');
    setCatError('');
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    setCatSubmitting(true);
    setCatError('');

    const slug = newCatName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    try {
      const res = await api.post('/catalog/categories/', {
        name: newCatName.trim(),
        slug: slug,
        parent: catParent || null,
        is_active: true,
      });

      await fetchCategories();

      if (res.data?.id) {
        setFormData((prev) => (catParent
          ? { ...prev, subcategory: res.data.id }
          : { ...prev, category: res.data.id, subcategory: '' }));
      }

      setIsCategoryModalOpen(false);
      setNewCatName('');
    } catch (err) {
      console.error('Error creating category:', err.response?.data);
      const details = err.response?.data;
      if (typeof details === 'object' && details !== null) {
        const firstKey = Object.keys(details)[0];
        const errorMsg = Array.isArray(details[firstKey]) ? details[firstKey][0] : details[firstKey];
        setCatError(`${firstKey.toUpperCase()}: ${errorMsg}`);
      } else {
        setCatError('Failed to create category. Please try again.');
      }
    } finally {
      setCatSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.category) {
      alert("Please select a category.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = new FormData();

      payload.append('name', formData.name.trim());
      if (formData.description) payload.append('description', formData.description.trim());
      if (formData.weight) payload.append('weight', formData.weight.trim());

      payload.append('is_active', formData.is_active ? 'true' : 'false');
      payload.append('is_next_day_delivery', formData.is_next_day_delivery ? 'true' : 'false');
      payload.append('stock_unit', (formData.stock_unit || 'pcs').trim());
      payload.append('variants_text', (formData.variants_text || '').trim());
      payload.append('price', parseFloat(formData.price) || 0);
      payload.append('gst_rate', parseFloat(formData.gst_rate || 0));
      payload.append('discount_limit', parseInt(formData.discount_limit || 0, 10));
      payload.append('stock', parseFloat(formData.stock) || 0);
      
      if (formData.discount_price) {
        payload.append('discount_price', parseFloat(formData.discount_price));
      }

      payload.append('category', formData.category);
      // empty value clears the subcategory (server treats '' as null)
      payload.append('subcategory', formData.subcategory || '');
      payload.append('sku', formData.sku.trim());

      // A link typed into the URL box but not added with "+ Add URL" is included automatically
      let finalImageList = imageList;
      const pendingUrl = imageUrlInput.trim();
      if (pendingUrl) {
        const problem = imageUrlProblem(pendingUrl);
        if (problem) {
          alert(problem);
          setSubmitting(false);
          return;
        }
        finalImageList = [...imageList, { id: `url-${Date.now()}`, type: 'url', src: pendingUrl }];
        setImageList(finalImageList);
        setImageUrlInput('');
      }

      // Attach images and image order
      const primaryImg = finalImageList[0];
      if (primaryImg) {
        if (primaryImg.type === 'file' && primaryImg.file instanceof File) {
          payload.append('image', primaryImg.file);
        } else if (primaryImg.type === 'url' && primaryImg.src) {
          payload.append('image_url', primaryImg.src);
        }
      }

      const orderPayload = [];
      finalImageList.forEach((img) => {
        if (img.type === 'existing') {
          payload.append('keep_image_ids', img.id);
          orderPayload.push({ type: 'existing', id: img.id });
        } else if (img.type === 'file' && img.file instanceof File) {
          payload.append('images_files', img.file);
          orderPayload.push({ type: 'file' });
        } else if (img.type === 'url' && img.src) {
          payload.append('images_urls', img.src);
          orderPayload.push({ type: 'url', src: img.src });
        }
      });

      payload.append('image_order', JSON.stringify(orderPayload));

      if (primaryImg && primaryImg.type === 'existing') {
        payload.append('primary_image_id', primaryImg.id);
      }

      if (editingSlug) {
        await api.patch(`/catalog/products/${editingSlug}/`, payload);
        alert('Product updated successfully!');
      } else {
        await api.post('/catalog/products/', payload);
        alert('Product created successfully!');
      }

      setIsModalOpen(false);
      setEditingId(null);
      setEditingSlug(null);
      fetchData();
    } catch (err) {
      console.error('Error saving product:', err.response?.data || err);
      const d = err.response?.data;
      const fieldMsg = d && typeof d === 'object' && !d.detail
        ? Object.entries(d).map(([k, v]) => `${k}: ${Array.isArray(v) ? v[0] : v}`).join('\n')
        : '';
      alert(d?.detail || fieldMsg || 'Failed to save product.');
    } finally {
      setSubmitting(false);
    }
  };

  const parsedVariantChips = React.useMemo(() => {
    if (!formData.variants_text) return [];
    const chunks = formData.variants_text.split(/[,;]|\band\b/).map((c) => c.trim()).filter(Boolean);
    const list = [];
    for (const chunk of chunks) {
      const m = chunk.match(/^([^:\-–₹]+?)(?::\s*|\s*price\s*|\s*[\-–]\s*|\s*₹\s*)(\d+(?:\.\d+)?)(?:\s*(?::|\s*[\-–]\s*)\s*(\d+(?:\.\d+)?))?$/i);
      if (m) {
        const weight = m[1].trim();
        const price = parseFloat(m[2]);
        const discountPrice = m[3] ? parseFloat(m[3]) : null;
        list.push({ weight, price, discountPrice: discountPrice && discountPrice < price ? discountPrice : null });
      }
    }
    return list;
  }, [formData.variants_text]);

  return (
    <div className="font-poppins space-y-6">
      <style>{`
        input[type="number"]::-webkit-outer-spin-button,
        input[type="number"]::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input[type="number"] {
          -moz-appearance: textfield;
          appearance: textfield;
        }
      `}</style>
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <span className="text-[11px] font-extrabold text-emerald-500 uppercase tracking-widest block">Inventory Management</span>
          <h1 className="text-2xl font-black text-gray-800">Products Catalog</h1>
          <p className="text-xs text-gray-500 mt-0.5">Add, update, search, or remove items in inventory.</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsBulkModalOpen(true)}
            className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-600 font-bold text-xs px-4 py-2.5 rounded-xl transition border border-blue-100 cursor-pointer whitespace-nowrap"
          >
            <FiPackage className="text-base" /> Bulk Import
          </button>

          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition shadow-md cursor-pointer whitespace-nowrap"
          >
            <FiPlus className="text-base" /> Add Product
          </button>
        </div>
      </div>

      {/* KPI Stats Widgets */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4">
        <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-2 sm:gap-3">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl text-lg"><FiPackage /></div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Total Items</p>
            <p className="text-lg font-black text-gray-800">{stats.total}</p>
          </div>
        </div>

        <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-2 sm:gap-3">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl text-lg"><FiCheckCircle /></div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Active</p>
            <p className="text-lg font-black text-gray-800">{stats.active}</p>
          </div>
        </div>

        <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-2 sm:gap-3">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl text-lg"><FiAlertTriangle /></div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Low Stock (&le;10)</p>
            <p className="text-lg font-black text-amber-600">{stats.lowStock}</p>
          </div>
        </div>

        <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-2 sm:gap-3">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl text-lg"><FiXCircle /></div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Out of Stock</p>
            <p className="text-lg font-black text-rose-600">{stats.outOfStock}</p>
          </div>
        </div>
      </div>

      {/* Search Bar & Filters */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        {/* Search */}
        <div className="relative w-full sm:w-72 shrink-0">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, SKU or category..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-8 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <FiX />
            </button>
          )}
        </div>

        {/* Filters row */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedCategory}
            onChange={(e) => { setSelectedCategory(e.target.value); setSelectedSubcategory(''); }}
            className="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-emerald-500"
          >
            <option value="">All Categories</option>
            {mainCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>

          <select
            value={selectedSubcategory}
            onChange={(e) => setSelectedSubcategory(e.target.value)}
            disabled={!selectedCategory}
            className="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-emerald-500 disabled:opacity-40"
          >
            <option value="">All Subcategories</option>
            {subcategoriesOf(selectedCategory).map((sub) => (
              <option key={sub.id} value={sub.id}>{sub.name}</option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={unassignedOnly}
              onChange={(e) => setUnassignedOnly(e.target.checked)}
              className="accent-emerald-500"
            />
            No subcategory
          </label>

          <div className="flex bg-gray-50 p-1 rounded-xl border border-gray-200">
            {['ALL', 'ACTIVE', 'INACTIVE'].map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-emerald-600 shadow-sm'
                    : 'text-gray-400 hover:text-gray-700'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>


      {/* Products — Mobile Cards + Desktop Table */}
      {selectedIds.length > 0 && (
        <div className="sticky top-2 z-20 bg-gray-900 text-white p-3 rounded-2xl shadow-lg flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
          <span className="font-bold">{selectedIds.length} selected</span>
          <select
            value={assignTarget}
            onChange={(e) => setAssignTarget(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl bg-white text-gray-800 font-semibold text-xs outline-none"
          >
            <option value="">Move to subcategory...</option>
            {mainCategories.map((main) => (
              <optgroup key={main.id} label={main.name}>
                {subcategoriesOf(main.id).map((sub) => (
                  <option key={sub.id} value={sub.id}>{sub.name}</option>
                ))}
                <option value={`cat:${main.id}`}>{main.name} (no subcategory)</option>
              </optgroup>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleBulkAssign}
              disabled={!assignTarget || assigning || deletingSelected}
              className="flex-1 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 rounded-xl font-bold disabled:opacity-50 cursor-pointer"
            >
              {assigning ? 'Moving...' : 'Move'}
            </button>
            <button
              onClick={handleBulkDelete}
              disabled={deletingSelected || assigning}
              className="flex-1 px-4 py-2 bg-rose-600 hover:bg-rose-700 rounded-xl font-bold disabled:opacity-50 cursor-pointer"
            >
              {deletingSelected ? 'Deleting...' : `Delete ${selectedIds.length}`}
            </button>
            <button
              onClick={() => setSelectedIds([])}
              disabled={deletingSelected || assigning}
              className="px-3 py-2 bg-white/10 hover:bg-white/20 rounded-xl font-bold cursor-pointer disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center text-xs font-semibold text-gray-400">Loading catalog...</div>
      ) : loadError && filteredProducts.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center text-xs text-rose-500 font-semibold">
          {loadError} <button onClick={() => setRefreshKey((k) => k + 1)} className="underline font-bold cursor-pointer">Retry</button>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center text-xs text-gray-400">No products found.</div>
      ) : (
        <>
          {/* Select all products currently loaded */}
          <div className="flex items-center gap-2 px-1 py-2 text-xs font-semibold text-gray-600">
            <input
              type="checkbox"
              checked={allProductsSelected}
              onChange={toggleSelectAll}
              className="accent-emerald-500 w-4 h-4 cursor-pointer"
              aria-label="Select all loaded products"
            />
            <button type="button" onClick={toggleSelectAll} className="hover:text-emerald-600 cursor-pointer">
              {allProductsSelected ? 'Deselect all' : 'Select all'} ({filteredProducts.length})
            </button>
          </div>

          {/* ── Mobile Card Layout (hidden on sm+) ── */}
          <div className="grid grid-cols-1 gap-3 sm:hidden">
            {filteredProducts.map((item) => {
              const originalPrice = parseFloat(item.price);
              const discountPrice = item.discount_price ? parseFloat(item.discount_price) : null;
              const hasDiscount = discountPrice && discountPrice < originalPrice;
              const discountPct = hasDiscount
                ? Math.round(((originalPrice - discountPrice) / originalPrice) * 100)
                : 0;

              return (
                <div key={item.id} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs space-y-3">
                  {/* Row 1: image + name + status toggle */}
                  <div className="flex items-center gap-3">
                    <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggleSelected(item.id)} className="accent-emerald-500 w-4 h-4 shrink-0" aria-label="Select product" />
                    <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center text-xl overflow-hidden shrink-0">
                      {item.images?.[0]?.image ? (
                        <img src={item.images[0].image} alt="" className="w-full h-full object-cover" />
                      ) : '📦'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-gray-800 text-xs truncate">{item.name}</p>
                      <p className="text-[10px] text-emerald-600 font-semibold">
                        {item.category_detail?.name || 'Uncategorized'}
                        {item.subcategory_detail ? ` › ${item.subcategory_detail.name}` : <span className="text-amber-500"> › no subcategory</span>}
                      </p>
                      <p className="text-[10px] text-gray-400 truncate">{item.slug}</p>
                      <p className="text-[10px] font-semibold text-gray-500">
                        SKU: <span className="font-mono text-gray-700">{item.sku || '—'}</span>
                      </p>
                    </div>
                    <button
                      onClick={() => handleToggleActive(item)}
                      className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                        item.is_active
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {item.is_active ? <FiCheck /> : <FiPower />}
                      {item.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </div>

                  {/* Row 2: price + stock + gst */}
                  <div className="flex items-center gap-3 pt-2 border-t border-gray-50 text-xs flex-wrap">
                    <div>
                      {hasDiscount ? (
                        <div>
                          <div className="flex items-center gap-1">
                            <span className="font-extrabold text-emerald-600">₹{discountPrice}</span>
                            <span className="text-[10px] text-gray-400 line-through">₹{originalPrice}</span>
                          </div>
                          <span className="text-[9px] font-bold text-emerald-500">{discountPct}% OFF</span>
                        </div>
                      ) : (
                        <span className="font-bold text-gray-800">₹{originalPrice}</span>
                      )}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      item.stock === 0 ? 'bg-rose-50 text-rose-600'
                      : item.stock > 10 ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-amber-50 text-amber-600'
                    }`}>
                      {item.stock === 0 ? 'Out of Stock' : `${item.stock} in stock`}
                    </span>
                    <span className="text-[10px] text-gray-500 font-semibold">GST {item.gst_rate || 0}%</span>
                    <span className="text-[10px] text-gray-500 font-semibold">{item.weight || 'N/A'}</span>
                  </div>

                  {/* Row 3: actions */}
                  <div className="flex items-center justify-between pt-2 border-t border-gray-50">
                    <span className="text-[10px] text-gray-400">
                      {item.discount_limit && parseInt(item.discount_limit) > 0
                        ? `Limit: ${item.discount_limit} units`
                        : '∞ Unlimited discount'}
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleOpenEdit(item)}
                        className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                      >
                        <FiEdit2 className="text-sm" />
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(item)}
                        className="p-2 text-gray-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      >
                        <FiTrash2 className="text-sm" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Desktop Table View (hidden on mobile) ── */}
          <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-8">
                      <input
                        type="checkbox"
                        checked={allProductsSelected}
                        onChange={toggleSelectAll}
                        className="accent-emerald-500 w-4 h-4 cursor-pointer"
                        aria-label="Select all loaded products"
                      />
                    </th>
                    <th className="py-3.5 px-4">Item</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Weight</th>
                    <th className="py-3.5 px-4">Price / Offer</th>
                    <th className="py-3.5 px-4">Discount Limit</th>
                    <th className="py-3.5 px-4">GST</th>
                    <th className="py-3.5 px-4">Stock</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 text-xs">
                  {filteredProducts.map((item) => {
                    const originalPrice = parseFloat(item.price);
                    const discountPrice = item.discount_price ? parseFloat(item.discount_price) : null;
                    const hasDiscount = discountPrice && discountPrice < originalPrice;
                    const discountPct = hasDiscount
                      ? Math.round(((originalPrice - discountPrice) / originalPrice) * 100)
                      : 0;

                    return (
                      <tr key={item.id} className="hover:bg-gray-50/50 transition">
                        <td className="py-3.5 px-4">
                          <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggleSelected(item.id)} className="accent-emerald-500 w-4 h-4" aria-label="Select product" />
                        </td>
                        <td className="py-3.5 px-4 font-bold text-gray-800">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center text-lg overflow-hidden shrink-0">
                              {item.images?.[0]?.image ? (
                                <img src={item.images[0].image} alt="" className="w-full h-full object-cover" />
                              ) : '📦'}
                            </div>
                            <div>
                              <p className="font-bold text-gray-800 flex items-center gap-1.5 flex-wrap">
                                {item.name}
                                {item.is_next_day_delivery && (
                                  <span className="bg-blue-100 text-blue-700 text-[9px] px-1.5 py-0.5 rounded font-black">
                                    Next Day
                                  </span>
                                )}
                              </p>
                              <p className="text-[10px] text-gray-400">{item.slug}</p>
                              <p className="mt-0.5 text-[10px] font-semibold text-gray-500">
                                SKU: <span className="font-mono text-gray-700">{item.sku || '—'}</span>
                              </p>
                              {item.variants_text && (
                                <p className="text-[10px] text-emerald-600 font-mono mt-0.5 font-semibold">
                                  Variants: {item.variants_text}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-emerald-600">
                          {item.category_detail?.name || 'Uncategorized'}
                          <span className="block text-[10px] font-semibold text-gray-400">
                            {item.subcategory_detail ? item.subcategory_detail.name : <span className="text-amber-500">No subcategory</span>}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-gray-500 font-medium">{item.weight || 'N/A'}</td>
                        <td className="py-3.5 px-4">
                          {hasDiscount ? (
                            <div className="flex flex-col">
                              <div className="flex items-center gap-1.5">
                                <span className="font-extrabold text-emerald-600">₹{discountPrice}</span>
                                <span className="text-[10px] text-gray-400 line-through">₹{originalPrice}</span>
                              </div>
                              <span className="text-[9px] font-bold text-emerald-500">{discountPct}% OFF</span>
                            </div>
                          ) : (
                            <span className="font-bold text-gray-800">₹{originalPrice}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-gray-600">
                          {item.discount_limit && parseInt(item.discount_limit, 10) > 0
                            ? `${item.discount_limit} units`
                            : '∞ Unlimited'}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-gray-600">
                          {item.gst_rate ? `${item.gst_rate}%` : '0%'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            Number(item.stock) <= 0 ? 'bg-rose-50 text-rose-600'
                            : Number(item.stock) > 10 ? 'bg-emerald-50 text-emerald-600'
                            : 'bg-amber-50 text-amber-600'
                          }`}>
                            {Number(item.stock) <= 0 ? 'Out of Stock' : `${item.stock} ${item.stock_unit || ''} in stock`}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <button
                            onClick={() => handleToggleActive(item)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                              item.is_active
                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                            }`}
                          >
                            {item.is_active ? <FiCheck className="text-emerald-600" /> : <FiPower className="text-rose-600" />}
                            {item.is_active ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1">
                          <button
                            onClick={() => handleOpenEdit(item)}
                            className="p-2 text-gray-400 hover:text-blue-600 transition rounded-lg hover:bg-blue-50 cursor-pointer"
                          >
                            <FiEdit2 className="text-sm" />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(item)}
                            className="p-2 text-gray-400 hover:text-rose-500 transition rounded-lg hover:bg-rose-50 cursor-pointer"
                          >
                            <FiTrash2 className="text-sm" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Upload/Edit Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-none sm:rounded-3xl p-4 sm:p-6 shadow-2xl border-0 sm:border border-gray-100 h-full sm:h-auto sm:max-h-[90vh] overflow-y-auto font-poppins">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
              <div>
                <h3 className="text-base font-bold text-gray-800">
                  {editingId ? 'Edit Product' : 'Upload New Product'}
                </h3>
                <p className="text-xs text-gray-400">
                  {editingId ? 'Update product info and pricing' : 'Fill in product details for storefront display'}
                </p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-50 cursor-pointer">
                <FiX />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Product Title</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="e.g. Fresh Organic Bananas"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Price (₹)</label>
                  <input
                    type="number"
                    name="price"
                    value={formData.price}
                    onChange={handleInputChange}
                    min="0"
                    onWheel={(e) => e.currentTarget.blur()}
                    onKeyDown={(e) => { if (["-", "e", "E", "+"].includes(e.key)) e.preventDefault(); }}
                    placeholder="100"
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Discount Price (₹)</label>
                  <input
                    type="number"
                    name="discount_price"
                    value={formData.discount_price}
                    onChange={handleInputChange}
                    min="0"
                    onWheel={(e) => e.currentTarget.blur()}
                    onKeyDown={(e) => { if (["-", "e", "E", "+"].includes(e.key)) e.preventDefault(); }}
                    placeholder="80 (Optional)"
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Per-Customer Discount Limit */}
              {formData.discount_price && parseFloat(formData.discount_price) > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base">🎯</span>
                    <div>
                      <p className="text-[11px] font-extrabold text-amber-800 uppercase tracking-wider">Per-Customer Discount Limit</p>
                      <p className="text-[10px] text-amber-600">Max discounted units each customer can buy before price reverts to ₹{formData.price}</p>
                    </div>
                  </div>

                  {/* Quick pick buttons */}
                  <div className="flex flex-wrap gap-1.5">
                    {[['∞ Unlimited', '0'], ['1 unit', '1'], ['2 units', '2'], ['3 units', '3'], ['5 units', '5'], ['10 units', '10']].map(([label, val]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, discount_limit: val }))}
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${
                          formData.discount_limit === val
                            ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-amber-100 hover:border-amber-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Manual input */}
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      name="discount_limit"
                      value={formData.discount_limit}
                      onChange={handleInputChange}
                      min="0"
                      onWheel={(e) => e.currentTarget.blur()}
                      onKeyDown={(e) => { if (["-", "e", "E", "+"].includes(e.key)) e.preventDefault(); }}
                      placeholder="0 = unlimited"
                      className="flex-1 px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs font-bold focus:outline-none focus:border-amber-500"
                    />
                    <span className="text-[10px] text-amber-700 font-bold shrink-0">units max / customer</span>
                  </div>

                  <p className="text-[10px] text-amber-700 font-semibold">
                    {!formData.discount_limit || formData.discount_limit === '0'
                      ? '∞ No limit — discount applies to all items purchased by any customer'
                      : `Each customer gets ₹${formData.discount_price} for up to ${formData.discount_limit} unit(s). Extra units will cost ₹${formData.price}.`
                    }
                  </p>
                </div>
              )}

              {/* GST Rate, Stock & Stock Scale */}
              <div className="grid grid-cols-1 xs:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">GST Rate (%)</label>
                  <select
                    name="gst_rate"
                    value={formData.gst_rate}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-emerald-500"
                    required
                  >
                    <option value="0">0% (Exempted)</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Stock Quantity</label>
                  <input
                    type="number"
                    step="0.01"
                    name="stock"
                    value={formData.stock}
                    onChange={handleInputChange}
                    min="0"
                    onWheel={(e) => e.currentTarget.blur()}
                    onKeyDown={(e) => { if (["-", "e", "E", "+"].includes(e.key)) e.preventDefault(); }}
                    placeholder="e.g. 10 or 50"
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Stock Scale / Unit</label>
                  <input
                    type="text"
                    name="stock_unit"
                    value={formData.stock_unit}
                    onChange={handleInputChange}
                    placeholder="kg, g, L, ml, pcs"
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">
                  Variants (Weight, Price & Optional Discount Price)
                </label>
                <input
                  type="text"
                  name="variants_text"
                  value={formData.variants_text}
                  onChange={handleInputChange}
                  placeholder="e.g. 1kg: 60: 50, 500g: 35: 30, 250g: 20"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 font-mono"
                />
                <p className="text-[10px] text-gray-400 mt-1 leading-relaxed">
                  Format: <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-700 font-bold">Weight: Price</code> or with discount: <code className="bg-emerald-50 px-1 py-0.5 rounded text-emerald-700 font-bold">Weight: Price: DiscountPrice</code>
                  <br />
                  Example: <code className="bg-gray-100 px-1 py-0.5 rounded font-mono font-bold text-gray-700">1kg: 60: 50, 500g: 35: 30, 250g: 20</code> (1kg sells for ₹50 with MRP ₹60; 250g sells for ₹20).
                </p>

                {/* Live parsed preview chips */}
                {parsedVariantChips.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 p-2.5 bg-emerald-50/50 border border-emerald-100 rounded-xl">
                    <span className="text-[10px] font-bold text-emerald-800 self-center mr-1">Preview:</span>
                    {parsedVariantChips.map((chip, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5 bg-white border border-emerald-200 rounded-lg px-2 py-1 text-[11px] shadow-2xs">
                        <span className="font-bold text-gray-800">{chip.weight}</span>
                        {chip.discountPrice ? (
                          <>
                            <span className="text-gray-400 line-through text-[10px]">₹{chip.price}</span>
                            <span className="font-black text-emerald-600">₹{chip.discountPrice}</span>
                            <span className="text-[9px] bg-emerald-100 text-emerald-800 font-black px-1 rounded">
                              {Math.round(((chip.price - chip.discountPrice) / chip.price) * 100)}% OFF
                            </span>
                          </>
                        ) : (
                          <span className="font-black text-emerald-600">₹{chip.price}</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Default Weight / Unit Display</label>
                <input
                  type="text"
                  name="weight"
                  value={formData.weight}
                  onChange={handleInputChange}
                  placeholder="e.g. 500g or 1 kg"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Main Category</label>
                  <button
                    type="button"
                    onClick={() => handleOpenCreateCategory('')}
                    className="text-[10px] font-bold text-emerald-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    + New Category
                  </button>
                </div>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  required
                >
                  <option value="">-- Select Category --</option>
                  {mainCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}{cat.is_active ? '' : ' (inactive)'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Subcategory</label>
                  {formData.category && (
                    <button
                      type="button"
                      onClick={() => handleOpenCreateCategory(formData.category)}
                      className="text-[10px] font-bold text-emerald-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      + New Subcategory
                    </button>
                  )}
                </div>
                <select
                  name="subcategory"
                  value={formData.subcategory}
                  onChange={handleInputChange}
                  disabled={!formData.category}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                >
                  <option value="">{formData.category ? '-- No subcategory --' : 'Select a main category first'}</option>
                  {subcategoriesOf(formData.category).map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}{sub.is_active ? '' : ' (inactive)'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">SKU <span className="normal-case font-medium text-gray-400">(optional, unique)</span></label>
                <input
                  type="text"
                  name="sku"
                  value={formData.sku}
                  onChange={handleInputChange}
                  maxLength={64}
                  placeholder="e.g. APL-001"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Description</label>
                <textarea
                  name="description"
                  rows="3"
                  value={formData.description}
                  onChange={handleInputChange}
                  placeholder="Short description about freshness or origin..."
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                ></textarea>
              </div>

              {/* Active & Next Day Delivery Checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 bg-gray-50 p-3 rounded-xl border border-gray-200">
                  <input
                    type="checkbox"
                    id="is_active"
                    name="is_active"
                    checked={formData.is_active}
                    onChange={handleInputChange}
                    className="w-4 h-4 text-emerald-600 rounded accent-emerald-500 cursor-pointer"
                  />
                  <label htmlFor="is_active" className="text-xs font-bold text-gray-700 cursor-pointer">
                    Is Active (Visible on Public Storefront)
                  </label>
                </div>

                <div className="flex items-center gap-2 bg-blue-50/70 p-3 rounded-xl border border-blue-200">
                  <input
                    type="checkbox"
                    id="is_next_day_delivery"
                    name="is_next_day_delivery"
                    checked={formData.is_next_day_delivery}
                    onChange={handleInputChange}
                    className="w-4 h-4 text-blue-600 rounded accent-blue-500 cursor-pointer"
                  />
                  <label htmlFor="is_next_day_delivery" className="text-xs font-bold text-blue-900 cursor-pointer">
                    ⚡ Next Day Delivery (Show 'Next Day Delivery' badge on product card)
                  </label>
                </div>
              </div>

              {/* ── Unified Image Manager ── */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Product Images</label>
                  <span className="text-[10px] text-gray-400">{imageList.length} image{imageList.length !== 1 ? 's' : ''} · Drag to reorder · ⭐ = Primary</span>
                </div>

                {/* Unified draggable image grid */}
                {imageList.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {imageList.map((img, idx) => (
                      <div
                        key={img.id}
                        draggable
                        onDragStart={(e) => {
                          setDragIdx(idx);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragIdx === null || dragIdx === idx) return;
                          setImageList(prev => {
                            const next = [...prev];
                            const [moved] = next.splice(dragIdx, 1);
                            next.splice(idx, 0, moved);
                            return next;
                          });
                          setDragIdx(null);
                        }}
                        onDragEnd={() => setDragIdx(null)}
                        className={`relative group rounded-xl overflow-hidden border-2 transition-all select-none ${
                          dragIdx === idx ? 'opacity-40 scale-95 cursor-grabbing' :
                          idx === 0 ? 'border-emerald-500 cursor-grab' : 'border-gray-200 cursor-grab hover:border-gray-400'
                        }`}
                      >
                        <img
                          src={img.src}
                          alt=""
                          className="w-full aspect-square object-cover pointer-events-none"
                          onError={(e) => { e.target.src = 'https://via.placeholder.com/80?text=?'; }}
                        />
                        {/* Position badge */}
                        <div className={`absolute top-1 left-1 w-5 h-5 rounded-full text-[9px] font-black flex items-center justify-center shadow pointer-events-none ${
                          idx === 0 ? 'bg-emerald-500 text-white' : 'bg-black/60 text-white'
                        }`}>
                          {idx === 0 ? '⭐' : idx + 1}
                        </div>
                        {/* Type badge */}
                        <div className={`absolute bottom-0 left-0 right-0 text-white text-[8px] font-black text-center py-0.5 pointer-events-none ${
                          img.type === 'existing' ? 'bg-gray-700/70' :
                          img.type === 'url' ? 'bg-blue-500/80' : 'bg-purple-500/80'
                        }`}>
                          {idx === 0 ? 'PRIMARY' : img.type === 'existing' ? 'SAVED' : img.type === 'url' ? 'URL' : 'NEW'}
                        </div>
                        {/* Delete button */}
                        <button
                          type="button"
                          onClick={() => {
                            if (img.type === 'file' && img.src?.startsWith('blob:')) URL.revokeObjectURL(img.src);
                            setImageList(prev => prev.filter((_, i) => i !== idx));
                          }}
                          className="absolute top-1 right-1 bg-rose-500 text-white rounded-full w-5 h-5 flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer z-10"
                        >
                          <FiX className="text-[9px]" />
                        </button>
                        {/* Drag hint */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition pointer-events-none">
                          <div className="bg-black/40 text-white rounded-lg px-2 py-1 text-[9px] font-bold flex items-center gap-1">
                            <FiMove className="text-[9px]" /> Drag
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add via File Upload */}
                <label className="flex items-center justify-center gap-2 w-full py-3 border-2 border-dashed border-gray-200 rounded-xl text-xs font-bold text-gray-500 hover:border-emerald-400 hover:text-emerald-600 hover:bg-emerald-50 transition cursor-pointer">
                  <FiImage className="text-sm" />
                  {imageList.length === 0 ? 'Upload Image File(s)' : 'Upload More Files'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      const entries = files.map(file => ({
                        id: `file-${Date.now()}-${Math.random()}`,
                        type: 'file',
                        src: URL.createObjectURL(file),
                        file,
                      }));
                      setImageList(prev => [...prev, ...entries]);
                      e.target.value = '';
                    }}
                  />
                </label>

                {/* Add via URL */}
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="Paste image URL (https://...)"
                    className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addImageUrl();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={addImageUrl}
                    className="px-3 py-2 bg-blue-50 text-blue-600 font-bold text-xs rounded-xl border border-blue-200 hover:bg-blue-100 transition cursor-pointer shrink-0"
                  >
                    + Add URL
                  </button>
                </div>

                {imageList.length > 0 && (
                  <p className="text-[10px] text-gray-400 text-center">
                    💡 Drag images to reorder · First image becomes primary · Click ✕ to remove
                  </p>
                )}
              </div>

              <div className="pt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-1/2 py-3 bg-gray-100 hover:bg-gray-200 font-bold text-xs text-gray-600 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-1/2 py-3 bg-emerald-500 hover:bg-emerald-600 font-bold text-xs text-white rounded-xl transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : editingId ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {!loading && hasMore && (
        <div className="flex justify-center">
          <button
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="px-6 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold text-xs rounded-xl shadow-sm disabled:opacity-60 cursor-pointer"
          >
            {loadingMore ? 'Loading...' : 'Load more products'}
          </button>
        </div>
      )}

      {/* Bulk Import Modal (CSV / Excel / Google Sheet) */}
      <BulkImportModal
        open={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        onImported={fetchData}
      />

      {/* Category Creation Modal */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl border-0 sm:border border-gray-100 font-poppins space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <div>
                <h3 className="text-sm font-bold text-gray-800">{catParent ? 'Create New Subcategory' : 'Create New Category'}</h3>
                <p className="text-[11px] text-gray-400">
                  {catParent ? `It will be created under ${categories.find((c) => c.id === catParent)?.name || 'the selected category'}.` : 'Add a new category to organize items.'}
                </p>
              </div>
              <button 
                type="button" 
                onClick={() => setIsCategoryModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-50 cursor-pointer"
              >
                <FiX />
              </button>
            </div>

            {catError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium">
                {catError}
              </div>
            )}

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Category Name</label>
                <input
                  type="text"
                  placeholder="e.g. Vegetables, Dairy & Eggs"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 font-medium"
                  required
                  autoFocus
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="w-1/2 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={catSubmitting}
                  className="w-1/2 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {catSubmitting ? 'Adding...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductManagementPage;