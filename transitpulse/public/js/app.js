import { renderTransitMap } from './map.js';
import {
  isLeafletAvailable,
  renderLeafletShell,
  mountOrUpdateLeafletMap
} from './map-leaflet.js';
import {
  esc,
  renderVehicleCard,
  renderHighlightsStrip,
  renderDriverConsole,
  renderOwnerView
} from './ui.js';

const PORTAL = document.body.dataset.portal || 'passenger'; // passenger | driver | manager | owner

const appState = {
  tab: PORTAL === 'driver' ? 'driver' : (PORTAL === 'owner' || PORTAL === 'manager') ? 'owner' : 'passenger',
  serverState: null,
  plan: null,
  fromStopId: 'central',
  toStopId: 'techpark',
  sortBy: 'best', // best | nearest | price | distance
  modes: [], // empty = all
  onlyAvailableSeats: false,
  onlyReady: false,
  showMoreFilters: false,
  selectedVehicleId: null,
  driverVehicleId: 'veh-bus-101a',
  driverSessionToken: typeof window !== 'undefined' ? window.localStorage.getItem('tp_driver_token') : null,
  driverAssignedVehicleId: typeof window !== 'undefined' ? window.localStorage.getItem('tp_driver_vehicle_id') : null,
  portalSessionToken: typeof window !== 'undefined' ? window.localStorage.getItem(`tp_portal_token_${PORTAL}`) : null,
  driverGpsWatchId: null,
  ownerFilter: 'all',
  mapPickTarget: 'to',
  mapZoom: 1,
  userLocation: null,
  realRoute: null,
  realRouteKey: '',
  citySearchQuery: '',
  citySearchResults: [],
  loadingCity: false,
  lastToastAt: 0
};

const rootEl = document.getElementById('app-root');
const liveDotEl = document.getElementById('live-dot');
const liveTextEl = document.getElementById('live-text');
const toastContainerEl = document.getElementById('toast-container');
const modalEl = document.getElementById('add-vehicle-modal');
const addFormEl = document.getElementById('add-vehicle-form');
const btnResetDemoEl = document.getElementById('btn-reset-demo');
const btnDriverSignoutEl = document.getElementById('btn-driver-signout');
const btnPortalSignoutEl = document.getElementById('btn-portal-signout');
const portalTabsEl = document.getElementById('portal-tabs');

function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  toastContainerEl.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 250);
  }, 2600);
}

async function apiJson(url, options = {}) {
  const authHeaders = {};
  if (PORTAL === 'driver' && appState.driverSessionToken) {
    authHeaders['X-Driver-Token'] = appState.driverSessionToken;
  }
  if ((PORTAL === 'manager' || PORTAL === 'owner') && appState.portalSessionToken) {
    authHeaders['X-Portal-Token'] = appState.portalSessionToken;
  }
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...authHeaders, ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function refreshStateAndPlan({ keepSelection = true } = {}) {
  const state = await apiJson('/api/state');
  appState.serverState = state;

  if (!state.stops.some((s) => s.id === appState.fromStopId)) {
    appState.fromStopId = state.stops[0]?.id || '';
  }
  if (appState.toStopId && !state.stops.some((s) => s.id === appState.toStopId)) {
    appState.toStopId = state.stops[1]?.id || '';
  }
  if (!state.vehicles.some((v) => v.id === appState.driverVehicleId)) {
    appState.driverVehicleId = state.vehicles[0]?.id || null;
  }

  await refreshPlan({ keepSelection });
}

async function fetchRealRoadRouteIfNeeded() {
  if (!appState.serverState || !appState.fromStopId || !appState.toStopId || appState.fromStopId === appState.toStopId) {
    appState.realRoute = null;
    appState.realRouteKey = '';
    return;
  }
  const from = appState.serverState.stops.find((s) => s.id === appState.fromStopId);
  const to = appState.serverState.stops.find((s) => s.id === appState.toStopId);
  if (!from || !to) return;
  const key = `${from.lat},${from.lng}->${to.lat},${to.lng}`;
  if (key === appState.realRouteKey) return;
  appState.realRouteKey = key;
  try {
    const route = await apiJson(
      `/api/real/route?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}`
    );
    appState.realRoute = route;
  } catch {
    appState.realRoute = null;
  }
}

async function loadRealStopsForLocation(cityName, lat, lng) {
  appState.loadingCity = true;
  render();
  try {
    showToast(`Loading real bus stops near ${cityName}…`);
    const data = await apiJson(`/api/real/stops?lat=${lat}&lng=${lng}&radius=3000`);
    if (!data.stops || data.stops.length < 2) {
      throw new Error(`Not enough OpenStreetMap bus stops found near ${cityName}. Try another area.`);
    }
    await apiJson('/api/real/load-city', {
      method: 'POST',
      body: JSON.stringify({ cityName, stops: data.stops })
    });
    appState.citySearchResults = [];
    appState.realRoute = null;
    appState.realRouteKey = '';
    appState.fromStopId = data.stops[0].id;
    appState.toStopId = data.stops[Math.min(3, data.stops.length - 1)].id;
    showToast(`Loaded ${data.stops.length} real stops in ${cityName}!`, 'success');
    await refreshStateAndPlan({ keepSelection: false });
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    appState.loadingCity = false;
    render();
  }
}

async function refreshPlan({ keepSelection = true } = {}) {
  if (!appState.serverState) return;
  const params = new URLSearchParams();
  if (appState.fromStopId) params.set('from', appState.fromStopId);
  if (appState.toStopId) params.set('to', appState.toStopId);
  params.set('sort', appState.sortBy);
  if (appState.modes.length > 0) params.set('modes', appState.modes.join(','));
  if (appState.onlyAvailableSeats) params.set('onlySeats', '1');
  if (appState.onlyReady) params.set('onlyReady', '1');
  if (appState.userLocation) {
    params.set('lat', String(appState.userLocation.lat));
    params.set('lng', String(appState.userLocation.lng));
  }

  const plan = await apiJson(`/api/trip-plan?${params.toString()}`);
  appState.plan = plan;

  if (!keepSelection || !plan.options.some((o) => o.vehicleId === appState.selectedVehicleId)) {
    appState.selectedVehicleId = plan.options[0]?.vehicleId || null;
  }

  await fetchRealRoadRouteIfNeeded();
  render();
}

function updateActiveTabButtons() {
  if (PORTAL === 'passenger') {
    appState.tab = 'passenger';
  } else if (PORTAL === 'driver') {
    appState.tab = 'driver';
    if (btnDriverSignoutEl) {
      btnDriverSignoutEl.classList.toggle('hidden', !appState.driverSessionToken);
    }
  } else if (PORTAL === 'manager' || PORTAL === 'owner') {
    const loggedIn = Boolean(appState.portalSessionToken);
    if (portalTabsEl) portalTabsEl.classList.toggle('hidden', !loggedIn);
    if (btnPortalSignoutEl) btnPortalSignoutEl.classList.toggle('hidden', !loggedIn);
    if (btnResetDemoEl) btnResetDemoEl.classList.toggle('hidden', !(loggedIn && PORTAL === 'owner'));
    if (PORTAL === 'manager' && appState.tab !== 'owner' && appState.tab !== 'driver') {
      appState.tab = 'owner';
    }
  }

  document.querySelectorAll('.role-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === appState.tab);
  });
}

