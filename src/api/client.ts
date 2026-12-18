import type {
  ApplicationEntry,
  OptimizationHistoryEntry,
  SavedConfiguration,
  SystemProfile,
} from '../types/smartspec';
import type { CustomWorkloadOptions } from '../data/applications';

const STORAGE_PROFILES_KEY = 'smartspec_saved_profiles_v1';
const STORAGE_HISTORY_KEY = 'smartspec_history_v1';
const STORAGE_CUSTOM_APPS_KEY = 'smartspec_custom_apps_v1';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function detectViaLocalAgent(): Promise<{
  profile: SystemProfile;
  agentNotes: string[];
}> {
  return fetchJson('/api/system/detect');
}

export async function loadSavedConfigurations(): Promise<{
  items: SavedConfiguration[];
  backendOnline: boolean;
}> {
  try {
    const items = await fetchJson<SavedConfiguration[]>('/api/profiles');
    localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(items));
    return { items, backendOnline: true };
  } catch {
    const raw = localStorage.getItem(STORAGE_PROFILES_KEY);
    return { items: raw ? (JSON.parse(raw) as SavedConfiguration[]) : [], backendOnline: false };
  }
}

export async function saveConfiguration(entry: SavedConfiguration): Promise<void> {
  const raw = localStorage.getItem(STORAGE_PROFILES_KEY);
  const existing: SavedConfiguration[] = raw ? JSON.parse(raw) : [];
  const next = [entry, ...existing.filter((p) => p.id !== entry.id)];
  localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(next));
  try {
    await fetchJson('/api/profiles', { method: 'POST', body: JSON.stringify(entry) });
  } catch {
    // Offline fallback already saved
  }
}

export async function removeSavedConfiguration(id: string): Promise<void> {
  const raw = localStorage.getItem(STORAGE_PROFILES_KEY);
  const existing: SavedConfiguration[] = raw ? JSON.parse(raw) : [];
  localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(existing.filter((p) => p.id !== id)));
  try {
    await fetchJson(`/api/profiles/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // Offline fallback
  }
}

export async function loadHistoryEntries(): Promise<OptimizationHistoryEntry[]> {
  try {
    const items = await fetchJson<OptimizationHistoryEntry[]>('/api/history');
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(items));
    return items;
  } catch {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as OptimizationHistoryEntry[]) : [];
  }
}

export async function addHistoryEntry(entry: OptimizationHistoryEntry): Promise<void> {
  const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
  const existing: OptimizationHistoryEntry[] = raw ? JSON.parse(raw) : [];
  localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify([entry, ...existing]));
  try {
    await fetchJson('/api/history', { method: 'POST', body: JSON.stringify(entry) });
  } catch {
    // Offline fallback
  }
}

export async function removeHistoryEntry(id: string): Promise<void> {
  const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
  const existing: OptimizationHistoryEntry[] = raw ? JSON.parse(raw) : [];
  localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(existing.filter((h) => h.id !== id)));
  try {
    await fetchJson(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // Offline fallback
  }
}

export async function loadCustomApps(): Promise<ApplicationEntry[]> {
  try {
    const data = await fetchJson<{ custom: ApplicationEntry[] }>('/api/apps');
    localStorage.setItem(STORAGE_CUSTOM_APPS_KEY, JSON.stringify(data.custom));
    return data.custom;
  } catch {
    const raw = localStorage.getItem(STORAGE_CUSTOM_APPS_KEY);
    return raw ? (JSON.parse(raw) as ApplicationEntry[]) : [];
  }
}

export async function createCustomAppRemote(
  name: string,
  category: ApplicationEntry['category'],
  demandTier: 'light' | 'moderate' | 'heavy' | 'extreme',
  fallbackApp: ApplicationEntry,
  options?: CustomWorkloadOptions
): Promise<ApplicationEntry> {
  const raw = localStorage.getItem(STORAGE_CUSTOM_APPS_KEY);
  const existing: ApplicationEntry[] = raw ? JSON.parse(raw) : [];
  localStorage.setItem(STORAGE_CUSTOM_APPS_KEY, JSON.stringify([fallbackApp, ...existing]));
  try {
    return await fetchJson<ApplicationEntry>('/api/apps/custom', {
      method: 'POST',
      body: JSON.stringify({ name, category, demandTier, options }),
    });
  } catch {
    return fallbackApp;
  }
}
