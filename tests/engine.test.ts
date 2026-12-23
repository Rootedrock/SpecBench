import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_CATEGORIES, APPLICATIONS, createCustomApplication } from '../src/data/applications';
import {
  CALIBRATION_OBSERVATIONS,
  GAME_BENCHMARK_OBSERVATIONS,
  HOLDOUT_VALIDATION_OBSERVATIONS,
  getHoldoutValidationObservations,
} from '../src/data/benchmarkObservations';
import {
  DESKTOP_CPUS,
  DESKTOP_GPUS,
  INTEGRATED_GPUS,
  LAPTOP_CPUS,
  LAPTOP_GPUS,
  matchCpuBenchmark,
  matchGpuBenchmark,
} from '../src/data/benchmarks';
import { cleanRendererModel, createSampleProfile, parseImportedHardwareJson } from '../src/engine/hardwareDetect';
import { computeEffectiveHardware } from '../src/engine/hardwareScoring';
import { runOptimizationAnalysis } from '../src/engine/recommendationEngine';
import { validateHardwareProfile } from '../src/engine/validation';
import {
  validateAnalyzePayload,
  validateCustomAppPayload,
  validateOptimizationHistoryPayload,
  validateSavedProfilePayload,
} from '../server/validation';

test('Desktop GPU and Laptop GPU with identical model numbers use separate datasets and TGP scaling', () => {
  const desktopGpu = matchGpuBenchmark('RTX 4060', 'desktop_dedicated');
  const laptopGpu = matchGpuBenchmark('RTX 4060', 'laptop_dedicated');
  assert.ok(desktopGpu?.desktop);
  assert.ok(laptopGpu?.laptop);
  assert.notEqual(desktopGpu.id, laptopGpu.id);

  // Laptop RTX 4060 at 45W TGP must score significantly lower than 115W TGP
  const lowTgpLaptop = createSampleProfile('gaming-laptop');
  lowTgpLaptop.laptop.gpuTgpWatts = 45;
  const highTgpLaptop = createSampleProfile('gaming-laptop');
  highTgpLaptop.laptop.gpuTgpWatts = 115;

  const lowMetrics = computeEffectiveHardware(lowTgpLaptop, 'performance_mode');
  const highMetrics = computeEffectiveHardware(highTgpLaptop, 'performance_mode');
  assert.ok(highMetrics.gpuScore1080p > lowMetrics.gpuScore1080p);
});

test('Unknown laptop GPU TGP explicitly downgrades confidence and triggers validation warning', () => {
  const laptop = createSampleProfile('gaming-laptop');
  laptop.laptop.gpuTgpWatts = null;

  const validation = validateHardwareProfile(laptop);
  assert.ok(validation.missingFields.some((f) => f.includes('TGP')));
  assert.ok(validation.issues.some((i) => i.id === 'missing-laptop-tgp'));

  const cyberpunk = APPLICATIONS.find((a) => a.id === 'cyberpunk-2077')!;
  const result = runOptimizationAnalysis(laptop, cyberpunk, 'balanced_mode');
  assert.notEqual(result.prediction.confidenceLevel, 'High');
});

test('Laptop on battery power is flagged as power constrained with lower FPS prediction', () => {
  const plugged = createSampleProfile('gaming-laptop');
  plugged.laptop.acAdapterConnected = true;

  const onBattery = createSampleProfile('gaming-laptop');
  onBattery.laptop.acAdapterConnected = false;

  const cyberpunk = APPLICATIONS.find((a) => a.id === 'cyberpunk-2077')!;
  const pluggedResult = runOptimizationAnalysis(plugged, cyberpunk, 'performance_mode');
  const batteryResult = runOptimizationAnalysis(onBattery, cyberpunk, 'battery_saver_mode');

  assert.ok((pluggedResult.prediction.estimatedFpsAvg ?? 0) > (batteryResult.prediction.estimatedFpsAvg ?? 0));
  assert.ok(
    batteryResult.bottleneck.primaryBottleneck === 'Power / Battery Constrained' ||
      batteryResult.bottleneck.componentScores.power < 70
  );
});

