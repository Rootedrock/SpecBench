import {
  DESKTOP_CPUS,
  DESKTOP_GPUS,
  INTEGRATED_GPUS,
  LAPTOP_CPUS,
  LAPTOP_GPUS,
  matchCpuBenchmark,
  matchGpuBenchmark,
} from '../data/benchmarks';
import type { GpuClass, SystemProfile } from '../types/smartspec';
import type { HardwareSearchGroup, HardwareSearchOption } from './HardwareSearchInput';

export function buildCpuSearchGroups(isLaptop: boolean): HardwareSearchGroup[] {
  const laptopGroup: HardwareSearchGroup = {
    label: 'Laptop CPUs',
    options: LAPTOP_CPUS.map((c) => ({
      id: c.id,
      label: c.name,
      sublabel: `${c.cores}C/${c.threads}T • ${c.architecture} • ${c.baseTdpWatts}W base`,
      keywords: `${c.vendor} ${c.architecture} laptop mobile`,
      groupKind: 'laptop_cpu',
    })),
  };

  const desktopGroup: HardwareSearchGroup = {
    label: 'Desktop CPUs',
    options: DESKTOP_CPUS.map((c) => ({
      id: c.id,
      label: c.name,
      sublabel: `${c.cores}C/${c.threads}T • ${c.architecture} • ${c.tdpWatts}W TDP`,
      keywords: `${c.vendor} ${c.architecture} desktop`,
      groupKind: 'desktop_cpu',
    })),
  };

  return isLaptop ? [laptopGroup, desktopGroup] : [desktopGroup, laptopGroup];
}

export function buildGpuSearchGroups(isLaptop: boolean): HardwareSearchGroup[] {
  const desktopGroup: HardwareSearchGroup = {
    label: 'Desktop GPUs',
    options: DESKTOP_GPUS.map((g) => ({
      id: g.id,
      label: g.name,
      sublabel: `${g.vramGb} GB VRAM • ${g.architecture} • ${g.tdpWatts}W`,
      keywords: `${g.vendor} ${g.architecture} desktop`,
      groupKind: 'desktop_gpu',
    })),
  };

  const laptopGroup: HardwareSearchGroup = {
    label: 'Laptop Dedicated GPUs',
    options: LAPTOP_GPUS.map((g) => ({
      id: g.id,
      label: g.name,
      sublabel: `${g.vramGb} GB VRAM • ${g.architecture} • ${g.minTgpWatts}–${g.maxTgpWatts}W TGP`,
      keywords: `${g.vendor} ${g.architecture} laptop mobile`,
      groupKind: 'laptop_gpu',
    })),
  };

  const igpuGroup: HardwareSearchGroup = {
    label: 'Integrated Graphics (iGPU)',
    options: INTEGRATED_GPUS.map((g) => ({
      id: g.id,
      label: g.name,
      sublabel: `Shared Memory • ${g.architecture}`,
      keywords: `${g.vendor} ${g.architecture} igpu integrated`,
      groupKind: 'integrated_gpu',
    })),
  };

  return isLaptop ? [laptopGroup, igpuGroup, desktopGroup] : [desktopGroup, igpuGroup, laptopGroup];
}

export function applyCpuById(cpuId: string, prev: SystemProfile): SystemProfile {
  const desk = DESKTOP_CPUS.find((c) => c.id === cpuId);
  if (desk) {
    return {
      ...prev,
      deviceCategory: prev.deviceCategory ?? 'desktop',
      cpu: {
        manufacturer: desk.vendor,
        model: desk.name,
        cores: desk.cores,
        threads: desk.threads,
        baseClockGhz: desk.baseClockGhz,
        maxClockGhz: desk.boostClockGhz,
        architecture: desk.architecture,
        tdpWatts: desk.tdpWatts,
        benchmarkId: desk.id,
      },
      provenance: { ...prev.provenance, cpu: 'manual' },
    };
  }

  const lap = LAPTOP_CPUS.find((c) => c.id === cpuId);
  if (lap) {
    return {
      ...prev,
      deviceCategory: prev.deviceCategory ?? 'laptop',
      cpu: {
        manufacturer: lap.vendor,
        model: lap.name,
        cores: lap.cores,
        threads: lap.threads,
        baseClockGhz: lap.baseClockGhz,
        maxClockGhz: lap.boostClockGhz,
        architecture: lap.architecture,
        tdpWatts: lap.baseTdpWatts,
        benchmarkId: lap.id,
      },
      provenance: { ...prev.provenance, cpu: 'manual' },
    };
  }

  return prev;
}

