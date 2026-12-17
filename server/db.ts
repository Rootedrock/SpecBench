import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.SMARTSPEC_DATA_DIR || path.join(__dirname, 'data');
mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'smartspec.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS saved_configurations (
    id TEXT PRIMARY KEY,
    profile_name TEXT NOT NULL,
    system_name TEXT NOT NULL,
    device_category TEXT NOT NULL,
    app_id TEXT NOT NULL,
    app_name TEXT NOT NULL,
    optimization_mode TEXT NOT NULL,
    recommended_summary TEXT NOT NULL,
    estimated_metric TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS optimization_history (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    app_name TEXT NOT NULL,
    device_name TEXT NOT NULL,
    device_category TEXT NOT NULL,
    profile_used TEXT NOT NULL,
    metric_unit TEXT NOT NULL,
    before_value REAL NOT NULL,
    after_value REAL NOT NULL,
    before_temp_c REAL,
    after_temp_c REAL,
    notes TEXT NOT NULL,
    recorded_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS custom_apps (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    kind TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

export interface SavedConfigRow {
  id: string;
  profile_name: string;
  system_name: string;
  device_category: string;
  app_id: string;
  app_name: string;
  optimization_mode: string;
  recommended_summary: string;
  estimated_metric: string;
  payload_json: string;
  created_at: string;
}

export interface HistoryRow {
  id: string;
  app_id: string;
  app_name: string;
  device_name: string;
  device_category: string;
  profile_used: string;
  metric_unit: string;
  before_value: number;
  after_value: number;
  before_temp_c: number | null;
  after_temp_c: number | null;
  notes: string;
  recorded_at: string;
}

export function listSavedConfigurations() {
  const rows = db
    .prepare('SELECT * FROM saved_configurations ORDER BY created_at DESC LIMIT 100')
    .all() as unknown as SavedConfigRow[];

  return rows.map((r) => ({
    id: r.id,
    profileName: r.profile_name,
    systemName: r.system_name,
    deviceCategory: r.device_category,
    appId: r.app_id,
    appName: r.app_name,
    optimizationMode: r.optimization_mode,
    recommendedSummary: r.recommended_summary,
    estimatedMetric: r.estimated_metric,
    createdAt: r.created_at,
    payload: JSON.parse(r.payload_json),
  }));
}

export function insertSavedConfiguration(entry: {
  id: string;
  profileName: string;
  systemName: string;
  deviceCategory: string;
  appId: string;
  appName: string;
  optimizationMode: string;
  recommendedSummary: string;
  estimatedMetric: string;
  payload: unknown;
  createdAt: string;
}) {
  db.prepare(
    `INSERT OR REPLACE INTO saved_configurations
     (id, profile_name, system_name, device_category, app_id, app_name, optimization_mode, recommended_summary, estimated_metric, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    entry.id,
    entry.profileName,
    entry.systemName,
    entry.deviceCategory,
    entry.appId,
    entry.appName,
    entry.optimizationMode,
    entry.recommendedSummary,
    entry.estimatedMetric,
    JSON.stringify(entry.payload),
    entry.createdAt
  );
  return entry;
}

export function deleteSavedConfiguration(id: string) {
  db.prepare('DELETE FROM saved_configurations WHERE id = ?').run(id);
}

export function listOptimizationHistory() {
  const rows = db
    .prepare('SELECT * FROM optimization_history ORDER BY recorded_at DESC LIMIT 100')
    .all() as unknown as HistoryRow[];

  return rows.map((r) => ({
    id: r.id,
    appId: r.app_id,
    appName: r.app_name,
    deviceName: r.device_name,
    deviceCategory: r.device_category,
    profileUsed: r.profile_used,
    metricUnit: r.metric_unit,
    beforeValue: r.before_value,
    afterValue: r.after_value,
    beforeTempC: r.before_temp_c,
    afterTempC: r.after_temp_c,
    notes: r.notes,
    recordedAt: r.recorded_at,
  }));
}

export function insertOptimizationHistory(entry: {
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
}) {
  db.prepare(
    `INSERT INTO optimization_history
     (id, app_id, app_name, device_name, device_category, profile_used, metric_unit, before_value, after_value, before_temp_c, after_temp_c, notes, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    entry.id,
    entry.appId,
    entry.appName,
    entry.deviceName,
    entry.deviceCategory,
    entry.profileUsed,
    entry.metricUnit,
    entry.beforeValue,
    entry.afterValue,
    entry.beforeTempC,
    entry.afterTempC,
    entry.notes,
    entry.recordedAt
  );
  return entry;
}

export function deleteOptimizationHistory(id: string) {
  db.prepare('DELETE FROM optimization_history WHERE id = ?').run(id);
}

export function listCustomApps() {
  const rows = db
    .prepare('SELECT payload_json FROM custom_apps ORDER BY created_at DESC LIMIT 50')
    .all() as unknown as Array<{ payload_json: string }>;
  return rows.map((r) => JSON.parse(r.payload_json));
}

export function insertCustomApp(app: { id: string; name: string; category: string; kind: string }) {
  db.prepare(
    `INSERT OR REPLACE INTO custom_apps (id, name, category, kind, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(app.id, app.name, app.category, app.kind, JSON.stringify(app), new Date().toISOString());
  return app;
}
