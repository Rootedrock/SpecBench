import { matchCpuBenchmark, matchGpuBenchmark } from '../data/benchmarks';
import type { DetectedGpuCandidate, GpuClass, SystemProfile } from '../types/smartspec';

interface WebGpuAdapterLike {
  info?: {
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  };
  requestAdapterInfo?: () => Promise<{
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  }>;
}

interface NavigatorExtended extends Navigator {
  deviceMemory?: number;
  userAgentData?: {
    platform?: string;
    mobile?: boolean;
    getHighEntropyValues?: (hints: string[]) => Promise<{
      architecture?: string;
      bitness?: string;
      platformVersion?: string;
      model?: string;
    }>;
  };
  getBattery?: () => Promise<{
    charging: boolean;
    level: number;
  }>;
  gpu?: {
    requestAdapter?: () => Promise<WebGpuAdapterLike | null>;
  };
}

function estimateRefreshRateHz(sampleMs = 350): Promise<number | null> {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const timestamps: number[] = [];
    const start = performance.now();
    function step(now: number) {
      timestamps.push(now);
      if (now - start < sampleMs && timestamps.length < 60) {
        requestAnimationFrame(step);
      } else {
        if (timestamps.length < 5) {
          resolve(null);
          return;
        }
        const deltas: number[] = [];
        for (let i = 1; i < timestamps.length; i++) {
          deltas.push(timestamps[i] - timestamps[i - 1]);
        }
        deltas.sort((a, b) => a - b);
        const medianDelta = deltas[Math.floor(deltas.length / 2)];
        if (!medianDelta || medianDelta <= 0) {
          resolve(null);
          return;
        }
        const rawHz = 1000 / medianDelta;
        const standardRates = [60, 75, 90, 120, 144, 165, 180, 240, 300, 360];
        const snapped = standardRates.reduce((prev, curr) =>
          Math.abs(curr - rawHz) < Math.abs(prev - rawHz) ? curr : prev
        );
        resolve(Math.abs(snapped - rawHz) <= 6 ? snapped : Math.round(rawHz));
      }
    }
    requestAnimationFrame(step);
  });
}

function detectWebGlGpu(): {
  vendor: string | null;
  renderer: string | null;
  apis: string[];
} {
  if (typeof document === 'undefined') {
    return { vendor: null, renderer: null, apis: [] };
  }
  const apis: string[] = [];
  let vendor: string | null = null;
  let renderer: string | null = null;

  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    const gl = gl2 || canvas.getContext('webgl');
    if (gl2) apis.push('WebGL 2.0');
    else if (gl) apis.push('WebGL 1.0');

    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const unmaskedVendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL);
        const unmaskedRenderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        vendor = typeof unmaskedVendor === 'string' && unmaskedVendor ? unmaskedVendor : null;
        renderer = typeof unmaskedRenderer === 'string' && unmaskedRenderer ? unmaskedRenderer : null;
      } else {
        const v = gl.getParameter(gl.VENDOR);
        const r = gl.getParameter(gl.RENDERER);
        vendor = typeof v === 'string' ? v : null;
        renderer = typeof r === 'string' ? r : null;
      }
    }
  } catch {
    // Ignore blocked WebGL context
  }

  if (typeof navigator !== 'undefined' && 'gpu' in navigator && (navigator as NavigatorExtended).gpu) {
    apis.push('WebGPU');
  }

  return { vendor, renderer, apis };
}

