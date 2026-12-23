import {
  findCalibrationObservation,
  getCalibrationObservationsForGame,
} from '../data/benchmarkObservations.js';
import { DESKTOP_CPUS, LAPTOP_CPUS, LAPTOP_GPUS } from '../data/benchmarks.js';
import type {
  ApplicationEntry,
  BottleneckDetail,
  OptimizationProfileId,
  PerformancePrediction,
  PresetTier,
  ResolutionTier,
  SystemProfile,
} from '../types/smartspec.js';
import type { EffectiveHardwareMetrics } from './hardwareScoring.js';

export interface PredictionOptions {
  /** Override preset tier to compare predictions under identical benchmark settings */
  presetTier?: PresetTier;
  /** Disable temporal upscaling (DLSS/FSR/XeSS) to evaluate native rendering */
  disableUpscaling?: boolean;
  /** Disable ray tracing */
  disableRayTracing?: boolean;
}

const PRESET_GPU_SCALE: Record<PresetTier, number> = {
  low: 1.28,
  medium: 1.12,
  high: 1.0,
  ultra: 0.85,
};

const PRESET_CPU_SCALE: Record<PresetTier, number> = {
  low: 1.08,
  medium: 1.03,
  high: 1.0,
  ultra: 0.96,
};

const PRESET_VRAM_MULT: Record<PresetTier, number> = {
  low: 0.78,
  medium: 0.9,
  high: 1.0,
  ultra: 1.16,
};

function getResolutionTier(system: SystemProfile): ResolutionTier {
  const h = system.display.heightPx ?? 1080;
  if (h >= 2100) return '4k';
  if (h >= 1400) return '1440p';
  if (h <= 768) return '720p';
  return '1080p';
}

function getGameResolutionScale(app: ApplicationEntry, res: ResolutionTier): { pixelScale: number; vramResMult: number } {
  // Fix #8: Use per-game resolution scaling curves when defined; otherwise derive from GPU vs CPU weight
  const gpuW = app.workloadWeights.gpuWeight;
  const customScale = app.resolutionScaling?.[res];
  if (typeof customScale === 'number') {
    const vramResMult = res === '4k' ? 1.4 : res === '1440p' ? 1.2 : res === '720p' ? 0.84 : 1.0;
    return { pixelScale: customScale, vramResMult };
  }

  // GPU-heavy AAA titles drop steeply at 1440p/4K; CPU-bound titles drop much less
  const defaultCurves: Record<ResolutionTier, number> = {
    '720p': 1 + gpuW * 0.42,
    '1080p': 1.0,
    '1440p': 1 - gpuW * 0.37,
    '4k': 1 - gpuW * 0.72,
  };
  const vramResMult = res === '4k' ? 1.42 : res === '1440p' ? 1.2 : res === '720p' ? 0.85 : 1.0;
  return { pixelScale: Math.max(0.28, defaultCurves[res]), vramResMult };
}

function getProfileTuning(
  profileId: OptimizationProfileId,
  app: ApplicationEntry,
  gpuSupportsUpscaling: boolean,
  options?: PredictionOptions
): { gpuScale: number; cpuScale: number; vramMult: number; proMult: number } {
  if (options?.presetTier && app.kind === 'game') {
    const gameUpscale = !options.disableUpscaling && gpuSupportsUpscaling
      ? (app.upscalerCompatibility?.typicalUpscaleGain ?? 1.22)
      : 1.0;
    const presetFactor = app.presetScale?.[options.presetTier] ?? PRESET_GPU_SCALE[options.presetTier];
    return {
      gpuScale: presetFactor * gameUpscale,
      cpuScale: PRESET_CPU_SCALE[options.presetTier],
      vramMult: PRESET_VRAM_MULT[options.presetTier],
      proMult: 1.0,
    };
  }

  // Fix #1: Per-game upscaling improvement rather than universal 28%
  const gameUpscale = !options?.disableUpscaling ? (app.upscalerCompatibility?.typicalUpscaleGain ?? 1.22) : 1.0;
  const effectiveUpscale = !options?.disableUpscaling && gpuSupportsUpscaling ? gameUpscale : 1.0;

  switch (profileId) {
    case 'max_fps':
    case 'performance_mode':
      return {
        gpuScale: app.kind === 'game' ? (gpuSupportsUpscaling ? effectiveUpscale * 1.12 : 1.22) : 1.06,
        cpuScale: 1.1,
        vramMult: 0.82,
        proMult: 1.06,
      };
    case 'balanced':
    case 'balanced_mode':
      return {
        gpuScale: app.kind === 'game' ? (gpuSupportsUpscaling ? Math.max(1.08, effectiveUpscale * 0.92) : 1.08) : 1.0,
        cpuScale: 1.02,
        vramMult: 0.94,
        proMult: 1.0,
      };
    case 'max_quality':
      return {
        gpuScale: app.kind === 'game' ? 0.86 : 1.0,
        cpuScale: 0.96,
        vramMult: 1.16,
        proMult: 1.0,
      };
    case 'battery_saver_mode':
      return {
        gpuScale: 0.82,
        cpuScale: 0.88,
        vramMult: 0.76,
        proMult: 0.78,
      };
  }
}

