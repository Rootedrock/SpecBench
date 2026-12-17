import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Laptop,
  Monitor,
  Radar,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { ApplicationEntry, OptimizationResult, SystemProfile } from '../types/smartspec';
import type { NavSection } from './CommandDeck';
import { HardwareTopology } from './HardwareTopology';

interface DeviceOverviewProps {
  system: SystemProfile;
  selectedApp: ApplicationEntry;
  result: OptimizationResult;
  scanningMode: 'none' | 'browser' | 'agent';
  agentNotes: string[];
  onRunBrowserScan: () => void;
  onRunLocalAgentScan: () => void;
  onLoadPreset: (preset: 'gaming-laptop' | 'gaming-desktop' | 'ultrabook-igpu') => void;
  onSetDeviceCategory: (category: 'desktop' | 'laptop') => void;
  onNavigate: (section: NavSection) => void;
}

export const DeviceOverview: React.FC<DeviceOverviewProps> = ({
  system,
  selectedApp,
  result,
  scanningMode,
  agentNotes,
  onRunBrowserScan,
  onRunLocalAgentScan,
  onLoadPreset,
  onSetDeviceCategory,
  onNavigate,
}) => {
  const { validation, bottleneck, prediction } = result;

  return (
    <div className="space-y-6">
      {/* Workbench Control Strip */}
      <div className="workbench-panel rounded-2xl p-5 relative overflow-hidden">
        {scanningMode !== 'none' && (
          <div className="absolute inset-0 pointer-events-none bg-emerald-500/5">
            <div className="h-24 w-full bg-gradient-to-b from-transparent via-emerald-400/20 to-transparent animate-scan" />
          </div>
        )}

        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5 relative z-10">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] mono-telemetry uppercase tracking-widest text-emerald-400">
              <Radar className="h-3.5 w-3.5" />
              Active Machine Probe • Zero-Fabrication Hardware Telemetry
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">{system.name}</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Analyzing <span className="text-emerald-300 font-semibold">{selectedApp.name}</span> ({selectedApp.category}) using{' '}
              <span className="text-amber-300 font-semibold">{result.profileLabel}</span>. Browser APIs hide CPU models,
              physical VRAM, and laptop TGP — confirm below or run the Local OS Agent.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={onRunBrowserScan}
              disabled={scanningMode !== 'none'}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${scanningMode === 'browser' ? 'animate-spin' : ''}`} />
              {scanningMode === 'browser' ? 'Scanning Browser...' : 'Browser Hardware Scan'}
            </button>

            <button
              onClick={onRunLocalAgentScan}
              disabled={scanningMode !== 'none'}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/45 font-bold text-xs transition cursor-pointer disabled:opacity-60"
            >
              <Server className={`h-4 w-4 ${scanningMode === 'agent' ? 'animate-pulse' : ''}`} />
              {scanningMode === 'agent' ? 'Probing OS...' : 'Run Local OS Agent'}
            </button>
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 mono-telemetry text-[11px]">REFERENCE RIGS:</span>
            <button
              onClick={() => onLoadPreset('gaming-laptop')}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer transition text-xs"
            >
              Gaming Laptop (RTX 4060 100W)
            </button>
            <button
              onClick={() => onLoadPreset('gaming-desktop')}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer transition text-xs"
            >
              Desktop ATX (RTX 4070 Super + 7800X3D)
            </button>
            <button
              onClick={() => onLoadPreset('ultrabook-igpu')}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer transition text-xs"
            >
              Ultrabook (Radeon 780M iGPU)
            </button>
          </div>
          <span className="mono-telemetry text-[11px] text-slate-500">
            SCAN: {new Date(system.lastScannedAt).toLocaleTimeString()}
          </span>
        </div>

        {agentNotes.length > 0 && (
          <div className="mt-3 rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 text-xs text-slate-300 space-y-1">
            {agentNotes.map((note, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>{note}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Live Hardware Topology Blueprint */}
      <HardwareTopology system={system} result={result} onNavigate={onNavigate} />

      {/* Section 11.G: Hardware Identification Validation Gate */}
      <div
        className={`rounded-2xl p-5 border ${
          validation.isReadyForHighConfidence
            ? 'workbench-panel-emerald'
            : 'workbench-panel-amber'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {validation.isReadyForHighConfidence ? (
              <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="h-6 w-6 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div>
              <h3 className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                Hardware Identification Gate
                <span className="mono-telemetry text-[11px] font-normal px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                  {prediction.confidenceLevel.toUpperCase()} CONFIDENCE • {prediction.source}
                </span>
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                {validation.isReadyForHighConfidence
                  ? 'Form factor, GPU variant, CPU tier, and memory are verified for high-confidence tuning.'
                  : `${validation.issues.length} unconfirmed hardware field(s) — verify below to avoid desktop/laptop dataset mismatches.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onSetDeviceCategory('desktop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                system.deviceCategory === 'desktop'
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400'
                  : 'bg-slate-900/80 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" /> Desktop PC
            </button>
            <button
              onClick={() => onSetDeviceCategory('laptop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                system.deviceCategory === 'laptop'
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400'
                  : 'bg-slate-900/80 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              <Laptop className="h-3.5 w-3.5" /> Laptop
            </button>
            {!validation.isReadyForHighConfidence && (
              <button
                onClick={() => onNavigate('hardware')}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
              >
                Edit Missing Specs →
              </button>
            )}
          </div>
        </div>

        {validation.issues.length > 0 && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {validation.issues.slice(0, 4).map((issue) => (
              <div
                key={issue.id}
                className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-3 flex items-start gap-2.5 text-xs"
              >
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                    issue.severity === 'critical'
                      ? 'text-rose-400'
                      : issue.severity === 'warning'
                        ? 'text-amber-400'
                        : 'text-sky-400'
                  }`}
                />
                <div>
                  <div className="font-semibold text-slate-200">{issue.title}</div>
                  <div className="text-slate-400 mt-0.5 leading-relaxed">{issue.message}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom 3 Action Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div
          onClick={() => onNavigate('predictions')}
          className="workbench-panel rounded-2xl p-5 cursor-pointer hover:border-emerald-500/50 transition"
        >
          <div className="mono-telemetry text-[11px] text-emerald-400 uppercase tracking-wider">
            {prediction.workloadKind === 'game' ? 'Modeled FPS Window' : 'Workload Capability'}
          </div>
          <div className="mt-2 text-3xl font-extrabold text-white mono-telemetry">
            {prediction.workloadKind === 'game'
              ? `${prediction.estimatedFpsMin}–${prediction.estimatedFpsMax} FPS`
              : `${prediction.estimatedRenderIndex}/100`}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {prediction.workloadKind === 'game'
              ? `Avg ~${prediction.estimatedFpsAvg} FPS • 1% Low ~${prediction.estimated1PercentLow} FPS`
              : prediction.renderPerformanceTier}
          </div>
        </div>

        <div
          onClick={() => onNavigate('bottlenecks')}
          className="workbench-panel rounded-2xl p-5 cursor-pointer hover:border-amber-500/50 transition"
        >
          <div className="mono-telemetry text-[11px] text-amber-400 uppercase tracking-wider">
            Bottleneck Diagnosis
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{bottleneck.primaryBottleneck}</div>
          <div className="mt-1 text-xs text-slate-400 line-clamp-2">{bottleneck.explanation}</div>
        </div>

        <div
          onClick={() => onNavigate('settings')}
          className="workbench-panel rounded-2xl p-5 cursor-pointer hover:border-sky-500/50 transition"
        >
          <div className="mono-telemetry text-[11px] text-sky-400 uppercase tracking-wider">
            Tuning & What-If Simulator
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{result.profileLabel}</div>
          <div className="mt-1 text-xs text-slate-400">
            Open {selectedApp.kind === 'game' ? '12 game settings' : '8 studio settings'}, TGP simulator & exportable action sheet →
          </div>
        </div>
      </div>
    </div>
  );
};