export function cleanRendererModel(raw: string | null): string | null {
  if (!raw) return null;
  const noMarks = raw.replace(/\((?:TM|R)\)/gi, '');
  // Handle ANGLE (Vendor, Device Name (0x...) Direct3D11/OpenGL/Vulkan...)
  const angleMatch = noMarks.match(/ANGLE\s*\([^,]+,\s*([^,]+)/i);
  const base = angleMatch?.[1] ?? noMarks;
  return base
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/\s*(Direct3D\d+|D3D\d+|OpenGL|Vulkan|vs_\d+_\d+|ps_\d+_\d+).*$/i, '')
    .replace(/^Mesa\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function detectWebGpuInfo(): Promise<{ description: string | null; vendor: string | null }> {
  try {
    const nav = navigator as NavigatorExtended;
    const adapter = await nav.gpu?.requestAdapter?.();
    if (!adapter) return { description: null, vendor: null };
    const info = adapter.info ?? (await adapter.requestAdapterInfo?.());
    return {
      description: info?.description || info?.device || null,
      vendor: info?.vendor || null,
    };
  } catch {
    return { description: null, vendor: null };
  }
}

function inferGpuVendor(text: string | null): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (lower.includes('nvidia') || lower.includes('geforce') || lower.includes('rtx') || lower.includes('gtx') || /\bgt\s*\d{3}\b/i.test(lower) || lower.includes('quadro')) {
    return 'NVIDIA';
  }
  if (lower.includes('amd') || lower.includes('radeon') || lower.includes('ati')) {
    return 'AMD';
  }
  if (lower.includes('intel') || lower.includes('iris') || lower.includes('uhd') || lower.includes('arc') || /\bhd graphics\b/i.test(lower)) {
    return 'Intel';
  }
  if (lower.includes('apple')) {
    return 'Apple';
  }
  if (lower.includes('qualcomm') || lower.includes('adreno')) {
    return 'Qualcomm';
  }
  return null;
}

function inferGpuClassFromString(renderer: string | null): GpuClass | null {
  if (!renderer) return null;
  const lower = renderer.toLowerCase();
  if (
    lower.includes('iris') ||
    lower.includes('uhd') ||
    lower.includes('hd graphics') ||
    lower.includes('vega') ||
    /(610|660|680|740|760|780|880|890)m\b/.test(lower) ||
    /(130|140)v\b/.test(lower) ||
    lower.includes('radeon graphics') ||
    lower.includes('adreno') ||
    lower.includes('apple') ||
    lower.includes('llvmpipe') ||
    lower.includes('swiftshader')
  ) {
    return 'integrated';
  }
  if (lower.includes('laptop') || lower.includes('mobile') || lower.includes('max-q') || /\bmx\s*\d{3}\b/i.test(lower)) {
    return 'laptop_dedicated';
  }
  // Ambiguous discrete GPU strings from browser cannot be guaranteed desktop vs laptop!
  return null;
}

function parseOsFromUserAgent(ua: string): { osName: string | null; osVersion: string | null; arch: string | null } {
  let osName: string | null = null;
  let osVersion: string | null = null;
  let arch: string | null = null;

  if (/Windows NT 10\.0/i.test(ua)) {
    osName = 'Windows';
    osVersion = '10 / 11';
  } else if (/Mac OS X ([0-9_]+)/i.test(ua)) {
    osName = 'macOS';
    osVersion = ua.match(/Mac OS X ([0-9_]+)/i)?.[1]?.replace(/_/g, '.') ?? null;
  } else if (/Ubuntu/i.test(ua)) {
    osName = 'Linux (Ubuntu)';
  } else if (/Linux/i.test(ua)) {
    osName = 'Linux';
  }

  if (/x86_64|Win64|WOW64|amd64/i.test(ua)) arch = 'x86_64';
  else if (/arm64|aarch64/i.test(ua)) arch = 'ARM64';

  return { osName, osVersion, arch };
}

/**
 * Browser-based hardware detection (Section 2).
 * Strictly avoids fabricating inaccessible values (VRAM, exact CPU model, clock speeds,
 * NVMe/SSD vs HDD, GPU TGP, thermals). Missing items remain `null`.
 */
export async function detectBrowserHardware(): Promise<SystemProfile> {
  const nav = navigator as NavigatorExtended;
  const uaInfo = parseOsFromUserAgent(navigator.userAgent || '');

  let architecture = uaInfo.arch;
  let osName = uaInfo.osName;
  let osVersion = uaInfo.osVersion;

  if (nav.userAgentData?.getHighEntropyValues) {
    try {
      const high = await nav.userAgentData.getHighEntropyValues([
        'architecture',
        'bitness',
        'platformVersion',
      ]);
      if (high.architecture) {
        architecture = high.bitness ? `${high.architecture} (${high.bitness}-bit)` : high.architecture;
      }
      if (nav.userAgentData.platform) {
        osName = nav.userAgentData.platform;
      }
      if (high.platformVersion && osName === 'Windows') {
        const major = parseInt(high.platformVersion.split('.')[0] || '0', 10);
        osVersion = major >= 13 ? '11' : '10';
      }
    } catch {
      // Ignore permission rejection
    }
  }

  const threads = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null;
  const browserRam = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;

  const [webgl, webgpuInfo] = await Promise.all([
    Promise.resolve(detectWebGlGpu()),
    detectWebGpuInfo(),
  ]);
  const cleanedGpu = cleanRendererModel(webgl.renderer) || cleanRendererModel(webgpuInfo.description);
  const gpuVendor = inferGpuVendor(cleanedGpu || webgl.vendor || webgpuInfo.vendor);
  const inferredClass = inferGpuClassFromString(cleanedGpu || webgl.renderer);
  const matchedGpu = matchGpuBenchmark(cleanedGpu || webgl.renderer, inferredClass);
  const isIntegrated = (matchedGpu?.kind ?? inferredClass) === 'integrated';
  const matchedVram = matchedGpu?.desktop?.vramGb ?? matchedGpu?.laptop?.vramGb ?? null;
  const sharedBudget = isIntegrated && browserRam ? Number(Math.min(browserRam * 0.5, 8).toFixed(1)) : null;

  // Battery detection (often indicates a laptop if battery exists and isn't 100% permanent AC desktop)
  let batteryPercent: number | null = null;
  let acAdapterConnected: boolean | null = null;
  let inferredDeviceCategory: 'desktop' | 'laptop' | null = null;

  if (nav.getBattery) {
    try {
      const bat = await nav.getBattery();
      batteryPercent = Math.round(bat.level * 100);
      acAdapterConnected = bat.charging;
      // Only infer laptop if battery level < 100 or not charging (desktop UPS/no-battery usually reports charging:true level:1)
      if (!bat.charging || bat.level < 0.99) {
        inferredDeviceCategory = 'laptop';
      }
    } catch {
      // Unsupported
    }
  }

  // Storage API only reveals browser origin quota, NOT physical SSD/HDD capacity or drive type
  let quotaAvailGb: number | null = null;
  let quotaTotalGb: number | null = null;
  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === 'number' && typeof est.usage === 'number') {
        quotaTotalGb = Number((est.quota / 1024 ** 3).toFixed(1));
        quotaAvailGb = Number(((est.quota - est.usage) / 1024 ** 3).toFixed(1));
      }
    } catch {
      // Unsupported
    }
  }

  const refreshRateHz = await estimateRefreshRateHz();
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const screenW = typeof window !== 'undefined' ? Math.round(window.screen.width * dpr) : null;
  const screenH = typeof window !== 'undefined' ? Math.round(window.screen.height * dpr) : null;

  return {
    id: 'active-system',
    name: 'Detected Device (Browser Scan)',
    deviceCategory: inferredDeviceCategory,
    osName,
    osVersion,
    deviceManufacturer: null,
    deviceModel: null,
    cpu: {
      manufacturer: null,
      model: null, // Browsers intentionally hide exact CPU model strings
      cores: null, // Only logical threads are exposed via hardwareConcurrency
      threads,
      baseClockGhz: null,
      maxClockGhz: null,
      architecture,
      tdpWatts: null,
      benchmarkId: null,
    },
    gpu: {
      manufacturer: gpuVendor,
      model: cleanedGpu,
      gpuClass: matchedGpu?.kind ?? inferredClass,
      // Integrated GPUs have 0 dedicated VRAM; never treat shared RAM as dedicated VRAM
      vramGb: isIntegrated ? 0 : matchedVram,
      dedicatedVramGb: isIntegrated ? 0 : matchedVram,
      sharedGpuMemoryGb: sharedBudget,
      gpuMemoryBudgetGb: isIntegrated ? sharedBudget : matchedVram,
      graphicsApis: webgl.apis,
      rawRendererString: webgl.renderer,
      benchmarkId: matchedGpu?.id ?? null,
      supportsDlss:
        matchedGpu?.desktop?.supportsDlss ??
        matchedGpu?.laptop?.supportsDlss ??
        (gpuVendor === 'NVIDIA' && /rtx/i.test(cleanedGpu || '')),
      supportsFsr: true,
      supportsXess: gpuVendor !== 'Apple',
      supportsRayTracing:
        matchedGpu?.desktop?.supportsRayTracing ??
        matchedGpu?.laptop?.supportsRayTracing ??
        /rtx|rx 6\d00|rx 7\d00|arc/i.test(cleanedGpu || ''),
      supportsCuda: gpuVendor === 'NVIDIA',
    },
    ram: {
      totalGb: browserRam,
      availableGb: null,
      utilizationPercent: null,
      type: null,
      speedMhz: null,
      channelConfig: 'unknown',
      browserCapped: browserRam !== null && browserRam >= 8,
    },
    storage: {
      type: 'unknown',
      availableGb: quotaAvailGb,
      totalGb: quotaTotalGb,
      isBrowserQuotaOnly: quotaTotalGb !== null,
    },
    display: {
      widthPx: screenW,
      heightPx: screenH,
      refreshRateHz,
      refreshRateEstimated: refreshRateHz !== null,
      scaleFactor: dpr,
    },
    desktop: {
      cpuCoolerType: 'unknown',
      gpuCoolingType: 'unknown',
      caseAirflow: 'unknown',
      psuWattage: null,
      ambientTempC: null,
      cpuTempC: null,
      gpuTempC: null,
      overclockingEnabled: false,
    },
    laptop: {
      manufacturer: null,
      model: null,
      gpuTgpWatts: null,
      dynamicBoostSupported: null,
      dynamicBoostWatts: null,
      hybridGraphics: 'unknown',
      coolingTier: 'unknown',
      thermalThrottling: 'unknown',
      batteryCapacityWh: null,
      batteryPercent,
      acAdapterConnected,
      powerMode: 'unknown',
      cpuPowerLimitWatts: null,
      cpuTempC: null,
      gpuTempC: null,
    },
    provenance: {
      cpu: threads ? 'browser' : 'unknown',
      gpu: cleanedGpu ? 'browser' : 'unknown',
      ram: browserRam ? 'browser' : 'unknown',
      storage: quotaTotalGb ? 'browser' : 'unknown',
      display: screenW ? 'browser' : 'unknown',
      powerThermal: batteryPercent !== null ? 'browser' : 'unknown',
    },
    identificationStates: {
      deviceCategory: inferredDeviceCategory ? 'estimated' : 'unknown',
      cpu: 'unknown', // Browsers never expose exact CPU model
      gpu: matchedGpu ? 'matched' : cleanedGpu ? 'estimated' : 'unknown',
      vram: isIntegrated ? 'matched' : matchedVram !== null ? 'matched' : 'unknown',
      ram: browserRam ? 'estimated' : 'unknown',
      displayRefresh: refreshRateHz ? 'estimated' : 'unknown',
    },
    lastScannedAt: new Date().toISOString(),
  };
}

