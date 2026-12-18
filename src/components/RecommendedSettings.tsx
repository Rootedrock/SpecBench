import React, { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ClipboardCopy,
  Download,
  Info,
  Laptop,
  Monitor,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { getProfilesForDevice } from '../engine/recommendationEngine';
import type {
  ApplicationEntry,
  OptimizationProfileId,
  OptimizationResult,
  SettingRecommendation,
  SystemProfile,
} from '../types/smartspec';
import { HardwarePurchaseGuide } from './HardwarePurchaseGuide';
import { WhatIfSimulator } from './WhatIfSimulator';

interface RecommendedSettingsProps {
  system: SystemProfile;
  selectedApp: ApplicationEntry;
  result: OptimizationResult;
  activeProfileId: OptimizationProfileId;
  onChangeProfile: (profileId: OptimizationProfileId) => void;
  onSaveProfile: (profileName: string) => void;
}

const ImpactBadge: React.FC<{ label: string; level: string }> = ({ label, level }) => {
  const tone =
    level === 'High'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : level === 'Medium'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-slate-800 text-slate-400 border-slate-700';
  return (
    <span className={`mono-telemetry text-[10px] px-2 py-0.5 rounded border ${tone}`}>
      {label}: {level}
    </span>
  );
};

export const RecommendedSettings: React.FC<RecommendedSettingsProps> = ({
  system,
  selectedApp,
  result,
  activeProfileId,
  onChangeProfile,
  onSaveProfile,
}) => {
  const [customSaveName, setCustomSaveName] = useState('');
  const [savedToast, setSavedToast] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const profiles = getProfilesForDevice(result.deviceCategoryUsed);
  const settingsList: SettingRecommendation[] = result.gameSettings ?? result.proSettings ?? [];

  const handleSave = () => {
    const label = customSaveName.trim() || `${selectedApp.name} — ${result.profileLabel}`;
    onSaveProfile(label);
    setCustomSaveName('');
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const handleCopyActionSheet = async () => {
    const lines = [
      `# SmartSpec Optimization Sheet — ${selectedApp.name}`,
      `Device: ${system.name} (${result.deviceCategoryUsed.toUpperCase()} / ${result.gpuClassUsed})`,
      `Profile: ${result.profileLabel}`,
      `Prediction: ${
        result.prediction.workloadKind === 'game'
          ? `Estimated ${result.prediction.estimatedFpsMin}-${result.prediction.estimatedFpsMax} FPS (±${result.prediction.uncertaintyPercent ?? 14}% uncertainty, ${result.prediction.confidenceLevel} confidence)`
          : `${result.prediction.estimatedRenderIndex}/100 (${result.prediction.renderPerformanceTier})`
      }`,
      `Bottleneck: ${result.bottleneck.primaryBottleneck}`,
      '',
      '## Recommended Settings',
      ...settingsList.map((s) => `- **${s.label}**: ${s.value} — _${s.explanation}_`),
      '',
      '## Manual Checklist',
      ...result.manualApplyChecklist.map((c, idx) => `${idx + 1}. [ ] ${c}`),
      '',
      '## Recommended Hardware to Purchase (Smooth Target)',
      ...(() => {
        const recTier = result.purchaseGuide.tiers.find((t) => t.tierName === 'Recommended Smooth');
        return recTier
          ? [
              `- **Processor:** ${recTier.processor} (${recTier.processorNote})`,
              `- **RAM:** ${recTier.ram}`,
              `- **Graphics:** ${recTier.graphics} (${recTier.graphicsNote})`,
            ]
          : [];
      })(),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 2200);
    } catch {
      // ignore clipboard block
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      device: system.name,
      deviceCategory: result.deviceCategoryUsed,
      application: selectedApp.name,
      profile: result.profileLabel,
      prediction: result.prediction,
      bottleneck: result.bottleneck.primaryBottleneck,
      settings: settingsList,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartspec-${selectedApp.id}-${result.profileId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header + Action Sheet Export & Save */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] mono-telemetry text-emerald-400 font-semibold uppercase tracking-widest">
            {result.deviceCategoryUsed === 'laptop' ? (
              <>
                <Laptop className="h-3.5 w-3.5" /> Laptop Optimization Workbench
              </>
            ) : (
              <>
                <Monitor className="h-3.5 w-3.5" /> Desktop PC Optimization Workbench
              </>
            )}
          </div>
          <h2 className="text-xl font-bold text-white mt-1">
            Recommended Settings — {selectedApp.name}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCopyActionSheet}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium cursor-pointer transition"
          >
            {copiedToast ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
            {copiedToast ? 'Copied Sheet' : 'Copy Action Sheet'}
          </button>
          <button
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium cursor-pointer transition"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <input
            type="text"
            value={customSaveName}
            onChange={(e) => setCustomSaveName(e.target.value)}
            placeholder="Optional profile name..."
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          />
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer transition"
          >
            {savedToast ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
            {savedToast ? 'Saved to Profiles' : 'Save Configuration'}
          </button>
        </div>
      </div>

      {/* 3-Mode Profile Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {profiles.map((prof) => {
          const active = activeProfileId === prof.id || result.profileId === prof.id;
          return (
            <button
              key={prof.id}
              onClick={() => onChangeProfile(prof.id)}
              className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
                active
                  ? 'workbench-panel-emerald border-emerald-400'
                  : 'workbench-panel hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{prof.label}</span>
                <Sliders className={`h-4 w-4 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
              </div>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{prof.subtitle}</p>
            </button>
          );
        })}
      </div>

      {/* Live What-If Silicon Simulator */}
      <WhatIfSimulator
        system={system}
        selectedApp={selectedApp}
        profileId={result.profileId}
        baselineResult={result}
      />

      {/* System Guidance Notes */}
      {result.systemGuidance.length > 0 && (
        <div className="workbench-panel-emerald rounded-2xl p-4 space-y-1.5 text-xs text-emerald-100">
          <div className="font-semibold text-emerald-300 flex items-center gap-1.5">
            <Info className="h-4 w-4" /> Hardware & Power Guidance
          </div>
          {result.systemGuidance.map((line, i) => (
            <div key={i} className="text-slate-300">
              • {line}
            </div>
          ))}
        </div>
      )}

      {/* Recommended Settings Cards + Explanations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {settingsList.map((item) => (
          <div key={item.key} className="workbench-panel rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs font-medium text-slate-400">{item.label}</span>
                <div className="flex gap-1.5 shrink-0">
                  <ImpactBadge label="Perf" level={item.impactPerformance} />
                  <ImpactBadge label="Visual" level={item.impactVisual} />
                </div>
              </div>
              <div className="text-base font-bold text-emerald-300 mono-telemetry">{item.value}</div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed border-t border-slate-800/80 pt-2.5">
              <span className="text-slate-200 font-medium">Why: </span>
              {item.explanation}
            </p>
          </div>
        ))}
      </div>

      {/* Settings Comparison Table */}
      <div className="workbench-panel rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Settings Comparison Matrix</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Compare Baseline/Current defaults against Recommended, Maximum FPS, and Maximum Quality targets.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Setting</th>
                <th className="py-2.5 px-3 font-medium">Baseline / Current</th>
                <th className="py-2.5 px-3 font-semibold text-emerald-300">SmartSpec Recommended</th>
                <th className="py-2.5 px-3 font-medium text-amber-300">Max FPS</th>
                <th className="py-2.5 pl-3 font-medium text-sky-300">Max Quality</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {result.comparisonRows.map((row) => (
                <tr key={row.settingLabel} className="hover:bg-slate-900/50">
                  <td className="py-2.5 pr-4 font-medium text-slate-200">{row.settingLabel}</td>
                  <td className="py-2.5 px-3 text-slate-400">{row.currentOrBaseline}</td>
                  <td className="py-2.5 px-3 font-semibold text-emerald-200">{row.recommended}</td>
                  <td className="py-2.5 px-3 text-amber-200/90">{row.maxFps}</td>
                  <td className="py-2.5 pl-3 text-sky-200/90">{row.maxQuality}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Manual Apply Checklist & Hardware Safety */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="workbench-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Interactive Manual Apply Checklist</h3>
          <div className="space-y-2 text-xs text-slate-300">
            {result.manualApplyChecklist.map((step, i) => {
              const checked = Boolean(checkedSteps[i]);
              return (
                <label
                  key={i}
                  className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition ${
                    checked
                      ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200 line-through'
                      : 'bg-slate-950/60 border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setCheckedSteps((prev) => ({ ...prev, [i]: !prev[i] }))}
                    className="mt-0.5 accent-emerald-400"
                  />
                  <span>{step}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="workbench-panel-emerald rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> Hardware Safety & Transparency
          </h3>
          <ul className="space-y-2 text-xs text-slate-300">
            {result.safetyNotes.map((note, i) => (
              <li key={i} className="leading-relaxed">
                • {note}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Purchase Blueprint at the end: Exact CPU, RAM & GPU to buy */}
      <HardwarePurchaseGuide system={system} purchaseGuide={result.purchaseGuide} />
    </div>
  );
};