function buildStopOptions(selectedId, includeBlank = false, blankLabel = 'Nearest only (any destination)') {
  const stops = appState.serverState?.stops || [];
  let html = includeBlank
    ? `<option value="" ${!selectedId ? 'selected' : ''}>${blankLabel}</option>`
    : '';
  html += stops
    .map(
      (s) =>
        `<option value="${esc(s.id)}" ${s.id === selectedId ? 'selected' : ''}>${esc(s.name)} — ${esc(s.zone)}</option>`
    )
    .join('');
  return html;
}

function renderPassengerView() {
  const state = appState.serverState;
  const plan = appState.plan;
  const currency = state.currency || '₹';
  const hasDestination = Boolean(appState.toStopId && appState.toStopId !== appState.fromStopId);

  const modeList = [
    { key: 'bus', label: '🚌 Bus' },
    { key: 'metro', label: '🚇 Metro' },
    { key: 'auto', label: '🛺 Auto' },
    { key: 'taxi', label: '🚕 Taxi' }
  ];

  const activePreset =
    appState.modes.length === 1 && appState.modes[0] === 'taxi'
      ? 'only-taxi'
      : appState.modes.length === 0 && appState.sortBy === 'price'
        ? 'cheapest-any'
        : appState.modes.length === 0 && appState.sortBy === 'nearest'
          ? 'nearest-any'
          : appState.modes.length === 0 && appState.sortBy === 'best'
            ? 'best-any'
            : null;

  const extraFilterCount =
    (appState.modes.length > 0 && activePreset !== 'only-taxi' ? appState.modes.length : 0) +
    (appState.onlyAvailableSeats ? 1 : 0) +
    (appState.onlyReady ? 1 : 0) +
    (appState.sortBy === 'distance' ? 1 : 0);

  const listHtml =
    plan && plan.options.length > 0
      ? plan.options
          .map((opt) =>
            renderVehicleCard(opt, {
              state,
              selectedVehicleId: appState.selectedVehicleId,
              currency,
              hasDestination
            })
          )
          .join('')
      : `<div class="card empty-state">
          <div style="font-size:2rem;margin-bottom:6px;">🚌</div>
          <strong>No matching rides right now</strong>
          <div style="font-size:0.84rem;margin-top:4px;">Try another filter or browse all nearby vehicles.</div>
        </div>`;

  return `
    <div class="passenger-grid modern-layout">
      <div class="results-column">
        <section class="hero-search-card">
          <form class="real-city-search" id="city-search-form">
            <input
              type="text"
              name="cityQuery"
              value="${esc(appState.citySearchQuery)}"
              placeholder="Search any real city (e.g. Delhi, Mumbai, Pune, London)…"
              autocomplete="off"
            />
            <button type="submit" class="btn-secondary btn-sm pill-btn" ${appState.loadingCity ? 'disabled' : ''}>
              ${appState.loadingCity ? 'Loading…' : 'Load Real Stops'}
            </button>
          </form>

          ${
            appState.citySearchResults.length > 0
              ? `<div class="city-results-list">
                  ${appState.citySearchResults
                    .map(
                      (r, idx) =>
                        `<button type="button" class="city-result-item" data-pick-real-city="${idx}">
                          <strong>${esc(r.name)}</strong>
                          <small>${esc(r.displayName)}</small>
                        </button>`
                    )
                    .join('')}
                </div>`
              : ''
          }

          <div class="hero-route-stack">
            <div class="hero-field">
              <span class="route-dot dot-a" aria-hidden="true"></span>
              <select id="from-stop-select" aria-label="Pickup location">
                ${buildStopOptions(appState.fromStopId)}
              </select>
            </div>
            <div class="hero-divider-row">
              <span class="hero-divider-line"></span>
              <button class="swap-circle" id="btn-swap-stops" title="Swap A and B" aria-label="Swap pickup and destination">⇅</button>
            </div>
            <div class="hero-field">
              <span class="route-dot dot-b" aria-hidden="true"></span>
              <select id="to-stop-select" aria-label="Destination">
                ${buildStopOptions(appState.toStopId, true, 'Anywhere nearby (find nearest)')}
              </select>
              <button class="gps-pill-btn" id="btn-use-gps" title="Use my current location">
                📍 GPS
              </button>
            </div>
          </div>

          <div class="hero-quick-row">
            <button class="quick-chip" data-quick-from="central" data-quick-to="techpark">Tech Park</button>
            <button class="quick-chip" data-quick-from="central" data-quick-to="airport">Airport</button>
            <button class="quick-chip" data-quick-from="market" data-quick-to="university">University</button>
            <button class="quick-chip" data-quick-from="central" data-quick-to="">Nearby only</button>
            ${
              appState.userLocation
                ? `<button class="quick-chip active-gps" id="btn-clear-gps">GPS On ✕</button>`
                : ''
            }
          </div>
        </section>

        <div class="pill-filter-strip" role="tablist" aria-label="Transport filter modes">
          <button class="smart-pill ${activePreset === 'best-any' ? 'active' : ''}" data-preset-mode="best-any">★ Best</button>
          <button class="smart-pill ${activePreset === 'only-taxi' ? 'active' : ''}" data-preset-mode="only-taxi">🚕 Only Taxi</button>
          <button class="smart-pill ${activePreset === 'cheapest-any' ? 'active' : ''}" data-preset-mode="cheapest-any">₹ Least Pay</button>
          <button class="smart-pill ${activePreset === 'nearest-any' ? 'active' : ''}" data-preset-mode="nearest-any">📍 Nearest</button>
          <button class="smart-pill outline ${appState.showMoreFilters || extraFilterCount > 0 ? 'has-filters' : ''}" id="btn-toggle-more-filters">
            Filters${extraFilterCount > 0 ? ` (${extraFilterCount})` : ''}
          </button>
        </div>

        ${
          appState.showMoreFilters
            ? `<div class="more-filters-panel">
                <div class="mode-pills">
                  <button class="mode-pill ${appState.modes.length === 0 ? 'active' : ''}" data-mode-filter="all">All</button>
                  ${modeList
                    .map(
                      (m) =>
                        `<button class="mode-pill ${appState.modes.includes(m.key) ? 'active' : ''}" data-mode-filter="${m.key}">${m.label}</button>`
                    )
                    .join('')}
                  <button class="mode-pill ${appState.sortBy === 'distance' ? 'active' : ''}" data-sort="distance">📏 Lowest km</button>
                </div>
                <div class="toggle-checks">
                  <label class="check-pill">
                    <input type="checkbox" id="chk-only-seats" ${appState.onlyAvailableSeats ? 'checked' : ''} />
                    Seats free only
                  </label>
                  <label class="check-pill">
                    <input type="checkbox" id="chk-only-ready" ${appState.onlyReady ? 'checked' : ''} />
                    Ready now only
                  </label>
                </div>
              </div>`
            : ''
        }

        <div class="results-meta-bar">
          <span><strong>${plan?.totalCount || 0}</strong> live rides available</span>
          <span class="tap-hint">Tap any ride to view stops &amp; note</span>
        </div>

        <div class="vehicle-list">${listHtml}</div>
      </div>

      ${
        isLeafletAvailable()
          ? renderLeafletShell({
              state,
              plan,
              fromStopId: appState.fromStopId,
              toStopId: appState.toStopId,
              mapPickTarget: appState.mapPickTarget,
              realRoute: appState.realRoute
            })
          : renderTransitMap({
              state,
              plan,
              selectedVehicleId: appState.selectedVehicleId,
              fromStopId: appState.fromStopId,
              toStopId: appState.toStopId,
              mapPickTarget: appState.mapPickTarget,
              userLocation: appState.userLocation,
              mapZoom: appState.mapZoom
            })
      }
    </div>
  `;
}

