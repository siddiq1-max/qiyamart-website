import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  FiSave, 
  FiCheckCircle, 
  FiAlertCircle, 
  FiX, 
  FiShoppingBag, 
  FiTruck, 
  FiPhone, 
  FiPower,
  FiMapPin,
  FiCompass,
  FiLayers
} from 'react-icons/fi';
import {
  MapContainer,
  TileLayer,
  Marker,
  Circle,
  Popup,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../../services/api';
import BannerManager from '../../components/admin/BannerManager';
import DeliverySlotManager from '../../components/admin/DeliverySlotManager';
import { calculateDistanceDeliveryCharge } from '../../utils/deliveryPricing';

const adminShopMarkerIcon = L.divIcon({
  className: 'custom-admin-shop-marker',
  html: `
    <div style="background-color: #059669; color: white; width: 36px; height: 36px; border-radius: 9999px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); border: 2.5px solid white;">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
    </div>
  `,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
  popupAnchor: [0, -18],
});

function AdminMapCenter({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position && position[0] && position[1]) {
      map.flyTo(position, map.getZoom() || 13, { animate: true, duration: 0.6 });
    }
  }, [position, map]);
  return null;
}

function DraggableShopMarker({ position, onChange }) {
  const markerRef = useRef(null);

  useMapEvents({
    click(e) {
      onChange(e.latlng.lat, e.latlng.lng);
    },
  });

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker != null) {
          const latlng = marker.getLatLng();
          onChange(latlng.lat, latlng.lng);
        }
      },
    }),
    [onChange]
  );

  return (
    <Marker
      draggable={true}
      eventHandlers={eventHandlers}
      position={position}
      ref={markerRef}
      icon={adminShopMarkerIcon}
    >
      <Popup>
        <div className="text-center font-poppins">
          <p className="font-bold text-xs text-gray-800">Qiyam Mart Shop Center</p>
          <p className="text-[10px] text-gray-500">Drag or click anywhere on map to reposition</p>
        </div>
      </Popup>
    </Marker>
  );
}

