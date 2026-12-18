import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Laptop,
  Monitor,
  Radar,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  DESKTOP_CPUS,
  DESKTOP_GPUS,
  INTEGRATED_GPUS,
  LAPTOP_CPUS,
  LAPTOP_GPUS,
} from '../data/benchmarks';
import type { ApplicationEntry, OptimizationResult, SystemProfile } from '../types/smartspec';
import type { NavSection } from './CommandDeck';
import { HardwareTopology } from './HardwareTopology';

interface DeviceOverviewProps {
  system: SystemProfile;
  selectedApp: ApplicationEntry;
  result: OptimizationResult;
  scanningMode: 'none' | 'browser' | 'agent';
  agentNotes: string[];
  backendOnline: boolean;
  onRunBrowserScan: () => void;
  onRunLocalAgentScan: () => void;
  onImportHardwareJson: (rawJson: string) => boolean;
  onChangeSystem: (updater: (prev: SystemProfile) => SystemProfile) => void;
  onLoadPreset: (preset: 'gaming-laptop' | 'gaming-desktop' | 'ultrabook-igpu') => void;
  onSetDeviceCategory: (category: 'desktop' | 'laptop') => void;
  onNavigate: (section: NavSection) => void;
}

const WIN_CMD =
  `powershell -NoProfile -Command "$c=Get-CimInstance Win32_Processor|Select-Object -First 1;$gs=@(Get-CimInstance Win32_VideoController|Where-Object{$_.Name -notmatch 'Basic Display|Remote'});$g=($gs|Where-Object{$_.Name -match 'NVIDIA|Radeon RX|Arc'}|Select-Object -First 1);if(-not $g){$g=$gs|Select-Object -First 1};$nv=try{nvidia-smi --query-gpu=name,memory.total,temperature.gpu,power.limit --format=csv,noheader,nounits 2>$null|Select-Object -First 1}catch{$null};$m=[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1);$b=Get-CimInstance Win32_Battery|Select-Object -First 1;$v=if($g.AdapterRAM -and $g.AdapterRAM -lt 4293918720){[math]::Round($g.AdapterRAM/1GB)}else{$null};@{hostname=$env:COMPUTERNAME;cpuModel=$c.Name;cores=$c.NumberOfCores;threads=$c.NumberOfLogicalProcessors;gpuModel=$g.Name;detectedGpus=@($gs.Name);vramGb=$v;nvidiaSmi=$nv;totalRamGb=$m;deviceCategory=if($b){'laptop'}else{'desktop'};batteryPercent=if($b){$b.EstimatedChargeRemaining}else{$null}}|ConvertTo-Json -Compress"`;

const LINUX_CMD =
  `python3 -c 'import json,os,re,socket,subprocess;r=lambda c:subprocess.run(c,shell=True,text=True,capture_output=True).stdout.strip() or None;nv=r("nvidia-smi --query-gpu=name,memory.total,temperature.gpu,power.limit --format=csv,noheader,nounits 2>/dev/null");vgas=[l.split(":",2)[-1].strip() for l in (r("lspci 2>/dev/null") or "").splitlines() if re.search(r"VGA compatible controller|3D controller|Display controller",l,re.I)];gpu=(nv.splitlines()[0].split(",")[0].strip() if nv else (next((v for v in vgas if re.search(r"NVIDIA|Radeon RX",v,re.I)),vgas[0] if vgas else None)));cpu=next((l.split(":",1)[1].strip() for l in open("/proc/cpuinfo") if re.match(r"(model name|Model)\\s*:",l)),None);mem=round(int(next(l.split()[1] for l in open("/proc/meminfo") if "MemTotal" in l))/1048576,1);bat=r("cat /sys/class/power_supply/BAT*/capacity 2>/dev/null");print(json.dumps({"hostname":socket.gethostname(),"cpuModel":cpu,"logicalThreads":os.cpu_count(),"totalRamGb":mem,"gpuModel":gpu,"detectedGpus":vgas,"nvidiaSmi":nv.splitlines()[0] if nv else None,"deviceCategory":"laptop" if bat else None,"batteryPercent":int(bat) if bat and bat.isdigit() else None}))'`;

