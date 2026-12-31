'use client';

import dynamic from 'next/dynamic';
import { ArrowLeftRight, Car, IndianRupee, MapPin, Navigation } from 'lucide-react';
import type {
  FilterPreset,
  SortOption,
  Stop,
  TransitRoute,
  TransportMode,
  TripPlanResponse,
  UserSummary,
  Vehicle
} from '@/types/transit';

const TransitMap = dynamic(() => import('./TransitMap'), {
  ssr: false,
  loading: () => (
    <div className="grid h-[500px] place-items-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
      Loading OpenStreetMap…
    </div>
  )
});

const MODE_BADGE: Record<TransportMode, { emoji: string; cls: string }> = {
  BUS: { emoji: '🚌', cls: 'bg-teal-700' },
  METRO: { emoji: '🚇', cls: 'bg-indigo-600' },
  AUTO: { emoji: '🛺', cls: 'bg-amber-600' },
  TAXI: { emoji: '🚕', cls: 'bg-sky-600' }
};

interface PassengerViewProps {
  stops: Stop[];
  routes: TransitRoute[];
  vehicles: Vehicle[];
  plan: TripPlanResponse | null;
  fromStopId: string;
  toStopId: string;
  sortBy: SortOption;
  preset: FilterPreset;
  modes: TransportMode[];
  onlySeats: boolean;
  onlyReady: boolean;
  selectedVehicleId: string | null;
  user: UserSummary | null;
  onFromChange: (id: string) => void;
  onToChange: (id: string) => void;
  onSwap: () => void;
  onUseGps: () => void;
  onPresetChange: (preset: FilterPreset) => void;
  onSortChange: (sort: SortOption) => void;
  onToggleMode: (mode: TransportMode | 'ALL') => void;
  onOnlySeatsChange: (val: boolean) => void;
  onOnlyReadyChange: (val: boolean) => void;
  onSelectVehicle: (id: string) => void;
  onSeatAction: (vehicleId: string, action: 'hold' | 'release') => void;
  onRequireAuth: () => void;
}

