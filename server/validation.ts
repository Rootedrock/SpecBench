import {
  DESKTOP_CPUS,
  DESKTOP_GPUS,
  INTEGRATED_GPUS,
  LAPTOP_CPUS,
  LAPTOP_GPUS,
} from '../src/data/benchmarks.js';
import type {
  AppCategory,
  ApplicationEntry,
  OptimizationProfileId,
  SystemProfile,
} from '../src/types/smartspec.js';
import type { CustomWorkloadOptions } from '../src/data/applications.js';

export interface ApiValidationError {
  field: string;
  message: string;
}

const VALID_PROFILE_IDS = new Set<OptimizationProfileId>([
  'max_fps',
  'balanced',
  'max_quality',
  'performance_mode',
  'balanced_mode',
  'battery_saver_mode',
]);

const VALID_CPU_IDS = new Set([
  ...DESKTOP_CPUS.map((c) => c.id),
  ...LAPTOP_CPUS.map((c) => c.id),
]);

const VALID_GPU_IDS = new Set([
  ...DESKTOP_GPUS.map((g) => g.id),
  ...LAPTOP_GPUS.map((g) => g.id),
  ...INTEGRATED_GPUS.map((g) => g.id),
]);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function checkOptionalNumber(
  val: unknown,
  field: string,
  min: number,
  max: number,
  errors: ApiValidationError[]
): void {
  if (val === null || val === undefined) return;
  if (typeof val !== 'number' || !Number.isFinite(val) || val < min || val > max) {
    errors.push({
      field,
      message: `${field} must be a finite number between ${min} and ${max} (or null).`,
    });
  }
}