test('Integrated GPU penalizes single-channel RAM and returns 12 game settings', () => {
  const dual = createSampleProfile('ultrabook-igpu');
  dual.ram.channelConfig = 'dual';
  const single = createSampleProfile('ultrabook-igpu');
  single.ram.channelConfig = 'single';

  const hwDual = computeEffectiveHardware(dual, 'balanced_mode');
  const hwSingle = computeEffectiveHardware(single, 'balanced_mode');
  assert.ok(hwDual.gpuScore1080p > hwSingle.gpuScore1080p);

  const cs2 = APPLICATIONS.find((a) => a.id === 'cs2')!;
  const res = runOptimizationAnalysis(dual, cs2, 'balanced_mode');
  assert.equal(res.gameSettings?.length, 12);
  assert.ok(res.comparisonRows.length >= 6);
});

test('Professional applications return 8 studio settings and custom apps preserve category kind', () => {
  const desktop = createSampleProfile('gaming-desktop');
  const blender = APPLICATIONS.find((a) => a.id === 'blender')!;
  const res = runOptimizationAnalysis(desktop, blender, 'balanced');

  assert.equal(res.prediction.workloadKind, 'pro');
  assert.equal(res.proSettings?.length, 8);
  assert.ok(res.prediction.renderPerformanceTier);

  const customMl = createCustomApplication('ComfyUI SDXL', 'Machine Learning and AI', 'heavy');
  assert.equal(customMl.kind, 'pro');
  const customRes = runOptimizationAnalysis(desktop, customMl, 'max_quality');
  assert.equal(customRes.prediction.confidenceLevel, 'Low');
});

test('Fast CPU cannot inflate weak iGPU FPS and engine-capped games hold 60 FPS on high-end GPUs', () => {
  const highCpuWeakGpu = createSampleProfile('gaming-desktop');
  const uhd = matchGpuBenchmark('Intel UHD', 'integrated')!;
  highCpuWeakGpu.gpu.model = uhd.name;
  highCpuWeakGpu.gpu.benchmarkId = uhd.id;
  highCpuWeakGpu.gpu.gpuClass = 'integrated';
  highCpuWeakGpu.gpu.vramGb = 2;

  const cyberpunk = APPLICATIONS.find((a) => a.id === 'cyberpunk-2077')!;
  const resWeak = runOptimizationAnalysis(highCpuWeakGpu, cyberpunk, 'balanced');
  assert.ok((resWeak.prediction.estimatedFpsAvg ?? 99) <= 22, `Expected <=22 FPS on Intel UHD, got ${resWeak.prediction.estimatedFpsAvg}`);
  assert.ok(resWeak.prediction.expectedGpuUtilization >= 90);

  // High-end desktop at max_quality in 60-FPS-locked Elden Ring must stay at 60 FPS, not drop to 51
  const desktop = createSampleProfile('gaming-desktop');
  const elden = APPLICATIONS.find((a) => a.id === 'elden-ring')!;
  const eldenRes = runOptimizationAnalysis(desktop, elden, 'max_quality');
  assert.equal(eldenRes.prediction.estimatedFpsAvg, 60);
  assert.equal(eldenRes.prediction.estimatedFpsMax, 60);
});

test('Every game genre and pro category is populated and Ryzen 5 3500U matches laptop benchmark table', () => {
  for (const cat of APP_CATEGORIES) {
    assert.ok(
      APPLICATIONS.some((a) => a.category === cat),
      `Expected category "${cat}" to have at least one entry`
    );
  }
  const r3500u = matchCpuBenchmark('AMD Ryzen 5 3500U with Radeon Vega Mobile Gfx', 'laptop');
  assert.ok(r3500u?.laptop);
  assert.equal(r3500u.id, 'lcpu-ryzen-5-3500u');
});

test('Purchase guide recommends separate Desktop vs Laptop CPU, RAM, and GPU tiers', () => {
  const desktop = createSampleProfile('gaming-desktop');
  const laptop = createSampleProfile('gaming-laptop');
  const cyberpunk = APPLICATIONS.find((a) => a.id === 'cyberpunk-2077')!;

  const deskRes = runOptimizationAnalysis(desktop, cyberpunk, 'balanced');
  const lapRes = runOptimizationAnalysis(laptop, cyberpunk, 'balanced_mode');

  assert.equal(deskRes.purchaseGuide.tiers.length, 3);
  assert.equal(lapRes.purchaseGuide.tiers.length, 3);
  assert.ok(deskRes.purchaseGuide.tiers[1].ram.includes('Desktop DIMM'));
  assert.ok(lapRes.purchaseGuide.tiers[1].ram.includes('SO-DIMM'));
  assert.ok(lapRes.purchaseGuide.tiers[1].graphics.includes('Laptop GPU'));
  assert.ok(deskRes.purchaseGuide.tiers[1].graphics.includes('Desktop'));
});

