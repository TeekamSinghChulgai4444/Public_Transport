const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function round1(num) {
  return Math.round(num * 10) / 10;
}

export function findNearestStop(stops, lat, lng) {
  if (!stops || stops.length === 0) return null;
  let best = null;
  let bestDist = Infinity;
  for (const stop of stops) {
    const dist = haversineKm(lat, lng, stop.lat, stop.lng);
    if (dist < bestDist) {
      bestDist = dist;
      best = stop;
    }
  }
  return best ? { stop: best, distanceKm: round1(bestDist) } : null;
}

function routePathDistanceKm(stopsById, stopIds, fromIdx, toIdx) {
  if (fromIdx === toIdx || !stopIds.length) return 0;
  let total = 0;
  const step = toIdx > fromIdx ? 1 : -1;
  for (let i = fromIdx; i !== toIdx; i += step) {
    const a = stopsById.get(stopIds[i]);
    const b = stopsById.get(stopIds[i + step]);
    if (a && b) {
      total += haversineKm(a.lat, a.lng, b.lat, b.lng) * 1.18; // road/track curvature factor
    }
  }
  return total;
}

function getSliceStops(stopIds, fromIdx, toIdx) {
  if (fromIdx === toIdx) return [stopIds[fromIdx]];
  const result = [];
  const step = toIdx > fromIdx ? 1 : -1;
  for (let i = fromIdx; i !== toIdx + step; i += step) {
    result.push(stopIds[i]);
  }
  return result;
}

export function evaluateTripOption(vehicle, stopsById, originPoint, fromStop, toStop) {
  const isFlexible = !vehicle.stops || vehicle.stops.length === 0;
  const pickupDistanceKm = haversineKm(
    originPoint.lat,
    originPoint.lng,
    vehicle.lat,
    vehicle.lng
  );

  let servesRoute = true;
  let tripDistanceKm = 0;
  let routeStopsSegment = [];
  let stopsAway = 0;
  let boardingStop = fromStop || stopsById.get(vehicle.currentStopId) || null;
  let walkToBoardKm = pickupDistanceKm;

  if (toStop && fromStop && toStop.id !== fromStop.id) {
    if (isFlexible) {
      servesRoute = true;
      const roadFactor = vehicle.mode === 'auto' ? 1.24 : 1.2;
      tripDistanceKm = haversineKm(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng) * roadFactor;
      routeStopsSegment = [fromStop.id, toStop.id];
      walkToBoardKm = haversineKm(originPoint.lat, originPoint.lng, fromStop.lat, fromStop.lng);
      stopsAway = 0;
    } else {
      const fromIdx = vehicle.stops.indexOf(fromStop.id);
      const toIdx = vehicle.stops.indexOf(toStop.id);
      if (fromIdx === -1 || toIdx === -1) {
        servesRoute = false;
      } else {
        servesRoute = true;
        tripDistanceKm = routePathDistanceKm(stopsById, vehicle.stops, fromIdx, toIdx);
        routeStopsSegment = getSliceStops(vehicle.stops, fromIdx, toIdx);
        walkToBoardKm = haversineKm(originPoint.lat, originPoint.lng, fromStop.lat, fromStop.lng);
        const curIdx = vehicle.currentStopIndex ?? 0;
        stopsAway = Math.abs(fromIdx - curIdx);
      }
    }
  } else {
    // Nearby-only browse mode (no Place B selected)
    servesRoute = true;
    boardingStop = stopsById.get(vehicle.currentStopId) || fromStop || null;
    routeStopsSegment = isFlexible ? [] : vehicle.stops;
    stopsAway = 0;
  }

  // Wait / pickup arrival ETA
  const pickupEtaMin =
    isFlexible || stopsAway === 0
      ? vehicle.status === 'ready'
        ? Math.max(1, Math.round((pickupDistanceKm / 18) * 60))
        : Math.max(2, Math.round((pickupDistanceKm / (vehicle.speedKmh || 24)) * 60))
      : Math.max(
          2,
          Math.round(
            (routePathDistanceKm(
              stopsById,
              vehicle.stops,
              Math.min(vehicle.currentStopIndex ?? 0, vehicle.stops.length - 1),
              vehicle.stops.indexOf(fromStop.id)
            ) /
              (vehicle.speedKmh || 22)) *
              60 +
              stopsAway * 1.2
          )
        );

  const rideEtaMin =
    tripDistanceKm > 0
      ? Math.max(2, Math.round((tripDistanceKm / (vehicle.speedKmh || 24)) * 60))
      : 0;

  const etaMinutes = pickupEtaMin + rideEtaMin;
  const totalDistanceKm = pickupDistanceKm + tripDistanceKm;
  const estimatedFare =
    tripDistanceKm > 0
      ? Math.round(vehicle.baseFare + tripDistanceKm * vehicle.perKmFare)
      : Math.round(vehicle.baseFare);

  const effectiveSeats = vehicle.status === 'full' ? 0 : Math.max(0, vehicle.availableSeats);
  const occupancyRatio =
    vehicle.totalSeats > 0 ? effectiveSeats / vehicle.totalSeats : 0;

  let seatLevel = 'high';
  if (effectiveSeats === 0) seatLevel = 'full';
  else if (effectiveSeats <= 2 || occupancyRatio < 0.3) seatLevel = 'low';

  return {
    vehicleId: vehicle.id,
    code: vehicle.code,
    name: vehicle.name,
    mode: vehicle.mode,
    ownerId: vehicle.ownerId,
    driverName: vehicle.driverName,
    plateNumber: vehicle.plateNumber,
    routeId: vehicle.routeId,
    routeName: vehicle.routeName,
    status: vehicle.status,
    totalSeats: vehicle.totalSeats,
    availableSeats: effectiveSeats,
    heldSeats: vehicle.heldSeats || 0,
    seatLevel,
    note: vehicle.note || '',
    lat: vehicle.lat,
    lng: vehicle.lng,
    currentStopId: vehicle.currentStopId,
    currentStopName: stopsById.get(vehicle.currentStopId)?.name || 'Moving',
    boardingStopId: boardingStop?.id || null,
    boardingStopName: boardingStop?.name || 'Nearby',
    servesRoute,
    isFlexible,
    stopsAway,
    routeStopsSegment,
    pickupDistanceKm: round1(pickupDistanceKm),
    walkToBoardKm: round1(walkToBoardKm),
    tripDistanceKm: round1(tripDistanceKm),
    totalDistanceKm: round1(totalDistanceKm),
    pickupEtaMin,
    rideEtaMin,
    etaMinutes,
    estimatedFare,
    lastUpdated: vehicle.lastUpdated,
    bestScore: 0,
    badges: []
  };
}

