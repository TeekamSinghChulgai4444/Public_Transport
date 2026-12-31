'use client';

import { Bus, LogOut, ShieldCheck } from 'lucide-react';
import type { UserSummary } from '@/types/transit';

export type AppTab = 'passenger' | 'driver' | 'owner';

interface NavbarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  wsConnected: boolean;
  user: UserSummary | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Navbar({ activeTab, onTabChange, wsConnected, user, onOpenAuth, onLogout }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-teal-700 text-white shadow-sm">
            <Bus className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold leading-tight tracking-tight text-slate-900">TransitPulse</div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  wsConnected ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-amber-500'
                }`}
              />
              {wsConnected ? 'WebSocket Live' : 'Connecting to Spring Boot…'}
            </div>
          </div>
        </div>

        {(user?.role === 'DRIVER' || user?.role === 'OWNER') && (
          <nav className="flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            {(
              [
                { id: 'passenger', label: 'Passenger', show: true },
                { id: 'driver', label: 'Driver', show: user.role === 'DRIVER' || user.role === 'OWNER' },
                { id: 'owner', label: 'Fleet Owner', show: user.role === 'OWNER' }
              ] as const
            )
              .filter((item) => item.show)
              .map((item) => (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                    activeTab === item.id
                      ? 'bg-white text-teal-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
          </nav>
        )}

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs sm:flex">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
                <span className="font-semibold text-slate-800">{user.fullName}</span>
                <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                  {user.role}
                </span>
              </div>
              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <button
              onClick={onOpenAuth}
              className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Sign in / Register
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
