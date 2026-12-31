import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { TransitStore } from './src/store.js';
import { planTrips, findNearestStop } from './src/planner.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_FILE = path.join(__dirname, 'data', 'state.json');
const PORT = Number(process.env.PORT) || 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

export function createTransitServer({ dataFile = DATA_FILE } = {}) {
  const store = new TransitStore(dataFile);
  const sseClients = new Set();
  const driverSessions = new Map(); // token -> { vehicleId, driverName, code }
  const portalSessions = new Map(); // token -> { role: 'manager' | 'owner' }
  const DEMO_DRIVER_PIN = process.env.DRIVER_PIN || '1234';
  const DEMO_MANAGER_PIN = process.env.MANAGER_PIN || '5678';
  const DEMO_OWNER_PIN = process.env.OWNER_PIN || '9999';

  function broadcast(eventName, data) {
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  store.on('update', (evt) => {
    broadcast('state-update', {
      reason: evt.reason,
      vehicleId: evt.vehicleId || null,
      updatedAt: evt.updatedAt
    });
  });

  function sendJson(res, status, data) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(data));
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1_000_000) {
          reject(new Error('Payload too large'));
          req.destroy();
        }
      });
      req.on('end', () => {
        if (!body.trim()) return resolve({});
        try {
          resolve(JSON.parse(body));
        } catch {
          reject(new Error('Invalid JSON body'));
        }
      });
      req.on('error', reject);
    });
  }

  function serveStatic(reqPath, res) {
    let cleanPath = reqPath;
    if (cleanPath === '/') cleanPath = '/index.html';
    else if (cleanPath === '/driver' || cleanPath === '/driver/') cleanPath = '/driver.html';
    else if (cleanPath === '/manager' || cleanPath === '/manager/') cleanPath = '/manager.html';
    else if (cleanPath === '/owner' || cleanPath === '/owner/') cleanPath = '/owner.html';
    const resolved = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
    if (!resolved.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(resolved, (err, stats) => {
      if (err || !stats.isFile()) {
        // SPA fallback for unknown non-API routes
        if (!path.extname(cleanPath)) {
          const fallback = path.join(PUBLIC_DIR, 'index.html');
          fs.readFile(fallback, (fErr, content) => {
            if (fErr) {
              res.writeHead(404);
              res.end('Not Found');
              return;
            }
            res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'] });
            res.end(content);
          });
          return;
        }
        res.writeHead(404);
        res.end('Not Found');
        return;
      }

      const ext = path.extname(resolved).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(resolved).pipe(res);
    });
  }

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(parsedUrl.pathname);
    const method = req.method || 'GET';

    // Real-time Server-Sent Events stream
    if (method === 'GET' && pathname === '/api/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.write(`event: connected\ndata: ${JSON.stringify({ updatedAt: store.getState().updatedAt })}\n\n`);
      sseClients.add(res);

      const keepAlive = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(keepAlive);
          sseClients.delete(res);
        }
      }, 20000);

      req.on('close', () => {
        clearInterval(keepAlive);
        sseClients.delete(res);
      });
      return;
    }

    // API Routes
    if (pathname.startsWith('/api/')) {
      try {
        if (method === 'GET' && pathname === '/api/health') {
          return sendJson(res, 200, { ok: true, updatedAt: store.getState().updatedAt });
        }

        if (method === 'GET' && pathname === '/api/state') {
          return sendJson(res, 200, store.getState());
        }

        if (method === 'GET' && pathname === '/api/nearest-stop') {
          const lat = Number(parsedUrl.searchParams.get('lat'));
          const lng = Number(parsedUrl.searchParams.get('lng'));
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            return sendJson(res, 400, { error: 'Valid lat and lng query params required' });
          }
          const result = findNearestStop(store.getState().stops, lat, lng);
          return sendJson(res, 200, result || {});
        }

        if (method === 'GET' && pathname === '/api/trip-plan') {
          const q = parsedUrl.searchParams;
          const modesParam = q.get('modes');
          const latParam = q.get('lat');
          const lngParam = q.get('lng');

          const result = planTrips(store.getState(), {
            fromStopId: q.get('from') || null,
            toStopId: q.get('to') || null,
            userLat: latParam !== null && latParam !== '' ? Number(latParam) : null,
            userLng: lngParam !== null && lngParam !== '' ? Number(lngParam) : null,
            sortBy: q.get('sort') || 'best',
            modes: modesParam ? modesParam.split(',').filter(Boolean) : null,
            onlyAvailableSeats: q.get('onlySeats') === '1' || q.get('onlySeats') === 'true',
            onlyReady: q.get('onlyReady') === '1' || q.get('onlyReady') === 'true'
          });
          return sendJson(res, 200, result);
        }

        if (method === 'GET' && pathname === '/api/vehicles') {
          return sendJson(res, 200, { vehicles: store.getState().vehicles });
        }

        if (method === 'POST' && pathname === '/api/vehicles') {
          const body = await readBody(req);
          const vehicle = store.addVehicle(body);
          return sendJson(res, 201, { vehicle });
        }

        if (method === 'POST' && pathname === '/api/auth/portal-login') {
          const body = await readBody(req);
          const role = String(body.role || '').trim().toLowerCase();
          const pin = String(body.pin || '').trim();
          const valid =
            (role === 'manager' && pin === DEMO_MANAGER_PIN) ||
            (role === 'owner' && pin === DEMO_OWNER_PIN);
          if (!valid) {
            return sendJson(res, 401, { error: 'Invalid role or PIN.' });
          }
          const token = crypto.randomBytes(20).toString('hex');
          portalSessions.set(token, { role });
          return sendJson(res, 200, { token, role });
        }

        if (method === 'POST' && pathname === '/api/auth/portal-logout') {
          const token = req.headers['x-portal-token'];
          if (token) portalSessions.delete(String(token));
          return sendJson(res, 200, { ok: true });
        }

        if (method === 'POST' && pathname === '/api/reset') {
          const portalToken = req.headers['x-portal-token'];
          if (portalToken) {
            const session = portalSessions.get(String(portalToken));
            if (!session || session.role !== 'owner') {
              return sendJson(res, 403, { error: 'Only Owner / Developer can reset demo data.' });
            }
          }
          const state = store.resetDemo();
          return sendJson(res, 200, state);
        }

        // Real-world OpenStreetMap Nominatim place/city search proxy
        if (method === 'GET' && pathname === '/api/real/search') {
          const query = (parsedUrl.searchParams.get('q') || '').trim();
          if (query.length < 2) {
            return sendJson(res, 400, { error: 'Enter at least 2 characters to search.' });
          }
          const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(query)}`;
          const upstream = await fetch(nomUrl, {
            headers: { 'User-Agent': 'TransitPulse/1.0 (local-dev-project)' },
            signal: AbortSignal.timeout(8000)
          });
          if (!upstream.ok) {
            return sendJson(res, 502, { error: 'OpenStreetMap search temporarily unavailable.' });
          }
          const rows = await upstream.json();
          const results = rows.map((r) => ({
            displayName: r.display_name,
            name: (r.name || r.display_name.split(',')[0] || '').trim(),
            lat: Number(r.lat),
            lng: Number(r.lon)
          }));
          return sendJson(res, 200, { results });
        }

        // Real-world OpenStreetMap Overpass bus/metro stops loader
        if (method === 'GET' && pathname === '/api/real/stops') {
          const lat = Number(parsedUrl.searchParams.get('lat'));
          const lng = Number(parsedUrl.searchParams.get('lng'));
          const radius = Math.max(500, Math.min(8000, Number(parsedUrl.searchParams.get('radius')) || 2500));
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            return sendJson(res, 400, { error: 'Valid lat and lng are required.' });
          }
          const overpassQuery = `[out:json][timeout:12];(node["highway"="bus_stop"](around:${radius},${lat},${lng});node["public_transport"="platform"](around:${radius},${lat},${lng});node["amenity"="bus_station"](around:${radius},${lat},${lng});node["railway"="station"](around:${radius},${lat},${lng}););out body 60;`;
          const upstream = await fetch('https://overpass-api.de/api/interpreter', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'User-Agent': 'TransitPulse/1.0 (local-dev-project)'
            },
            body: `data=${encodeURIComponent(overpassQuery)}`,
            signal: AbortSignal.timeout(14000)
          });
          if (!upstream.ok) {
            return sendJson(res, 502, { error: 'OpenStreetMap Overpass API busy — try again in a moment.' });
          }
          const data = await upstream.json();
          const seen = new Set();
          const stops = [];
          for (const el of data.elements || []) {
            if (!Number.isFinite(el.lat) || !Number.isFinite(el.lon)) continue;
            const rawName = (el.tags?.name || el.tags?.ref || '').trim();
            if (!rawName) continue;
            const key = rawName.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            const isRail = el.tags?.railway === 'station';
            stops.push({
              id: `osm-${el.id}`,
              name: rawName,
              shortName: rawName.length > 20 ? `${rawName.slice(0, 18)}…` : rawName,
              zone: isRail ? 'Metro / Rail' : (el.tags?.amenity === 'bus_station' ? 'Bus Station' : 'Bus Stop'),
              lat: Number(el.lat.toFixed(6)),
              lng: Number(el.lon.toFixed(6)),
              modes: isRail ? ['metro', 'bus', 'auto', 'taxi'] : ['bus', 'auto', 'taxi']
            });
            if (stops.length >= 20) break;
          }
          return sendJson(res, 200, { stops, count: stops.length });
        }

        // Load real stops into active transit network
        if (method === 'POST' && pathname === '/api/real/load-city') {
          const body = await readBody(req);
          const state = store.loadRealCityStops({
            cityName: body.cityName || 'Real City',
            stops: body.stops
          });
          return sendJson(res, 200, state);
        }

        // Real-world OSRM road route polyline, exact distance & duration
        if (method === 'GET' && pathname === '/api/real/route') {
          const fromLat = Number(parsedUrl.searchParams.get('fromLat'));
          const fromLng = Number(parsedUrl.searchParams.get('fromLng'));
          const toLat = Number(parsedUrl.searchParams.get('toLat'));
          const toLng = Number(parsedUrl.searchParams.get('toLng'));
          if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
            return sendJson(res, 400, { error: 'Valid coordinates required.' });
          }
          const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
          const upstream = await fetch(osrmUrl, {
            headers: { 'User-Agent': 'TransitPulse/1.0 (local-dev-project)' },
            signal: AbortSignal.timeout(8000)
          });
          if (!upstream.ok) {
            return sendJson(res, 502, { error: 'OSRM routing temporarily unavailable.' });
          }
          const data = await upstream.json();
          const route = data.routes?.[0];
          if (!route) {
            return sendJson(res, 404, { error: 'No road route found.' });
          }
          return sendJson(res, 200, {
            distanceKm: Math.round((route.distance / 1000) * 10) / 10,
            durationMin: Math.max(1, Math.round(route.duration / 60)),
            coordinates: (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng])
          });
        }

        if (method === 'POST' && pathname === '/api/auth/driver-login') {
          const body = await readBody(req);
          const code = String(body.code || '').trim().toUpperCase();
          const pin = String(body.pin || '').trim();
          const vehicle = store.getState().vehicles.find((v) => v.code.toUpperCase() === code);
          if (!vehicle || pin !== DEMO_DRIVER_PIN) {
            return sendJson(res, 401, { error: 'Invalid vehicle code or PIN.' });
          }
          const token = crypto.randomBytes(20).toString('hex');
          driverSessions.set(token, {
            vehicleId: vehicle.id,
            code: vehicle.code,
            driverName: vehicle.driverName
          });
          return sendJson(res, 200, { token, vehicle });
        }

        if (method === 'POST' && pathname === '/api/auth/driver-logout') {
          const token = req.headers['x-driver-token'];
          if (token) driverSessions.delete(String(token));
          return sendJson(res, 200, { ok: true });
        }

        // /api/vehicles/:id/advance
        const advanceMatch = pathname.match(/^\/api\/vehicles\/([^/]+)\/advance$/);
        if (method === 'POST' && advanceMatch) {
          const targetId = advanceMatch[1];
          const driverToken = req.headers['x-driver-token'];
          if (driverToken) {
            const session = driverSessions.get(String(driverToken));
            if (!session || session.vehicleId !== targetId) {
              return sendJson(res, 403, { error: 'Drivers can only update their own assigned vehicle.' });
            }
          }
          const vehicle = store.advanceVehicleStop(targetId);
          if (!vehicle) return sendJson(res, 404, { error: 'Vehicle not found' });
          return sendJson(res, 200, { vehicle });
        }

        // /api/vehicles/:id/seat
        const seatMatch = pathname.match(/^\/api\/vehicles\/([^/]+)\/seat$/);
        if (method === 'POST' && seatMatch) {
          const body = await readBody(req);
          const action = body.action === 'release' ? 'release' : 'hold';
          const result = store.holdSeat(seatMatch[1], action);
          if (result.error) return sendJson(res, result.status || 400, { error: result.error });
          return sendJson(res, 200, { vehicle: result.vehicle });
        }

        // /api/vehicles/:id
        const vehicleMatch = pathname.match(/^\/api\/vehicles\/([^/]+)$/);
        if (vehicleMatch) {
          const id = vehicleMatch[1];
          if (method === 'GET') {
            const vehicle = store.getVehicle(id);
            if (!vehicle) return sendJson(res, 404, { error: 'Vehicle not found' });
            return sendJson(res, 200, { vehicle });
          }
          if (method === 'PATCH' || method === 'PUT') {
            const driverToken = req.headers['x-driver-token'];
            if (driverToken) {
              const session = driverSessions.get(String(driverToken));
              if (!session || session.vehicleId !== id) {
                return sendJson(res, 403, { error: 'Drivers can only update their own assigned vehicle.' });
              }
            }
            const body = await readBody(req);
            const vehicle = store.updateVehicle(id, body);
            if (!vehicle) return sendJson(res, 404, { error: 'Vehicle not found' });
            return sendJson(res, 200, { vehicle });
          }
          if (method === 'DELETE') {
            const portalToken = req.headers['x-portal-token'];
            if (portalToken) {
              const session = portalSessions.get(String(portalToken));
              if (!session || session.role !== 'owner') {
                return sendJson(res, 403, { error: 'Only Owner / Developer can delete vehicles.' });
              }
            }
            const removed = store.deleteVehicle(id);
            if (!removed) return sendJson(res, 404, { error: 'Vehicle not found' });
            return sendJson(res, 200, { ok: true });
          }
        }

        return sendJson(res, 404, { error: 'API route not found' });
      } catch (err) {
        return sendJson(res, 400, { error: err.message || 'Bad request' });
      }
    }

    serveStatic(pathname, res);
  });

  return { server, store };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { server } = createTransitServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`TransitPulse server running at http://localhost:${PORT}`);
  });
}
