import {
  DESKTOP_CPUS,
  DESKTOP_GPUS,
  INTEGRATED_GPUS,
  LAPTOP_CPUS,
  LAPTOP_GPUS,
  matchGpuBenchmark,
} from '../data/benchmarks.js';
import type {
  ApplicationEntry,
  BottleneckDetail,
  DeviceCategory,
  OptimizationProfileId,
  OptimizationResult,
  PurchaseRecommendation,
  PurchaseTierSpec,
  SettingRecommendation,
  SettingsComparisonRow,
  SystemProfile,
  UpgradeSuggestion,
} from '../types/smartspec.js';
import { analyzeBottlenecks } from './bottleneckAnalyzer.js';
import { computeEffectiveHardware, type EffectiveHardwareMetrics } from './hardwareScoring.js';
import { predictPerformance, type PredictionOptions } from './predictionEngine.js';
import { validateHardwareProfile } from './validation.js';

export function getProfilesForDevice(category: DeviceCategory): Array<{
  id: OptimizationProfileId;
  label: string;
  subtitle: string;
}> {
  if (category === 'laptop') {
    return [
      {
        id: 'performance_mode',
        label: 'Performance Mode',
        subtitle: 'Plugged-in AC • Max FPS & TGP • Active thermal monitoring',
      },
      {
        id: 'balanced_mode',
        label: 'Balanced Mode',
        subtitle: 'Optimal visuals, sustained clocks, moderate fan acoustics & temps',
      },
      {
        id: 'battery_saver_mode',
        label: 'Battery Saver Mode',
        subtitle: 'Prioritizes battery runtime • Frame caps & low power draw',
      },
    ];
  }
  return [
    {
      id: 'max_fps',
      label: 'Maximum Performance',
      subtitle: 'Prioritize high FPS, lowest latency, and 1% low stability',
    },
    {
      id: 'balanced',
      label: 'Balanced Performance',
      subtitle: 'High visual fidelity with strong frame rates and cool operation',
    },
    {
      id: 'max_quality',
      label: 'Maximum Visual Quality',
      subtitle: 'Prioritize crisp textures, lighting, and native resolution',
    },
  ];
}

export function normalizeProfileForDevice(
  profileId: OptimizationProfileId,
  category: DeviceCategory
): OptimizationProfileId {
  if (category === 'laptop') {
    if (profileId === 'max_fps') return 'performance_mode';
    if (profileId === 'balanced') return 'balanced_mode';
    if (profileId === 'max_quality') return 'balanced_mode';
    return profileId;
  }
  if (profileId === 'performance_mode') return 'max_fps';
  if (profileId === 'balanced_mode') return 'balanced';
  if (profileId === 'battery_saver_mode') return 'balanced';
  return profileId;
}

function getUpscalerLabel(system: SystemProfile, app: ApplicationEntry, tier: 'performance' | 'balanced' | 'quality'): string {
  const w = app.workloadWeights;
  const uc = app.upscalerCompatibility;
  const matchedGpu = matchGpuBenchmark(system.gpu.model, system.gpu.gpuClass);
  const gpuSupportsFrameGen =
    matchedGpu?.desktop?.supportsFrameGen ?? matchedGpu?.laptop?.supportsFrameGen ?? false;

  if (!w.supportsDlss && !w.supportsFsr && !w.supportsXess) {
    if (system.gpu.supportsDlss || system.gpu.supportsFsr || system.gpu.supportsXess) {
      return 'Hardware Supports Upscaling, Game Uses Native Rendering';
    }
    return 'Not Supported by Game (Native)';
  }
  if (system.gpu.supportsDlss && w.supportsDlss) {
    const ver = uc?.dlssVersion ?? 'DLSS 2/3';
    const reflex = uc?.reflexSupported ? ' + Reflex' : '';
    const fg =
      uc?.frameGenSupported &&
      gpuSupportsFrameGen &&
      app.category !== 'Competitive Games' &&
      app.category !== 'FPS & Tactical Shooters' &&
      tier !== 'performance'
        ? ' + Frame Gen'
        : '';
    if (tier === 'performance') return `NVIDIA ${ver} Performance${reflex}`;
    if (tier === 'balanced') return `NVIDIA ${ver} Quality${reflex}${fg}`;
    return `NVIDIA DLAA / ${ver} Quality${fg}`;
  }
  if (system.gpu.supportsXess && w.supportsXess && system.gpu.manufacturer === 'Intel') {
    const ver = uc?.xessVersion ?? 'XeSS';
    return `Intel ${ver} ${tier === 'performance' ? 'Balanced' : 'Quality'}`;
  }
  if (w.supportsFsr) {
    const ver = uc?.fsrVersion ?? 'FSR 2/3';
    if (tier === 'performance') return `AMD ${ver} Performance`;
    if (tier === 'balanced') return `AMD ${ver} Quality`;
    return `Off (Native) or ${ver} Native AA`;
  }
  return 'Native Resolution (No Upscaler)';
}