function normalizeInverse(value, min, max) {
  if (max <= min) return 1;
  return 1 - (value - min) / (max - min);
}

/**
 * Plan and rank transport options.
 * sortBy: 'best' | 'nearest' | 'price' | 'distance'
 */
export function planTrips(state, params = {}) {
  const {
    fromStopId = 'central',
    toStopId = null,
    userLat = null,
    userLng = null,
    sortBy = 'best',
    modes = null,
    onlyAvailableSeats = false,
    onlyReady = false,
    includeNonDirect = true
  } = params;

  const stopsById = new Map(state.stops.map((s) => [s.id, s]));
  let fromStop = fromStopId ? stopsById.get(fromStopId) || null : null;

  const hasUserCoords =
    typeof userLat === 'number' &&
    typeof userLng === 'number' &&
    Number.isFinite(userLat) &&
    Number.isFinite(userLng);

  if (!fromStop && hasUserCoords) {
    fromStop = findNearestStop(state.stops, userLat, userLng)?.stop || state.stops[0];
  }
  if (!fromStop) {
    fromStop = state.stops[0];
  }

  const originPoint = hasUserCoords
    ? { lat: userLat, lng: userLng }
    : { lat: fromStop.lat, lng: fromStop.lng };

  const toStop = toStopId && toStopId !== fromStop.id ? stopsById.get(toStopId) || null : null;
  const modeFilterSet =
    Array.isArray(modes) && modes.length > 0 ? new Set(modes) : null;

  const activeVehicles = state.vehicles.filter((v) => v.status !== 'offline');

  let options = activeVehicles
    .filter((v) => !modeFilterSet || modeFilterSet.has(v.mode))
    .map((v) => evaluateTripOption(v, stopsById, originPoint, fromStop, toStop));

  if (toStop) {
    const direct = options.filter((o) => o.servesRoute);
    if (direct.length > 0 || !includeNonDirect) {
      options = direct;
    }
  }

  if (onlyAvailableSeats) {
    options = options.filter((o) => o.availableSeats > 0);
  }
  if (onlyReady) {
    options = options.filter((o) => o.status === 'ready');
  }

  if (options.length === 0) {
    return {
      fromStop,
      toStop,
      originPoint,
      sortBy,
      totalCount: 0,
      highlights: {
        best: null,
        nearest: null,
        cheapest: null,
        shortest: null
      },
      options: []
    };
  }

  // Compute balanced "Best Transport" score (0..100)
  const pickupVals = options.map((o) => o.pickupDistanceKm);
  const etaVals = options.map((o) => o.etaMinutes);
  const fareVals = options.map((o) => o.estimatedFare);
  const distVals = options.map((o) => o.totalDistanceKm);

  const minPickup = Math.min(...pickupVals);
  const maxPickup = Math.max(...pickupVals);
  const minEta = Math.min(...etaVals);
  const maxEta = Math.max(...etaVals);
  const minFare = Math.min(...fareVals);
  const maxFare = Math.max(...fareVals);
  const minDist = Math.min(...distVals);
  const maxDist = Math.max(...distVals);

  for (const o of options) {
    const sPickup = normalizeInverse(o.pickupDistanceKm, minPickup, maxPickup);
    const sEta = normalizeInverse(o.etaMinutes, minEta, maxEta);
    const sFare = normalizeInverse(o.estimatedFare, minFare, maxFare);
    const sDist = normalizeInverse(o.totalDistanceKm, minDist, maxDist);

    const seatBonus =
      o.availableSeats === 0
        ? -0.8
        : o.seatLevel === 'high'
          ? 1
          : 0.55;
    const readyBonus = o.status === 'ready' ? 1 : o.status === 'en_route' ? 0.5 : 0;

    let rawScore =
      sPickup * 24 +
      sEta * 24 +
      sFare * 22 +
      sDist * 10 +
      Math.max(0, seatBonus) * 12 +
      readyBonus * 8;

    if (o.availableSeats === 0) {
      rawScore -= 38; // Never crown a full vehicle over one with seats
    }

    o.bestScore = Math.max(1, Math.min(100, Math.round(rawScore)));
  }

  // Pick highlights before sorting
  const byBest = [...options].sort((a, b) => b.bestScore - a.bestScore || a.etaMinutes - b.etaMinutes);
  const byNearest = [...options].sort(
    (a, b) => a.pickupDistanceKm - b.pickupDistanceKm || a.etaMinutes - b.etaMinutes
  );
  const byPrice = [...options].sort(
    (a, b) => a.estimatedFare - b.estimatedFare || a.etaMinutes - b.etaMinutes
  );
  const byDistance = [...options].sort(
    (a, b) => a.totalDistanceKm - b.totalDistanceKm || a.pickupDistanceKm - b.pickupDistanceKm
  );

  const highlights = {
    best: byBest[0]?.vehicleId || null,
    nearest: byNearest[0]?.vehicleId || null,
    cheapest: byPrice[0]?.vehicleId || null,
    shortest: byDistance[0]?.vehicleId || null
  };

  for (const o of options) {
    const badges = [];
    if (o.vehicleId === highlights.best) badges.push('Best Match');
    if (o.vehicleId === highlights.nearest) badges.push('Nearest');
    if (o.vehicleId === highlights.cheapest) badges.push('Lowest Price');
    if (o.vehicleId === highlights.shortest) badges.push('Lowest Distance');
    if (o.status === 'ready' && o.availableSeats > 0) badges.push('Ready Now');
    o.badges = badges;
  }

  let sorted;
  switch (sortBy) {
    case 'nearest':
      sorted = byNearest;
      break;
    case 'price':
      sorted = byPrice;
      break;
    case 'distance':
      sorted = byDistance;
      break;
    case 'best':
    default:
      sorted = byBest;
      break;
  }

  return {
    fromStop,
    toStop,
    originPoint,
    sortBy,
    totalCount: sorted.length,
    highlights: {
      best: byBest[0] || null,
      nearest: byNearest[0] || null,
      cheapest: byPrice[0] || null,
      shortest: byDistance[0] || null
    },
    options: sorted
  };
}
