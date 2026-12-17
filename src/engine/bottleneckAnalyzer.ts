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
 * Section 4: Intelligent Bottleneck Analysis
 * Evaluates CPU, GPU, VRAM, RAM, Storage, Thermal, and Power/Battery headroom
 * relative to the selected application's workload weights.
 */
export function analyzeBottlenecks(
  system: SystemProfile,
  app: ApplicationEntry,
  hw: EffectiveHardwareMetrics
): BottleneckDetail {
  const req = app.requirements;
  const w = app.workloadWeights;

  // Component headroom scores (0-100; lower = more constrained)
  const cpuWeightedScore =
    hw.cpuSingleScore * (w.cpuSingleWeight / Math.max(0.01, w.cpuSingleWeight + w.cpuMultiWeight)) +
    hw.cpuMultiScore * (w.cpuMultiWeight / Math.max(0.01, w.cpuSingleWeight + w.cpuMultiWeight));
  const cpuTarget =
    req.recommendedCpuSingle * 0.55 + req.recommendedCpuMulti * 0.45;
  const cpuHeadroom = clampScore((cpuWeightedScore / Math.max(20, cpuTarget)) * 78);

  const gpuHeadroom = clampScore((hw.gpuScore1080p / Math.max(15, req.recommendedGpuScore1080p)) * 78);

  const vramRatio = hw.effectiveVramGb / Math.max(1, req.recommendedVramGb);
  const vramPenalty = w.vramSensitivity === 'extreme' ? 0.85 : w.vramSensitivity === 'high' ? 0.92 : 1.05;
  const vramHeadroom = clampScore(vramRatio * 80 * vramPenalty);

  const ramRatio = hw.totalRamGb / Math.max(4, req.recommendedRamGb);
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
    storageHeadroom = 70; // unknown
  }

  const thermalHeadroom = clampScore(hw.thermalFactor * 92);
  const powerHeadroom = clampScore(hw.powerFactor * 95);

  // Determine candidate bottlenecks weighted by severity & app sensitivity
  const candidates: Array<{ type: BottleneckType; deficit: number; reason: string }> = [
    {
      type: 'Thermal / Power' as unknown as BottleneckType,
      deficit: 0,
      reason: '',
    },
  ].slice(0, 0);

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

  if (vramHeadroom < 68 && (w.vramSensitivity === 'high' || w.vramSensitivity === 'extreme' || hw.effectiveVramGb < req.minVramGb)) {
    candidates.push({
      type: 'VRAM Limited',
      deficit: (78 - vramHeadroom) * (w.vramSensitivity === 'extreme' ? 1.35 : 1.15),
      reason: `${hw.effectiveVramGb} GB VRAM is tight against ${app.name}'s ${req.recommendedVramGb} GB recommended buffer, risking texture swap stutters or OOM.`,
    });
  }

  if (ramHeadroom < 68) {
    candidates.push({
      type: 'RAM Limited',
      deficit: (78 - ramHeadroom) * (w.ramSensitivity === 'extreme' ? 1.3 : 1.1),
      reason: `${hw.totalRamGb} GB system RAM falls below ${req.recommendedRamGb} GB recommended for ${app.name}.`,
    });
  }

  // CPU vs GPU balance
  const gpuDemandGap = (80 - gpuHeadroom) * (0.6 + w.gpuWeight * 0.8);
  const cpuDemandGap = (80 - cpuHeadroom) * (0.6 + (w.cpuSingleWeight + w.cpuMultiWeight) * 0.8);

  if (gpuDemandGap > 10 && gpuDemandGap >= cpuDemandGap - 4) {
    candidates.push({
      type: 'GPU Bottlenecked',
      deficit: gpuDemandGap,
      reason: `${app.name} is predominantly GPU-bound on this hardware (${hw.gpuClass.replace('_', ' ')}).`,
    });
  }
  if (cpuDemandGap > 10 && cpuDemandGap > gpuDemandGap - 4) {
    candidates.push({
      type: 'CPU Bottlenecked',
      deficit: cpuDemandGap,
      reason: `${app.name} hits CPU ${w.cpuSingleWeight > w.cpuMultiWeight ? 'single-core' : 'multi-core'} throughput before saturating the GPU.`,
    });
  }

  candidates.sort((a, b) => b.deficit - a.deficit);

  let primaryBottleneck: BottleneckType = 'Balanced';
  let secondaryBottleneck: BottleneckType | null = null;
  let severityScore = 18;
  let explanation = `${system.cpu.model || 'CPU'} and ${system.gpu.model || 'GPU'} are well balanced for ${app.name} without severe memory or thermal bottlenecks.`;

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
        ? `Graphics subsystem reaches utilization limits before the CPU in ${app.name}.`
        : `Processor reaches frame/task dispatch limits before the GPU is fully utilized.`;
  }

  const mitigationSteps: string[] = [];
  if (primaryBottleneck === 'GPU Bottlenecked' || secondaryBottleneck === 'GPU Bottlenecked') {
    mitigationSteps.push('Enable DLSS/FSR/XeSS upscaling and reduce Shadow/Volumetric/Ray Tracing presets first.');
  }
  if (primaryBottleneck === 'CPU Bottlenecked' || secondaryBottleneck === 'CPU Bottlenecked') {
    mitigationSteps.push('Close background browsers/overlays and lower CPU-heavy Crowd Density, Physics, or Render Distance.');
  }
  if (primaryBottleneck === 'VRAM Limited' || secondaryBottleneck === 'VRAM Limited') {
    mitigationSteps.push('Drop Texture Quality one tier, disable Ray Tracing, and limit browser hardware-accelerated tabs.');
  }
  if (primaryBottleneck === 'RAM Limited' || secondaryBottleneck === 'RAM Limited') {
    mitigationSteps.push('Free system RAM before launch (close background Electron/Docker apps) and verify dual-channel XMP/EXPO.');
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
