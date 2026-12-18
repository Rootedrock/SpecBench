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
  AssumedFieldInfo,
  ConfidenceLevel,
  DeviceCategory,
  GpuClass,
  IdentificationStates,
  OptimizationProfileId,
  PredictionSource,
  SystemProfile,
} from '../types/smartspec.js';

export interface EffectiveHardwareMetrics {
  deviceCategory: DeviceCategory;
  gpuClass: GpuClass;
  matchedCpuId: string | null;
  matchedGpuId: string | null;
  cpuSingleScore: number;
  cpuMultiScore: number;
  gpuScore1080p: number;
  gpuScore1440p: number;
  gpuScore4k: number;
  gpuRtScore: number;
  gpuComputeScore: number;
  // Separated memory budget (Fix #4)
  dedicatedVramGb: number;
  sharedGpuMemoryGb: number;
  gpuMemoryBudgetGb: number;
  effectiveVramGb: number; // Dedicated VRAM for dGPU, or bandwidth-discounted shared budget for iGPU
  totalRamGb: number;
  availableRamGb: number;
  isExactCpuMatch: boolean;
  isExactGpuMatch: boolean;
  isTgpKnown: boolean;
  thermalFactor: number; // 0.55 .. 1.04
  powerFactor: number;   // 0.45 .. 1.0
  identificationStates: IdentificationStates;
  assumedFields: AssumedFieldInfo[];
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
    raw.includes('hd graphics') ||
    raw.includes('vega') ||
    /(610|660|680|740|760|780|880|890)m\b/.test(raw) ||
    /(130|140)v\b/.test(raw) ||
    raw.includes('adreno') ||
    raw.includes('apple') ||
    raw.includes('mesa') ||
    raw.includes('radeon graphics')
  ) {
    return 'integrated';
  }
  return deviceCategory === 'laptop' ? 'laptop_dedicated' : 'desktop_dedicated';
}

export function deriveIdentificationStates(
  system: SystemProfile,
  isExactCpuMatch: boolean,
  isExactGpuMatch: boolean,
  gpuClass: GpuClass
): IdentificationStates {
  const deviceCategory: IdentificationStates['deviceCategory'] =
    system.deviceCategory === null
      ? 'unknown'
      : system.provenance.cpu === 'local_agent' || system.provenance.cpu === 'manual' || system.provenance.gpu === 'manual'
        ? 'verified'
        : system.identificationStates?.deviceCategory ?? 'estimated';

  const cpu: IdentificationStates['cpu'] =
    !system.cpu.model
      ? 'unknown'
      : system.provenance.cpu === 'local_agent' || system.provenance.cpu === 'manual'
        ? isExactCpuMatch
          ? 'verified'
          : 'matched'
        : isExactCpuMatch
          ? 'matched'
          : 'estimated';

  const gpu: IdentificationStates['gpu'] =
    !system.gpu.model && !system.gpu.rawRendererString
      ? 'unknown'
      : system.provenance.gpu === 'local_agent' || system.provenance.gpu === 'manual'
        ? isExactGpuMatch
          ? 'verified'
          : 'matched'
        : isExactGpuMatch
          ? 'matched'
          : 'estimated';

  const vram: IdentificationStates['vram'] =
    gpuClass === 'integrated'
      ? isExactGpuMatch
        ? 'matched'
        : 'estimated'
      : system.gpu.vramGb === null && !isExactGpuMatch
        ? 'unknown'
        : system.provenance.gpu === 'local_agent' || system.provenance.gpu === 'manual'
          ? 'verified'
          : isExactGpuMatch
            ? 'matched'
            : 'estimated';

  const ram: IdentificationStates['ram'] =
    system.ram.totalGb === null
      ? 'unknown'
      : system.ram.browserCapped || system.provenance.ram === 'browser'
        ? 'estimated'
        : 'verified';

  const displayRefresh: IdentificationStates['displayRefresh'] =
    system.display.refreshRateHz === null
      ? 'unknown'
      : system.display.refreshRateEstimated
        ? 'estimated'
        : 'verified';

  return { deviceCategory, cpu, gpu, vram, ram, displayRefresh };
}

