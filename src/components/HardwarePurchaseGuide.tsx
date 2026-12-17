import React from 'react';
import { CheckCircle2, Cpu, HardDrive, ShoppingBag, Sparkles, Zap } from 'lucide-react';
import type { PurchaseRecommendation, SystemProfile } from '../types/smartspec';

interface HardwarePurchaseGuideProps {
  system: SystemProfile;
  purchaseGuide: PurchaseRecommendation;
}

export const HardwarePurchaseGuide: React.FC<HardwarePurchaseGuideProps> = ({
  system,
  purchaseGuide,
}) => {
  const { currentStatus, tiers, purchasingGuidanceNote, deviceCategory, appName } = purchaseGuide;

  return (
    <div className="workbench-panel rounded-2xl p-6 space-y-5 border-emerald-500/30">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="mono-telemetry text-[11px] uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
            <ShoppingBag className="h-3.5 w-3.5" /> Hardware Purchase Blueprint ({deviceCategory === 'laptop' ? 'Laptop Spec Guide' : 'Desktop Parts Guide'})
          </div>
          <h3 className="text-lg font-bold text-white mt-0.5">
            Which Processor, RAM & Graphics Should Be Purchased for {appName}?
          </h3>
          <p className="text-xs text-slate-400 mt-1">{purchasingGuidanceNote}</p>
        </div>

        {/* Current Rig Readiness */}
        <div className="flex flex-wrap gap-2 text-[11px] shrink-0">
          {[
            { label: 'Your CPU', ok: currentStatus.processorMeetsRec, val: system.cpu.model || 'Unknown' },
            { label: 'Your RAM', ok: currentStatus.ramMeetsRec, val: system.ram.totalGb ? `${system.ram.totalGb} GB` : 'Unknown' },
            { label: 'Your GPU', ok: currentStatus.graphicsMeetsRec, val: system.gpu.model || 'Unknown' },
          ].map((item) => (
            <div
              key={item.label}
              className={`rounded-xl px-3 py-2 border ${
                item.ok
                  ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                  : 'bg-amber-950/35 border-amber-500/40 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-1 font-semibold">
                {item.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Sparkles className="h-3.5 w-3.5 text-amber-400" />}
                {item.label}: {item.ok ? 'Meets Rec' : 'Upgrade Suggested'}
              </div>
              <div className="text-[10px] text-slate-400 truncate max-w-[150px] mt-0.5" title={item.val}>
                {item.val}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3 Tiers: Minimum Playable, Recommended Smooth, Ultra / High-Refresh */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {tiers.map((tier) => {
          const isRec = tier.tierName === 'Recommended Smooth';
          return (
            <div
              key={tier.tierName}
              className={`rounded-2xl p-4 border flex flex-col justify-between gap-4 ${
                isRec
                  ? 'workbench-panel-emerald border-emerald-400/60'
                  : 'bg-slate-950/75 border-slate-800'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span
                    className={`mono-telemetry text-xs font-bold uppercase tracking-wider ${
                      tier.tierName === 'Minimum Playable'
                        ? 'text-slate-300'
                        : tier.tierName === 'Recommended Smooth'
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                    }`}
                  >
                    {tier.tierName}
                  </span>
                  {isRec && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold">
                      Best Value Target
                    </span>
                  )}
                </div>

                {/* Processor */}
                <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-3 space-y-1">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Cpu className="h-3.5 w-3.5 text-emerald-400" /> Processor (CPU)
                  </div>
                  <div className="text-xs font-bold text-white">{tier.processor}</div>
                  <div className="text-[11px] text-slate-400">{tier.processorNote}</div>
                </div>

                {/* RAM */}
                <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-3 space-y-1">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <HardDrive className="h-3.5 w-3.5 text-sky-400" /> Memory (RAM)
                  </div>
                  <div className="text-xs font-bold text-white">{tier.ram}</div>
                  <div className="text-[11px] text-slate-400">{tier.ramNote}</div>
                </div>

                {/* Graphics */}
                <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-3 space-y-1">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-amber-400" /> Graphics Card (GPU)
                  </div>
                  <div className="text-xs font-bold text-white">{tier.graphics}</div>
                  <div className="text-[11px] text-slate-400">{tier.graphicsNote}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