/**
 * Curated realistic presets so users can test Desktop vs Laptop vs Integrated intelligence immediately
 * or load a baseline template before customizing.
 */
export function createSampleProfile(preset: 'gaming-laptop' | 'gaming-desktop' | 'ultrabook-igpu'): SystemProfile {
  if (preset === 'gaming-desktop') {
    const gpu = matchGpuBenchmark('RTX 4070 Super', 'desktop_dedicated')!;
    const cpu = matchCpuBenchmark('Ryzen 7 7800X3D', 'desktop')!;
    return {
      id: 'preset-desktop',
      name: 'Custom Gaming Desktop (RTX 4070 Super)',
      deviceCategory: 'desktop',
      osName: 'Windows',
      osVersion: '11',
      deviceManufacturer: 'Custom ATX Build',
      deviceModel: 'B650 + Mid-Tower Mesh',
      cpu: {
        manufacturer: 'AMD',
        model: cpu.desktop!.name,
        cores: cpu.desktop!.cores,
        threads: cpu.desktop!.threads,
        baseClockGhz: cpu.desktop!.baseClockGhz,
        maxClockGhz: cpu.desktop!.boostClockGhz,
        architecture: cpu.desktop!.architecture,
        tdpWatts: cpu.desktop!.tdpWatts,
        benchmarkId: cpu.id,
      },
      gpu: {
        manufacturer: 'NVIDIA',
        model: gpu.desktop!.name,
        gpuClass: 'desktop_dedicated',
        vramGb: gpu.desktop!.vramGb,
        graphicsApis: ['DirectX 12 Ultimate', 'Vulkan 1.3', 'CUDA 12', 'WebGL 2.0'],
        rawRendererString: gpu.desktop!.name,
        benchmarkId: gpu.id,
        supportsDlss: true,
        supportsFsr: true,
        supportsXess: true,
        supportsRayTracing: true,
        supportsCuda: true,
      },
      ram: {
        totalGb: 32,
        availableGb: 24.5,
        utilizationPercent: 23,
        type: 'DDR5',
        speedMhz: 6000,
        channelConfig: 'dual',
        browserCapped: false,
      },
      storage: {
        type: 'NVMe SSD',
        availableGb: 740,
        totalGb: 2000,
        isBrowserQuotaOnly: false,
      },
      display: {
        widthPx: 2560,
        heightPx: 1440,
        refreshRateHz: 165,
        refreshRateEstimated: false,
        scaleFactor: 1,
      },
      desktop: {
        cpuCoolerType: 'air_tower',
        gpuCoolingType: 'triple_fan',
        caseAirflow: 'high_airflow',
        psuWattage: 750,
        ambientTempC: 24,
        cpuTempC: 62,
        gpuTempC: 65,
        overclockingEnabled: false,
      },
      laptop: {
        manufacturer: null,
        model: null,
        gpuTgpWatts: null,
        dynamicBoostSupported: null,
        dynamicBoostWatts: null,
        hybridGraphics: 'unknown',
        coolingTier: 'unknown',
        thermalThrottling: 'unknown',
        batteryCapacityWh: null,
        batteryPercent: null,
        acAdapterConnected: null,
        powerMode: 'unknown',
        cpuPowerLimitWatts: null,
        cpuTempC: null,
        gpuTempC: null,
      },
      provenance: {
        cpu: 'manual',
        gpu: 'manual',
        ram: 'manual',
        storage: 'manual',
        display: 'manual',
        powerThermal: 'manual',
      },
      lastScannedAt: new Date().toISOString(),
    };
  }

  if (preset === 'ultrabook-igpu') {
    const gpu = matchGpuBenchmark('Radeon 780M', 'integrated')!;
    const cpu = matchCpuBenchmark('Ryzen 7 7840HS', 'laptop')!;
    return {
      id: 'preset-ultrabook',
      name: 'Thin & Light Ultrabook (Radeon 780M iGPU)',
      deviceCategory: 'laptop',
      osName: 'Linux (Ubuntu)',
      osVersion: '24.04',
      deviceManufacturer: 'Lenovo',
      deviceModel: 'ThinkPad / IdeaPad Pro 14',
      cpu: {
        manufacturer: 'AMD',
        model: cpu.laptop!.name,
        cores: cpu.laptop!.cores,
        threads: cpu.laptop!.threads,
        baseClockGhz: cpu.laptop!.baseClockGhz,
        maxClockGhz: cpu.laptop!.boostClockGhz,
        architecture: cpu.laptop!.architecture,
        tdpWatts: 35,
        benchmarkId: cpu.id,
      },
      gpu: {
        manufacturer: 'AMD',
        model: gpu.integrated!.name,
        gpuClass: 'integrated',
        vramGb: 0,
        dedicatedVramGb: 0,
        sharedGpuMemoryGb: 8,
        gpuMemoryBudgetGb: 8,
        graphicsApis: ['Vulkan 1.3', 'OpenGL 4.6', 'DirectX 12', 'WebGL 2.0'],
        rawRendererString: gpu.integrated!.name,
        benchmarkId: gpu.id,
        supportsDlss: false,
        supportsFsr: true,
        supportsXess: true,
        supportsRayTracing: false,
        supportsCuda: false,
      },
      ram: {
        totalGb: 16,
        availableGb: 10.2,
        utilizationPercent: 36,
        type: 'LPDDR5X',
        speedMhz: 6400,
        channelConfig: 'dual',
        browserCapped: false,
      },
      storage: {
        type: 'NVMe SSD',
        availableGb: 310,
        totalGb: 512,
        isBrowserQuotaOnly: false,
      },
      display: {
        widthPx: 1920,
        heightPx: 1200,
        refreshRateHz: 120,
        refreshRateEstimated: false,
        scaleFactor: 1,
      },
      desktop: {
        cpuCoolerType: 'unknown',
        gpuCoolingType: 'unknown',
        caseAirflow: 'unknown',
        psuWattage: null,
        ambientTempC: null,
        cpuTempC: null,
        gpuTempC: null,
        overclockingEnabled: false,
      },
      laptop: {
        manufacturer: 'Lenovo',
        model: 'IdeaPad Pro 14APH8',
        gpuTgpWatts: null,
        dynamicBoostSupported: false,
        dynamicBoostWatts: 0,
        hybridGraphics: 'igpu_only',
        coolingTier: 'thin_light',
        thermalThrottling: 'none',
        batteryCapacityWh: 75,
        batteryPercent: 82,
        acAdapterConnected: true,
        powerMode: 'balanced',
        cpuPowerLimitWatts: 35,
        cpuTempC: 68,
        gpuTempC: 66,
      },
      provenance: {
        cpu: 'manual',
        gpu: 'manual',
        ram: 'manual',
        storage: 'manual',
        display: 'manual',
        powerThermal: 'manual',
      },
      lastScannedAt: new Date().toISOString(),
    };
  }

  // Default: Gaming Laptop (RTX 4060 Laptop 100W)
  const gpu = matchGpuBenchmark('RTX 4060', 'laptop_dedicated')!;
  const cpu = matchCpuBenchmark('i7-13700H', 'laptop')!;
  return {
    id: 'preset-gaming-laptop',
    name: 'Performance Gaming Laptop (RTX 4060 100W)',
    deviceCategory: 'laptop',
    osName: 'Windows',
    osVersion: '11',
    deviceManufacturer: 'ASUS',
    deviceModel: 'ROG Zephyrus / TUF Gaming F15',
    cpu: {
      manufacturer: 'Intel',
      model: cpu.laptop!.name,
      cores: cpu.laptop!.cores,
      threads: cpu.laptop!.threads,
      baseClockGhz: cpu.laptop!.baseClockGhz,
      maxClockGhz: cpu.laptop!.boostClockGhz,
      architecture: cpu.laptop!.architecture,
      tdpWatts: 45,
      benchmarkId: cpu.id,
    },
    gpu: {
      manufacturer: 'NVIDIA',
      model: gpu.laptop!.name,
      gpuClass: 'laptop_dedicated',
      vramGb: gpu.laptop!.vramGb,
      graphicsApis: ['DirectX 12 Ultimate', 'Vulkan 1.3', 'CUDA 12', 'WebGL 2.0'],
      rawRendererString: gpu.laptop!.name,
      benchmarkId: gpu.id,
      supportsDlss: true,
      supportsFsr: true,
      supportsXess: true,
      supportsRayTracing: true,
      supportsCuda: true,
    },
    ram: {
      totalGb: 16,
      availableGb: 11.2,
      utilizationPercent: 30,
      type: 'DDR5',
      speedMhz: 4800,
      channelConfig: 'dual',
      browserCapped: false,
    },
    storage: {
      type: 'NVMe SSD',
      availableGb: 420,
      totalGb: 1000,
      isBrowserQuotaOnly: false,
    },
    display: {
      widthPx: 1920,
      heightPx: 1080,
      refreshRateHz: 144,
      refreshRateEstimated: false,
      scaleFactor: 1,
    },
    desktop: {
      cpuCoolerType: 'unknown',
      gpuCoolingType: 'unknown',
      caseAirflow: 'unknown',
      psuWattage: null,
      ambientTempC: null,
      cpuTempC: null,
      gpuTempC: null,
      overclockingEnabled: false,
    },
    laptop: {
      manufacturer: 'ASUS',
      model: 'ROG / TUF Gaming 15',
      gpuTgpWatts: 100,
      dynamicBoostSupported: true,
      dynamicBoostWatts: 25,
      hybridGraphics: 'optimus_hybrid',
      coolingTier: 'mainstream_dual_fan',
      thermalThrottling: 'none',
      batteryCapacityWh: 90,
      batteryPercent: 94,
      acAdapterConnected: true,
      powerMode: 'balanced',
      cpuPowerLimitWatts: 65,
      cpuTempC: 76,
      gpuTempC: 72,
    },
    provenance: {
      cpu: 'manual',
      gpu: 'manual',
      ram: 'manual',
      storage: 'manual',
      display: 'manual',
      powerThermal: 'manual',
    },
    lastScannedAt: new Date().toISOString(),
  };
}

