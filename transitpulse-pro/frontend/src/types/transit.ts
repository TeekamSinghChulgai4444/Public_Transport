export type Role = 'PASSENGER' | 'DRIVER' | 'OWNER';
export type TransportMode = 'BUS' | 'METRO' | 'AUTO' | 'TAXI';
export type VehicleStatus = 'READY' | 'EN_ROUTE' | 'FULL' | 'OFFLINE';
export type FilterPreset = 'ONLY_TAXI' | 'LEAST_AMOUNT' | 'NEAREST_VEHICLE' | null;
export type SortOption = 'best' | 'nearest' | 'price' | 'distance';

export interface UserSummary {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  phone?: string;
}

export interface AuthResponse {
  token: string;
  user: UserSummary;
}

export interface Stop {
  id: string;
  name: string;
  shortName: string;
  zone: string;
  lat: number;
  lng: number;
}

export interface TransitRoute {
  id: string;
  code: string;
  name: string;
  mode: TransportMode;
  color: string;
  stopIds: string[];
}

export interface Vehicle {
  id: string;
  code: string;
  name: string;
  mode: TransportMode;
  status: VehicleStatus;
  plateNumber: string;
  driverName: string;
  driverEmail?: string;
  ownerEmail?: string;
  routeId?: string;
  routeName?: string;
  stopIds: string[];
  currentStopId: string;
  currentStopName: string;
  currentStopIndex: number;
  lat: number;
  lng: number;
  totalSeats: number;
  availableSeats: number;
  heldSeats: number;
  baseFare: number;
  perKmFare: number;
  speedKmh: number;
  note?: string;
  lastUpdated: string;
}

export interface TripOption {
  vehicleId: string;
  code: string;
  name: string;
  mode: TransportMode;
  status: VehicleStatus;
  driverName: string;
  plateNumber: string;
  routeId?: string;
  routeName?: string;
  totalSeats: number;
  availableSeats: number;
  heldSeats: number;
  seatLevel: 'high' | 'low' | 'full';
  note?: string;
  lat: number;
  lng: number;
  currentStopId: string;
  currentStopName: string;
  routeStopsSegment: string[];
  pickupDistanceKm: number;
  tripDistanceKm: number;
  totalDistanceKm: number;
  pickupEtaMin: number;
  rideEtaMin: number;
  etaMinutes: number;
  estimatedFare: number;
  bestScore: number;
  badges: string[];
  lastUpdated: string;
}

export interface TripPlanResponse {
  fromStop: Stop | null;
  toStop: Stop | null;
  sortBy: string;
  filterPreset: FilterPreset;
  totalCount: number;
  highlights: {
    best: TripOption | null;
    nearest: TripOption | null;
    cheapest: TripOption | null;
    shortest: TripOption | null;
  };
  options: TripOption[];
}
