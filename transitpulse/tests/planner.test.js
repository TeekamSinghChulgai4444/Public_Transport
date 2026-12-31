import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/seed-data.js';
import { haversineKm, findNearestStop, planTrips } from '../src/planner.js';
import { TransitStore } from '../src/store.js';

test('haversineKm returns 0 for identical coordinates and reasonable city distance', () => {
  assert.equal(haversineKm(12.97, 77.59, 12.97, 77.59), 0);
  const dist = haversineKm(12.9722, 77.5946, 12.9685, 77.6412); // Central to Tech Park
  assert.ok(dist > 4.5 && dist < 6, `Expected ~5km, got ${dist}`);
});

test('findNearestStop picks the closest stop', () => {
  const state = createInitialState();
  const res = findNearestStop(state.stops, 12.9725, 77.5948);
  assert.equal(res.stop.id, 'central');
  assert.ok(res.distanceKm < 0.2);
});

test('planTrips sorts by lowest price, lowest distance, and nearest correctly', () => {
  const state = createInitialState();

  const byPrice = planTrips(state, { fromStopId: 'central', toStopId: 'techpark', sortBy: 'price' });
  assert.ok(byPrice.options.length > 2);
  for (let i = 1; i < byPrice.options.length; i++) {
    assert.ok(byPrice.options[i - 1].estimatedFare <= byPrice.options[i].estimatedFare);
  }

  const byNearest = planTrips(state, { fromStopId: 'central', toStopId: 'techpark', sortBy: 'nearest' });
  for (let i = 1; i < byNearest.options.length; i++) {
    assert.ok(byNearest.options[i - 1].pickupDistanceKm <= byNearest.options[i].pickupDistanceKm);
  }

  const byDistance = planTrips(state, { fromStopId: 'central', toStopId: 'techpark', sortBy: 'distance' });
  for (let i = 1; i < byDistance.options.length; i++) {
    assert.ok(byDistance.options[i - 1].totalDistanceKm <= byDistance.options[i].totalDistanceKm);
  }
});

test('best sort penalizes full vehicles below ready vehicles with seats', () => {
  const state = createInitialState();
  const plan = planTrips(state, { fromStopId: 'central', toStopId: 'market', sortBy: 'best' });
  assert.ok(plan.options.length >= 2);
  const top = plan.options[0];
  assert.ok(top.availableSeats > 0, `Top recommendation should have seats, got ${top.name}`);
  assert.ok(top.badges.includes('Best Match'));
});

test('driver updates clamp seats and sync full/ready statuses', () => {
  const store = new TransitStore(null); // in-memory only
  const v = store.updateVehicle('veh-bus-101a', { availableSeats: 0 });
  assert.equal(v.availableSeats, 0);
  assert.equal(v.status, 'full');

  const v2 = store.updateVehicle('veh-bus-101a', { availableSeats: 12 });
  assert.equal(v2.availableSeats, 12);
  assert.equal(v2.status, 'ready');

  const v3 = store.updateVehicle('veh-bus-101a', { availableSeats: 999 });
  assert.equal(v3.availableSeats, v3.totalSeats);
});

test('holdSeat and release work safely', () => {
  const store = new TransitStore(null);
  const before = store.getVehicle('veh-auto-1').availableSeats;
  const held = store.holdSeat('veh-auto-1', 'hold');
  assert.equal(held.vehicle.availableSeats, before - 1);

  const released = store.holdSeat('veh-auto-1', 'release');
  assert.equal(released.vehicle.availableSeats, before);
});
