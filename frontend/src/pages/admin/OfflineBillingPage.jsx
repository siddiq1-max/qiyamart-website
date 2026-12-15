import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  FiSearch, 
  FiPlus, 
  FiMinus, 
  FiTrash2, 
  FiPrinter, 
  FiCheckCircle, 
  FiAlertCircle, 
  FiUser, 
  FiPhone, 
  FiDollarSign, 
  FiShoppingBag, 
  FiClock, 
  FiRefreshCw, 
  FiTag, 
  FiLayers, 
  FiX, 
  FiCheck,
  FiFileText,
  FiEdit2,
  FiSliders,
  FiZap,
  FiPause,
  FiPlay,
  FiCornerDownLeft,
  FiList,
  FiGrid
} from 'react-icons/fi';
import api from '../../services/api';
import { usePopup } from '../../context/PopupContext';
import ThermalReceiptModal from '../../components/admin/ThermalReceiptModal';

// Soft audio feedback for barcode scans and additions
function playBeep() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (e) {}
}

// Calculate stock unit multiplier
function getUnitMultiplier(variantWeight, stockUnit) {
  const vw = String(variantWeight || '').toLowerCase().replace(/\s+/g, '');
  const su = String(stockUnit || 'pcs').toLowerCase().trim();

  const match = vw.match(/^([\d.]+)\s*([a-zA-Z]+)?$/);
  if (!match) return 1.0;

  const val = parseFloat(match[1]);
  if (isNaN(val)) return 1.0;
  const unit = match[2] || '';

  if (su === 'kg') {
    if (unit === 'kg') return val;
    if (['g', 'gm', 'gms', 'gram', 'grams'].includes(unit)) return val / 1000.0;
  } else if (['g', 'gm', 'gram'].includes(su)) {
    if (unit === 'kg') return val * 1000.0;
    if (['g', 'gm', 'gms', 'gram', 'grams'].includes(unit)) return val;
  } else if (['l', 'ltr', 'litre', 'liter'].includes(su)) {
    if (['l', 'ltr', 'litre', 'liter'].includes(unit)) return val;
    if (['ml', 'milliliter', 'millilitre'].includes(unit)) return val / 1000.0;
  } else if (su === 'ml') {
    if (['l', 'ltr'].includes(unit)) return val * 1000.0;
    if (unit === 'ml') return val;
  }

  return unit === su ? val : 1.0;
}

