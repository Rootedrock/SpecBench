import React from 'react';
import {
  Activity,
  Cpu,
  Gamepad2,
  History,
  Laptop,
  Monitor,
  Radar,
  Sliders,
  Wrench,
} from 'lucide-react';
import type { ConfidenceLevel, DeviceCategory } from '../types/smartspec';

export type NavSection =
  | 'overview'
  | 'hardware'
  | 'apps'
  | 'settings'
  | 'predictions'
  | 'bottlenecks'
  | 'history';

interface CommandDeckProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  deviceCategory: DeviceCategory | null;
  deviceName: string;
  selectedAppName: string;
  confidenceLevel: ConfidenceLevel;
  backendOnline: boolean;
}

const TABS: Array<{ id: NavSection; code: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', code: '01', label: 'Topology & Overview', icon: Radar },
  { id: 'hardware', code: '02', label: 'Hardware Probe', icon: Cpu },
  { id: 'apps', code: '03', label: 'Target Workload', icon: Gamepad2 },
  { id: 'settings', code: '04', label: 'Tuning & Simulator', icon: Sliders },
  { id: 'predictions', code: '05', label: 'Telemetry Forecast', icon: Activity },
  { id: 'bottlenecks', code: '06', label: 'Bottleneck & Upgrades', icon: Wrench },
  { id: 'history', code: '07', label: 'Profiles & Deltas', icon: History },
];

export const CommandDeck: React.FC<CommandDeckProps> = ({
  activeSection,
  onSelectSection,
  deviceCategory,
  deviceName,
  selectedAppName,
  confidenceLevel,
  backendOnline,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#05070b]/92 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Telemetry Strip */}
        <div className="py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/60">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-emerald-400 to-amber-400 p-[1.5px] shadow-md shadow-emerald-500/15">
              <div className="h-full w-full rounded-[7px] bg-[#05070b] flex items-center justify-center">
                <Radar className="h-5 w-5 text-emerald-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-white">SmartSpec</span>
                <span className="mono-telemetry text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  WORKBENCH v1.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Silicon Topology • Thermal-Power Envelope Intelligence • Zero-Fabrication Hardware Diagnostics
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] mono-telemetry">
            <div className="px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-slate-300 flex items-center gap-1.5">
              {deviceCategory === 'laptop' ? (
                <Laptop className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Monitor className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span className="max-w-[160px] truncate">{deviceName}</span>
            </div>

            <div className="px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-sky-300">
              TARGET: <span className="font-bold">{selectedAppName}</span>
            </div>

            <div
              className={`px-2.5 py-1 rounded-lg border ${
                confidenceLevel === 'High'
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                  : confidenceLevel === 'Medium'
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-300'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
              }`}
            >
              CONF: {confidenceLevel.toUpperCase()}
            </div>

            <div
              className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${
                backendOnline
                  ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-950/40 border-amber-500/30 text-amber-300'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${backendOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              {backendOnline ? 'OS AGENT ONLINE' : 'BROWSER MODE'}
            </div>
          </div>
        </div>

        {/* Numbered Mission Navigation Strip */}
        <nav className="py-2 flex items-center gap-1.5 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectSection(tab.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer border ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/45 shadow-sm shadow-emerald-500/10'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/80 border-transparent'
                }`}
              >
                <span className={`mono-telemetry text-[10px] ${active ? 'text-emerald-400' : 'text-slate-600'}`}>
                  {tab.code}
                </span>
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