export function validateAnalyzePayload(body: unknown):
  | {
      ok: true;
      system: SystemProfile;
      application: ApplicationEntry;
      profileId: OptimizationProfileId;
    }
  | { ok: false; errors: ApiValidationError[] } {
  const errors: ApiValidationError[] = [];

  if (!isPlainObject(body)) {
    return { ok: false, errors: [{ field: 'body', message: 'Request body must be a JSON object.' }] };
  }

  const { system, application, profileId } = body;

  if (!isPlainObject(system)) {
    errors.push({ field: 'system', message: 'system must be a valid SystemProfile object.' });
  } else {
    const dc = system.deviceCategory;
    if (dc !== null && dc !== 'desktop' && dc !== 'laptop') {
      errors.push({ field: 'system.deviceCategory', message: 'deviceCategory must be "desktop", "laptop", or null.' });
    }

    if (!isPlainObject(system.cpu)) {
      errors.push({ field: 'system.cpu', message: 'system.cpu object is required.' });
    } else {
      checkOptionalNumber(system.cpu.cores, 'system.cpu.cores', 1, 512, errors);
      checkOptionalNumber(system.cpu.threads, 'system.cpu.threads', 1, 1024, errors);
      checkOptionalNumber(system.cpu.baseClockGhz, 'system.cpu.baseClockGhz', 0.3, 9, errors);
      checkOptionalNumber(system.cpu.maxClockGhz, 'system.cpu.maxClockGhz', 0.3, 9, errors);
      checkOptionalNumber(system.cpu.tdpWatts, 'system.cpu.tdpWatts', 3, 1000, errors);
      if (
        system.cpu.benchmarkId !== null &&
        system.cpu.benchmarkId !== undefined &&
        (typeof system.cpu.benchmarkId !== 'string' || !VALID_CPU_IDS.has(system.cpu.benchmarkId))
      ) {
        errors.push({
          field: 'system.cpu.benchmarkId',
          message: `Unknown CPU benchmarkId "${String(system.cpu.benchmarkId)}".`,
        });
      }
    }

    if (!isPlainObject(system.gpu)) {
      errors.push({ field: 'system.gpu', message: 'system.gpu object is required.' });
    } else {
      const gc = system.gpu.gpuClass;
      if (gc !== null && gc !== 'desktop_dedicated' && gc !== 'laptop_dedicated' && gc !== 'integrated') {
        errors.push({
          field: 'system.gpu.gpuClass',
          message: 'gpuClass must be "desktop_dedicated", "laptop_dedicated", "integrated", or null.',
        });
      }
      checkOptionalNumber(system.gpu.vramGb, 'system.gpu.vramGb', 0, 512, errors);
      checkOptionalNumber(system.gpu.dedicatedVramGb, 'system.gpu.dedicatedVramGb', 0, 512, errors);
      checkOptionalNumber(system.gpu.sharedGpuMemoryGb, 'system.gpu.sharedGpuMemoryGb', 0, 4096, errors);
      if (
        system.gpu.benchmarkId !== null &&
        system.gpu.benchmarkId !== undefined &&
        (typeof system.gpu.benchmarkId !== 'string' || !VALID_GPU_IDS.has(system.gpu.benchmarkId))
      ) {
        errors.push({
          field: 'system.gpu.benchmarkId',
          message: `Unknown GPU benchmarkId "${String(system.gpu.benchmarkId)}".`,
        });
      }
    }

    if (!isPlainObject(system.ram)) {
      errors.push({ field: 'system.ram', message: 'system.ram object is required.' });
    } else {
      checkOptionalNumber(system.ram.totalGb, 'system.ram.totalGb', 1, 4096, errors);
      checkOptionalNumber(system.ram.availableGb, 'system.ram.availableGb', 0, 4096, errors);
      checkOptionalNumber(system.ram.speedMhz, 'system.ram.speedMhz', 400, 16000, errors);
    }

    if (!isPlainObject(system.storage)) {
      errors.push({ field: 'system.storage', message: 'system.storage object is required.' });
    } else {
      checkOptionalNumber(system.storage.availableGb, 'system.storage.availableGb', 0, 100000, errors);
      checkOptionalNumber(system.storage.totalGb, 'system.storage.totalGb', 1, 100000, errors);
    }

    if (!isPlainObject(system.display)) {
      errors.push({ field: 'system.display', message: 'system.display object is required.' });
    } else {
      checkOptionalNumber(system.display.widthPx, 'system.display.widthPx', 320, 16384, errors);
      checkOptionalNumber(system.display.heightPx, 'system.display.heightPx', 240, 16384, errors);
      checkOptionalNumber(system.display.refreshRateHz, 'system.display.refreshRateHz', 24, 1000, errors);
    }

    if (isPlainObject(system.laptop)) {
      checkOptionalNumber(system.laptop.gpuTgpWatts, 'system.laptop.gpuTgpWatts', 5, 300, errors);
      checkOptionalNumber(system.laptop.cpuTempC, 'system.laptop.cpuTempC', 10, 130, errors);
      checkOptionalNumber(system.laptop.gpuTempC, 'system.laptop.gpuTempC', 10, 130, errors);
      checkOptionalNumber(system.laptop.batteryPercent, 'system.laptop.batteryPercent', 0, 100, errors);
    }

    if (isPlainObject(system.desktop)) {
      checkOptionalNumber(system.desktop.psuWattage, 'system.desktop.psuWattage', 150, 3000, errors);
      checkOptionalNumber(system.desktop.cpuTempC, 'system.desktop.cpuTempC', 10, 130, errors);
      checkOptionalNumber(system.desktop.gpuTempC, 'system.desktop.gpuTempC', 10, 130, errors);
    }
  }

  if (!isPlainObject(application)) {
    errors.push({ field: 'application', message: 'application must be a valid ApplicationEntry object.' });
  } else {
    if (typeof application.name !== 'string' || !application.name.trim()) {
      errors.push({ field: 'application.name', message: 'application.name must be a non-empty string.' });
    }
    if (application.kind !== 'game' && application.kind !== 'pro') {
      errors.push({ field: 'application.kind', message: 'application.kind must be "game" or "pro".' });
    }
    if (!isPlainObject(application.requirements)) {
      errors.push({ field: 'application.requirements', message: 'application.requirements object is required.' });
    } else {
      checkOptionalNumber(application.requirements.minRamGb, 'application.requirements.minRamGb', 0, 1024, errors);
      checkOptionalNumber(application.requirements.recommendedRamGb, 'application.requirements.recommendedRamGb', 0, 1024, errors);
      checkOptionalNumber(application.requirements.minVramGb, 'application.requirements.minVramGb', 0, 256, errors);
      checkOptionalNumber(application.requirements.recommendedVramGb, 'application.requirements.recommendedVramGb', 0, 256, errors);
      checkOptionalNumber(application.requirements.minGpuScore1080p, 'application.requirements.minGpuScore1080p', 0, 1000, errors);
      checkOptionalNumber(application.requirements.recommendedGpuScore1080p, 'application.requirements.recommendedGpuScore1080p', 0, 1000, errors);
    }
    if (!isPlainObject(application.workloadWeights)) {
      errors.push({ field: 'application.workloadWeights', message: 'application.workloadWeights object is required.' });
    } else {
      checkOptionalNumber(application.workloadWeights.gpuWeight, 'application.workloadWeights.gpuWeight', 0, 1, errors);
      checkOptionalNumber(application.workloadWeights.cpuSingleWeight, 'application.workloadWeights.cpuSingleWeight', 0, 1, errors);
      checkOptionalNumber(application.workloadWeights.cpuMultiWeight, 'application.workloadWeights.cpuMultiWeight', 0, 1, errors);
    }
  }

  const resolvedProfile = (profileId ?? 'balanced') as OptimizationProfileId;
  if (typeof resolvedProfile !== 'string' || !VALID_PROFILE_IDS.has(resolvedProfile)) {
    errors.push({
      field: 'profileId',
      message: `Invalid optimization profileId "${String(profileId)}". Allowed: ${Array.from(VALID_PROFILE_IDS).join(', ')}.`,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    system: system as unknown as SystemProfile,
    application: application as unknown as ApplicationEntry,
    profileId: resolvedProfile,
  };
}

export function validateCustomAppPayload(body: unknown):
  | {
      ok: true;
      name: string;
      category: AppCategory;
      demandTier: 'light' | 'moderate' | 'heavy' | 'extreme';
      options?: CustomWorkloadOptions;
    }
  | { ok: false; errors: ApiValidationError[] } {
  const errors: ApiValidationError[] = [];
  if (!isPlainObject(body)) {
    return { ok: false, errors: [{ field: 'body', message: 'Request body must be a JSON object.' }] };
  }

  const { name, category, demandTier, options } = body;
  if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 120) {
    errors.push({ field: 'name', message: 'name must be a non-empty string up to 120 characters.' });
  }
  if (typeof category !== 'string' || category.trim().length === 0) {
    errors.push({ field: 'category', message: 'category is required.' });
  }

  const tier = (demandTier ?? 'moderate') as string;
  if (!['light', 'moderate', 'heavy', 'extreme'].includes(tier)) {
    errors.push({ field: 'demandTier', message: 'demandTier must be light, moderate, heavy, or extreme.' });
  }

  let parsedOptions: CustomWorkloadOptions | undefined;
  if (options !== undefined) {
    if (!isPlainObject(options)) {
      errors.push({ field: 'options', message: 'options must be an object when provided.' });
    } else {
      checkOptionalNumber(options.gpuRenderHeavy, 'options.gpuRenderHeavy', 0, 100, errors);
      checkOptionalNumber(options.cpuCompileHeavy, 'options.cpuCompileHeavy', 0, 100, errors);
      checkOptionalNumber(options.memoryGb, 'options.memoryGb', 1, 512, errors);
      checkOptionalNumber(options.vramGb, 'options.vramGb', 0, 128, errors);
      parsedOptions = {
        gpuRenderHeavy: typeof options.gpuRenderHeavy === 'number' ? options.gpuRenderHeavy : undefined,
        cpuCompileHeavy: typeof options.cpuCompileHeavy === 'number' ? options.cpuCompileHeavy : undefined,
        memoryGb: typeof options.memoryGb === 'number' ? options.memoryGb : undefined,
        vramGb: typeof options.vramGb === 'number' ? options.vramGb : undefined,
        requiresCuda: Boolean(options.requiresCuda),
        prefersNvme: typeof options.prefersNvme === 'boolean' ? options.prefersNvme : undefined,
      };
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    name: (name as string).trim(),
    category: (category as string).trim() as AppCategory,
    demandTier: tier as 'light' | 'moderate' | 'heavy' | 'extreme',
    options: parsedOptions,
  };
}

export function validateSavedProfilePayload(body: unknown):
  | {
      ok: true;
      data: {
        id: string;
        profileName: string;
        systemName: string;
        deviceCategory: string;
        appId: string;
        appName: string;
        optimizationMode: string;
        recommendedSummary: string;
        estimatedMetric: string;
        payload: Record<string, unknown>;
        createdAt: string;
      };
    }
  | { ok: false; errors: ApiValidationError[] } {
  const errors: ApiValidationError[] = [];
  if (!isPlainObject(body)) {
    return { ok: false, errors: [{ field: 'body', message: 'Request body must be a JSON object.' }] };
  }

  for (const field of ['id', 'profileName', 'appName'] as const) {
    if (typeof body[field] !== 'string' || !body[field].trim() || body[field].length > 160) {
      errors.push({ field, message: `${field} must be a non-empty string up to 160 chars.` });
    }
  }
  if (!isPlainObject(body.payload)) {
    errors.push({ field: 'payload', message: 'payload must be a plain JSON object.' });
  }
  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    data: {
      id: String(body.id).trim(),
      profileName: String(body.profileName).trim(),
      systemName: typeof body.systemName === 'string' && body.systemName.trim() ? body.systemName.trim().slice(0, 160) : 'Unnamed Device',
      deviceCategory: body.deviceCategory === 'laptop' ? 'laptop' : 'desktop',
      appId: typeof body.appId === 'string' && body.appId.trim() ? body.appId.trim().slice(0, 120) : 'unknown',
      appName: String(body.appName).trim(),
      optimizationMode: typeof body.optimizationMode === 'string' ? body.optimizationMode.trim().slice(0, 80) : 'balanced',
      recommendedSummary: typeof body.recommendedSummary === 'string' ? body.recommendedSummary.slice(0, 1000) : '',
      estimatedMetric: typeof body.estimatedMetric === 'string' ? body.estimatedMetric.slice(0, 160) : '',
      payload: body.payload as Record<string, unknown>,
      createdAt: typeof body.createdAt === 'string' ? body.createdAt.slice(0, 64) : new Date().toISOString(),
    },
  };
}

export function validateOptimizationHistoryPayload(body: unknown):
  | {
      ok: true;
      data: {
        id: string;
        appId: string;
        appName: string;
        deviceName: string;
        deviceCategory: string;
        profileUsed: string;
        metricUnit: string;
        beforeValue: number;
        afterValue: number;
        beforeTempC: number | null;
        afterTempC: number | null;
        notes: string;
        recordedAt: string;
      };
    }
  | { ok: false; errors: ApiValidationError[] } {
  const errors: ApiValidationError[] = [];
  if (!isPlainObject(body)) {
    return { ok: false, errors: [{ field: 'body', message: 'Request body must be a JSON object.' }] };
  }

  for (const field of ['id', 'appName'] as const) {
    if (typeof body[field] !== 'string' || !body[field].trim() || body[field].length > 160) {
      errors.push({ field, message: `${field} must be a non-empty string up to 160 chars.` });
    }
  }
  if (typeof body.beforeValue !== 'number' || !Number.isFinite(body.beforeValue) || body.beforeValue < 0 || body.beforeValue > 10000) {
    errors.push({ field: 'beforeValue', message: 'beforeValue must be a finite number between 0 and 10000.' });
  }
  if (typeof body.afterValue !== 'number' || !Number.isFinite(body.afterValue) || body.afterValue < 0 || body.afterValue > 10000) {
    errors.push({ field: 'afterValue', message: 'afterValue must be a finite number between 0 and 10000.' });
  }
  checkOptionalNumber(body.beforeTempC, 'beforeTempC', 10, 130, errors);
  checkOptionalNumber(body.afterTempC, 'afterTempC', 10, 130, errors);
  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    data: {
      id: String(body.id).trim(),
      appId: typeof body.appId === 'string' && body.appId.trim() ? body.appId.trim().slice(0, 120) : 'custom',
      appName: String(body.appName).trim(),
      deviceName: typeof body.deviceName === 'string' && body.deviceName.trim() ? body.deviceName.trim().slice(0, 160) : 'Device',
      deviceCategory: body.deviceCategory === 'laptop' ? 'laptop' : 'desktop',
      profileUsed: typeof body.profileUsed === 'string' ? body.profileUsed.trim().slice(0, 80) : 'Balanced',
      metricUnit: typeof body.metricUnit === 'string' ? body.metricUnit.trim().slice(0, 32) : 'FPS',
      beforeValue: Number(body.beforeValue),
      afterValue: Number(body.afterValue),
      beforeTempC: typeof body.beforeTempC === 'number' ? body.beforeTempC : null,
      afterTempC: typeof body.afterTempC === 'number' ? body.afterTempC : null,
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : '',
      recordedAt: typeof body.recordedAt === 'string' ? body.recordedAt.slice(0, 64) : new Date().toISOString(),
    },
  };
}
