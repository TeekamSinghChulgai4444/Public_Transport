import type {
  AuthResponse,
  FilterPreset,
  Role,
  SortOption,
  Stop,
  TransitRoute,
  TransportMode,
  TripPlanResponse,
  UserSummary,
  Vehicle,
  VehicleStatus
} from '@/types/transit';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: 'no-store'
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    }),

  register: (payload: { fullName: string; email: string; password: string; role: Role; phone?: string }) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  me: (token: string) => request<UserSummary>('/api/auth/me', {}, token),

  getStops: () => request<Stop[]>('/api/stops'),
  getRoutes: () => request<TransitRoute[]>('/api/routes'),
  getVehicles: () => request<Vehicle[]>('/api/vehicles'),

  getNearestStop: (lat: number, lng: number) =>
    request<{ stop: Stop; distanceKm: number }>(`/api/stops/nearest?lat=${lat}&lng=${lng}`),

  planTrips: (params: {
    from?: string;
    to?: string;
    lat?: number;
    lng?: number;
    sort: SortOption;
    preset?: FilterPreset;
    modes?: TransportMode[];
    onlySeats?: boolean;
    onlyReady?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params.from) q.set('from', params.from);
    if (params.to) q.set('to', params.to);
    if (params.lat !== undefined && params.lng !== undefined) {
      q.set('lat', String(params.lat));
      q.set('lng', String(params.lng));
    }
    q.set('sort', params.sort);
    if (params.preset) q.set('preset', params.preset);
    if (params.modes && params.modes.length > 0) q.set('modes', params.modes.join(','));
    if (params.onlySeats) q.set('onlySeats', 'true');
    if (params.onlyReady) q.set('onlyReady', 'true');
    return request<TripPlanResponse>(`/api/trips/plan?${q.toString()}`);
  },

  updateVehicle: (
    id: string,
    patch: {
      status?: VehicleStatus;
      availableSeats?: number;
      currentStopId?: string;
      note?: string;
    },
    token: string
  ) =>
    request<Vehicle>(
      `/api/vehicles/${id}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
      token
    ),

  advanceVehicle: (id: string, token: string) =>
    request<Vehicle>(`/api/vehicles/${id}/advance`, { method: 'POST' }, token),

  seatAction: (id: string, action: 'hold' | 'release', token: string, fromStopId?: string, toStopId?: string) =>
    request<Vehicle>(
      `/api/vehicles/${id}/seat`,
      { method: 'POST', body: JSON.stringify({ action, fromStopId, toStopId }) },
      token
    ),

  createVehicle: (
    payload: {
      code: string;
      name: string;
      mode: TransportMode;
      plateNumber: string;
      driverName: string;
      routeId?: string;
      currentStopId: string;
      totalSeats: number;
      availableSeats: number;
      baseFare: number;
      perKmFare: number;
      note?: string;
    },
    token: string
  ) =>
    request<Vehicle>(
      '/api/vehicles',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  deleteVehicle: (id: string, token: string) =>
    request<void>(`/api/vehicles/${id}`, { method: 'DELETE' }, token)
};
