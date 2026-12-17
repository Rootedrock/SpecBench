import {
  DESKTOP_CPUS,
  DESKTOP_GPUS,
  INTEGRATED_GPUS,
  LAPTOP_CPUS,
  LAPTOP_GPUS,
  matchCpuBenchmark,
  matchGpuBenchmark,
} from '../data/benchmarks.js';
import type {
  ConfidenceLevel,
  DeviceCategory,
  GpuClass,
  OptimizationProfileId,
  PredictionSource,
  SystemProfile,
} from '../types/smartspec.js';

export interface EffectiveHardwareMetrics {
  deviceCategory: DeviceCategory;
  gpuClass: GpuClass;
  cpuSingleScore: number;
  cpuMultiScore: number;
  gpuScore1080p: number;
  gpuScore1440p: number;
  gpuScore4k: number;
  gpuRtScore: number;
  gpuComputeScore: number;
  effectiveVramGb: number;
  totalRamGb: number;
  availableRamGb: number;
  isExactCpuMatch: boolean;
  isExactGpuMatch: boolean;
  isTgpKnown: boolean;
  thermalFactor: number; // 0.55 .. 1.04
  powerFactor: number;   // 0.45 .. 1.0
  source: PredictionSource;
  confidenceLevel: ConfidenceLevel;
  confidenceReasons: string[];
  notes: string[];
}

export function resolveDeviceCategory(system: SystemProfile): DeviceCategory {
  if (system.deviceCategory) return system.deviceCategory;
  if (system.gpu.gpuClass === 'laptop_dedicated') return 'laptop';
  if (system.laptop.batteryPercent !== null || system.laptop.gpuTgpWatts !== null) return 'laptop';
  return 'desktop';
}

export function resolveGpuClass(system: SystemProfile, deviceCategory: DeviceCategory): GpuClass {
  if (system.gpu.gpuClass) return system.gpu.gpuClass;
  const raw = (system.gpu.model || system.gpu.rawRendererString || '').toLowerCase();
  if (
    raw.includes('iris') ||
    raw.includes('uhd') ||
    raw.includes('vega') ||
    raw.includes('780m') ||
    raw.includes('apple') ||
    raw.includes('mesa')
  ) {
    return 'integrated';
  }
  return deviceCategory === 'laptop' ? 'laptop_dedicated' : 'desktop_dedicated';
}

/**
 * Computes hardware capability strictly separated by Desktop PC vs Laptop vs Integrated GPU.
 * Never maps laptop GPUs to desktop GPU scores.
 */
