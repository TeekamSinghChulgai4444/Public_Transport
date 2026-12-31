export const STOPS = [
  {
    id: 'central',
    name: 'Central Station',
    shortName: 'Central',
    zone: 'Downtown',
    lat: 12.9722,
    lng: 77.5946,
    modes: ['bus', 'metro', 'auto', 'taxi']
  },
  {
    id: 'market',
    name: 'Grand Market',
    shortName: 'Market',
    zone: 'Downtown',
    lat: 12.9668,
    lng: 77.5798,
    modes: ['bus', 'auto', 'taxi']
  },
  {
    id: 'oldtown',
    name: 'Old Town Square',
    shortName: 'Old Town',
    zone: 'West',
    lat: 12.9795,
    lng: 77.5682,
    modes: ['bus', 'auto', 'taxi']
  },
  {
    id: 'university',
    name: 'City University',
    shortName: 'University',
    zone: 'North',
    lat: 12.9968,
    lng: 77.5844,
    modes: ['bus', 'metro', 'auto', 'taxi']
  },
  {
    id: 'hospital',
    name: 'General Hospital',
    shortName: 'Hospital',
    zone: 'North-East',
    lat: 12.9912,
    lng: 77.6125,
    modes: ['bus', 'metro', 'auto', 'taxi']
  },
  {
    id: 'riverside',
    name: 'Riverside Plaza',
    shortName: 'Riverside',
    zone: 'South-West',
    lat: 12.9522,
    lng: 77.5835,
    modes: ['bus', 'auto', 'taxi']
  },
  {
    id: 'stadium',
    name: 'Sports Stadium',
    shortName: 'Stadium',
    zone: 'Central-East',
    lat: 12.9766,
    lng: 77.6142,
    modes: ['bus', 'metro', 'auto', 'taxi']
  },
  {
    id: 'mall',
    name: 'Skyline Mall',
    shortName: 'Skyline Mall',
    zone: 'South',
    lat: 12.9465,
    lng: 77.6102,
    modes: ['bus', 'metro', 'auto', 'taxi']
  },
  {
    id: 'techpark',
    name: 'Tech Park Gate',
    shortName: 'Tech Park',
    zone: 'East',
    lat: 12.9685,
    lng: 77.6412,
    modes: ['bus', 'metro', 'auto', 'taxi']
  },
  {
    id: 'railway',
    name: 'East Railway Junction',
    shortName: 'East Rail',
    zone: 'East',
    lat: 12.9896,
    lng: 77.6456,
    modes: ['bus', 'auto', 'taxi']
  },
  {
    id: 'harbor',
    name: 'Harbor Bus Depot',
    shortName: 'Harbor Depot',
    zone: 'South-East',
    lat: 12.9418,
    lng: 77.6442,
    modes: ['bus', 'auto', 'taxi']
  },
  {
    id: 'airport',
    name: 'Airport Terminal',
    shortName: 'Airport',
    zone: 'North-East',
    lat: 13.0054,
    lng: 77.6612,
    modes: ['bus', 'metro', 'taxi']
  }
];

export const ROUTES = [
  {
    id: 'bus-101',
    code: '101',
    name: 'Express 101',
    mode: 'bus',
    color: '#0f766e',
    stops: ['oldtown', 'market', 'central', 'stadium', 'techpark', 'airport']
  },
  {
    id: 'bus-204',
    code: '204',
    name: 'City Loop 204',
    mode: 'bus',
    color: '#0284c7',
    stops: ['central', 'university', 'hospital', 'stadium', 'mall', 'riverside', 'market']
  },
  {
    id: 'bus-12',
    code: '12',
    name: 'Campus Shuttle 12',
    mode: 'bus',
    color: '#059669',
    stops: ['riverside', 'market', 'oldtown', 'university', 'hospital', 'railway']
  },
  {
    id: 'bus-45',
    code: '45',
    name: 'Harbor Link 45',
    mode: 'bus',
    color: '#0369a1',
    stops: ['central', 'market', 'riverside', 'mall', 'harbor', 'techpark', 'railway']
  },
  {
    id: 'metro-blue',
    code: 'M1',
    name: 'Blue Line Metro',
    mode: 'metro',
    color: '#4f46e5',
    stops: ['central', 'stadium', 'techpark', 'airport']
  },
  {
    id: 'metro-green',
    code: 'M2',
    name: 'Green Line Metro',
    mode: 'metro',
    color: '#7c3aed',
    stops: ['university', 'hospital', 'stadium', 'mall']
  }
];