function buildGameSettings(
  system: SystemProfile,
  app: ApplicationEntry,
  hw: EffectiveHardwareMetrics,
  bottleneck: BottleneckDetail,
  profileId: OptimizationProfileId
): { settings: SettingRecommendation[]; comparison: SettingsComparisonRow[] } {
  const tier: 'performance' | 'balanced' | 'quality' =
    profileId === 'max_fps' || profileId === 'performance_mode' || profileId === 'battery_saver_mode'
      ? 'performance'
      : profileId === 'max_quality'
        ? 'quality'
        : 'balanced';

  const nativeW = system.display.widthPx ?? 1920;
  const nativeH = system.display.heightPx ?? 1080;
  const nativeRes = `${nativeW}×${nativeH}`;
  const hz = system.display.refreshRateHz ?? 60;

  // Resolution decision
  let recRes = nativeRes;
  if (hw.gpuClass === 'integrated' && hw.gpuScore1080p < 25) {
    recRes = '1280×720 (or 1600×900)';
  } else if (nativeH >= 2100 && hw.gpuScore4k < 130 && tier !== 'quality') {
    recRes = '2560×1440 (or 4K + Upscaling)';
  } else if (profileId === 'battery_saver_mode' && nativeH > 1080) {
    recRes = '1920×1080';
  }

  // Texture quality strictly bounded by VRAM
  const vram = hw.effectiveVramGb;
  const recTexture =
    vram >= 12 ? (tier === 'performance' ? 'High' : 'Ultra') : vram >= 8 ? (tier === 'quality' ? 'High / Ultra' : 'High') : vram >= 6 ? 'Medium-High' : 'Low-Medium';

  // Shadows
  const recShadow =
    hw.gpuClass === 'integrated' || profileId === 'battery_saver_mode'
      ? 'Low'
      : tier === 'performance'
        ? 'Low-Medium'
        : tier === 'balanced'
          ? 'Medium-High'
          : 'Ultra';

  // Anti-aliasing
  const upscaler = getUpscalerLabel(system, app, tier);
  const usesUpscaler = upscaler.includes('DLSS') || upscaler.includes('FSR') || upscaler.includes('XeSS');
  const recAA = usesUpscaler ? 'Handled by Upscaler (TAA/DLAA)' : tier === 'performance' ? 'FXAA / Off' : 'TAA';

  // Ambient occlusion
  const recAO =
    hw.gpuClass === 'integrated' || profileId === 'battery_saver_mode'
      ? 'Off'
      : tier === 'performance'
        ? 'SSAO Low'
        : tier === 'balanced'
          ? 'HBAO / SSAO Medium'
          : 'HBAO+ / RTAO High';

  // Ray tracing
  const canRt =
    system.gpu.supportsRayTracing &&
    app.workloadWeights.supportsRayTracing &&
    hw.gpuClass !== 'integrated' &&
    hw.gpuRtScore >= 115 &&
    vram >= 8 &&
    profileId !== 'battery_saver_mode';
  const recRT = !app.workloadWeights.supportsRayTracing
    ? 'N/A (Not Supported by Game)'
    : canRt && tier === 'quality'
      ? 'On (Medium Reflections/Shadows)'
      : 'Off';

  // V-Sync & FPS cap
  const recVsync =
    app.category === 'Competitive Games' || app.category === 'FPS & Tactical Shooters'
      ? 'Off (Minimize Input Latency)'
      : profileId === 'battery_saver_mode'
        ? 'On (With 40 FPS Cap)'
        : 'Off (Use G-Sync/FreeSync + FPS Cap)';

  const recFpsLimit =
    app.engineFpsCap
      ? `${app.engineFpsCap} FPS (Engine Native Cap)`
      : profileId === 'battery_saver_mode'
        ? '40 FPS (Battery & Thermal Saver)'
        : hw.deviceCategory === 'laptop' && (hw.thermalFactor < 0.9 || system.laptop.coolingTier === 'thin_light')
          ? `${Math.min(hz, 90)} FPS (Prevents Heat Soak)`
          : app.category === 'Competitive Games' || app.category === 'FPS & Tactical Shooters'
            ? `${Math.max(hz, 144)}–${Math.max(hz * 2, 240)} FPS`
            : `${hz} FPS (Matches Display Refresh)`;

  const recRenderDist =
    bottleneck.primaryBottleneck === 'CPU Bottlenecked' || hw.gpuClass === 'integrated'
      ? 'Low-Medium'
      : tier === 'performance'
        ? 'Medium'
        : tier === 'balanced'
          ? 'High'
          : 'Ultra';

  const recEffects =
    hw.gpuClass === 'integrated' || profileId === 'battery_saver_mode'
      ? 'Low'
      : tier === 'performance'
        ? 'Low-Medium'
        : tier === 'balanced'
          ? 'Medium-High'
          : 'High / Ultra';

  const recPreset =
    profileId === 'battery_saver_mode'
      ? 'Low Power / 40 FPS Preset'
      : hw.gpuClass === 'integrated'
        ? 'Custom Low (iGPU Optimized)'
        : tier === 'performance'
          ? 'Competitive / Custom Medium-Low'
          : tier === 'balanced'
            ? 'Custom Optimized High'
            : 'Ultra / High Fidelity';

  const settings: SettingRecommendation[] = [
    {
      key: 'overallPreset',
      label: 'Overall Graphics Preset',
      value: recPreset,
      impactPerformance: 'High',
      impactVisual: 'High',
      explanation: `Custom-tuned baseline for ${hw.deviceCategory === 'laptop' ? 'laptop thermal/TGP envelope' : 'desktop hardware'} in ${app.name}.`,
    },
    {
      key: 'resolution',
      label: 'Recommended Resolution',
      value: recRes,
      impactPerformance: 'High',
      impactVisual: 'High',
      explanation:
        recRes !== nativeRes
          ? `Scaling below ${nativeRes} drastically cuts pixel shading cost on ${hw.gpuClass.replace('_', ' ')}.`
          : `Matches your panel's native ${nativeRes} pixel grid for crisp UI and text.`,
    },
    {
      key: 'upscaler',
      label: 'DLSS / FSR / XeSS',
      value: upscaler,
      impactPerformance: 'High',
      impactVisual: 'Low',
      explanation: usesUpscaler
        ? 'Reconstructs high-resolution detail from lower internal render res, recovering 25–45% FPS with minimal sharpness loss.'
        : 'Native rendering or game lacks temporal upscaling support.',
    },
    {
      key: 'textures',
      label: 'Texture Quality',
      value: recTexture,
      impactPerformance: 'Low',
      impactVisual: 'High',
      explanation: `Sized to fit within your ${vram} GB VRAM budget; textures cost almost zero FPS until VRAM overflows.`,
    },
    {
      key: 'shadows',
      label: 'Shadow Quality',
      value: recShadow,
      impactPerformance: 'High',
      impactVisual: 'Medium',
      explanation: 'High/Ultra shadow cascades consume 12–22% GPU time; Medium-High retains clean edges at far lower cost.',
    },
    {
      key: 'antiAliasing',
      label: 'Anti-Aliasing',
      value: recAA,
      impactPerformance: 'Medium',
      impactVisual: 'Medium',
      explanation: usesUpscaler
        ? 'Temporal upscalers replace heavy MSAA/TAA passes with cleaner edge reconstruction.'
        : 'Smooths jagged edges without MSAA bandwidth penalties.',
    },
    {
      key: 'ambientOcclusion',
      label: 'Ambient Occlusion',
      value: recAO,
      impactPerformance: 'Medium',
      impactVisual: 'Medium',
      explanation: 'Adds depth in corners and foliage; SSAO/HBAO Medium delivers ~85% of the visual depth at half the cost of Ultra/RTAO.',
    },
    {
      key: 'rayTracing',
      label: 'Ray Tracing',
      value: recRT,
      impactPerformance: 'High',
      impactVisual: 'Medium',
      explanation:
        recRT === 'Off'
          ? 'Ray tracing adds massive BVH CPU + RT core + VRAM overhead; disabling it protects frame consistency.'
          : 'Your RT-capable GPU and VRAM budget can sustain selective ray-traced lighting with upscaling enabled.',
    },
    {
      key: 'vsync',
      label: 'V-Sync',
      value: recVsync,
      impactPerformance: 'Low',
      impactVisual: 'Low',
      explanation: 'Standard V-Sync adds 1–2 frames of input lag; disable for competitive play or pair with VRR + frame cap.',
    },
    {
      key: 'fpsLimit',
      label: 'Frame Rate Limit',
      value: recFpsLimit,
      impactPerformance: 'Medium',
      impactVisual: 'None',
      explanation:
        hw.deviceCategory === 'laptop'
          ? 'Capping FPS prevents unnecessary GPU/CPU heat soak, fan noise, and battery drain.'
          : 'Aligning frame cap with display refresh stabilizes frame times and lowers power draw.',
    },
    {
      key: 'renderDistance',
      label: 'Render / Draw Distance',
      value: recRenderDist,
      impactPerformance: 'Medium',
      impactVisual: 'Medium',
      explanation: 'Draw distance scales CPU draw calls and geometry culling; tuning here relieves CPU bottlenecks.',
    },
    {
      key: 'effects',
      label: 'Effects / Volumetrics Quality',
      value: recEffects,
      impactPerformance: 'High',
      impactVisual: 'Medium',
      explanation: 'Volumetric fog, explosions, and particles cause sharp 1% low FPS dips during combat if set to Ultra.',
    },
  ];

  // Apply game-specific optimization overrides when available (Fix #10)
  const tuned = app.gameSpecificTuning;
  if (tuned) {
    for (const s of settings) {
      const override = tuned[s.key];
      if (override) {
        if (override.label) s.label = override.label;
        if (override.recommended && hw.gpuClass !== 'integrated' && profileId !== 'battery_saver_mode' && tier !== 'quality') {
          s.value = override.recommended;
        }
        if (override.explanation) s.explanation = override.explanation;
      }
    }
  }

  const finalShadow = settings.find((s) => s.key === 'shadows')?.value ?? recShadow;
  const comparison: SettingsComparisonRow[] = [
    {
      settingLabel: 'Overall Preset',
      currentOrBaseline: 'Default Auto (High)',
      recommended: recPreset,
      maxFps: 'Low / Competitive',
      maxQuality: 'Ultra / Cinematic',
    },
    {
      settingLabel: 'Resolution',
      currentOrBaseline: nativeRes,
      recommended: recRes,
      maxFps: nativeH > 1080 ? '1920×1080' : nativeRes,
      maxQuality: nativeRes,
    },
    {
      settingLabel: 'Upscaling (DLSS/FSR/XeSS)',
      currentOrBaseline: 'Off (Native)',
      recommended: upscaler,
      maxFps: getUpscalerLabel(system, app, 'performance'),
      maxQuality: getUpscalerLabel(system, app, 'quality'),
    },
    {
      settingLabel: 'Textures',
      currentOrBaseline: 'High',
      recommended: recTexture,
      maxFps: vram >= 8 ? 'Medium' : 'Low',
      maxQuality: vram >= 10 ? 'Ultra' : 'High',
    },
    {
      settingLabel: 'Shadows',
      currentOrBaseline: 'High',
      recommended: finalShadow,
      maxFps: 'Low',
      maxQuality: 'Ultra',
    },
    {
      settingLabel: 'Ray Tracing',
      currentOrBaseline: app.workloadWeights.supportsRayTracing ? 'Auto / Off' : 'N/A',
      recommended: recRT,
      maxFps: 'Off',
      maxQuality: app.workloadWeights.supportsRayTracing && system.gpu.supportsRayTracing ? 'On (High)' : 'N/A',
    },
    {
      settingLabel: 'FPS Cap',
      currentOrBaseline: 'Uncapped',
      recommended: recFpsLimit,
      maxFps: 'Uncapped / Display Max',
      maxQuality: `${hz} FPS`,
    },
  ];

  return { settings, comparison };
}

