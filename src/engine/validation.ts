import { matchCpuBenchmark, matchGpuBenchmark } from '../data/benchmarks.js';
import type { HardwareValidationResult, SystemProfile, ValidationIssue } from '../types/smartspec.js';

/**
 * Section 11.G: Hardware Identification Validation
 * Validates Desktop vs Laptop vs Integrated GPU classification, exact CPU/GPU models,
 * power/thermal constraints, and flags missing or uncertain browser-capped values.
 */
export function validateHardwareProfile(system: SystemProfile): HardwareValidationResult {
  const issues: ValidationIssue[] = [];
  const missingFields: string[] = [];

  const deviceCategoryConfirmed = system.deviceCategory !== null;
  if (!deviceCategoryConfirmed) {
    missingFields.push('Device Category (Desktop PC vs Laptop)');
    issues.push({
      id: 'missing-device-category',
      severity: 'critical',
      field: 'deviceCategory',
      title: 'Confirm Desktop PC vs Laptop',
      message:
        'Browser permissions cannot always distinguish a plugged-in Desktop PC from a Laptop. Select your device type so SmartSpec applies the correct benchmark dataset and power/thermal rules.',
      actionLabel: 'Set Device Type',
    });
  }

  const gpuClassConfirmed = system.gpu.gpuClass !== null;
  if (!system.gpu.model) {
    missingFields.push('GPU Model');
    issues.push({
      id: 'missing-gpu-model',
      severity: 'critical',
      field: 'gpu.model',
      title: 'GPU Model Unknown',
      message: 'Select or enter your exact GPU model (Desktop, Laptop, or Integrated) for accurate optimization.',
    });
  } else if (!gpuClassConfirmed) {
    missingFields.push('GPU Variant (Desktop vs Laptop vs Integrated)');
    issues.push({
      id: 'unconfirmed-gpu-class',
      severity: 'critical',
      field: 'gpu.gpuClass',
      title: 'Confirm Exact GPU Variant',
      message: `Detected "${system.gpu.model}", but desktop and laptop GPUs with the same model name have different TGP, VRAM, and clock limits. Confirm whether this is a Desktop GPU, Laptop GPU, or Integrated GPU.`,
    });
  } else if (system.deviceCategory === 'desktop' && system.gpu.gpuClass === 'laptop_dedicated') {
    issues.push({
      id: 'mismatch-desktop-laptop-gpu',
      severity: 'warning',
      field: 'gpu.gpuClass',
      title: 'Desktop / Laptop GPU Mismatch',
      message: 'Device is set to Desktop PC, but GPU class is Laptop Dedicated. Verify your hardware selection.',
    });
  }

  const cpuMatched = matchCpuBenchmark(system.cpu.model, system.deviceCategory);
  const cpuConfirmed = Boolean(system.cpu.model && (cpuMatched || (system.cpu.cores && system.cpu.threads)));
  if (!system.cpu.model) {
    missingFields.push('Exact CPU Model');
    issues.push({
      id: 'missing-cpu-model',
      severity: 'warning',
      field: 'cpu.model',
      title: 'Exact CPU Model Not Exposed',
      message:
        'Web browsers hide exact processor model names and base/boost clocks for privacy. Select your CPU or run the Local System Agent for full-precision bottleneck analysis.',
    });
  }

  if (system.ram.totalGb === null || system.ram.browserCapped) {
    missingFields.push('Exact Installed RAM');
    issues.push({
      id: 'ram-browser-capped',
      severity: 'warning',
      field: 'ram.totalGb',
      title: system.ram.browserCapped ? 'Browser Caps RAM Reporting at 8 GB' : 'Installed RAM Unknown',
      message: system.ram.browserCapped
        ? 'Browsers cap navigator.deviceMemory at 8 GB even on 16 GB / 32 GB / 64 GB machines. Confirm your real installed RAM capacity and speed.'
        : 'Installed RAM could not be detected. Enter your RAM capacity to validate memory bottlenecks.',
    });
  }

  const vramCapacity = system.gpu.dedicatedVramGb ?? system.gpu.vramGb;
  if (vramCapacity === null && system.gpu.gpuClass !== 'integrated') {
    missingFields.push('GPU VRAM Capacity');
    issues.push({
      id: 'missing-vram',
      severity: 'warning',
      field: 'gpu.vramGb',
      title: 'Dedicated GPU VRAM Unknown',
      message: 'WebGL does not expose physical VRAM size. Confirm dedicated VRAM (e.g., 6 GB, 8 GB, 12 GB) for accurate texture & AI model recommendations.',
    });
  } else if (system.gpu.gpuClass === 'integrated') {
    const sysRam = system.ram.totalGb;
    issues.push({
      id: 'igpu-shared-memory',
      severity: sysRam !== null && sysRam <= 8 ? 'warning' : 'info',
      field: 'gpu.sharedGpuMemoryGb',
      title: 'Integrated GPU Uses Shared System RAM (0 GB Dedicated VRAM)',
      message:
        'Integrated graphics have 0 GB dedicated physical VRAM and share system DDR memory with the CPU. Dual-channel RAM and ≥16 GB total RAM strongly affect iGPU frame stability.',
    });
  }

  if (system.display.refreshRateEstimated || system.display.refreshRateHz === null) {
    issues.push({
      id: 'refresh-rate-estimated',
      severity: 'info',
      field: 'display.refreshRateHz',
      title: system.display.refreshRateEstimated ? 'Estimated Display Refresh Rate' : 'Display Refresh Rate Unknown',
      message:
        'Browser requestAnimationFrame timing only estimates refresh rate and can be capped by OS/browser power settings. Confirm your monitor Hz manually.',
    });
  }

  if (system.storage.isBrowserQuotaOnly || system.storage.type === 'unknown') {
    missingFields.push('Storage Type (NVMe / SATA SSD / HDD)');
    issues.push({
      id: 'missing-storage-type',
      severity: 'info',
      field: 'storage.type',
      title: 'Storage Type Unknown',
      message:
        'Browser storage APIs only report origin quota, not whether your OS/apps run on NVMe SSD, SATA SSD, or HDD.',
    });
  }

  if (system.deviceCategory === 'laptop') {
    if (system.gpu.gpuClass === 'laptop_dedicated' && system.laptop.gpuTgpWatts === null) {
      missingFields.push('Laptop GPU TGP (Watts)');
      issues.push({
        id: 'missing-laptop-tgp',
        severity: 'warning',
        field: 'laptop.gpuTgpWatts',
        title: 'Laptop GPU TGP Unknown',
        message:
          'Two laptops with the same GPU name (e.g. 45W vs 115W RTX 4060 Laptop) perform very differently. Unknown TGP lowers prediction confidence — enter TGP if known or leave marked Unknown.',
      });
    }
    if (system.laptop.acAdapterConnected === false) {
      issues.push({
        id: 'laptop-on-battery',
        severity: 'warning',
        field: 'laptop.acAdapterConnected',
        title: 'Running on Battery Power',
        message:
          'Laptop is currently on battery. Dedicated GPUs and CPUs throttle heavily on battery to protect battery health. Plug in AC power for full performance.',
      });
    }
    if (system.laptop.thermalThrottling === 'severe') {
      issues.push({
        id: 'laptop-thermal-throttle',
        severity: 'critical',
        field: 'laptop.thermalThrottling',
        title: 'Severe Thermal Throttling Reported',
        message:
          'SmartSpec will cap power/FPS targets and prioritize thermal safety until cooling or airflow is improved.',
      });
    }
  }

  if (system.deviceCategory === 'desktop') {
    const matchedDeskGpu = matchGpuBenchmark(system.gpu.model, 'desktop_dedicated')?.desktop;
    if (
      matchedDeskGpu &&
      system.desktop.psuWattage !== null &&
      system.desktop.psuWattage < matchedDeskGpu.recommendedPsuWatts
    ) {
      issues.push({
        id: 'desktop-psu-warning',
        severity: 'critical',
        field: 'desktop.psuWattage',
        title: 'PSU Below Recommended Capacity',
        message: `Your ${system.desktop.psuWattage}W PSU is below the ${matchedDeskGpu.recommendedPsuWatts}W recommendation for ${matchedDeskGpu.name}. Avoid overclocking and consider power-limiting.`,
      });
    }
  }

  const hasCritical = issues.some((i) => i.severity === 'critical');
  const isReadyForHighConfidence = !hasCritical && missingFields.length <= 1;

  return {
    isReadyForHighConfidence,
    deviceCategoryConfirmed,
    gpuClassConfirmed,
    cpuConfirmed,
    missingFields,
    issues,
  };
}
