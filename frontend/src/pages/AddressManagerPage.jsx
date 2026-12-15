import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Geolocation } from "@capacitor/geolocation";
import { Capacitor } from "@capacitor/core";
import { 
  FiArrowLeft, 
  FiMapPin, 
  FiPlus, 
  FiTrash2, 
  FiEdit2, 
  FiCheckCircle, 
  FiX,
  FiNavigation,
  FiLoader,
  FiAlertCircle,
  FiInfo
} from 'react-icons/fi';
import {
  MapContainer,
  TileLayer,
  Marker,
  Circle,
  Polyline,
  Popup,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import api from '../services/api';
import { showConfirm, showSuccess, showError, showWarning } from '../context/PopupContext';
import {
  DEFAULT_SHOP_LOCATION,
  DEFAULT_DELIVERY_SETTINGS,
  calculateHaversineDistance,
  calculateDistanceDeliveryCharge,
} from '../utils/deliveryPricing';

const shopMarkerIcon = L.divIcon({
  className: 'custom-shop-marker',
  html: `
    <div style="background-color: #059669; color: white; width: 34px; height: 34px; border-radius: 9999px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); border: 2.5px solid white;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
    </div>
  `,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
  popupAnchor: [0, -17],
});

const customerMarkerIcon = L.divIcon({
  className: 'custom-customer-marker',
  html: `
    <div style="background-color: #e11d48; color: white; width: 34px; height: 34px; border-radius: 9999px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); border: 2.5px solid white;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
    </div>
  `,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
  popupAnchor: [0, -17],
});

// Kozhikode delivery zone bounding box
const KOZHIKODE_BOUNDS = {
  south: 10.95,
  north: 11.65,
  west: 75.45,
  east: 76.30,
};

const insideKozhikode = (lat, lng) => {
  if (lat === null || lng === null || lat === undefined || lng === undefined) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (isNaN(nLat) || isNaN(nLng)) return false;

  return (
    nLat >= KOZHIKODE_BOUNDS.south &&
    nLat <= KOZHIKODE_BOUNDS.north &&
    nLng >= KOZHIKODE_BOUNDS.west &&
    nLng <= KOZHIKODE_BOUNDS.east
  );
};

function MapCenter({ position }) {
  const map = useMap();

  useEffect(() => {
    if (!position) return;

    map.flyTo(
      position,
      16,
      {
        animate: true,
        duration: 1,
      }
    );
  }, [position, map]);

  return null;
}

const roundCoord = (val) => {
  if (val === null || val === undefined || isNaN(val)) return null;
  return Number(parseFloat(val).toFixed(8));
};

// Helper component for map click events and draggable marker
function LocationMarker({ position, setPosition, reverseGeocode }) {
  const markerRef = useRef(null);

  useMapEvents({
    click(e) {
      const { lat, lng } = e.latlng;

      const cleanLat = roundCoord(lat);
      const cleanLng = roundCoord(lng);

      if (cleanLat === null || cleanLng === null) {
        showError("Invalid map coordinates.", "Location Error");
        return;
      }

      if (!insideKozhikode(cleanLat, cleanLng)) {
        showWarning(
          "Selected point is outside Kozhikode District. Please pick a location within Kozhikode.",
          "Delivery Zone"
        );
        return;
      }

      setPosition([cleanLat, cleanLng]);
      reverseGeocode(cleanLat, cleanLng);
    },
  });

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker != null) {
          const latlng = marker.getLatLng();
          const cleanLat = roundCoord(latlng.lat);
          const cleanLng = roundCoord(latlng.lng);
          if (cleanLat !== null && cleanLng !== null) {
            setPosition([cleanLat, cleanLng]);
            reverseGeocode(cleanLat, cleanLng);
          }
        }
      },
    }),
    [setPosition, reverseGeocode]
  );

  return position ? (
    <Marker
      draggable={true}
      eventHandlers={eventHandlers}
      position={position}
      ref={markerRef}
      icon={customerMarkerIcon}
    >
      <Popup>
        <div className="text-center font-poppins">
          <p className="font-bold text-xs text-gray-800">Your Delivery Location</p>
          <p className="text-[10px] text-gray-500 mt-0.5">Drag to adjust your exact spot</p>
        </div>
      </Popup>
    </Marker>
  ) : null;
}

