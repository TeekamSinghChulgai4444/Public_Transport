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

function escapeAttr(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Fans out vehicles that project too close to the same stop/point so
 * every vehicle icon, seat badge, and stop pin stays 100% visible & clickable.
 */
function layoutVehiclesWithFanOut(vehicles, project, stopById, originPoint) {
  const buckets = new Map();
  const positioned = [];

  for (const v of vehicles) {
    const base = project(v.lat, v.lng);
    // Group by currentStopId when anchored to a known stop for clean symmetry
    const key = v.currentStopId && stopById.has(v.currentStopId) ? `stop:${v.currentStopId}` : `pt:${Math.round(base.x / 24)}:${Math.round(base.y / 24)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ v, base });
  }

  for (const [key, items] of buckets.entries()) {
    const stop = key.startsWith('stop:') ? stopById.get(key.slice(5)) : null;
    const anchor = stop ? project(stop.lat, stop.lng) : items[0].base;

    if (items.length === 1) {
      // Push slightly off the stop pin so stop A/B stays easy to see and click
      const { v } = items[0];
      const angle = stop ? -Math.PI / 4 : 0;
      const dist = stop ? 32 : 0;
      positioned.push({
        v,
        anchor,
        x: Math.round((anchor.x + Math.cos(angle) * dist) * 10) / 10,
        y: Math.round((anchor.y + Math.sin(angle) * dist) * 10) / 10,
        fanned: Boolean(stop)
      });
      continue;
    }

    // Multiple vehicles at the same stop -> clean circular fan-out
    const radius = items.length <= 3 ? 38 : items.length <= 5 ? 46 : 54;
    const startAngle = -Math.PI * 0.72;
    items.forEach(({ v }, i) => {
      const angle = startAngle + (i * Math.PI * 2) / items.length;
      const x = anchor.x + Math.cos(angle) * radius;
      const y = anchor.y + Math.sin(angle) * radius;
      positioned.push({
        v,
        anchor,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        fanned: true
      });
    });
  }

  // Sort so nearest and selected draw on top
  if (originPoint) {
    positioned.sort((a, b) => a.v.id.localeCompare(b.v.id));
  }
  return positioned;
}

export function renderTransitMap({
  state,
  plan,
  selectedVehicleId,
  fromStopId,
  toStopId,
  mapPickTarget = 'to',
  userLocation = null,
  mapZoom = 1
}) {
  const baseW = 920;
  const baseH = 620;
  const padX = 96;
  const padY = 82;

  const stops = state.stops || [];
  const lats = stops.map((s) => s.lat);
  const lngs = stops.map((s) => s.lng);
  const minLat = Math.min(...lats) - 0.008;
  const maxLat = Math.max(...lats) + 0.008;
  const minLng = Math.min(...lngs) - 0.009;
  const maxLng = Math.max(...lngs) + 0.009;

  const project = (lat, lng) => {
    const x = padX + ((lng - minLng) / (maxLng - minLng)) * (baseW - padX * 2);
    const y = padY + ((maxLat - lat) / (maxLat - minLat)) * (baseH - padY * 2);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  };

  const stopById = new Map(stops.map((s) => [s.id, s]));

  // Origin (Place A or GPS userLocation)
  const fromStop = stopById.get(fromStopId) || stops[0];
  const originLat =
    userLocation && Number.isFinite(userLocation.lat) ? userLocation.lat : fromStop?.lat;
  const originLng =
    userLocation && Number.isFinite(userLocation.lng) ? userLocation.lng : fromStop?.lng;
  const originPoint =
    originLat !== undefined && originLng !== undefined
      ? project(
          Math.max(minLat, Math.min(maxLat, originLat)),
          Math.max(minLng, Math.min(maxLng, originLng))
        )
      : null;

  // Zoomed viewBox centered around origin (when zoomed in) or map center
  const zoom = Math.max(1, Math.min(2.2, Number(mapZoom) || 1));
  const vbW = Math.round(baseW / zoom);
  const vbH = Math.round(baseH / zoom);
  const center = zoom > 1 && originPoint ? originPoint : { x: baseW / 2, y: baseH / 2 };
  const vbX = Math.max(0, Math.min(baseW - vbW, Math.round(center.x - vbW / 2)));
  const vbY = Math.max(0, Math.min(baseH - vbH, Math.round(center.y - vbH / 2)));

  // Show vehicles matching the current plan filter (fallback to all online if no plan)
  const optionById = new Map((plan?.options || []).map((o) => [o.vehicleId, o]));
  const hasActiveFilter = Array.isArray(plan?.options);
  const matchingVehicles = (state.vehicles || []).filter((v) => {
    if (v.status === 'offline') return false;
    if (!hasActiveFilter) return true;
    return optionById.has(v.id);
  });

  // Determine nearest matching vehicle (prefers nearest bus when viewing All, else nearest in active filter)
  const nearestOverall = plan?.highlights?.nearest || null;
  const activeModes = new Set((plan?.options || []).map((o) => o.mode));
  const nearestBus =
    activeModes.size > 1
      ? (plan?.options || [])
          .filter((o) => o.mode === 'bus' && o.availableSeats > 0)
          .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm)[0] || null
      : null;
  const focusNearest = nearestBus || nearestOverall;

  // Layout vehicles cleanly so none overlap stops or each other
  const placedVehicles = layoutVehiclesWithFanOut(matchingVehicles, project, stopById, originPoint);
  const placedById = new Map(placedVehicles.map((item) => [item.v.id, item]));

  // Background route corridors
  const routesSvg = (state.routes || [])
    .map((route) => {
      const pts = route.stops
        .map((id) => stopById.get(id))
        .filter(Boolean)
        .map((s) => project(s.lat, s.lng))
        .map((p) => `${p.x},${p.y}`)
        .join(' ');
      if (!pts) return '';
      const isMetro = route.mode === 'metro';
      return `<polyline points="${pts}" fill="none" stroke="${route.color}" stroke-opacity="${isMetro ? 0.34 : 0.22}" stroke-width="${isMetro ? 5 : 3.5}" stroke-linecap="round" stroke-linejoin="round" ${isMetro ? 'stroke-dasharray="9 6"' : ''} />`;
    })
    .join('');

  // Highlight selected vehicle route segment A -> B
  let activeRouteSvg = '';
  const selectedOption = plan?.options?.find((o) => o.vehicleId === selectedVehicleId) || null;
  if (selectedOption && selectedOption.routeStopsSegment && selectedOption.routeStopsSegment.length >= 2) {
    const pts = selectedOption.routeStopsSegment
      .map((id) => stopById.get(id))
      .filter(Boolean)
      .map((s) => project(s.lat, s.lng))
      .map((p) => `${p.x},${p.y}`)
      .join(' ');
    const color = MODE_COLORS[selectedOption.mode] || '#0f766e';
    activeRouteSvg = `
      <polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity="0.92" />
      <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="14 9" class="map-route-dash" />
    `;
  } else if (fromStopId && toStopId && fromStopId !== toStopId) {
    const a = stopById.get(fromStopId);
    const b = stopById.get(toStopId);
    if (a && b) {
      const p1 = project(a.lat, a.lng);
      const p2 = project(b.lat, b.lng);
      activeRouteSvg = `
        <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#0d9488" stroke-width="3.5" stroke-dasharray="8 7" opacity="0.6" class="map-route-dash" />
      `;
    }
  }

  // Radar rings around YOU / Place A + dashed orange connector to nearest vehicle
  let radarSvg = '';
  let nearestLineSvg = '';
  if (originPoint) {
    radarSvg = `
      <g pointer-events="none">
        <circle cx="${originPoint.x}" cy="${originPoint.y}" r="118" fill="rgba(13,148,136,0.05)" stroke="rgba(13,148,136,0.25)" stroke-width="1.5" stroke-dasharray="6 6" />
        <circle cx="${originPoint.x}" cy="${originPoint.y}" r="66" fill="rgba(13,148,136,0.08)" stroke="rgba(13,148,136,0.38)" stroke-width="1.5" stroke-dasharray="4 4" />
      </g>
    `;

    if (focusNearest && placedById.has(focusNearest.vehicleId)) {
      const target = placedById.get(focusNearest.vehicleId);
      const midX = (originPoint.x + target.x) / 2;
      const midY = (originPoint.y + target.y) / 2;
      const distTag = `${focusNearest.pickupDistanceKm} km`;
      nearestLineSvg = `
        <g pointer-events="none">
          <line x1="${originPoint.x}" y1="${originPoint.y}" x2="${target.x}" y2="${target.y}" stroke="#ffffff" stroke-width="6.5" opacity="0.95" stroke-linecap="round" />
          <line x1="${originPoint.x}" y1="${originPoint.y}" x2="${target.x}" y2="${target.y}" stroke="#ea580c" stroke-width="3" stroke-dasharray="6 5" class="map-route-dash" stroke-linecap="round" />
          <g transform="translate(${midX - 24}, ${midY - 10})">
            <rect width="48" height="18" rx="9" fill="#ea580c" stroke="#ffffff" stroke-width="1.5" />
            <text x="24" y="12.5" text-anchor="middle" font-size="9" font-weight="800" fill="#ffffff">${distTag}</text>
          </g>
        </g>
      `;
    }
  }

  // Subtle leader lines linking fanned-out vehicles back to their stop
  const leaderLinesSvg = placedVehicles
    .filter((item) => item.fanned)
    .map(
      (item) =>
        `<line x1="${item.anchor.x}" y1="${item.anchor.y}" x2="${item.x}" y2="${item.y}" stroke="#94a3b8" stroke-width="1.2" stroke-opacity="0.55" pointer-events="none" />`
    )
    .join('');

  // Stop nodes (always drawn cleanly so A / B & stop labels remain easy to read and click)
  const stopsSvg = stops
    .map((stop) => {
      const p = project(stop.lat, stop.lng);
      const isFrom = stop.id === fromStopId;
      const isTo = stop.id === toStopId;
      const strokeColor = isFrom ? '#059669' : isTo ? '#e11d48' : '#334155';
      const fillColor = isFrom ? '#059669' : isTo ? '#e11d48' : '#ffffff';
      const r = isFrom || isTo ? 12.5 : 7;

      const labelY = p.y > 540 ? p.y - 20 : p.y + 24;
      const tag = isFrom ? 'A' : isTo ? 'B' : '';

      return `
        <g class="map-stop" data-map-stop="${escapeAttr(stop.id)}" style="cursor:pointer;">
          <title>${escapeAttr(stop.name)} (${escapeAttr(stop.zone)}) — click to set as ${mapPickTarget === 'from' ? 'Place A' : 'Place B'}</title>
          <circle cx="${p.x}" cy="${p.y}" r="${r + 9}" fill="transparent" />
          <circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fillColor}" stroke="${isFrom || isTo ? '#ffffff' : strokeColor}" stroke-width="${isFrom || isTo ? 3 : 2.5}" />
          ${
            tag
              ? `<text x="${p.x}" y="${p.y + 4}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#ffffff">${tag}</text>`
              : ''
          }
          <rect x="${p.x - 41}" y="${labelY - 11}" width="82" height="16" rx="6" fill="rgba(255,255,255,0.92)" stroke="rgba(15,23,42,0.08)" stroke-width="0.8" />
          <text x="${p.x}" y="${labelY}" text-anchor="middle" font-size="10.2" font-weight="${isFrom || isTo ? 800 : 650}" fill="#0f172a">${escapeAttr(stop.shortName)}</text>
        </g>
      `;
    })
    .join('');

  // Optional user GPS pin
  let userPinSvg = '';
  if (userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng)) {
    const clampedLat = Math.max(minLat, Math.min(maxLat, userLocation.lat));
    const clampedLng = Math.max(minLng, Math.min(maxLng, userLocation.lng));
    const up = project(clampedLat, clampedLng);
    userPinSvg = `
      <g pointer-events="none">
        <circle cx="${up.x}" cy="${up.y}" r="16" fill="rgba(2,132,199,0.2)" />
        <circle cx="${up.x}" cy="${up.y}" r="7" fill="#0284c7" stroke="#fff" stroke-width="2.5" />
      </g>
    `;
  }

  // Draw normal vehicles first, then nearest, then selected so highlights stay on top
  const sortedForPaint = [...placedVehicles].sort((a, b) => {
    const rank = (id) => (id === selectedVehicleId ? 2 : focusNearest && id === focusNearest.vehicleId ? 1 : 0);
    return rank(a.v.id) - rank(b.v.id);
  });

  const vehiclesSvg = sortedForPaint
    .map(({ v, x, y }) => {
      const isSelected = v.id === selectedVehicleId;
      const isNearest = focusNearest && v.id === focusNearest.vehicleId;
      const color = v.status === 'full' ? '#dc2626' : MODE_COLORS[v.mode] || '#0f766e';
      const seatsLabel = v.status === 'full' || v.availableSeats === 0 ? 'FULL' : `${v.availableSeats}`;
      const badgeWidth = seatsLabel === 'FULL' ? 32 : 20;

      return `
        <g class="map-vehicle" data-map-vehicle="${escapeAttr(v.id)}" style="cursor:pointer;">
          <title>${escapeAttr(v.name)} • ${v.status.replace('_', ' ').toUpperCase()} • ${v.availableSeats}/${v.totalSeats} seats left${isNearest ? ' (NEAREST TO YOU)' : ''}</title>
          ${
            isNearest
              ? `<circle cx="${x}" cy="${y}" r="21" fill="rgba(234,88,12,0.16)" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="4 3" />
                 <g transform="translate(${x - 35}, ${y - 38})">
                   <rect width="70" height="16" rx="8" fill="#ea580c" stroke="#ffffff" stroke-width="1.4" />
                   <text x="35" y="11" text-anchor="middle" font-size="8" font-weight="800" fill="#ffffff">★ NEAREST</text>
                 </g>`
              : ''
          }
          ${
            v.status === 'ready' && !isNearest
              ? `<circle cx="${x}" cy="${y}" r="14.5" fill="none" stroke="#059669" stroke-width="2" class="map-ready-ring" />`
              : ''
          }
          ${
            isSelected
              ? `<circle cx="${x}" cy="${y}" r="18" fill="rgba(13,148,136,0.22)" stroke="#0f172a" stroke-width="2.2" />`
              : ''
          }
          <circle cx="${x}" cy="${y}" r="${isSelected || isNearest ? 13 : 11}" fill="${color}" stroke="#ffffff" stroke-width="2.5" />
          <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="${isSelected || isNearest ? 10.5 : 9.5}" font-weight="800" fill="#ffffff">${MODE_LABELS[v.mode] || 'V'}</text>
          <g transform="translate(${x + 8}, ${y - 20})">
            <rect width="${badgeWidth}" height="14" rx="7" fill="${v.status === 'full' ? '#dc2626' : '#0f172a'}" stroke="#fff" stroke-width="1.3" />
            <text x="${badgeWidth / 2}" y="9.8" text-anchor="middle" font-size="8.2" font-weight="800" fill="#ffffff">${seatsLabel}</text>
          </g>
        </g>
      `;
    })
    .join('');

  const nearestTypeLabel = focusNearest ? MODE_NAMES[focusNearest.mode] || 'VEHICLE' : 'VEHICLE';

  return `
    <div class="card map-panel">
      <div class="map-header">
        <div>
          <div class="map-title">Live Map <span style="font-weight:500;color:#64748b;font-size:0.78rem;">• ${matchingVehicles.length} shown</span></div>
          <div class="map-sub">Tap a stop to set <strong>${mapPickTarget === 'from' ? 'Place A (Pickup)' : 'Place B (Destination)'}</strong></div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <div class="segmented" role="group" aria-label="Map click target">
            <button class="seg-btn ${mapPickTarget === 'from' ? 'active' : ''}" data-map-target="from">Pick A</button>
            <button class="seg-btn ${mapPickTarget === 'to' ? 'active' : ''}" data-map-target="to">Pick B</button>
          </div>
        </div>
      </div>

      <div class="map-canvas">
        <div class="map-zoom-controls" aria-label="Map zoom controls">
          <button type="button" class="map-zoom-btn" data-map-zoom="in" title="Zoom in">+</button>
          <button type="button" class="map-zoom-btn" data-map-zoom="out" title="Zoom out">−</button>
          ${zoom > 1 ? `<button type="button" class="map-zoom-btn" data-map-zoom="reset" title="Reset zoom" style="font-size:0.7rem;">1x</button>` : ''}
        </div>

        <svg viewBox="${vbX} ${vbY} ${vbW} ${vbH}" class="map-svg" role="img" aria-label="Interactive transit network map">
          <defs>
            <pattern id="city-grid" width="46" height="46" patternUnits="userSpaceOnUse">
              <path d="M 46 0 L 0 0 0 46" fill="none" stroke="#dbe6ea" stroke-width="1" />
            </pattern>
          </defs>

          <!-- Base map -->
          <rect width="${baseW}" height="${baseH}" fill="#eef4f7" />
          <rect width="${baseW}" height="${baseH}" fill="url(#city-grid)" />

          <!-- Subtle parks -->
          <rect x="200" y="95" width="125" height="90" rx="24" fill="#d9efe3" opacity="0.72" />
          <rect x="520" y="255" width="110" height="80" rx="22" fill="#d9efe3" opacity="0.65" />
          <ellipse cx="140" cy="445" rx="68" ry="44" fill="#d9efe3" opacity="0.65" />

          <!-- River -->
          <path d="M -20 530 Q 190 450 370 495 T 760 490 T 950 545" fill="none" stroke="#bfe3f2" stroke-width="34" stroke-linecap="round" opacity="0.82" />
          <path d="M -20 530 Q 190 450 370 495 T 760 490 T 950 545" fill="none" stroke="#9fd3ea" stroke-width="2" stroke-dasharray="10 10" opacity="0.75" />

          <!-- Radar around YOU / Place A -->
          ${radarSvg}

          <!-- Routes -->
          ${routesSvg}
          ${activeRouteSvg}

          <!-- Fan-out leader lines -->
          ${leaderLinesSvg}

          <!-- Stops (under vehicles' outer halo but clearly separated) -->
          ${stopsSvg}

          <!-- Connector to nearest vehicle -->
          ${nearestLineSvg}

          <!-- GPS User Pin -->
          ${userPinSvg}

          <!-- Fanned-out Live Vehicles -->
          ${vehiclesSvg}
        </svg>

        ${
          focusNearest
            ? `<button class="map-nearest-callout" data-map-vehicle="${escapeAttr(focusNearest.vehicleId)}" title="Click to select this nearest vehicle">
                <span class="callout-tag">★ NEAREST ${nearestTypeLabel} TO YOU</span>
                <span class="callout-name">${escapeAttr(focusNearest.name)}</span>
                <span class="callout-meta">
                  <strong>${focusNearest.pickupDistanceKm} km away</strong> •
                  <span style="color:${focusNearest.availableSeats > 0 ? '#059669' : '#dc2626'};font-weight:700;">${focusNearest.availableSeats} seats left</span> •
                  ${escapeAttr(focusNearest.status.replace('_', ' ').toUpperCase())}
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
          <span class="legend-dot"><span class="dot-swatch" style="background:var(--ready)"></span> Ready</span>
          <span class="legend-dot"><span class="dot-swatch" style="background:#ea580c"></span> Nearest</span>
          <span class="legend-dot"><span class="dot-swatch" style="background:var(--full)"></span> Full</span>
        </div>
      </div>
    </div>
  `;
}
