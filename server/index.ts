import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { APPLICATIONS, createCustomApplication } from '../src/data/applications.js';
import {
  DESKTOP_CPUS,
  DESKTOP_GPUS,
  INTEGRATED_GPUS,
  LAPTOP_CPUS,
  LAPTOP_GPUS,
} from '../src/data/benchmarks.js';
import { runOptimizationAnalysis } from '../src/engine/recommendationEngine.js';
import {
  deleteOptimizationHistory,
  deleteSavedConfiguration,
  insertCustomApp,
  insertOptimizationHistory,
  insertSavedConfiguration,
  listCustomApps,
  listOptimizationHistory,
  listSavedConfigurations,
} from './db.js';
import { collectLocalSystemSpecs } from './systemAgent.js';
import { validateAnalyzePayload, validateCustomAppPayload } from './validation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.SMARTSPEC_HOST || '127.0.0.1';

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});
app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin/non-browser local requests or localhost/127.0.0.1 dev origins only
      if (!origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed by SpecBench local CORS policy'));
      }
    },
  })
);
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'SpecBench API', timestamp: new Date().toISOString() });
});

app.get('/api/system/detect', async (_req, res) => {
  try {
    const result = await collectLocalSystemSpecs();
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: 'Local system detection failed',
      details: err instanceof Error ? err.message : String(err),
    });
  }
});

app.get('/api/benchmarks', (_req, res) => {
  res.json({
    desktopGpus: DESKTOP_GPUS,
    laptopGpus: LAPTOP_GPUS,
    integratedGpus: INTEGRATED_GPUS,
    desktopCpus: DESKTOP_CPUS,
    laptopCpus: LAPTOP_CPUS,
  });
});

app.get('/api/apps', (_req, res) => {
  const custom = listCustomApps();
  res.json({
    builtIn: APPLICATIONS,
    custom,
    all: [...custom, ...APPLICATIONS],
  });
});

app.post('/api/apps/custom', (req, res) => {
  const parsed = validateCustomAppPayload(req.body);
  if (!parsed.ok) {
    res.status(400).json({
      error: 'Invalid custom application payload',
      details: parsed.errors,
    });
    return;
  }
  const customApp = createCustomApplication(parsed.name, parsed.category, parsed.demandTier, parsed.options);
  insertCustomApp(customApp);
  res.status(201).json(customApp);
});

app.post('/api/analyze', (req, res) => {
  const parsed = validateAnalyzePayload(req.body);
  if (!parsed.ok) {
    res.status(400).json({
      error: 'Invalid analysis request payload',
      details: parsed.errors,
    });
    return;
  }
  const result = runOptimizationAnalysis(parsed.system, parsed.application, parsed.profileId);
  res.json(result);
});

app.get('/api/profiles', (_req, res) => {
  res.json(listSavedConfigurations());
});

app.post('/api/profiles', (req, res) => {
  const body = req.body ?? {};
  if (!body.id || !body.profileName || !body.appName || !body.payload) {
    res.status(400).json({ error: 'Invalid profile payload' });
    return;
  }
  const saved = insertSavedConfiguration({
    id: String(body.id),
    profileName: String(body.profileName),
    systemName: String(body.systemName || 'Unnamed Device'),
    deviceCategory: String(body.deviceCategory || 'desktop'),
    appId: String(body.appId || 'unknown'),
    appName: String(body.appName),
    optimizationMode: String(body.optimizationMode || 'balanced'),
    recommendedSummary: String(body.recommendedSummary || ''),
    estimatedMetric: String(body.estimatedMetric || ''),
    payload: body.payload,
    createdAt: body.createdAt || new Date().toISOString(),
  });
  res.status(201).json(saved);
});

app.delete('/api/profiles/:id', (req, res) => {
  deleteSavedConfiguration(req.params.id);
  res.json({ deleted: true });
});

app.get('/api/history', (_req, res) => {
  res.json(listOptimizationHistory());
});

app.post('/api/history', (req, res) => {
  const body = req.body ?? {};
  if (!body.id || !body.appName || typeof body.beforeValue !== 'number' || typeof body.afterValue !== 'number') {
    res.status(400).json({ error: 'Invalid history payload' });
    return;
  }
  const inserted = insertOptimizationHistory({
    id: String(body.id),
    appId: String(body.appId || 'custom'),
    appName: String(body.appName),
    deviceName: String(body.deviceName || 'Device'),
    deviceCategory: String(body.deviceCategory || 'desktop'),
    profileUsed: String(body.profileUsed || 'Balanced'),
    metricUnit: String(body.metricUnit || 'FPS'),
    beforeValue: Number(body.beforeValue),
    afterValue: Number(body.afterValue),
    beforeTempC: typeof body.beforeTempC === 'number' ? body.beforeTempC : null,
    afterTempC: typeof body.afterTempC === 'number' ? body.afterTempC : null,
    notes: String(body.notes || ''),
    recordedAt: body.recordedAt || new Date().toISOString(),
  });
  res.status(201).json(inserted);
});

app.delete('/api/history/:id', (req, res) => {
  deleteOptimizationHistory(req.params.id);
  res.json({ deleted: true });
});

// Serve built frontend in production
const distDir =
  process.env.SMARTSPEC_DIST_DIR ||
  (existsSync(path.resolve(__dirname, '../dist'))
    ? path.resolve(__dirname, '../dist')
    : path.resolve(__dirname, '../../dist'));
if (process.env.NODE_ENV === 'production' && existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, HOST, () => {
  console.log(`SpecBench API listening on http://${HOST}:${PORT}`);
});
