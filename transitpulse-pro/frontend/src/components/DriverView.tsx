'use client';

import { useState } from 'react';
import { Lock } from 'lucide-react';
import type { Stop, UserSummary, Vehicle, VehicleStatus } from '@/types/transit';

interface DriverViewProps {
  vehicles: Vehicle[];
  stops: Stop[];
  user: UserSummary | null;
  onUpdate: (id: string, patch: { status?: VehicleStatus; availableSeats?: number; currentStopId?: string; note?: string }) => Promise<void>;
  onAdvance: (id: string) => Promise<void>;
  onRequireAuth: () => void;
}

export function DriverView({ vehicles, stops, user, onUpdate, onAdvance, onRequireAuth }: DriverViewProps) {
  const [selectedId, setSelectedId] = useState<string>(vehicles[0]?.id || '');
  const active = vehicles.find((v) => v.id === selectedId) || vehicles[0];
  const [noteInput, setNoteInput] = useState('');

  const canEdit = user?.role === 'DRIVER' || user?.role === 'OWNER';

  if (!active) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No vehicles available.</div>;
  }

  const pct = active.totalSeats > 0 ? Math.round((active.availableSeats / active.totalSeats) * 100) : 0;
  const availableStops =
    active.stopIds.length > 0
      ? active.stopIds.map((id) => stops.find((s) => s.id === id)).filter((s): s is Stop => Boolean(s))
      : stops;

  return (
    <div className="space-y-4">
      {!canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="inline-flex items-center gap-2 font-medium">
            <Lock className="h-4 w-4" />
            Sign in as a <strong>Driver</strong> or <strong>Owner</strong> to broadcast live status & seat counts.
          </span>
          <button
            onClick={onRequireAuth}
            className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
          >
            Sign in as Driver
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[300px_1fr]">
        <aside className="max-h-[680px] space-y-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Vehicles ({vehicles.length})
          </div>
          {vehicles.map((v) => (
            <button
              key={v.id}
              onClick={() => {
                setSelectedId(v.id);
                setNoteInput(v.note || '');
              }}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                v.id === active.id ? 'border-teal-700 bg-teal-50' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div>
                <div className="text-sm font-bold text-slate-900">{v.name}</div>
                <div className="text-xs text-slate-500">{v.driverName} • {v.currentStopName}</div>
              </div>
              <div className="text-right text-xs font-bold">
                <div className={v.status === 'READY' ? 'text-emerald-700' : v.status === 'FULL' ? 'text-red-600' : 'text-sky-700'}>
                  {v.status}
                </div>
                <div className="text-slate-500">{v.availableSeats}/{v.totalSeats}</div>
              </div>
            </button>
          ))}
        </aside>

        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{active.name} ({active.code})</h2>
              <p className="text-xs text-slate-500">{active.driverName} • {active.plateNumber} • {active.routeName}</p>
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
              {active.status.replace('_', ' ')}
            </span>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">1. Broadcast Status</h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(
                [
                  { key: 'READY', label: '✅ Ready', sub: 'Ready to transfer' },
                  { key: 'EN_ROUTE', label: '🚦 En Route', sub: 'On the move' },
                  { key: 'FULL', label: '⛔ Full', sub: 'Sets seats to 0' },
                  { key: 'OFFLINE', label: '⏸ Offline', sub: 'Hide from search' }
                ] as const
              ).map((s) => (
                <button
                  key={s.key}
                  disabled={!canEdit}
                  onClick={() => onUpdate(active.id, { status: s.key })}
                  className={`rounded-xl border-2 p-3 text-center transition disabled:opacity-50 ${
                    active.status === s.key
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-bold">{s.label}</div>
                  <div className="text-[11px] text-slate-500">{s.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">2. Seats Left</h3>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center">
              <div className="text-5xl font-extrabold text-slate-900">
                {active.availableSeats} <span className="text-xl font-semibold text-slate-500">/ {active.totalSeats}</span>
              </div>
              <div className="mx-auto my-3 h-2.5 max-w-md overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all ${
                    active.availableSeats === 0 ? 'bg-red-500' : pct < 30 ? 'bg-amber-500' : 'bg-emerald-600'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                <button disabled={!canEdit} onClick={() => onUpdate(active.id, { availableSeats: 0 })} className="rounded-xl border border-red-200 bg-white py-2 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-50">Full (0)</button>
                <button disabled={!canEdit} onClick={() => onUpdate(active.id, { availableSeats: Math.max(0, active.availableSeats - 5) })} className="rounded-xl border border-slate-300 bg-white py-2 text-sm font-bold hover:border-teal-600 disabled:opacity-50">-5</button>
                <button disabled={!canEdit} onClick={() => onUpdate(active.id, { availableSeats: Math.max(0, active.availableSeats - 1) })} className="rounded-xl border border-slate-300 bg-white py-2 text-sm font-bold hover:border-teal-600 disabled:opacity-50">-1</button>
                <button disabled={!canEdit} onClick={() => onUpdate(active.id, { availableSeats: Math.min(active.totalSeats, active.availableSeats + 1) })} className="rounded-xl border border-slate-300 bg-white py-2 text-sm font-bold hover:border-teal-600 disabled:opacity-50">+1</button>
                <button disabled={!canEdit} onClick={() => onUpdate(active.id, { availableSeats: Math.min(active.totalSeats, active.availableSeats + 5) })} className="rounded-xl border border-slate-300 bg-white py-2 text-sm font-bold hover:border-teal-600 disabled:opacity-50">+5</button>
                <button disabled={!canEdit} onClick={() => onUpdate(active.id, { availableSeats: active.totalSeats })} className="rounded-xl border border-emerald-200 bg-white py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">All Free</button>
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">3. Current Stop</h3>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                disabled={!canEdit}
                value={active.currentStopId}
                onChange={(e) => onUpdate(active.id, { currentStopId: e.target.value })}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60"
              >
                {availableStops.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.zone})</option>
                ))}
              </select>
              <button
                disabled={!canEdit}
                onClick={() => onAdvance(active.id)}
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Next Stop →
              </button>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">4. Live Note to Passengers</h3>
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                void onUpdate(active.id, { note: noteInput });
              }}
            >
              <input
                disabled={!canEdit}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={active.note || 'e.g. Boarding at Gate 2 — leaving in 3 min'}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!canEdit}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Save Note
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