export default function AddressManagerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const isCheckoutSelection = location.state?.fromCheckout === true;
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal State
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [isLocating, setIsLocating] = useState(false);
  
  // Map State (null initially when adding a new address: user must select!)
  const [mapPosition, setMapPosition] = useState(null);
  
  // Extended Breakdown Form State
  const [storeSettings, setStoreSettings] = useState(DEFAULT_DELIVERY_SETTINGS);
  const [formData, setFormData] = useState({
    label: 'HOME',
    house_name: '',
    road: '',
    area: '',
    village: '',
    panchayat: '',
    taluk: '',
    district: 'Kozhikode',
    state: 'Kerala',
    country: 'India',
    street_address: '',
    city: 'Kozhikode',
    pincode: '',
    latitude: null,
    longitude: null,
    is_default: false
  });

  // Keep checkout and Navbar synchronized with the selected saved address.
  const selectAddressForCheckout = (addr) => {
    if (!addr?.id) return;

    const house = addr.house_name && addr.house_name !== addr.street_address ? addr.house_name : '';
    const street = addr.street_address || [addr.road, addr.area, addr.village].filter(Boolean).join(', ');
    const mainAddress = [house, street].filter(Boolean).join(', ') || addr.city || addr.district || 'Kozhikode';
    const displayAddress = addr.label ? `${addr.label} — ${mainAddress}` : mainAddress;

    localStorage.setItem('selected_address_id', String(addr.id));
    localStorage.setItem('selected_delivery_location', displayAddress);
    localStorage.setItem('selected_address_data', JSON.stringify(addr));
    window.dispatchEvent(new Event('storage'));
    navigate(-1);
  };

  // Fetch addresses and store settings
  const fetchAddresses = async () => {
    try {
      setError('');
      const response = await api.get('/accounts/addresses/');
      const list = Array.isArray(response.data) ? response.data : response.data.results || [];
      setAddresses(list);
    } catch (err) {
      console.error("Failed to load addresses:", err);
      setError('Could not load your saved addresses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAddresses();
    api.get('/adminpanel/settings/')
      .then((res) => {
        if (res.data) {
          setStoreSettings((prev) => ({
            ...prev,
            ...res.data,
            shop_latitude: Number(res.data.shop_latitude || DEFAULT_SHOP_LOCATION.lat),
            shop_longitude: Number(res.data.shop_longitude || DEFAULT_SHOP_LOCATION.lng),
            free_delivery_radius_km: Number(res.data.free_delivery_radius_km || 5),
            distance_base_charge: Number(res.data.distance_base_charge || 30),
            distance_per_km_charge: Number(res.data.distance_per_km_charge || 10),
            is_distance_charge_enabled: res.data.is_distance_charge_enabled !== false,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const shopLat = Number(storeSettings.shop_latitude || DEFAULT_SHOP_LOCATION.lat);
  const shopLng = Number(storeSettings.shop_longitude || DEFAULT_SHOP_LOCATION.lng);
  const freeRadiusKm = Number(storeSettings.free_delivery_radius_km || 5);

  const currentDistKm = useMemo(() => {
    if (!mapPosition || !mapPosition[0] || !mapPosition[1]) return null;
    return calculateHaversineDistance(shopLat, shopLng, mapPosition[0], mapPosition[1]);
  }, [shopLat, shopLng, mapPosition]);

  const isWithinFree = currentDistKm !== null ? currentDistKm <= freeRadiusKm : true;
  const extraDistKm = currentDistKm !== null ? Math.max(0, Math.round((currentDistKm - freeRadiusKm) * 100) / 100) : 0;
  const extraDistCharge = useMemo(() => {
    if (currentDistKm === null) return 0;
    return calculateDistanceDeliveryCharge(currentDistKm, storeSettings);
  }, [currentDistKm, storeSettings]);

  const resetForm = () => {
    setFormData({ 
      label: 'HOME', 
      house_name: '',
      road: '',
      area: '',
      village: '',
      panchayat: '',
      taluk: '',
      district: 'Kozhikode',
      state: 'Kerala',
      country: 'India',
      street_address: '', 
      city: 'Kozhikode', 
      pincode: '', 
      latitude: null, 
      longitude: null, 
      is_default: false 
    });
    setMapPosition(null);
    setEditingId(null);
    setShowForm(false);
  };

  const handleOpenAddModal = () => {
    resetForm();
    setShowForm(true);
  };

  const handleOpenEditModal = (addr) => {
    setEditingId(addr.id);
    const hasCoords = addr.latitude !== null && addr.latitude !== undefined && addr.longitude !== null && addr.longitude !== undefined;
    const lat = hasCoords ? Number(addr.latitude) : null;
    const lng = hasCoords ? Number(addr.longitude) : null;
    
    setMapPosition(hasCoords ? [lat, lng] : null);
    setFormData({
      label: addr.label || 'HOME',
      house_name: addr.house_name || '',
      road: addr.road || '',
      area: addr.area || '',
      village: addr.village || '',
      panchayat: addr.panchayat || '',
      taluk: addr.taluk || '',
      district: addr.district || 'Kozhikode',
      state: addr.state || 'Kerala',
      country: addr.country || 'India',
      street_address: addr.street_address || '',
      city: addr.city || 'Kozhikode',
      pincode: addr.pincode || '',
      latitude: lat,
      longitude: lng,
      is_default: addr.is_default || false
    });
    setShowForm(true);
  };

  const handleChange = (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setFormData({ ...formData, [e.target.name]: value });
  };

  // Reverse geocode the selected map point and fill the existing form fields.
  // No additional inputs are added; users can still edit the detected values.
  const reverseGeocode = async (lat, lon) => {
    try {
      setIsLocating(true);

      const cleanLat = roundCoord(lat);
      const cleanLng = roundCoord(lon);

      setFormData(prev => ({
        ...prev,
        latitude: cleanLat,
        longitude: cleanLng
      }));

      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${cleanLat}&lon=${cleanLng}`,
        { headers: { Accept: 'application/json' } }
      );

      if (!res.ok) {
        throw new Error(`Address lookup failed (${res.status})`);
      }

      const data = await res.json();
      const addr = data?.address;

      if (!addr) {
        showWarning('Location selected, but address details could not be detected. Please fill the visible fields manually.', 'Address Details');
        return;
      }

      // Prefer specific address components to avoid putting the same area
      // into both Road and Area.
      const road = (
        addr.road ||
        addr.pedestrian ||
        addr.residential ||
        addr.footway ||
        addr.path ||
        ''
      );

      const area = (
        addr.neighbourhood ||
        addr.suburb ||
        addr.quarter ||
        addr.city_district ||
        addr.hamlet ||
        ''
      );

      const village = addr.village || addr.town || addr.city || '';
      const panchayat = addr.municipality || addr.county || '';
      const taluk = addr.state_district || '';
      const pincode = addr.postcode || '';
      const detectedHouse = addr.house_number || addr.building || '';

      const fullStreet = [road, area, village].filter(Boolean).join(', ');

      setFormData(prev => ({
        ...prev,
        // Only auto-fill house/flat when the map provider has a real value.
        // Never overwrite a name the customer has already typed.
        house_name: prev.house_name || detectedHouse,
        road: road || prev.road,
        area: area || prev.area,
        village: village || prev.village,
        panchayat: panchayat || prev.panchayat,
        taluk: taluk || prev.taluk,
        district: 'Kozhikode',
        state: addr.state || 'Kerala',
        country: addr.country || 'India',
        city: 'Kozhikode',
        street_address: data.display_name || fullStreet || prev.street_address,
        pincode: pincode || prev.pincode,
        latitude: cleanLat,
        longitude: cleanLng
      }));
    } catch (err) {
      console.error('Failed to fetch address details from coordinates:', err);
      showWarning('Location selected, but automatic address lookup failed. You can fill the existing fields manually.', 'Address Details');
    } finally {
      setIsLocating(false);
    }
  };

  // Get current location on both web browsers and native Android/iOS.
  const handleGetCurrentLocation = async () => {
    if (isLocating) return;

    setIsLocating(true);

    try {
      console.log("📍 Starting current location...");

      let position;

      if (Capacitor.isNativePlatform()) {
        // Native Android/iOS: use the Capacitor Geolocation plugin.
        let permissions = await Geolocation.checkPermissions();

        if (
          permissions.location !== "granted" &&
          permissions.coarseLocation !== "granted"
        ) {
          permissions = await Geolocation.requestPermissions();
        }

        if (
          permissions.location !== "granted" &&
          permissions.coarseLocation !== "granted"
        ) {
          throw new Error(
            "Location permission was denied. Please allow location access for Qiyam Mart in your device settings."
          );
        }

        position = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 30000,
          maximumAge: 0,
        });
      } else {
        // Web: use the browser Geolocation API.
        if (!window.isSecureContext) {
          throw new Error(
            "Location access requires HTTPS. Please open Qiyam Mart using its secure HTTPS address."
          );
        }

        if (!navigator.geolocation) {
          throw new Error(
            "Your browser does not support location access. Please use an updated browser."
          );
        }

        position = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 30000,
            maximumAge: 0,
          });
        });
      }

      const { latitude, longitude, accuracy } = position.coords;

      console.log("📍 GPS result:", {
        latitude,
        longitude,
        accuracy,
      });

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        throw new Error("Invalid GPS coordinates received.");
      }

      if (!insideKozhikode(latitude, longitude)) {
        alert(
          "Your current GPS location is outside Kozhikode District. Please select a location inside Kozhikode on the map."
        );
        return;
      }

      const cleanLat = roundCoord(latitude);
      const cleanLng = roundCoord(longitude);

      setMapPosition([cleanLat, cleanLng]);
      await reverseGeocode(cleanLat, cleanLng);

      console.log("✅ Current location successfully loaded.");
    } catch (error) {
      console.error("❌ Location error:", error);
      console.error("❌ Error code:", error?.code);
      console.error("❌ Error message:", error?.message);

      let message = "Unable to fetch your location.";

      if (error?.code === 1) {
        message =
          "Location permission was denied. Please allow location access in your browser or device settings.";
      } else if (error?.code === 2) {
        message =
          "Your current location is unavailable. Please enable GPS/location services and try again.";
      } else if (error?.code === 3) {
        message =
          "Location request timed out. Please try again.";
      } else if (error?.message) {
        message += `\\n\\n${error.message}`;
      }

      alert(message);
    } finally {
      setIsLocating(false);
    }
  };

  // Create or Update Address
  const handleSaveAddress = async (e) => {
    e.preventDefault();
    try {
      setError('');

      if (!mapPosition || !formData.latitude || !formData.longitude) {
        setError('Selecting a delivery location on the map is compulsory. Please tap on the map or click "Use Current Location".');
        showWarning('Please select your delivery location on the map before saving your address. It is compulsory.', 'Location Required');
        return;
      }

      const cleanLat = roundCoord(formData.latitude);
      const cleanLng = roundCoord(formData.longitude);

      if (!insideKozhikode(cleanLat, cleanLng)) {
        setError('Selected address must be located within Kozhikode District.');
        return;
      }

      const payload = {
        ...formData,
        latitude: cleanLat,
        longitude: cleanLng
      };

      let savedAddress;
      if (editingId) {
        const response = await api.patch(`/accounts/addresses/${editingId}/`, payload);
        savedAddress = response.data;
      } else {
        const response = await api.post('/accounts/addresses/', payload);
        savedAddress = response.data;
      }

      if (isCheckoutSelection && savedAddress?.id) {
        selectAddressForCheckout(savedAddress);
        return;
      }

      resetForm();
      fetchAddresses();
    } catch (err) {
      console.error('Failed to save address:', err);
      setError('Failed to save address. Please check your inputs.');
    }
  };

  // Delete Address
  const handleDeleteAddress = async (id) => {
    const confirmed = await showConfirm({
      title: 'Delete Address?',
      message: 'Are you sure you want to delete this address?',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;
    try {
      setError('');
      await api.delete(`/accounts/addresses/${id}/`);
      fetchAddresses();
    } catch (err) {
      console.error('Failed to delete address:', err);
      setError('Failed to delete address. Please try again.');
    }
  };

  // Set Address as Default
  const handleSetDefault = async (id) => {
    try {
      setError('');
      await api.patch(`/accounts/addresses/${id}/`, { is_default: true });
      fetchAddresses();
    } catch (err) {
      console.error('Failed to set default address:', err);
      setError('Failed to update default address.');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-36 sm:pb-10 font-poppins">
      {/* Top Navigation Bar */}
      <div className="bg-white border-b border-gray-100 p-4 sticky top-0 z-30">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button 
            onClick={() => navigate(-1)} 
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 cursor-pointer transition"
          >
            <FiArrowLeft />
          </button>
          <h1 className="text-sm font-bold text-gray-800">{isCheckoutSelection ? "Choose Delivery Address" : "Manage Addresses"}</h1>
          <button 
            onClick={handleOpenAddModal}
            className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-600 font-bold flex items-center gap-1 text-xs transition cursor-pointer"
          >
            <FiPlus /> Add
          </button>
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 space-y-4">
        {/* Error Notification */}
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl text-xs font-bold">
            {error}
          </div>
        )}

        {/* Address List Display */}
        {loading ? (
          <div className="text-center py-10 text-xs text-gray-400 font-bold">
            Loading addresses...
          </div>
        ) : addresses.length === 0 ? (
          <div className="bg-white p-8 rounded-3xl text-center border border-gray-100 space-y-3">
            <FiMapPin className="text-3xl text-gray-300 mx-auto" />
            <p className="text-xs text-gray-500 font-medium">No addresses found. Add one to complete your orders faster!</p>
            <button
              onClick={handleOpenAddModal}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl text-xs transition cursor-pointer"
            >
              + Add Address
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                onClick={isCheckoutSelection ? () => selectAddressForCheckout(addr) : undefined}
                role={isCheckoutSelection ? "button" : undefined}
                tabIndex={isCheckoutSelection ? 0 : undefined}
                onKeyDown={isCheckoutSelection ? (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectAddressForCheckout(addr);
                  }
                } : undefined}
                className={`bg-white p-5 rounded-3xl border border-gray-100 space-y-3 shadow-xs hover:border-emerald-200 transition ${isCheckoutSelection ? 'cursor-pointer' : ''}`}
              >
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-600 uppercase tracking-wider">
                      {addr.label || 'HOME'}
                    </span>
                    {addr.is_default && (
                      <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md">
                        Default
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={(event) => { event.stopPropagation(); handleOpenEditModal(addr); }}
                      className="p-2 text-gray-400 hover:text-emerald-600 bg-gray-50 hover:bg-emerald-50 rounded-xl transition cursor-pointer"
                      title="Edit Address"
                    >
                      <FiEdit2 className="text-xs" />
                    </button>
                    <button
                      onClick={(event) => { event.stopPropagation(); handleDeleteAddress(addr.id); }}
                      className="p-2 text-gray-400 hover:text-rose-600 bg-gray-50 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                      title="Delete Address"
                    >
                      <FiTrash2 className="text-xs" />
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold text-gray-800">
                    {addr.house_name && addr.house_name !== addr.street_address 
                      ? `${addr.house_name}, ${addr.street_address || [addr.road, addr.area].filter(Boolean).join(', ')}` 
                      : (addr.street_address || [addr.house_name, addr.road, addr.area].filter(Boolean).join(', '))}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {[addr.village || addr.panchayat, addr.district || addr.city, addr.pincode].filter(Boolean).join(', ')}
                  </p>
                </div>

                {isCheckoutSelection && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      selectAddressForCheckout(addr);
                    }}
                    className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition"
                  >
                    Deliver to this address
                  </button>
                )}

                {!addr.is_default && (
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      handleSetDefault(addr.id);
                    }}
                    className="text-[11px] font-bold text-emerald-600 hover:underline flex items-center gap-1 cursor-pointer pt-1"
                  >
                    <FiCheckCircle className="text-xs" /> Set as Default
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Address Modal */}
      {showForm && (
        <div className="fixed inset-0 z-150 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl border-0 sm:border border-gray-100 space-y-4 max-h-[95vh] overflow-y-auto">
            
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <FiMapPin className="text-lg" />
                </div>
                <h3 className="text-sm font-bold text-gray-800">
                  {editingId ? 'Edit Address' : 'Add New Kozhikode Address'}
                </h3>
              </div>
              <button 
                onClick={resetForm}
                className="p-1.5 text-gray-400 hover:text-gray-700 bg-gray-50 rounded-xl hover:bg-gray-100 transition cursor-pointer"
              >
                <FiX className="text-base" />
              </button>
            </div>

            {/* Map Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Pinpoint Location in Kozhikode</label>
                <button
                  type="button"
                  onClick={handleGetCurrentLocation}
                  disabled={isLocating}
                  className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isLocating ? <FiLoader className="animate-spin" /> : <FiNavigation />} 
                  {isLocating ? 'Locating...' : 'Use Current Location'}
                </button>
              </div>

              <div className="h-56 w-full rounded-2xl overflow-hidden border border-gray-200 z-10 relative">
                <MapContainer
                  center={mapPosition || [shopLat, shopLng]}
                  zoom={mapPosition ? 14 : 12}
                  scrollWheelZoom={true}
                  className="h-full w-full"
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  {mapPosition && <MapCenter position={mapPosition} />}

                  {/* Qiyam Mart Shop Marker */}
                  <Marker position={[shopLat, shopLng]} icon={shopMarkerIcon}>
                    <Popup>
                      <div className="text-center font-poppins">
                        <p className="font-bold text-xs text-emerald-800">🏪 Qiyam Mart</p>
                        <p className="text-[10px] text-gray-600">Central Delivery Hub</p>
                        <p className="text-[9px] text-emerald-600 font-bold mt-0.5">{freeRadiusKm} km Free Zone</p>
                      </div>
                    </Popup>
                  </Marker>

                  {/* Free Delivery Circular Zone Boundary (Green) */}
                  <Circle
                    center={[shopLat, shopLng]}
                    radius={freeRadiusKm * 1000}
                    pathOptions={{
                      color: '#059669',
                      fillColor: '#10b981',
                      fillOpacity: 0.12,
                      weight: 2,
                      dashArray: '5, 8',
                    }}
                  />

                  {/* Customer Marker */}
                  <LocationMarker
                    position={mapPosition}
                    setPosition={setMapPosition}
                    reverseGeocode={reverseGeocode}
                  />

                  {/* Line between shop and customer */}
                  {mapPosition && (
                    <Polyline
                      positions={[
                        [shopLat, shopLng],
                        mapPosition,
                      ]}
                      pathOptions={{
                        color: isWithinFree ? '#059669' : '#f59e0b',
                        weight: 2.5,
                        dashArray: '6, 6',
                        opacity: 0.85,
                      }}
                    />
                  )}
                </MapContainer>
              </div>

              {/* Live Distance & Extra Charge Indicator / Compulsory Notice */}
              {!mapPosition ? (
                <div className="bg-amber-50 border-2 border-dashed border-amber-300 p-3.5 rounded-2xl text-center space-y-1">
                  <div className="flex items-center justify-center gap-1.5 text-amber-900 font-extrabold text-xs">
                    <FiMapPin className="text-amber-600 text-sm animate-bounce" />
                    <span>Map location selection is compulsory</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-snug font-medium">
                    Please tap anywhere on the map or click <strong>"Use Current Location"</strong> above to pinpoint your delivery address.
                  </p>
                </div>
              ) : (
                <div className="bg-gray-50/80 p-3 rounded-2xl border border-gray-100 space-y-2">
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="bg-white p-1.5 rounded-xl border border-gray-100 shadow-2xs">
                      <span className="text-[9px] font-medium text-gray-400 block">Distance</span>
                      <span className="text-xs font-black text-gray-800">{currentDistKm} km</span>
                    </div>
                    <div className="bg-white p-1.5 rounded-xl border border-gray-100 shadow-2xs">
                      <span className="text-[9px] font-medium text-gray-400 block">Free Radius</span>
                      <span className="text-xs font-black text-emerald-600">{freeRadiusKm} km</span>
                    </div>
                    <div className="bg-white p-1.5 rounded-xl border border-gray-100 shadow-2xs">
                      <span className="text-[9px] font-medium text-gray-400 block">Extra</span>
                      <span className="text-xs font-black text-amber-600">{extraDistKm} km</span>
                    </div>
                    <div className="bg-white p-1.5 rounded-xl border border-gray-100 shadow-2xs">
                      <span className="text-[9px] font-medium text-gray-400 block">Charge</span>
                      <span className={`text-xs font-black ${extraDistCharge > 0 ? 'text-amber-700' : 'text-emerald-600'}`}>
                        {extraDistCharge > 0 ? `+₹${extraDistCharge}` : '₹0'}
                      </span>
                    </div>
                  </div>

                  <div className={`p-2 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
                    isWithinFree 
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}>
                    {isWithinFree ? (
                      <>
                        <FiCheckCircle className="text-sm text-emerald-600 shrink-0" />
                        <span>Great! Your location is within our {freeRadiusKm} km free distance zone.</span>
                      </>
                    ) : (
                      <>
                        <FiAlertCircle className="text-sm text-amber-600 shrink-0" />
                        <span>Your location is outside the free {freeRadiusKm} km zone. Extra delivery charge: ₹{extraDistCharge}.</span>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Detailed Form */}
            <form onSubmit={handleSaveAddress} className="space-y-3">
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Label</label>
                  <select
                    name="label"
                    value={formData.label}
                    onChange={handleChange}
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold focus:outline-none focus:border-emerald-500"
                  >
                    <option value="HOME">Home</option>
                    <option value="WORK">Work</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">House / Flat Name</label>
                  <input
                    type="text"
                    name="house_name"
                    value={formData.house_name}
                    onChange={handleChange}
                    placeholder="e.g. Grace Villa"
                    required
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Road / Street</label>
                  <input
                    type="text"
                    name="road"
                    value={formData.road}
                    onChange={handleChange}
                    placeholder="e.g. Puthanchery"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Area / Landmark</label>
                  <input
                    type="text"
                    name="area"
                    value={formData.area}
                    onChange={handleChange}
                    placeholder="e.g. Kottooli"
                    required
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">District</label>
                  <input
                    type="text"
                    name="district"
                    value={formData.district}
                    readOnly
                    className="w-full p-3 bg-gray-100 border border-gray-200 rounded-xl text-xs font-bold text-gray-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Pincode</label>
                  <input
                    type="text"
                    name="pincode"
                    value={formData.pincode}
                    onChange={handleChange}
                    placeholder="673001"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  name="is_default"
                  checked={formData.is_default}
                  onChange={handleChange}
                  className="text-emerald-500 focus:ring-emerald-500 rounded"
                />
                <span className="text-xs font-bold text-gray-700">Set as default address</span>
              </label>

              <div className="pt-3 border-t border-gray-100 flex gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-1/2 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!mapPosition}
                  className={`w-1/2 py-3 font-bold text-xs rounded-xl shadow-lg transition flex items-center justify-center gap-1.5 ${
                    !mapPosition
                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed opacity-80 shadow-none'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/20 cursor-pointer active:scale-95'
                  }`}
                >
                  {!mapPosition ? 'Select on Map' : (editingId ? 'Update' : 'Save') + ' Address'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}
    </div>
  );
}