test('WebGL ANGLE cleaner preserves (TM)/(R) GPU models and JSON importer populates real hardware', () => {
  const cleanedAmd = cleanRendererModel('ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics (0x000015D8), OpenGL 4.6)');
  assert.equal(cleanedAmd, 'AMD Radeon Vega 8 Graphics');
  assert.equal(matchGpuBenchmark(cleanedAmd, 'integrated')?.id, 'igpu-amd-vega-8');

  const cleanedIntel = cleanRendererModel('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)');
  assert.equal(cleanedIntel, 'Intel Iris Xe Graphics');
  assert.equal(matchGpuBenchmark(cleanedIntel, 'integrated')?.id, 'igpu-intel-iris-xe');

  const base = createSampleProfile('gaming-laptop');
  const imported = parseImportedHardwareJson(
    JSON.stringify({
      hostname: 'workstation',
      cpuModel: 'AMD Ryzen 5 3500U with Radeon Vega Mobile Gfx',
      totalRamGb: 16,
      gpuModel: 'AMD Radeon Vega 8 Graphics',
      batteryPercent: 75,
    }),
    base
  );
  assert.equal(imported.deviceCategory, 'laptop');
  assert.equal(imported.ram.totalGb, 16);
  assert.equal(imported.ram.browserCapped, false);
  assert.equal(imported.cpu.benchmarkId, 'lcpu-ryzen-5-3500u');
  assert.equal(imported.gpu.benchmarkId, 'igpu-amd-vega-8');
  assert.equal(imported.gpu.dedicatedVramGb, 0);

  // Windows multi-GPU PowerShell output (AdapterRAM null due to >4GB uint32 cap, nvidiaSmi supplies true VRAM & TGP)
  const winImported = parseImportedHardwareJson(
    JSON.stringify({
      hostname: 'GAMING-RIG',
      cpuModel: 'Intel(R) Core(TM) i7-13700H',
      cores: 14,
      threads: 20,
      gpuModel: 'NVIDIA GeForce RTX 4060 Laptop GPU',
      detectedGpus: ['Intel(R) Iris(R) Xe Graphics', 'NVIDIA GeForce RTX 4060 Laptop GPU'],
      vramGb: null,
      nvidiaSmi: 'NVIDIA GeForce RTX 4060 Laptop GPU, 8188, 54, 115',
      totalRamGb: 16,
      deviceCategory: 'laptop',
      batteryPercent: 92,
    }),
    base
  );
  assert.equal(winImported.gpu.dedicatedVramGb, 8);
  assert.equal(winImported.laptop.gpuTgpWatts, 115);
  assert.equal(winImported.detectedGpus?.length, 2);
});

interface BenchmarkValidation {
  game: string;
  cpu: string;
  gpu: string;
  gpuId: string;
  sourceSuite: string;
  resolution: string;
  preset: string;
  presetTier: string;
  actualAverageFps: number;
  actualOnePercentLow: number | null;
  predictedAverageFps: number;
  predictedOnePercentLow: number;
  absErrorAvg: number;
  absPctErrorAvg: number;
}