function renderDriverView() {
  const state = appState.serverState;

  // On standalone /driver portal: ONE driver signs into ONLY their own vehicle (no list of other drivers!)
  if (PORTAL === 'driver') {
    const myVehicle = appState.driverSessionToken
      ? state.vehicles.find((v) => v.id === appState.driverAssignedVehicleId) || null
      : null;

    if (!myVehicle) {
      return `
        <section class="card" style="max-width:440px;margin:32px auto;padding:26px;border-radius:20px;box-shadow:0 12px 34px rgba(15,23,42,0.08);">
          <div style="text-align:center;margin-bottom:18px;">
            <div style="font-size:2rem;margin-bottom:6px;">🚌</div>
            <h2 style="margin:0;font-size:1.25rem;">Driver Sign In</h2>
            <p style="margin:6px 0 0;font-size:0.84rem;color:var(--text-muted);">
              Sign in with your assigned vehicle code to update <strong>only your own</strong> status, seats left, stop &amp; live GPS.
            </p>
          </div>
          <form id="driver-login-form" style="display:flex;flex-direction:column;gap:12px;">
            <label class="field">
              <span>Your Vehicle Code</span>
              <input type="text" name="code" placeholder="e.g. 101-A, T-309, A-44" required autocomplete="off" style="text-transform:uppercase;" />
            </label>
            <label class="field">
              <span>Driver PIN</span>
              <input type="password" name="pin" placeholder="Enter PIN" required maxlength="16" />
            </label>
            <button type="submit" class="btn-primary" style="padding:11px;font-size:0.95rem;">
              Sign In to My Vehicle
            </button>
          </form>
          <div style="margin-top:16px;padding:10px 12px;border-radius:10px;background:#f4f7f9;font-size:0.78rem;color:#475569;">
            <strong>Demo PIN:</strong> <code>1234</code><br/>
            Example codes: <code>101-A</code> (Bus), <code>204-A</code> (Bus), <code>A-44</code> (Auto), <code>T-309</code> (Taxi)
          </div>
        </section>
      `;
    }

    return `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 4px;font-size:0.82rem;color:#64748b;">
          <span>Signed in as <strong>${esc(myVehicle.driverName)}</strong> — you can only manage <strong>${esc(myVehicle.code)}</strong></span>
        </div>
        ${renderDriverConsole(myVehicle, state)}
      </div>
    `;
  }

  // On /owner portal: Fleet Owner sees all vehicles + can inspect/manage any shift
  const activeVehicle = state.vehicles.find((v) => v.id === appState.driverVehicleId) || state.vehicles[0];
  const stopMap = new Map(state.stops.map((s) => [s.id, s.shortName]));

  return `
    <div class="driver-layout">
      <aside class="card driver-sidebar">
        <div style="font-size:0.74rem;font-weight:750;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);padding:4px 4px 2px;">
          Choose Vehicle / Shift (${state.vehicles.length})
        </div>
        ${state.vehicles
          .map(
            (v) => `
          <button class="driver-list-item ${v.id === activeVehicle?.id ? 'active' : ''}" data-driver-pick="${esc(v.id)}">
            <div>
              <div style="font-weight:700;font-size:0.86rem;">${esc(v.name)}</div>
              <div style="font-size:0.74rem;color:var(--text-muted);">${esc(v.driverName)} • ${esc(stopMap.get(v.currentStopId) || '')}</div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div class="status-pill ${esc(v.status)}" style="font-size:0.62rem;padding:2px 6px;">${v.status === 'ready' ? 'Ready' : v.status === 'en_route' ? 'Move' : v.status === 'full' ? 'Full' : 'Off'}</div>
              <div style="font-size:0.72rem;font-weight:700;color:var(--text-muted);margin-top:2px;">${v.availableSeats}/${v.totalSeats}</div>
            </div>
          </button>`
          )
          .join('')}
      </aside>

      <div>
        ${renderDriverConsole(activeVehicle, state)}
      </div>
    </div>
  `;
}

