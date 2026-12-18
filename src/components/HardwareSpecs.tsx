import React, { useMemo } from 'react';
import {
  Cpu,
  HardDrive,
  Laptop,
  Monitor,
  Server,
  Thermometer,
  Zap,
} from 'lucide-react';
import type { DeviceCategory, SystemProfile } from '../types/smartspec';
import { HardwareSearchInput } from './HardwareSearchInput';
import {
  applyCustomCpuModel,
  applyCustomGpuModel,
  applySearchOptionCpu,
  applySearchOptionGpu,
  buildCpuSearchGroups,
  buildGpuSearchGroups,
} from './hardwareOptionHelpers';

interface HardwareSpecsProps {
  system: SystemProfile;
  onChangeSystem: (updater: (prev: SystemProfile) => SystemProfile) => void;
  onRunLocalAgentScan: () => void;
}

export const HardwareSpecs: React.FC<HardwareSpecsProps> = ({
  system,
  onChangeSystem,
  onRunLocalAgentScan,
}) => {
  const isLaptop = system.deviceCategory === 'laptop';
  const cpuGroups = useMemo(() => buildCpuSearchGroups(isLaptop), [isLaptop]);
  const gpuGroups = useMemo(() => {
    const all = buildGpuSearchGroups(isLaptop);
    const activeClass = system.gpu.gpuClass;
    if (activeClass === 'integrated') {
      return [...all].sort((a, b) => (a.label.includes('Integrated') ? -1 : b.label.includes('Integrated') ? 1 : 0));
    }
    return all;
  }, [isLaptop, system.gpu.gpuClass]);

  const handleCategoryChange = (cat: DeviceCategory) => {
    onChangeSystem((prev) => ({
      ...prev,
      deviceCategory: cat,
      gpu: {
        ...prev.gpu,
        gpuClass:
          prev.gpu.gpuClass === 'integrated'
            ? 'integrated'
            : cat === 'laptop'
              ? 'laptop_dedicated'
              : 'desktop_dedicated',
      },
    }));
  };

  const handleSelectDetectedGpu = (indexStr: string) => {
    const idx = Number(indexStr);
    const candidate = system.detectedGpus?.find((g) => g.index === idx);
    if (!candidate) return;
    const isIgpu = candidate.gpuClass === 'integrated';
    onChangeSystem((prev) => ({
      ...prev,
      gpu: {
        ...prev.gpu,
        manufacturer: candidate.manufacturer,
        model: candidate.model,
        gpuClass: candidate.gpuClass ?? prev.gpu.gpuClass,
        vramGb: isIgpu ? 0 : candidate.dedicatedVramGb,
        dedicatedVramGb: isIgpu ? 0 : candidate.dedicatedVramGb,
        benchmarkId: null,
        supportsDlss: candidate.manufacturer === 'NVIDIA' && /rtx/i.test(candidate.model),
        supportsCuda: candidate.manufacturer === 'NVIDIA',
        supportsRayTracing: /rtx|rx 6\d00|rx 7\d00|arc/i.test(candidate.model),
      },
      laptop: {
        ...prev.laptop,
        gpuTempC: candidate.temperatureC ?? prev.laptop.gpuTempC,
        gpuTgpWatts: candidate.powerLimitWatts ?? prev.laptop.gpuTgpWatts,
      },
      desktop: {
        ...prev.desktop,
        gpuTempC: candidate.temperatureC ?? prev.desktop.gpuTempC,
      },
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Hardware Specifications & Validation</h2>
          <p className="text-xs text-slate-400 mt-1">
            Confirm missing browser fields or switch between Desktop PC, Laptop, and Integrated Graphics benchmarks.
          </p>
        </div>
        <button
          onClick={onRunLocalAgentScan}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer transition self-start"
        >
          <Server className="h-4 w-4" /> Refresh via Local OS Agent
        </button>
      </div>

      {/* Form Factor Switch */}
      <div className="workbench-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">1. Device Category (Desktop PC vs Laptop)</h3>
            <p className="text-xs text-slate-400">
              Desktop and laptop hardware use completely separate benchmark datasets, power limits, and thermal rules.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => handleCategoryChange('desktop')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                system.deviceCategory === 'desktop'
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400'
                  : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              <Monitor className="h-4 w-4" /> Desktop PC
            </button>
            <button
              onClick={() => handleCategoryChange('laptop')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                system.deviceCategory === 'laptop'
                  ? 'bg-violet-500/20 text-violet-200 border-violet-400'
                  : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              <Laptop className="h-4 w-4" /> Laptop
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-800/80">
          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Profile / Device Label</span>
            <input
              type="text"
              value={system.name}
              onChange={(e) => onChangeSystem((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Operating System & Version</span>
            <input
              type="text"
              value={`${system.osName ?? ''} ${system.osVersion ?? ''}`.trim()}
              onChange={(e) =>
                onChangeSystem((p) => ({ ...p, osName: e.target.value || null, osVersion: null }))
              }
              placeholder="e.g. Windows 11 / Ubuntu 24.04"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Manufacturer / Model</span>
            <input
              type="text"
              value={system.deviceModel ?? ''}
              onChange={(e) =>
                onChangeSystem((p) => ({ ...p, deviceModel: e.target.value || null }))
              }
              placeholder="e.g. ASUS ROG G16 or Custom ATX"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </label>
        </div>
      </div>

      {/* CPU & GPU Section */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* CPU Card */}
        <div className="workbench-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="h-4 w-4 text-cyan-400" /> Processor (CPU)
            </h3>
            <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">
              Source: {system.provenance.cpu}
            </span>
          </div>

          <div className="text-xs">
            <HardwareSearchInput
              label={`Search ${isLaptop ? 'Laptop' : 'Desktop'} & All CPU Benchmarks`}
              placeholder="Search any Intel, AMD, Apple, or Qualcomm CPU..."
              currentModel={system.cpu.model}
              selectedId={system.cpu.benchmarkId}
              groups={cpuGroups}
              onSelectOption={(opt) => onChangeSystem((p) => applySearchOptionCpu(opt, p))}
              onSubmitCustom={(text) => onChangeSystem((p) => applyCustomCpuModel(text, p))}
              accent="cyan"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1 col-span-2">
              <span className="text-slate-400">CPU Model</span>
              <input
                type="text"
                value={system.cpu.model ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    cpu: { ...p.cpu, model: e.target.value || null, benchmarkId: null },
                    provenance: { ...p.provenance, cpu: 'manual' },
                  }))
                }
                placeholder="Unknown (Enter e.g. Core i7-13700H)"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Physical Cores</span>
              <input
                type="number"
                value={system.cpu.cores ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    cpu: { ...p.cpu, cores: e.target.value ? Number(e.target.value) : null },
                  }))
                }
                placeholder="Unknown"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Logical Threads</span>
              <input
                type="number"
                value={system.cpu.threads ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    cpu: { ...p.cpu, threads: e.target.value ? Number(e.target.value) : null },
                  }))
                }
                placeholder="Unknown"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Max Boost Clock (GHz)</span>
              <input
                type="number"
                step="0.1"
                value={system.cpu.maxClockGhz ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    cpu: { ...p.cpu, maxClockGhz: e.target.value ? Number(e.target.value) : null },
                  }))
                }
                placeholder="Unknown"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Architecture</span>
              <input
                type="text"
                value={system.cpu.architecture ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    cpu: { ...p.cpu, architecture: e.target.value || null },
                  }))
                }
                placeholder="x86_64 / ARM64"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
          </div>
        </div>

        {/* GPU Card */}
        <div className="workbench-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Zap className="h-4 w-4 text-violet-400" /> Graphics Card (GPU)
            </h3>
            <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">
              Source: {system.provenance.gpu}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            {([
              ['desktop_dedicated', 'Desktop GPU'],
              ['laptop_dedicated', 'Laptop GPU'],
              ['integrated', 'Integrated GPU'],
            ] as const).map(([cls, label]) => (
              <button
                key={cls}
                onClick={() =>
                  onChangeSystem((p) => ({
                    ...p,
                    gpu: { ...p.gpu, gpuClass: cls },
                  }))
                }
                className={`py-2 px-2 rounded-lg font-medium border cursor-pointer transition ${
                  system.gpu.gpuClass === cls
                    ? 'bg-violet-500/20 text-violet-200 border-violet-400'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="text-xs">
            <HardwareSearchInput
              label="Search Desktop, Laptop, or Integrated GPU Dataset"
              placeholder="Search any NVIDIA RTX/GTX/GT, AMD RX/Vega, Intel Arc/Iris/UHD, or Apple GPU..."
              currentModel={system.gpu.model}
              selectedId={system.gpu.benchmarkId}
              groups={gpuGroups}
              onSelectOption={(opt) => onChangeSystem((p) => applySearchOptionGpu(opt, p))}
              onSubmitCustom={(text) => onChangeSystem((p) => applyCustomGpuModel(text, p, system.gpu.gpuClass))}
              accent="violet"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {system.detectedGpus && system.detectedGpus.length > 1 && (
              <label className="block space-y-1 col-span-2">
                <span className="text-amber-300 font-semibold">
                  Multiple GPUs Detected ({system.detectedGpus.length}) — Select Target GPU
                </span>
                <select
                  onChange={(e) => handleSelectDetectedGpu(e.target.value)}
                  value={system.detectedGpus.find((g) => g.model === system.gpu.model)?.index ?? 0}
                  className="w-full rounded-lg bg-slate-950 border border-amber-500/40 px-3 py-2 text-slate-100"
                >
                  {system.detectedGpus.map((g) => (
                    <option key={g.index} value={g.index}>
                      [{g.gpuClass === 'integrated' ? 'iGPU' : 'Dedicated GPU'}] {g.model}
                      {g.dedicatedVramGb ? ` (${g.dedicatedVramGb} GB VRAM)` : g.gpuClass === 'integrated' ? ' (0 GB Dedicated / Shared RAM)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block space-y-1 col-span-2">
              <span className="text-slate-400">GPU Model String</span>
              <input
                type="text"
                value={system.gpu.model ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    gpu: { ...p.gpu, model: e.target.value || null, benchmarkId: null },
                    provenance: { ...p.provenance, gpu: 'manual' },
                  }))
                }
                placeholder="Unknown GPU"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">
                {system.gpu.gpuClass === 'integrated'
                  ? 'Dedicated VRAM (0 GB • Uses Shared Sys RAM)'
                  : 'Dedicated VRAM Capacity (GB)'}
              </span>
              <input
                type="number"
                value={system.gpu.gpuClass === 'integrated' ? 0 : (system.gpu.dedicatedVramGb ?? system.gpu.vramGb ?? '')}
                disabled={system.gpu.gpuClass === 'integrated'}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    gpu: {
                      ...p.gpu,
                      vramGb: e.target.value ? Number(e.target.value) : null,
                      dedicatedVramGb: e.target.value ? Number(e.target.value) : null,
                    },
                  }))
                }
                placeholder="Unknown"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 disabled:opacity-60"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Supported APIs</span>
              <input
                type="text"
                value={system.gpu.graphicsApis.join(', ')}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    gpu: {
                      ...p.gpu,
                      graphicsApis: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  }))
                }
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
          </div>
        </div>
      </div>

      {/* RAM, Storage & Display */}
      <div className="workbench-panel rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-emerald-400" /> Memory, Storage & Display
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <label className="block space-y-1">
            <span className="text-slate-400">
              Total RAM (GB){system.ram.browserCapped ? ' • Browser-Capped!' : ''}
            </span>
            <input
              type="number"
              value={system.ram.totalGb ?? ''}
              onChange={(e) =>
                onChangeSystem((p) => ({
                  ...p,
                  ram: {
                    ...p.ram,
                    totalGb: e.target.value ? Number(e.target.value) : null,
                    browserCapped: false,
                  },
                  provenance: { ...p.provenance, ram: 'manual' },
                }))
              }
              placeholder="e.g. 16 or 32"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">RAM Type & Speed (MT/s)</span>
            <div className="flex gap-2">
              <select
                value={system.ram.type ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    ram: { ...p.ram, type: e.target.value || null },
                  }))
                }
                className="w-1/2 rounded-lg bg-slate-950 border border-slate-800 px-2 py-2 text-slate-100"
              >
                <option value="">Unknown</option>
                <option value="DDR4">DDR4</option>
                <option value="DDR5">DDR5</option>
                <option value="LPDDR5X">LPDDR5X</option>
              </select>
              <input
                type="number"
                value={system.ram.speedMhz ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    ram: { ...p.ram, speedMhz: e.target.value ? Number(e.target.value) : null },
                  }))
                }
                placeholder="MHz"
                className="w-1/2 rounded-lg bg-slate-950 border border-slate-800 px-2 py-2 text-slate-100"
              />
            </div>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Memory Channel Config</span>
            <select
              value={system.ram.channelConfig}
              onChange={(e) =>
                onChangeSystem((p) => ({
                  ...p,
                  ram: {
                    ...p.ram,
                    channelConfig: e.target.value as SystemProfile['ram']['channelConfig'],
                  },
                }))
              }
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
            >
              <option value="unknown">Unknown</option>
              <option value="single">Single-Channel (1 Stick)</option>
              <option value="dual">Dual-Channel (2 Sticks)</option>
              <option value="quad">Quad-Channel</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Storage Type</span>
            <select
              value={system.storage.type}
              onChange={(e) =>
                onChangeSystem((p) => ({
                  ...p,
                  storage: {
                    ...p.storage,
                    type: e.target.value as SystemProfile['storage']['type'],
                    isBrowserQuotaOnly: false,
                  },
                  provenance: { ...p.provenance, storage: 'manual' },
                }))
              }
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
            >
              <option value="unknown">Unknown</option>
              <option value="NVMe SSD">NVMe PCIe SSD</option>
              <option value="SATA SSD">SATA SSD</option>
              <option value="HDD">Mechanical HDD</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Display Width (px)</span>
            <input
              type="number"
              value={system.display.widthPx ?? ''}
              onChange={(e) =>
                onChangeSystem((p) => ({
                  ...p,
                  display: { ...p.display, widthPx: e.target.value ? Number(e.target.value) : null },
                }))
              }
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Display Height (px)</span>
            <input
              type="number"
              value={system.display.heightPx ?? ''}
              onChange={(e) =>
                onChangeSystem((p) => ({
                  ...p,
                  display: { ...p.display, heightPx: e.target.value ? Number(e.target.value) : null },
                }))
              }
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">
              Refresh Rate (Hz){system.display.refreshRateEstimated ? ' • Estimated (Confirm Hz)' : ''}
            </span>
            <input
              type="number"
              value={system.display.refreshRateHz ?? ''}
              onChange={(e) =>
                onChangeSystem((p) => ({
                  ...p,
                  display: {
                    ...p.display,
                    refreshRateHz: e.target.value ? Number(e.target.value) : null,
                    refreshRateEstimated: false,
                  },
                }))
              }
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Available Storage (GB)</span>
            <input
              type="number"
              value={system.storage.availableGb ?? ''}
              onChange={(e) =>
                onChangeSystem((p) => ({
                  ...p,
                  storage: {
                    ...p.storage,
                    availableGb: e.target.value ? Number(e.target.value) : null,
                    isBrowserQuotaOnly: false,
                  },
                }))
              }
              placeholder="Unknown"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
            />
          </label>
        </div>
      </div>

      {/* Form-Factor Specific Section (Desktop vs Laptop) */}
      {isLaptop ? (
        <div className="workbench-panel workbench-panel-amber rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-violet-200 flex items-center gap-2">
            <Laptop className="h-4 w-4 text-violet-400" /> Laptop Power, TGP, Hybrid Graphics & Thermal Specs
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-400">GPU TGP (Watts) — Leave blank if Unknown</span>
              <input
                type="number"
                value={system.laptop.gpuTgpWatts ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    laptop: {
                      ...p.laptop,
                      gpuTgpWatts: e.target.value ? Number(e.target.value) : null,
                    },
                  }))
                }
                placeholder="Unknown (e.g. 45 - 175W)"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Dynamic Boost Support</span>
              <select
                value={
                  system.laptop.dynamicBoostSupported === null
                    ? 'unknown'
                    : system.laptop.dynamicBoostSupported
                      ? 'yes'
                      : 'no'
                }
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    laptop: {
                      ...p.laptop,
                      dynamicBoostSupported:
                        e.target.value === 'unknown' ? null : e.target.value === 'yes',
                      dynamicBoostWatts: e.target.value === 'yes' ? p.laptop.dynamicBoostWatts ?? 15 : 0,
                    },
                  }))
                }
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                <option value="unknown">Unknown</option>
                <option value="yes">Supported (+15W–25W)</option>
                <option value="no">Not Supported</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Hybrid Graphics / MUX</span>
              <select
                value={system.laptop.hybridGraphics}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    laptop: {
                      ...p.laptop,
                      hybridGraphics: e.target.value as SystemProfile['laptop']['hybridGraphics'],
                    },
                  }))
                }
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                <option value="unknown">Unknown</option>
                <option value="mux_dedicated">MUX Switch (Direct dGPU)</option>
                <option value="optimus_hybrid">Optimus / Hybrid Graphics</option>
                <option value="igpu_only">Integrated GPU Only</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Laptop Cooling Tier</span>
              <select
                value={system.laptop.coolingTier}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    laptop: {
                      ...p.laptop,
                      coolingTier: e.target.value as SystemProfile['laptop']['coolingTier'],
                    },
                  }))
                }
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                <option value="unknown">Unknown</option>
                <option value="thin_light">Thin & Light Chassis</option>
                <option value="mainstream_dual_fan">Gaming Dual-Fan Chassis</option>
                <option value="gaming_vapor_chamber">Thick / Vapor Chamber Chassis</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">AC Adapter Status</span>
              <select
                value={
                  system.laptop.acAdapterConnected === null
                    ? 'unknown'
                    : system.laptop.acAdapterConnected
                      ? 'ac'
                      : 'battery'
                }
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    laptop: {
                      ...p.laptop,
                      acAdapterConnected: e.target.value === 'unknown' ? null : e.target.value === 'ac',
                    },
                  }))
                }
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                <option value="unknown">Unknown</option>
                <option value="ac">Plugged In (AC Charger)</option>
                <option value="battery">On Battery Power</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Thermal Throttling Status</span>
              <select
                value={system.laptop.thermalThrottling}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    laptop: {
                      ...p.laptop,
                      thermalThrottling: e.target.value as SystemProfile['laptop']['thermalThrottling'],
                    },
                  }))
                }
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                <option value="unknown">Unknown</option>
                <option value="none">No Throttling</option>
                <option value="moderate">Moderate (&gt;85°C under load)</option>
                <option value="severe">Severe Thermal Throttling</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">CPU Temp (°C)</span>
              <input
                type="number"
                value={system.laptop.cpuTempC ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    laptop: { ...p.laptop, cpuTempC: e.target.value ? Number(e.target.value) : null },
                  }))
                }
                placeholder="Unknown"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">GPU Temp (°C)</span>
              <input
                type="number"
                value={system.laptop.gpuTempC ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    laptop: { ...p.laptop, gpuTempC: e.target.value ? Number(e.target.value) : null },
                  }))
                }
                placeholder="Unknown"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
          </div>
        </div>
      ) : (
        <div className="workbench-panel workbench-panel-emerald rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-cyan-200 flex items-center gap-2">
            <Thermometer className="h-4 w-4 text-cyan-400" /> Desktop Cooling, Airflow & PSU Specs
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-400">CPU Cooler Configuration</span>
              <select
                value={system.desktop.cpuCoolerType}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    desktop: {
                      ...p.desktop,
                      cpuCoolerType: e.target.value as SystemProfile['desktop']['cpuCoolerType'],
                    },
                  }))
                }
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                <option value="unknown">Unknown</option>
                <option value="stock">Stock Box Cooler</option>
                <option value="air_tower">Tower Air Cooler</option>
                <option value="aio_liquid">AIO Liquid Cooler (240mm+)</option>
                <option value="custom_loop">Custom Liquid Loop</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Case Airflow</span>
              <select
                value={system.desktop.caseAirflow}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    desktop: {
                      ...p.desktop,
                      caseAirflow: e.target.value as SystemProfile['desktop']['caseAirflow'],
                    },
                  }))
                }
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              >
                <option value="unknown">Unknown</option>
                <option value="restricted">Restricted Solid Front</option>
                <option value="standard">Standard Mid-Tower</option>
                <option value="high_airflow">High-Airflow Mesh Case</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">PSU Capacity (Watts)</span>
              <input
                type="number"
                value={system.desktop.psuWattage ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    desktop: {
                      ...p.desktop,
                      psuWattage: e.target.value ? Number(e.target.value) : null,
                    },
                  }))
                }
                placeholder="e.g. 650 or 750"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">GPU Temp Under Load (°C)</span>
              <input
                type="number"
                value={system.desktop.gpuTempC ?? ''}
                onChange={(e) =>
                  onChangeSystem((p) => ({
                    ...p,
                    desktop: {
                      ...p.desktop,
                      gpuTempC: e.target.value ? Number(e.target.value) : null,
                    },
                  }))
                }
                placeholder="Unknown"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