function buildProSettings(
  system: SystemProfile,
  app: ApplicationEntry,
  hw: EffectiveHardwareMetrics,
  profileId: OptimizationProfileId
): { settings: SettingRecommendation[]; comparison: SettingsComparisonRow[] } {
  const threads = system.cpu.threads ?? 8;
  const totalRam = hw.totalRamGb;
  const recRamAlloc = Math.max(4, Math.floor(totalRam * (totalRam >= 32 ? 0.72 : 0.65)));
  const isBattery = profileId === 'battery_saver_mode' || system.laptop.acAdapterConnected === false;

  const gpuAccel =
    system.gpu.supportsCuda && app.workloadWeights.supportsCudaAcceleration
      ? 'NVIDIA CUDA / OptiX + NVENC'
      : system.gpu.manufacturer === 'AMD'
        ? 'AMD HIP / OpenCL / AMF'
        : system.gpu.manufacturer === 'Intel'
          ? 'Intel QuickSync / OpenCL / oneAPI'
          : 'Metal / OpenCL (Hardware Accelerated)';

  const recPreview =
    isBattery || hw.gpuClass === 'integrated' || hw.effectiveVramGb < 6
      ? '1/4 Resolution + Smart Proxies'
      : totalRam >= 32 && hw.effectiveVramGb >= 8
        ? 'Full / 1/2 Resolution Live Playback'
        : '1/2 Resolution + Optimized Cache';

  const recRenderRes =
    app.category === 'Video Editing'
      ? hw.effectiveVramGb >= 8 && !isBattery
        ? 'Native 4K / 1080p Timeline (Match Source)'
        : '1080p Timeline + 4K Final Export'
      : 'Native Viewport (Adaptive Sampling)';

  const recThreadCount =
    isBattery
      ? `${Math.max(2, Math.floor(threads * 0.5))} Threads (Efficiency Cap)`
      : `${Math.max(2, threads - 2)}–${threads} Threads (Leave 1–2 for OS/UI)`;

  const storageRec =
    system.storage.type === 'NVMe SSD'
      ? 'Keep Project + Scratch Cache on NVMe SSD (Ensure >=15% free space)'
      : 'Move Scratch/Media Cache to fastest SSD; avoid HDD for live 4K scrubbing or builds';

  const settings: SettingRecommendation[] = [
    {
      key: 'renderingSettings',
      label: 'Recommended Rendering Settings',
      value: isBattery
        ? 'Draft / Adaptive Denoising (Low Power)'
        : hw.effectiveVramGb >= 8
          ? 'Hardware Encoder (2-Pass / High Bitrate) + OptiX/GPU Denoiser'
          : 'Tile-Based Render + Memory-Safe Chunking',
      impactPerformance: 'High',
      impactVisual: 'Low',
      explanation: 'Balances output quality against VRAM ceiling and sustained power draw.',
    },
    {
      key: 'previewQuality',
      label: 'Preview / Viewport Quality',
      value: recPreview,
      impactPerformance: 'High',
      impactVisual: 'Medium',
      explanation: 'Dropping live preview scaling keeps scrubbing/viewport responsive without degrading final export quality.',
    },
    {
      key: 'hwAccel',
      label: 'Hardware Acceleration Settings',
      value: gpuAccel,
      impactPerformance: 'High',
      impactVisual: 'None',
      explanation: `Routes decode/encode and compute kernels directly onto ${system.gpu.model || 'your GPU'} instead of slow CPU software fallbacks.`,
    },
    {
      key: 'memoryAlloc',
      label: 'Memory Allocation Recommendations',
      value: `Reserve ${recRamAlloc} GB for ${app.name} (Leave ${Math.max(4, totalRam - recRamAlloc)} GB for OS)`,
      impactPerformance: 'High',
      impactVisual: 'None',
      explanation: 'Prevents OS pagefile/swap thrashing while giving the app maximum headroom for cache frames and compilers.',
    },
    {
      key: 'renderRes',
      label: 'Rendering Resolution',
      value: recRenderRes,
      impactPerformance: 'High',
      impactVisual: 'High',
      explanation: 'Working in a lighter timeline or adaptive viewport saves VRAM until final master export.',
    },
    {
      key: 'multithreading',
      label: 'Multithreading Recommendations',
      value: recThreadCount,
      impactPerformance: 'High',
      impactVisual: 'None',
      explanation: 'Reserving 1–2 logical threads prevents UI freezes and thermal spikes during heavy background compiles/renders.',
    },
    {
      key: 'gpuAccel',
      label: 'GPU Acceleration Policy',
      value:
        hw.deviceCategory === 'laptop' && system.laptop.hybridGraphics === 'optimus_hybrid'
          ? 'Force High-Performance dGPU in OS Graphics Settings'
          : hw.gpuClass === 'integrated'
            ? 'Enable Unified/Shared GPU Assist + Keep 16GB+ Dual-Channel RAM'
            : 'Dedicated GPU Compute Primary (CUDA/HIP/Vulkan)',
      impactPerformance: 'High',
      impactVisual: 'None',
      explanation:
        hw.deviceCategory === 'laptop'
          ? 'Prevents hybrid laptops from accidentally running heavy creative/AI workloads on the low-power iGPU.'
          : 'Maximizes GPU compute throughput.',
    },
    {
      key: 'storageCache',
      label: 'Project & Cache Storage',
      value: storageRec,
      impactPerformance: 'Medium',
      impactVisual: 'None',
      explanation: 'Media caches, shader builds, and LLM weight loading are strongly I/O latency bound.',
    },
  ];

  const comparison: SettingsComparisonRow[] = [
    {
      settingLabel: 'Preview / Viewport',
      currentOrBaseline: 'Full Resolution',
      recommended: recPreview,
      maxFps: '1/4 Resolution + Proxies',
      maxQuality: 'Full Resolution + 10-bit',
    },
    {
      settingLabel: 'Hardware Acceleration',
      currentOrBaseline: 'Default / Auto',
      recommended: gpuAccel,
      maxFps: gpuAccel,
      maxQuality: gpuAccel,
    },
    {
      settingLabel: 'RAM Allocation',
      currentOrBaseline: 'OS Default',
      recommended: `${recRamAlloc} GB`,
      maxFps: `${Math.max(4, Math.floor(totalRam * 0.78))} GB`,
      maxQuality: `${recRamAlloc} GB`,
    },
    {
      settingLabel: 'Worker Threads',
      currentOrBaseline: 'All Threads (100%)',
      recommended: recThreadCount,
      maxFps: `${threads} Threads (Max)`,
      maxQuality: `${Math.max(2, threads - 2)} Threads`,
    },
  ];

  return { settings, comparison };
}