export function applyGpuById(gpuId: string, prev: SystemProfile): SystemProfile {
  const d = DESKTOP_GPUS.find((g) => g.id === gpuId);
  if (d) {
    return {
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
    };
  }

  const l = LAPTOP_GPUS.find((g) => g.id === gpuId);
  if (l) {
    return {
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
    };
  }

  const ig = INTEGRATED_GPUS.find((g) => g.id === gpuId);
  if (ig) {
    return {
      ...prev,
      gpu: {
        ...prev.gpu,
        manufacturer: ig.vendor === 'Apple' ? 'Apple' : ig.vendor,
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
    };
  }

  return prev;
}

export function applyCustomCpuModel(rawModel: string, prev: SystemProfile): SystemProfile {
  const model = rawModel.trim();
  if (!model) return prev;
  const matched = matchCpuBenchmark(model, prev.deviceCategory);
  if (matched?.desktop) {
    const applied = applyCpuById(matched.id, prev);
    return { ...applied, cpu: { ...applied.cpu, model } };
  }
  if (matched?.laptop) {
    const applied = applyCpuById(matched.id, prev);
    return { ...applied, cpu: { ...applied.cpu, model } };
  }

  const lower = model.toLowerCase();
  const vendor =
    lower.includes('amd') || lower.includes('ryzen') || lower.includes('athlon') || lower.includes('fx-')
      ? 'AMD'
      : lower.includes('intel') || /\bi[3579]-\d/i.test(model) || lower.includes('ultra') || lower.includes('xeon')
        ? 'Intel'
        : lower.includes('apple') || /\bm[1-4]\b/i.test(lower)
          ? 'Apple'
          : lower.includes('snapdragon') || lower.includes('qualcomm')
            ? 'Qualcomm'
            : prev.cpu.manufacturer;

  return {
    ...prev,
    cpu: {
      ...prev.cpu,
      manufacturer: vendor,
      model,
      benchmarkId: null,
    },
    provenance: { ...prev.provenance, cpu: 'manual' },
  };
}

export function applyCustomGpuModel(rawModel: string, prev: SystemProfile, forcedClass?: GpuClass | null): SystemProfile {
  const model = rawModel.trim();
  if (!model) return prev;
  const lower = model.toLowerCase();

  const looksIntegrated =
    lower.includes('iris') ||
    lower.includes('uhd') ||
    lower.includes('hd graphics') ||
    lower.includes('vega') ||
    /(610|660|680|740|760|780|880|890)m\b/.test(lower) ||
    /(130|140)v\b/.test(lower) ||
    lower.includes('apple m') ||
    lower.includes('adreno');
  const looksLaptop =
    lower.includes('laptop') || lower.includes('mobile') || lower.includes('max-q') || /\bmx\s*\d{3}\b/i.test(lower);
  const looksDesktop = lower.includes('desktop');

  const preferredClass: GpuClass | null =
    forcedClass ??
    (looksIntegrated
      ? 'integrated'
      : looksLaptop
        ? 'laptop_dedicated'
        : looksDesktop
          ? 'desktop_dedicated'
          : prev.gpu.gpuClass ?? (prev.deviceCategory === 'laptop' ? 'laptop_dedicated' : 'desktop_dedicated'));

  const matched = matchGpuBenchmark(model, preferredClass);
  if (matched) {
    const applied = applyGpuById(matched.id, prev);
    return { ...applied, gpu: { ...applied.gpu, model } };
  }

  const vendor =
    lower.includes('nvidia') || lower.includes('geforce') || lower.includes('rtx') || lower.includes('gtx') || /\bgt\s*\d/i.test(lower)
      ? 'NVIDIA'
      : lower.includes('amd') || lower.includes('radeon') || /\brx\s*\d/i.test(lower)
        ? 'AMD'
        : lower.includes('intel') || lower.includes('iris') || lower.includes('uhd') || lower.includes('arc')
          ? 'Intel'
          : lower.includes('apple')
            ? 'Apple'
            : prev.gpu.manufacturer;

  return {
    ...prev,
    gpu: {
      ...prev.gpu,
      manufacturer: vendor,
      model,
      gpuClass: preferredClass,
      benchmarkId: null,
      supportsDlss: vendor === 'NVIDIA' && /rtx/i.test(model),
      supportsCuda: vendor === 'NVIDIA',
      supportsRayTracing: /\brtx\b|\brx\s*[679]\d{3}\b|\barc\s*[ab]\d{3}/i.test(model),
    },
    provenance: { ...prev.provenance, gpu: 'manual' },
  };
}

export function applySearchOptionCpu(opt: HardwareSearchOption, prev: SystemProfile): SystemProfile {
  return applyCpuById(opt.id, prev);
}

export function applySearchOptionGpu(opt: HardwareSearchOption, prev: SystemProfile): SystemProfile {
  return applyGpuById(opt.id, prev);
}