/**
 * Computes hardware capability strictly separated by Desktop PC vs Laptop vs Integrated GPU.
 * Fixes #3, #4, #5: uses conservative fallbacks when specs are missing, records every assumed field,
 * separates iGPU shared RAM from dedicated VRAM, and tracks Verified/Matched/Estimated states.
 */
export function computeEffectiveHardware(
  system: SystemProfile,
  profileId: OptimizationProfileId
): EffectiveHardwareMetrics {
  const deviceCategory = resolveDeviceCategory(system);
  const gpuClass = resolveGpuClass(system, deviceCategory);
  const notes: string[] = [];
  const confidenceReasons: string[] = [];
  const assumedFields: AssumedFieldInfo[] = [];

  if (system.deviceCategory === null) {
    assumedFields.push({
      field: 'Device Category',
      assumedValue: deviceCategory === 'laptop' ? 'Laptop (inferred)' : 'Desktop PC (inferred)',
      reason: 'Browser did not confirm chassis type; confirm Desktop vs Laptop.',
    });
  }

  // 1. CPU scoring (Desktop vs Laptop separated)
  const cpuMatch =
    (system.cpu.benchmarkId &&
      (DESKTOP_CPUS.find((c) => c.id === system.cpu.benchmarkId)
        ? { id: system.cpu.benchmarkId, exactMatch: true, desktop: DESKTOP_CPUS.find((c) => c.id === system.cpu.benchmarkId) }
        : LAPTOP_CPUS.find((c) => c.id === system.cpu.benchmarkId)
          ? { id: system.cpu.benchmarkId, exactMatch: true, laptop: LAPTOP_CPUS.find((c) => c.id === system.cpu.benchmarkId) }
          : null)) ||
    matchCpuBenchmark(system.cpu.model, deviceCategory);

  // Conservative unknown CPU baseline (Fix #5: never silently assume high-end desktop performance)
  let cpuSingleScore = 62;
  let cpuMultiScore = 54;
  let isExactCpuMatch = false;
  let matchedCpuId: string | null = cpuMatch?.id ?? null;

  if (cpuMatch?.desktop && deviceCategory === 'desktop') {
    cpuSingleScore = cpuMatch.desktop.singleCoreScore;
    cpuMultiScore = cpuMatch.desktop.multiCoreScore;
    isExactCpuMatch = true;
  } else if (cpuMatch?.laptop) {
    cpuSingleScore = cpuMatch.laptop.singleCoreScoreAtBaseTdp;
    cpuMultiScore = cpuMatch.laptop.multiCoreScoreAtBaseTdp;
    isExactCpuMatch = true;
  } else if (cpuMatch?.desktop && deviceCategory === 'laptop') {
    cpuSingleScore = Math.round(cpuMatch.desktop.singleCoreScore * 0.84);
    cpuMultiScore = Math.round(cpuMatch.desktop.multiCoreScore * 0.78);
    confidenceReasons.push('CPU matched desktop table while device is Laptop; mobile power-limit scaling applied.');
  } else {
    const threads = system.cpu.threads;
    const clock = system.cpu.maxClockGhz ?? system.cpu.baseClockGhz;
    const mobilePenalty = deviceCategory === 'laptop' ? 0.85 : 1.0;
    if (threads !== null && clock !== null) {
      cpuSingleScore = Math.round(Math.min(125, 42 + clock * 9) * mobilePenalty);
      cpuMultiScore = Math.round(Math.min(180, 24 + threads * 4.8) * mobilePenalty);
    } else if (threads !== null) {
      cpuSingleScore = Math.round(Math.min(95, 48 + Math.min(threads, 16) * 2.2) * mobilePenalty);
      cpuMultiScore = Math.round(Math.min(140, 24 + threads * 4.5) * mobilePenalty);
    }
    assumedFields.push({
      field: 'CPU Performance Tier',
      assumedValue: `Conservative ${cpuSingleScore} single / ${cpuMultiScore} multi (${threads ?? 'unknown'} threads)`,
      reason: 'Exact CPU model not exposed or unmatched; using conservative tier until confirmed.',
    });
    confidenceReasons.push('CPU model unknown/unmatched; conservative fallback scores used.');
  }

  // 2. RAM metrics (checked before iGPU shared memory budget)
  const ramUnknown = system.ram.totalGb === null;
  const totalRamGb = system.ram.totalGb ?? 8;
  if (ramUnknown) {
    assumedFields.push({
      field: 'Installed RAM',
      assumedValue: '8 GB (conservative baseline)',
      reason: 'Browser did not report navigator.deviceMemory; confirm your actual RAM.',
    });
    confidenceReasons.push('Installed RAM unknown; conservatively assumed 8 GB.');
  } else if (system.ram.browserCapped) {
    assumedFields.push({
      field: 'Installed RAM',
      assumedValue: `${totalRamGb} GB (browser cap)`,
      reason: 'Browsers cap deviceMemory at 8 GB even on 16/32/64 GB machines.',
    });
    confidenceReasons.push('RAM reported by browser is capped at 8 GB; real capacity may be higher.');
  }

  const availableRamGb =
    system.ram.availableGb ??
    Number((totalRamGb * (system.ram.utilizationPercent ? 1 - system.ram.utilizationPercent / 100 : 0.7)).toFixed(1));

  // 3. GPU scoring (Desktop vs Laptop vs Integrated strictly separated)
  const matchedGpu =
    (system.gpu.benchmarkId &&
      (DESKTOP_GPUS.find((g) => g.id === system.gpu.benchmarkId)
        ? { id: system.gpu.benchmarkId, kind: 'desktop_dedicated' as const, desktop: DESKTOP_GPUS.find((g) => g.id === system.gpu.benchmarkId) }
        : LAPTOP_GPUS.find((g) => g.id === system.gpu.benchmarkId)
          ? { id: system.gpu.benchmarkId, kind: 'laptop_dedicated' as const, laptop: LAPTOP_GPUS.find((g) => g.id === system.gpu.benchmarkId) }
          : INTEGRATED_GPUS.find((g) => g.id === system.gpu.benchmarkId)
            ? { id: system.gpu.benchmarkId, kind: 'integrated' as const, integrated: INTEGRATED_GPUS.find((g) => g.id === system.gpu.benchmarkId) }
            : null)) ||
    matchGpuBenchmark(system.gpu.model || system.gpu.rawRendererString, gpuClass);

  // Conservative unknown GPU baselines (Fix #5)
  let gpuScore1080p = gpuClass === 'integrated' ? 16 : deviceCategory === 'laptop' ? 52 : 65;
  let gpuScore1440p = Math.round(gpuScore1080p * 0.82);
  let gpuScore4k = Math.round(gpuScore1080p * 0.62);
  let gpuRtScore = gpuClass === 'integrated' ? 4 : Math.round(gpuScore1080p * 0.65);
  let gpuComputeScore = Math.round(gpuScore1080p * 0.9);
  let dedicatedVramGb = 0;
  let sharedGpuMemoryGb = Number(Math.min(totalRamGb * 0.5, 8).toFixed(1));
  let gpuMemoryBudgetGb = sharedGpuMemoryGb;
  let effectiveVramGb = gpuClass === 'integrated' ? 0 : 4;
  let isExactGpuMatch = false;
  let matchedGpuId: string | null = matchedGpu?.id ?? null;
  let isTgpKnown = deviceCategory === 'desktop' || gpuClass === 'integrated';

  if (matchedGpu?.kind === 'desktop_dedicated' && matchedGpu.desktop) {
    const g = matchedGpu.desktop;
    gpuScore1080p = g.rasterScore1080p;
    gpuScore1440p = g.rasterScore1440p;
    gpuScore4k = g.rasterScore4k;
    gpuRtScore = g.rtScore;
    gpuComputeScore = g.computeScore;
    dedicatedVramGb = system.gpu.dedicatedVramGb ?? system.gpu.vramGb ?? g.vramGb;
    gpuMemoryBudgetGb = dedicatedVramGb;
    effectiveVramGb = dedicatedVramGb;
    isExactGpuMatch = true;
  } else if (matchedGpu?.kind === 'laptop_dedicated' && matchedGpu.laptop) {
    const g = matchedGpu.laptop;
    isExactGpuMatch = true;
    dedicatedVramGb = system.gpu.dedicatedVramGb ?? system.gpu.vramGb ?? g.vramGb;
    gpuMemoryBudgetGb = dedicatedVramGb;
    effectiveVramGb = dedicatedVramGb;

    const tgp = system.laptop.gpuTgpWatts;
    if (tgp !== null && tgp > 0) {
      isTgpKnown = true;
      const effectiveTgp =
        tgp + (system.laptop.dynamicBoostSupported ? Math.min(system.laptop.dynamicBoostWatts ?? 15, g.dynamicBoostMaxWatts) * 0.55 : 0);
      const ratio = Math.max(0.45, Math.min(1.18, Math.pow(effectiveTgp / g.referenceTgpWatts, 0.58)));
      gpuScore1080p = Math.round(g.rasterScore1080pAtRefTgp * ratio);
      gpuScore1440p = Math.round(g.rasterScore1440pAtRefTgp * ratio);
      gpuScore4k = Math.round(gpuScore1440p * 0.78);
      gpuRtScore = Math.round(g.rtScoreAtRefTgp * ratio);
      gpuComputeScore = Math.round(g.computeScoreAtRefTgp * ratio);
      notes.push(`Laptop GPU scaled to ${tgp}W TGP (ref ${g.referenceTgpWatts}W) via power-curve model.`);
    } else {
      isTgpKnown = false;
      gpuScore1080p = Math.round(g.rasterScore1080pAtRefTgp * 0.82);
      gpuScore1440p = Math.round(g.rasterScore1440pAtRefTgp * 0.82);
      gpuScore4k = Math.round(gpuScore1440p * 0.76);
      gpuRtScore = Math.round(g.rtScoreAtRefTgp * 0.82);
      gpuComputeScore = Math.round(g.computeScoreAtRefTgp * 0.82);
      assumedFields.push({
        field: 'Laptop GPU TGP',
        assumedValue: `~${Math.round(g.referenceTgpWatts * 0.82)}W conservative chassis limit`,
        reason: 'Manufacturer TGP was not provided; two laptops with identical GPU names vary sharply by wattage.',
      });
      confidenceReasons.push('Laptop GPU TGP is Unknown; conservatively modeled below reference TGP.');
    }
  } else if (matchedGpu?.kind === 'integrated' && matchedGpu.integrated) {
    const g = matchedGpu.integrated;
    isExactGpuMatch = true;
    const dualChannelFactor =
      system.ram.channelConfig === 'single' ? 0.68 : system.ram.channelConfig === 'dual' ? 1.05 : 0.9;
    gpuScore1080p = Math.round(g.rasterScore1080p * dualChannelFactor);
    gpuScore1440p = Math.round(gpuScore1080p * 0.72);
    gpuScore4k = Math.round(gpuScore1080p * 0.48);
    gpuRtScore = 4;
    gpuComputeScore = Math.round(g.computeScore * dualChannelFactor);
    // Fix #4: Integrated GPU has 0 dedicated VRAM and relies on shared system RAM
    dedicatedVramGb = 0;
    sharedGpuMemoryGb = system.gpu.sharedGpuMemoryGb ?? Number(Math.min(availableRamGb * 0.6, totalRamGb * 0.5, 8).toFixed(1));
    gpuMemoryBudgetGb = sharedGpuMemoryGb;
    // Bandwidth-adjusted usable texture/render-target budget (never pretends shared DDR is fast GDDR6!)
    effectiveVramGb = Number(Math.min(sharedGpuMemoryGb, totalRamGb >= 16 ? 4.0 : totalRamGb >= 8 ? 2.0 : 1.0).toFixed(1));
    notes.push(
      `Integrated GPU has 0 GB dedicated VRAM and shares ${sharedGpuMemoryGb} GB from ${totalRamGb} GB system RAM (bandwidth-constrained vs GDDR6).`
    );
    if (system.ram.channelConfig === 'single') {
      notes.push('Single-channel RAM detected: integrated GPU bandwidth is reduced by ~30%.');
    }
  } else {
    if (gpuClass === 'integrated') {
      dedicatedVramGb = 0;
      gpuMemoryBudgetGb = sharedGpuMemoryGb;
      effectiveVramGb = Number(Math.min(sharedGpuMemoryGb, totalRamGb >= 16 ? 3.0 : 1.5).toFixed(1));
    } else {
      dedicatedVramGb = system.gpu.vramGb ?? 4;
      gpuMemoryBudgetGb = dedicatedVramGb;
      effectiveVramGb = dedicatedVramGb;
    }
    assumedFields.push({
      field: 'GPU Benchmark Tier',
      assumedValue: `Conservative index ${gpuScore1080p} (${effectiveVramGb} GB ${gpuClass === 'integrated' ? 'shared' : 'dedicated'})`,
      reason: 'GPU string could not be matched to a verified benchmark entry.',
    });
    confidenceReasons.push('GPU model not matched in benchmark dataset; using conservative heuristic tier.');
  }

  // 4. Thermal & Power scaling
  let thermalFactor = 1.0;
  let powerFactor = 1.0;

  if (deviceCategory === 'laptop') {
    if (system.laptop.hybridGraphics === 'optimus_hybrid') {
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

  if (system.display.refreshRateEstimated && system.display.refreshRateHz !== null) {
    assumedFields.push({
      field: 'Display Refresh Rate',
      assumedValue: `~${system.display.refreshRateHz} Hz (browser rAF estimate)`,
      reason: 'Browser requestAnimationFrame timing is approximate; confirm monitor Hz manually.',
    });
  }

  const identificationStates = deriveIdentificationStates(system, isExactCpuMatch, isExactGpuMatch, gpuClass);

  // 5. Prediction Source & Confidence Level
  let source: PredictionSource = 'Heuristic Estimate (Incomplete Specs)';
  let confidenceLevel: ConfidenceLevel = 'Low';

  const hasVerifiedCore =
    identificationStates.cpu === 'verified' &&
    identificationStates.gpu === 'verified' &&
    identificationStates.ram === 'verified';

  if (hasVerifiedCore && isTgpKnown && system.deviceCategory !== null) {
    source = 'Benchmark Dataset (Matched Hardware)';
    confidenceLevel = 'High';
    confidenceReasons.push('Verified CPU, GPU, RAM, device form factor, and power profile matched against benchmark tables.');
  } else if ((isExactGpuMatch || isExactCpuMatch) && !ramUnknown) {
    source = 'Scaled Hardware Model (Interpolated)';
    confidenceLevel = 'Medium';
    if (confidenceReasons.length === 0) {
      confidenceReasons.push('Primary processor or graphics tier matched; secondary specs or browser-capped RAM estimated.');
    }
  } else {
    source = 'Heuristic Estimate (Incomplete Specs)';
    confidenceLevel = 'Low';
  }

  return {
    deviceCategory,
    gpuClass,
    matchedCpuId,
    matchedGpuId,
    cpuSingleScore,
    cpuMultiScore,
    gpuScore1080p,
    gpuScore1440p,
    gpuScore4k,
    gpuRtScore,
    gpuComputeScore,
    dedicatedVramGb,
    sharedGpuMemoryGb,
    gpuMemoryBudgetGb,
    effectiveVramGb,
    totalRamGb,
    availableRamGb,
    isExactCpuMatch,
    isExactGpuMatch,
    isTgpKnown,
    thermalFactor,
    powerFactor,
    identificationStates,
    assumedFields,
    source,
    confidenceLevel,
    confidenceReasons,
    notes,
  };
}