function buildUpgradeAdvisor(
  system: SystemProfile,
  hw: EffectiveHardwareMetrics,
  bottleneck: BottleneckDetail
): UpgradeSuggestion[] {
  const suggestions: UpgradeSuggestion[] = [];
  const isLaptop = hw.deviceCategory === 'laptop';

  if (isLaptop) {
    if (hw.totalRamGb < 16 || system.ram.channelConfig === 'single') {
      suggestions.push({
        component: 'Upgrade to Dual-Channel 16GB / 32GB SO-DIMM RAM',
        priority: 'Critical',
        estimatedGain: '+15% to +35% in iGPU / CPU-bound & Dev workloads',
        reason: 'Single-channel or 8GB RAM starves both laptop CPUs and hybrid graphics bandwidth (if not soldered).',
        applicableTo: 'laptop',
        cautionNote: 'Verify whether your laptop uses replaceable SO-DIMM slots or soldered LPDDR memory before purchasing.',
      });
    }
    if (system.storage.type === 'HDD' || system.storage.type === 'unknown') {
      suggestions.push({
        component: 'NVMe M.2 SSD Upgrade / Secondary Slot',
        priority: 'High',
        estimatedGain: '3x–6x faster load times, shader caching & project builds',
        reason: 'NVMe storage eliminates asset streaming stutters and build I/O stalls.',
        applicableTo: 'laptop',
      });
    }
    if (hw.thermalFactor < 0.9 || system.laptop.coolingTier === 'thin_light') {
      suggestions.push({
        component: 'High-Static-Pressure Laptop Cooling Pad + Rear Stand',
        priority: 'High',
        estimatedGain: '5°C–10°C lower temps & +8%–15% sustained boost',
        reason: 'Laptops cannot swap GPUs; reducing thermal throttling directly unlocks higher sustained Dynamic Boost wattage.',
        applicableTo: 'laptop',
      });
    }
    if (bottleneck.primaryBottleneck === 'GPU Bottlenecked' || bottleneck.primaryBottleneck === 'VRAM Limited') {
      suggestions.push({
        component: 'External Display (MUX/USB-C DP Bypass) or Higher-TGP Laptop Tier',
        priority: 'Medium',
        estimatedGain: '+5%–10% FPS via Optimus bypass (if USB-C wires to dGPU)',
        reason: 'Laptop GPUs are soldered; connecting an external monitor directly to the dGPU port bypasses iGPU copy overhead.',
        applicableTo: 'laptop',
      });
    }
  } else {
    // Desktop upgrades
    if (bottleneck.primaryBottleneck === 'GPU Bottlenecked' || bottleneck.primaryBottleneck === 'VRAM Limited') {
      const matchedGpu = matchGpuBenchmark(system.gpu.model, 'desktop_dedicated')?.desktop;
      suggestions.push({
        component: `Desktop GPU Upgrade (${hw.effectiveVramGb < 8 ? '12GB–16GB VRAM Class' : 'Next Performance Tier'})`,
        priority: 'Critical',
        estimatedGain: '+35% to +85% FPS / Render Throughput',
        reason: `${bottleneck.primaryBottleneck} is your primary limit; moving to a higher-VRAM desktop card removes texture and shader ceilings.`,
        applicableTo: 'desktop',
        cautionNote: matchedGpu ? `Verify PSU wattage (currently ${system.desktop.psuWattage ?? 'Unknown'}W) supports the target card.` : undefined,
      });
    }
    if (bottleneck.primaryBottleneck === 'CPU Bottlenecked') {
      suggestions.push({
        component: 'Desktop CPU + Platform Cache Upgrade (e.g. X3D / High-IPC Tier)',
        priority: 'Critical',
        estimatedGain: '+25% to +45% in 1% Low FPS & Compiles',
        reason: 'High-cache desktop CPUs dramatically lift minimum frame rates in open-world and competitive titles.',
        applicableTo: 'desktop',
      });
    }
    if (hw.totalRamGb < 16 || (hw.totalRamGb < 32 && bottleneck.primaryBottleneck === 'RAM Limited')) {
      suggestions.push({
        component: '32 GB Dual-Channel DDR4/DDR5 Kit',
        priority: 'High',
        estimatedGain: 'Eliminates swap stutters in UE5, Video Editing & Multitasking',
        reason: `Currently at ${hw.totalRamGb} GB; 32 GB provides comfortable headroom for modern workloads.`,
        applicableTo: 'desktop',
      });
    }
    if (system.desktop.cpuCoolerType === 'stock' || system.desktop.caseAirflow === 'restricted' || hw.thermalFactor < 0.94) {
      suggestions.push({
        component: 'Tower Air Cooler / 240mm AIO + Mesh Front Airflow',
        priority: 'Medium',
        estimatedGain: '8°C–15°C cooler & quieter sustained boost clocks',
        reason: 'Better desktop cooling unlocks automatic PBO/Turbo boost duration safely.',
        applicableTo: 'desktop',
      });
    }
  }

  if (suggestions.length === 0) {
    suggestions.push({
      component: 'No Immediate Hardware Bottleneck Detected',
      priority: 'Low',
      estimatedGain: 'Hardware is well-matched for this workload',
      reason: 'Focus on driver updates, XMP/EXPO verification, and profile tuning before spending on upgrades.',
      applicableTo: hw.deviceCategory,
    });
  }

  return suggestions;
}