function combinePipelineFps(gpuFps: number, cpuFps: number): number {
  const p = 3.2;
  const inv = Math.pow(1 / Math.max(1, gpuFps), p) + Math.pow(1 / Math.max(1, cpuFps), p);
  return Math.pow(inv, -1 / p);
}

function getCpuSingleBaseline(cpuId: string): number {
  const d = DESKTOP_CPUS.find((c) => c.id === cpuId);
  if (d) return d.singleCoreScore;
  const l = LAPTOP_CPUS.find((c) => c.id === cpuId);
  if (l) return l.singleCoreScoreAtBaseTdp;
  return 100;
}

/**
 * Fix #7: Independent 1% low prediction model based on empirical ratios,
 * CPU scheduling headroom, memory bandwidth, storage streaming, and thermal throttling.
 */
function predictIndependentOnePercentLow(
  system: SystemProfile,
  app: ApplicationEntry,
  hw: EffectiveHardwareMetrics,
  avgFps: number,
  rawPipelineFps: number,
  cpuFps: number,
  vramPenalty: number,
  ramPenalty: number,
  empiricalLowRatio: number | null,
  empiricalSampleCount = 0
): number {
  const categoryRatio =
    app.category === 'FPS & Tactical Shooters' || app.category === 'Competitive Games'
      ? 0.7
      : app.requirements.prefersNvme
        ? 0.76
        : 0.8;

  // Blend when only a single noisy calibration 1% low point exists across tiers
  let baseRatio =
    empiricalLowRatio === null
      ? categoryRatio
      : empiricalSampleCount === 1
        ? empiricalLowRatio * 0.45 + categoryRatio * 0.55
        : empiricalLowRatio;

  // CPU scheduling saturation strongly compresses 1% lows; 3D V-Cache lifts frame-time floor
  const has3dVCache = /3d v-cache|x3d/i.test(`${system.cpu.architecture ?? ''} ${system.cpu.model ?? ''}`);
  const cpuRatioToPipeline = cpuFps / Math.max(1, rawPipelineFps);
  const cpuSchedulingAdj =
    (cpuRatioToPipeline < 1.15 ? 0.88 : cpuRatioToPipeline > 1.5 ? 1.04 : 1.0) * (has3dVCache ? 1.05 : 1.0);

  // Memory bandwidth & capacity contention
  const channelAdj =
    system.ram.channelConfig === 'single' ? 0.84 : system.ram.channelConfig === 'quad' ? 1.03 : 1.0;
  const memContentionAdj = Math.min(vramPenalty, ramPenalty) < 1 ? 0.78 : 1.0;

  // Storage asset streaming hitches (HDD on streaming-heavy games tanks 1% lows)
  const storageAdj =
    system.storage.type === 'HDD' && app.requirements.prefersNvme
      ? 0.76
      : system.storage.type === 'SATA SSD' && app.workloadWeights.storageSensitivity === 'high'
        ? 0.95
        : 1.0;

  // Thermal clock throttling variance
  const thermalAdj = hw.thermalFactor < 0.85 ? 0.88 : hw.thermalFactor < 0.95 ? 0.95 : 1.0;

  const finalRatio = Math.max(
    0.42,
    Math.min(0.93, baseRatio * cpuSchedulingAdj * channelAdj * memContentionAdj * storageAdj * thermalAdj)
  );
  return Math.max(4, Math.min(avgFps, Math.round(avgFps * finalRatio)));
}