test('Audited benchmark dataset separates calibration/holdout sources and reports per-game, per-GPU & per-suite errors under exact settings', () => {
  assert.equal(CALIBRATION_OBSERVATIONS.length + HOLDOUT_VALIDATION_OBSERVATIONS.length, GAME_BENCHMARK_OBSERVATIONS.length);
  const calibrationKeys = new Set(
    CALIBRATION_OBSERVATIONS.map((o) => `${o.gameId}::${o.gpuId}`)
  );

  for (const obs of GAME_BENCHMARK_OBSERVATIONS) {
    assert.ok(obs.sourceUrl.startsWith('https://'), `Missing HTTPS sourceUrl on ${obs.id}`);
    assert.ok(obs.benchmarkDate.length >= 7, `Missing date on ${obs.id}`);
    assert.ok(obs.averageFps > 0, `Invalid averageFps on ${obs.id}`);
    if (obs.onePercentLowFps !== null) {
      assert.ok(obs.onePercentLowFps > 0 && obs.onePercentLowFps <= obs.averageFps, `Invalid 1% low on ${obs.id}`);
    }
    if (obs.isValidationHoldout) {
      assert.ok(
        !calibrationKeys.has(`${obs.gameId}::${obs.gpuId}`),
        `Holdout leakage: ${obs.gameId} + ${obs.gpuId} appears in both calibration and holdout`
      );
    }
  }

  const holdout = getHoldoutValidationObservations();
  assert.ok(holdout.length >= 10, `Expected >= 10 disjoint holdout observations, got ${holdout.length}`);

  const validations: BenchmarkValidation[] = [];
  for (const obs of holdout) {
    const app = APPLICATIONS.find((a) => a.id === obs.gameId);
    assert.ok(app, `App not found for holdout obs ${obs.id}`);

    const sampleKey =
      obs.gpuClass === 'desktop_dedicated'
        ? 'gaming-desktop'
        : obs.gpuClass === 'integrated'
          ? 'ultrabook-igpu'
          : 'gaming-laptop';
    const base = createSampleProfile(sampleKey);
    const cpuBench = [...DESKTOP_CPUS, ...LAPTOP_CPUS].find((c) => c.id === obs.cpuId);
    const gpuBench = [...DESKTOP_GPUS, ...LAPTOP_GPUS, ...INTEGRATED_GPUS].find((g) => g.id === obs.gpuId);
    assert.ok(cpuBench && gpuBench, `Benchmarks not found for ${obs.id}`);

    base.cpu.benchmarkId = cpuBench.id;
    base.cpu.model = cpuBench.name;
    base.cpu.cores = cpuBench.cores;
    base.cpu.threads = cpuBench.threads;

    base.gpu.benchmarkId = gpuBench.id;
    base.gpu.model = gpuBench.name;
    base.gpu.gpuClass = obs.gpuClass;
    base.gpu.vramGb = 'vramGb' in gpuBench ? gpuBench.vramGb : 0;
    base.gpu.dedicatedVramGb = 'vramGb' in gpuBench ? gpuBench.vramGb : 0;
    if (obs.laptopTgpWatts && base.deviceCategory === 'laptop') {
      base.laptop.gpuTgpWatts = obs.laptopTgpWatts;
    }

    const resMap = {
      '720p': [1280, 720],
      '1080p': [1920, 1080],
      '1440p': [2560, 1440],
      '4k': [3840, 2160],
    } as const;
    base.display.widthPx = resMap[obs.resolution][0];
    base.display.heightPx = resMap[obs.resolution][1];

    const profileId =
      obs.gpuClass === 'desktop_dedicated'
        ? obs.presetTier === 'low'
          ? 'max_fps'
          : obs.presetTier === 'ultra'
            ? 'max_quality'
            : 'balanced'
        : obs.presetTier === 'low'
          ? 'performance_mode'
          : 'balanced_mode';

    // Compare predictions under the EXACT same settings (preset tier, native upscaling/RT) as recorded benchmark
    const res = runOptimizationAnalysis(base, app, profileId, {
      presetTier: obs.presetTier,
      disableUpscaling: obs.upscaling === 'Off',
      disableRayTracing: obs.rayTracing === 'Off',
    });

    assert.equal(res.prediction.isEstimatedFps, true);
    assert.ok((res.prediction.uncertaintyPercent ?? 0) > 0);
    // Confirm holdout prediction did NOT match its own record in matchedObservation
    assert.notEqual(res.prediction.matchedObservation?.id, obs.id);

    const predAvg = res.prediction.estimatedFpsAvg ?? 0;
    const predLow = res.prediction.estimated1PercentLow ?? 0;
    const absErr = Math.abs(predAvg - obs.averageFps);
    const pctErr = (absErr / obs.averageFps) * 100;

    validations.push({
      game: obs.gameName,
      cpu: obs.testConfig.cpuModel,
      gpu: obs.testConfig.gpuModel,
      gpuId: obs.gpuId,
      sourceSuite: obs.sourceSuite,
      resolution: obs.resolution,
      preset: obs.preset,
      presetTier: obs.presetTier,
      actualAverageFps: obs.averageFps,
      actualOnePercentLow: obs.onePercentLowFps,
      predictedAverageFps: predAvg,
      predictedOnePercentLow: predLow,
      absErrorAvg: absErr,
      absPctErrorAvg: pctErr,
    });
  }

  // Report per-game, per-GPU, and per-source-suite errors explicitly
  const perRowReport = validations.map((v) => ({
    game: v.game,
    gpu: v.gpu,
    suite: v.sourceSuite,
    res: `${v.resolution} ${v.presetTier}`,
    actualAvg: v.actualAverageFps,
    predAvg: v.predictedAverageFps,
    absErr: Number(v.absErrorAvg.toFixed(1)),
    pctErr: `${v.absPctErrorAvg.toFixed(1)}%`,
    actualP1: v.actualOnePercentLow ?? 'N/A',
    predP1: v.predictedOnePercentLow,
  }));
  console.log('\n[Holdout Benchmark Validation — Per Game, GPU & Source Suite Error Report]');
  console.table(perRowReport);

  const byGame = new Map<string, BenchmarkValidation[]>();
  const byGpu = new Map<string, BenchmarkValidation[]>();
  const bySuite = new Map<string, BenchmarkValidation[]>();
  for (const v of validations) {
    byGame.set(v.game, [...(byGame.get(v.game) ?? []), v]);
    byGpu.set(v.gpuId, [...(byGpu.get(v.gpuId) ?? []), v]);
    bySuite.set(v.sourceSuite, [...(bySuite.get(v.sourceSuite) ?? []), v]);
  }
  console.log('[By Game Averages]:');
  for (const [game, rows] of byGame.entries()) {
    const gMae = rows.reduce((s, r) => s + r.absErrorAvg, 0) / rows.length;
    const gMape = rows.reduce((s, r) => s + r.absPctErrorAvg, 0) / rows.length;
    console.log(`  - ${game} (n=${rows.length}): MAE=${gMae.toFixed(1)} FPS, MAPE=${gMape.toFixed(1)}%`);
  }
  console.log('[By GPU Averages]:');
  for (const [gpuId, rows] of byGpu.entries()) {
    const gMae = rows.reduce((s, r) => s + r.absErrorAvg, 0) / rows.length;
    const gMape = rows.reduce((s, r) => s + r.absPctErrorAvg, 0) / rows.length;
    console.log(`  - ${gpuId} (n=${rows.length}): MAE=${gMae.toFixed(1)} FPS, MAPE=${gMape.toFixed(1)}%`);
  }
  console.log('[By Source Suite Averages]:');
  for (const [suite, rows] of bySuite.entries()) {
    const sMae = rows.reduce((s, r) => s + r.absErrorAvg, 0) / rows.length;
    const sMape = rows.reduce((s, r) => s + r.absPctErrorAvg, 0) / rows.length;
    console.log(`  - ${suite} (n=${rows.length}): MAE=${sMae.toFixed(1)} FPS, MAPE=${sMape.toFixed(1)}%`);
  }

  const mae = validations.reduce((s, v) => s + v.absErrorAvg, 0) / validations.length;
  const mape = validations.reduce((s, v) => s + v.absPctErrorAvg, 0) / validations.length;
  const rmse = Math.sqrt(validations.reduce((s, v) => s + v.absErrorAvg ** 2, 0) / validations.length);
  const p1Rows = validations.filter((v): v is BenchmarkValidation & { actualOnePercentLow: number } => v.actualOnePercentLow !== null);
  const lowMae = p1Rows.reduce((s, v) => s + Math.abs(v.predictedOnePercentLow - v.actualOnePercentLow), 0) / p1Rows.length;
  console.log(`[Overall Averages (n=${validations.length}, P1 n=${p1Rows.length})]: MAE=${mae.toFixed(1)} FPS, MAPE=${mape.toFixed(1)}%, RMSE=${rmse.toFixed(1)} FPS, P1 MAE=${lowMae.toFixed(1)} FPS\n`);

  assert.ok(mape <= 25, `Expected held-out MAPE <= 25%, got ${mape.toFixed(1)}% (MAE=${mae.toFixed(1)}, RMSE=${rmse.toFixed(1)})`);
  assert.ok(lowMae <= 45, `Expected 1% low MAE <= 45 FPS, got ${lowMae.toFixed(1)}`);
});