export const DeviceOverview: React.FC<DeviceOverviewProps> = ({
  system,
  selectedApp,
  result,
  scanningMode,
  agentNotes,
  backendOnline,
  onRunBrowserScan,
  onRunLocalAgentScan,
  onImportHardwareJson,
  onChangeSystem,
  onLoadPreset,
  onSetDeviceCategory,
  onNavigate,
}) => {
  const { validation, bottleneck, prediction } = result;
  const [showCliImport, setShowCliImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<'win' | 'linux' | null>(null);

  const isLaptop = system.deviceCategory === 'laptop';

  const handleCopyCmd = async (kind: 'win' | 'linux') => {
    try {
      await navigator.clipboard.writeText(kind === 'win' ? WIN_CMD : LINUX_CMD);
      setCopiedCmd(kind);
      setTimeout(() => setCopiedCmd(null), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    if (!importText.trim()) return;
    const ok = onImportHardwareJson(importText.trim());
    if (ok) {
      setImportText('');
      setShowCliImport(false);
    } else {
      setImportError('Invalid JSON format. Copy the exact JSON output from the command above.');
    }
  };

  const handleQuickCpu = (cpuId: string) => {
    const cpu = [...LAPTOP_CPUS, ...DESKTOP_CPUS].find((c) => c.id === cpuId);
    if (!cpu) return;
    const isLapCpu = 'baseTdpWatts' in cpu;
    onChangeSystem((prev) => ({
      ...prev,
      deviceCategory: prev.deviceCategory ?? (isLapCpu ? 'laptop' : 'desktop'),
      cpu: {
        manufacturer: cpu.vendor,
        model: cpu.name,
        cores: cpu.cores,
        threads: cpu.threads,
        baseClockGhz: cpu.baseClockGhz,
        maxClockGhz: cpu.boostClockGhz,
        architecture: cpu.architecture,
        tdpWatts: isLapCpu ? cpu.baseTdpWatts : cpu.tdpWatts,
        benchmarkId: cpu.id,
      },
      provenance: { ...prev.provenance, cpu: 'manual' },
    }));
  };

  const handleQuickGpu = (gpuId: string) => {
    const d = DESKTOP_GPUS.find((g) => g.id === gpuId);
    if (d) {
      onChangeSystem((prev) => ({
        ...prev,
        deviceCategory: 'desktop',
        gpu: {
          ...prev.gpu,
          manufacturer: d.vendor,
          model: d.name,
          gpuClass: 'desktop_dedicated',
          vramGb: d.vramGb,
          dedicatedVramGb: d.vramGb,
          benchmarkId: d.id,
          supportsDlss: d.supportsDlss,
          supportsFsr: d.supportsFsr,
          supportsXess: d.supportsXess,
          supportsRayTracing: d.supportsRayTracing,
          supportsCuda: d.supportsCuda,
        },
        provenance: { ...prev.provenance, gpu: 'manual' },
      }));
      return;
    }
    const l = LAPTOP_GPUS.find((g) => g.id === gpuId);
    if (l) {
      onChangeSystem((prev) => ({
        ...prev,
        deviceCategory: 'laptop',
        gpu: {
          ...prev.gpu,
          manufacturer: l.vendor,
          model: l.name,
          gpuClass: 'laptop_dedicated',
          vramGb: l.vramGb,
          dedicatedVramGb: l.vramGb,
          benchmarkId: l.id,
          supportsDlss: l.supportsDlss,
          supportsFsr: l.supportsFsr,
          supportsXess: l.supportsXess,
          supportsRayTracing: l.supportsRayTracing,
          supportsCuda: l.supportsCuda,
        },
        laptop: { ...prev.laptop, gpuTgpWatts: prev.laptop.gpuTgpWatts ?? l.referenceTgpWatts },
        provenance: { ...prev.provenance, gpu: 'manual' },
      }));
      return;
    }
    const ig = INTEGRATED_GPUS.find((g) => g.id === gpuId);
    if (ig) {
      onChangeSystem((prev) => ({
        ...prev,
        gpu: {
          ...prev.gpu,
          manufacturer: ig.vendor,
          model: ig.name,
          gpuClass: 'integrated',
          vramGb: 0,
          dedicatedVramGb: 0,
          benchmarkId: ig.id,
          supportsDlss: false,
          supportsFsr: ig.supportsFsr,
          supportsXess: ig.supportsXess,
          supportsRayTracing: false,
          supportsCuda: false,
        },
        provenance: { ...prev.provenance, gpu: 'manual' },
      }));
    }
  };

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
              <span className="text-amber-300 font-semibold">{result.profileLabel}</span>. Web browsers block CPU models, exact RAM &gt;8GB,
              physical VRAM, and laptop TGP — confirm quickly below, import a 1-line OS scan, or use the Desktop App.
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

            {backendOnline ? (
              <button
                onClick={onRunLocalAgentScan}
                disabled={scanningMode !== 'none'}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/45 font-bold text-xs transition cursor-pointer disabled:opacity-60"
              >
                <Server className={`h-4 w-4 ${scanningMode === 'agent' ? 'animate-pulse' : ''}`} />
                {scanningMode === 'agent' ? 'Probing OS...' : 'Run Local OS Agent'}
              </button>
            ) : (
              <button
                onClick={() => setShowCliImport((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/45 font-bold text-xs transition cursor-pointer"
              >
                <Terminal className="h-4 w-4" />
                {showCliImport ? 'Hide 1-Line OS Scan' : 'Import 1-Line OS Scan'}
              </button>
            )}

            <a
              href="https://github.com/Rootedrock/SpecBench/releases"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold text-xs transition"
            >
              <Download className="h-4 w-4 text-sky-400" /> Desktop App (.exe / Linux)
            </a>
          </div>
        </div>

        {/* 1-Line Terminal / PowerShell Import Drawer for Public Web App Users */}
        {showCliImport && (
          <div className="mt-4 rounded-xl bg-slate-950/90 border border-amber-500/40 p-4 space-y-3 text-xs relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-semibold text-amber-300">
                Public Web Mode: Run a safe read-only 1-line command on your PC/Laptop & paste the JSON output below
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyCmd('win')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                >
                  {copiedCmd === 'win' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                  Copy Windows PowerShell Cmd
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyCmd('linux')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                >
                  {copiedCmd === 'linux' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                  Copy Linux Terminal Cmd
                </button>
              </div>
            </div>
            <form onSubmit={handleImportSubmit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='Paste JSON output here e.g. {"cpuModel":"AMD Ryzen 5 3500U...","totalRamGb":8,...}'
                className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-slate-100 mono-telemetry text-[11px]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer shrink-0"
              >
                Import Hardware JSON
              </button>
            </form>
            {importError && <div className="text-rose-400">{importError}</div>}
          </div>
        )}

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

      {/* Section 11.G: Hardware Identification Validation Gate + Inline Quick Confirm */}
      <div
        className={`rounded-2xl p-5 border ${
          validation.isReadyForHighConfidence ? 'workbench-panel-emerald' : 'workbench-panel-amber'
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
                  : 'Browser privacy hides exact CPU/RAM/VRAM — select your parts below in 5 seconds for accurate results:'}
              </p>
              {result.identificationStates && (
                <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] mono-telemetry">
                  {([
                    ['Device', result.identificationStates.deviceCategory],
                    ['CPU', result.identificationStates.cpu],
                    ['GPU', result.identificationStates.gpu],
                    ['VRAM', result.identificationStates.vram],
                    ['RAM', result.identificationStates.ram],
                    ['Hz', result.identificationStates.displayRefresh],
                  ] as const).map(([label, state]) => (
                    <span
                      key={label}
                      className={`px-2 py-0.5 rounded border uppercase ${
                        state === 'verified'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : state === 'matched'
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                            : state === 'estimated'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : 'bg-slate-900 text-slate-400 border-slate-700'
                      }`}
                    >
                      {label}: {state}
                    </span>
                  ))}
                </div>
              )}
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
          </div>
        </div>

        {/* Inline 3-Dropdown Quick Confirm Bar for Web Users */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="block space-y-1">
            <span className="text-slate-300 font-medium">Quick-Pick Processor (CPU)</span>
            <select
              value={system.cpu.benchmarkId ?? ''}
              onChange={(e) => handleQuickCpu(e.target.value)}
              className="w-full rounded-xl bg-slate-950/90 border border-slate-700 px-3 py-2 text-slate-100"
            >
              <option value="">
                {system.cpu.model ? `Detected: ${system.cpu.model}` : '-- Select Your CPU Model --'}
              </option>
              <optgroup label="Laptop CPUs">
                {LAPTOP_CPUS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.cores}C/{c.threads}T)
                  </option>
                ))}
              </optgroup>
              <optgroup label="Desktop CPUs">
                {DESKTOP_CPUS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.cores}C/{c.threads}T)
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-slate-300 font-medium">Quick-Pick Graphics (GPU)</span>
            <select
              value={system.gpu.benchmarkId ?? ''}
              onChange={(e) => handleQuickGpu(e.target.value)}
              className="w-full rounded-xl bg-slate-950/90 border border-slate-700 px-3 py-2 text-slate-100"
            >
              <option value="">
                {system.gpu.model ? `Detected: ${system.gpu.model}` : '-- Select Your GPU Model --'}
              </option>
              <optgroup label={isLaptop ? 'Laptop Dedicated GPUs' : 'Desktop GPUs'}>
                {(isLaptop ? LAPTOP_GPUS : DESKTOP_GPUS).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.vramGb}GB)
                  </option>
                ))}
              </optgroup>
              <optgroup label="Integrated Graphics (iGPU)">
                {INTEGRATED_GPUS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label={isLaptop ? 'Desktop GPUs' : 'Laptop Dedicated GPUs'}>
                {(isLaptop ? DESKTOP_GPUS : LAPTOP_GPUS).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.vramGb}GB)
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-slate-300 font-medium">
              Confirm Installed RAM {system.ram.browserCapped ? '(Browser Capped at 8GB)' : ''}
            </span>
            <div className="flex gap-2">
              <select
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
                className="flex-1 rounded-xl bg-slate-950/90 border border-slate-700 px-3 py-2 text-slate-100"
              >
                <option value="">Unknown RAM</option>
                {[4, 8, 12, 16, 24, 32, 48, 64, 128].map((gb) => (
                  <option key={gb} value={gb}>
                    {gb} GB RAM
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onNavigate('hardware')}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold cursor-pointer shrink-0"
              >
                All Specs →
              </button>
            </div>
          </label>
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
            {prediction.workloadKind === 'game' ? 'Estimated FPS Range (Modeled)' : 'Estimated Workload Capability'}
          </div>
          <div className="mt-2 text-3xl font-extrabold text-white mono-telemetry">
            {prediction.workloadKind === 'game'
              ? `${prediction.estimatedFpsMin}–${prediction.estimatedFpsMax} Est. FPS`
              : `${prediction.estimatedRenderIndex}/100`}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {prediction.workloadKind === 'game'
              ? `Est. Avg ~${prediction.estimatedFpsAvg} • Est. 1% Low ~${prediction.estimated1PercentLow} (±${prediction.uncertaintyPercent ?? 14}% uncertainty)`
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
            Tuning, What-If & Purchase Guide
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{result.profileLabel}</div>
          <div className="mt-1 text-xs text-slate-400">
            Open {selectedApp.kind === 'game' ? '12 game settings' : '8 studio settings'}, TGP simulator & CPU/RAM/GPU buyer guide →
          </div>
        </div>
      </div>
    </div>
  );
};