function pickDesktopCpu(minSingle: number, minMulti: number) {
  const sorted = [...DESKTOP_CPUS].sort((a, b) => a.singleCoreScore + a.multiCoreScore - (b.singleCoreScore + b.multiCoreScore));
  return sorted.find((c) => c.singleCoreScore >= minSingle && c.multiCoreScore >= minMulti) ?? sorted[sorted.length - 1];
}

function pickLaptopCpu(minSingle: number, minMulti: number) {
  const sorted = [...LAPTOP_CPUS].sort(
    (a, b) => a.singleCoreScoreAtBaseTdp + a.multiCoreScoreAtBaseTdp - (b.singleCoreScoreAtBaseTdp + b.multiCoreScoreAtBaseTdp)
  );
  return (
    sorted.find((c) => c.singleCoreScoreAtBaseTdp >= minSingle && c.multiCoreScoreAtBaseTdp >= minMulti) ??
    sorted[sorted.length - 1]
  );
}

function pickDesktopGpu(minScore: number, minVram: number) {
  const sorted = [...DESKTOP_GPUS].sort((a, b) => a.rasterScore1080p - b.rasterScore1080p);
  return sorted.find((g) => g.rasterScore1080p >= minScore && g.vramGb >= minVram) ?? sorted[sorted.length - 1];
}

