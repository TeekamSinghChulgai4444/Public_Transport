const MODE_ICON = {
  bus: '🚌',
  metro: '🚇',
  auto: '🛺',
  taxi: '🚕'
};

const MODE_LABEL = {
  bus: 'Bus',
  metro: 'Metro',
  auto: 'Auto',
  taxi: 'Taxi'
};

const STATUS_LABEL = {
  ready: 'Ready to Transfer',
  en_route: 'En Route',
  full: 'Full',
  offline: 'Offline'
};

export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function badgeClass(badge) {
  if (badge === 'Lowest Price') return 'reason-badge price';
  if (badge === 'Nearest') return 'reason-badge nearest';
  if (badge === 'Lowest Distance') return 'reason-badge distance';
  return 'reason-badge';
}

function formatAge(iso) {
  if (!iso) return 'just now';
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.floor(min / 60)}h ago`;
}

export function renderVehicleCard(opt, { state, selectedVehicleId, currency = '₹', hasDestination }) {
  const isSelected = opt.vehicleId === selectedVehicleId;
  const pct = opt.totalSeats > 0 ? Math.round((opt.availableSeats / opt.totalSeats) * 100) : 0;
  const stopsById = new Map(state.stops.map((s) => [s.id, s]));

  const primaryBadge = opt.badges?.find((b) =>
    ['Best Match', 'Nearest', 'Lowest Price', 'Lowest Distance'].includes(b)
  );

  const seatShort =
    opt.availableSeats === 0
      ? 'Full'
      : `${opt.availableSeats} seats left`;

  const routeChain =
    opt.routeStopsSegment?.length > 1
      ? `<div class="route-stops-inline">
          ${opt.routeStopsSegment
            .map((sid) => {
              const s = stopsById.get(sid);
              const isCur = sid === opt.currentStopId;
              return `<span class="stop-chip ${isCur ? 'current' : ''}">${esc(s?.shortName || sid)}</span>`;
            })
            .join('<span class="stop-arrow">→</span>')}
        </div>`
      : '';

  return `
    <article class="veh-card clean-card ${isSelected ? 'selected' : ''} ${opt.availableSeats === 0 ? 'is-full' : ''}" data-select-vehicle="${esc(opt.vehicleId)}">
      <div class="clean-main-row">
        <div class="mode-badge ${esc(opt.mode)}" aria-hidden="true">${MODE_ICON[opt.mode] || '🚐'}</div>

        <div class="clean-info">
          <div class="clean-title-line">
            <span class="veh-title">${esc(opt.name)}</span>
            ${primaryBadge ? `<span class="${badgeClass(primaryBadge)}">${esc(primaryBadge)}</span>` : ''}
          </div>

          <div class="clean-meta-line">
            <span class="status-dot-label ${esc(opt.status)}">${opt.status === 'ready' ? 'Ready' : opt.status === 'en_route' ? 'On the way' : 'Full'}</span>
            <span class="dot-sep">•</span>
            <span>${opt.pickupDistanceKm} km away</span>
            <span class="dot-sep">•</span>
            <span class="seat-text-${esc(opt.seatLevel)}">${seatShort}</span>
          </div>
        </div>

        <div class="clean-price-col">
          <div class="veh-fare">${currency}${opt.estimatedFare}</div>
          <div class="veh-eta">${opt.etaMinutes} min</div>
        </div>
      </div>

      <div class="clean-action-row">
        <div class="clean-bar-wrap">
          <div class="progress slim">
            <div class="progress-fill ${esc(opt.seatLevel)}" style="width:${pct}%"></div>
          </div>
          <span class="clean-driver-inline">At ${esc(opt.currentStopName)} · ${esc(opt.driverName)}</span>
        </div>

        <div class="clean-btns" style="display:flex;gap:6px;align-items:center;">
          ${
            opt.heldSeats > 0
              ? `<button class="btn-secondary btn-sm pill-btn" data-seat-action="release" data-vehicle-id="${esc(opt.vehicleId)}">Release</button>`
              : ''
          }
          <button class="btn-primary btn-sm pill-btn" data-seat-action="hold" data-vehicle-id="${esc(opt.vehicleId)}" ${opt.availableSeats === 0 ? 'disabled' : ''}>
            ${opt.availableSeats === 0 ? 'Full' : 'Hold Seat'}
          </button>
        </div>
      </div>

      ${
        isSelected
          ? `<div class="clean-details-drawer">
              <div class="clean-stats-inline">
                <span><strong>Pickup:</strong> ${opt.pickupDistanceKm} km (${opt.pickupEtaMin} min)</span>
                ${hasDestination ? `<span><strong>Trip:</strong> ${opt.tripDistanceKm} km</span>` : ''}
                <span><strong>Total:</strong> ${opt.totalDistanceKm} km</span>
                <span><strong>Updated:</strong> ${formatAge(opt.lastUpdated)}</span>
              </div>
              ${opt.note ? `<div class="driver-note">“${esc(opt.note)}”</div>` : ''}
              ${routeChain}
            </div>`
          : ''
      }
    </article>
  `;
}

export function renderHighlightsStrip(plan, sortBy, currency = '₹') {
  const h = plan?.highlights || {};
  const cards = [
    {
      key: 'best',
      label: 'Best Transport',
      item: h.best,
      meta: h.best ? `Score ${h.best.bestScore}/100 • ${currency}${h.best.estimatedFare}` : 'No match'
    },
    {
      key: 'nearest',
      label: 'Nearest to You',
      item: h.nearest,
      meta: h.nearest ? `${h.nearest.pickupDistanceKm} km away • ${h.nearest.availableSeats} seats` : 'No match'
    },
    {
      key: 'price',
      label: 'Lowest Price',
      item: h.cheapest,
      meta: h.cheapest ? `${currency}${h.cheapest.estimatedFare} • ${h.cheapest.etaMinutes} min` : 'No match'
    },
    {
      key: 'distance',
      label: 'Lowest Distance',
      item: h.shortest,
      meta: h.shortest ? `${h.shortest.totalDistanceKm} km total • ${h.shortest.availableSeats} seats` : 'No match'
    }
  ];

  return `
    <div class="highlights-strip">
      ${cards
        .map(
          (c) => `
        <button class="highlight-card ${sortBy === c.key ? 'active' : ''}" data-sort="${c.key}">
          <span class="highlight-label">${c.label}</span>
          <span class="highlight-value">${c.item ? `${MODE_ICON[c.item.mode] || ''} ${esc(c.item.name)}` : '—'}</span>
          <span class="highlight-meta">${esc(c.meta)}</span>
        </button>`
        )
        .join('')}
    </div>
  `;
}

export function renderDriverConsole(vehicle, state, { compact = false } = {}) {
  if (!vehicle) {
    return `<div class="card empty-state">Select a vehicle to manage its status and seat count.</div>`;
  }

  const pct = vehicle.totalSeats > 0 ? Math.round((vehicle.availableSeats / vehicle.totalSeats) * 100) : 0;
  const seatLevel = vehicle.availableSeats === 0 ? 'full' : pct < 30 || vehicle.availableSeats <= 2 ? 'low' : 'high';
  const stopsToChoose =
    vehicle.stops && vehicle.stops.length > 0
      ? vehicle.stops.map((id) => state.stops.find((s) => s.id === id)).filter(Boolean)
      : state.stops;

  const presets = [
    'Ready to transfer — boarding now',
    'Leaving in 2 minutes',
    'Standing room only',
    'Direct express — UPI/Cash accepted'
  ];

  return `
    <section class="card driver-console">
      <div class="driver-header">
        <div class="veh-identity">
          <div class="mode-badge ${esc(vehicle.mode)}">${MODE_ICON[vehicle.mode] || '🚐'}</div>
          <div>
            <div class="veh-title-row">
              <span class="veh-title">${esc(vehicle.name)}</span>
              <span class="veh-code">${esc(vehicle.code)}</span>
            </div>
            <div class="veh-sub">${esc(vehicle.driverName)} • ${esc(vehicle.plateNumber)} • ${esc(vehicle.routeName)}</div>
          </div>
        </div>
        <span class="status-pill ${esc(vehicle.status)}">${esc(STATUS_LABEL[vehicle.status] || vehicle.status)}</span>
      </div>

      <div class="console-section">
        <h4>1. Vehicle Status (Broadcast to Passengers)</h4>
        <div class="status-btn-grid">
          <button class="status-big-btn ${vehicle.status === 'ready' ? 'active-ready' : ''}" data-driver-status="ready" data-vehicle-id="${esc(vehicle.id)}">
            <span>✅ Ready</span>
            <small>Ready to transfer</small>
          </button>
          <button class="status-big-btn ${vehicle.status === 'en_route' ? 'active-en_route' : ''}" data-driver-status="en_route" data-vehicle-id="${esc(vehicle.id)}">
            <span>🚦 En Route</span>
            <small>On the move</small>
          </button>
          <button class="status-big-btn ${vehicle.status === 'full' ? 'active-full' : ''}" data-driver-status="full" data-vehicle-id="${esc(vehicle.id)}">
            <span>⛔ Full</span>
            <small>Sets seats to 0</small>
          </button>
          <button class="status-big-btn ${vehicle.status === 'offline' ? 'active-offline' : ''}" data-driver-status="offline" data-vehicle-id="${esc(vehicle.id)}">
            <span>⏸ Offline</span>
            <small>Hide from search</small>
          </button>
        </div>
      </div>

      <div class="console-section">
        <h4>2. Live Seats Left</h4>
        <div class="seat-control-box">
          <div class="seat-big-display">
            <span class="seat-big-num" style="color:${seatLevel === 'full' ? 'var(--full)' : seatLevel === 'low' ? 'var(--warn)' : 'var(--ready)'}">${vehicle.availableSeats}</span>
            <span class="seat-big-cap">/ ${vehicle.totalSeats} seats free</span>
          </div>
          <div class="progress" style="height:10px;">
            <div class="progress-fill ${seatLevel}" style="width:${pct}%"></div>
          </div>
          <div class="seat-btns-row">
            <button class="seat-step-btn danger" data-driver-seat-set="0" data-vehicle-id="${esc(vehicle.id)}">Full (0)</button>
            <button class="seat-step-btn" data-driver-seat-delta="-5" data-vehicle-id="${esc(vehicle.id)}">-5</button>
            <button class="seat-step-btn" data-driver-seat-delta="-1" data-vehicle-id="${esc(vehicle.id)}">-1</button>
            <button class="seat-step-btn" data-driver-seat-delta="1" data-vehicle-id="${esc(vehicle.id)}">+1</button>
            <button class="seat-step-btn" data-driver-seat-delta="5" data-vehicle-id="${esc(vehicle.id)}">+5</button>
            <button class="seat-step-btn" data-driver-seat-set="${vehicle.totalSeats}" data-vehicle-id="${esc(vehicle.id)}">All Free</button>
          </div>
        </div>
      </div>

      <div class="console-section">
        <h4>3. Current Stop / Location</h4>
        <div class="stop-control-row">
          <select id="driver-stop-select" data-driver-stop-select="${esc(vehicle.id)}" style="padding:9px 12px;border:1px solid var(--border-strong);border-radius:10px;">
            ${stopsToChoose
              .map(
                (s) =>
                  `<option value="${esc(s.id)}" ${s.id === vehicle.currentStopId ? 'selected' : ''}>${esc(s.name)} (${esc(s.zone)})</option>`
              )
              .join('')}
          </select>
          <button class="btn-primary" data-driver-advance="${esc(vehicle.id)}">
            Next Stop →
          </button>
          <button class="btn-secondary" data-driver-live-gps="${esc(vehicle.id)}" title="Broadcast your phone or laptop live GPS coordinates">
            📡 Share Live GPS
          </button>
        </div>
      </div>

      ${
        compact
          ? ''
          : `
      <div class="console-section">
        <h4>4. Live Message to Passengers</h4>
        <div class="note-presets">
          ${presets
            .map(
              (p) =>
                `<button class="quick-chip" data-driver-note-preset="${esc(p)}" data-vehicle-id="${esc(vehicle.id)}">${esc(p)}</button>`
            )
            .join('')}
        </div>
        <form class="note-form" data-driver-note-form="${esc(vehicle.id)}">
          <input type="text" name="note" value="${esc(vehicle.note || '')}" maxlength="140" placeholder="e.g. Boarding at Platform 2, leaving in 3 min" />
          <button type="submit" class="btn-secondary">Update Note</button>
        </form>
      </div>`
      }
    </section>
  `;
}

export function renderOwnerView(state, { ownerFilter = 'all', canDelete = true } = {}) {
  const vehicles =
    ownerFilter === 'all'
      ? state.vehicles
      : state.vehicles.filter((v) => v.ownerId === ownerFilter);

  const totalVehicles = vehicles.length;
  const readyCount = vehicles.filter((v) => v.status === 'ready').length;
  const activeCount = vehicles.filter((v) => v.status !== 'offline').length;
  const totalSeatsCap = vehicles.reduce((acc, v) => acc + (v.status === 'offline' ? 0 : v.totalSeats), 0);
  const totalSeatsFree = vehicles.reduce((acc, v) => acc + (v.status === 'offline' || v.status === 'full' ? 0 : v.availableSeats), 0);
  const avgOccupancy = totalSeatsCap > 0 ? Math.round(((totalSeatsCap - totalSeatsFree) / totalSeatsCap) * 100) : 0;

  const stopMap = new Map(state.stops.map((s) => [s.id, s]));
  const ownerMap = new Map(state.owners.map((o) => [o.id, o.name]));

  return `
    <div class="kpi-grid">
      <div class="card kpi-card">
        <div class="kpi-label">Total Fleet</div>
        <div class="kpi-value">${totalVehicles}</div>
        <div class="kpi-sub">${activeCount} online • ${totalVehicles - activeCount} offline</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label">Ready to Transfer</div>
        <div class="kpi-value" style="color:var(--ready)">${readyCount}</div>
        <div class="kpi-sub">Actively boarding passengers</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label">Seats Available Now</div>
        <div class="kpi-value" style="color:var(--primary)">${totalSeatsFree}</div>
        <div class="kpi-sub">Out of ${totalSeatsCap} active capacity</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label">Average Occupancy</div>
        <div class="kpi-value">${avgOccupancy}%</div>
        <div class="kpi-sub">Live across active vehicles</div>
      </div>
    </div>

    <div class="owner-toolbar">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <h2 style="margin:0;font-size:1.15rem;">Fleet Management</h2>
        <select id="owner-filter-select" style="padding:6px 10px;border:1px solid var(--border-strong);border-radius:9px;">
          <option value="all" ${ownerFilter === 'all' ? 'selected' : ''}>All Operators</option>
          ${state.owners
            .map(
              (o) =>
                `<option value="${esc(o.id)}" ${ownerFilter === o.id ? 'selected' : ''}>${esc(o.name)}</option>`
            )
            .join('')}
        </select>
      </div>
      <button class="btn-primary" id="btn-open-add-vehicle">+ Add Vehicle</button>
    </div>

    <div class="card table-wrap">
      <table class="fleet-table">
        <thead>
          <tr>
            <th>Vehicle</th>
            <th>Operator & Driver</th>
            <th>Current Stop</th>
            <th>Status</th>
            <th>Seats Free</th>
            <th>Fare</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${vehicles
            .map((v) => {
              const curStop = stopMap.get(v.currentStopId)?.name || '—';
              return `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span style="font-size:1.1rem;">${MODE_ICON[v.mode] || '🚐'}</span>
                      <div>
                        <div style="font-weight:700;">${esc(v.name)}</div>
                        <div style="font-size:0.74rem;color:var(--text-muted);">${esc(v.plateNumber)} • ${esc(v.routeName)}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style="font-weight:600;">${esc(v.driverName)}</div>
                    <div style="font-size:0.74rem;color:var(--text-muted);">${esc(ownerMap.get(v.ownerId) || v.ownerId)}</div>
                  </td>
                  <td>${esc(curStop)}</td>
                  <td>
                    <select data-owner-status="${esc(v.id)}" style="padding:5px 8px;border:1px solid var(--border-strong);border-radius:8px;font-size:0.8rem;font-weight:600;">
                      <option value="ready" ${v.status === 'ready' ? 'selected' : ''}>Ready</option>
                      <option value="en_route" ${v.status === 'en_route' ? 'selected' : ''}>En Route</option>
                      <option value="full" ${v.status === 'full' ? 'selected' : ''}>Full</option>
                      <option value="offline" ${v.status === 'offline' ? 'selected' : ''}>Offline</option>
                    </select>
                  </td>
                  <td>
                    <div class="inline-seat-ctrl">
                      <button data-driver-seat-delta="-1" data-vehicle-id="${esc(v.id)}" aria-label="Decrease seats">−</button>
                      <strong style="min-width:56px;text-align:center;">${v.availableSeats} / ${v.totalSeats}</strong>
                      <button data-driver-seat-delta="1" data-vehicle-id="${esc(v.id)}" aria-label="Increase seats">+</button>
                    </div>
                  </td>
                  <td>${esc(state.currency || '₹')}${v.baseFare} + ${v.perKmFare}/km</td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button class="btn-secondary btn-sm" data-open-driver="${esc(v.id)}">Dispatch</button>
                      ${
                        canDelete
                          ? `<button class="btn-danger btn-sm" data-delete-vehicle="${esc(v.id)}" title="Remove vehicle">✕</button>`
                          : ''
                      }
                    </div>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}
