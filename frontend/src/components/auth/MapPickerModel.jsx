import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Geolocation } from '@capacitor/geolocation';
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
import 'leaflet/dist/leaflet.css';
import { FiX, FiCheck, FiNavigation, FiMapPin, FiTruck, FiInfo, FiAlertCircle } from 'react-icons/fi';
import api from '../../services/api';
import { showWarning, showError } from '../../context/PopupContext';
import {
  DEFAULT_SHOP_LOCATION,
  DEFAULT_DELIVERY_SETTINGS,
  calculateHaversineDistance,
  calculateDistanceDeliveryCharge,
} from '../../utils/deliveryPricing';

// Custom Map Markers
const createDivIcon = (bgColor, svgContent, size = 34) => {
  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `
      <div style="background-color: ${bgColor}; color: white; width: ${size}px; height: ${size}px; border-radius: 9999px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); border: 2.5px solid white;">
        ${svgContent}
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
};

const shopIcon = createDivIcon(
  '#059669', // Emerald 600
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>`,
  34
);

const customerIcon = createDivIcon(
  '#e11d48', // Rose 600
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`,
  34
);

function MapCenter({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position && position.lat && position.lng) {
      map.flyTo([position.lat, position.lng], map.getZoom() || 14, {
        animate: true,
        duration: 0.8,
      });
    }
  }, [position, map]);
  return null;
}

function DraggableCustomerMarker({ position, setPosition, onPositionChange }) {
  const markerRef = useRef(null);

  useMapEvents({
    click(e) {
      const newPos = { lat: e.latlng.lat, lng: e.latlng.lng };
      setPosition(newPos);
      onPositionChange(newPos.lat, newPos.lng);
    },
  });

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker != null) {
          const latlng = marker.getLatLng();
          const newPos = { lat: latlng.lat, lng: latlng.lng };
          setPosition(newPos);
          onPositionChange(newPos.lat, newPos.lng);
        }
      },
    }),
    [setPosition, onPositionChange]
  );

  return position ? (
    <Marker
      draggable={true}
      eventHandlers={eventHandlers}
      position={position}
      ref={markerRef}
      icon={customerIcon}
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

export const MapPickerModal = ({ isOpen, onClose, onSelectLocation, initialPosition }) => {
  const [storeSettings, setStoreSettings] = useState(DEFAULT_DELIVERY_SETTINGS);
  const [position, setPosition] = useState(() => initialPosition || null);
  const [label, setLabel] = useState('HOME');
  const [addressText, setAddressText] = useState('');
  const [rawAddressData, setRawAddressData] = useState(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const reverseGeocodeTimer = useRef(null);

  // Sync state whenever modal opens or initialPosition changes
  useEffect(() => {
    if (isOpen) {
      if (initialPosition && initialPosition.lat && initialPosition.lng) {
        setPosition(initialPosition);
      } else {
        setPosition(null);
        setAddressText('');
        setRawAddressData(null);
      }
    }
  }, [isOpen, initialPosition]);

  // Load active store settings
  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  const shopLat = Number(storeSettings.shop_latitude || DEFAULT_SHOP_LOCATION.lat);
  const shopLng = Number(storeSettings.shop_longitude || DEFAULT_SHOP_LOCATION.lng);
  const freeRadiusKm = Number(storeSettings.free_delivery_radius_km || 5);

  // Live Distance & Charge Computation
  const distanceKm = useMemo(() => {
    if (!position || !position.lat || !position.lng) return null;
    return calculateHaversineDistance(shopLat, shopLng, position.lat, position.lng);
  }, [shopLat, shopLng, position]);

  const isWithinFreeRadius = distanceKm !== null ? distanceKm <= freeRadiusKm : true;
  const additionalDistance = distanceKm !== null ? Math.max(0, Math.round((distanceKm - freeRadiusKm) * 100) / 100) : 0;
  const additionalDistanceCharge = useMemo(() => {
    if (distanceKm === null) return 0;
    return calculateDistanceDeliveryCharge(distanceKm, storeSettings);
  }, [distanceKm, storeSettings]);

  // Reverse Geocode with debounce
  const fetchAddressData = async (lat, lng) => {
    setIsGeocoding(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data) {
        if (data.display_name) {
          setAddressText(data.display_name);
        }
        if (data.address) {
          setRawAddressData(data.address);
        }
      }
    } catch (err) {
      console.warn('Reverse geocode error:', err);
    } finally {
      setIsGeocoding(false);
    }
  };

  const debouncedFetchAddress = (lat, lng) => {
    if (reverseGeocodeTimer.current) {
      clearTimeout(reverseGeocodeTimer.current);
    }
    reverseGeocodeTimer.current = setTimeout(() => {
      fetchAddressData(lat, lng);
    }, 600);
  };

  // Initial reverse geocode
  useEffect(() => {
    if (isOpen && position && position.lat && position.lng && !addressText) {
      debouncedFetchAddress(position.lat, position.lng);
    }
    return () => {
      if (reverseGeocodeTimer.current) clearTimeout(reverseGeocodeTimer.current);
    };
  }, [isOpen, position]);

  // Use Browser GPS
  const handleUseGPS = async () => {
    setIsLocating(true);
    try {
      let permissions = await Geolocation.checkPermissions();
      if (permissions.location !== 'granted' && permissions.coarseLocation !== 'granted') {
        permissions = await Geolocation.requestPermissions();
      }

      if (permissions.location !== 'granted' && permissions.coarseLocation !== 'granted') {
        showWarning('Location permission is required to detect your GPS position.', 'Location Permission');
        setIsLocating(false);
        return;
      }

      const gpsPos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      });

      const { latitude, longitude } = gpsPos.coords;
      if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
        setPosition({ lat: latitude, lng: longitude });
        debouncedFetchAddress(latitude, longitude);
      }
    } catch (error) {
      console.error('GPS error:', error);
      showError('Unable to retrieve your current location. Please tap on the map to select.', 'GPS Notice');
    } finally {
      setIsLocating(false);
    }
  };

  const handleConfirm = () => {
    if (!position || !position.lat || !position.lng) {
      showWarning('Selecting a delivery location on the map is compulsory. Please tap on the map or use GPS.', 'Location Required');
      return;
    }

    if (!addressText.trim()) {
      showWarning('Please select a point on the map or enter your address details.', 'Address Required');
      return;
    }

    const addrObj = rawAddressData || {};
    const houseName = addrObj.house_number || addrObj.building || addrObj.amenity || '';
    const roadName = addrObj.road || '';
    const areaName = addrObj.suburb || addrObj.neighbourhood || addrObj.residential || '';
    const villageName = addrObj.village || addrObj.town || '';
    const panchayatName = addrObj.municipality || addrObj.county || '';
    const pincodeVal = addrObj.postcode || '';

    onSelectLocation({
      label,
      street_address: addressText.trim(),
      latitude: position.lat,
      longitude: position.lng,
      house_name: houseName,
      road: roadName,
      area: areaName,
      village: villageName,
      panchayat: panchayatName,
      district: 'Kozhikode',
      pincode: pincodeVal,
      distance_km: distanceKm,
      is_within_free_radius: isWithinFreeRadius,
      distance_charge: additionalDistanceCharge,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-150 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 font-poppins">
      <div className="bg-white w-full max-w-xl rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[95vh] sm:max-h-[90vh] animate-fade-in border border-gray-100">
        
        {/* Modal Header */}
        <div className="p-4 bg-white border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-gray-800 flex items-center gap-1.5">
              <FiMapPin className="text-emerald-600" />
              <span>Select Delivery Location on Map</span>
            </h3>
            <p className="text-[11px] text-gray-400 font-medium">
              Click anywhere or drag the red marker to adjust your delivery pin.
            </p>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
          >
            <FiX className="text-lg" />
          </button>
        </div>

        {/* Map View */}
        <div className="h-64 sm:h-72 w-full relative bg-gray-100">
          <MapContainer
            center={position ? [position.lat, position.lng] : [shopLat, shopLng]}
            zoom={position ? 14 : 12}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {position && <MapCenter position={position} />}

            {/* Qiyam Mart Shop Marker */}
            <Marker position={[shopLat, shopLng]} icon={shopIcon}>
              <Popup>
                <div className="text-center font-poppins">
                  <p className="font-bold text-xs text-emerald-800">🏪 Qiyam Mart</p>
                  <p className="text-[10px] text-gray-600">Central Delivery Hub</p>
                  <p className="text-[9px] text-emerald-600 font-bold mt-0.5">{freeRadiusKm} km Free Delivery Zone</p>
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
            >
              <Popup>
                <div className="text-center font-poppins">
                  <p className="font-bold text-xs text-emerald-700">Free Delivery Radius</p>
                  <p className="text-[10px] text-gray-500">Orders within {freeRadiusKm} km incur ₹0 distance charge.</p>
                </div>
              </Popup>
            </Circle>

            {/* Customer Draggable Marker */}
            <DraggableCustomerMarker
              position={position}
              setPosition={setPosition}
              onPositionChange={debouncedFetchAddress}
            />

            {/* Line connecting shop to customer */}
            {position && position.lat && position.lng && (
              <Polyline
                positions={[
                  [shopLat, shopLng],
                  [position.lat, position.lng],
                ]}
                pathOptions={{
                  color: isWithinFreeRadius ? '#059669' : '#f59e0b',
                  weight: 2.5,
                  dashArray: '6, 6',
                  opacity: 0.85,
                }}
              />
            )}
          </MapContainer>

          {/* Quick GPS Button */}
          <button
            onClick={handleUseGPS}
            disabled={isLocating}
            className="absolute bottom-3 right-3 z-[1000] bg-white text-emerald-700 font-bold px-3 py-2 rounded-xl text-xs shadow-lg flex items-center gap-1.5 hover:bg-emerald-50 active:scale-95 transition cursor-pointer border border-emerald-100"
          >
            <FiNavigation className={isLocating ? 'animate-spin' : ''} />
            <span>{isLocating ? 'Detecting...' : 'Use Current GPS'}</span>
          </button>
        </div>

        {/* Distance Breakdown & Live Pricing Badge or Compulsory Notice */}
        {!position ? (
          <div className="p-4 bg-amber-50 border-b border-amber-200/80 space-y-1 text-center">
            <div className="flex items-center justify-center gap-1.5 text-amber-900 font-extrabold text-xs">
              <FiMapPin className="text-amber-600 text-sm animate-bounce" />
              <span>Map location selection is compulsory</span>
            </div>
            <p className="text-[11px] text-amber-800 font-medium">
              Please tap anywhere on the map or click <strong>"Use Current GPS"</strong> to pinpoint your delivery location.
            </p>
          </div>
        ) : (
          <div className="p-4 bg-gray-50/70 border-b border-gray-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                Selected Delivery Location
              </span>
              <span className="text-xs font-mono font-bold text-gray-700">
                {position.lat.toFixed(5)}, {position.lng.toFixed(5)}
              </span>
            </div>

            {/* 4 Metrics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="bg-white p-2 rounded-xl border border-gray-100 shadow-xs">
                <span className="text-[10px] font-medium text-gray-400 block">Distance from Hub</span>
                <span className="text-xs sm:text-sm font-black text-gray-800">{distanceKm} km</span>
              </div>

              <div className="bg-white p-2 rounded-xl border border-gray-100 shadow-xs">
                <span className="text-[10px] font-medium text-gray-400 block">Free Distance</span>
                <span className="text-xs sm:text-sm font-black text-emerald-600">{freeRadiusKm} km</span>
              </div>

              <div className="bg-white p-2 rounded-xl border border-gray-100 shadow-xs">
                <span className="text-[10px] font-medium text-gray-400 block">Extra Distance</span>
                <span className="text-xs sm:text-sm font-black text-amber-600">{additionalDistance} km</span>
              </div>

              <div className="bg-white p-2 rounded-xl border border-gray-100 shadow-xs">
                <span className="text-[10px] font-medium text-gray-400 block">Distance Charge</span>
                <span className={`text-xs sm:text-sm font-black ${additionalDistanceCharge > 0 ? 'text-amber-700' : 'text-emerald-600'}`}>
                  {additionalDistanceCharge > 0 ? `+₹${additionalDistanceCharge}` : '₹0 (Free)'}
                </span>
              </div>
            </div>

            {/* Explanatory Banner */}
            <div className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-bold ${
              isWithinFreeRadius 
                ? 'bg-emerald-50 border-emerald-200/80 text-emerald-800' 
                : 'bg-amber-50 border-amber-200/80 text-amber-900'
            }`}>
              {isWithinFreeRadius ? (
                <>
                  <FiCheck className="text-base text-emerald-600 shrink-0" />
                  <span>Great! Your location is within our {freeRadiusKm} km free distance zone.</span>
                </>
              ) : (
                <>
                  <FiAlertCircle className="text-base text-amber-600 shrink-0" />
                  <span>
                    Your location is outside the free {freeRadiusKm} km zone. An additional delivery charge of ₹{additionalDistanceCharge} applies.
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Address Input & Confirmation */}
        <div className="p-4 space-y-3 bg-white overflow-y-auto">
          <div>
            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Tag As</label>
            <div className="flex gap-2">
              {['HOME', 'WORK', 'OTHER'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setLabel(type)}
                  className={`px-4 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    label === type
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[10px] font-bold text-gray-400 uppercase">
                Selected Location Address
              </label>
              {isGeocoding && (
                <span className="text-[10px] font-bold text-emerald-600 animate-pulse">
                  Detecting street details...
                </span>
              )}
            </div>
            <textarea
              rows={2}
              value={addressText}
              onChange={(e) => setAddressText(e.target.value)}
              placeholder={position ? "Enter building, flat or street details..." : "Please click on the map or use GPS to select your location..."}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 font-medium resize-none text-gray-800 transition"
            />
          </div>

          <button
            onClick={handleConfirm}
            disabled={!position}
            className={`w-full py-3 text-xs font-black rounded-xl shadow-md flex items-center justify-center gap-2 transition ${
              !position
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed shadow-none'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-700/20 cursor-pointer active:scale-[0.99]'
            }`}
          >
            <FiCheck className="text-sm" />
            <span>{!position ? 'Select Location on Map to Confirm' : 'Confirm Delivery Location'}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
