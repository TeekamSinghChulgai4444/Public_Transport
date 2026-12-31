'use client';

import { useState } from 'react';
import { Lock, Plus, Trash2 } from 'lucide-react';
import type { Stop, TransitRoute, TransportMode, UserSummary, Vehicle, VehicleStatus } from '@/types/transit';

interface OwnerViewProps {
  vehicles: Vehicle[];
  stops: Stop[];
  routes: TransitRoute[];
  user: UserSummary | null;
  onUpdate: (id: string, patch: { status?: VehicleStatus; availableSeats?: number }) => Promise<void>;
  onCreate: (payload: {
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
  }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRequireAuth: () => void;
}

export function OwnerView({ vehicles, stops, routes, user, onUpdate, onCreate, onDelete, onRequireAuth }: OwnerViewProps) {
  const isOwner = user?.role === 'OWNER';
  const [showForm, setShowForm] = useState(false);

  const activeCount = vehicles.filter((v) => v.status !== 'OFFLINE').length;
  const readyCount = vehicles.filter((v) => v.status === 'READY').length;
  const totalCap = vehicles.reduce((acc, v) => acc + (v.status === 'OFFLINE' ? 0 : v.totalSeats), 0);
  const totalFree = vehicles.reduce(
    (acc, v) => acc + (v.status === 'OFFLINE' || v.status === 'FULL' ? 0 : v.availableSeats),
    0
  );
  const avgOcc = totalCap > 0 ? Math.round(((totalCap - totalFree) / totalCap) * 100) : 0;

  async function submitNew(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await onCreate({
      code: String(fd.get('code') || ''),
      name: String(fd.get('name') || ''),
      mode: String(fd.get('mode') || 'BUS') as TransportMode,
      plateNumber: String(fd.get('plateNumber') || ''),
      driverName: String(fd.get('driverName') || ''),
      routeId: String(fd.get('routeId') || '') || undefined,
      currentStopId: String(fd.get('currentStopId') || stops[0]?.id || 'central'),
      totalSeats: Number(fd.get('totalSeats') || 36),
      availableSeats: Number(fd.get('availableSeats') || 36),
      baseFare: Number(fd.get('baseFare') || 10),
      perKmFare: Number(fd.get('perKmFare') || 3),
      note: String(fd.get('note') || 'Ready to transfer')
    });
    setShowForm(false);
    e.currentTarget.reset();
  }

  return (
    <div className="space-y-4">
      {!isOwner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="inline-flex items-center gap-2 font-medium">
            <Lock className="h-4 w-4" />
            Sign in as a <strong>Fleet Owner</strong> to add, edit, or remove vehicles.
          </span>
          <button
            onClick={onRequireAuth}
            className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
          >
            Sign in as Owner
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-500">Total Fleet</div>
          <div className="mt-1 text-3xl font-extrabold text-slate-900">{vehicles.length}</div>
          <div className="text-xs text-slate-500">{activeCount} active online</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-500">Ready to Transfer</div>
          <div className="mt-1 text-3xl font-extrabold text-emerald-700">{readyCount}</div>
          <div className="text-xs text-slate-500">Boarding right now</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-500">Seats Available</div>
          <div className="mt-1 text-3xl font-extrabold text-teal-700">{totalFree}</div>
          <div className="text-xs text-slate-500">of {totalCap} active capacity</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-slate-500">Occupancy</div>
          <div className="mt-1 text-3xl font-extrabold text-slate-900">{avgOcc}%</div>
          <div className="text-xs text-slate-500">Live fleet average</div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Fleet Management</h2>
        <button
          disabled={!isOwner}
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add Vehicle
        </button>
      </div>

      {showForm && isOwner && (
        <form onSubmit={submitNew} className="grid grid-cols-1 gap-3 rounded-2xl border border-teal-200 bg-teal-50/40 p-4 sm:grid-cols-3">
          <select name="mode" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="BUS">Bus</option>
            <option value="METRO">Metro</option>
            <option value="AUTO">Auto</option>
            <option value="TAXI">Taxi</option>
          </select>
          <input name="code" required placeholder="Code (e.g. 305-A)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
          <input name="name" required placeholder="Name (e.g. Airport Express)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
          <input name="plateNumber" required placeholder="Plate (KA-01-F-9900)" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
          <input name="driverName" required placeholder="Driver name" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
          <select name="routeId" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">Flexible (Auto / Taxi)</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          <select name="currentStopId" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
            {stops.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input name="totalSeats" type="number" min="1" defaultValue="36" required placeholder="Total seats" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
          <input name="availableSeats" type="number" min="0" defaultValue="36" required placeholder="Seats free" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
          <input name="baseFare" type="number" min="0" defaultValue="12" required placeholder="Base fare ₹" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
          <input name="perKmFare" type="number" min="0" step="0.5" defaultValue="3" required placeholder="₹ per km" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
          <button type="submit" className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800">
            Save Vehicle
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Vehicle</th>
              <th className="px-4 py-3">Driver</th>
              <th className="px-4 py-3">Stop</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Seats</th>
              <th className="px-4 py-3">Fare</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vehicles.map((v) => (
              <tr key={v.id}>
                <td className="px-4 py-3">
                  <div className="font-bold text-slate-900">{v.name}</div>
                  <div className="text-xs text-slate-500">{v.mode} • {v.plateNumber}</div>
                </td>
                <td className="px-4 py-3 text-slate-700">{v.driverName}</td>
                <td className="px-4 py-3 text-slate-700">{v.currentStopName}</td>
                <td className="px-4 py-3">
                  <select
                    disabled={!isOwner}
                    value={v.status}
                    onChange={(e) => onUpdate(v.id, { status: e.target.value as VehicleStatus })}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold disabled:opacity-60"
                  >
                    <option value="READY">READY</option>
                    <option value="EN_ROUTE">EN ROUTE</option>
                    <option value="FULL">FULL</option>
                    <option value="OFFLINE">OFFLINE</option>
                  </select>
                </td>
                <td className="px-4 py-3 font-semibold text-slate-800">{v.availableSeats} / {v.totalSeats}</td>
                <td className="px-4 py-3 text-slate-600">₹{v.baseFare} + ₹{v.perKmFare}/km</td>
                <td className="px-4 py-3">
                  <button
                    disabled={!isOwner}
                    onClick={() => onDelete(v.id)}
                    className="grid h-8 w-8 place-items-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
                    title="Delete vehicle"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