export function PassengerView(props: PassengerViewProps) {
  const {
    stops,
    routes,
    vehicles,
    plan,
    fromStopId,
    toStopId,
    sortBy,
    preset,
    modes,
    onlySeats,
    onlyReady,
    selectedVehicleId,
    user
  } = props;

  const selectedOption = plan?.options.find((o) => o.vehicleId === selectedVehicleId) || null;
  const hasDest = Boolean(toStopId && toStopId !== fromStopId);

  return (
    <div className="space-y-4">
      {/* Trip Search + 3 Quick Filter Modes */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_auto_1fr_auto]">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Place A (From / Pickup)
            </label>
            <select
              value={fromStopId}
              onChange={(e) => props.onFromChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-teal-600 focus:outline-none"
            >
              {stops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.zone}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={props.onSwap}
            title="Swap Place A and B"
            className="grid h-10 w-10 place-items-center justify-self-center rounded-xl border border-slate-200 text-slate-600 hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Place B (Destination)
            </label>
            <select
              value={toStopId}
              onChange={(e) => props.onToChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-teal-600 focus:outline-none"
            >
              <option value="">All nearby (browse nearest vehicles)</option>
              {stops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.zone}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={props.onUseGps}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:border-teal-600 hover:bg-teal-50 hover:text-teal-800"
          >
            <Navigation className="h-4 w-4" />
            Use GPS
          </button>
        </div>

        {/* 3 Prominent Filter Mode Presets */}
        <div className="mt-3.5 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3.5 md:grid-cols-3">
          {(
            [
              {
                key: 'ONLY_TAXI',
                icon: <Car className="h-4 w-4" />,
                title: 'Only Taxi',
                desc: 'Show only taxis & cabs (nearest first)'
              },
              {
                key: 'LEAST_AMOUNT',
                icon: <IndianRupee className="h-4 w-4" />,
                title: 'Least Amount (Any Vehicle)',
                desc: 'Cheapest across bus, metro, auto & taxi'
              },
              {
                key: 'NEAREST_VEHICLE',
                icon: <MapPin className="h-4 w-4" />,
                title: 'Nearest Vehicle',
                desc: 'Closest vehicle to you right now'
              }
            ] as const
          ).map((item) => {
            const active = preset === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => props.onPresetChange(active ? null : item.key)}
                className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                  active
                    ? 'border-teal-700 bg-teal-50 ring-1 ring-teal-700'
                    : 'border-slate-200 bg-slate-50 hover:border-teal-500 hover:bg-white'
                }`}
              >
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                    active ? 'bg-teal-700 text-white' : 'border border-slate-200 bg-white text-teal-700'
                  }`}
                >
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{item.title}</span>
                  <span className="block truncate text-xs text-slate-500">{item.desc}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.08fr_0.92fr]">
        {/* Results Column */}
        <div className="space-y-3">
          {/* Highlights Strip */}
          {plan?.highlights && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { k: 'best', label: 'Best', item: plan.highlights.best, meta: (x: NonNullable<typeof plan.highlights.best>) => `${x.bestScore}/100 • ₹${x.estimatedFare}` },
                  { k: 'nearest', label: 'Nearest', item: plan.highlights.nearest, meta: (x: NonNullable<typeof plan.highlights.nearest>) => `${x.pickupDistanceKm} km away` },
                  { k: 'price', label: 'Cheapest', item: plan.highlights.cheapest, meta: (x: NonNullable<typeof plan.highlights.cheapest>) => `₹${x.estimatedFare} • ${x.etaMinutes}m` },
                  { k: 'distance', label: 'Shortest', item: plan.highlights.shortest, meta: (x: NonNullable<typeof plan.highlights.shortest>) => `${x.totalDistanceKm} km total` }
                ] as const
              ).map((c) => (
                <button
                  key={c.k}
                  onClick={() => props.onSortChange(c.k)}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    sortBy === c.k && !preset
                      ? 'border-teal-700 bg-teal-50 ring-1 ring-teal-700'
                      : 'border-slate-200 bg-white hover:border-teal-400'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{c.label}</div>
                  <div className="truncate text-sm font-bold text-slate-900">{c.item?.name ?? '—'}</div>
                  <div className="text-xs text-slate-500">{c.item ? c.meta(c.item) : 'No match'}</div>
                </button>
              ))}
            </div>
          )}

          {/* Sort & Filter Controls */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { key: 'best', label: '★ Best' },
                    { key: 'nearest', label: 'Nearest' },
                    { key: 'price', label: 'Lowest ₹' },
                    { key: 'distance', label: 'Lowest km' }
                  ] as const
                ).map((s) => (
                  <button
                    key={s.key}
                    onClick={() => props.onSortChange(s.key)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      sortBy === s.key ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <span className="text-xs font-semibold text-slate-500">{plan?.totalCount ?? 0} live options</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => props.onToggleMode('ALL')}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    modes.length === 0
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  All
                </button>
                {(['BUS', 'METRO', 'AUTO', 'TAXI'] as TransportMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => props.onToggleMode(m)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      modes.includes(m)
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {MODE_BADGE[m].emoji} {m}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={onlySeats}
                    onChange={(e) => props.onOnlySeatsChange(e.target.checked)}
                    className="accent-teal-700"
                  />
                  Seats free
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={onlyReady}
                    onChange={(e) => props.onOnlyReadyChange(e.target.checked)}
                    className="accent-teal-700"
                  />
                  Ready now
                </label>
              </div>
            </div>
          </div>

          {/* Vehicle Cards */}
          <div className="space-y-2.5">
            {plan && plan.options.length > 0 ? (
              plan.options.map((opt) => {
                const isSelected = opt.vehicleId === selectedVehicleId;
                const pct = opt.totalSeats > 0 ? Math.round((opt.availableSeats / opt.totalSeats) * 100) : 0;
                const statusStyles =
                  opt.status === 'READY'
                    ? 'bg-emerald-50 text-emerald-700'
                    : opt.status === 'EN_ROUTE'
                      ? 'bg-sky-50 text-sky-700'
                      : 'bg-red-50 text-red-700';

                return (
                  <article
                    key={opt.vehicleId}
                    onClick={() => props.onSelectVehicle(opt.vehicleId)}
                    className={`cursor-pointer rounded-2xl border bg-white p-4 shadow-sm transition ${
                      isSelected
                        ? 'border-teal-700 ring-2 ring-teal-700/20'
                        : 'border-slate-200 hover:border-slate-300'
                    } ${opt.availableSeats === 0 ? 'opacity-75' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg text-white ${MODE_BADGE[opt.mode].cls}`}>
                          {MODE_BADGE[opt.mode].emoji}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900">{opt.name}</span>
                            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                              {opt.code}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500">
                            Driver: <strong className="text-slate-700">{opt.driverName}</strong> • At {opt.currentStopName}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-extrabold text-slate-900">₹{opt.estimatedFare}</div>
                        <div className="text-xs font-semibold text-teal-700">
                          {opt.etaMinutes} min {hasDest ? 'total' : 'away'}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${statusStyles}`}>
                        {opt.status === 'READY' ? '● Ready to Transfer' : opt.status.replace('_', ' ')}
                      </span>
                      {opt.badges.map((b) => (
                        <span key={b} className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                          {b}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">Nearest</div>
                        <div className="text-sm font-bold text-slate-800">{opt.pickupDistanceKm} km</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">Trip</div>
                        <div className="text-sm font-bold text-slate-800">{opt.tripDistanceKm} km</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">Total</div>
                        <div className="text-sm font-bold text-slate-800">{opt.totalDistanceKm} km</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">Score</div>
                        <div className="text-sm font-bold text-slate-800">{opt.bestScore}/100</div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex-1">
                        <div className="mb-1 flex justify-between text-xs font-semibold">
                          <span
                            className={
                              opt.seatLevel === 'full'
                                ? 'text-red-600'
                                : opt.seatLevel === 'low'
                                  ? 'text-amber-600'
                                  : 'text-emerald-700'
                            }
                          >
                            {opt.availableSeats} / {opt.totalSeats} seats left
                          </span>
                          <span className="text-slate-500">{pct}% free</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all ${
                              opt.seatLevel === 'full'
                                ? 'bg-red-500'
                                : opt.seatLevel === 'low'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {opt.heldSeats > 0 && (
                          <button
                            onClick={() => (user ? props.onSeatAction(opt.vehicleId, 'release') : props.onRequireAuth())}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Release
                          </button>
                        )}
                        <button
                          disabled={opt.availableSeats === 0}
                          onClick={() => (user ? props.onSeatAction(opt.vehicleId, 'hold') : props.onRequireAuth())}
                          className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:bg-slate-300"
                        >
                          {opt.availableSeats === 0 ? 'Full' : 'Hold Seat'}
                        </button>
                      </div>
                    </div>

                    {opt.note && (
                      <div className="mt-2.5 rounded-r-lg border-l-3 border-teal-700 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                        “{opt.note}”
                      </div>
                    )}
                  </article>
                );
              })
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No matching vehicles found. Try clearing a filter or selecting a different route.
              </div>
            )}
          </div>
        </div>

        {/* Live Map Column */}
        <TransitMap
          stops={stops}
          routes={routes}
          vehicles={vehicles}
          selectedOption={selectedOption}
          fromStopId={fromStopId}
          toStopId={toStopId}
          onStopClick={(sid, target) => {
            if (target === 'from') props.onFromChange(sid);
            else props.onToChange(sid === fromStopId ? '' : sid);
          }}
          onVehicleClick={props.onSelectVehicle}
        />
      </div>
    </div>
  );
}