function isLegacyPreMeshShaderGpu(gpuModel: string | null): boolean {
  if (!gpuModel) return false;
  return /\bgt\s*(?:710|730|1030)\b|\bgtx\s*(?:7\d{2}|9\d{2}|10\d{2})\b|\brx\s*(?:4\d{2}|5\d{2})\b|\bhd graphics\s*(?:4\d{3}|5\d{2}|6\d{2})\b|\buhd graphics\s*6\d{2}\b/i.test(
    gpuModel
  );
}

/**
 * Section 6 & Fixes #1, #4, #7, #8:
 * Empirically anchored, game-scaled, confidence-calibrated Performance Predictions.
 */
export function predictPerformance(
  system: SystemProfile,
  app: ApplicationEntry,
  hw: EffectiveHardwareMetrics,
  _bottleneck: BottleneckDetail,
  profileId: OptimizationProfileId,
  options?: PredictionOptions
): PerformancePrediction {
  const req = app.requirements;
  const w = app.workloadWeights;
  const limitations: string[] = [];
  const resTier = getResolutionTier(system);

  if (hw.gpuScore1080p < req.minGpuScore1080p) {
    limitations.push(`GPU compute/raster index (${hw.gpuScore1080p}) is below minimum baseline (${req.minGpuScore1080p}).`);
  }
  if (hw.cpuSingleScore < req.minCpuSingle || hw.cpuMultiScore < req.minCpuMulti) {
    limitations.push(`CPU throughput falls short of ${app.name} minimum processor requirements.`);
  }
  if (hw.totalRamGb < req.minRamGb) {
    limitations.push(`System RAM (${hw.totalRamGb} GB) is below minimum ${req.minRamGb} GB requirement.`);
  }
  if (hw.gpuClass === 'integrated' && req.minVramGb > hw.effectiveVramGb) {
    limitations.push(
      `Integrated GPU has 0 GB dedicated VRAM (effective shared DDR budget ~${hw.effectiveVramGb} GB vs ${req.minVramGb} GB minimum VRAM).`
    );
  } else if (hw.effectiveVramGb < req.minVramGb) {
    limitations.push(`Dedicated VRAM (${hw.effectiveVramGb} GB) is below minimum ${req.minVramGb} GB; expect texture downscaling or stutter.`);
  }
  if (system.storage.type === 'HDD' && req.prefersNvme) {
    limitations.push('HDD storage will noticeably slow asset streaming, shader caching, and project loads vs NVMe SSD.');
  }
  if (hw.deviceCategory === 'laptop' && system.laptop.acAdapterConnected === false) {
    limitations.push('Battery power limits active; connect AC adapter for full hardware performance.');
  }
  if (
    app.kind === 'game' &&
    app.category === 'AAA Games' &&
    w.supportsRayTracing &&
    req.recommendedVramGb >= 8 &&
    isLegacyPreMeshShaderGpu(system.gpu.model)
  ) {
    limitations.push(
      `GPU "${system.gpu.model}" lacks DirectX 12 Ultimate / hardware Mesh Shader & RT cores; modern UE5/DX12_2 AAA titles may fail to launch or require fallback shaders.`
    );
  }

  let compatibilityStatus: PerformancePrediction['compatibilityStatus'] = 'Optimal';
  if (
    hw.gpuScore1080p < req.minGpuScore1080p * 0.8 ||
    hw.totalRamGb < req.minRamGb * 0.85 ||
    (hw.gpuClass !== 'integrated' && hw.effectiveVramGb < req.minVramGb * 0.7) ||
    (hw.gpuClass === 'integrated' && req.minVramGb >= 6)
  ) {
    compatibilityStatus = 'Below Minimum';
  } else if (limitations.length > 0) {
    compatibilityStatus = 'Playable with Compromises';
  } else if (
    hw.gpuScore1080p < req.recommendedGpuScore1080p ||
    hw.totalRamGb < req.recommendedRamGb
  ) {
    compatibilityStatus = 'Playable / Capable';
  }

  const { pixelScale, vramResMult } = getGameResolutionScale(app, resTier);
  const gpuHasUpscaler =
    (system.gpu.supportsDlss && w.supportsDlss) ||
    (system.gpu.supportsFsr && w.supportsFsr) ||
    (system.gpu.supportsXess && w.supportsXess);
  const tuning = getProfileTuning(profileId, app, gpuHasUpscaler, options);

  // Calibrated Memory Footprint
  const baseRamFootprint =
    app.kind === 'game'
      ? req.minRamGb * 0.52 + (req.recommendedRamGb - req.minRamGb) * 0.32
      : req.recommendedRamGb * 0.72;
  const estimatedRamUsageGb = Number(
    Math.min(hw.totalRamGb * 0.95, Math.max(0.8, baseRamFootprint)).toFixed(1)
  );

  const baseVramFootprint =
    req.minVramGb * 0.45 + (req.recommendedVramGb - req.minVramGb) * 0.55;
  const estimatedVramRequiredGb = Number(
    Math.max(0.6, baseVramFootprint * tuning.vramMult * vramResMult).toFixed(1)
  );

  const sharedMemoryNote =
    hw.gpuClass === 'integrated'
      ? `0 GB dedicated VRAM • ~${hw.sharedGpuMemoryGb} GB shared system RAM (${hw.totalRamGb} GB total, ${hw.availableRamGb} GB available).`
      : undefined;

  const confidenceReasons = [...hw.confidenceReasons];
  if (app.isCustom) {
    confidenceReasons.push('Custom application uses user-specified workload characteristics rather than empirical benchmarks.');
  }

  if (app.kind === 'game') {
    const baseFps = app.baselineFps1080pHigh ?? 75;
    const activeGpuScore =
      resTier === '4k' ? hw.gpuScore4k : resTier === '1440p' ? hw.gpuScore1440p : hw.gpuScore1080p;

    // Check Dataset 2 for a direct or nearby measured observation (Fix #1 & #2)
    const directObs = findCalibrationObservation(app.id, hw.matchedGpuId, resTier);
    const gameObsList = getCalibrationObservationsForGame(app.id);
    const lowObsList = gameObsList.filter((o): o is typeof o & { onePercentLowFps: number } => o.onePercentLowFps !== null);
    const empiricalLowRatio =
      directObs && directObs.onePercentLowFps !== null
        ? directObs.onePercentLowFps / Math.max(1, directObs.averageFps)
        : lowObsList.length > 0
          ? lowObsList.reduce((sum, o) => sum + o.onePercentLowFps / Math.max(1, o.averageFps), 0) / lowObsList.length
          : null;

    let gpuFps: number;
    let source = app.isCustom ? ('Heuristic Estimate (Incomplete Specs)' as const) : hw.source;

    if (directObs && !app.isCustom) {
      // Anchor directly to measured benchmark FPS!
      const obsResScale = getGameResolutionScale(app, directObs.resolution).pixelScale;
      const targetResRatio = pixelScale / Math.max(0.2, obsResScale);

      // Adjust for laptop TGP delta if benchmark used a specific TGP
      let tgpAdj = 1.0;
      if (directObs.gpuClass === 'laptop_dedicated' && directObs.laptopTgpWatts && system.laptop.gpuTgpWatts) {
        const refLap = LAPTOP_GPUS.find((g) => g.id === directObs.gpuId);
        if (refLap) {
          tgpAdj = Math.max(0.5, Math.min(1.18, Math.pow(system.laptop.gpuTgpWatts / directObs.laptopTgpWatts, 0.58)));
        }
      }

      const obsPresetRatio = app.presetScale?.[directObs.presetTier] ?? PRESET_GPU_SCALE[directObs.presetTier] ?? 1.0;
      const qualityFactor = app.presetScale?.ultra ?? PRESET_GPU_SCALE.ultra;
      const profileRelativeToObs = options?.presetTier
        ? tuning.gpuScale / obsPresetRatio
        : (profileId === 'max_quality' ? qualityFactor / obsPresetRatio : tuning.gpuScale / obsPresetRatio);
      gpuFps = directObs.averageFps * targetResRatio * tgpAdj * hw.thermalFactor * hw.powerFactor * profileRelativeToObs;
      if (hw.confidenceLevel === 'High') {
        source = 'Benchmark Dataset (Matched Measurement)';
      }
      const lowTxt = directObs.onePercentLowFps !== null ? `${directObs.onePercentLowFps} 1% low` : directObs.minimumFps ? `${directObs.minimumFps} min` : '1% low N/A';
      confidenceReasons.push(
        `Anchored to ${directObs.sourceName} (${directObs.resolution} ${directObs.preset}: ${directObs.averageFps} avg / ${lowTxt}).`
      );
    } else {
      gpuFps = baseFps * (activeGpuScore / 100) * pixelScale * tuning.gpuScale;
    }

    const cpuWeightSum = Math.max(0.05, w.cpuSingleWeight + w.cpuMultiWeight);
    const has3dVCache = /3d v-cache|x3d/i.test(`${system.cpu.architecture ?? ''} ${system.cpu.model ?? ''}`);
    const cpuComposite =
      ((hw.cpuSingleScore * (w.cpuSingleWeight / cpuWeightSum) +
        hw.cpuMultiScore * (w.cpuMultiWeight / cpuWeightSum)) /
        100) *
      (has3dVCache ? 1.08 : 1.0);
    const cpuHeadroomFactor = 1.05 + w.gpuWeight * 0.65;
    let cpuFps = baseFps * cpuHeadroomFactor * cpuComposite * tuning.cpuScale;

    if (directObs) {
      const obsCpuBaseline = getCpuSingleBaseline(directObs.cpuId) / 100;
      const cpuScaleRelToObs = cpuComposite / Math.max(0.4, obsCpuBaseline);
      cpuFps = Math.max(cpuFps, directObs.averageFps * 1.15 * cpuScaleRelToObs * tuning.cpuScale);
    }

    const prePenaltyFps = combinePipelineFps(gpuFps, cpuFps);

    // Memory capacity penalties
    const vramPenalty =
      hw.effectiveVramGb < estimatedVramRequiredGb
        ? Math.max(0.55, hw.effectiveVramGb / Math.max(0.5, estimatedVramRequiredGb))
        : 1.0;
    const ramPenalty =
      hw.totalRamGb < req.minRamGb
        ? Math.max(0.58, hw.totalRamGb / Math.max(1, req.minRamGb))
        : 1.0;

    const rawPipelineFps = prePenaltyFps * vramPenalty * ramPenalty;

    const stallFactor = vramPenalty < 1 || ramPenalty < 1 ? 0.93 : 1.0;
    const capRatioGpu = Math.min(0.99, Math.max(0.22, (prePenaltyFps / Math.max(1, gpuFps)) * stallFactor));
    const capRatioCpu = Math.min(0.98, Math.max(0.18, (prePenaltyFps / Math.max(1, cpuFps)) * stallFactor));

    let avgFps = Math.round(rawPipelineFps);
    if (app.engineFpsCap) {
      avgFps = Math.min(avgFps, app.engineFpsCap);
    }
    if (profileId === 'battery_saver_mode') {
      avgFps = Math.min(avgFps, 40);
    }
    avgFps = Math.max(8, Math.min(480, avgFps));

    const capScaling = rawPipelineFps > 0 ? Math.min(1, avgFps / rawPipelineFps) : 1;
    const expectedGpuUtilization = Math.round(Math.min(99, capRatioGpu * 98 * capScaling));
    const expectedCpuUtilization = Math.round(Math.min(98, capRatioCpu * 92 * capScaling));

    const spread = hw.confidenceLevel === 'High' ? 0.08 : hw.confidenceLevel === 'Medium' ? 0.14 : 0.22;
    const uncertaintyPercent = Math.round(spread * 100);
    const estimatedFpsMin = Math.max(6, Math.round(avgFps * (1 - spread)));
    const estimatedFpsMax = app.engineFpsCap
      ? Math.min(app.engineFpsCap, Math.round(avgFps * (1 + spread)))
      : Math.round(avgFps * (1 + spread));

    const estimated1PercentLow = predictIndependentOnePercentLow(
      system,
      app,
      hw,
      avgFps,
      rawPipelineFps,
      cpuFps,
      vramPenalty,
      ramPenalty,
      empiricalLowRatio,
      lowObsList.length
    );

    return {
      workloadKind: 'game',
      estimatedFpsMin,
      estimatedFpsMax,
      estimatedFpsAvg: avgFps,
      estimated1PercentLow,
      isEstimatedFps: true,
      uncertaintyPercent,
      expectedGpuUtilization,
      expectedCpuUtilization,
      estimatedRamUsageGb,
      estimatedVramRequiredGb,
      sharedMemoryNote,
      compatibilityStatus,
      compatibilityLimitations: limitations,
      source,
      confidenceLevel: app.isCustom ? 'Low' : hw.confidenceLevel,
      confidenceReasons,
      assumedFields: hw.assumedFields,
      matchedObservation: directObs ?? undefined,
      disclaimer:
        `Estimated FPS (±${uncertaintyPercent}% uncertainty window): modeled from benchmark tables, game resolution scaling, memory budgets, and TGP/thermal rules — not a guaranteed measurement.`,
    };
  }

  // Professional workload prediction
  const gpuRatio = hw.gpuComputeScore / Math.max(20, req.recommendedGpuScore1080p);
  const cpuSingleRatio = hw.cpuSingleScore / Math.max(20, req.recommendedCpuSingle);
  const cpuMultiRatio = hw.cpuMultiScore / Math.max(20, req.recommendedCpuMulti);
  const weightedCapacity =
    gpuRatio * w.gpuWeight + cpuSingleRatio * w.cpuSingleWeight + cpuMultiRatio * w.cpuMultiWeight;

  const memoryPenalty = hw.totalRamGb < req.recommendedRamGb ? Math.max(0.68, hw.totalRamGb / req.recommendedRamGb) : 1.0;
  const vramPenalty =
    hw.effectiveVramGb < req.minVramGb ? Math.max(0.65, hw.effectiveVramGb / Math.max(1, req.minVramGb)) : 1.0;

  const renderIndex = Math.max(
    10,
    Math.min(100, Math.round(weightedCapacity * 74 * memoryPenalty * vramPenalty * tuning.proMult))
  );

  const expectedGpuUtilization = Math.round(
    Math.min(98, Math.max(15, (w.gpuWeight * 95 + 15) * (profileId === 'battery_saver_mode' ? 0.78 : 1)))
  );
  const expectedCpuUtilization = Math.round(
    Math.min(
      98,
      Math.max(22, ((w.cpuSingleWeight + w.cpuMultiWeight) * 95 + 20) * (profileId === 'battery_saver_mode' ? 0.78 : 1))
    )
  );

  let renderPerformanceTier = 'Workstation Elite';
  let relativeSpeedupLabel = 'Fast real-time playback & rapid exports';
  if (renderIndex < 40) {
    renderPerformanceTier = 'Entry / Proxy Recommended';
    relativeSpeedupLabel = 'Use 1/4 preview proxies & background compile limits';
  } else if (renderIndex < 65) {
    renderPerformanceTier = 'Mainstream Capable';
    relativeSpeedupLabel = 'Smooth 1080p workflows; 1/2 preview recommended for 4K/complex scenes';
  } else if (renderIndex < 85) {
    renderPerformanceTier = 'High Performance';
    relativeSpeedupLabel = 'Responsive 4K editing, fast multi-thread builds & accelerated GPU renders';
  }

  return {
    workloadKind: 'pro',
    renderPerformanceTier,
    relativeSpeedupLabel,
    estimatedRenderIndex: renderIndex,
    expectedGpuUtilization,
    expectedCpuUtilization,
    estimatedRamUsageGb,
    estimatedVramRequiredGb,
    sharedMemoryNote,
    compatibilityStatus,
    compatibilityLimitations: limitations,
    source: app.isCustom ? 'Heuristic Estimate (Incomplete Specs)' : hw.source,
    confidenceLevel: app.isCustom ? 'Low' : hw.confidenceLevel,
    confidenceReasons,
    assumedFields: hw.assumedFields,
    disclaimer:
      'Modeled workload score derived from hardware compute ratios, memory capacity, and thermal/power profile.',
  };
}
