'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { Stop, TransitRoute, TransportMode, TripOption, Vehicle } from '@/types/transit';

const MODE_COLORS: Record<TransportMode, string> = {
  BUS: '#0f766e',
  METRO: '#4f46e5',
  AUTO: '#d97706',
  TAXI: '#0284c7'
};

const MODE_LETTER: Record<TransportMode, string> = {
  BUS: 'B',
  METRO: 'M',
  AUTO: 'A',
  TAXI: 'T'
};

interface TransitMapProps {
  stops: Stop[];
  routes: TransitRoute[];
  vehicles: Vehicle[];
  selectedOption: TripOption | null;
  fromStopId: string;
  toStopId: string;
  onStopClick: (stopId: string, target: 'from' | 'to') => void;
  onVehicleClick: (vehicleId: string) => void;
}

export default function TransitMap({
  stops,
  routes,
  vehicles,
  selectedOption,
  fromStopId,
  toStopId,
  onStopClick,
  onVehicleClick
}: TransitMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [pickTarget, setPickTarget] = useState<'from' | 'to'>('to');

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [12.9722, 77.605],
      zoom: 12,
      zoomControl: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const stopMap = new Map(stops.map((s) => [s.id, s]));
    const originStop = stopMap.get(fromStopId) || stops[0];

    // Find nearest bus (or nearest online vehicle) to Place A
    const distKm = (aLat: number, aLng: number, bLat: number, bLng: number) => {
      const dLat = ((bLat - aLat) * Math.PI) / 180;
      const dLng = ((bLng - aLng) * Math.PI) / 180;
      const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((aLat * Math.PI) / 180) *
          Math.cos((bLat * Math.PI) / 180) *
          Math.sin(dLng / 2) ** 2;
      return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    };

    const onlineVehicles = vehicles.filter((v) => v.status !== 'OFFLINE');
    const nearestBus = originStop
      ? onlineVehicles
          .filter((v) => v.mode === 'BUS')
          .map((v) => ({ v, km: distKm(originStop.lat, originStop.lng, v.lat, v.lng) }))
          .sort((a, b) => a.km - b.km)[0]
      : undefined;
    const nearestAny = originStop
      ? onlineVehicles
          .map((v) => ({ v, km: distKm(originStop.lat, originStop.lng, v.lat, v.lng) }))
          .sort((a, b) => a.km - b.km)[0]
      : undefined;
    const focusNearest = nearestBus || nearestAny;

    // Proximity radar circle around Place A + dashed line to nearest bus
    if (originStop) {
      L.circle([originStop.lat, originStop.lng], {
        radius: 1500,
        color: '#0f766e',
        weight: 1.5,
        dashArray: '6 6',
        fillColor: '#0f766e',
        fillOpacity: 0.06
      }).addTo(group);

      if (focusNearest) {
        L.polyline(
          [
            [originStop.lat, originStop.lng],
            [focusNearest.v.lat, focusNearest.v.lng]
          ],
          {
            color: '#ea580c',
            weight: 3.5,
            dashArray: '6 6'
          }
        ).addTo(group);
      }
    }

    // Route polylines
    for (const r of routes) {
      const coords: L.LatLngExpression[] = r.stopIds
        .map((id) => stopMap.get(id))
        .filter((s): s is Stop => Boolean(s))
        .map((s) => [s.lat, s.lng]);
      if (coords.length >= 2) {
        L.polyline(coords, {
          color: r.color,
          weight: r.mode === 'METRO' ? 4 : 3,
          opacity: 0.35,
          dashArray: r.mode === 'METRO' ? '8 6' : undefined
        }).addTo(group);
      }
    }

    // Highlight active trip segment
    if (selectedOption && selectedOption.routeStopsSegment.length >= 2) {
      const coords: L.LatLngExpression[] = selectedOption.routeStopsSegment
        .map((id) => stopMap.get(id))
        .filter((s): s is Stop => Boolean(s))
        .map((s) => [s.lat, s.lng]);
      L.polyline(coords, {
        color: '#ffffff',
        weight: 9,
        opacity: 0.9
      }).addTo(group);
      L.polyline(coords, {
        color: MODE_COLORS[selectedOption.mode],
        weight: 5,
        dashArray: '10 8'
      }).addTo(group);
    }

    // Stop pins
    for (const s of stops) {
      const isFrom = s.id === fromStopId;
      const isTo = s.id === toStopId;
      const bg = isFrom ? '#059669' : isTo ? '#e11d48' : '#ffffff';
      const border = isFrom || isTo ? '#ffffff' : '#334155';
      const text = isFrom ? 'A' : isTo ? 'B' : '';

      const icon = L.divIcon({
        className: '',
        html: `<div style="width:${isFrom || isTo ? 26 : 16}px;height:${isFrom || isTo ? 26 : 16}px;border-radius:999px;background:${bg};border:2.5px solid ${border};display:grid;place-items:center;color:#fff;font-weight:800;font-size:11px;box-shadow:0 2px 6px rgba(0,0,0,0.22);">${text}</div>`,
        iconSize: isFrom || isTo ? [26, 26] : [16, 16],
        iconAnchor: isFrom || isTo ? [13, 13] : [8, 8]
      });

      const marker = L.marker([s.lat, s.lng], { icon }).addTo(group);
      marker.bindTooltip(`${s.name} (${s.zone})`, { direction: 'top', offset: [0, -10] });
      marker.on('click', () => {
        onStopClick(s.id, pickTarget);
        if (pickTarget === 'from') setPickTarget('to');
      });
    }

    // Live vehicles
    for (const v of vehicles) {
      if (v.status === 'OFFLINE') continue;
      const isFull = v.status === 'FULL' || v.availableSeats === 0;
      const isReady = v.status === 'READY';
      const isNearest = focusNearest?.v.id === v.id;
      const color = isFull ? '#dc2626' : MODE_COLORS[v.mode];
      const badge = isFull ? 'FULL' : String(v.availableSeats);

      const icon = L.divIcon({
        className: '',
        html: `
          <div class="tp-marker-wrap" style="width:28px;height:28px;">
            ${isNearest ? '<div style="position:absolute;top:-24px;left:50%;transform:translateX(-50%);background:#ea580c;color:#fff;font-size:9px;font-weight:800;padding:1px 6px;border-radius:999px;white-space:nowrap;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.22);">★ NEAREST</div>' : ''}
            ${isReady ? '<div class="tp-pulse-ring"></div>' : ''}
            <div style="width:24px;height:24px;border-radius:999px;background:${color};border:2px solid ${isNearest ? '#fdba74' : '#fff'};display:grid;place-items:center;color:#fff;font-weight:800;font-size:10px;box-shadow:0 2px 8px rgba(0,0,0,0.28);z-index:2;">
              ${MODE_LETTER[v.mode]}
            </div>
            <div class="tp-marker-badge ${isFull ? 'full' : ''}">${badge}</div>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const marker = L.marker([v.lat, v.lng], { icon }).addTo(group);
      marker.bindTooltip(
        `${v.name} • ${v.status.replace('_', ' ')} • ${v.availableSeats}/${v.totalSeats} seats`,
        { direction: 'top', offset: [0, -12] }
      );
      marker.on('click', () => onVehicleClick(v.id));
    }
  }, [stops, routes, vehicles, selectedOption, fromStopId, toStopId, pickTarget, onStopClick, onVehicleClick]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-[76px]">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">OpenStreetMap Live View</h3>
          <p className="text-xs text-slate-500">
            Click a stop to set <strong>{pickTarget === 'from' ? 'Place A' : 'Place B'}</strong> • badge = seats free
          </p>
        </div>
        <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
          <button
            onClick={() => setPickTarget('from')}
            className={`rounded-md px-2.5 py-1 ${pickTarget === 'from' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}`}
          >
            Pick A
          </button>
          <button
            onClick={() => setPickTarget('to')}
            className={`rounded-md px-2.5 py-1 ${pickTarget === 'to' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}`}
          >
            Pick B
          </button>
        </div>
      </div>

      <div ref={mapContainerRef} className="h-[460px] w-full bg-slate-100 lg:h-[540px]" />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2 text-[11px] font-medium text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-teal-700" /> Bus</span>
          <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-indigo-600" /> Metro</span>
          <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-amber-600" /> Auto</span>
          <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-sky-600" /> Taxi</span>
        </div>
        <span className="text-emerald-700">Pulsing ring = Ready to Transfer</span>
      </div>
    </div>
  );
}
