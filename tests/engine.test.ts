import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_CATEGORIES, APPLICATIONS, createCustomApplication } from '../src/data/applications';
import { matchCpuBenchmark, matchGpuBenchmark } from '../src/data/benchmarks';
import { cleanRendererModel, createSampleProfile, parseImportedHardwareJson } from '../src/engine/hardwareDetect';
import { computeEffectiveHardware } from '../src/engine/hardwareScoring';
import { runOptimizationAnalysis } from '../src/engine/recommendationEngine';
import { validateHardwareProfile } from '../src/engine/validation';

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
});
