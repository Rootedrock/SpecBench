import type {
  ApplicationEntry,
  BottleneckDetail,
  BottleneckType,
  SystemProfile,
} from '../types/smartspec.js';
import type { EffectiveHardwareMetrics } from './hardwareScoring.js';

function clampScore(val: number): number {
  return Math.max(5, Math.min(100, Math.round(val)));
}

/**
 * Section 4 & Fix #6: Resolution-aware, RAM-bandwidth & iGPU-memory-aware Bottleneck Analysis.
 */
export function analyzeBottlenecks(
  system: SystemProfile,
  app: ApplicationEntry,
  hw: EffectiveHardwareMetrics
): BottleneckDetail {
  const req = app.requirements;
  const w = app.workloadWeights;

  const h = system.display.heightPx ?? 1080;
  const resTier = h >= 2100 ? '4k' : h >= 1400 ? '1440p' : h <= 768 ? '720p' : '1080p';
  const activeGpuScore =
    resTier === '4k' ? hw.gpuScore4k : resTier === '1440p' ? hw.gpuScore1440p : hw.gpuScore1080p;

  // Resolution increases GPU pixel shading load while CPU load remains largely resolution-invariant
  const gpuResDemandMult =
    resTier === '4k' ? 1.85 : resTier === '1440p' ? 1.32 : resTier === '720p' ? 0.78 : 1.0;

  // RAM bandwidth affects CPU cache misses and iGPU shared textures
  const bandwidthFactor =
    system.ram.channelConfig === 'single' ? 0.86 : system.ram.channelConfig === 'quad' ? 1.05 : 1.0;

  const cpuWeightTotal = Math.max(0.01, w.cpuSingleWeight + w.cpuMultiWeight);
  const cpuWeightedScore =
    (hw.cpuSingleScore * (w.cpuSingleWeight / cpuWeightTotal) +
      hw.cpuMultiScore * (w.cpuMultiWeight / cpuWeightTotal)) *
    bandwidthFactor;
  const cpuTarget = req.recommendedCpuSingle * 0.55 + req.recommendedCpuMulti * 0.45;
  const cpuHeadroom = clampScore((cpuWeightedScore / Math.max(20, cpuTarget)) * 78);

  const gpuTargetAtRes = Math.max(15, req.recommendedGpuScore1080p * gpuResDemandMult);
  const gpuHeadroom = clampScore((activeGpuScore / gpuTargetAtRes) * 78);

  // Separate dedicated VRAM vs iGPU shared memory budget (Fix #4 & #6)
  const vramTargetAtRes = req.recommendedVramGb * (resTier === '4k' ? 1.35 : resTier === '1440p' ? 1.15 : 1.0);
  const vramRatio = hw.effectiveVramGb / Math.max(1, vramTargetAtRes);
  const vramPenalty = w.vramSensitivity === 'extreme' ? 0.85 : w.vramSensitivity === 'high' ? 0.92 : 1.05;
  const vramHeadroom = clampScore(vramRatio * 80 * vramPenalty);

  // If iGPU shares system RAM, both game RAM AND texture budget compete for totalRamGb
  const effectiveRamDemand =
    hw.gpuClass === 'integrated' ? req.recommendedRamGb + Math.min(4, req.recommendedVramGb * 0.5) : req.recommendedRamGb;
  const ramRatio = (hw.totalRamGb * bandwidthFactor) / Math.max(4, effectiveRamDemand);
  const ramPenalty = w.ramSensitivity === 'extreme' ? 0.84 : w.ramSensitivity === 'high' ? 0.92 : 1.05;
  const ramHeadroom = clampScore(ramRatio * 80 * ramPenalty);

  let storageHeadroom = 82;
  if (system.storage.type === 'HDD') {
    storageHeadroom = req.prefersNvme ? 32 : 55;
  } else if (system.storage.type === 'SATA SSD') {
    storageHeadroom = req.prefersNvme ? 72 : 85;
  } else if (system.storage.type === 'NVMe SSD') {
    storageHeadroom = 95;
  } else {
    storageHeadroom = 70;
  }

  const thermalHeadroom = clampScore(hw.thermalFactor * 92);
  const powerHeadroom = clampScore(hw.powerFactor * 95);

  const candidates: Array<{ type: BottleneckType; deficit: number; reason: string }> = [];

  if (thermalHeadroom < 72) {
    candidates.push({
      type: 'Thermally Constrained',
      deficit: (80 - thermalHeadroom) * 1.25,
      reason:
        hw.deviceCategory === 'laptop'
          ? 'Laptop cooling headroom or thermal throttling is actively reducing sustained boost clocks.'
          : 'Desktop airflow or cooler capacity is limiting sustained boost clocks.',
    });
  }

  if (powerHeadroom < 70) {
    candidates.push({
      type: 'Power / Battery Constrained',
      deficit: (82 - powerHeadroom) * 1.2,
      reason:
        system.laptop.acAdapterConnected === false
          ? 'Running on battery restricts CPU/GPU wattage to ~45-55% of plugged-in performance.'
          : 'Power mode / TGP limit caps sustained clock speeds.',
    });
  }

  if (
    vramHeadroom < 68 &&
    (w.vramSensitivity === 'high' || w.vramSensitivity === 'extreme' || hw.effectiveVramGb < req.minVramGb)
  ) {
    candidates.push({
      type: 'VRAM Limited',
      deficit: (78 - vramHeadroom) * (w.vramSensitivity === 'extreme' ? 1.35 : 1.15),
      reason:
        hw.gpuClass === 'integrated'
          ? `Integrated GPU has 0 GB dedicated VRAM (sharing ~${hw.sharedGpuMemoryGb} GB system RAM at lower DDR bandwidth) against ${req.recommendedVramGb} GB recommended VRAM.`
          : `${hw.dedicatedVramGb} GB dedicated VRAM is tight against ${app.name}'s ${vramTargetAtRes.toFixed(1)} GB ${resTier} target, risking texture swap stutters.`,
    });
  }

  if (ramHeadroom < 68) {
    candidates.push({
      type: 'RAM Limited',
      deficit: (78 - ramHeadroom) * (w.ramSensitivity === 'extreme' ? 1.3 : 1.1),
      reason: `${hw.totalRamGb} GB (${system.ram.channelConfig}-channel) system RAM falls below ${effectiveRamDemand} GB needed for smooth ${app.name} operation.`,
    });
  }

  const gpuDemandGap = (80 - gpuHeadroom) * (0.6 + w.gpuWeight * 0.8);
  const cpuDemandGap = (80 - cpuHeadroom) * (0.6 + (w.cpuSingleWeight + w.cpuMultiWeight) * 0.8);

  if (gpuDemandGap > 10 && gpuDemandGap >= cpuDemandGap - 4) {
    candidates.push({
      type: 'GPU Bottlenecked',
      deficit: gpuDemandGap,
      reason: `${app.name} at ${resTier} saturates GPU compute/shading (${hw.gpuClass.replace('_', ' ')}) before hitting CPU limits.`,
    });
  }
  if (cpuDemandGap > 10 && cpuDemandGap > gpuDemandGap - 4) {
    candidates.push({
      type: 'CPU Bottlenecked',
      deficit: cpuDemandGap,
      reason: `${app.name} at ${resTier} hits CPU ${w.cpuSingleWeight > w.cpuMultiWeight ? 'single-core' : 'multi-core'} dispatch limits before saturating the GPU.`,
    });
  }

  candidates.sort((a, b) => b.deficit - a.deficit);

  let primaryBottleneck: BottleneckType = 'Balanced';
  let secondaryBottleneck: BottleneckType | null = null;
  let severityScore = 18;
  let explanation = `${system.cpu.model || 'CPU'} and ${system.gpu.model || 'GPU'} are well balanced for ${app.name} at ${resTier}.`;

  if (candidates.length > 0 && candidates[0].deficit > 12) {
    primaryBottleneck = candidates[0].type;
    explanation = candidates[0].reason;
    severityScore = Math.min(96, Math.round(25 + candidates[0].deficit * 1.1));
    if (candidates.length > 1 && candidates[1].deficit > 12) {
      secondaryBottleneck = candidates[1].type;
    }
  } else if (Math.abs(cpuHeadroom - gpuHeadroom) > 22 && Math.min(cpuHeadroom, gpuHeadroom) < 75) {
    primaryBottleneck = gpuHeadroom < cpuHeadroom ? 'GPU Bottlenecked' : 'CPU Bottlenecked';
    severityScore = Math.round(25 + Math.abs(cpuHeadroom - gpuHeadroom) * 0.8);
    explanation =
      primaryBottleneck === 'GPU Bottlenecked'
        ? `Graphics subsystem reaches utilization limits before the CPU at ${resTier} in ${app.name}.`
        : `Processor reaches frame/task dispatch limits before the GPU is fully utilized at ${resTier}.`;
  }

  const mitigationSteps: string[] = [];
  if (primaryBottleneck === 'GPU Bottlenecked' || secondaryBottleneck === 'GPU Bottlenecked') {
    mitigationSteps.push('Enable game-supported upscaling (DLSS/FSR/XeSS) and lower Shadow/Volumetric/Ray Tracing presets first.');
  }
  if (primaryBottleneck === 'CPU Bottlenecked' || secondaryBottleneck === 'CPU Bottlenecked') {
    mitigationSteps.push('Close background browsers/overlays, lower Crowd Density/View Distance, and verify Dual-Channel XMP/EXPO.');
  }
  if (primaryBottleneck === 'VRAM Limited' || secondaryBottleneck === 'VRAM Limited') {
    mitigationSteps.push(
      hw.gpuClass === 'integrated'
        ? 'Lower Texture Quality and Resolution Scale (720p/900p + FSR) so shared system RAM bandwidth is not saturated.'
        : 'Drop Texture Quality one tier and disable Ray Tracing to keep asset pools inside dedicated VRAM.'
    );
  }
  if (primaryBottleneck === 'RAM Limited' || secondaryBottleneck === 'RAM Limited') {
    mitigationSteps.push('Free system RAM before launch and upgrade to Dual-Channel 16 GB / 32 GB RAM.');
  }
  if (primaryBottleneck === 'Thermally Constrained') {
    mitigationSteps.push(
      hw.deviceCategory === 'laptop'
        ? 'Elevate rear laptop intake or use a cooling pad, switch away from silent fan curves, and cap FPS to stop heat soak.'
        : 'Increase case/CPU fan curve aggressiveness and clean dust filters to recover sustained boost clocks.'
    );
  }
  if (primaryBottleneck === 'Power / Battery Constrained') {
    mitigationSteps.push('Connect the OEM AC power adapter and set OS power mode to Performance/Balanced.');
  }
  if (mitigationSteps.length === 0) {
    mitigationSteps.push('Hardware is balanced for this workload; tune between FPS and visual fidelity using the three profiles.');
  }

  return {
    primaryBottleneck,
    secondaryBottleneck,
    severityScore,
    componentScores: {
      cpu: cpuHeadroom,
      gpu: gpuHeadroom,
      vram: vramHeadroom,
      ram: ramHeadroom,
      storage: storageHeadroom,
      thermal: thermalHeadroom,
      power: powerHeadroom,
    },
    explanation,
    mitigationSteps,
  };
}
