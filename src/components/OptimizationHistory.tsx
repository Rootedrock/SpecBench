import React, { useState } from 'react';
import { BarChart3, Bookmark, Plus, Trash2, Upload } from 'lucide-react';
import type {
  ApplicationEntry,
  OptimizationHistoryEntry,
  OptimizationResult,
  SavedConfiguration,
  SystemProfile,
} from '../types/smartspec';

interface OptimizationHistoryProps {
  system: SystemProfile;
  selectedApp: ApplicationEntry;
  result: OptimizationResult;
  savedProfiles: SavedConfiguration[];
  historyEntries: OptimizationHistoryEntry[];
  onLoadSavedProfile: (saved: SavedConfiguration) => void;
  onDeleteSavedProfile: (id: string) => void;
  onAddHistoryEntry: (entry: OptimizationHistoryEntry) => void;
  onDeleteHistoryEntry: (id: string) => void;
}

export const OptimizationHistory: React.FC<OptimizationHistoryProps> = ({
  system,
  selectedApp,
  result,
  savedProfiles,
  historyEntries,
  onLoadSavedProfile,
  onDeleteSavedProfile,
  onAddHistoryEntry,
  onDeleteHistoryEntry,
}) => {
  const [metricUnit, setMetricUnit] = useState<'FPS' | 'Render Score' | 'Build Time (s)'>(
    selectedApp.kind === 'game' ? 'FPS' : 'Render Score'
  );
  const [beforeValue, setBeforeValue] = useState<string>('54');
  const [afterValue, setAfterValue] = useState<string>('82');
  const [beforeTemp, setBeforeTemp] = useState<string>('84');
  const [afterTemp, setAfterTemp] = useState<string>('74');
  const [notes, setNotes] = useState<string>('Applied SmartSpec Balanced settings + FPS cap');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const bVal = Number(beforeValue);
    const aVal = Number(afterValue);
    if (Number.isNaN(bVal) || Number.isNaN(aVal)) return;

    onAddHistoryEntry({
      id: `hist-${Date.now()}`,
      appId: selectedApp.id,
      appName: selectedApp.name,
      deviceName: system.name,
      deviceCategory: result.deviceCategoryUsed,
      profileUsed: result.profileLabel,
      metricUnit,
      beforeValue: bVal,
      afterValue: aVal,
      beforeTempC: beforeTemp ? Number(beforeTemp) : null,
      afterTempC: afterTemp ? Number(afterTemp) : null,
      notes: notes.trim(),
      recordedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Saved Profiles & Before/After Optimization History</h2>
        <p className="text-xs text-slate-400 mt-1">
          Save device-specific app profiles and record real measured FPS, render scores, or temperatures before and after applying recommendations.
        </p>
      </div>

      {/* Saved Configurations */}
      <div className="workbench-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-cyan-400" /> Saved Configuration Profiles ({savedProfiles.length})
          </h3>
        </div>

        {savedProfiles.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">
            No saved profiles yet. Open <strong className="text-slate-200">Recommended Settings</strong> and click{' '}
            <strong className="text-emerald-300">Save Configuration</strong> to store profiles in SQLite.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savedProfiles.map((sp) => (
              <div
                key={sp.id}
                className="rounded-xl bg-slate-950/75 border border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white truncate">{sp.profileName}</span>
                    <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-slate-800 text-cyan-300 shrink-0">
                      {sp.deviceCategory}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    {sp.appName} • {sp.systemName}
                  </div>
                  <div className="text-xs text-emerald-300 font-medium">{sp.estimatedMetric}</div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                  <span className="text-slate-500">{new Date(sp.createdAt).toLocaleDateString()}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onLoadSavedProfile(sp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25 cursor-pointer"
                    >
                      <Upload className="h-3 w-3" /> Load
                    </button>
                    <button
                      onClick={() => onDeleteSavedProfile(sp.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                      title="Delete saved profile"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Record Before & After Measurement */}
      <form onSubmit={handleSubmit} className="workbench-panel rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Plus className="h-4 w-4 text-violet-400" /> Record Before & After Benchmark Result ({selectedApp.name})
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
          <label className="block space-y-1">
            <span className="text-slate-400">Metric Unit</span>
            <select
              value={metricUnit}
              onChange={(e) => setMetricUnit(e.target.value as typeof metricUnit)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-100"
            >
              <option value="FPS">FPS (Higher = Better)</option>
              <option value="Render Score">Render Score</option>
              <option value="Build Time (s)">Build Time (s)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Before Value</span>
            <input
              type="number"
              step="0.1"
              required
              value={beforeValue}
              onChange={(e) => setBeforeValue(e.target.value)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">After Value</span>
            <input
              type="number"
              step="0.1"
              required
              value={afterValue}
              onChange={(e) => setAfterValue(e.target.value)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Before Temp (°C)</span>
            <input
              type="number"
              value={beforeTemp}
              onChange={(e) => setBeforeTemp(e.target.value)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">After Temp (°C)</span>
            <input
              type="number"
              value={afterTemp}
              onChange={(e) => setAfterTemp(e.target.value)}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-slate-100"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full py-2 px-3 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold cursor-pointer transition"
            >
              Log Result
            </button>
          </div>
        </div>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (e.g. Enabled DLSS Quality, lowered shadows to Medium, elevated laptop stand)..."
          className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100"
        />
      </form>

      {/* Before / After History Chart & Log */}
      <div className="workbench-panel rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-emerald-400" /> Optimization History & Delta Comparison ({historyEntries.length})
        </h3>

        {historyEntries.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            No measurements logged yet. Record a baseline and post-optimization result above to visualize your real-world gains.
          </p>
        ) : (
          <div className="space-y-3">
            {historyEntries.map((entry) => {
              const isTime = entry.metricUnit === 'Build Time (s)';
              const deltaPct =
                entry.beforeValue > 0
                  ? Math.round(
                      ((isTime ? entry.beforeValue - entry.afterValue : entry.afterValue - entry.beforeValue) /
                        entry.beforeValue) *
                        100
                    )
                  : 0;
              const maxBar = Math.max(entry.beforeValue, entry.afterValue, 1);

              return (
                <div key={entry.id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-white">{entry.appName}</span>
                      <span className="text-xs text-slate-400 ml-2">
                        ({entry.deviceName} • {entry.profileUsed})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          deltaPct >= 0
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                        }`}
                      >
                        {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`} Improvement
                      </span>
                      <button
                        onClick={() => onDeleteHistoryEntry(entry.id)}
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Delete log entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Before Optimization</span>
                        <span className="text-slate-200 font-semibold">
                          {entry.beforeValue} {entry.metricUnit}
                          {entry.beforeTempC !== null ? ` • ${entry.beforeTempC}°C` : ''}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-slate-500 rounded-full"
                          style={{ width: `${(entry.beforeValue / maxBar) * 100}%` }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>After Optimization</span>
                        <span className="text-cyan-300 font-semibold">
                          {entry.afterValue} {entry.metricUnit}
                          {entry.afterTempC !== null ? ` • ${entry.afterTempC}°C` : ''}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 rounded-full"
                          style={{ width: `${(entry.afterValue / maxBar) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {entry.notes && <p className="text-[11px] text-slate-400">{entry.notes}</p>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
