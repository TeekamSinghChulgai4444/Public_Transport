const MODE_COLORS = {
  bus: '#0f766e',
  metro: '#4f46e5',
  auto: '#d97706',
  taxi: '#0284c7'
};

const MODE_LABELS = {
  bus: 'B',
  metro: 'M',
  auto: 'A',
  taxi: 'T'
};

const MODE_NAMES = {
  bus: 'BUS',
  metro: 'METRO',
  auto: 'AUTO',
  taxi: 'TAXI'
};

let mapInstance = null;
let overlayGroup = null;
let lastCityKey = '';
let lastFitBoundsKey = '';

export function isLeafletAvailable() {
  return typeof window !== 'undefined' && typeof window.L !== 'undefined';
}

export function renderLeafletShell({
  state,
  plan,
  fromStopId,
  toStopId,
  mapPickTarget,
  realRoute
}) {
  const optionById = new Map((plan?.options || []).map((o) => [o.vehicleId, o]));
  const matchingCount = (state.vehicles || []).filter((v) => v.status !== 'offline' && optionById.has(v.id)).length;
  const activeModes = new Set((plan?.options || []).map((o) => o.mode));
  const nearestOverall = plan?.highlights?.nearest || null;
  const nearestBus =
    activeModes.size > 1
      ? (plan?.options || [])
          .filter((o) => o.mode === 'bus' && o.availableSeats > 0)
          .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm)[0] || null
      : null;
  const focusNearest = nearestBus || nearestOverall;
  const nearestType = focusNearest ? MODE_NAMES[focusNearest.mode] || 'VEHICLE' : 'VEHICLE';

  return `
    <div class="card map-panel">
      <div class="map-header">
        <div>
          <div class="map-title">
            ${state.isRealData ? `📍 ${escapeHtml(state.city)}` : 'OpenStreetMap Live'}
            <span style="font-weight:500;color:#64748b;font-size:0.76rem;">• ${matchingCount} shown${realRoute ? ` • ${realRoute.distanceKm} km road (${realRoute.durationMin} min)` : ''}</span>
          </div>
          <div class="map-sub">Tap a real stop to set <strong>${mapPickTarget === 'from' ? 'Place A (Pickup)' : 'Place B (Destination)'}</strong></div>
        </div>
        <div class="segmented" role="group" aria-label="Map click target">
          <button class="seg-btn ${mapPickTarget === 'from' ? 'active' : ''}" data-map-target="from">Pick A</button>
          <button class="seg-btn ${mapPickTarget === 'to' ? 'active' : ''}" data-map-target="to">Pick B</button>
        </div>
      </div>

      <div class="map-canvas" style="position:relative;">
        <div id="leaflet-map-host" style="width:100%;height:560px;background:#e8eff2;"></div>

        ${
          focusNearest
            ? `<button class="map-nearest-callout" style="z-index:500;" data-map-vehicle="${escapeHtml(focusNearest.vehicleId)}" title="Click to highlight this nearest vehicle">
                <span class="callout-tag">★ NEAREST ${nearestType} TO YOU</span>
                <span class="callout-name">${escapeHtml(focusNearest.name)}</span>
                <span class="callout-meta">
                  <strong>${focusNearest.pickupDistanceKm} km away</strong> •
                  <span style="color:${focusNearest.availableSeats > 0 ? '#059669' : '#dc2626'};font-weight:700;">${focusNearest.availableSeats} seats left</span> •
                  ${escapeHtml(focusNearest.status.replace('_', ' ').toUpperCase())}
                </span>
              </button>`
            : ''
        }
      </div>

      <div class="map-legend">
        <div class="legend-group">
          <span class="legend-dot"><span class="dot-swatch" style="background:var(--bus)"></span> Bus</span>
          <span class="legend-dot"><span class="dot-swatch" style="background:var(--metro)"></span> Metro</span>
          <span class="legend-dot"><span class="dot-swatch" style="background:var(--auto)"></span> Auto</span>
          <span class="legend-dot"><span class="dot-swatch" style="background:var(--taxi)"></span> Taxi</span>
        </div>
        <div class="legend-group">
          <span class="legend-dot"><span class="dot-swatch" style="background:#059669"></span> Ready</span>
          <span class="legend-dot"><span class="dot-swatch" style="background:#ea580c"></span> Nearest</span>
          <span style="color:#64748b;font-size:0.7rem;">© OpenStreetMap • OSRM</span>
        </div>
      </div>
    </div>
  `;
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function mountOrUpdateLeafletMap({
  state,
  plan,
  selectedVehicleId,
  fromStopId,
  toStopId,
  mapPickTarget,
  userLocation,
  realRoute,
  onStopClick,
  onVehicleClick
}) {
  if (!isLeafletAvailable()) return false;
  const host = document.getElementById('leaflet-map-host');
  if (!host) return false;
  const L = window.L;

  // Recreate map instance if DOM node changed after innerHTML re-render
  if (!mapInstance || mapInstance.getContainer() !== host) {
    if (mapInstance) {
      mapInstance.remove();
      mapInstance = null;
      overlayGroup = null;
    }
    const stops = state.stops || [];
    const first = stops[0] || { lat: 12.9722, lng: 77.5946 };
    mapInstance = L.map(host, {
      center: [first.lat, first.lng],
      zoom: 13,
      zoomControl: true
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(mapInstance);
    overlayGroup = L.layerGroup().addTo(mapInstance);
    lastFitBoundsKey = '';
  }

  overlayGroup.clearLayers();
  const stops = state.stops || [];
  const stopById = new Map(stops.map((s) => [s.id, s]));
  const fromStop = stopById.get(fromStopId) || stops[0];

  const originLat =
    userLocation && Number.isFinite(userLocation.lat) ? userLocation.lat : fromStop?.lat;
  const originLng =
    userLocation && Number.isFinite(userLocation.lng) ? userLocation.lng : fromStop?.lng;

  // 1) Subtle city routes
  for (const r of state.routes || []) {
    const coords = r.stops
      .map((id) => stopById.get(id))
      .filter(Boolean)
      .map((s) => [s.lat, s.lng]);
    if (coords.length >= 2) {
      L.polyline(coords, {
        color: r.color,
        weight: 3.5,
        opacity: 0.35,
        dashArray: r.mode === 'metro' ? '8 6' : undefined
      }).addTo(overlayGroup);
    }
  }

  // 2) REAL OSRM road route between Place A and Place B
  if (realRoute && Array.isArray(realRoute.coordinates) && realRoute.coordinates.length >= 2) {
    L.polyline(realRoute.coordinates, {
      color: '#ffffff',
      weight: 9,
      opacity: 0.9
    }).addTo(overlayGroup);
    L.polyline(realRoute.coordinates, {
      color: '#0f766e',
      weight: 5,
      opacity: 0.95
    }).addTo(overlayGroup);
  }

  // 3) Filter vehicles matching active plan
  const optionById = new Map((plan?.options || []).map((o) => [o.vehicleId, o]));
  const matchingVehicles = (state.vehicles || []).filter((v) => v.status !== 'offline' && optionById.has(v.id));

  const activeModes = new Set((plan?.options || []).map((o) => o.mode));
  const nearestOverall = plan?.highlights?.nearest || null;
  const nearestBus =
    activeModes.size > 1
      ? (plan?.options || [])
          .filter((o) => o.mode === 'bus' && o.availableSeats > 0)
          .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm)[0] || null
      : null;
  const focusNearest = nearestBus || nearestOverall;

  // 4) Proximity radar ring around YOU / Place A
  if (Number.isFinite(originLat) && Number.isFinite(originLng)) {
    L.circle([originLat, originLng], {
      radius: 1000,
      color: '#0d9488',
      weight: 1.5,
      dashArray: '6 6',
      fillColor: '#0d9488',
      fillOpacity: 0.06
    }).addTo(overlayGroup);
  }

  // 5) Fan-out vehicles slightly by lat/lng when sharing the exact same stop
  const groups = new Map();
  for (const v of matchingVehicles) {
    const key = `${v.lat.toFixed(4)}:${v.lng.toFixed(4)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(v);
  }

  const placedCoords = new Map();
  for (const items of groups.values()) {
    if (items.length === 1) {
      const v = items[0];
      placedCoords.set(v.id, [v.lat, v.lng]);
    } else {
      const radiusDeg = 0.0018;
      items.forEach((v, i) => {
        const angle = (i * Math.PI * 2) / items.length;
        placedCoords.set(v.id, [
          v.lat + Math.sin(angle) * radiusDeg,
          v.lng + Math.cos(angle) * radiusDeg
        ]);
      });
    }
  }

  // 6) Connector line to nearest vehicle
  if (focusNearest && Number.isFinite(originLat) && Number.isFinite(originLng) && placedCoords.has(focusNearest.vehicleId)) {
    const targetLatLng = placedCoords.get(focusNearest.vehicleId);
    L.polyline([[originLat, originLng], targetLatLng], {
      color: '#ea580c',
      weight: 3.5,
      dashArray: '7 6'
    }).addTo(overlayGroup);
  }

  // 7) Real Stops
  for (const s of stops) {
    const isFrom = s.id === fromStopId;
    const isTo = s.id === toStopId;
    const bg = isFrom ? '#059669' : isTo ? '#e11d48' : '#ffffff';
    const border = isFrom || isTo ? '#ffffff' : '#334155';
    const tag = isFrom ? 'A' : isTo ? 'B' : '';
    const sz = isFrom || isTo ? 26 : 15;

    const icon = L.divIcon({
      className: '',
      html: `<div style="width:${sz}px;height:${sz}px;border-radius:999px;background:${bg};border:2.5px solid ${border};display:grid;place-items:center;color:#fff;font-weight:800;font-size:11px;box-shadow:0 2px 8px rgba(0,0,0,0.28);">${tag}</div>`,
      iconSize: [sz, sz],
      iconAnchor: [sz / 2, sz / 2]
    });

    const marker = L.marker([s.lat, s.lng], { icon }).addTo(overlayGroup);
    marker.bindTooltip(`${s.name} (${s.zone})`, { direction: 'top', offset: [0, -8] });
    marker.on('click', () => onStopClick(s.id, mapPickTarget));
  }

  // 8) User GPS dot
  if (userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng)) {
    L.circleMarker([userLocation.lat, userLocation.lng], {
      radius: 7,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#0284c7',
      fillOpacity: 1
    })
      .bindTooltip('Your Live GPS Location')
      .addTo(overlayGroup);
  }

  // 9) Live Vehicles
  for (const v of matchingVehicles) {
    const coords = placedCoords.get(v.id) || [v.lat, v.lng];
    const isSelected = v.id === selectedVehicleId;
    const isNearest = focusNearest && v.id === focusNearest.vehicleId;
    const isFull = v.status === 'full' || v.availableSeats === 0;
    const color = isFull ? '#dc2626' : MODE_COLORS[v.mode] || '#0f766e';
    const badge = isFull ? 'FULL' : String(v.availableSeats);

    const icon = L.divIcon({
      className: '',
      html: `
        <div style="position:relative;width:30px;height:30px;display:grid;place-items:center;">
          ${isNearest ? '<div style="position:absolute;top:-22px;left:50%;transform:translateX(-50%);background:#ea580c;color:#fff;font-size:9px;font-weight:800;padding:1px 6px;border-radius:999px;white-space:nowrap;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.22);">★ NEAREST</div>' : ''}
          ${v.status === 'ready' && !isNearest ? '<div class="leaflet-ready-pulse"></div>' : ''}
          <div style="width:${isSelected || isNearest ? 28 : 24}px;height:${isSelected || isNearest ? 28 : 24}px;border-radius:999px;background:${color};border:2.5px solid ${isSelected ? '#0f172a' : isNearest ? '#fdba74' : '#ffffff'};display:grid;place-items:center;color:#fff;font-weight:800;font-size:10px;box-shadow:0 3px 10px rgba(0,0,0,0.32);">
            ${MODE_LABELS[v.mode] || 'V'}
          </div>
          <div style="position:absolute;top:-6px;right:-10px;background:${isFull ? '#dc2626' : '#0f172a'};color:#fff;font-size:9px;font-weight:800;border-radius:999px;padding:1px 5px;border:1.5px solid #fff;line-height:1.15;">${badge}</div>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    const marker = L.marker(coords, {
      icon,
      zIndexOffset: isSelected ? 900 : isNearest ? 700 : 300
    }).addTo(overlayGroup);
    marker.bindTooltip(
      `${v.name} • ${v.status.replace('_', ' ').toUpperCase()} • ${v.availableSeats}/${v.totalSeats} seats`,
      { direction: 'top', offset: [0, -14] }
    );
    marker.on('click', () => onVehicleClick(v.id));
  }

  // Fit bounds cleanly when city or stops change
  const cityKey = `${state.city}:${stops.length}:${stops[0]?.id || ''}`;
  const fitKey = `${cityKey}:${fromStopId}:${toStopId}`;
  if (cityKey !== lastCityKey || fitKey !== lastFitBoundsKey) {
    lastCityKey = cityKey;
    lastFitBoundsKey = fitKey;
    if (realRoute?.coordinates?.length >= 2) {
      mapInstance.fitBounds(realRoute.coordinates, { padding: [46, 46] });
    } else if (stops.length >= 2) {
      mapInstance.fitBounds(
        stops.map((s) => [s.lat, s.lng]),
        { padding: [36, 36] }
      );
    }
  }

  setTimeout(() => {
    mapInstance?.invalidateSize();
  }, 60);
  return true;
}