function renderSplitView() {
  const state = appState.serverState;
  const plan = appState.plan;
  const activeVehicle = state.vehicles.find((v) => v.id === appState.driverVehicleId) || state.vehicles[0];
  const hasDestination = Boolean(appState.toStopId && appState.toStopId !== appState.fromStopId);

  return `
    <div class="split-banner">
      <div>
        <strong>Live Two-Sided Demo:</strong> Update status or seats on the Driver panel (left) and watch Passenger rankings & recommendations update instantaneously (right).
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <label style="font-size:0.8rem;font-weight:600;">Driver:</label>
        <select id="split-driver-select" style="padding:5px 9px;border:1px solid #99d5ce;border-radius:8px;background:#fff;">
          ${state.vehicles
            .map(
              (v) =>
                `<option value="${esc(v.id)}" ${v.id === activeVehicle?.id ? 'selected' : ''}>${esc(v.name)} (${esc(v.code)})</option>`
            )
            .join('')}
        </select>
      </div>
    </div>

    <div class="split-grid">
      <div>
        ${renderDriverConsole(activeVehicle, state, { compact: true })}
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div class="card controls-bar">
          <div class="sort-row">
            <strong style="font-size:0.88rem;">Passenger Feed (${esc(plan?.fromStop?.shortName || '')}${hasDestination ? ` → ${esc(plan?.toStop?.shortName || '')}` : ' nearby'})</strong>
            <div class="segmented">
              <button class="seg-btn ${appState.sortBy === 'best' ? 'active' : ''}" data-sort="best">Best</button>
              <button class="seg-btn ${appState.sortBy === 'nearest' ? 'active' : ''}" data-sort="nearest">Nearest</button>
              <button class="seg-btn ${appState.sortBy === 'price' ? 'active' : ''}" data-sort="price">Lowest ₹</button>
              <button class="seg-btn ${appState.sortBy === 'distance' ? 'active' : ''}" data-sort="distance">Lowest km</button>
            </div>
          </div>
        </div>
        <div class="vehicle-list">
          ${(plan?.options || [])
            .slice(0, 5)
            .map((opt) =>
              renderVehicleCard(opt, {
                state,
                selectedVehicleId: appState.selectedVehicleId,
                currency: state.currency || '₹',
                hasDestination
              })
            )
            .join('')}
        </div>
      </div>
    </div>
  `;
}

function renderPortalLogin(role) {
  const isOwner = role === 'owner';
  return `
    <section class="card" style="max-width:440px;margin:32px auto;padding:26px;border-radius:20px;box-shadow:0 12px 34px rgba(15,23,42,0.08);">
      <div style="text-align:center;margin-bottom:18px;">
        <div style="font-size:2rem;margin-bottom:6px;">${isOwner ? '🛠️' : '🗂️'}</div>
        <h2 style="margin:0;font-size:1.25rem;">${isOwner ? 'Owner / Developer Sign In' : 'Fleet Manager Sign In'}</h2>
        <p style="margin:6px 0 0;font-size:0.84rem;color:var(--text-muted);">
          ${
            isOwner
              ? 'Full super-admin access: delete vehicles, Live Split tester, Reset Demo & system tools.'
              : 'Manage daily operations: fleet status, seat counts, stop dispatch & adding vehicles.'
          }
        </p>
      </div>
      <form id="portal-login-form" data-portal-role="${role}" style="display:flex;flex-direction:column;gap:12px;">
        <label class="field">
          <span>${isOwner ? 'Owner / Dev PIN' : 'Manager PIN'}</span>
          <input type="password" name="pin" placeholder="Enter PIN" required maxlength="16" />
        </label>
        <button type="submit" class="btn-primary" style="padding:11px;font-size:0.95rem;">
          Sign In
        </button>
      </form>
      <div style="margin-top:16px;padding:10px 12px;border-radius:10px;background:#f4f7f9;font-size:0.78rem;color:#475569;">
        <strong>Demo PIN:</strong> <code>${isOwner ? '9999' : '5678'}</code>
      </div>
    </section>
  `;
}