/**
 * Imports JSON exported by smartspec-agent.mjs or our 1-line Windows/Linux CLI probes.
 * Works directly inside the static GitHub Pages web app with zero backend required.
 */
export function parseImportedHardwareJson(rawText: string, base: SystemProfile): SystemProfile {
  const data = JSON.parse(rawText) as Record<string, unknown>;

  const str = (v: unknown): string | null =>
    typeof v === 'string' && v.trim() ? v.trim() : null;
  const num = (v: unknown): number | null =>
    typeof v === 'number' && !Number.isNaN(v) ? v : typeof v === 'string' && v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null;

  const cpuModel = str(data.cpuModel ?? data.cpu);
  const gpuModel = str(data.gpuModel ?? data.gpu ?? (typeof data.nvidiaSmi === 'string' ? data.nvidiaSmi.split(',')[0] : null));
  const totalRamGb = num(data.totalRamGb ?? data.ramGb);
  const vramGb = num(data.vramGb) ?? (typeof data.nvidiaSmi === 'string' ? Math.round((num(data.nvidiaSmi.split(',')[1]) ?? 0) / 1024) || null : null);
  const gpuTempC = typeof data.nvidiaSmi === 'string' ? num(data.nvidiaSmi.split(',')[2]) : null;
  const gpuTgpWatts = typeof data.nvidiaSmi === 'string' ? num(data.nvidiaSmi.split(',')[3]) : null;
  const batteryPercent = num(data.batteryPercent);
  const threads = num(data.logicalThreads ?? data.threads) ?? base.cpu.threads;
  const cores = num(data.cores) ?? base.cpu.cores;
  const storageRaw = str(data.storageType);
  const storageType: SystemProfile['storage']['type'] =
    storageRaw && /nvme/i.test(storageRaw)
      ? 'NVMe SSD'
      : storageRaw && /ssd/i.test(storageRaw)
        ? 'SATA SSD'
        : storageRaw && /hdd/i.test(storageRaw)
          ? 'HDD'
          : base.storage.type;

  const deviceCat: SystemProfile['deviceCategory'] =
    data.deviceCategory === 'laptop' || data.deviceCategory === 'desktop'
      ? data.deviceCategory
      : batteryPercent !== null
        ? 'laptop'
        : base.deviceCategory;

  const gpuClass = inferGpuClassFromString(gpuModel) ?? (deviceCat === 'laptop' ? 'laptop_dedicated' : deviceCat === 'desktop' ? 'desktop_dedicated' : base.gpu.gpuClass);
  const matchedGpu = matchGpuBenchmark(gpuModel, gpuClass);
  const matchedCpu = matchCpuBenchmark(cpuModel, deviceCat);
  const gpuVendor = inferGpuVendor(gpuModel) ?? base.gpu.manufacturer;

  const rawDetectedGpus = Array.isArray(data.detectedGpus)
    ? data.detectedGpus.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
    : [];
  const detectedGpus: DetectedGpuCandidate[] = rawDetectedGpus.map((modelName, idx) => {
    const cls = inferGpuClassFromString(modelName);
    const vendor = inferGpuVendor(modelName);
    return {
      index: idx,
      model: modelName.trim(),
      manufacturer: vendor,
      gpuClass: cls,
      dedicatedVramGb: cls === 'integrated' ? 0 : (modelName.trim() === gpuModel ? vramGb : null),
      temperatureC: modelName.trim() === gpuModel ? gpuTempC : null,
      powerLimitWatts: modelName.trim() === gpuModel ? gpuTgpWatts : null,
      source: 'local_agent',
    };
  });

  const resolvedGpuClass = matchedGpu?.kind ?? gpuClass;
  const isIntegrated = resolvedGpuClass === 'integrated';
  const resolvedDedicatedVram = isIntegrated
    ? 0
    : (vramGb ?? matchedGpu?.desktop?.vramGb ?? matchedGpu?.laptop?.vramGb ?? base.gpu.dedicatedVramGb ?? base.gpu.vramGb);

  return {
    ...base,
    name: str(data.hostname) ? `${str(data.hostname)} (Imported Scan)` : 'Imported Device Scan',
    deviceCategory: deviceCat,
    osName: str(data.osName ?? data.platform) ?? base.osName,
    cpu: {
      ...base.cpu,
      manufacturer: cpuModel ? (/amd|ryzen/i.test(cpuModel) ? 'AMD' : /intel/i.test(cpuModel) ? 'Intel' : base.cpu.manufacturer) : base.cpu.manufacturer,
      model: cpuModel ?? base.cpu.model,
      cores,
      threads,
      benchmarkId: matchedCpu?.id ?? base.cpu.benchmarkId,
    },
    gpu: {
      ...base.gpu,
      manufacturer: gpuVendor,
      model: gpuModel ?? base.gpu.model,
      gpuClass: resolvedGpuClass,
      vramGb: resolvedDedicatedVram,
      dedicatedVramGb: resolvedDedicatedVram,
      sharedGpuMemoryGb: totalRamGb ? Number((totalRamGb * 0.5).toFixed(1)) : base.gpu.sharedGpuMemoryGb,
      benchmarkId: matchedGpu?.id ?? base.gpu.benchmarkId,
      supportsDlss: matchedGpu?.desktop?.supportsDlss ?? matchedGpu?.laptop?.supportsDlss ?? (gpuVendor === 'NVIDIA' && /rtx/i.test(gpuModel || '')),
      supportsRayTracing: matchedGpu?.desktop?.supportsRayTracing ?? matchedGpu?.laptop?.supportsRayTracing ?? /\brtx\b|\brx\s*[679]\d{3}\b|\barc\s*[ab]\d{3}/i.test(gpuModel || ''),
      supportsCuda: gpuVendor === 'NVIDIA',
    },
    ram: {
      ...base.ram,
      totalGb: totalRamGb ?? base.ram.totalGb,
      browserCapped: totalRamGb !== null ? false : base.ram.browserCapped,
    },
    storage: {
      ...base.storage,
      type: storageType,
      isBrowserQuotaOnly: storageType !== 'unknown' ? false : base.storage.isBrowserQuotaOnly,
    },
    laptop: {
      ...base.laptop,
      batteryPercent: batteryPercent ?? base.laptop.batteryPercent,
      gpuTgpWatts: gpuTgpWatts ?? base.laptop.gpuTgpWatts,
      gpuTempC: deviceCat === 'laptop' ? gpuTempC ?? base.laptop.gpuTempC : base.laptop.gpuTempC,
    },
    desktop: {
      ...base.desktop,
      gpuTempC: deviceCat === 'desktop' ? gpuTempC ?? base.desktop.gpuTempC : base.desktop.gpuTempC,
    },
    provenance: {
      ...base.provenance,
      cpu: cpuModel ? 'local_agent' : base.provenance.cpu,
      gpu: gpuModel ? 'local_agent' : base.provenance.gpu,
      ram: totalRamGb ? 'local_agent' : base.provenance.ram,
      storage: storageType !== 'unknown' ? 'local_agent' : base.provenance.storage,
      powerThermal: batteryPercent !== null || gpuTempC !== null ? 'local_agent' : base.provenance.powerThermal,
    },
    identificationStates: {
      deviceCategory: deviceCat ? 'verified' : 'unknown',
      cpu: matchedCpu ? 'matched' : cpuModel ? 'verified' : 'unknown',
      gpu: matchedGpu ? 'matched' : gpuModel ? 'verified' : 'unknown',
      vram: isIntegrated ? 'estimated' : vramGb !== null ? 'verified' : matchedGpu ? 'matched' : 'unknown',
      ram: totalRamGb !== null ? 'verified' : 'unknown',
      displayRefresh: base.display.refreshRateEstimated ? 'estimated' : base.display.refreshRateHz ? 'verified' : 'unknown',
    },
    detectedGpus: detectedGpus.length > 0 ? detectedGpus : base.detectedGpus,
    lastScannedAt: new Date().toISOString(),
  };
}
