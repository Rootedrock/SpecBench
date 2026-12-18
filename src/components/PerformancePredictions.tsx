import React from 'react';
import { Activity, AlertCircle, Cpu, Database, ExternalLink, Gauge, ShieldCheck } from 'lucide-react';
import { BENCHMARK_METHODOLOGY_SOURCES } from '../data/benchmarkObservations';
import { getProfilesForDevice, runOptimizationAnalysis } from '../engine/recommendationEngine';
import type { ApplicationEntry, OptimizationResult, SystemProfile } from '../types/smartspec';

interface PerformancePredictionsProps {
  system: SystemProfile;
  selectedApp: ApplicationEntry;
  result: OptimizationResult;
}

export const PerformancePredictions: React.FC<PerformancePredictionsProps> = ({
  system,
  selectedApp,
  result,
}) => {
  const { prediction } = result;
  const profiles = getProfilesForDevice(result.deviceCategoryUsed);

  // Compare all 3 device-specific profiles side-by-side for interactive charting
  const profileComparisons = profiles.map((p) => {
    const r = runOptimizationAnalysis(system, selectedApp, p.id);
    return {
      id: p.id,
      label: p.label,
      isCurrent: p.id === result.profileId,
      value:
        r.prediction.workloadKind === 'game'
          ? r.prediction.estimatedFpsAvg ?? 0
          : r.prediction.estimatedRenderIndex ?? 0,
      min: r.prediction.estimatedFpsMin ?? 0,
      max: r.prediction.estimatedFpsMax ?? 0,
      low1: r.prediction.estimated1PercentLow ?? 0,
    };
  });

  const maxChartVal = Math.max(
    100,
    ...profileComparisons.map((c) => (prediction.workloadKind === 'game' ? c.max : 100))
  );

  const confidenceStyle =
    prediction.confidenceLevel === 'High'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : prediction.confidenceLevel === 'Medium'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/40';

  const utilItems = [
    { label: 'Expected GPU Utilization', value: prediction.expectedGpuUtilization, suffix: '%', color: 'bg-cyan-400' },
    { label: 'Expected CPU Utilization', value: prediction.expectedCpuUtilization, suffix: '%', color: 'bg-violet-400' },
    {
      label: 'Estimated System RAM Usage',
      value: Math.min(100, Math.round((prediction.estimatedRamUsageGb / Math.max(4, system.ram.totalGb ?? 8)) * 100)),
      display: `${prediction.estimatedRamUsageGb} GB / ${system.ram.totalGb ?? '?'} GB`,
      color: 'bg-emerald-400',
    },
    {
      label:
        result.gpuClassUsed === 'integrated'
          ? 'Est. Graphics Allocation (Shared System RAM)'
          : 'Estimated VRAM Requirement',
      value: Math.min(
        100,
        Math.round(
          (prediction.estimatedVramRequiredGb /
            Math.max(
              1,
              result.gpuClassUsed === 'integrated'
                ? (system.gpu.sharedGpuMemoryGb ?? Math.max(2, (system.ram.totalGb ?? 8) * 0.5))
                : (system.gpu.dedicatedVramGb ?? system.gpu.vramGb ?? 4)
            )) *
            100
        )
      ),
      display:
        result.gpuClassUsed === 'integrated'
          ? `${prediction.estimatedVramRequiredGb} GB (from ${system.gpu.sharedGpuMemoryGb ?? 'Shared'} GB Sys RAM • 0 GB Dedicated VRAM)`
          : `${prediction.estimatedVramRequiredGb} GB / ${system.gpu.dedicatedVramGb ?? system.gpu.vramGb ?? '?'} GB Dedicated`,
      color: 'bg-amber-400',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Performance Predictions — {selectedApp.name}</h2>
        <p className="text-xs text-slate-400 mt-1">
          Modeled for <span className="text-slate-200 font-medium">{result.deviceCategoryUsed.toUpperCase()}</span> ({result.gpuClassUsed.replace('_', ' ')}) •{' '}
          {selectedApp.benchmarkSourceNote}
        </p>
      </div>

      {/* Source & Confidence Banner (Section 6 & 11.H) */}
      <div className="workbench-panel rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Database className="h-4 w-4 text-cyan-400" />
              Source: <span className="text-white">{prediction.source}</span>
            </span>
            <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${confidenceStyle}`}>
              Confidence: {prediction.confidenceLevel}
              {prediction.uncertaintyPercent !== undefined ? ` (±${prediction.uncertaintyPercent}% Uncertainty)` : ''}
            </span>
          </div>
          <p className="text-xs text-slate-400">{prediction.disclaimer}</p>
          {prediction.confidenceReasons.length > 0 && (
            <ul className="text-[11px] text-slate-400 space-y-0.5 pt-1">
              {prediction.confidenceReasons.map((r, i) => (
                <li key={i}>• {r}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] text-slate-400 uppercase tracking-wider">Compatibility</div>
          <div className="text-base font-bold text-cyan-300 mt-0.5">{prediction.compatibilityStatus}</div>
        </div>
      </div>

      {/* Hero Metrics + Profile Comparison SVG Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="workbench-panel workbench-panel-emerald rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-cyan-300 uppercase tracking-wider">
              {prediction.workloadKind === 'game' ? 'Estimated FPS (Modeled)' : 'Estimated Render / Compute Index'}
            </span>
            <Gauge className="h-5 w-5 text-cyan-400" />
          </div>

          {prediction.workloadKind === 'game' ? (
            <div className="space-y-3">
              <div className="text-4xl font-extrabold text-white">
                {prediction.estimatedFpsMin}–{prediction.estimatedFpsMax}{' '}
                <span className="text-lg font-medium text-cyan-300">Est. FPS</span>
              </div>
              <div className="text-[11px] text-amber-300/90">
                ±{prediction.uncertaintyPercent ?? 14}% uncertainty range • {prediction.confidenceLevel} confidence
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800">
                <div>
                  <div className="text-slate-400">Est. Average</div>
                  <div className="text-base font-bold text-slate-100">~{prediction.estimatedFpsAvg} FPS</div>
                </div>
                <div>
                  <div className="text-slate-400">Est. 1% Low</div>
                  <div className="text-base font-bold text-amber-300">~{prediction.estimated1PercentLow} FPS</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-4xl font-extrabold text-white">
                {prediction.estimatedRenderIndex}{' '}
                <span className="text-lg font-medium text-cyan-300">/ 100</span>
              </div>
              <div className="text-sm font-semibold text-emerald-300">{prediction.renderPerformanceTier}</div>
              <div className="text-xs text-slate-400">{prediction.relativeSpeedupLabel}</div>
            </div>
          )}

          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-2 border-t border-slate-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Active profile: {result.profileLabel}
          </div>
        </div>

        {/* Interactive SVG Chart comparing the 3 profiles */}
        <div className="lg:col-span-2 workbench-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-400" />
              {prediction.workloadKind === 'game'
                ? 'Estimated FPS Across Profiles (Modeled — Not Guaranteed)'
                : 'Estimated Workload Index Across Profiles'}
            </h3>
            <span className="text-[11px] text-slate-400">
              {result.deviceCategoryUsed === 'laptop' ? 'Laptop Power Modes' : 'Desktop Performance Profiles'}
            </span>
          </div>

          <svg viewBox="0 0 600 190" className="w-full h-48 overflow-visible">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const x = 150 + t * 410;
              return (
                <g key={t}>
                  <line x1={x} y1={15} x2={x} y2={155} stroke="#1e293b" strokeDasharray="3 3" />
                  <text x={x} y={175} textAnchor="middle" fill="#64748b" fontSize="10">
                    {Math.round(t * maxChartVal)}
                  </text>
                </g>
              );
            })}

            {profileComparisons.map((item, idx) => {
              const y = 32 + idx * 45;
              const barW = Math.max(8, (item.value / maxChartVal) * 410);
              const minX = 150 + (item.min / maxChartVal) * 410;
              const maxX = 150 + (item.max / maxChartVal) * 410;
              return (
                <g key={item.id}>
                  <text x={140} y={y + 14} textAnchor="end" fill={item.isCurrent ? '#67e8f9' : '#cbd5e1'} fontSize="11" fontWeight={item.isCurrent ? '700' : '500'}>
                    {item.label}
                  </text>
                  <rect
                    x={150}
                    y={y}
                    width={410}
                    height={22}
                    rx={6}
                    fill="#0f172a"
                    stroke="#1e293b"
                  />
                  <rect
                    x={150}
                    y={y}
                    width={barW}
                    height={22}
                    rx={6}
                    fill={item.isCurrent ? '#06b6d4' : '#6366f1'}
                    opacity={item.isCurrent ? 0.92 : 0.55}
                  />
                  {prediction.workloadKind === 'game' && (
                    <>
                      <line x1={minX} y1={y + 11} x2={maxX} y2={y + 11} stroke="#f8fafc" strokeWidth="2" opacity="0.7" />
                      <circle cx={minX} cy={y + 11} r="3" fill="#f59e0b" />
                      <circle cx={maxX} cy={y + 11} r="3" fill="#34d399" />
                    </>
                  )}
                  <text x={Math.min(555, 156 + barW)} y={y + 15} fill="#f8fafc" fontSize="11" fontWeight="600">
                    {prediction.workloadKind === 'game' ? `${item.value} FPS` : `${item.value}/100`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Resource Utilization Bars */}
      <div className="workbench-panel rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Cpu className="h-4 w-4 text-cyan-400" /> Expected System Utilization & Memory Footprint
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {utilItems.map((u) => (
            <div key={u.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">{u.label}</span>
                <span className="text-white font-bold">{u.display ?? `${u.value}${u.suffix}`}</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                <div className={`h-full rounded-full ${u.color} transition-all duration-500`} style={{ width: `${u.value}%` }} />
              </div>
            </div>
          ))}
        </div>
        {prediction.compatibilityLimitations.length > 0 && (
          <div className="pt-3 border-t border-slate-800/80 flex items-start gap-2 text-xs text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Potential Limitations: </span>
              {prediction.compatibilityLimitations.join(' ')}
            </div>
          </div>
        )}
        {prediction.sharedMemoryNote && (
          <div className="pt-2 border-t border-slate-800/80 text-xs text-sky-300">
            <span className="font-semibold">iGPU Memory Note: </span>
            {prediction.sharedMemoryNote}
          </div>
        )}
      </div>

      {/* Assumed Fields Disclosure (Fix #5) */}
      {prediction.assumedFields && prediction.assumedFields.length > 0 && (
        <div className="workbench-panel workbench-panel-amber rounded-2xl p-5 space-y-2">
          <h3 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4" /> Assumed / Missing Specifications ({prediction.assumedFields.length})
          </h3>
          <p className="text-xs text-slate-400">
            Because browser telemetry could not read these hardware fields, SpecBench used conservative defaults and lowered confidence:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
            {prediction.assumedFields.map((af) => (
              <div key={af.field} className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs">
                <div className="font-semibold text-amber-200">
                  {af.field}: <span className="text-white">{af.assumedValue}</span>
                </div>
                <div className="text-slate-400 mt-0.5">{af.reason}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Traceable Empirical Benchmark Anchor (Fix #2) */}
      {prediction.matchedObservation && (
        <div className="workbench-panel rounded-2xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald-400" /> Traceable Benchmark Observation
            </h3>
            <a
              href={prediction.matchedObservation.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-cyan-300 hover:text-cyan-200 underline"
            >
              [{prediction.matchedObservation.sourceSuite}] {prediction.matchedObservation.sourceName} ({prediction.matchedObservation.benchmarkDate})
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
              <div className="text-slate-400">
                {prediction.matchedObservation.onePercentLowFps !== null
                  ? 'Measured Average / 1% Low'
                  : prediction.matchedObservation.minimumFps
                    ? 'Measured Average / Min FPS'
                    : 'Measured Average FPS'}
              </div>
              <div className="text-white font-bold mt-0.5">
                {prediction.matchedObservation.averageFps} FPS /{' '}
                {prediction.matchedObservation.onePercentLowFps !== null
                  ? `${prediction.matchedObservation.onePercentLowFps} P1`
                  : prediction.matchedObservation.minimumFps
                    ? `${prediction.matchedObservation.minimumFps} min`
                    : '1% Low N/A'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
              <div className="text-slate-400">Resolution & Preset</div>
              <div className="text-slate-200 font-semibold mt-0.5">
                {prediction.matchedObservation.resolution} • {prediction.matchedObservation.preset}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
              <div className="text-slate-400">Game & Driver Version</div>
              <div className="text-slate-200 font-semibold mt-0.5">
                {prediction.matchedObservation.gameVersion ?? 'Not specified'} / {prediction.matchedObservation.driverVersion ?? 'Not specified'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
              <div className="text-slate-400">Test Rig</div>
              <div className="text-slate-200 font-semibold mt-0.5 truncate" title={`${prediction.matchedObservation.testConfig.cpuModel} + ${prediction.matchedObservation.testConfig.gpuModel}`}>
                {prediction.matchedObservation.testConfig.gpuModel}
              </div>
            </div>
          </div>
          {prediction.matchedObservation.verificationNotes && (
            <div className="text-[11px] text-slate-400 pt-1">
              Note: {prediction.matchedObservation.verificationNotes}
            </div>
          )}
        </div>
      )}

      {/* Benchmark Methodology Sources */}
      <div className="rounded-2xl bg-slate-950/60 border border-slate-800/80 p-4 text-[11px] text-slate-400 space-y-1.5">
        <div className="font-semibold text-slate-300">Empirical Benchmark Methodology & Reference Sources:</div>
        <p className="text-[11px] text-slate-500">
          Validation checks confirm agreement against specific audited benchmark records and do not guarantee exact FPS on every PC/laptop or game patch.
        </p>
        <div className="flex flex-wrap gap-3">
          {BENCHMARK_METHODOLOGY_SOURCES.map((src) => (
            <a
              key={src.sourceName}
              href={src.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-cyan-400 hover:underline inline-flex items-center gap-1"
            >
              {src.sourceName} <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};