function renderDevSystemView() {
  const s = appState.serverState;
  const ready = s.vehicles.filter((v) => v.status === 'ready').length;
  const online = s.vehicles.filter((v) => v.status !== 'offline').length;
  return `
    <div class="kpi-grid">
      <div class="card kpi-card">
        <div class="kpi-label">Active City Data</div>
        <div class="kpi-value" style="font-size:1.35rem;">${esc(s.city)}</div>
        <div class="kpi-sub">${s.isRealData ? 'Real OpenStreetMap stops' : 'Default Metroville seed'}</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label">Stops / Routes</div>
        <div class="kpi-value">${s.stops.length} / ${s.routes.length}</div>
        <div class="kpi-sub">Indexed for trip planner</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label">Online / Ready</div>
        <div class="kpi-value">${online} / ${ready}</div>
        <div class="kpi-sub">${s.vehicles.length} total vehicles</div>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label">Last Updated</div>
        <div class="kpi-value" style="font-size:1.1rem;">${esc((s.updatedAt || '').slice(11, 19))}</div>
        <div class="kpi-sub">UTC persisted to data/state.json</div>
      </div>
    </div>

    <div class="card" style="padding:18px;margin-bottom:14px;">
      <h3 style="margin:0 0 10px;font-size:1rem;">All 4 Separate Portals</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
        <a href="/" target="_blank" class="btn-secondary" style="text-decoration:none;justify-content:flex-start;">🧍 / — Passenger App</a>
        <a href="/driver" target="_blank" class="btn-secondary" style="text-decoration:none;justify-content:flex-start;">🚌 /driver — Driver (PIN 1234)</a>
        <a href="/manager" target="_blank" class="btn-secondary" style="text-decoration:none;justify-content:flex-start;">🗂️ /manager — Manager (PIN 5678)</a>
        <a href="/owner" class="btn-primary" style="text-decoration:none;justify-content:flex-start;">🛠️ /owner — Owner / Dev (PIN 9999)</a>
      </div>
    </div>

    <div class="card" style="padding:18px;">
      <h3 style="margin:0 0 10px;font-size:1rem;">Live API Endpoints</h3>
      <div style="display:grid;gap:6px;font-family:monospace;font-size:0.82rem;color:#334155;">
        <div>GET  /api/health</div>
        <div>GET  /api/state</div>
        <div>GET  /api/trip-plan?from=&amp;to=&amp;sort=best|nearest|price|distance&amp;modes=taxi</div>
        <div>GET  /api/real/search?q=CityName &nbsp;(OpenStreetMap Nominatim)</div>
        <div>GET  /api/real/stops?lat=&amp;lng= &nbsp;(OpenStreetMap Overpass)</div>
        <div>GET  /api/real/route?fromLat=&amp;fromLng=&amp;toLat=&amp;toLng= &nbsp;(OSRM)</div>
        <div>GET  /api/stream &nbsp;(Server-Sent Events live sync)</div>
        <div>POST /api/auth/driver-login &nbsp;|&nbsp; POST /api/auth/portal-login</div>
      </div>
    </div>
  `;
}

function render() {
  updateActiveTabButtons();
  if (!appState.serverState) return;

  if ((PORTAL === 'manager' || PORTAL === 'owner') && !appState.portalSessionToken) {
    rootEl.innerHTML = renderPortalLogin(PORTAL);
    return;
  }

  switch (appState.tab) {
    case 'driver':
      rootEl.innerHTML = renderDriverView();
      break;
    case 'owner':
      rootEl.innerHTML = renderOwnerView(appState.serverState, {
        ownerFilter: appState.ownerFilter,
        canDelete: PORTAL === 'owner'
      });
      break;
    case 'dev':
      rootEl.innerHTML = renderDevSystemView();
      break;
    case 'split':
      rootEl.innerHTML = renderSplitView();
      break;
    case 'passenger':
    default:
      rootEl.innerHTML = renderPassengerView();
      if (isLeafletAvailable()) {
        mountOrUpdateLeafletMap({
          state: appState.serverState,
          plan: appState.plan,
          selectedVehicleId: appState.selectedVehicleId,
          fromStopId: appState.fromStopId,
          toStopId: appState.toStopId,
          mapPickTarget: appState.mapPickTarget,
          userLocation: appState.userLocation,
          realRoute: appState.realRoute,
          onStopClick: async (sid, target) => {
            if (target === 'from') {
              appState.fromStopId = sid;
              if (appState.toStopId === sid) appState.toStopId = '';
              appState.mapPickTarget = 'to';
            } else {
              appState.toStopId = sid === appState.fromStopId ? '' : sid;
            }
            await refreshPlan({ keepSelection: false });
          },
          onVehicleClick: (vid) => {
            appState.selectedVehicleId = vid;
            render();
          }
        });
      }
      break;
  }
}

async function patchVehicle(vehicleId, patch, toastMsg = null) {
  try {
    await apiJson(`/api/vehicles/${encodeURIComponent(vehicleId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
    if (toastMsg) showToast(toastMsg, 'success');
    await refreshStateAndPlan();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openAddModal() {
  const state = appState.serverState;
  const routeSel = document.getElementById('modal-route-select');
  const stopSel = document.getElementById('modal-stop-select');
  routeSel.innerHTML =
    `<option value="">On-Demand / Flexible (Auto / Taxi)</option>` +
    state.routes
      .map((r) => `<option value="${esc(r.id)}">${esc(r.name)} (${r.mode.toUpperCase()})</option>`)
      .join('');
  stopSel.innerHTML = state.stops
    .map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`)
    .join('');
  modalEl.classList.remove('hidden');
}

function closeAddModal() {
  modalEl.classList.add('hidden');
}

function connectSSE() {
  const source = new EventSource('/api/stream');

  source.addEventListener('connected', () => {
    liveDotEl.classList.add('connected');
    liveTextEl.textContent = 'Live Sync Active';
  });

  source.addEventListener('state-update', async () => {
    liveDotEl.classList.add('connected');
    liveTextEl.textContent = 'Live Sync Active';
    await refreshStateAndPlan();
  });

  source.onerror = () => {
    liveDotEl.classList.remove('connected');
    liveTextEl.textContent = 'Reconnecting…';
  };
}

// Top bar tab switcher (only present on /driver and /owner portals)
document.querySelectorAll('.role-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    appState.tab = btn.dataset.tab;
    render();
  });
});

