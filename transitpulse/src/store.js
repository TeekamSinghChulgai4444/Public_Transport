import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createInitialState } from './seed-data.js';

const VALID_STATUSES = new Set(['ready', 'en_route', 'full', 'offline']);
const VALID_MODES = new Set(['bus', 'metro', 'auto', 'taxi']);

export class TransitStore extends EventEmitter {
  constructor(filePath) {
    super();
    this.filePath = filePath;
    this.state = this.load();
  }

  load() {
    try {
      if (this.filePath && fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.stops) && Array.isArray(parsed.vehicles)) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed data if persisted file is corrupted
    }
    const fresh = createInitialState();
    this.persist(fresh);
    return fresh;
  }

  persist(state = this.state) {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  getState() {
    return this.state;
  }

  emitUpdate(reason, payload = {}) {
    this.state.updatedAt = new Date().toISOString();
    this.persist();
    this.emit('update', {
      reason,
      updatedAt: this.state.updatedAt,
      ...payload
    });
  }

  getVehicle(id) {
    return this.state.vehicles.find((v) => v.id === id) || null;
  }

  getStop(id) {
    return this.state.stops.find((s) => s.id === id) || null;
  }

  updateVehicle(id, patch = {}) {
    const vehicle = this.getVehicle(id);
    if (!vehicle) return null;

    if (typeof patch.totalSeats === 'number' && Number.isFinite(patch.totalSeats)) {
      vehicle.totalSeats = Math.max(1, Math.min(400, Math.round(patch.totalSeats)));
    }

    if (typeof patch.status === 'string' && VALID_STATUSES.has(patch.status)) {
      vehicle.status = patch.status;
      if (patch.status === 'full') {
        vehicle.availableSeats = 0;
      } else if (
        (patch.status === 'ready' || patch.status === 'en_route') &&
        vehicle.availableSeats === 0 &&
        typeof patch.availableSeats !== 'number'
      ) {
        vehicle.availableSeats = Math.min(vehicle.totalSeats, Math.max(1, Math.ceil(vehicle.totalSeats * 0.25)));
      }
    }

    if (typeof patch.availableSeats === 'number' && Number.isFinite(patch.availableSeats)) {
      vehicle.availableSeats = Math.max(0, Math.min(vehicle.totalSeats, Math.round(patch.availableSeats)));
      if (vehicle.availableSeats === 0 && vehicle.status !== 'offline') {
        vehicle.status = 'full';
      } else if (vehicle.availableSeats > 0 && vehicle.status === 'full') {
        vehicle.status = 'ready';
      }
    }

    if (typeof patch.note === 'string') {
      vehicle.note = patch.note.trim().slice(0, 140);
    }

    if (typeof patch.driverName === 'string' && patch.driverName.trim()) {
      vehicle.driverName = patch.driverName.trim().slice(0, 60);
    }

    if (typeof patch.currentStopId === 'string') {
      const stop = this.getStop(patch.currentStopId);
      if (stop) {
        vehicle.currentStopId = stop.id;
        vehicle.lat = stop.lat;
        vehicle.lng = stop.lng;
        if (vehicle.stops && vehicle.stops.length > 0) {
          const idx = vehicle.stops.indexOf(stop.id);
          if (idx !== -1) {
            vehicle.currentStopIndex = idx;
            vehicle.nextStopId =
              vehicle.stops[(idx + (vehicle.direction || 1) + vehicle.stops.length) % vehicle.stops.length];
          }
        }
      }
    }

    if (
      typeof patch.lat === 'number' &&
      typeof patch.lng === 'number' &&
      Number.isFinite(patch.lat) &&
      Number.isFinite(patch.lng)
    ) {
      vehicle.lat = Number(patch.lat.toFixed(5));
      vehicle.lng = Number(patch.lng.toFixed(5));
    }

    if (typeof patch.baseFare === 'number' && Number.isFinite(patch.baseFare) && patch.baseFare >= 0) {
      vehicle.baseFare = Math.round(patch.baseFare);
    }
    if (typeof patch.perKmFare === 'number' && Number.isFinite(patch.perKmFare) && patch.perKmFare >= 0) {
      vehicle.perKmFare = Number(patch.perKmFare.toFixed(1));
    }

    vehicle.lastUpdated = new Date().toISOString();
    this.emitUpdate('vehicle_updated', { vehicleId: vehicle.id, vehicle });
    return vehicle;
  }

  advanceVehicleStop(id) {
    const vehicle = this.getVehicle(id);
    if (!vehicle) return null;

    if (vehicle.stops && vehicle.stops.length > 1) {
      let nextIdx = (vehicle.currentStopIndex ?? 0) + (vehicle.direction || 1);
      if (nextIdx >= vehicle.stops.length) {
        vehicle.direction = -1;
        nextIdx = vehicle.stops.length - 2;
      } else if (nextIdx < 0) {
        vehicle.direction = 1;
        nextIdx = 1;
      }
      const nextStopId = vehicle.stops[nextIdx];
      const stop = this.getStop(nextStopId);
      if (stop) {
        vehicle.currentStopIndex = nextIdx;
        vehicle.currentStopId = stop.id;
        vehicle.lat = stop.lat;
        vehicle.lng = stop.lng;
        const upcomingIdx = nextIdx + (vehicle.direction || 1);
        vehicle.nextStopId =
          upcomingIdx >= 0 && upcomingIdx < vehicle.stops.length
            ? vehicle.stops[upcomingIdx]
            : vehicle.stops[Math.max(0, nextIdx - (vehicle.direction || 1))];
      }
    } else {
      // Flexible vehicle hops to a neighboring stop
      const curIdx = this.state.stops.findIndex((s) => s.id === vehicle.currentStopId);
      const nextStop = this.state.stops[(curIdx + 1) % this.state.stops.length];
      vehicle.currentStopId = nextStop.id;
      vehicle.lat = nextStop.lat;
      vehicle.lng = nextStop.lng;
    }

    vehicle.lastUpdated = new Date().toISOString();
    this.emitUpdate('vehicle_moved', { vehicleId: vehicle.id, vehicle });
    return vehicle;
  }

  holdSeat(id, action = 'hold') {
    const vehicle = this.getVehicle(id);
    if (!vehicle) return { error: 'Vehicle not found', status: 404 };

    if (action === 'release') {
      if ((vehicle.heldSeats || 0) > 0) {
        vehicle.heldSeats -= 1;
      }
      vehicle.availableSeats = Math.min(vehicle.totalSeats, vehicle.availableSeats + 1);
      if (vehicle.status === 'full' && vehicle.availableSeats > 0) {
        vehicle.status = 'ready';
      }
    } else {
      if (vehicle.status === 'offline') {
        return { error: 'Vehicle is offline', status: 400 };
      }
      if (vehicle.availableSeats <= 0) {
        return { error: 'No seats available on this vehicle', status: 409 };
      }
      vehicle.availableSeats -= 1;
      vehicle.heldSeats = (vehicle.heldSeats || 0) + 1;
      if (vehicle.availableSeats === 0) {
        vehicle.status = 'full';
      }
    }

    vehicle.lastUpdated = new Date().toISOString();
    this.emitUpdate('seat_held', { vehicleId: vehicle.id, action, vehicle });
    return { vehicle };
  }

  addVehicle(input = {}) {
    const mode = VALID_MODES.has(input.mode) ? input.mode : 'bus';
    const stop = this.getStop(input.currentStopId) || this.state.stops[0];
    const route = input.routeId
      ? this.state.routes.find((r) => r.id === input.routeId) || null
      : null;

    const defaultsByMode = {
      bus: { totalSeats: 36, baseFare: 10, perKmFare: 3, speedKmh: 22 },
      metro: { totalSeats: 160, baseFare: 15, perKmFare: 4, speedKmh: 46 },
      auto: { totalSeats: 3, baseFare: 20, perKmFare: 11, speedKmh: 26 },
      taxi: { totalSeats: 4, baseFare: 45, perKmFare: 16, speedKmh: 34 }
    };
    const d = defaultsByMode[mode];

    const totalSeats = Math.max(1, Math.min(400, Math.round(Number(input.totalSeats) || d.totalSeats)));
    const availableSeats =
      input.availableSeats !== undefined
        ? Math.max(0, Math.min(totalSeats, Math.round(Number(input.availableSeats))))
        : totalSeats;

    const id = `veh-${mode}-${Date.now().toString(36)}`;
    const code = (input.code || `${mode.toUpperCase().slice(0, 1)}-${Math.floor(100 + Math.random() * 899)}`).slice(0, 12);
    const stops = route ? [...route.stops] : [];
    const curStopIdx = stops.indexOf(stop.id);
    const resolvedStop = curStopIdx !== -1 ? stop : stops.length ? this.getStop(stops[0]) || stop : stop;
    const resolvedIdx = stops.length ? Math.max(0, stops.indexOf(resolvedStop.id)) : 0;

    const vehicle = {
      id,
      code,
      name: (input.name || `${code} ${mode.charAt(0).toUpperCase() + mode.slice(1)}`).trim().slice(0, 60),
      mode,
      ownerId: input.ownerId || 'sharma-travels',
      driverName: (input.driverName || 'Assigned Driver').trim().slice(0, 60),
      plateNumber: (input.plateNumber || `KA-01-X-${Math.floor(1000 + Math.random() * 8999)}`).trim().slice(0, 20),
      routeId: route?.id || null,
      routeName: route?.name || (mode === 'auto' ? 'On-Demand Auto' : mode === 'taxi' ? 'On-Demand Taxi' : 'Custom Route'),
      stops,
      currentStopId: resolvedStop.id,
      currentStopIndex: resolvedIdx,
      direction: 1,
      nextStopId: stops.length > 1 ? stops[(resolvedIdx + 1) % stops.length] : null,
      lat: resolvedStop.lat,
      lng: resolvedStop.lng,
      status: availableSeats === 0 ? 'full' : VALID_STATUSES.has(input.status) ? input.status : 'ready',
      totalSeats,
      availableSeats,
      heldSeats: 0,
      baseFare: Number.isFinite(Number(input.baseFare)) ? Math.max(0, Math.round(Number(input.baseFare))) : d.baseFare,
      perKmFare: Number.isFinite(Number(input.perKmFare)) ? Math.max(0, Number(input.perKmFare)) : d.perKmFare,
      speedKmh: d.speedKmh,
      note: (input.note || 'Ready to transfer').trim().slice(0, 140),
      lastUpdated: new Date().toISOString()
    };

    this.state.vehicles.unshift(vehicle);
    this.emitUpdate('vehicle_added', { vehicleId: vehicle.id, vehicle });
    return vehicle;
  }

  deleteVehicle(id) {
    const idx = this.state.vehicles.findIndex((v) => v.id === id);
    if (idx === -1) return false;
    const [removed] = this.state.vehicles.splice(idx, 1);
    this.emitUpdate('vehicle_removed', { vehicleId: removed.id });
    return true;
  }

  resetDemo() {
    this.state = createInitialState();
    this.emitUpdate('state_reset');
    return this.state;
  }

  loadRealCityStops({ cityName, stops }) {
    if (!Array.isArray(stops) || stops.length < 2) {
      throw new Error('At least 2 real stops are required.');
    }

    const cleanedStops = stops.slice(0, 24).map((s, idx) => ({
      id: String(s.id || `osm-${idx}`),
      name: String(s.name || `Transit Stop ${idx + 1}`).slice(0, 70),
      shortName: String(s.shortName || s.name || `Stop ${idx + 1}`).slice(0, 22),
      zone: String(s.zone || cityName || 'Real Stop').slice(0, 40),
      lat: Number(s.lat),
      lng: Number(s.lng),
      modes: Array.isArray(s.modes) && s.modes.length ? s.modes : ['bus', 'auto', 'taxi']
    }));

    const stopIds = cleanedStops.map((s) => s.id);
    const loopA = stopIds.slice(0, Math.min(8, stopIds.length));
    const loopB = stopIds.slice(Math.min(2, stopIds.length - 2), Math.min(10, stopIds.length));
    const loopC = stopIds.filter((_, i) => i % 2 === 0).slice(0, 8);

    const newRoutes = [
      { id: 'real-r1', code: 'R1', name: `${cityName} Main Line`, mode: 'bus', color: '#0f766e', stops: loopA },
      { id: 'real-r2', code: 'R2', name: `${cityName} Cross Town`, mode: 'bus', color: '#0284c7', stops: loopB.length >= 2 ? loopB : loopA },
      { id: 'real-r3', code: 'R3', name: `${cityName} Express`, mode: 'bus', color: '#059669', stops: loopC.length >= 2 ? loopC : loopA }
    ];

    // Reposition existing fleet cleanly onto the real stops (drivers can override with live GPS)
    const now = new Date().toISOString();
    const vehicles = this.state.vehicles.map((v, idx) => {
      const stop = cleanedStops[idx % cleanedStops.length];
      if (v.mode === 'bus' || v.mode === 'metro') {
        const route = newRoutes[idx % newRoutes.length];
        const routeStops = route.stops;
        const rIdx = idx % routeStops.length;
        const anchor = cleanedStops.find((s) => s.id === routeStops[rIdx]) || stop;
        return {
          ...v,
          routeId: route.id,
          routeName: route.name,
          stops: routeStops,
          currentStopIndex: rIdx,
          currentStopId: anchor.id,
          lat: anchor.lat,
          lng: anchor.lng,
          lastUpdated: now
        };
      }
      return {
        ...v,
        currentStopId: stop.id,
        lat: stop.lat,
        lng: stop.lng,
        lastUpdated: now
      };
    });

    this.state = {
      ...this.state,
      city: cityName || 'Real Location',
      isRealData: true,
      stops: cleanedStops,
      routes: newRoutes,
      vehicles,
      updatedAt: now
    };
    this.emitUpdate('city_loaded', { city: this.state.city });
    return this.state;
  }
}