test('Identification states track Verified vs Matched vs Estimated vs Unknown and disclose assumed fields', () => {
  const unknownRig = createSampleProfile('gaming-desktop');
  unknownRig.cpu.model = null;
  unknownRig.cpu.benchmarkId = null;
  unknownRig.cpu.cores = null;
  unknownRig.cpu.threads = null;
  unknownRig.ram.totalGb = null;
  unknownRig.ram.browserCapped = true;
  unknownRig.display.refreshRateEstimated = true;
  unknownRig.provenance.cpu = 'browser';
  unknownRig.provenance.gpu = 'browser';
  unknownRig.provenance.ram = 'browser';

  const cp = APPLICATIONS.find((a) => a.id === 'cyberpunk-2077')!;
  const res = runOptimizationAnalysis(unknownRig, cp, 'balanced');

  assert.equal(res.identificationStates?.cpu, 'unknown');
  assert.equal(res.identificationStates?.displayRefresh, 'estimated');
  assert.equal(res.prediction.confidenceLevel, 'Low');
  assert.ok((res.prediction.assumedFields?.length ?? 0) >= 2);
});

test('Integrated GPU keeps 0 GB dedicated VRAM distinct from shared system RAM and custom workload options work', () => {
  const ultrabook = createSampleProfile('ultrabook-igpu');
  const hw = computeEffectiveHardware(ultrabook, 'balanced_mode');
  assert.equal(hw.dedicatedVramGb, 0);
  assert.ok(hw.sharedGpuMemoryGb > 0);
  assert.ok(hw.effectiveVramGb <= 4.0 && hw.effectiveVramGb <= hw.sharedGpuMemoryGb);

  const customApp = createCustomApplication('Local LLM Server', 'Machine Learning and AI', 'heavy', {
    gpuRenderHeavy: 85,
    cpuCompileHeavy: 15,
    requiresCuda: true,
    memoryGb: 32,
    vramGb: 16,
    prefersNvme: true,
  });
  assert.equal(customApp.requirements.recommendedRamGb, 32);
  assert.equal(customApp.requirements.recommendedVramGb, 16);
  assert.equal(customApp.workloadWeights.supportsCudaAcceleration, true);

  // Per-game upscaling compatibility differentiates Cyberpunk 2077 DLSS 3.7 vs non-DLSS title
  const cp = APPLICATIONS.find((a) => a.id === 'cyberpunk-2077')!;
  const desktop = createSampleProfile('gaming-desktop');
  const cpRes = runOptimizationAnalysis(desktop, cp, 'balanced');
  const upscalerRow = cpRes.gameSettings?.find((s) => s.key === 'upscaler');
  assert.ok(upscalerRow?.value.includes('DLSS 3.7'));
});