if (btnResetDemoEl) {
  btnResetDemoEl.addEventListener('click', async () => {
    try {
      await apiJson('/api/reset', { method: 'POST' });
      showToast('Demo transit network reset', 'success');
      await refreshStateAndPlan({ keepSelection: false });
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// Add Vehicle Modal controls (only present on /owner portal)
if (modalEl && addFormEl) {
  const closeBtn = document.getElementById('btn-close-modal');
  const cancelBtn = document.getElementById('btn-cancel-modal');
  if (closeBtn) closeBtn.addEventListener('click', closeAddModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeAddModal);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) closeAddModal();
  });

  addFormEl.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(addFormEl);
  const payload = {
    mode: fd.get('mode'),
    code: fd.get('code'),
    name: fd.get('name'),
    driverName: fd.get('driverName'),
    plateNumber: fd.get('plateNumber'),
    routeId: fd.get('routeId') || null,
    currentStopId: fd.get('currentStopId'),
    totalSeats: Number(fd.get('totalSeats')),
    availableSeats: Number(fd.get('availableSeats')),
    baseFare: Number(fd.get('baseFare')),
    perKmFare: Number(fd.get('perKmFare')),
    note: fd.get('note'),
    ownerId: appState.ownerFilter === 'all' ? 'sharma-travels' : appState.ownerFilter
  };
  try {
    const res = await apiJson('/api/vehicles', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    closeAddModal();
    addFormEl.reset();
    appState.driverVehicleId = res.vehicle.id;
    showToast(`Added ${res.vehicle.name} to live fleet`, 'success');
    await refreshStateAndPlan();
  } catch (err) {
    showToast(err.message, 'error');
  }
});
}

