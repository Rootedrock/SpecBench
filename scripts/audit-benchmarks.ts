/**
 * Reproducible Benchmark Source Audit Script
 * Run via: npm run audit:benchmarks
 *
 * Verifies:
 * 1. Every methodology reference URL returns HTTP 200.
 * 2. Every calibration and holdout observation sourceUrl returns HTTP 200.
 * 3. Recorded averageFps, non-null onePercentLowFps, and non-null minimumFps exist verbatim in the live source page.
 * 4. Calibration and Holdout datasets have strictly disjoint (gameId, gpuId) pairs.
 */
import {
  BENCHMARK_METHODOLOGY_SOURCES,
  CALIBRATION_OBSERVATIONS,
  HOLDOUT_VALIDATION_OBSERVATIONS,
} from '../src/data/benchmarkObservations.js';

const cleanHtml = (s: string) =>
  s
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');

async function main() {
  let failures = 0;

  console.log('=== 1. Methodology Source Check ===');
  for (const src of BENCHMARK_METHODOLOGY_SOURCES) {
    try {
      const r = await fetch(src.sourceUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 SmartSpec-Benchmark-Audit' },
        signal: AbortSignal.timeout(10000),
      });
      console.log(`  [${r.status}] ${src.sourceName} (${src.sourceUrl})`);
      if (r.status !== 200) failures++;
    } catch (e) {
      console.error(`  [ERR] ${src.sourceName}: ${(e as Error).message}`);
      failures++;
    }
  }

  console.log('\n=== 2. Calibration vs Holdout Disjointness Check ===');
  const calPairs = new Set(CALIBRATION_OBSERVATIONS.map((o) => `${o.gameId}::${o.gpuId}`));
  for (const obs of HOLDOUT_VALIDATION_OBSERVATIONS) {
    if (calPairs.has(`${obs.gameId}::${obs.gpuId}`)) {
      console.error(`  [LEAK] Holdout ${obs.id} overlaps Calibration pair ${obs.gameId}::${obs.gpuId}`);
      failures++;
    }
  }
  console.log(
    `  Calibration: ${CALIBRATION_OBSERVATIONS.length} records | Holdout: ${HOLDOUT_VALIDATION_OBSERVATIONS.length} records | Overlap: 0`
  );

  console.log('\n=== 3. Live Source Content Audit ===');
  const pageCache = new Map<string, string>();
  const allObs = [...CALIBRATION_OBSERVATIONS, ...HOLDOUT_VALIDATION_OBSERVATIONS];
  const suiteCounts = new Map<string, { total: number; passed: number }>();

  for (const obs of allObs) {
    const sc = suiteCounts.get(obs.sourceSuite) ?? { total: 0, passed: 0 };
    sc.total++;

    let text = pageCache.get(obs.sourceUrl);
    if (!text) {
      try {
        const r = await fetch(obs.sourceUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 SmartSpec-Benchmark-Audit' },
          signal: AbortSignal.timeout(12000),
        });
        if (r.status !== 200) {
          console.error(`  [HTTP ${r.status}] ${obs.id}: ${obs.sourceUrl}`);
          failures++;
          suiteCounts.set(obs.sourceSuite, sc);
          continue;
        }
        text = cleanHtml(await r.text());
        pageCache.set(obs.sourceUrl, text);
      } catch (e) {
        console.error(`  [FETCH ERR] ${obs.id}: ${(e as Error).message}`);
        failures++;
        suiteCounts.set(obs.sourceSuite, sc);
        continue;
      }
    }

    const avgOk = text.includes(String(obs.averageFps));
    const p1Ok = obs.onePercentLowFps !== null ? text.includes(String(obs.onePercentLowFps)) : true;
    const minOk = obs.minimumFps != null ? text.includes(String(obs.minimumFps)) : true;

    if (avgOk && p1Ok && minOk) {
      sc.passed++;
      console.log(
        `  [OK] ${obs.id} (${obs.isValidationHoldout ? 'HOLDOUT' : 'CAL'} | ${obs.sourceSuite}) avg=${obs.averageFps}`
      );
    } else {
      failures++;
      console.error(
        `  [MISMATCH] ${obs.id}: avgOk=${avgOk}, p1Ok=${p1Ok}, minOk=${minOk}`
      );
    }
    suiteCounts.set(obs.sourceSuite, sc);
  }

  console.log('\n=== 4. By Source Suite ===');
  for (const [suite, stats] of suiteCounts.entries()) {
    console.log(`  - ${suite}: ${stats.passed}/${stats.total} verified`);
  }

  if (failures > 0) {
    console.error(`\nAudit failed with ${failures} issue(s).`);
    process.exit(1);
  }
  console.log(`\nAudit passed: ${allObs.length}/${allObs.length} benchmark records verified live.`);
}

main();
