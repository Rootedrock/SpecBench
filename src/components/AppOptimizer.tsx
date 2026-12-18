import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Plus,
  Search,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { APP_CATEGORIES, type CustomWorkloadOptions } from '../data/applications';
import type { AppCategory, ApplicationEntry, OptimizationResult } from '../types/smartspec';
import type { NavSection } from './CommandDeck';

interface AppOptimizerProps {
  applications: ApplicationEntry[];
  selectedApp: ApplicationEntry;
  result: OptimizationResult;
  onSelectApp: (app: ApplicationEntry) => void;
  onCreateCustomApp: (
    name: string,
    category: AppCategory,
    demandTier: 'light' | 'moderate' | 'heavy' | 'extreme',
    options?: CustomWorkloadOptions
  ) => void;
  onNavigate: (section: NavSection) => void;
}

type SpecTierFilter = 'all' | 'low' | 'mid' | 'high';

function classifySpecTier(app: ApplicationEntry): { id: 'low' | 'mid' | 'high'; label: string; style: string } {
  const g = app.requirements.recommendedGpuScore1080p;
  if (g <= 46) {
    return { id: 'low', label: 'Low-End / iGPU Friendly', style: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };
  }
  if (g <= 92) {
    return { id: 'mid', label: 'Mid-Range', style: 'bg-sky-500/15 text-sky-300 border-sky-500/30' };
  }
  return { id: 'high', label: 'High-End / Demanding', style: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
}

function gpuTierHint(score: number): string {
  if (score <= 16) return 'Integrated / Entry';
  if (score <= 40) return 'GTX 1050 Ti / iGPU';
  if (score <= 65) return 'GTX 1650 / RTX 3050';
  if (score <= 95) return 'RTX 3060 / RX 6600';
  if (score <= 118) return 'RTX 4060 / RX 7700';
  return 'RTX 4070+ / RX 7800 XT+';
}

export const AppOptimizer: React.FC<AppOptimizerProps> = ({
  applications,
  selectedApp,
  result,
  onSelectApp,
  onCreateCustomApp,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<AppCategory | 'All'>('All');
  const [tierFilter, setTierFilter] = useState<SpecTierFilter>('all');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<AppCategory>('AAA Games');
  const [customTier, setCustomTier] = useState<'light' | 'moderate' | 'heavy' | 'extreme'>('moderate');
  const [gpuRenderHeavy, setGpuRenderHeavy] = useState<number>(65);
  const [cpuCompileHeavy, setCpuCompileHeavy] = useState<number>(35);
  const [requiresCuda, setRequiresCuda] = useState(false);
  const [prefersNvme, setPrefersNvme] = useState(true);
  const [customMemoryGb, setCustomMemoryGb] = useState<string>('');
  const [customVramGb, setCustomVramGb] = useState<string>('');

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((a) => {
      const catMatch = activeCategory === 'All' || a.category === activeCategory;
      const tier = classifySpecTier(a).id;
      const tierMatch = tierFilter === 'all' || tier === tierFilter;
      const textMatch =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.developer.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q);
      return catMatch && tierMatch && textMatch;
    });
  }, [applications, query, activeCategory, tierFilter]);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    onCreateCustomApp(customName.trim(), customCategory, customTier, {
      gpuRenderHeavy,
      cpuCompileHeavy,
      requiresCuda,
      prefersNvme,
      memoryGb: customMemoryGb ? Number(customMemoryGb) : undefined,
      vramGb: customVramGb ? Number(customVramGb) : undefined,
    });
    setCustomName('');
    setCustomMemoryGb('');
    setCustomVramGb('');
    setShowCustomForm(false);
  };

  const { prediction } = result;
  const gamesCount = applications.filter((a) => a.kind === 'game').length;
  const proCount = applications.filter((a) => a.kind === 'pro').length;

  return (
    <div className="space-y-6">
      {/* Header + Custom App Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">
            Target Workload Database ({gamesCount} Games • {proCount} Studio Apps)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Browse every tier from low-end integrated laptops to ultra ray-traced AAA titles, or enter any custom application.
          </p>
        </div>
        <button
          onClick={() => setShowCustomForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-semibold cursor-pointer transition self-start"
        >
          <Plus className="h-4 w-4" /> Custom Game / App
        </button>
      </div>

      {/* Custom App Builder */}
      {showCustomForm && (
        <form onSubmit={handleAddCustom} className="workbench-panel workbench-panel-emerald rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Add Custom Game or Application</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <label className="block space-y-1 md:col-span-2">
              <span className="text-slate-400">Application / Game Name</span>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Any indie game, emulator, CAD tool, or local AI app"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Category</span>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as AppCategory)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                {APP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Workload Demand Tier</span>
              <select
                value={customTier}
                onChange={(e) => setCustomTier(e.target.value as 'light' | 'moderate' | 'heavy' | 'extreme')}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                <option value="light">Light (Low-End / iGPU)</option>
                <option value="moderate">Moderate (Mid-Range 1080p)</option>
                <option value="heavy">Heavy (High-End AAA / 4K)</option>
                <option value="extreme">Extreme (Path RT / 3D / LLMs)</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-800/80">
            <label className="block space-y-1">
              <span className="text-slate-400">Target RAM Usage (GB)</span>
              <input
                type="number"
                min={2}
                max={256}
                value={customMemoryGb}
                onChange={(e) => setCustomMemoryGb(e.target.value)}
                placeholder="Auto from tier"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Target VRAM Usage (GB)</span>
              <input
                type="number"
                min={0}
                max={96}
                value={customVramGb}
                onChange={(e) => setCustomVramGb(e.target.value)}
                placeholder="Auto from tier"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="text-slate-400">GPU Render Weight ({gpuRenderHeavy}%)</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={gpuRenderHeavy}
                  onChange={(e) => setGpuRenderHeavy(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">CPU Compile / Multi-Thread Weight ({cpuCompileHeavy}%)</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={cpuCompileHeavy}
                  onChange={(e) => setCpuCompileHeavy(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={requiresCuda} onChange={(e) => setRequiresCuda(e.target.checked)} />
                  CUDA / GPU Compute Required
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={prefersNvme} onChange={(e) => setPrefersNvme(e.target.checked)} />
                  Fast NVMe Streaming
                </label>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Analyze Custom App
            </button>
          </div>
        </form>
      )}

      {/* Search, Tier Filter & Category Filter */}
      <div className="workbench-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any game or app (e.g. GTA, Valorant, Wukong, Tarkov, Elden Ring, Stardew, Blender)..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 items-center">
            {([
              ['all', 'All Spec Tiers'],
              ['low', 'Low-End / iGPU'],
              ['mid', 'Mid-Range'],
              ['high', 'High-End / Ultra'],
            ] as const).map(([tid, label]) => (
              <button
                key={tid}
                onClick={() => setTierFilter(tid)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                  tierFilter === tid
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setActiveCategory('All')}
            className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition ${
              activeCategory === 'All'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            All ({applications.length})
          </button>
          {APP_CATEGORIES.map((cat) => {
            const count = applications.filter((a) => a.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition ${
                  activeCategory === cat
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Hardware Compatibility Checker & Min vs Recommended Spec Breakdown */}
      <div className="workbench-panel workbench-panel-amber rounded-2xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 uppercase tracking-wider mono-telemetry">
            <Sparkles className="h-3.5 w-3.5" /> Compatibility & Spec Target — {selectedApp.name}
          </div>
          <div className="flex items-center gap-3">
            {prediction.compatibilityStatus === 'Below Minimum' ? (
              <XCircle className="h-6 w-6 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2
                className={`h-6 w-6 shrink-0 ${
                  prediction.compatibilityStatus === 'Optimal'
                    ? 'text-emerald-400'
                    : prediction.compatibilityStatus === 'Playable / Capable'
                      ? 'text-sky-400'
                      : 'text-amber-400'
                }`}
              />
            )}
            <span className="text-lg font-bold text-white">{prediction.compatibilityStatus}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded border ${classifySpecTier(selectedApp).style}`}>
              {classifySpecTier(selectedApp).label}
            </span>
          </div>
          <p className="text-xs text-slate-300">{selectedApp.description}</p>
          {prediction.compatibilityLimitations.length > 0 ? (
            <ul className="space-y-1 text-xs text-amber-300 list-disc list-inside">
              {prediction.compatibilityLimitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-emerald-300">
              All minimum and recommended memory, compute, and graphics thresholds satisfied.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2.5 shrink-0 min-w-[300px]">
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 space-y-1">
              <div className="mono-telemetry text-slate-400 uppercase">Minimum Spec</div>
              <div className="text-slate-200 font-semibold">
                {selectedApp.requirements.minRamGb}GB RAM • {selectedApp.requirements.minVramGb}GB VRAM
              </div>
              <div className="text-slate-400">GPU: {gpuTierHint(selectedApp.requirements.minGpuScore1080p)}</div>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-emerald-500/30 p-2.5 space-y-1">
              <div className="mono-telemetry text-emerald-400 uppercase">Recommended Spec</div>
              <div className="text-white font-semibold">
                {selectedApp.requirements.recommendedRamGb}GB RAM • {selectedApp.requirements.recommendedVramGb}GB VRAM
              </div>
              <div className="text-emerald-300/90">GPU: {gpuTierHint(selectedApp.requirements.recommendedGpuScore1080p)}</div>
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span>Storage: {selectedApp.requirements.minStorageGb} GB ({selectedApp.requirements.prefersNvme ? 'NVMe SSD Recommended' : 'SSD/HDD OK'})</span>
          </div>
          <button
            onClick={() => onNavigate('settings')}
            className="w-full py-2 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-amber-400 hover:opacity-95 text-slate-950 font-bold text-xs cursor-pointer transition"
          >
            Open Tuning & What-If Simulator →
          </button>
        </div>
      </div>

      {/* Results count */}
      <div className="text-xs text-slate-400 mono-telemetry">
        Showing {filteredApps.length} of {applications.length} workloads
      </div>

      {/* App Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredApps.map((app) => {
          const isSelected = app.id === selectedApp.id;
          const tier = classifySpecTier(app);
          return (
            <button
              key={app.id}
              onClick={() => onSelectApp(app)}
              className={`text-left rounded-2xl p-4 border transition cursor-pointer flex flex-col justify-between gap-3 ${
                isSelected
                  ? 'bg-emerald-950/35 border-emerald-400 shadow-lg shadow-emerald-500/10'
                  : 'workbench-panel hover:border-slate-600'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-800/90 text-slate-300">
                      {app.category}
                    </span>
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${tier.style}`}>
                      {tier.label}
                    </span>
                  </div>
                  {app.kind === 'game' ? (
                    <Gamepad2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Wrench className="h-4 w-4 text-amber-400 shrink-0" />
                  )}
                </div>
                <div className="text-base font-semibold text-white">{app.name}</div>
                <p className="text-xs text-slate-400 line-clamp-2">{app.description}</p>
              </div>
              <div className="pt-2 border-t border-slate-800/80 space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-slate-400">
                  <span>
                    Min: {app.requirements.minRamGb}GB / {app.requirements.minVramGb}GB VRAM
                  </span>
                  <span className="text-emerald-300/90 font-medium">
                    Rec: {app.requirements.recommendedRamGb}GB / {app.requirements.recommendedVramGb}GB VRAM
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-500">
                  <span>Target: {gpuTierHint(app.requirements.recommendedGpuScore1080p)}</span>
                  <span className={isSelected ? 'text-emerald-300 font-semibold' : 'text-slate-500'}>
                    {isSelected ? 'Active' : 'Optimize →'}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
