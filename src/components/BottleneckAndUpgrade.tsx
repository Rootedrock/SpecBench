import React from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Cpu, Wrench } from 'lucide-react';
import type { ApplicationEntry, OptimizationResult, SystemProfile } from '../types/smartspec';
import { HardwarePurchaseGuide } from './HardwarePurchaseGuide';

interface BottleneckAndUpgradeProps {
  system: SystemProfile;
  selectedApp: ApplicationEntry;
  result: OptimizationResult;
}

export const BottleneckAndUpgrade: React.FC<BottleneckAndUpgradeProps> = ({
  system,
  selectedApp,
  result,
}) => {
  const { bottleneck, upgradeSuggestions, deviceCategoryUsed } = result;

  const scores = [
    { label: 'CPU Headroom', val: bottleneck.componentScores.cpu },
    { label: 'GPU Headroom', val: bottleneck.componentScores.gpu },
    { label: 'VRAM Buffer', val: bottleneck.componentScores.vram },
    { label: 'System RAM', val: bottleneck.componentScores.ram },
    { label: 'Storage I/O', val: bottleneck.componentScores.storage },
    { label: 'Thermal Margin', val: bottleneck.componentScores.thermal },
    { label: 'Power Delivery', val: bottleneck.componentScores.power },
  ];

  const isBalanced = bottleneck.primaryBottleneck === 'Balanced';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Bottleneck Analysis & Device Upgrade Advisor</h2>
        <p className="text-xs text-slate-400 mt-1">
          Subsystem headroom for <span className="text-slate-200 font-medium">{selectedApp.name}</span> on your{' '}
          <span className="text-cyan-300 font-medium">{deviceCategoryUsed === 'laptop' ? 'Laptop' : 'Desktop PC'}</span>.
        </p>
      </div>

      {/* Primary & Secondary Diagnosis */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div
          className={`rounded-2xl p-6 border flex flex-col justify-between space-y-4 ${
            isBalanced
              ? 'bg-emerald-950/20 border-emerald-500/35'
              : 'bg-amber-950/20 border-amber-500/35'
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider font-semibold text-slate-300">
                Primary Diagnosis
              </span>
              {isBalanced ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-400" />
              )}
            </div>
            <div className="text-2xl font-bold text-white">{bottleneck.primaryBottleneck}</div>
            {bottleneck.secondaryBottleneck && (
              <div className="text-xs text-amber-200">
                Secondary constraint: <span className="font-semibold">{bottleneck.secondaryBottleneck}</span>
              </div>
            )}
            <p className="text-xs text-slate-300 leading-relaxed pt-1">{bottleneck.explanation}</p>
          </div>

          <div className="pt-3 border-t border-slate-800/70 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Constraint Severity</span>
              <span className="font-bold text-white">{bottleneck.severityScore} / 100</span>
            </div>
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  bottleneck.severityScore < 35
                    ? 'bg-emerald-400'
                    : bottleneck.severityScore < 65
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                }`}
                style={{ width: `${bottleneck.severityScore}%` }}
              />
            </div>
          </div>
        </div>

        {/* Subsystem Headroom Chart */}
        <div className="lg:col-span-2 workbench-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="h-4 w-4 text-cyan-400" /> Subsystem Headroom Breakdown (Higher = Less Constrained)
            </h3>
            <span className="text-[11px] text-slate-400">0–100 Index</span>
          </div>

          <div className="space-y-3">
            {scores.map((s) => {
              const barColor =
                s.val >= 72 ? 'bg-emerald-400' : s.val >= 50 ? 'bg-cyan-400' : s.val >= 35 ? 'bg-amber-400' : 'bg-rose-500';
              return (
                <div key={s.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <span className="col-span-4 sm:col-span-3 text-slate-300 font-medium">{s.label}</span>
                  <div className="col-span-6 sm:col-span-8 h-2.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor} transition-all duration-500`} style={{ width: `${s.val}%` }} />
                  </div>
                  <span className="col-span-2 sm:col-span-1 text-right font-bold text-slate-200">{s.val}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mitigation Actions */}
      <div className="workbench-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-white">Immediate Software & Tuning Mitigations</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {bottleneck.mitigationSteps.map((step, i) => (
            <div key={i} className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-slate-300">
              • {step}
            </div>
          ))}
        </div>
      </div>

      {/* Device Upgrade Advisor (Desktop vs Laptop aware) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Wrench className="h-4 w-4 text-violet-400" />
            Device Upgrade Advisor ({deviceCategoryUsed === 'laptop' ? 'Laptop Realistic Upgrades' : 'Desktop Upgrade Path'})
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {upgradeSuggestions.map((u, idx) => {
            const pTone =
              u.priority === 'Critical'
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                : u.priority === 'High'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                  : u.priority === 'Medium'
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
            return (
              <div key={idx} className="workbench-panel rounded-2xl p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold text-white">{u.component}</div>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${pTone}`}>
                    {u.priority} Priority
                  </span>
                </div>
                <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1">
                  <ArrowUpRight className="h-3.5 w-3.5" /> Expected Impact: {u.estimatedGain}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{u.reason}</p>
                {u.cautionNote && (
                  <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/20 rounded-lg p-2">
                    Note: {u.cautionNote}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <HardwarePurchaseGuide system={system} purchaseGuide={result.purchaseGuide} />
    </div>
  );
};