function pickLaptopGpu(minScore: number, minVram: number) {
  const sortedIgpu = [...INTEGRATED_GPUS].sort((a, b) => a.rasterScore1080p - b.rasterScore1080p);
  if (minScore <= 32 && minVram <= 2) {
    const igpu = sortedIgpu.find((g) => g.rasterScore1080p >= minScore);
    if (igpu) {
      return {
        label: igpu.name,
        note: 'Integrated GPU sufficient with dual-channel RAM (no dedicated GPU required).',
      };
    }
  }
  const sorted = [...LAPTOP_GPUS].sort((a, b) => a.rasterScore1080pAtRefTgp - b.rasterScore1080pAtRefTgp);
  const match = sorted.find((g) => g.rasterScore1080pAtRefTgp >= minScore && g.vramGb >= minVram) ?? sorted[sorted.length - 1];
  return {
    label: `${match.name} (${match.referenceTgpWatts}W+ TGP)`,
    note: `${match.vramGb} GB VRAM • Look for >=${match.referenceTgpWatts}W TGP chassis for full performance.`,
  };
}

function formatRamPurchaseLabel(gb: number, isLaptop: boolean, prefersFast: boolean): { ram: string; note: string } {
  const form = isLaptop ? 'SO-DIMM Laptop Kit' : 'Desktop DIMM Kit';
  if (gb >= 32) {
    return {
      ram: `32 GB (2×16 GB) DDR5-5600 / DDR4-3200 ${form}`,
      note: 'Dual-channel 32 GB eliminates memory swapping in large worlds, mods & multitasking.',
    };
  }
  if (gb >= 16) {
    return {
      ram: `16 GB (2×8 GB) ${prefersFast ? 'DDR5-4800+ / DDR4-3600' : 'DDR4-3200 / DDR5-4800'} ${form}`,
      note: `Dual-channel 2-stick (${form}) required for full memory bandwidth.`,
    };
  }
  return {
    ram: `${gb} GB (2×${Math.max(4, gb / 2)} GB) Dual-Channel ${form}`,
    note: 'Dual-channel configuration strongly recommended even on budget builds.',
  };
}