export const OWNERS = [
  { id: 'city-transit', name: 'MetroCity Fleet' },
  { id: 'metro-rail', name: 'City Rail Corp' },
  { id: 'sharma-travels', name: 'Sharma Travels' },
  { id: 'independent', name: 'Independent Drivers' }
];

export function createInitialVehicles() {
  const stopMap = new Map(STOPS.map((s) => [s.id, s]));
  const now = new Date().toISOString();

  const raw = [
    {
      id: 'veh-bus-101a',
      code: '101-A',
      name: 'Express 101 (AC)',
      mode: 'bus',
      ownerId: 'city-transit',
      driverName: 'Ramesh Kumar',
      plateNumber: 'KA-01-F-1042',
      routeId: 'bus-101',
      routeName: 'Express 101',
      stops: ['oldtown', 'market', 'central', 'stadium', 'techpark', 'airport'],
      currentStopIndex: 2,
      direction: 1,
      status: 'ready',
      totalSeats: 40,
      availableSeats: 16,
      baseFare: 12,
      perKmFare: 4,
      speedKmh: 24,
      note: 'Boarding at Bay 3 — departing in 3 min'
    },
    {
      id: 'veh-bus-101b',
      code: '101-B',
      name: 'Express 101 (Ordinary)',
      mode: 'bus',
      ownerId: 'city-transit',
      driverName: 'Mahesh Gowda',
      plateNumber: 'KA-01-F-1089',
      routeId: 'bus-101',
      routeName: 'Express 101',
      stops: ['oldtown', 'market', 'central', 'stadium', 'techpark', 'airport'],
      currentStopIndex: 1,
      direction: 1,
      status: 'en_route',
      totalSeats: 45,
      availableSeats: 6,
      baseFare: 8,
      perKmFare: 2.5,
      speedKmh: 21,
      note: 'Reaching Central Station shortly'
    },
    {
      id: 'veh-bus-204a',
      code: '204-A',
      name: 'City Loop 204',
      mode: 'bus',
      ownerId: 'sharma-travels',
      driverName: 'Suresh Nair',
      plateNumber: 'KA-05-B-2041',
      routeId: 'bus-204',
      routeName: 'City Loop 204',
      stops: ['central', 'university', 'hospital', 'stadium', 'mall', 'riverside', 'market'],
      currentStopIndex: 0,
      direction: 1,
      status: 'ready',
      totalSeats: 36,
      availableSeats: 24,
      baseFare: 10,
      perKmFare: 3,
      speedKmh: 22,
      note: 'Ready to transfer — plenty of window seats'
    },
    {
      id: 'veh-bus-12a',
      code: '12-C',
      name: 'Campus Shuttle 12',
      mode: 'bus',
      ownerId: 'sharma-travels',
      driverName: 'Anita Verma',
      plateNumber: 'KA-03-C-1208',
      routeId: 'bus-12',
      routeName: 'Campus Shuttle 12',
      stops: ['riverside', 'market', 'oldtown', 'university', 'hospital', 'railway'],
      currentStopIndex: 1,
      direction: 1,
      status: 'ready',
      totalSeats: 32,
      availableSeats: 11,
      baseFare: 7,
      perKmFare: 2.5,
      speedKmh: 20,
      note: 'Direct to University & Hospital'
    },
    {
      id: 'veh-bus-45a',
      code: '45-H',
      name: 'Harbor Link 45',
      mode: 'bus',
      ownerId: 'city-transit',
      driverName: 'Vikram Singh',
      plateNumber: 'KA-01-F-4510',
      routeId: 'bus-45',
      routeName: 'Harbor Link 45',
      stops: ['central', 'market', 'riverside', 'mall', 'harbor', 'techpark', 'railway'],
      currentStopIndex: 0,
      direction: 1,
      status: 'full',
      totalSeats: 40,
      availableSeats: 0,
      baseFare: 10,
      perKmFare: 3,
      speedKmh: 22,
      note: 'Currently full — next bus in 8 min'
    },
    {
      id: 'veh-bus-45b',
      code: '45-B',
      name: 'Harbor Link 45 (Mini)',
      mode: 'bus',
      ownerId: 'sharma-travels',
      driverName: 'Deepak Patel',
      plateNumber: 'KA-05-M-4590',
      routeId: 'bus-45',
      routeName: 'Harbor Link 45',
      stops: ['central', 'market', 'riverside', 'mall', 'harbor', 'techpark', 'railway'],
      currentStopIndex: 3,
      direction: 1,
      status: 'en_route',
      totalSeats: 24,
      availableSeats: 9,
      baseFare: 12,
      perKmFare: 3.5,
      speedKmh: 25,
      note: 'At Skyline Mall heading to Harbor & Tech Park'
    },
    {
      id: 'veh-metro-m1',
      code: 'M1',
      name: 'Blue Line Express',
      mode: 'metro',
      ownerId: 'metro-rail',
      driverName: 'Metro Ops (Auto)',
      plateNumber: 'BLR-M1-07',
      routeId: 'metro-blue',
      routeName: 'Blue Line Metro',
      stops: ['central', 'stadium', 'techpark', 'airport'],
      currentStopIndex: 0,
      direction: 1,
      status: 'ready',
      totalSeats: 180,
      availableSeats: 68,
      baseFare: 15,
      perKmFare: 4.5,
      speedKmh: 48,
      note: 'Doors open on Platform 1 — departs every 5 min'
    },
    {
      id: 'veh-metro-m2',
      code: 'M2',
      name: 'Green Line Local',
      mode: 'metro',
      ownerId: 'metro-rail',
      driverName: 'Metro Ops (Auto)',
      plateNumber: 'BLR-M2-14',
      routeId: 'metro-green',
      routeName: 'Green Line Metro',
      stops: ['university', 'hospital', 'stadium', 'mall'],
      currentStopIndex: 1,
      direction: 1,
      status: 'en_route',
      totalSeats: 160,
      availableSeats: 42,
      baseFare: 15,
      perKmFare: 4,
      speedKmh: 45,
      note: 'Arriving Stadium in 3 min'
    },
    {
      id: 'veh-auto-1',
      code: 'A-44',
      name: 'Shared Auto #44',
      mode: 'auto',
      ownerId: 'independent',
      driverName: 'Ravi Shankar',
      plateNumber: 'KA-01-A-4421',
      routeId: null,
      routeName: 'On-Demand Auto',
      stops: [],
      currentStopId: 'central',
      currentStopIndex: 0,
      direction: 1,
      status: 'ready',
      totalSeats: 3,
      availableSeats: 2,
      baseFare: 20,
      perKmFare: 11,
      speedKmh: 26,
      note: 'Standing outside Gate 1 — ready to go'
    },
    {
      id: 'veh-auto-2',
      code: 'A-78',
      name: 'City Auto #78',
      mode: 'auto',
      ownerId: 'independent',
      driverName: 'Imran Khan',
      plateNumber: 'KA-04-A-7892',
      routeId: null,
      routeName: 'On-Demand Auto',
      stops: [],
      currentStopId: 'market',
      currentStopIndex: 0,
      direction: 1,
      status: 'ready',
      totalSeats: 3,
      availableSeats: 3,
      baseFare: 22,
      perKmFare: 12,
      speedKmh: 27,
      note: 'Metered or shared ride — UPI accepted'
    },
    {
      id: 'veh-auto-3',
      code: 'A-19',
      name: 'Campus Auto #19',
      mode: 'auto',
      ownerId: 'independent',
      driverName: 'Kiran Das',
      plateNumber: 'KA-02-A-1903',
      routeId: null,
      routeName: 'On-Demand Auto',
      stops: [],
      currentStopId: 'university',
      currentStopIndex: 0,
      direction: 1,
      status: 'en_route',
      totalSeats: 3,
      availableSeats: 1,
      baseFare: 20,
      perKmFare: 11,
      speedKmh: 25,
      note: '1 seat left heading toward Central'
    },
    {
      id: 'veh-taxi-1',
      code: 'T-309',
      name: 'City Cab T-309',
      mode: 'taxi',
      ownerId: 'sharma-travels',
      driverName: 'Arjun Mehta',
      plateNumber: 'KA-01-T-3095',
      routeId: null,
      routeName: 'AC Cab (Direct)',
      stops: [],
      currentStopId: 'central',
      currentStopIndex: 0,
      direction: 1,
      status: 'ready',
      totalSeats: 4,
      availableSeats: 4,
      baseFare: 45,
      perKmFare: 16,
      speedKmh: 34,
      note: 'Clean AC sedan at pickup bay'
    },
    {
      id: 'veh-taxi-2',
      code: 'T-512',
      name: 'Share Taxi T-512',
      mode: 'taxi',
      ownerId: 'sharma-travels',
      driverName: 'Priya Reddy',
      plateNumber: 'KA-03-T-5120',
      routeId: null,
      routeName: 'Pool / Share Taxi',
      stops: [],
      currentStopId: 'stadium',
      currentStopIndex: 0,
      direction: 1,
      status: 'ready',
      totalSeats: 4,
      availableSeats: 2,
      baseFare: 30,
      perKmFare: 9,
      speedKmh: 32,
      note: 'Going toward Tech Park & Airport — 2 seats open'
    },
    {
      id: 'veh-taxi-3',
      code: 'T-884',
      name: 'Airport Taxi T-884',
      mode: 'taxi',
      ownerId: 'city-transit',
      driverName: 'Joseph Thomas',
      plateNumber: 'KA-01-T-8840',
      routeId: null,
      routeName: 'Express Cab',
      stops: [],
      currentStopId: 'techpark',
      currentStopIndex: 0,
      direction: 1,
      status: 'ready',
      totalSeats: 4,
      availableSeats: 4,
      baseFare: 50,
      perKmFare: 18,
      speedKmh: 36,
      note: 'Ready at Tech Park Gate 2'
    }
  ];

  return raw.map((v, idx) => {
    const anchorStopId = v.stops.length > 0 ? v.stops[v.currentStopIndex] : v.currentStopId;
    const stop = stopMap.get(anchorStopId) || STOPS[0];
    // Add tiny deterministic offset so co-located markers remain visually distinct
    const angle = (idx * 2.1) % (Math.PI * 2);
    const offset = v.mode === 'metro' ? 0 : 0.0011;
    const nextStopId =
      v.stops.length > 1
        ? v.stops[(v.currentStopIndex + (v.direction || 1) + v.stops.length) % v.stops.length]
        : null;

    return {
      ...v,
      currentStopId: stop.id,
      nextStopId,
      lat: Number((stop.lat + Math.sin(angle) * offset).toFixed(5)),
      lng: Number((stop.lng + Math.cos(angle) * offset).toFixed(5)),
      heldSeats: 0,
      lastUpdated: now
    };
  });
}

export function createInitialState() {
  return {
    city: 'Metroville',
    currency: '₹',
    stops: STOPS,
    routes: ROUTES,
    owners: OWNERS,
    vehicles: createInitialVehicles(),
    updatedAt: new Date().toISOString()
  };
}