export default function StoreSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState(null); // { type: 'success' | 'error', message: '' }

  // Form State
  const [settings, setSettings] = useState({
    store_name: 'Qiyam Mart',
    delivery_charge: '40',
    min_order_amount: '200',
    free_delivery_above: '999',
    support_phone: '+91 96453 45333',
    support_email: 'qiyammartonline@gmail.com',
    store_timing: '8:00 AM - 10:00 PM',
    gst_number: '32CLRPM8316H1ZT',
    store_address: 'Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323',
    is_store_open: true,
    // Distance-Based Settings
    shop_latitude: '11.4293175',
    shop_longitude: '75.7572085',
    free_delivery_radius_km: '5',
    distance_base_charge: '30',
    distance_per_km_charge: '10',
    is_distance_charge_enabled: true,
    // Banner Settings
    hero_banner_title: 'Superfast Grocery Delivery',
    hero_banner_subtitle: 'Fresh groceries delivered to your doorstep in 10 minutes.',
    hero_banner_image: '',
    promo_banner_text: '⚡ FLAT 20% OFF on your first order! Use code QIYAM20',
    promo_banner_active: true,
  });

  // Snapshot of the last successfully loaded/saved configuration.
  // Draft form edits must not affect the active preview until Save succeeds.
  const [appliedSettings, setAppliedSettings] = useState(null);

  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  // Fetch current store settings from Django API
  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await api.get('/adminpanel/settings/');
      if (res.data) {
        setSettings((prev) => {
          const mergedSettings = { ...prev, ...res.data };
          setAppliedSettings(mergedSettings);
          return mergedSettings;
        });
      }
    } catch (err) {
      console.error('Failed to load store settings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setSettings((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setNotification(null);

    try {
      await api.post('/adminpanel/settings/', settings);
      setAppliedSettings({ ...settings });
      showNotification('success', 'Store settings & hero banners updated successfully!');
    } catch (err) {
      console.error('Failed to update settings:', err);
      showNotification('error', err.response?.data?.detail || 'Failed to save store settings.');
    } finally {
      setSubmitting(false);
    }
  };

  // Values used by the preview represent the last successfully saved configuration.
  const previewSettings = appliedSettings || settings;

  if (loading) {
    return (
      <div className="p-8 sm:p-12 text-center text-xs font-semibold text-gray-400 font-poppins min-h-[50vh] flex items-center justify-center">
        Loading store configuration...
      </div>
    );
  }

  return (
    <div className="font-poppins space-y-4 sm:space-y-6 max-w-4xl mx-auto p-3 sm:p-6 pb-20 sm:pb-6">
      {/* Header */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs">
        <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-500 uppercase tracking-widest block">
          System Configuration
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-gray-800 tracking-tight mt-0.5">
          Store Settings & Banners
        </h1>
        <p className="text-xs text-gray-400 font-medium mt-0.5">
          Manage store banners, delivery charges, and storefront availability.
        </p>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div className={`p-3.5 sm:p-4 rounded-2xl border flex items-center justify-between transition-all ${
          notification.type === 'success' 
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700' 
            : 'bg-rose-50 border-rose-200 text-rose-700'
        }`}>
          <div className="flex items-center gap-2.5 text-xs font-bold">
            {notification.type === 'success' ? (
              <FiCheckCircle className="text-base shrink-0" />
            ) : (
              <FiAlertCircle className="text-base shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
          <button 
            type="button"
            onClick={() => setNotification(null)} 
            className="text-xs opacity-60 hover:opacity-100 p-1 cursor-pointer"
          >
            <FiX />
          </button>
        </div>
      )}

      {/* Home page banners: add several, each with an optional button to a category / product / page / link */}
      <BannerManager />

      {/* Dynamic Delivery Slots & Express Delivery Management */}
      <DeliverySlotManager />

      <form onSubmit={handleSave} className="space-y-4 sm:space-y-6">
        {/* Storefront Hero & Promo Banners Section */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 flex items-center gap-2">
            <FiShoppingBag className="text-emerald-500 text-sm shrink-0" /> Storefront Banners & Branding
          </h2>
          <p className="text-[11px] text-gray-400 font-medium -mt-2">
            The hero banner fields below are only used as a fallback when no banner has been added in “Home Page Banners” above.
          </p>

          <div className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Hero Banner Title
              </label>
              <input
                type="text"
                name="hero_banner_title"
                value={settings.hero_banner_title}
                onChange={handleChange}
                placeholder="e.g. Superfast Grocery Delivery"
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Hero Banner Subtitle
              </label>
              <input
                type="text"
                name="hero_banner_subtitle"
                value={settings.hero_banner_subtitle}
                onChange={handleChange}
                placeholder="e.g. Fresh groceries delivered to your doorstep in 10 minutes."
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Hero Banner Image URL (Optional)
              </label>
              <input
                type="text"
                name="hero_banner_image"
                value={settings.hero_banner_image}
                onChange={handleChange}
                placeholder="https://images.unsplash.com/photo-..."
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Top Announcement Bar Text
              </label>
              <input
                type="text"
                name="promo_banner_text"
                value={settings.promo_banner_text}
                onChange={handleChange}
                placeholder="⚡ FLAT 20% OFF on your first order!"
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>

            {/* Toggle Switch */}
            <div className="flex items-center justify-between p-3.5 bg-gray-50/80 rounded-xl sm:rounded-2xl border border-gray-200/60 gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-800">Show Top Promo Announcement Bar</p>
                <p className="text-[10px] text-gray-400 font-medium leading-tight mt-0.5">
                  Display promo banner on top of the storefront header.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  name="promo_banner_active"
                  checked={settings.promo_banner_active}
                  onChange={handleChange}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>
          </div>
        </div>

        {/* General Store Identity */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 flex items-center gap-2">
            <FiShoppingBag className="text-emerald-500 text-sm shrink-0" /> Store Profile
          </h2>

          <div className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Store Brand Name
              </label>
              <input
                type="text"
                name="store_name"
                value={settings.store_name}
                onChange={handleChange}
                placeholder="e.g. Qiyam Mart"
                required
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>

            {/* Store Open/Closed Toggle */}
            <div className="flex items-center justify-between p-3.5 bg-gray-50/80 rounded-xl sm:rounded-2xl border border-gray-200/60 gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <FiPower className={settings.is_store_open ? "text-emerald-500" : "text-rose-500"} />
                  Store Acceptance Status
                </p>
                <p className="text-[10px] text-gray-400 font-medium leading-tight mt-0.5">
                  Toggle whether customers can place new orders right now.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  name="is_store_open"
                  checked={settings.is_store_open}
                  onChange={handleChange}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Pricing & Delivery Rules */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 flex items-center gap-2">
            <FiTruck className="text-emerald-500 text-sm shrink-0" /> Checkout & Delivery Rules
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Delivery Charge (₹)
              </label>
              <input
                type="number"
                name="delivery_charge"
                value={settings.delivery_charge}
                onChange={handleChange}
                required
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Min. Order Amount (₹)
              </label>
              <input
                type="number"
                name="min_order_amount"
                value={settings.min_order_amount}
                onChange={handleChange}
                required
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
              Free Delivery Threshold (₹)
            </label>
            <input
              type="number"
              name="free_delivery_above"
              value={settings.free_delivery_above}
              onChange={handleChange}
              placeholder="e.g. 999 (Set 0 to disable)"
              className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
            />
            <p className="text-[10px] text-gray-400 font-medium mt-1">
              Orders totaling above this value will automatically get zero delivery charge.
            </p>
          </div>
        </div>

        {/* Distance-Based Delivery Charges Section */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 flex items-center gap-2">
                <FiCompass className="text-emerald-500 text-sm shrink-0" /> Distance-Based Delivery Charges
              </h2>
              <p className="text-[11px] text-gray-400 font-medium mt-0.5">
                Set central shop coordinates, circular free delivery radius, and incremental distance charges.
              </p>
            </div>

            {/* Toggle Distance Charges */}
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-xs font-bold text-gray-700">Enable Distance Charges</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  name="is_distance_charge_enabled"
                  checked={settings.is_distance_charge_enabled !== false}
                  onChange={handleChange}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>
          </div>

          {/* Pricing Parameters Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Free Delivery Radius (km)
              </label>
              <input
                type="number"
                step="0.1"
                name="free_delivery_radius_km"
                value={settings.free_delivery_radius_km}
                onChange={handleChange}
                required
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
              <p className="text-[10px] text-gray-400 font-medium mt-0.5">Default: 5 km (₹0 extra charge)</p>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Extra Charge After Free Radius (₹)
              </label>
              <input
                type="number"
                name="distance_base_charge"
                value={settings.distance_base_charge}
                onChange={handleChange}
                required
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
              <p className="text-[10px] text-gray-400 font-medium mt-0.5">Charge for 1st km beyond free radius</p>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Additional Charge Per KM (₹)
              </label>
              <input
                type="number"
                name="distance_per_km_charge"
                value={settings.distance_per_km_charge}
                onChange={handleChange}
                required
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
              <p className="text-[10px] text-gray-400 font-medium mt-0.5">Charge per every subsequent kilometre</p>
            </div>
          </div>

          {/* Shop Coordinates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Shop Latitude
              </label>
              <input
                type="text"
                name="shop_latitude"
                value={settings.shop_latitude}
                onChange={handleChange}
                required
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition font-mono"
              />
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                current shop latitude: 11.42931750
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Shop Longitude
              </label>
              <input
                type="text"
                name="shop_longitude"
                value={settings.shop_longitude}
                onChange={handleChange}
                required
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition font-mono"
              />
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                current shop longitude: 75.75720850
              </label>
            </div>
          </div>

          {/* Interactive Map Preview */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-gray-600 uppercase flex items-center gap-1.5">
                <FiMapPin className="text-emerald-500" />
                <span>Shop Hub & Free Delivery Boundary Preview</span>
              </span>
              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                Radius: {Number(previewSettings.free_delivery_radius_km || 5)} km
              </span>
            </div>

            <div className="h-60 sm:h-72 w-full rounded-2xl overflow-hidden border border-gray-200 relative">
              <MapContainer
                center={[Number(previewSettings.shop_latitude || 11.4293175), Number(previewSettings.shop_longitude || 75.7572085)]}
                zoom={13}
                scrollWheelZoom={true}
                className="h-full w-full"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <AdminMapCenter
                  position={[Number(previewSettings.shop_latitude || 11.4293175), Number(previewSettings.shop_longitude || 75.7572085)]}
                />

                {/* Free Delivery Circular Zone Boundary */}
                <Circle
                  center={[Number(previewSettings.shop_latitude || 11.4293175), Number(previewSettings.shop_longitude || 75.7572085)]}
                  radius={Number(previewSettings.free_delivery_radius_km || 5) * 1000}
                  pathOptions={{
                    color: '#059669',
                    fillColor: '#10b981',
                    fillOpacity: 0.15,
                    weight: 2.5,
                    dashArray: '5, 8',
                  }}
                />

                {/* Draggable Shop Marker */}
                <DraggableShopMarker
                  position={[Number(settings.shop_latitude || 11.4293175), Number(settings.shop_longitude || 75.7572085)]}
                  onChange={(lat, lng) => {
                    setSettings((prev) => ({
                      ...prev,
                      shop_latitude: lat.toFixed(7),
                      shop_longitude: lng.toFixed(7),
                    }));
                  }}
                />
              </MapContainer>
            </div>
            <p className="text-[10px] text-gray-400">
              💡 Tap or drag the green shop icon on the map to adjust coordinates. The dashed circle shows the free delivery zone.
            </p>
          </div>

          {/* Sample Calculation Preview Table */}
          <div className="bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100 space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 block">
              Live Delivery Charge Preview (Based on current parameters above)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
              {[
                { dist: 4.0, label: '4.0 km' },
                { dist: Number(previewSettings.free_delivery_radius_km || 5), label: `${Number(previewSettings.free_delivery_radius_km || 5).toFixed(1)} km (Radius)` },
                { dist: Number(previewSettings.free_delivery_radius_km || 5) + 0.5, label: `${(Number(previewSettings.free_delivery_radius_km || 5) + 0.5).toFixed(1)} km` },
                { dist: Number(previewSettings.free_delivery_radius_km || 5) + 1.0, label: `${(Number(previewSettings.free_delivery_radius_km || 5) + 1.0).toFixed(1)} km` },
                { dist: Number(previewSettings.free_delivery_radius_km || 5) + 2.0, label: `${(Number(previewSettings.free_delivery_radius_km || 5) + 2.0).toFixed(1)} km` },
                { dist: Number(previewSettings.free_delivery_radius_km || 5) + 3.0, label: `${(Number(previewSettings.free_delivery_radius_km || 5) + 3.0).toFixed(1)} km` },
                { dist: Number(previewSettings.free_delivery_radius_km || 5) + 5.0, label: `${(Number(previewSettings.free_delivery_radius_km || 5) + 5.0).toFixed(1)} km` },
                { dist: 15.0, label: '15.0 km' },
              ].map((sample) => {
                const charge = calculateDistanceDeliveryCharge(sample.dist, {
                  free_delivery_radius_km: previewSettings.free_delivery_radius_km,
                  distance_base_charge: previewSettings.distance_base_charge,
                  distance_per_km_charge: previewSettings.distance_per_km_charge,
                  is_distance_charge_enabled: previewSettings.is_distance_charge_enabled,
                });
                return (
                  <div key={sample.label} className="bg-white p-2 rounded-xl border border-gray-100 shadow-2xs">
                    <span className="text-[10px] font-medium text-gray-400 block">{sample.label}</span>
                    <span className={`text-xs font-black ${charge > 0 ? 'text-amber-700' : 'text-emerald-600'}`}>
                      {charge > 0 ? `+₹${charge}` : '₹0 (Free)'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* Support Contact */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-100 shadow-xs space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 flex items-center gap-2">
            <FiPhone className="text-emerald-500 text-sm shrink-0" /> Customer Support Details
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Support Phone
              </label>
              <input
                type="text"
                name="support_phone"
                value={settings.support_phone}
                onChange={handleChange}
                placeholder="+91 96453 45333"
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Support Email
              </label>
              <input
                type="email"
                name="support_email"
                value={settings.support_email}
                onChange={handleChange}
                placeholder="qiyammartonline@gmail.com"
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Offline Store / Operating Timing
              </label>
              <input
                type="text"
                name="store_timing"
                value={settings.store_timing || ''}
                onChange={handleChange}
                placeholder="8:00 AM - 10:00 PM"
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
              <p className="text-[10px] text-gray-400 font-medium mt-1">
                Daily offline store operational hours displayed on customer support &amp; contact pages.
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Store GST Number (GSTIN)
              </label>
              <input
                type="text"
                name="gst_number"
                value={settings.gst_number || ''}
                onChange={handleChange}
                placeholder="32CLRPM8316H1ZT"
                maxLength={15}
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold font-mono text-gray-800 focus:outline-none focus:border-emerald-500 transition uppercase"
              />
              <p className="text-[10px] text-gray-400 font-medium mt-1">
                Official 15-digit GSTIN printed on tax invoices, checkout receipts, and customer documents.
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                Registered Shop / Business Address
              </label>
              <textarea
                name="store_address"
                rows={2}
                value={settings.store_address || ''}
                onChange={handleChange}
                placeholder="Building No. 50 C, QiyamMart, Puthanchery, Near GLPS Puthanchery, Ulliyeri, Kozhikode, Kerala - 673323"
                className="w-full px-4 py-2.5 bg-gray-50/80 border border-gray-200/80 rounded-xl sm:rounded-2xl text-xs font-bold text-gray-800 focus:outline-none focus:border-emerald-500 transition"
              />
              <p className="text-[10px] text-gray-400 font-medium mt-1">
                Official registered business address used on tax invoices, policy documents, and customer receipts.
              </p>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-8 py-3.5 rounded-xl sm:rounded-2xl transition shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-95"
          >
            <FiSave className="text-sm shrink-0" />
            {submitting ? 'Saving Configuration...' : 'Save Settings & Banners'}
          </button>
        </div>
      </form>
    </div>
  );
}