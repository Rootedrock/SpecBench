import type {
  ApplicationEntry,
  BottleneckDetail,
  OptimizationProfileId,
  PerformancePrediction,
  SystemProfile,
} from '../types/smartspec.js';
import type { EffectiveHardwareMetrics } from './hardwareScoring.js';

function getDisplayResScale(system: SystemProfile): { pixelScale: number; vramResMult: number } {
  const h = system.display.heightPx ?? 1080;
  if (h >= 2100) return { pixelScale: 0.46, vramResMult: 1.42 }; // 4K (4x pixels of 1080p, ~0.46x raster throughput)
  if (h >= 1400) return { pixelScale: 0.72, vramResMult: 1.2 };  // 1440p (1.78x pixels of 1080p)
  if (h <= 768) return { pixelScale: 1.32, vramResMult: 0.85 };  // 720p/768p laptop panel
  return { pixelScale: 1.0, vramResMult: 1.0 };                  // 1080p / 1200p
}

function getProfileTuning(
  profileId: OptimizationProfileId,
  kind: 'game' | 'pro',
  gpuSupportsUpscaling: boolean
): { gpuScale: number; cpuScale: number; vramMult: number; proMult: number } {
  const upscaleGain = gpuSupportsUpscaling ? 1.28 : 1.18;
  switch (profileId) {
    case 'max_fps':
    case 'performance_mode':
      return {
        gpuScale: kind === 'game' ? upscaleGain * 1.1 : 1.06,
        cpuScale: 1.12,
        vramMult: 0.82,
        proMult: 1.06,
      };
    case 'balanced':
    case 'balanced_mode':
      return {
        gpuScale: kind === 'game' ? 1.12 : 1.0,
        cpuScale: 1.03,
        vramMult: 0.94,
        proMult: 1.0,
      };
    case 'max_quality':
      return {
        gpuScale: kind === 'game' ? 0.84 : 1.0,
        cpuScale: 0.95,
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

/**
 * Pipelined CPU + GPU frame-time composition:
 * Total frame rate is strictly bounded by the slower stage (smooth-min p=3.2),
 * preventing a fast CPU from artificially inflating an underpowered GPU.
 */
function combinePipelineFps(gpuFps: number, cpuFps: number): number {
  const p = 3.2;
  const inv = Math.pow(1 / Math.max(1, gpuFps), p) + Math.pow(1 / Math.max(1, cpuFps), p);
  return Math.pow(inv, -1 / p);
}

/**
 * Section 6 & 11.H: Calibrated Performance Predictions
 * Derives FPS, utilization %, and memory footprint deterministically from hardware capacity vs workload demand.
 */
export function predictPerformance(
  system: SystemProfile,
  app: ApplicationEntry,
  hw: EffectiveHardwareMetrics,
  _bottleneck: BottleneckDetail,
  profileId: OptimizationProfileId
): PerformancePrediction {
  const req = app.requirements;
  const w = app.workloadWeights;
  const limitations: string[] = [];

  if (hw.gpuScore1080p < req.minGpuScore1080p) {
    limitations.push(`GPU compute/raster index (${hw.gpuScore1080p}) is below minimum baseline (${req.minGpuScore1080p}).`);
  }
  if (hw.cpuSingleScore < req.minCpuSingle || hw.cpuMultiScore < req.minCpuMulti) {
    limitations.push(`CPU throughput falls short of ${app.name} minimum processor requirements.`);
  }
  if (hw.totalRamGb < req.minRamGb) {
    limitations.push(`System RAM (${hw.totalRamGb} GB) is below minimum ${req.minRamGb} GB requirement.`);
  }
  if (hw.effectiveVramGb < req.minVramGb) {
    limitations.push(`VRAM (${hw.effectiveVramGb} GB) is below minimum ${req.minVramGb} GB; expect texture downscaling or stutter.`);
  }
  if (system.storage.type === 'HDD' && req.prefersNvme) {
    limitations.push('HDD storage will noticeably slow asset streaming, shader caching, and project loads vs NVMe SSD.');
  }
  if (hw.deviceCategory === 'laptop' && system.laptop.acAdapterConnected === false) {
    limitations.push('Battery power limits active; connect AC adapter for full hardware performance.');
  }

  let compatibilityStatus: PerformancePrediction['compatibilityStatus'] = 'Optimal';
  if (
    hw.gpuScore1080p < req.minGpuScore1080p * 0.8 ||
    hw.totalRamGb < req.minRamGb * 0.85 ||
    hw.effectiveVramGb < req.minVramGb * 0.7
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

  const { pixelScale, vramResMult } = getDisplayResScale(system);
  const gpuHasUpscaler =
    (system.gpu.supportsDlss && w.supportsDlss) ||
    (system.gpu.supportsFsr && w.supportsFsr) ||
    (system.gpu.supportsXess && w.supportsXess);
  const tuning = getProfileTuning(profileId, app.kind, gpuHasUpscaler);

  // Calibrated Memory Footprint (never artificially inflated above actual game tier)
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

  const confidenceReasons = [...hw.confidenceReasons];
  if (app.isCustom) {
    confidenceReasons.push('Custom application uses heuristic workload weights rather than empirical game benchmarks.');
  }

  if (app.kind === 'game') {
    const baseFps = app.baselineFps1080pHigh ?? 75;
    const activeGpuScore =
      (system.display.heightPx ?? 1080) >= 2100
        ? hw.gpuScore4k
        : (system.display.heightPx ?? 1080) >= 1400
          ? hw.gpuScore1440p
          : hw.gpuScore1080p;

    const gpuFps = baseFps * (activeGpuScore / 100) * pixelScale * tuning.gpuScale;

    const cpuWeightSum = Math.max(0.05, w.cpuSingleWeight + w.cpuMultiWeight);
    const cpuComposite =
      (hw.cpuSingleScore * (w.cpuSingleWeight / cpuWeightSum) +
        hw.cpuMultiScore * (w.cpuMultiWeight / cpuWeightSum)) /
      100;
    const cpuHeadroomFactor = 1.05 + w.gpuWeight * 0.65;
    const cpuFps = baseFps * cpuHeadroomFactor * cpuComposite * tuning.cpuScale;

    const prePenaltyFps = combinePipelineFps(gpuFps, cpuFps);

    // VRAM / System RAM thrashing penalties if physically under-provisioned
    const vramPenalty =
      hw.effectiveVramGb < estimatedVramRequiredGb
        ? Math.max(0.55, hw.effectiveVramGb / Math.max(0.5, estimatedVramRequiredGb))
        : 1.0;
    const ramPenalty =
      hw.totalRamGb < req.minRamGb
        ? Math.max(0.58, hw.totalRamGb / Math.max(1, req.minRamGb))
        : 1.0;

    const rawPipelineFps = prePenaltyFps * vramPenalty * ramPenalty;

    // Utilization derived from compute stage saturation (PCIe swap stalls slightly reduce busy %)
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

    // Scale utilization down if capped below full stage capacity
    const capScaling = rawPipelineFps > 0 ? Math.min(1, avgFps / rawPipelineFps) : 1;
    const expectedGpuUtilization = Math.round(Math.min(99, capRatioGpu * 98 * capScaling));
    const expectedCpuUtilization = Math.round(Math.min(98, capRatioCpu * 92 * capScaling));

    const spread = hw.confidenceLevel === 'High' ? 0.08 : hw.confidenceLevel === 'Medium' ? 0.13 : 0.2;
    const estimatedFpsMin = Math.max(6, Math.round(avgFps * (1 - spread)));
    const estimatedFpsMax = app.engineFpsCap
      ? Math.min(app.engineFpsCap, Math.round(avgFps * (1 + spread)))
      : Math.round(avgFps * (1 + spread));

    const stabilityFactor =
      vramPenalty < 1 || ramPenalty < 1
        ? 0.65
        : hw.thermalFactor < 0.88
          ? 0.75
          : 0.84;
    const estimated1PercentLow = Math.max(5, Math.round(estimatedFpsMin * stabilityFactor));

    return {
      workloadKind: 'game',
      estimatedFpsMin,
      estimatedFpsMax,
      estimatedFpsAvg: avgFps,
      estimated1PercentLow,
      expectedGpuUtilization,
      expectedCpuUtilization,
      estimatedRamUsageGb,
      estimatedVramRequiredGb,
      compatibilityStatus,
      compatibilityLimitations: limitations,
      source: app.isCustom ? 'Heuristic Estimate (Incomplete Specs)' : hw.source,
      confidenceLevel: app.isCustom ? 'Low' : hw.confidenceLevel,
      confidenceReasons,
      disclaimer:
        'Deterministic pipeline estimate derived from benchmark ratios, resolution scaling, VRAM/RAM capacity, and TGP/thermal limits.',
    };
  }

  // Professional workload prediction (capacity-based)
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

  const expectedGpuUtilization = Math.round(Math.min(98, Math.max(15, (w.gpuWeight * 95 + 15) * (profileId === 'battery_saver_mode' ? 0.78 : 1))));
  const expectedCpuUtilization = Math.round(Math.min(98, Math.max(22, ((w.cpuSingleWeight + w.cpuMultiWeight) * 95 + 20) * (profileId === 'battery_saver_mode' ? 0.78 : 1))));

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
    compatibilityStatus,
    compatibilityLimitations: limitations,
    source: app.isCustom ? 'Heuristic Estimate (Incomplete Specs)' : hw.source,
    confidenceLevel: app.isCustom ? 'Low' : hw.confidenceLevel,
    confidenceReasons,
    disclaimer:
      'Modeled workload score derived from hardware compute ratios, memory capacity, and thermal/power profile.',
  };
}