test('Backend API schema validator rejects malformed inputs, unknown benchmark IDs, and invalid numbers', () => {
  const validSys = createSampleProfile('gaming-desktop');
  const validApp = APPLICATIONS[0];

  const okRes = validateAnalyzePayload({ system: validSys, application: validApp, profileId: 'balanced' });
  assert.equal(okRes.ok, true);

  const badSys = structuredClone(validSys);
  badSys.cpu.benchmarkId = 'fake-cpu-id';
  badSys.ram.totalGb = -12;
  const badRes = validateAnalyzePayload({
    system: badSys,
    application: validApp,
    profileId: 'nonexistent_profile',
  });
  assert.equal(badRes.ok, false);
  if (!badRes.ok) {
    assert.ok(badRes.errors.some((e) => e.field === 'system.cpu.benchmarkId'));
    assert.ok(badRes.errors.some((e) => e.field === 'system.ram.totalGb'));
    assert.ok(badRes.errors.some((e) => e.field === 'profileId'));
  }

  const badCustom = validateCustomAppPayload({
    name: '',
    category: 'AAA Games',
    demandTier: 'invalid_tier',
    options: { memoryGb: 9999 },
  });
  assert.equal(badCustom.ok, false);
});

test('Expanded GPU and CPU catalog has unique IDs and matches variant model names accurately', () => {
  const allEntries = [
    ...DESKTOP_GPUS,
    ...LAPTOP_GPUS,
    ...INTEGRATED_GPUS,
    ...DESKTOP_CPUS,
    ...LAPTOP_CPUS,
  ];
  const uniqueIds = new Set(allEntries.map((item) => item.id));
  assert.equal(uniqueIds.size, allEntries.length, 'Expected every hardware catalog ID to be unique');
  assert.ok(DESKTOP_GPUS.length >= 60, `Expected broad desktop GPU catalog, got ${DESKTOP_GPUS.length}`);
  assert.ok(LAPTOP_GPUS.length >= 40, `Expected broad laptop GPU catalog, got ${LAPTOP_GPUS.length}`);
  assert.ok(INTEGRATED_GPUS.length >= 30, `Expected broad iGPU catalog, got ${INTEGRATED_GPUS.length}`);
  assert.ok(DESKTOP_CPUS.length >= 65, `Expected broad desktop CPU catalog, got ${DESKTOP_CPUS.length}`);
  assert.ok(LAPTOP_CPUS.length >= 65, `Expected broad laptop CPU catalog, got ${LAPTOP_CPUS.length}`);

  // Specific variants must not collide with shorter prefixes
  assert.equal(matchGpuBenchmark('NVIDIA GeForce RTX 4070 Ti Super', 'desktop_dedicated')?.id, 'desk-rtx-4070-ti-super');
  assert.equal(matchGpuBenchmark('NVIDIA GeForce RTX 4070', 'desktop_dedicated')?.id, 'desk-rtx-4070');
  assert.equal(matchGpuBenchmark('AMD Radeon RX 7900 XTX', 'desktop_dedicated')?.id, 'desk-rx-7900-xtx');
  assert.equal(matchGpuBenchmark('Intel Arc B580', 'desktop_dedicated')?.id, 'desk-arc-b580');
  assert.equal(matchGpuBenchmark('NVIDIA GeForce GTX 1060 6GB', 'desktop_dedicated')?.id, 'desk-gtx-1060-6g');
  assert.equal(matchGpuBenchmark('AMD Radeon RX 580', 'desktop_dedicated')?.id, 'desk-rx-580');
  assert.equal(matchGpuBenchmark('NVIDIA GeForce RTX 5070 Ti Laptop GPU', 'laptop_dedicated')?.id, 'lap-rtx-5070-ti');
  assert.equal(matchGpuBenchmark('AMD Radeon 890M', 'integrated')?.id, 'igpu-radeon-890m');
  assert.equal(matchGpuBenchmark('Intel UHD Graphics 620', 'integrated')?.id, 'igpu-intel-uhd-620');
  assert.equal(matchGpuBenchmark('Apple M4 Max', 'integrated')?.id, 'igpu-apple-m4-max');

  assert.equal(matchCpuBenchmark('Intel(R) Core(TM) i5-12400F', 'desktop')?.id, 'dcpu-i5-12400f');
  assert.equal(matchCpuBenchmark('Intel(R) Core(TM) i5-12400', 'desktop')?.id, 'dcpu-i5-12400');
  assert.equal(matchCpuBenchmark('Intel Core Ultra 7 265K', 'desktop')?.id, 'dcpu-ultra7-265k');
  assert.equal(matchCpuBenchmark('AMD Ryzen AI 9 HX 370', 'laptop')?.id, 'lcpu-ryzen-ai9-hx370');
  assert.equal(matchCpuBenchmark('Apple M4 Max', 'laptop')?.id, 'lcpu-apple-m4-max');
});