function buildPurchaseGuide(
  system: SystemProfile,
  app: ApplicationEntry,
  hw: EffectiveHardwareMetrics
): PurchaseRecommendation {
  const req = app.requirements;
  const isLaptop = hw.deviceCategory === 'laptop';
  const highRes = (system.display.heightPx ?? 1080) >= 1400;

  const tiers: PurchaseTierSpec[] = (
    [
      {
        tierName: 'Minimum Playable' as const,
        cpuSingle: req.minCpuSingle,
        cpuMulti: req.minCpuMulti,
        gpuScore: req.minGpuScore1080p,
        ramGb: req.minRamGb,
        vramGb: req.minVramGb,
      },
      {
        tierName: 'Recommended Smooth' as const,
        cpuSingle: req.recommendedCpuSingle,
        cpuMulti: req.recommendedCpuMulti,
        gpuScore: highRes ? Math.round(req.recommendedGpuScore1080p * 1.25) : req.recommendedGpuScore1080p,
        ramGb: req.recommendedRamGb,
        vramGb: req.recommendedVramGb,
      },
      {
        tierName: 'Ultra / High-Refresh' as const,
        cpuSingle: Math.round(req.recommendedCpuSingle * 1.2),
        cpuMulti: Math.round(req.recommendedCpuMulti * 1.25),
        gpuScore: Math.round(req.recommendedGpuScore1080p * (highRes ? 1.65 : 1.45)),
        ramGb: Math.max(16, req.recommendedRamGb >= 32 ? 32 : req.recommendedRamGb * 2 >= 32 ? 32 : 16),
        vramGb: Math.max(req.recommendedVramGb, req.recommendedVramGb >= 12 ? 16 : 12),
      },
    ] as const
  ).map((t) => {
    const ramInfo = formatRamPurchaseLabel(t.ramGb, isLaptop, t.tierName !== 'Minimum Playable');
    if (isLaptop) {
      const cpu = pickLaptopCpu(t.cpuSingle, t.cpuMulti);
      const gpu = pickLaptopGpu(t.gpuScore, t.vramGb);
      return {
        tierName: t.tierName,
        processor: cpu.name,
        processorNote: `${cpu.cores}C/${cpu.threads}T • ${cpu.baseTdpWatts}W–${cpu.maxTurboWatts}W TDP`,
        ram: ramInfo.ram,
        ramNote: ramInfo.note,
        graphics: gpu.label,
        graphicsNote: gpu.note,
      };
    }

    const cpu = pickDesktopCpu(t.cpuSingle, t.cpuMulti);
    const gpu = pickDesktopGpu(t.gpuScore, t.vramGb);
    return {
      tierName: t.tierName,
      processor: cpu.name,
      processorNote: `${cpu.cores}C/${cpu.threads}T • Up to ${cpu.boostClockGhz} GHz (${cpu.tdpWatts}W TDP)`,
      ram: ramInfo.ram,
      ramNote: ramInfo.note,
      graphics: gpu.name,
      graphicsNote: `${gpu.vramGb} GB VRAM • Recommended PSU: ${gpu.recommendedPsuWatts}W+`,
    };
  });

  const processorMeetsRec =
    hw.cpuSingleScore >= req.recommendedCpuSingle && hw.cpuMultiScore >= req.recommendedCpuMulti;
  const ramMeetsRec = hw.totalRamGb >= req.recommendedRamGb;
  const graphicsMeetsRec =
    hw.gpuScore1080p >= req.recommendedGpuScore1080p && hw.effectiveVramGb >= req.recommendedVramGb;

  const purchasingGuidanceNote = isLaptop
    ? 'Laptop CPUs and GPUs are soldered to the motherboard: you can directly buy and upgrade SO-DIMM RAM (unless soldered LPDDR) and NVMe SSDs, while CPU/GPU targets represent the laptop spec to purchase.'
    : 'Desktop PCs allow individual component upgrades: check motherboard socket compatibility for CPU/RAM and verify PSU wattage before buying a new GPU.';

  return {
    appName: app.name,
    deviceCategory: hw.deviceCategory,
    purchasingGuidanceNote,
    currentStatus: {
      processorMeetsRec,
      ramMeetsRec,
      graphicsMeetsRec,
    },
    tiers,
  };
}

