'use client';

import { useCallback, useEffect, useState } from 'react';
import { AuthPanel } from '@/components/AuthPanel';
import { DriverView } from '@/components/DriverView';
import { Navbar, type AppTab } from '@/components/Navbar';
import { OwnerView } from '@/components/OwnerView';
import { PassengerView } from '@/components/PassengerView';
import { api } from '@/lib/api';
import { subscribeToVehicleUpdates } from '@/lib/ws';
import type {
  AuthResponse,
  FilterPreset,
  SortOption,
  Stop,
  TransitRoute,
  TransportMode,
  TripPlanResponse,
  UserSummary,
  Vehicle,
  VehicleStatus
} from '@/types/transit';

const TOKEN_KEY = 'transitpulse_jwt';

export default function HomePage() {
  const [tab, setTab] = useState<AppTab>('passenger');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSummary | null>(null);
  const [showAuth, setShowAuth] = useState(false);

  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<TransitRoute[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [plan, setPlan] = useState<TripPlanResponse | null>(null);

  const [fromStopId, setFromStopId] = useState('central');
  const [toStopId, setToStopId] = useState('techpark');
  const [sortBy, setSortBy] = useState<SortOption>('best');
  const [preset, setPreset] = useState<FilterPreset>(null);
  const [modes, setModes] = useState<TransportMode[]>([]);
  const [onlySeats, setOnlySeats] = useState(false);
  const [onlyReady, setOnlyReady] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  const [wsConnected, setWsConnected] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  // Restore saved JWT session
  useEffect(() => {
    const saved = window.localStorage.getItem(TOKEN_KEY);
    if (!saved) return;
    setToken(saved);
    api.me(saved)
      .then((u) => setUser(u))
      .catch(() => {
        window.localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      });
  }, []);

  const refreshTripPlan = useCallback(async () => {
    const res = await api.planTrips({
      from: fromStopId || undefined,
      to: toStopId || undefined,
      lat: userCoords?.lat,
      lng: userCoords?.lng,
      sort: sortBy,
      preset,
      modes,
      onlySeats,
      onlyReady
    });
    setPlan(res);
    setSelectedVehicleId((cur) =>
      cur && res.options.some((o) => o.vehicleId === cur) ? cur : res.options[0]?.vehicleId ?? null
    );
  }, [fromStopId, toStopId, userCoords, sortBy, preset, modes, onlySeats, onlyReady]);

  const refreshAll = useCallback(async () => {
    try {
      const [s, r, v] = await Promise.all([api.getStops(), api.getRoutes(), api.getVehicles()]);
      setStops(s);
      setRoutes(r);
      setVehicles(v);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? `${err.message} — Make sure the Spring Boot backend is running on http://localhost:8080.`
          : 'Could not reach Spring Boot backend.'
      );
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (stops.length === 0) return;
    void refreshTripPlan();
  }, [stops.length, refreshTripPlan]);

  // Real-time WebSocket subscription
  useEffect(() => {
    return subscribeToVehicleUpdates(
      () => {
        void refreshAll();
        void refreshTripPlan();
      },
      setWsConnected
    );
  }, [refreshAll, refreshTripPlan]);

  function handleAuthSuccess(auth: AuthResponse) {
    window.localStorage.setItem(TOKEN_KEY, auth.token);
    setToken(auth.token);
    setUser(auth.user);
    setShowAuth(false);
    notify(`Signed in as ${auth.user.fullName} (${auth.user.role})`);
  }

  function handleLogout() {
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setTab('passenger');
    notify('Signed out');
  }

  async function handleSeatAction(vehicleId: string, action: 'hold' | 'release') {
    if (!token) return setShowAuth(true);
    try {
      await api.seatAction(vehicleId, action, token, fromStopId, toStopId || undefined);
      notify(action === 'hold' ? 'Seat held live!' : 'Seat released');
      await refreshAll();
      await refreshTripPlan();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Seat update failed');
    }
  }

  async function handleDriverUpdate(
    id: string,
    patch: { status?: VehicleStatus; availableSeats?: number; currentStopId?: string; note?: string }
  ) {
    if (!token) return setShowAuth(true);
    try {
      await api.updateVehicle(id, patch, token);
      notify('Vehicle updated live');
      await refreshAll();
      await refreshTripPlan();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed');
    }
  }

  async function handleAdvance(id: string) {
    if (!token) return setShowAuth(true);
    try {
      const updated = await api.advanceVehicle(id, token);
      notify(`Moved to ${updated.currentStopName}`);
      await refreshAll();
      await refreshTripPlan();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not advance stop');
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar
        activeTab={tab}
        onTabChange={setTab}
        wsConnected={wsConnected}
        user={user}
        onOpenAuth={() => setShowAuth(true)}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {loadError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <strong>Backend offline:</strong> {loadError}
          </div>
        )}

        {tab === 'passenger' && (
          <PassengerView
            stops={stops}
            routes={routes}
            vehicles={vehicles}
            plan={plan}
            fromStopId={fromStopId}
            toStopId={toStopId}
            sortBy={sortBy}
            preset={preset}
            modes={modes}
            onlySeats={onlySeats}
            onlyReady={onlyReady}
            selectedVehicleId={selectedVehicleId}
            user={user}
            onFromChange={(id) => {
              setFromStopId(id);
              if (id === toStopId) setToStopId('');
            }}
            onToChange={setToStopId}
            onSwap={() => {
              if (!toStopId) return;
              const prev = fromStopId;
              setFromStopId(toStopId);
              setToStopId(prev);
            }}
            onUseGps={() => {
              if (!navigator.geolocation) return notify('GPS not supported in this browser');
              navigator.geolocation.getCurrentPosition(
                async (pos) => {
                  const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                  setUserCoords(coords);
                  try {
                    const nearest = await api.getNearestStop(coords.lat, coords.lng);
                    setFromStopId(nearest.stop.id);
                    notify(`Nearest stop: ${nearest.stop.name} (${nearest.distanceKm} km)`);
                  } catch {
                    notify('Could not find nearest stop');
                  }
                },
                () => notify('Location access denied — select Place A manually')
              );
            }}
            onPresetChange={(next) => {
              setPreset(next);
              if (next === 'ONLY_TAXI') {
                setModes(['TAXI']);
                setSortBy('nearest');
              } else if (next === 'LEAST_AMOUNT') {
                setModes([]);
                setSortBy('price');
              } else if (next === 'NEAREST_VEHICLE') {
                setModes([]);
                setSortBy('nearest');
              }
            }}
            onSortChange={(next) => {
              setPreset(null);
              setSortBy(next);
            }}
            onToggleMode={(mode) => {
              setPreset(null);
              if (mode === 'ALL') setModes([]);
              else setModes((cur) => (cur.includes(mode) ? cur.filter((x) => x !== mode) : [...cur, mode]));
            }}
            onOnlySeatsChange={setOnlySeats}
            onOnlyReadyChange={setOnlyReady}
            onSelectVehicle={setSelectedVehicleId}
            onSeatAction={handleSeatAction}
            onRequireAuth={() => setShowAuth(true)}
          />
        )}

        {tab === 'driver' && (user?.role === 'DRIVER' || user?.role === 'OWNER') && (
          <DriverView
            vehicles={vehicles}
            stops={stops}
            user={user}
            onUpdate={handleDriverUpdate}
            onAdvance={handleAdvance}
            onRequireAuth={() => setShowAuth(true)}
          />
        )}

        {tab === 'owner' && user?.role === 'OWNER' && (
          <OwnerView
            vehicles={vehicles}
            stops={stops}
            routes={routes}
            user={user}
            onUpdate={handleDriverUpdate}
            onCreate={async (payload) => {
              if (!token) return setShowAuth(true);
              try {
                await api.createVehicle(payload, token);
                notify(`Added ${payload.name}`);
                await refreshAll();
                await refreshTripPlan();
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Create failed');
              }
            }}
            onDelete={async (id) => {
              if (!token) return setShowAuth(true);
              try {
                await api.deleteVehicle(id, token);
                notify('Vehicle removed');
                await refreshAll();
                await refreshTripPlan();
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Delete failed');
              }
            }}
            onRequireAuth={() => setShowAuth(true)}
          />
        )}
      </main>

      {showAuth && <AuthPanel onClose={() => setShowAuth(false)} onSuccess={handleAuthSuccess} />}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