test('Legacy DX12 GPUs warn on Mesh Shader/RT AAA games and profile/history API validators enforce schemas', () => {
  const legacyRig = createSampleProfile('gaming-desktop');
  const gtx1060 = matchGpuBenchmark('NVIDIA GeForce GTX 1060 6GB', 'desktop_dedicated')!;
  legacyRig.gpu.model = gtx1060.name;
  legacyRig.gpu.benchmarkId = gtx1060.id;
  legacyRig.gpu.vramGb = 6;
  legacyRig.gpu.dedicatedVramGb = 6;

  const wukong = APPLICATIONS.find((a) => a.id === 'black-myth-wukong')!;
  const res = runOptimizationAnalysis(legacyRig, wukong, 'balanced');
  assert.ok(
    res.prediction.compatibilityLimitations.some((m) => m.includes('DirectX 12 Ultimate')),
    'Expected legacy GTX 1060 to trigger DirectX 12 Ultimate warning on heavy AAA RT game'
  );

  const badProfile = validateSavedProfilePayload({ id: 'p1', profileName: '', appName: 'CS2', payload: [] });
  assert.equal(badProfile.ok, false);
  const okProfile = validateSavedProfilePayload({
    id: 'p1',
    profileName: 'Balanced Laptop',
    appName: 'CS2',
    payload: { ok: true },
  });
  assert.equal(okProfile.ok, true);

  const badHistory = validateOptimizationHistoryPayload({
    id: 'h1',
    appName: 'CS2',
    beforeValue: -10,
    afterValue: 120,
  });
  assert.equal(badHistory.ok, false);
  const okHistory = validateOptimizationHistoryPayload({
    id: 'h1',
    appName: 'CS2',
    beforeValue: 90,
    afterValue: 144,
  });
  assert.equal(okHistory.ok, true);
});