export function runOptimizationAnalysis(
  system: SystemProfile,
  app: ApplicationEntry,
  requestedProfileId: OptimizationProfileId,
  predictionOptions?: PredictionOptions
): OptimizationResult {
  const hw = computeEffectiveHardware(system, requestedProfileId);
  const profileId = normalizeProfileForDevice(requestedProfileId, hw.deviceCategory);
  const profiles = getProfilesForDevice(hw.deviceCategory);
  const profileLabel = profiles.find((p) => p.id === profileId)?.label ?? 'Balanced';

  const validation = validateHardwareProfile(system);
  const bottleneck = analyzeBottlenecks(system, app, hw);
  const prediction = predictPerformance(system, app, hw, bottleneck, profileId, predictionOptions);

  const built =
    app.kind === 'game'
      ? buildGameSettings(system, app, hw, bottleneck, profileId)
      : buildProSettings(system, app, hw, profileId);

  const systemGuidance: string[] = [...hw.notes];
  const manualApplyChecklist: string[] = [];
  const safetyNotes: string[] = [
    'SpecBench runs safely in read/advisory mode and NEVER modifies OS registry, BIOS, overclock voltages, or game config files automatically.',
  ];

  if (hw.deviceCategory === 'laptop') {
    if (profileId === 'performance_mode') {
      systemGuidance.push('Laptop Performance Mode: Plug in OEM AC charger, select Manufacturer Performance/Turbo profile, and verify rear intake clearance.');
      manualApplyChecklist.push('Connect OEM AC power brick before launching.');
      manualApplyChecklist.push('Set Windows Power Mode (or Linux powerprofilesctl) to Performance.');
      if (system.laptop.hybridGraphics === 'optimus_hybrid') {
        manualApplyChecklist.push(`Assign ${app.name} to High-Performance dGPU in OS Graphics Settings (or enable MUX switch if equipped).`);
      }
      safetyNotes.push('Monitor CPU (<95°C) and GPU (<86°C) during extended sessions; elevate laptop rear edge for airflow.');
    } else if (profileId === 'battery_saver_mode') {
      systemGuidance.push('Laptop Battery Saver Mode: Prioritizes battery runtime and low fan acoustics with strict frame caps.');
      manualApplyChecklist.push('Switch OS Power Mode to Best Power Efficiency / Power Saver.');
      manualApplyChecklist.push('Close background browsers, RGB utilities, and cloud sync daemons.');
      manualApplyChecklist.push('Apply the recommended 40 FPS cap inside the game or GPU driver control panel.');
    } else {
      systemGuidance.push('Laptop Balanced Mode: Keeps fan noise and chassis temps comfortable while maintaining smooth frame pacing.');
      manualApplyChecklist.push('Keep laptop on AC power for sustained gaming/rendering, or cap FPS at 60 when unplugged.');
    }
  } else {
    systemGuidance.push(`Desktop ${profileLabel}: Optimized for desktop thermal dissipation and full-power PCIe GPU delivery.`);
    manualApplyChecklist.push(`Apply the recommended ${app.kind === 'game' ? 'graphics' : 'performance'} settings inside ${app.name}.`);
    manualApplyChecklist.push('Verify RAM XMP / EXPO profile is enabled in BIOS so memory runs at rated speed.');
    if (system.desktop.psuWattage !== null) {
      safetyNotes.push(`PSU Check: ${system.desktop.psuWattage}W unit recorded. Do not raise GPU power limits above 100% without PSU headroom.`);
    }
    if (profileId === 'max_fps') {
      safetyNotes.push('Overclocking Note: SpecBench only shows informational OC headroom — never push voltage/clocks without stress-testing temps.');
    }
  }

  return {
    profileId,
    profileLabel,
    deviceCategoryUsed: hw.deviceCategory,
    gpuClassUsed: hw.gpuClass,
    identificationStates: hw.identificationStates,
    validation,
    bottleneck,
    gameSettings: app.kind === 'game' ? built.settings : undefined,
    proSettings: app.kind === 'pro' ? built.settings : undefined,
    comparisonRows: built.comparison,
    prediction,
    systemGuidance,
    manualApplyChecklist,
    safetyNotes,
    upgradeSuggestions: buildUpgradeAdvisor(system, hw, bottleneck),
    purchaseGuide: buildPurchaseGuide(system, app, hw),
  };
}