// Event delegation on main container
rootEl.addEventListener('click', async (e) => {
  if (e.target.closest('#btn-toggle-more-filters')) {
    appState.showMoreFilters = !appState.showMoreFilters;
    render();
    return;
  }

  const presetBtn = e.target.closest('[data-preset-mode]');
  if (presetBtn) {
    const key = presetBtn.dataset.presetMode;
    if (key === 'best-any') {
      appState.modes = [];
      appState.sortBy = 'best';
    } else if (key === 'only-taxi') {
      appState.modes = ['taxi'];
      appState.sortBy = 'nearest';
    } else if (key === 'cheapest-any') {
      appState.modes = [];
      appState.sortBy = 'price';
    } else if (key === 'nearest-any') {
      appState.modes = [];
      appState.sortBy = 'nearest';
    }
    await refreshPlan({ keepSelection: false });
    return;
  }

  const sortBtn = e.target.closest('[data-sort]');
  if (sortBtn) {
    appState.sortBy = sortBtn.dataset.sort;
    await refreshPlan({ keepSelection: false });
    return;
  }

  const modeBtn = e.target.closest('[data-mode-filter]');
  if (modeBtn) {
    const key = modeBtn.dataset.modeFilter;
    if (key === 'all') {
      appState.modes = [];
    } else if (appState.modes.includes(key)) {
      appState.modes = appState.modes.filter((m) => m !== key);
    } else {
      appState.modes = [...appState.modes, key];
    }
    await refreshPlan({ keepSelection: false });
    return;
  }

  const quickBtn = e.target.closest('[data-quick-from]');
  if (quickBtn) {
    appState.fromStopId = quickBtn.dataset.quickFrom;
    appState.toStopId = quickBtn.dataset.quickTo;
    await refreshPlan({ keepSelection: false });
    return;
  }

  if (e.target.closest('#btn-swap-stops')) {
    if (appState.toStopId) {
      const prevFrom = appState.fromStopId;
      appState.fromStopId = appState.toStopId;
      appState.toStopId = prevFrom;
      await refreshPlan({ keepSelection: false });
    }
    return;
  }

  if (e.target.closest('#btn-clear-gps')) {
    appState.userLocation = null;
    await refreshPlan();
    return;
  }

  if (e.target.closest('#btn-use-gps')) {
    if (!navigator.geolocation) {
      showToast('GPS not supported in this browser', 'error');
      return;
    }
    showToast('Checking your location…');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        appState.userLocation = { lat, lng };
        try {
          const nearest = await apiJson(`/api/nearest-stop?lat=${lat}&lng=${lng}`);
          if (nearest?.stop) {
            appState.fromStopId = nearest.stop.id;
            showToast(`Nearest stop: ${nearest.stop.name} (${nearest.distanceKm} km)`, 'success');
          }
          await refreshPlan({ keepSelection: false });
        } catch (err) {
          showToast(err.message, 'error');
        }
      },
      () => {
        showToast('Location permission denied — pick Place A manually', 'error');
      },
      { timeout: 6000 }
    );
    return;
  }

  const mapTargetBtn = e.target.closest('[data-map-target]');
  if (mapTargetBtn) {
    appState.mapPickTarget = mapTargetBtn.dataset.mapTarget;
    render();
    return;
  }

  const mapZoomBtn = e.target.closest('[data-map-zoom]');
  if (mapZoomBtn) {
    const dir = mapZoomBtn.dataset.mapZoom;
    if (dir === 'in') appState.mapZoom = Math.min(2.2, Number((appState.mapZoom + 0.35).toFixed(2)));
    else if (dir === 'out') appState.mapZoom = Math.max(1, Number((appState.mapZoom - 0.35).toFixed(2)));
    else appState.mapZoom = 1;
    render();
    return;
  }

  const mapStop = e.target.closest('[data-map-stop]');
  if (mapStop) {
    const sid = mapStop.dataset.mapStop;
    if (appState.mapPickTarget === 'from') {
      appState.fromStopId = sid;
      if (appState.toStopId === sid) appState.toStopId = '';
      appState.mapPickTarget = 'to';
      showToast(`Place A set to ${appState.serverState.stops.find((s) => s.id === sid)?.shortName}`);
    } else {
      appState.toStopId = sid === appState.fromStopId ? '' : sid;
      showToast(
        appState.toStopId
          ? `Place B set to ${appState.serverState.stops.find((s) => s.id === sid)?.shortName}`
          : 'Browsing nearest vehicles'
      );
    }
    await refreshPlan({ keepSelection: false });
    return;
  }

  const mapVeh = e.target.closest('[data-map-vehicle]');
  if (mapVeh) {
    appState.selectedVehicleId = mapVeh.dataset.mapVehicle;
    render();
    return;
  }

  const seatActionBtn = e.target.closest('[data-seat-action]');
  if (seatActionBtn) {
    e.stopPropagation();
    const vid = seatActionBtn.dataset.vehicleId;
    const action = seatActionBtn.dataset.seatAction;
    try {
      await apiJson(`/api/vehicles/${encodeURIComponent(vid)}/seat`, {
        method: 'POST',
        body: JSON.stringify({ action })
      });
      showToast(action === 'hold' ? '1 seat held — live count updated' : 'Held seat released', 'success');
      await refreshStateAndPlan();
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const vehCard = e.target.closest('[data-select-vehicle]');
  if (vehCard) {
    appState.selectedVehicleId = vehCard.dataset.selectVehicle;
    render();
    return;
  }

  // Driver controls
  const driverPick = e.target.closest('[data-driver-pick]');
  if (driverPick) {
    appState.driverVehicleId = driverPick.dataset.driverPick;
    render();
    return;
  }

  const openDriver = e.target.closest('[data-open-driver]');
  if (openDriver) {
    appState.driverVehicleId = openDriver.dataset.openDriver;
    appState.tab = 'driver';
    render();
    return;
  }

  const statusBtn = e.target.closest('[data-driver-status]');
  if (statusBtn) {
    const vid = statusBtn.dataset.vehicleId;
    const status = statusBtn.dataset.driverStatus;
    const labelMap = {
      ready: 'Status: Ready to Transfer',
      en_route: 'Status: En Route',
      full: 'Status: Full (0 seats)',
      offline: 'Status: Offline'
    };
    await patchVehicle(vid, { status }, labelMap[status]);
    return;
  }

  const seatDeltaBtn = e.target.closest('[data-driver-seat-delta]');
  if (seatDeltaBtn) {
    const vid = seatDeltaBtn.dataset.vehicleId;
    const delta = Number(seatDeltaBtn.dataset.driverSeatDelta);
    const vehicle = appState.serverState.vehicles.find((v) => v.id === vid);
    if (vehicle) {
      const next = Math.max(0, Math.min(vehicle.totalSeats, vehicle.availableSeats + delta));
      await patchVehicle(vid, { availableSeats: next });
    }
    return;
  }

  const seatSetBtn = e.target.closest('[data-driver-seat-set]');
  if (seatSetBtn) {
    const vid = seatSetBtn.dataset.vehicleId;
    const val = Number(seatSetBtn.dataset.driverSeatSet);
    await patchVehicle(vid, { availableSeats: val }, `Seats set to ${val}`);
    return;
  }

  const advanceBtn = e.target.closest('[data-driver-advance]');
  if (advanceBtn) {
    const vid = advanceBtn.dataset.driverAdvance;
    try {
      const res = await apiJson(`/api/vehicles/${encodeURIComponent(vid)}/advance`, { method: 'POST' });
      const stopName = appState.serverState.stops.find((s) => s.id === res.vehicle.currentStopId)?.name || 'next stop';
      showToast(`Moved to ${stopName}`, 'success');
      await refreshStateAndPlan();
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const pickRealCityBtn = e.target.closest('[data-pick-real-city]');
  if (pickRealCityBtn) {
    const idx = Number(pickRealCityBtn.dataset.pickRealCity);
    const chosen = appState.citySearchResults[idx];
    if (chosen) {
      await loadRealStopsForLocation(chosen.name, chosen.lat, chosen.lng);
    }
    return;
  }

  const driverGpsBtn = e.target.closest('[data-driver-live-gps]');
  if (driverGpsBtn) {
    const vid = driverGpsBtn.dataset.driverLiveGps;
    if (!navigator.geolocation) {
      showToast('GPS not supported in this browser', 'error');
      return;
    }
    if (appState.driverGpsWatchId !== null) {
      navigator.geolocation.clearWatch(appState.driverGpsWatchId);
      appState.driverGpsWatchId = null;
      showToast('Stopped sharing live GPS');
      driverGpsBtn.textContent = '📡 Share Live GPS';
      return;
    }
    showToast('Sharing live GPS to passenger map…', 'success');
    driverGpsBtn.textContent = '🟢 Live GPS On (Stop)';
    appState.driverGpsWatchId = navigator.geolocation.watchPosition(
      async (pos) => {
        await patchVehicle(vid, {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6))
        });
      },
      () => {
        showToast('Could not read GPS — check browser permission', 'error');
        appState.driverGpsWatchId = null;
        driverGpsBtn.textContent = '📡 Share Live GPS';
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
    return;
  }

  const notePreset = e.target.closest('[data-driver-note-preset]');
  if (notePreset) {
    const vid = notePreset.dataset.vehicleId;
    await patchVehicle(vid, { note: notePreset.dataset.driverNotePreset }, 'Broadcast note updated');
    return;
  }

  if (e.target.closest('#btn-open-add-vehicle')) {
    openAddModal();
    return;
  }

  const delBtn = e.target.closest('[data-delete-vehicle]');
  if (delBtn) {
    const vid = delBtn.dataset.deleteVehicle;
    const v = appState.serverState.vehicles.find((x) => x.id === vid);
    if (!v) return;
    try {
      await apiJson(`/api/vehicles/${encodeURIComponent(vid)}`, { method: 'DELETE' });
      showToast(`Removed ${v.name}`, 'success');
      await refreshStateAndPlan();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
});

rootEl.addEventListener('change', async (e) => {
  if (e.target.id === 'from-stop-select') {
    appState.fromStopId = e.target.value;
    if (appState.toStopId === appState.fromStopId) appState.toStopId = '';
    await refreshPlan({ keepSelection: false });
    return;
  }
  if (e.target.id === 'to-stop-select') {
    appState.toStopId = e.target.value;
    await refreshPlan({ keepSelection: false });
    return;
  }
  if (e.target.id === 'chk-only-seats') {
    appState.onlyAvailableSeats = e.target.checked;
    await refreshPlan({ keepSelection: false });
    return;
  }
  if (e.target.id === 'chk-only-ready') {
    appState.onlyReady = e.target.checked;
    await refreshPlan({ keepSelection: false });
    return;
  }
  if (e.target.id === 'owner-filter-select') {
    appState.ownerFilter = e.target.value;
    render();
    return;
  }
  if (e.target.id === 'split-driver-select') {
    appState.driverVehicleId = e.target.value;
    render();
    return;
  }
  if (e.target.dataset.driverStopSelect) {
    await patchVehicle(e.target.dataset.driverStopSelect, { currentStopId: e.target.value }, 'Stop updated live');
    return;
  }
  if (e.target.dataset.ownerStatus) {
    await patchVehicle(e.target.dataset.ownerStatus, { status: e.target.value }, 'Status updated');
  }
});

if (btnDriverSignoutEl) {
  btnDriverSignoutEl.addEventListener('click', async () => {
    try {
      await apiJson('/api/auth/driver-logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    if (appState.driverGpsWatchId !== null) {
      navigator.geolocation.clearWatch(appState.driverGpsWatchId);
      appState.driverGpsWatchId = null;
    }
    appState.driverSessionToken = null;
    appState.driverAssignedVehicleId = null;
    window.localStorage.removeItem('tp_driver_token');
    window.localStorage.removeItem('tp_driver_vehicle_id');
    showToast('Signed out of Driver App');
    render();
  });
}

if (btnPortalSignoutEl) {
  btnPortalSignoutEl.addEventListener('click', async () => {
    try {
      await apiJson('/api/auth/portal-logout', { method: 'POST' });
    } catch {
      // ignore
    }
    appState.portalSessionToken = null;
    window.localStorage.removeItem(`tp_portal_token_${PORTAL}`);
    showToast('Signed out');
    render();
  });
}

rootEl.addEventListener('submit', async (e) => {
  if (e.target.id === 'portal-login-form') {
    e.preventDefault();
    const role = e.target.dataset.portalRole;
    const pin = String(new FormData(e.target).get('pin') || '').trim();
    try {
      const res = await apiJson('/api/auth/portal-login', {
        method: 'POST',
        body: JSON.stringify({ role, pin })
      });
      appState.portalSessionToken = res.token;
      window.localStorage.setItem(`tp_portal_token_${PORTAL}`, res.token);
      appState.tab = 'owner';
      showToast(`Signed in to ${role === 'owner' ? 'Owner / Developer Console' : 'Fleet Manager Portal'}`, 'success');
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  if (e.target.id === 'driver-login-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const code = String(fd.get('code') || '').trim().toUpperCase();
    const pin = String(fd.get('pin') || '').trim();
    try {
      const res = await apiJson('/api/auth/driver-login', {
        method: 'POST',
        body: JSON.stringify({ code, pin })
      });
      appState.driverSessionToken = res.token;
      appState.driverAssignedVehicleId = res.vehicle.id;
      appState.driverVehicleId = res.vehicle.id;
      window.localStorage.setItem('tp_driver_token', res.token);
      window.localStorage.setItem('tp_driver_vehicle_id', res.vehicle.id);
      showToast(`Signed in to ${res.vehicle.name}`, 'success');
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  if (e.target.id === 'city-search-form') {
    e.preventDefault();
    const q = String(new FormData(e.target).get('cityQuery') || '').trim();
    appState.citySearchQuery = q;
    if (q.length < 2) {
      showToast('Type a city or area name (e.g. Delhi, Mumbai, Pune)');
      return;
    }
    appState.loadingCity = true;
    render();
    try {
      const res = await apiJson(`/api/real/search?q=${encodeURIComponent(q)}`);
      appState.citySearchResults = res.results || [];
      if (appState.citySearchResults.length === 0) {
        showToast('No matching place found — try a bigger city name', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      appState.loadingCity = false;
      render();
    }
    return;
  }

  const form = e.target.closest('[data-driver-note-form]');
  if (form) {
    e.preventDefault();
    const vid = form.dataset.driverNoteForm;
    const note = new FormData(form).get('note');
    await patchVehicle(vid, { note: String(note || '') }, 'Broadcast note updated');
  }
});

// Boot
refreshStateAndPlan({ keepSelection: false })
  .then(() => connectSSE())
  .catch((err) => {
    rootEl.innerHTML = `<div class="card empty-state"><strong>Could not connect to server</strong><p>${esc(err.message)}</p></div>`;
  });