export function computeEffectiveHardware(
  system: SystemProfile,
  profileId: OptimizationProfileId
): EffectiveHardwareMetrics {
  const deviceCategory = resolveDeviceCategory(system);
  const gpuClass = resolveGpuClass(system, deviceCategory);
  const notes: string[] = [];
  const confidenceReasons: string[] = [];

  // 1. CPU scoring (Desktop vs Laptop separated)
  const cpuMatch =
    (system.cpu.benchmarkId &&
      (DESKTOP_CPUS.find((c) => c.id === system.cpu.benchmarkId)
        ? { id: system.cpu.benchmarkId, exactMatch: true, desktop: DESKTOP_CPUS.find((c) => c.id === system.cpu.benchmarkId) }
        : LAPTOP_CPUS.find((c) => c.id === system.cpu.benchmarkId)
          ? { id: system.cpu.benchmarkId, exactMatch: true, laptop: LAPTOP_CPUS.find((c) => c.id === system.cpu.benchmarkId) }
          : null)) ||
    matchCpuBenchmark(system.cpu.model, deviceCategory);

  let cpuSingleScore = 78;
  let cpuMultiScore = 72;
  let isExactCpuMatch = false;

  if (cpuMatch?.desktop && deviceCategory === 'desktop') {
    cpuSingleScore = cpuMatch.desktop.singleCoreScore;
    cpuMultiScore = cpuMatch.desktop.multiCoreScore;
    isExactCpuMatch = true;
  } else if (cpuMatch?.laptop) {
    cpuSingleScore = cpuMatch.laptop.singleCoreScoreAtBaseTdp;
    cpuMultiScore = cpuMatch.laptop.multiCoreScoreAtBaseTdp;
    isExactCpuMatch = true;
  } else if (cpuMatch?.desktop && deviceCategory === 'laptop') {
    // Fallback if user selected a desktop-named chip in laptop mode — scale down for mobile power budget
    cpuSingleScore = Math.round(cpuMatch.desktop.singleCoreScore * 0.84);
    cpuMultiScore = Math.round(cpuMatch.desktop.multiCoreScore * 0.78);
    confidenceReasons.push('CPU matched desktop table while device is Laptop; mobile power-limit scaling applied.');
  } else {
    // Estimate cautiously from threads & clock if available
    const threads = system.cpu.threads ?? 8;
    const baseClock = system.cpu.maxClockGhz ?? system.cpu.baseClockGhz ?? 3.6;
    const mobilePenalty = deviceCategory === 'laptop' ? 0.85 : 1.0;
    cpuSingleScore = Math.round(Math.min(135, 55 + baseClock * 9) * mobilePenalty);
    cpuMultiScore = Math.round(Math.min(200, 35 + threads * 5.2) * mobilePenalty);
    confidenceReasons.push('Exact CPU model unmatched; CPU performance estimated from core/thread count.');
  }

  // 2. GPU scoring (Desktop vs Laptop vs Integrated strictly separated)
  const matchedGpu =
    (system.gpu.benchmarkId &&
      (DESKTOP_GPUS.find((g) => g.id === system.gpu.benchmarkId)
        ? { kind: 'desktop_dedicated' as const, desktop: DESKTOP_GPUS.find((g) => g.id === system.gpu.benchmarkId) }
        : LAPTOP_GPUS.find((g) => g.id === system.gpu.benchmarkId)
          ? { kind: 'laptop_dedicated' as const, laptop: LAPTOP_GPUS.find((g) => g.id === system.gpu.benchmarkId) }
          : INTEGRATED_GPUS.find((g) => g.id === system.gpu.benchmarkId)
            ? { kind: 'integrated' as const, integrated: INTEGRATED_GPUS.find((g) => g.id === system.gpu.benchmarkId) }
            : null)) ||
    matchGpuBenchmark(system.gpu.model || system.gpu.rawRendererString, gpuClass);

  let gpuScore1080p = gpuClass === 'integrated' ? 20 : deviceCategory === 'laptop' ? 75 : 90;
  let gpuScore1440p = Math.round(gpuScore1080p * 0.9);
  let gpuScore4k = Math.round(gpuScore1080p * 0.72);
  let gpuRtScore = gpuClass === 'integrated' ? 5 : Math.round(gpuScore1080p * 0.75);
  let gpuComputeScore = Math.round(gpuScore1080p * 0.95);
  let effectiveVramGb = system.gpu.vramGb ?? (gpuClass === 'integrated' ? 2 : 6);
  let isExactGpuMatch = false;
  let isTgpKnown = deviceCategory === 'desktop' || gpuClass === 'integrated';

  if (matchedGpu?.kind === 'desktop_dedicated' && matchedGpu.desktop) {
    const g = matchedGpu.desktop;
    gpuScore1080p = g.rasterScore1080p;
    gpuScore1440p = g.rasterScore1440p;
    gpuScore4k = g.rasterScore4k;
    gpuRtScore = g.rtScore;
    gpuComputeScore = g.computeScore;
    effectiveVramGb = system.gpu.vramGb ?? g.vramGb;
    isExactGpuMatch = true;
  } else if (matchedGpu?.kind === 'laptop_dedicated' && matchedGpu.laptop) {
    const g = matchedGpu.laptop;
    isExactGpuMatch = true;
    effectiveVramGb = system.gpu.vramGb ?? g.vramGb;

    // Laptop TGP scaling (Section 11.C): never assume two laptops with the same GPU name match
    const tgp = system.laptop.gpuTgpWatts;
    if (tgp !== null && tgp > 0) {
      isTgpKnown = true;
      const effectiveTgp =
        tgp + (system.laptop.dynamicBoostSupported ? Math.min(system.laptop.dynamicBoostWatts ?? 15, g.dynamicBoostMaxWatts) * 0.55 : 0);
      // Sub-linear voltage/frequency power curve anchored at referenceTgpWatts
      const ratio = Math.max(0.45, Math.min(1.18, Math.pow(effectiveTgp / g.referenceTgpWatts, 0.58)));
      gpuScore1080p = Math.round(g.rasterScore1080pAtRefTgp * ratio);
      gpuScore1440p = Math.round(g.rasterScore1440pAtRefTgp * ratio);
      gpuScore4k = Math.round(gpuScore1440p * 0.8);
      gpuRtScore = Math.round(g.rtScoreAtRefTgp * ratio);
      gpuComputeScore = Math.round(g.computeScoreAtRefTgp * ratio);
      notes.push(`Laptop GPU scaled to ${tgp}W TGP (ref ${g.referenceTgpWatts}W) via power-curve model.`);
    } else {
      // TGP unknown -> conservatively assume mid-lower chassis TGP and downgrade confidence
      isTgpKnown = false;
      gpuScore1080p = Math.round(g.rasterScore1080pAtRefTgp * 0.85);
      gpuScore1440p = Math.round(g.rasterScore1440pAtRefTgp * 0.85);
      gpuScore4k = Math.round(gpuScore1440p * 0.78);
      gpuRtScore = Math.round(g.rtScoreAtRefTgp * 0.85);
      gpuComputeScore = Math.round(g.computeScoreAtRefTgp * 0.85);
      confidenceReasons.push('Laptop GPU TGP is Unknown; conservatively modeled below reference TGP.');
    }
  } else if (matchedGpu?.kind === 'integrated' && matchedGpu.integrated) {
    const g = matchedGpu.integrated;
    isExactGpuMatch = true;
    const dualChannelFactor =
      system.ram.channelConfig === 'single' ? 0.68 : system.ram.channelConfig === 'dual' ? 1.05 : 0.92;
    gpuScore1080p = Math.round(g.rasterScore1080p * dualChannelFactor);
    gpuScore1440p = Math.round(gpuScore1080p * 0.76);
    gpuScore4k = Math.round(gpuScore1080p * 0.52);
    gpuRtScore = 4;
    gpuComputeScore = Math.round(g.computeScore * dualChannelFactor);
    const totalRam = system.ram.totalGb ?? 8;
    effectiveVramGb = system.gpu.vramGb ?? Math.min(4, Math.max(1, Math.floor(totalRam * 0.25)));
    if (system.ram.channelConfig === 'single') {
      notes.push('Single-channel RAM detected: integrated GPU bandwidth is reduced by ~30%.');
    }
  } else {
    confidenceReasons.push('GPU model not matched in benchmark dataset; using conservative heuristic tier.');
  }

  // 3. Thermal & Power scaling (Desktop vs Laptop)
  let thermalFactor = 1.0;
  let powerFactor = 1.0;

  if (deviceCategory === 'laptop') {
    if (system.laptop.hybridGraphics === 'optimus_hybrid') {
      // Optimus display routing costs ~4-8% in high-FPS titles
      gpuScore1080p = Math.round(gpuScore1080p * 0.94);
      notes.push('Hybrid Optimus routing active (~5-6% latency/FPS overhead vs MUX direct dGPU).');
    }

    if (system.laptop.coolingTier === 'thin_light') thermalFactor *= 0.86;
    else if (system.laptop.coolingTier === 'gaming_vapor_chamber') thermalFactor *= 1.02;

    if (system.laptop.thermalThrottling === 'moderate') thermalFactor *= 0.84;
    else if (system.laptop.thermalThrottling === 'severe') thermalFactor *= 0.66;

    if (system.laptop.gpuTempC !== null && system.laptop.gpuTempC >= 86) thermalFactor *= 0.85;
    if (system.laptop.cpuTempC !== null && system.laptop.cpuTempC >= 95) thermalFactor *= 0.87;

    if (system.laptop.acAdapterConnected === false) {
      powerFactor = 0.52;
      notes.push('Running on battery: laptop CPU/GPU power limits sharply reduced (~45-55% of AC performance).');
    } else if (profileId === 'battery_saver_mode') {
      powerFactor = 0.62;
    } else if (profileId === 'balanced_mode') {
      powerFactor = 0.92;
    }
  } else {
    // Desktop cooling & airflow
    if (system.desktop.caseAirflow === 'restricted' || system.desktop.cpuCoolerType === 'stock') {
      thermalFactor *= 0.92;
    } else if (system.desktop.caseAirflow === 'high_airflow' && system.desktop.cpuCoolerType === 'aio_liquid') {
      thermalFactor *= 1.02;
    }
    if (system.desktop.gpuTempC !== null && system.desktop.gpuTempC >= 84) thermalFactor *= 0.88;
    if (system.desktop.overclockingEnabled) {
      powerFactor = 1.05;
      notes.push('Manual OC flag enabled: assuming ~5% boost headroom subject to thermal limits.');
    }
  }

  cpuSingleScore = Math.round(cpuSingleScore * Math.min(1.04, thermalFactor * (0.55 + 0.45 * powerFactor)));
  cpuMultiScore = Math.round(cpuMultiScore * Math.min(1.04, thermalFactor * (0.45 + 0.55 * powerFactor)));
  gpuScore1080p = Math.round(gpuScore1080p * thermalFactor * powerFactor);
  gpuScore1440p = Math.round(gpuScore1440p * thermalFactor * powerFactor);
  gpuScore4k = Math.round(gpuScore4k * thermalFactor * powerFactor);
  gpuComputeScore = Math.round(gpuComputeScore * thermalFactor * powerFactor);

  // 4. RAM metrics
  const totalRamGb = system.ram.totalGb ?? 8;
  const availableRamGb =
    system.ram.availableGb ?? Number((totalRamGb * (system.ram.utilizationPercent ? 1 - system.ram.utilizationPercent / 100 : 0.72)).toFixed(1));

  if (system.ram.browserCapped) {
    confidenceReasons.push('RAM reported by browser is capped at 8 GB; real capacity may be higher.');
  }

  // 5. Prediction Source & Confidence Level (Section 11.H)
  let source: PredictionSource = 'Heuristic Estimate (Incomplete Specs)';
  let confidenceLevel: ConfidenceLevel = 'Low';

  if (isExactCpuMatch && isExactGpuMatch && isTgpKnown && !system.ram.browserCapped && system.deviceCategory !== null) {
    source = 'Benchmark Dataset (Matched Hardware)';
    confidenceLevel = 'High';
    confidenceReasons.push('Matched exact CPU & GPU benchmark datasets with verified device category and power profile.');
  } else if (isExactGpuMatch || isExactCpuMatch) {
    source = 'Scaled Hardware Model (Interpolated)';
    confidenceLevel = 'Medium';
    if (confidenceReasons.length === 0) {
      confidenceReasons.push('Primary processor or graphics tier matched; secondary specs interpolated.');
    }
  } else {
    source = 'Heuristic Estimate (Incomplete Specs)';
    confidenceLevel = 'Low';
  }

  return {
    deviceCategory,
    gpuClass,
    cpuSingleScore,
    cpuMultiScore,
    gpuScore1080p,
    gpuScore1440p,
    gpuScore4k,
    gpuRtScore,
    gpuComputeScore,
    effectiveVramGb,
    totalRamGb,
    availableRamGb,
    isExactCpuMatch,
    isExactGpuMatch,
    isTgpKnown,
    thermalFactor,
    powerFactor,
    source,
    confidenceLevel,
    confidenceReasons,
    notes,
  };
}