export default function OfflineBillingPage() {
  const { showConfirm, showSuccess, showError, showWarning, showInfo } = usePopup();

  // Catalog State
  const [products, setProducts] = useState([]);
  const [initialProducts, setInitialProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');

  // Active Billing Cart
  const [cartItems, setCartItems] = useState([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [discountAmount, setDiscountAmount] = useState('');
  const [cashTendered, setCashTendered] = useState('');
  const [isOfficialSale, setIsOfficialSale] = useState(true); // Default checked (Official Sale / Tax Invoice)
  const [catalogViewMode, setCatalogViewMode] = useState(() => {
    try {
      return localStorage.getItem('pos_catalog_view_mode') || 'list';
    } catch {
      return 'list';
    }
  });

  const handleSetCatalogViewMode = (mode) => {
    setCatalogViewMode(mode);
    try {
      localStorage.setItem('pos_catalog_view_mode', mode);
    } catch {}
  };

  // Held Bills / Park Cart (stored in localStorage)
  const [heldBills, setHeldBills] = useState(() => {
    try {
      const saved = localStorage.getItem('qiyam_pos_held_bills');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showHeldBillsModal, setShowHeldBillsModal] = useState(false);

  // Variant/Weight Custom Modal
  const [selectedProductForModal, setSelectedProductForModal] = useState(null);
  const [modalVariantWeight, setModalVariantWeight] = useState('');
  const [modalCustomVal, setModalCustomVal] = useState('100');
  const [modalCustomUnit, setModalCustomUnit] = useState('g');
  const [modalQuantity, setModalQuantity] = useState(1);
  const [modalPrice, setModalPrice] = useState('');

  // Quick Custom Item Modal
  const [showCustomItemModal, setShowCustomItemModal] = useState(false);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [customItemQty, setCustomItemQty] = useState(1);
  const [customItemGst, setCustomItemGst] = useState('0');

  // Tabs & Processing
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recentBills, setRecentBills] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [activeTab, setActiveTab] = useState('billing'); // 'billing' | 'recent'
  const [recentSearchTerm, setRecentSearchTerm] = useState('');
  const [recentPaymentFilter, setRecentPaymentFilter] = useState('');

  // Thermal Receipt Modal
  const [receiptOrder, setReceiptOrder] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [autoPrintReceipt, setAutoPrintReceipt] = useState(false);

  // Search input ref for instant barcode scanning autofocus
  const searchInputRef = useRef(null);

  // Save held bills to localStorage whenever updated
  useEffect(() => {
    try {
      localStorage.setItem('qiyam_pos_held_bills', JSON.stringify(heldBills));
    } catch (e) {}
  }, [heldBills]);

  // Fetch Products & Categories (initial latest 24 items)
  const fetchProducts = async () => {
    setLoadingProducts(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        api.get('/catalog/products/?limit=24&include_inactive=true'),
        api.get('/catalog/categories/'),
      ]);
      const prods = prodRes.data.results || prodRes.data || [];
      const cats = catRes.data.results || catRes.data || [];
      setInitialProducts(prods);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      console.error('Failed to load products for POS:', err);
    } finally {
      setLoadingProducts(false);
    }
  };

  // Server-side product search across all products in inventory
  const performServerSearch = async (term, category) => {
    if (!term && !category) {
      if (initialProducts.length > 0) {
        setProducts(initialProducts);
      }
      return;
    }
    setIsSearching(true);
    try {
      const params = { limit: 50, include_inactive: 'true' };
      if (term) params.search = term;
      if (category) params.category = category;
      const res = await api.get('/catalog/products/', { params });
      const results = res.data.results || res.data || [];
      setProducts(results);
    } catch (err) {
      console.error('Server product search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  // Debounced server search when typing in search or switching category
  useEffect(() => {
    const term = searchTerm.trim();
    if (!term && !selectedCategory) {
      if (initialProducts.length > 0) {
        setProducts(initialProducts);
      }
      return;
    }

    const timer = setTimeout(() => {
      performServerSearch(term, selectedCategory);
    }, 280);

    return () => clearTimeout(timer);
  }, [searchTerm, selectedCategory]);

  const handleClearSearch = () => {
    setSearchTerm('');
    if (!selectedCategory && initialProducts.length > 0) {
      setProducts(initialProducts);
    } else if (selectedCategory) {
      performServerSearch('', selectedCategory);
    }
    searchInputRef.current?.focus();
  };

  const handleCategorySelect = (catName) => {
    if (selectedCategory === catName) {
      setSelectedCategory('');
      if (!searchTerm.trim() && initialProducts.length > 0) {
        setProducts(initialProducts);
      }
    } else {
      setSelectedCategory(catName);
    }
  };

  // Fetch Recent Offline Orders & combine with local quotations
  const fetchRecentBills = async () => {
    setLoadingRecent(true);
    try {
      const res = await api.get('/orders/admin/?order_type=OFFLINE');
      const apiOrders = Array.isArray(res.data) ? res.data : res.data.results || [];
      let storedQuotes = [];
      try {
        storedQuotes = JSON.parse(localStorage.getItem('pos_recent_quotations') || '[]');
      } catch (e) {
        storedQuotes = [];
      }
      const combined = [...storedQuotes, ...apiOrders].sort(
        (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
      );
      setRecentBills(combined.slice(0, 40));
    } catch (err) {
      console.error('Failed to fetch recent offline bills:', err);
    } finally {
      setLoadingRecent(false);
    }
  };

  useEffect(() => {
    fetchProducts();
    fetchRecentBills();
    // Autofocus search on load
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // F2 or '/' to focus search (when not in an input)
      if (e.key === 'F2' || (e.key === '/' && document.activeElement?.tagName !== 'INPUT')) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } 
      // Ctrl + Enter: Charge & Print
      else if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        if (cartItems.length > 0 && !isSubmitting) {
          handleCreateBill(true);
        }
      }
      // F4: Hold / Park current bill
      else if (e.key === 'F4') {
        e.preventDefault();
        if (cartItems.length > 0) {
          handleHoldBill();
        } else if (heldBills.length > 0) {
          setShowHeldBillsModal(true);
        }
      }
      // Ctrl + 1: Cash, Ctrl + 2: UPI, Ctrl + 3: Card
      else if (e.ctrlKey && e.key === '1') {
        e.preventDefault();
        setPaymentMethod('CASH');
      } else if (e.ctrlKey && e.key === '2') {
        e.preventDefault();
        setPaymentMethod('UPI');
      } else if (e.ctrlKey && e.key === '3') {
        e.preventDefault();
        setPaymentMethod('CARD');
      }
      // Escape: Close modals or clear search
      else if (e.key === 'Escape') {
        if (showCustomItemModal) setShowCustomItemModal(false);
        else if (selectedProductForModal) setSelectedProductForModal(null);
        else if (showHeldBillsModal) setShowHeldBillsModal(false);
        else if (searchTerm) handleClearSearch();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cartItems, isSubmitting, heldBills, showCustomItemModal, selectedProductForModal, showHeldBillsModal, searchTerm]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return products.filter((prod) => {
      const matchesCategory = !selectedCategory || prod.category === selectedCategory || prod.category_detail?.name === selectedCategory;
      if (!matchesCategory) return false;

      if (!term) return true;
      const name = (prod.name || '').toLowerCase();
      const sku = (prod.sku || '').toLowerCase();
      const barcode = (prod.barcode || '').toLowerCase();
      return name.includes(term) || sku.includes(term) || barcode.includes(term);
    });
  }, [products, searchTerm, selectedCategory]);

  // Filtered Recent Bills (search by bill #, customer, phone, items, amount)
  const filteredRecentBills = useMemo(() => {
    const term = recentSearchTerm.toLowerCase().trim();
    return recentBills.filter((ord) => {
      if (recentPaymentFilter === 'QUOTATION') {
        if (!ord.is_quotation) return false;
      } else if (recentPaymentFilter) {
        if (ord.is_quotation || String(ord.payment_method || '').toUpperCase() !== recentPaymentFilter) {
          return false;
        }
      }
      if (!term) return true;

      const idStr = String(ord.id || '').toLowerCase();
      const shortId = idStr.slice(0, 8);
      const custName = String(ord.offline_customer_name || (ord.order_type === 'OFFLINE' ? 'Walk-in Customer' : ord.customer_name) || '').toLowerCase();
      const custPhone = String(ord.offline_customer_phone || (ord.order_type === 'OFFLINE' ? '' : ord.phone_number) || '').toLowerCase();
      const method = String(ord.payment_method || '').toLowerCase();
      const totalStr = String(ord.total || '');
      const itemNames = (ord.items || [])
        .map((it) => (it.product_name || it.product?.name || it.variant_weight || '').toLowerCase())
        .join(' ');

      return (
        idStr.includes(term) ||
        shortId.includes(term) ||
        custName.includes(term) ||
        custPhone.includes(term) ||
        method.includes(term) ||
        (ord.is_quotation && 'quotation'.includes(term)) ||
        totalStr.includes(term) ||
        itemNames.includes(term)
      );
    });
  }, [recentBills, recentSearchTerm, recentPaymentFilter]);

  // 1-Click Fast Add of a product (default unit / pack)
  const handleQuickAdd = (product, specificVariant = null, specificPrice = null, addQuantity = 1) => {
    playBeep();
    const quantityToAdd = Math.max(1, parseInt(addQuantity, 10) || 1);
    const su = String(product.stock_unit || 'pcs').toLowerCase();

    let variantWeight = specificVariant;
    let unitPrice = specificPrice;

    if (!variantWeight) {
      if (Array.isArray(product.variants) && product.variants.length > 0) {
        variantWeight = product.variants[0].weight || '';
        unitPrice = parseFloat(product.variants[0].discount_price || product.variants[0].price || product.price);
      } else if (product.weight) {
        variantWeight = product.weight;
        unitPrice = parseFloat(product.discount_price || product.price || 0);
      } else {
        variantWeight = (su === 'kg' || su === 'g') ? '1kg' : (su === 'l' || su === 'ml') ? '1L' : '1 pc';
        unitPrice = parseFloat(product.discount_price || product.price || 0);
      }
    }

    if (unitPrice === null || unitPrice === undefined) {
      const mult = getUnitMultiplier(variantWeight, su);
      const basePrice = parseFloat(product.discount_price || product.price || 0);
      unitPrice = mult !== 1.0 ? parseFloat((basePrice * mult).toFixed(2)) : basePrice;
    }

    const mult = getUnitMultiplier(variantWeight, su);
    const cartKey = `${product.id}_${variantWeight}`;

    setCartItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.key === cartKey);
      if (existingIdx > -1) {
        return prev.map((it, idx) =>
          idx === existingIdx ? { ...it, quantity: it.quantity + quantityToAdd } : it
        );
      }
      return [
        ...prev,
        {
          key: cartKey,
          product_id: product.id,
          name: product.name,
          variant_weight: variantWeight,
          unit_multiplier: mult,
          quantity: quantityToAdd,
          price: unitPrice,
          gst_rate: parseFloat(product.gst_rate || 0),
          stock_unit: product.stock_unit || 'pcs',
          current_stock: parseFloat(product.stock || 0),
          product_ref: product, // keep reference for in-cart variant switcher
        },
      ];
    });

    // Re-focus search for continuous scanning
    searchInputRef.current?.focus();
  };

  // Instant Barcode Scan Handler (triggers when Enter is hit in search input)
  const handleBarcodeEnter = async (e) => {
    if (e.key === 'Enter' && searchTerm.trim()) {
      e.preventDefault();
      const query = searchTerm.trim();
      const queryLower = query.toLowerCase();

      // 1. Check local loaded products first
      const exactMatch = products.find(
        (p) =>
          (p.barcode && p.barcode.toLowerCase() === queryLower) ||
          (p.sku && p.sku.toLowerCase() === queryLower)
      );

      if (exactMatch) {
        handleQuickAdd(exactMatch);
        handleClearSearch();
        return;
      }

      if (filteredProducts.length === 1) {
        handleQuickAdd(filteredProducts[0]);
        handleClearSearch();
        return;
      }

      // 2. Query backend directly across entire product database
      try {
        setIsSearching(true);
        const res = await api.get('/catalog/products/', {
          params: { search: query, limit: 10, include_inactive: 'true' }
        });
        const results = res.data.results || res.data || [];
        if (results.length > 0) {
          const barcodeMatch = results.find(
            (p) =>
              (p.barcode && p.barcode.toLowerCase() === queryLower) ||
              (p.sku && p.sku.toLowerCase() === queryLower)
          );
          if (barcodeMatch) {
            handleQuickAdd(barcodeMatch);
            handleClearSearch();
          } else if (results.length === 1) {
            handleQuickAdd(results[0]);
            handleClearSearch();
          } else {
            setProducts(results);
          }
        } else {
          showWarning(`No product found for "${query}"`, 'Product Not Found');
        }
      } catch (err) {
        console.error('Direct barcode lookup error:', err);
      } finally {
        setIsSearching(false);
      }
    }
  };

  // Add Custom / Uncataloged Item
  const handleAddCustomItem = (nameParam = null, priceParam = null, qtyParam = 1, gstParam = null) => {
    const name = nameParam || customItemName.trim() || 'Store Item';
    const price = priceParam !== null ? parseFloat(priceParam) : (parseFloat(customItemPrice) || 0);
    const qty = parseInt(qtyParam) || 1;
    const gstRate = gstParam !== null ? parseFloat(gstParam) : (parseFloat(customItemGst) || 0);

    if (isNaN(price) || price < 0) {
      showError('Please enter a valid price for the item.', 'Invalid Price');
      return;
    }

    playBeep();
    const cartKey = `custom_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    setCartItems((prev) => [
      ...prev,
      {
        key: cartKey,
        product_id: 'custom',
        is_custom: true,
        name: name,
        variant_weight: name,
        unit_multiplier: 0.0,
        quantity: qty,
        price: price,
        gst_rate: gstRate,
        stock_unit: 'pcs',
        current_stock: 999,
      },
    ]);

    setCustomItemName('');
    setCustomItemPrice('');
    setCustomItemQty(1);
    setCustomItemGst('0');
    setShowCustomItemModal(false);
    searchInputRef.current?.focus();
  };

  // Quick Preset Add for Counter Essentials (Carry bags, loose eggs, etc.)
  const handleQuickPreset = (presetName, presetPrice) => {
    handleAddCustomItem(presetName, presetPrice, 1);
  };

  // Hold Current Bill (Park Cart)
  const handleHoldBill = () => {
    if (cartItems.length === 0) return;

    const newHeldBill = {
      id: `held_${Date.now()}`,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim(),
      paymentMethod,
      discountAmount,
      cartItems,
      isOfficialSale,
      total: grandTotal,
    };

    setHeldBills((prev) => [newHeldBill, ...prev]);
    // Reset active cart
    setCartItems([]);
    setDiscountAmount('');
    setCashTendered('');
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    playBeep();
    showSuccess(`Bill for "${newHeldBill.customerName}" held. You can resume it anytime.`, 'Bill Parked');
    searchInputRef.current?.focus();
  };

  // Resume a Held Bill
  const handleResumeBill = (heldId) => {
    const target = heldBills.find((b) => b.id === heldId);
    if (!target) return;

    // If current cart is not empty, park it first
    if (cartItems.length > 0) {
      const autoParked = {
        id: `held_${Date.now()}`,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
        customerName: customerName.trim() || 'Walk-in Customer',
        customerPhone: customerPhone.trim(),
        paymentMethod,
        discountAmount,
        cartItems,
        isOfficialSale,
        total: grandTotal,
      };
      setHeldBills((prev) => [autoParked, ...prev.filter((b) => b.id !== heldId)]);
    } else {
      setHeldBills((prev) => prev.filter((b) => b.id !== heldId));
    }

    setCartItems(target.cartItems || []);
    setCustomerName(target.customerName || 'Walk-in Customer');
    setCustomerPhone(target.customerPhone || '');
    if (typeof target.isOfficialSale === 'boolean') {
      setIsOfficialSale(target.isOfficialSale);
    }
    setPaymentMethod(target.paymentMethod || 'CASH');
    setDiscountAmount(target.discountAmount || '');
    setCashTendered('');
    setShowHeldBillsModal(false);
    playBeep();
    showInfo(`Resumed bill for ${target.customerName}.`, 'Bill Resumed');
    searchInputRef.current?.focus();
  };

  // Delete a Held Bill with Confirmation Popup
  const handleDeleteHeldBill = async (heldId) => {
    const confirmed = await showConfirm({
      title: 'Discard Held Bill?',
      message: 'Are you sure you want to discard this parked bill? This cannot be undone.',
      confirmText: 'Yes, Discard',
      cancelText: 'Keep Bill',
      isDestructive: true,
    });
    if (confirmed) {
      setHeldBills((prev) => prev.filter((b) => b.id !== heldId));
      showInfo('Parked bill discarded.', 'Discarded');
    }
  };

  // Open Detailed Measurement Modal (for loose weight/volume like 340g)
  const openVariantModal = (product) => {
    setSelectedProductForModal(product);
    setModalQuantity(1);

    const su = String(product.stock_unit || 'pcs').toLowerCase();
    let initialWeight = '';
    let initialPrice = parseFloat(product.discount_price || product.price || 0);

    if (Array.isArray(product.variants) && product.variants.length > 0) {
      const firstVar = product.variants[0];
      initialWeight = firstVar.weight || '';
      initialPrice = parseFloat(firstVar.discount_price || firstVar.price || product.price);
    } else {
      if (su === 'kg' || su === 'g') {
        initialWeight = '1kg';
        setModalCustomVal('100');
        setModalCustomUnit('g');
      } else if (su === 'l' || su === 'ml') {
        initialWeight = '1L';
        setModalCustomVal('500');
        setModalCustomUnit('ml');
      } else {
        initialWeight = '1 pc';
        setModalCustomVal('1');
        setModalCustomUnit('pcs');
      }
    }
    setModalVariantWeight(initialWeight);
    setModalPrice(initialPrice.toFixed(2));
  };

  // Quick preset buttons for a product card
  const getCardQuickPills = (product) => {
    if (Array.isArray(product.variants) && product.variants.length > 0) {
      return product.variants.slice(0, 4).map((v) => ({
        label: v.weight,
        weight: v.weight,
        price: parseFloat(v.discount_price || v.price),
      }));
    }

    const su = String(product.stock_unit || 'pcs').toLowerCase();
    const basePrice = parseFloat(product.discount_price || product.price || 0);

    if (su === 'kg' || su === 'g') {
      return [
        { label: '100g', weight: '100g', price: (basePrice * 0.1).toFixed(2) },
        { label: '250g', weight: '250g', price: (basePrice * 0.25).toFixed(2) },
        { label: '500g', weight: '500g', price: (basePrice * 0.5).toFixed(2) },
        { label: '1kg', weight: '1kg', price: basePrice.toFixed(2) },
      ];
    }
    if (su === 'l' || su === 'ml') {
      return [
        { label: '200ml', weight: '200ml', price: (basePrice * 0.2).toFixed(2) },
        { label: '500ml', weight: '500ml', price: (basePrice * 0.5).toFixed(2) },
        { label: '1L', weight: '1L', price: basePrice.toFixed(2) },
      ];
    }
    return null;
  };

  // Update Cart Quantity
  const updateCartQty = (key, newQty) => {
    const qty = parseInt(newQty);
    if (isNaN(qty) || qty <= 0) {
      removeCartItem(key);
      return;
    }
    setCartItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, quantity: qty } : it))
    );
  };

  // Update Cart Price directly inline
  const updateCartPrice = (key, newPrice) => {
    const p = parseFloat(newPrice);
    if (isNaN(p) || p < 0) return;
    setCartItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, price: p } : it))
    );
  };

  // In-Cart Variant / Weight Switcher
  const switchCartItemWeight = (itemKey, newWeight, newPrice = null) => {
    setCartItems((prev) =>
      prev.map((it) => {
        if (it.key !== itemKey) return it;
        const su = String(it.stock_unit || 'pcs').toLowerCase();
        const mult = getUnitMultiplier(newWeight, su);
        let finalPrice = newPrice;
        if (finalPrice === null || finalPrice === undefined) {
          const basePrice = parseFloat(it.product_ref?.discount_price || it.product_ref?.price || it.price);
          finalPrice = mult !== 1.0 ? parseFloat((basePrice * mult).toFixed(2)) : basePrice;
        }
        return {
          ...it,
          variant_weight: newWeight,
          unit_multiplier: mult,
          price: finalPrice,
        };
      })
    );
  };

  // Remove Item
  const removeCartItem = (key) => {
    setCartItems((prev) => prev.filter((it) => it.key !== key));
  };

  // Financial Calculations (including GST & proportional discount)
  const subtotal = useMemo(() => {
    return cartItems.reduce((acc, it) => acc + (it.price * it.quantity), 0);
  }, [cartItems]);

  const discountNum = parseFloat(discountAmount) || 0;
  const taxableAmount = Math.max(0, subtotal - discountNum);
  const discountRatio = subtotal > 0 ? taxableAmount / subtotal : 1;

  const totalGst = useMemo(() => {
    return cartItems.reduce((acc, it) => {
      const lineTotal = it.price * it.quantity * discountRatio;
      const rate = parseFloat(it.gst_rate || 0);
      return acc + ((lineTotal * rate) / 100);
    }, 0);
  }, [cartItems, discountRatio]);

  const cgstAmount = totalGst / 2;
  const sgstAmount = totalGst / 2;
  const effectiveGstRate = taxableAmount > 0 ? ((totalGst / taxableAmount) * 100).toFixed(1) : '0';

  const grandTotal = Math.max(0, taxableAmount + totalGst);

  // Cash change calculation
  const cashNum = parseFloat(cashTendered) || 0;
  const changeToReturn = cashNum >= grandTotal ? (cashNum - grandTotal).toFixed(2) : '0.00';

  // Count how many units of product are currently in cart
  const getProductCartCount = (productId) => {
    return cartItems
      .filter((it) => it.product_id === productId)
      .reduce((acc, it) => acc + it.quantity, 0);
  };

  // Clear active bill with Confirmation Popup
  const handleClearCart = async () => {
    if (cartItems.length === 0) return;
    const confirmed = await showConfirm({
      title: 'Clear Current Bill?',
      message: 'Are you sure you want to remove all items from this bill?',
      confirmText: 'Yes, Clear All',
      cancelText: 'Keep Items',
      isDestructive: true,
    });
    if (confirmed) {
      setCartItems([]);
      setDiscountAmount('');
      setCashTendered('');
      searchInputRef.current?.focus();
    }
  };

  // Handle Checkout / Bill Creation
  const handleCreateBill = async (shouldPrint = true) => {
    if (cartItems.length === 0) {
      showWarning('The current bill is empty. Please add products to create a bill.', 'Empty Bill');
      return;
    }

    // ─────────────────────────────────────────────────────────────
    // ESTIMATE / QUOTATION MODE:
    // Does NOT call backend API, does NOT touch database,
    // does NOT touch revenue or analytics, does NOT deduct stock.
    // ─────────────────────────────────────────────────────────────
    if (!isOfficialSale) {
      // Generate standard 8-character hex ID (identical format to regular bill numbers)
      const randomHexId = Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join('').toUpperCase();
      const quoteOrder = {
        id: randomHexId,
        order_type: 'OFFLINE',
        is_quotation: true, // internal flag: excluded from backend database and revenue
        created_at: new Date().toISOString(),
        offline_customer_name: customerName.trim() || 'Walk-in Customer',
        offline_customer_phone: customerPhone.trim(),
        payment_method: paymentMethod || 'CASH',
        subtotal: subtotal.toFixed(2),
        discount_amount: discountNum.toFixed(2),
        taxable_amount: (subtotal - discountNum).toFixed(2),
        tax: totalGst.toFixed(2),
        cgst_amount: cgstAmount.toFixed(2),
        sgst_amount: sgstAmount.toFixed(2),
        total: grandTotal.toFixed(2),
        items: cartItems.map((it) => ({
          product_name: it.name,
          variant_weight: it.variant_weight,
          quantity: it.quantity,
          price_at_purchase: it.price,
          price: it.price,
          gst_rate: it.gst_rate || 0,
        })),
      };

      // Save to local recent bills list for easy re-printing
      try {
        const storedQuotes = JSON.parse(localStorage.getItem('pos_recent_quotations') || '[]');
        const updatedQuotes = [quoteOrder, ...storedQuotes].slice(0, 30);
        localStorage.setItem('pos_recent_quotations', JSON.stringify(updatedQuotes));
      } catch (err) {
        console.error('Failed to store non-revenue bill locally:', err);
      }

      // Add to recent bills list
      setRecentBills((prev) => [quoteOrder, ...prev]);

      // Reset bill inputs
      setCartItems([]);
      setDiscountAmount('');
      setCashTendered('');
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');

      // Open print modal
      setReceiptOrder(quoteOrder);
      setAutoPrintReceipt(shouldPrint);
      setShowReceiptModal(true);

      showSuccess(`Bill #${quoteOrder.id} ready! (Excluded from revenue)`, 'Bill Ready');
      searchInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        customer_name: customerName.trim() || 'Walk-in Customer',
        customer_phone: customerPhone.trim(),
        payment_method: paymentMethod,
        discount_amount: discountNum,
        items: cartItems.map((it) => ({
          product_id: it.product_id,
          name: it.name,
          is_custom: it.is_custom || false,
          variant_weight: it.variant_weight,
          unit_multiplier: it.unit_multiplier,
          quantity: it.quantity,
          price: it.price,
          gst_rate: it.gst_rate,
        })),
      };

      const res = await api.post('/orders/admin/offline-create/', payload);
      const createdOrder = res.data;

      // Update recent bills list
      setRecentBills((prev) => [createdOrder, ...prev]);

      // Reset bill inputs
      setCartItems([]);
      setDiscountAmount('');
      setCashTendered('');
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');

      // Refresh catalog stock in background
      fetchProducts();

      // Trigger Thermal Receipt Modal
      setReceiptOrder(createdOrder);
      setAutoPrintReceipt(shouldPrint);
      setShowReceiptModal(true);
    } catch (err) {
      console.error('Failed to create offline bill:', err);
      const msg = err.response?.data?.detail || 'Failed to generate offline bill. Please check item details.';
      showError(msg, 'Billing Error');
    } finally {
      setIsSubmitting(false);
      searchInputRef.current?.focus();
    }
  };

  return (
    <div className="space-y-3 font-poppins pb-10">
      
      {/* Top Header & Fast Counter Bar */}
      <div className="bg-white px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl border border-gray-100 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 bg-emerald-500 text-white rounded-xl shadow-sm shadow-emerald-500/20">
            <FiShoppingBag className="text-xl" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-gray-900 tracking-tight">
                POS Offline Billing
              </h1>
              <span className="text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md">
                Fast Counter
              </span>
              {heldBills.length > 0 && (
                <button
                  onClick={() => setShowHeldBillsModal(true)}
                  className="text-[10px] font-black uppercase bg-amber-100 hover:bg-amber-200 text-amber-800 px-2.5 py-0.5 rounded-md transition cursor-pointer flex items-center gap-1 animate-pulse"
                >
                  <FiPause className="text-[10px]" /> {heldBills.length} Held {heldBills.length === 1 ? 'Bill' : 'Bills'}
                </button>
              )}
            </div>
            <p className="text-[11px] text-gray-400 font-medium hidden sm:block">
              Shortcuts: <kbd className="bg-gray-100 px-1 py-0.5 rounded font-mono text-gray-700 font-bold">F2</kbd> Search / Scanner • <kbd className="bg-gray-100 px-1 py-0.5 rounded font-mono text-gray-700 font-bold">F4</kbd> Hold Bill • <kbd className="bg-gray-100 px-1 py-0.5 rounded font-mono text-gray-700 font-bold">Ctrl+Enter</kbd> Charge & Print
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Custom Item Button */}
          <button
            onClick={() => setShowCustomItemModal(true)}
            className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
            title="Add uncataloged loose item"
          >
            <FiPlus className="text-sm" /> Custom Item
          </button>

          {/* Hold Current Bill Button */}
          {cartItems.length > 0 && (
            <button
              onClick={handleHoldBill}
              className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              title="Park / Hold current bill to serve another customer (F4)"
            >
              <FiPause className="text-sm" /> Hold Bill
            </button>
          )}

          {/* Tab Switcher */}
          <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setActiveTab('billing')}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                activeTab === 'billing' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              <FiZap className="text-emerald-600" /> POS ({cartItems.length})
            </button>
            <button
              onClick={() => {
                setActiveTab('recent');
                fetchRecentBills();
              }}
              className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                activeTab === 'recent' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              <FiClock /> Recent Bills ({recentBills.length})
            </button>
          </div>

          <button
            onClick={() => {
              fetchProducts();
              fetchRecentBills();
            }}
            className="p-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-600 rounded-xl transition cursor-pointer"
            title="Refresh Catalog"
          >
            <FiRefreshCw className={loadingProducts ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* POS BILLING SESSION */}
      {activeTab === 'billing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          
          {/* LEFT COLUMN: Fast Product Catalog & Barcode Scanner (7 Cols) */}
          <div className="lg:col-span-7 space-y-3">
            
            {/* Quick Favorites / Fast Counter Presets Bar */}
            <div className="bg-white p-2.5 rounded-2xl border border-gray-100 shadow-xs flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider shrink-0 bg-emerald-50 px-2 py-1 rounded-lg flex items-center gap-1">
                ⚡ Quick Add:
              </span>
              <button
                type="button"
                onClick={() => handleQuickPreset('Carry Bag (Small)', 5)}
                className="px-2.5 py-1 bg-gray-100 hover:bg-emerald-600 hover:text-white rounded-lg text-xs font-bold text-gray-700 transition cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                🛍️ Bag Small (₹5)
              </button>
              <button
                type="button"
                onClick={() => handleQuickPreset('Carry Bag (Large)', 10)}
                className="px-2.5 py-1 bg-gray-100 hover:bg-emerald-600 hover:text-white rounded-lg text-xs font-bold text-gray-700 transition cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                🛍️ Bag Large (₹10)
              </button>
              <button
                type="button"
                onClick={() => handleQuickPreset('Loose Egg', 6)}
                className="px-2.5 py-1 bg-gray-100 hover:bg-emerald-600 hover:text-white rounded-lg text-xs font-bold text-gray-700 transition cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                🥚 Egg (₹6)
              </button>
              {/* Show top 3 catalog products as quick instant chips */}
              {products.slice(0, 3).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleQuickAdd(p)}
                  className="px-2.5 py-1 bg-emerald-50/70 hover:bg-emerald-600 hover:text-white text-emerald-900 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 truncate max-w-[140px]"
                  title={`Add ${p.name}`}
                >
                  + {p.name}
                </button>
              ))}
            </div>

            {/* Search Bar / Barcode Input */}
            <div className="bg-white p-3 rounded-2xl border border-gray-100 shadow-xs space-y-2.5">
              <div className="relative">
                <FiSearch className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-base transition-colors ${isSearching ? 'text-emerald-500 animate-spin' : 'text-gray-400'}`} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={handleBarcodeEnter}
                  placeholder="Scan barcode or search any product by name/SKU... (Press Enter to add, F2 to focus)"
                  className="w-full bg-gray-50 pl-10 pr-20 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-800 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition"
                />
                {searchTerm && (
                  <button
                    onClick={handleClearSearch}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600 font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-xs">
                <button
                  onClick={() => handleCategorySelect('')}
                  className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                    !selectedCategory ? 'bg-emerald-600 text-white shadow-xs' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  All Items
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id || cat.name}
                    onClick={() => handleCategorySelect(cat.name)}
                    className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                      selectedCategory === cat.name
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Product Catalog: Fast Add (List / Blocks) */}
            <div className="bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-xs">
              <div className="flex items-center justify-between mb-2.5 gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
                    Catalog Items ({filteredProducts.length})
                  </span>
                  {isSearching && (
                    <span className="text-[10px] text-emerald-600 font-bold animate-pulse">
                      Searching inventory...
                    </span>
                  )}
                  <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md hidden sm:inline-block">
                    ✓ Tap row or + to add
                  </span>
                </div>

                {/* View Mode Switcher: List vs Blocks */}
                <div className="flex items-center bg-gray-100 p-0.5 rounded-xl border border-gray-200">
                  <button
                    type="button"
                    onClick={() => handleSetCatalogViewMode('list')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                      catalogViewMode === 'list'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-gray-500 hover:text-gray-900'
                    }`}
                    title="User-Friendly List View"
                  >
                    <FiList className="text-xs" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetCatalogViewMode('grid')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                      catalogViewMode === 'grid'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-gray-500 hover:text-gray-900'
                    }`}
                    title="Blocks / Grid View"
                  >
                    <FiGrid className="text-xs" />
                    <span>Blocks</span>
                  </button>
                </div>
              </div>

              {loadingProducts ? (
                <div className="py-16 text-center text-gray-400 text-xs font-bold animate-pulse">
                  Loading catalog...
                </div>
              ) : isSearching && filteredProducts.length === 0 ? (
                <div className="py-16 text-center text-emerald-600 text-xs font-bold animate-pulse">
                  Searching products across entire inventory...
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="py-16 text-center text-gray-400 text-xs font-bold">
                  No products found for "{searchTerm}".
                </div>
              ) : catalogViewMode === 'list' ? (
                /* USER-FRIENDLY COMPACT LIST VIEW (DEFAULT) */
                <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-1">
                  {filteredProducts.map((prod) => {
                    const stock = parseFloat(prod.stock || 0);
                    const price = parseFloat(prod.discount_price || prod.price || 0);
                    const inCartCount = getProductCartCount(prod.id);
                    const quickPills = getCardQuickPills(prod);

                    return (
                      <div
                        key={prod.id}
                        onClick={() => handleQuickAdd(prod)}
                        className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2.5 text-left group cursor-pointer select-none ${
                          inCartCount > 0
                            ? 'bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-400/40 shadow-xs'
                            : 'bg-white border-gray-100 hover:border-emerald-300 hover:bg-gray-50/70 hover:shadow-xs'
                        }`}
                      >
                        {/* Left: Product Name, Category & Stock */}
                        <div className="min-w-0 flex-1 flex items-center gap-2.5">
                          {/* Item Thumbnail / Initials */}
                          {prod.image ? (
                            <img
                              src={prod.image}
                              alt={prod.name}
                              className="w-9 h-9 rounded-lg object-cover border border-gray-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center text-gray-500 font-bold text-xs shrink-0 uppercase">
                              {prod.name.slice(0, 2)}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="text-xs font-bold text-gray-900 group-hover:text-emerald-700 transition truncate max-w-[200px] sm:max-w-[280px]">
                                {prod.name}
                              </h3>
                              {prod.is_active === false && (
                                <span className="bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[9px] px-1.5 py-0.2 rounded-full shrink-0">
                                  Offline Only
                                </span>
                              )}
                              {inCartCount > 0 && (
                                <span className="bg-emerald-600 text-white font-black text-[9px] px-1.5 py-0.2 rounded-full shrink-0 shadow-xs">
                                  {inCartCount} in bill
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 text-[10px] text-gray-400 font-medium mt-0.5 flex-wrap">
                              <span className="bg-gray-100 text-gray-600 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase shrink-0">
                                {prod.category_detail?.name || 'Item'}
                              </span>
                              {prod.weight && (
                                <span className="font-mono text-gray-600">[{prod.weight}]</span>
                              )}
                              <span className="font-mono text-gray-500">
                                Stock: <strong className={stock <= 0 ? 'text-amber-600' : 'text-gray-700'}>{stock} {prod.stock_unit || 'pcs'}</strong>
                              </span>
                              {parseFloat(prod.gst_rate || 0) > 0 && (
                                <span className="text-[8.5px] font-black px-1 rounded bg-blue-50 text-blue-700 font-mono">
                                  GST {parseFloat(prod.gst_rate)}%
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Center: Quick 1-Click Variant Chips (e.g. 100g, 500g, 1kg) */}
                        {quickPills && (
                          <div
                            className="hidden md:flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {quickPills.map((pill, pIdx) => (
                              <button
                                key={pIdx}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleQuickAdd(prod, pill.weight, pill.price);
                                }}
                                className="px-2 py-1 bg-gray-100 hover:bg-emerald-600 hover:text-white text-gray-700 rounded-lg text-[10px] font-bold font-mono transition cursor-pointer"
                                title={`Add ${pill.label} at ₹${pill.price}`}
                              >
                                {pill.label}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openVariantModal(prod);
                              }}
                              className="p-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-[11px] font-bold transition cursor-pointer"
                              title="Custom weight / loose measurement"
                            >
                              ⚖️
                            </button>
                          </div>
                        )}

                        {/* Right: Price & 1-Click Add Button */}
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="text-sm font-black text-gray-900 font-mono">
                              ₹{price.toFixed(2)}
                            </div>
                            {prod.discount_price && parseFloat(prod.price) > parseFloat(prod.discount_price) && (
                              <div className="text-[10px] text-gray-400 line-through font-mono">
                                ₹{parseFloat(prod.price).toFixed(2)}
                              </div>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!quickPills && (
                              <button
                                type="button"
                                onClick={() => openVariantModal(prod)}
                                className="p-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-xs transition cursor-pointer"
                                title="Weight & Measurement options"
                              >
                                <FiSliders />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleQuickAdd(prod)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1 shadow-xs"
                              title="Add 1 to bill"
                            >
                              <FiPlus className="text-xs" /> Add
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* BLOCKS / GRID VIEW */
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[560px] overflow-y-auto pr-1">
                  {filteredProducts.map((prod) => {
                    const stock = parseFloat(prod.stock || 0);
                    const price = parseFloat(prod.discount_price || prod.price || 0);
                    const inCartCount = getProductCartCount(prod.id);
                    const quickPills = getCardQuickPills(prod);

                    return (
                      <div
                        key={prod.id}
                        className={`p-3 rounded-2xl border transition-all flex flex-col justify-between text-left group relative ${
                          inCartCount > 0
                            ? 'bg-emerald-50/40 border-emerald-300 ring-2 ring-emerald-500/20'
                            : 'bg-white border-gray-100 hover:border-emerald-300 hover:shadow-md'
                        }`}
                      >
                        {/* In-Cart Counter Pill */}
                        {inCartCount > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 bg-emerald-600 text-white font-black text-[10px] px-2 py-0.5 rounded-full shadow-xs">
                            {inCartCount} in bill
                          </span>
                        )}

                        <div>
                          <div className="flex items-start justify-between gap-1 mb-1">
                            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 truncate max-w-[85px]">
                              {prod.category_detail?.name || 'Item'}
                            </span>
                            {/* Stock & GST Indicators */}
                            <div className="flex items-center gap-1 shrink-0">
                              {parseFloat(prod.gst_rate || 0) > 0 && (
                                <span className="text-[8.5px] font-black px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-mono">
                                  GST {parseFloat(prod.gst_rate)}%
                                </span>
                              )}
                              <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-mono">
                                {stock} {prod.stock_unit || 'pcs'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-xs font-bold text-gray-800 line-clamp-2 leading-snug">
                              {prod.name}
                            </h3>
                            {prod.is_active === false && (
                              <span className="bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[9px] px-1.5 py-0.2 rounded-full shrink-0">
                                Offline Only
                              </span>
                            )}
                          </div>

                          {prod.weight && (
                            <p className="text-[10px] text-gray-400 font-medium mt-0.5">
                              {prod.weight}
                            </p>
                          )}
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-gray-100 space-y-2">
                          
                          {/* Quick 1-Click Variant Chips (e.g. 100g, 500g, 1kg) */}
                          {quickPills && (
                            <div className="flex flex-wrap gap-1">
                              {quickPills.map((pill, pIdx) => (
                                <button
                                  key={pIdx}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleQuickAdd(prod, pill.weight, pill.price);
                                  }}
                                  className="px-1.5 py-0.5 bg-gray-100 hover:bg-emerald-600 hover:text-white text-gray-700 rounded text-[9.5px] font-bold transition cursor-pointer"
                                  title={`Add ${pill.label} at ₹${pill.price}`}
                                >
                                  {pill.label}
                                </button>
                              ))}
                              {/* Scale icon for custom loose weight */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openVariantModal(prod);
                                }}
                                className="p-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded text-[10px] font-bold transition cursor-pointer"
                                title="Custom weight / loose measurement"
                              >
                                ⚖️
                              </button>
                            </div>
                          )}

                          {/* Base Price & 1-Click Add Button */}
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-gray-900 font-mono">
                              ₹{price.toFixed(2)}
                            </span>
                            <div className="flex items-center gap-1">
                              {!quickPills && (
                                <button
                                  type="button"
                                  onClick={() => openVariantModal(prod)}
                                  className="p-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-xs transition cursor-pointer"
                                  title="Weight & Measurement options"
                                >
                                  <FiSliders />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleQuickAdd(prod)}
                                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-xs"
                                title="Add to bill"
                              >
                                <FiPlus /> Add
                              </button>
                            </div>
                          </div>

                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

          {/* RIGHT COLUMN: Active Bill / Checkout Panel (5 Cols) */}
          <div className="lg:col-span-5 space-y-3">
            
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs flex flex-col justify-between min-h-[640px]">
              
              <div className="space-y-3">
                
                {/* Customer Details Row */}
                <div className="bg-gray-50/80 p-2.5 rounded-xl border border-gray-100 flex items-center justify-between gap-2">
                  <div className="flex-1 flex items-center gap-1.5">
                    <FiUser className="text-gray-400 text-xs shrink-0" />
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Customer Name"
                      className="w-full bg-transparent text-xs font-bold text-gray-800 outline-none"
                    />
                  </div>
                  <div className="w-36 flex items-center gap-1.5 border-l border-gray-200 pl-2">
                    <FiPhone className="text-gray-400 text-xs shrink-0" />
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className="w-full bg-transparent text-xs font-bold text-gray-800 outline-none"
                    />
                  </div>
                </div>

                {/* Items in Current Bill */}
                <div>
                  <div className="flex items-center justify-between pb-1.5 border-b border-gray-100 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                    <span>Items ({cartItems.length})</span>
                    <span>Rate × Qty</span>
                  </div>

                  {cartItems.length === 0 ? (
                    <div className="py-20 text-center text-gray-400 text-xs font-bold space-y-2">
                      <FiShoppingBag className="text-4xl mx-auto text-gray-300" />
                      <p className="text-gray-600 font-black">Current bill is empty</p>
                      <p className="text-[11px] text-gray-400 font-normal">
                        Click any product on the left or scan a barcode to add.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100 max-h-[260px] overflow-y-auto pr-1">
                      {cartItems.map((item) => {
                        const lineTotal = (item.price * item.quantity).toFixed(2);
                        const su = String(item.stock_unit || 'pcs').toLowerCase();
                        const isWeightItem = su === 'kg' || su === 'g' || su === 'l' || su === 'ml';

                        return (
                          <div key={item.key} className="py-2 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <h4 className="font-bold text-gray-900 truncate">{item.name}</h4>
                              </div>
                              
                              {/* In-Cart Weight / Variant Quick Switcher */}
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-gray-400 font-semibold mt-1">
                                {isWeightItem && (
                                  <div className="flex items-center gap-1">
                                    {(su === 'kg' || su === 'g') ? (
                                      ['100g', '250g', '500g', '1kg'].map((w) => (
                                        <button
                                          key={w}
                                          type="button"
                                          onClick={() => switchCartItemWeight(item.key, w)}
                                          className={`px-1 py-0.2 rounded text-[9px] font-mono font-bold cursor-pointer transition ${
                                            item.variant_weight === w
                                              ? 'bg-emerald-600 text-white'
                                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                          }`}
                                        >
                                          {w}
                                        </button>
                                      ))
                                    ) : (
                                      ['200ml', '500ml', '1L'].map((w) => (
                                        <button
                                          key={w}
                                          type="button"
                                          onClick={() => switchCartItemWeight(item.key, w)}
                                          className={`px-1 py-0.2 rounded text-[9px] font-mono font-bold cursor-pointer transition ${
                                            item.variant_weight === w
                                              ? 'bg-emerald-600 text-white'
                                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                          }`}
                                        >
                                          {w}
                                        </button>
                                      ))
                                    )}
                                  </div>
                                )}

                                {!isWeightItem && (
                                  <span className="bg-gray-100 text-gray-700 px-1 py-0.2 rounded font-mono font-bold text-[9px]">
                                    {item.variant_weight}
                                  </span>
                                )}

                                {/* Stock countdown indicator */}
                                {item.unit_multiplier > 0 && (
                                  <span className="text-emerald-700 font-mono text-[9.5px]">
                                    -{(item.quantity * item.unit_multiplier).toFixed(2)} {item.stock_unit}
                                  </span>
                                )}

                                {/* GST Rate Tag */}
                                {parseFloat(item.gst_rate || 0) > 0 && (
                                  <span className="bg-blue-50 text-blue-700 px-1 py-0.2 rounded font-mono font-bold text-[9px]">
                                    GST {item.gst_rate}% (+₹{((item.price * item.quantity * parseFloat(item.gst_rate)) / 100).toFixed(2)})
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Inline Price Edit & Quantity Stepper */}
                            <div className="flex items-center gap-2 shrink-0">
                              
                              {/* Editable Unit Price */}
                              <div className="flex items-center gap-0.5" title="Click to adjust unit price">
                                <span className="text-gray-400 text-[10px]">₹</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={item.price}
                                  onChange={(e) => updateCartPrice(item.key, e.target.value)}
                                  className="w-14 bg-gray-50 hover:bg-white focus:bg-white border border-gray-200 focus:border-emerald-500 rounded px-1 py-0.5 text-right font-mono font-bold text-gray-800 text-[11px] outline-none"
                                />
                              </div>

                              {/* Quantity Stepper */}
                              <div className="flex items-center gap-0.5 bg-gray-50 p-0.5 rounded-lg border border-gray-200">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.key, item.quantity - 1)}
                                  className="p-1 hover:bg-white rounded text-gray-600 transition cursor-pointer"
                                >
                                  <FiMinus className="text-xs" />
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  value={item.quantity}
                                  onChange={(e) => updateCartQty(item.key, e.target.value)}
                                  className="w-8 bg-transparent text-center font-mono font-bold text-xs text-gray-900 outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.key, item.quantity + 1)}
                                  className="p-1 hover:bg-white rounded text-gray-600 transition cursor-pointer"
                                >
                                  <FiPlus className="text-xs" />
                                </button>
                              </div>

                              {/* Line Total */}
                              <div className="text-right min-w-[50px]">
                                <p className="font-mono font-bold text-gray-900">₹{lineTotal}</p>
                              </div>

                              {/* Remove Button */}
                              <button
                                type="button"
                                onClick={() => removeCartItem(item.key)}
                                className="text-gray-300 hover:text-rose-500 transition cursor-pointer p-1"
                                title="Remove item"
                              >
                                <FiTrash2 className="text-xs" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

              </div>

              {/* Summary & Checkout Controls */}
              <div className="mt-3 pt-3 border-t border-gray-100 space-y-3">
                
                {/* Financial Summary */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-gray-500 font-medium">
                    <span>Taxable Subtotal:</span>
                    <span className="font-mono font-bold text-gray-800">₹{subtotal.toFixed(2)}</span>
                  </div>

                  {discountNum > 0 && (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>Discount:</span>
                      <span className="font-mono font-bold">-₹{discountNum.toFixed(2)}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-gray-500 font-medium">
                    <span className="flex items-center gap-1">
                      <FiTag className="text-gray-400 text-xs" /> Discount (₹):
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-20 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded text-right font-mono font-bold text-gray-800 outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Dynamic GST Breakdown (CGST + SGST) */}
                  {totalGst > 0 && (
                    <div className="bg-blue-50/70 p-2 rounded-xl border border-blue-100 space-y-1 text-[11px]">
                      <div className="flex justify-between text-blue-900 font-bold">
                        <span>Total GST ({effectiveGstRate}%):</span>
                        <span className="font-mono font-bold">+₹{totalGst.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-blue-700/80 text-[10px] pl-2 font-mono">
                        <span>CGST ({(parseFloat(effectiveGstRate) / 2).toFixed(1)}%):</span>
                        <span>₹{cgstAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-blue-700/80 text-[10px] pl-2 font-mono">
                        <span>SGST ({(parseFloat(effectiveGstRate) / 2).toFixed(1)}%):</span>
                        <span>₹{sgstAmount.toFixed(2)}</span>
                      </div>
                    </div>
                  )}

                  {/* GRAND TOTAL in Large Bold Display */}
                  <div className="flex justify-between items-center pt-2 border-t border-gray-100 bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-100">
                    <span className="text-xs font-black text-emerald-950 uppercase">Grand Total:</span>
                    <span className="text-2xl font-black text-emerald-700 font-mono">
                      ₹{grandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Quick Payment Mode Buttons */}
                <div className="space-y-1.5">
                  <div className="grid grid-cols-3 gap-1.5 text-xs font-black">
                    {[
                      { key: 'CASH', label: 'Cash', hotkey: 'Ctrl+1' },
                      { key: 'UPI', label: 'UPI', hotkey: 'Ctrl+2' },
                      { key: 'CARD', label: 'Card', hotkey: 'Ctrl+3' },
                    ].map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setPaymentMethod(m.key)}
                        className={`py-2 rounded-xl transition cursor-pointer text-center relative ${
                          paymentMethod === m.key
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        <div>{m.label}</div>
                        <span className="text-[8px] opacity-70 block font-normal">{m.hotkey}</span>
                      </button>
                    ))}
                  </div>

                  {/* Cash Change Assistant */}
                  {paymentMethod === 'CASH' && (
                    <div className="bg-gray-50 p-2 rounded-xl border border-gray-200/80 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-600">Cash Received:</span>
                        <input
                          type="number"
                          value={cashTendered}
                          onChange={(e) => setCashTendered(e.target.value)}
                          placeholder="Amount received"
                          className="w-28 bg-white border border-gray-300 px-2 py-1 rounded text-right font-mono font-bold text-gray-900 outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="flex items-center gap-1 justify-end text-[10px]">
                        {/* Exact Amount Button */}
                        <button
                          type="button"
                          onClick={() => setCashTendered(grandTotal.toFixed(2))}
                          className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded font-bold transition cursor-pointer"
                        >
                          Exact (₹{Math.ceil(grandTotal)})
                        </button>
                        {/* Note Suggestions */}
                        {[50, 100, 200, 500, 1000, 2000].filter((v) => v >= grandTotal && v > 0).slice(0, 3).map((v, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setCashTendered(v.toString())}
                            className="bg-white border border-gray-200 px-2 py-0.5 rounded font-mono text-gray-700 hover:bg-gray-100 cursor-pointer"
                          >
                            ₹{v}
                          </button>
                        ))}
                      </div>
                      {cashNum > 0 && (
                        <div className="flex items-center justify-between pt-1 border-t border-gray-200 font-bold">
                          <span className="text-gray-700">Change to Return:</span>
                          <span className="font-mono text-emerald-700 text-sm">₹{changeToReturn}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Official Sale vs Quotation Checkbox */}
                <label className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition select-none ${
                  isOfficialSale 
                    ? 'bg-emerald-50/70 border-emerald-200' 
                    : 'bg-amber-50/80 border-amber-300'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={isOfficialSale}
                      onChange={(e) => setIsOfficialSale(e.target.checked)}
                      className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                    />
                    <div>
                      <div className="text-xs font-black flex items-center gap-1.5">
                        <span className={isOfficialSale ? 'text-emerald-950' : 'text-amber-950'}>
                          {isOfficialSale ? 'Official Bill (Add to Revenue)' : 'Rough Bill (Exclude from Revenue)'}
                        </span>
                        <span className={`text-[9px] font-black uppercase px-1.5 py-0.2 rounded ${
                          isOfficialSale 
                            ? 'bg-emerald-200 text-emerald-800' 
                            : 'bg-amber-200 text-amber-900'
                        }`}>
                          {isOfficialSale ? 'Adds to Revenue' : 'Not in Revenue'}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-500 leading-tight mt-0.5">
                        {isOfficialSale 
                          ? 'Official sale: recorded in revenue turnover & deducts stock.'
                          : 'Prints authentic receipt for customer, but excludes from revenue reports & stock.'}
                      </p>
                    </div>
                  </div>
                </label>

                {/* Primary Action: Charge & Print */}
                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled={isSubmitting || cartItems.length === 0}
                    onClick={() => handleCreateBill(true)}
                    className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed text-white rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
                  >
                    <FiPrinter className="text-base" />
                    {isSubmitting
                      ? 'Generating Bill...'
                      : `Charge & Print Bill (₹${grandTotal.toFixed(2)})`}
                  </button>

                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      disabled={isSubmitting || cartItems.length === 0}
                      onClick={() => handleCreateBill(false)}
                      className="flex-1 py-2 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 text-gray-700 rounded-xl font-bold transition cursor-pointer"
                    >
                      Save Bill Only
                    </button>
                    <button
                      type="button"
                      disabled={cartItems.length === 0}
                      onClick={handleClearCart}
                      className="px-3.5 py-2 border border-gray-200 text-rose-500 hover:bg-rose-50 disabled:opacity-30 rounded-xl font-bold transition cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

              </div>

            </div>

          </div>

        </div>
      )}

      {/* RECENT BILLS TAB */}
      {activeTab === 'recent' && (
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-xs space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-50 pb-2.5">
            <div>
              <h2 className="text-sm font-black text-gray-800 uppercase tracking-wide flex items-center gap-1.5">
                <FiClock className="text-emerald-500" /> Recent Offline Bills
              </h2>
              <p className="text-[11px] text-gray-400">Search and reprint thermal receipts from counter sales</p>
            </div>
            <button
              onClick={fetchRecentBills}
              className="p-2 bg-gray-50 hover:bg-gray-100 rounded-xl text-gray-600 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
            >
              <FiRefreshCw className={loadingRecent ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>

          {/* Search Bar & Payment Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-gray-50/80 p-2.5 rounded-2xl border border-gray-100">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px]">
              <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
              <input
                type="text"
                value={recentSearchTerm}
                onChange={(e) => setRecentSearchTerm(e.target.value)}
                placeholder="Search by bill #, customer name, phone, item, or amount..."
                className="w-full bg-white pl-9 pr-16 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition"
              />
              {recentSearchTerm && (
                <button
                  onClick={() => setRecentSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-gray-400 hover:text-gray-600 font-bold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Quick Payment Mode Chips */}
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-gray-200 text-xs">
              {[
                { label: 'All', value: '' },
                { label: 'Cash', value: 'CASH' },
                { label: 'UPI', value: 'UPI' },
                { label: 'Card', value: 'CARD' },
                { label: 'Non-Revenue', value: 'QUOTATION' },
              ].map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setRecentPaymentFilter(chip.value)}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition cursor-pointer ${
                    recentPaymentFilter === chip.value
                      ? (chip.value === 'QUOTATION' ? 'bg-amber-600 text-white shadow-xs' : 'bg-emerald-600 text-white shadow-xs')
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Counter Badge */}
            <div className="text-[11px] font-bold text-gray-500 px-1">
              Showing {filteredRecentBills.length} of {recentBills.length} bills
            </div>
          </div>

          {loadingRecent ? (
            <div className="py-16 text-center text-gray-400 text-xs font-bold animate-pulse">
              Loading recent bills...
            </div>
          ) : recentBills.length === 0 ? (
            <div className="py-16 text-center text-gray-400 text-xs font-bold">
              No offline bills generated yet today.
            </div>
          ) : filteredRecentBills.length === 0 ? (
            <div className="py-16 text-center text-gray-400 text-xs font-bold space-y-2">
              <p>No offline bills found matching "{recentSearchTerm}".</p>
              <button
                onClick={() => {
                  setRecentSearchTerm('');
                  setRecentPaymentFilter('');
                }}
                className="px-3.5 py-1.5 bg-emerald-50 text-emerald-700 font-bold rounded-lg text-xs cursor-pointer hover:bg-emerald-100 transition"
              >
                Clear Search & Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Bill #</th>
                    <th className="p-3">Time</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Items</th>
                    <th className="p-3">Mode</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3 text-center">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredRecentBills.map((ord) => {
                    const billDate = new Date(ord.created_at || Date.now());
                    const dtStr = billDate.toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    });

                    return (
                      <tr key={ord.id} className="hover:bg-gray-50/50 transition">
                        <td className="p-3 font-mono font-bold text-gray-800">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>#{ord.id.toString().slice(0, 8).toUpperCase()}</span>
                            {ord.is_quotation && (
                              <span className="px-1.5 py-0.2 rounded text-[8.5px] font-black uppercase bg-gray-100 text-gray-700 border border-gray-200">
                                Non-Revenue
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-gray-500">{dtStr}</td>
                        <td className="p-3 font-bold text-gray-800">
                          <div>{ord.offline_customer_name || (ord.order_type === 'OFFLINE' ? 'Walk-in Customer' : ord.customer_name) || 'Walk-in'}</div>
                          {ord.offline_customer_phone && (
                            <div className="text-[10px] text-gray-400 font-mono font-normal">
                              {ord.offline_customer_phone}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-gray-600">
                          {(ord.items || []).length} items
                        </td>
                        <td className="p-3">
                          {ord.is_quotation ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
                              {ord.payment_method || 'CASH'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                              {ord.payment_method || 'CASH'}
                            </span>
                          )}
                        </td>
                        <td className={`p-3 text-right font-mono font-bold ${ord.is_quotation ? 'text-amber-700' : 'text-emerald-600'}`}>
                          ₹{parseFloat(ord.total || 0).toFixed(2)}
                        </td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => {
                              setReceiptOrder(ord);
                              setAutoPrintReceipt(false);
                              setShowReceiptModal(true);
                            }}
                            className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition cursor-pointer text-xs font-bold inline-flex items-center gap-1"
                          >
                            <FiPrinter /> Print
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* QUICK CUSTOM ITEM MODAL */}
      {showCustomItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-fadeIn font-poppins">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <h3 className="text-sm font-black text-gray-900">Add Custom Item to Bill</h3>
              <button
                onClick={() => setShowCustomItemModal(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg bg-gray-100 cursor-pointer"
              >
                <FiX />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                  Item Name
                </label>
                <input
                  type="text"
                  value={customItemName}
                  onChange={(e) => setCustomItemName(e.target.value)}
                  placeholder="e.g. Carry Bag, Loose Lemon, Flowers"
                  className="w-full bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 font-bold text-gray-800 outline-none focus:border-emerald-500"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 font-bold font-mono text-gray-800 outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={customItemQty}
                    onChange={(e) => setCustomItemQty(e.target.value)}
                    className="w-full bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 font-bold font-mono text-gray-800 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                  GST Rate (%)
                </label>
                <select
                  value={customItemGst}
                  onChange={(e) => setCustomItemGst(e.target.value)}
                  className="w-full bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 font-bold font-mono text-gray-800 outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value="0">0% (Nil / Exempt)</option>
                  <option value="5">5% GST</option>
                  <option value="12">12% GST</option>
                  <option value="18">18% GST</option>
                  <option value="28">28% GST</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowCustomItemModal(false)}
                className="px-3 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleAddCustomItem()}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs cursor-pointer"
              >
                Add to Bill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HELD BILLS MODAL */}
      {showHeldBillsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-fadeIn font-poppins">
          <div className="bg-white w-full max-w-lg rounded-3xl p-5 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-amber-100 text-amber-800 rounded-lg">
                  <FiPause className="text-base" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900">Held / Parked Bills ({heldBills.length})</h3>
                  <p className="text-[10px] text-gray-400">Resume any customer's bill in 1-click</p>
                </div>
              </div>
              <button
                onClick={() => setShowHeldBillsModal(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg bg-gray-100 cursor-pointer"
              >
                <FiX />
              </button>
            </div>

            {heldBills.length === 0 ? (
              <div className="py-12 text-center text-gray-400 text-xs font-bold">
                No held bills currently parked.
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {heldBills.map((bill) => (
                  <div
                    key={bill.id}
                    className="p-3 bg-gray-50 hover:bg-gray-100/70 rounded-2xl border border-gray-200/80 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-gray-900">{bill.customerName}</span>
                        <span className="text-[10px] text-gray-400 font-mono">({bill.time})</span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {bill.cartItems.length} items • <span className="font-mono font-bold text-emerald-700">₹{bill.total.toFixed(2)}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleDeleteHeldBill(bill.id)}
                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                        title="Discard held bill"
                      >
                        <FiTrash2 className="text-sm" />
                      </button>
                      <button
                        onClick={() => handleResumeBill(bill.id)}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1 transition cursor-pointer shadow-xs"
                      >
                        <FiPlay className="text-xs" /> Resume
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => setShowHeldBillsModal(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAILED MEASUREMENT / WEIGHT MODAL */}
      {selectedProductForModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-fadeIn font-poppins">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 shadow-2xl border border-gray-100 max-h-[92vh] flex flex-col overflow-hidden">
            
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5 mb-3 shrink-0">
              <div>
                <span className="text-[10px] font-extrabold uppercase text-emerald-600 tracking-wider">
                  Select Weight / Measurement
                </span>
                <h2 className="text-sm font-black text-gray-900 truncate max-w-[280px]">
                  {selectedProductForModal.name}
                </h2>
              </div>
              <button
                onClick={() => setSelectedProductForModal(null)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-xl bg-gray-100 cursor-pointer"
              >
                <FiX />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3.5 pr-1 text-xs">
              
              {/* Current stock status */}
              <div className="flex items-center justify-between bg-gray-50 px-3 py-2 rounded-xl">
                <span className="text-gray-500 font-bold">System Stock:</span>
                <span className="font-mono font-bold text-emerald-700">
                  {selectedProductForModal.stock} {selectedProductForModal.stock_unit || 'pcs'}
                </span>
              </div>

              {/* Predefined Variants */}
              {Array.isArray(selectedProductForModal.variants) && selectedProductForModal.variants.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">
                    Product Variants
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {selectedProductForModal.variants.map((v, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setModalVariantWeight(v.weight);
                          setModalPrice(parseFloat(v.discount_price || v.price).toFixed(2));
                        }}
                        className={`p-2 rounded-xl border text-left transition cursor-pointer flex justify-between ${
                          modalVariantWeight === v.weight
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-black'
                            : 'border-gray-200 text-gray-700'
                        }`}
                      >
                        <span className="font-bold">{v.weight}</span>
                        <span className="font-mono font-bold">₹{v.discount_price || v.price}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom Loose Weight Input */}
              <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100 space-y-2">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider block">
                  Custom Weight / Volume
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    value={modalCustomVal}
                    onChange={(e) => setModalCustomVal(e.target.value)}
                    placeholder="e.g. 250"
                    className="flex-1 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 font-bold text-gray-800 outline-none"
                  />
                  <select
                    value={modalCustomUnit}
                    onChange={(e) => setModalCustomUnit(e.target.value)}
                    className="bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 font-bold text-gray-800 outline-none cursor-pointer"
                  >
                    <option value="g">g (Grams)</option>
                    <option value="kg">kg (Kilograms)</option>
                    <option value="ml">ml (Milliliters)</option>
                    <option value="L">L (Liters)</option>
                    <option value="pcs">pcs</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const w = `${modalCustomVal}${modalCustomUnit}`;
                      setModalVariantWeight(w);
                      const basePrice = parseFloat(selectedProductForModal.discount_price || selectedProductForModal.price || 0);
                      const mult = getUnitMultiplier(w, selectedProductForModal.stock_unit);
                      setModalPrice((basePrice * mult).toFixed(2));
                    }}
                    className="px-3 py-1.5 bg-gray-800 text-white rounded-lg font-bold cursor-pointer"
                  >
                    Calculate
                  </button>
                </div>
              </div>

              {/* Price & Quantity Adjust */}
              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-gray-700">Selected Option:</span>
                  <span className="font-mono font-black text-emerald-800">{modalVariantWeight}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-bold text-gray-700">Unit Price (₹):</span>
                  <input
                    type="number"
                    step="0.01"
                    value={modalPrice}
                    onChange={(e) => setModalPrice(e.target.value)}
                    className="w-24 bg-white border border-emerald-300 px-2 py-0.5 rounded text-right font-mono font-bold"
                  />
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-bold text-gray-700">Quantity:</span>
                  <div className="flex items-center gap-1 bg-white p-0.5 rounded border border-gray-200">
                    <button
                      type="button"
                      onClick={() => setModalQuantity(Math.max(1, modalQuantity - 1))}
                      className="px-2 py-0.5 text-gray-600 hover:text-black font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="font-mono font-bold px-1.5">{modalQuantity}</span>
                    <button
                      type="button"
                      onClick={() => setModalQuantity(modalQuantity + 1)}
                      className="px-2 py-0.5 text-gray-600 hover:text-black font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedProductForModal(null)}
                className="px-3 py-2 rounded-xl border border-gray-200 text-gray-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  handleQuickAdd(
                    selectedProductForModal,
                    modalVariantWeight,
                    parseFloat(modalPrice),
                    modalQuantity
                  );
                  setSelectedProductForModal(null);
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow-xs cursor-pointer"
              >
                Add (₹{((parseFloat(modalPrice) || 0) * modalQuantity).toFixed(2)})
              </button>
            </div>

          </div>
        </div>
      )}

      {/* THERMAL RECEIPT MODAL */}
      <ThermalReceiptModal
        order={receiptOrder}
        isOpen={showReceiptModal}
        onClose={() => {
          setShowReceiptModal(false);
          searchInputRef.current?.focus();
        }}
        autoPrint={autoPrintReceipt}
      />

    </div>
  );
}