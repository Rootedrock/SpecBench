import { useEffect, useMemo, useState } from 'react';
import {
  addHistoryEntry,
  createCustomAppRemote,
  detectViaLocalAgent,
  loadCustomApps,
  loadHistoryEntries,
  loadSavedConfigurations,
  removeHistoryEntry,
  removeSavedConfiguration,
  saveConfiguration,
} from './api/client';
import { AppOptimizer } from './components/AppOptimizer';
import { BottleneckAndUpgrade } from './components/BottleneckAndUpgrade';
import { CommandDeck, type NavSection } from './components/CommandDeck';
import { DeviceOverview } from './components/DeviceOverview';
import { HardwareSpecs } from './components/HardwareSpecs';
import { OptimizationHistory } from './components/OptimizationHistory';
import { PerformancePredictions } from './components/PerformancePredictions';
import { RecommendedSettings } from './components/RecommendedSettings';
import { APPLICATIONS, createCustomApplication, type CustomWorkloadOptions } from './data/applications';
import { createSampleProfile, detectBrowserHardware, parseImportedHardwareJson } from './engine/hardwareDetect';
import { normalizeProfileForDevice, runOptimizationAnalysis } from './engine/recommendationEngine';
import type {
  AppCategory,
  ApplicationEntry,
  OptimizationHistoryEntry,
  OptimizationProfileId,
  SavedConfiguration,
  SystemProfile,
} from './types/smartspec';

export function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [system, setSystem] = useState<SystemProfile>(() => createSampleProfile('gaming-laptop'));
  const [applications, setApplications] = useState<ApplicationEntry[]>(APPLICATIONS);
  const [selectedApp, setSelectedApp] = useState<ApplicationEntry>(APPLICATIONS[0]);
  const [profileId, setProfileId] = useState<OptimizationProfileId>('balanced_mode');
  const [scanningMode, setScanningMode] = useState<'none' | 'browser' | 'agent'>('none');
  const [agentNotes, setAgentNotes] = useState<string[]>([]);
  const [backendOnline, setBackendOnline] = useState(false);
  const [savedProfiles, setSavedProfiles] = useState<SavedConfiguration[]>([]);
  const [historyEntries, setHistoryEntries] = useState<OptimizationHistoryEntry[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [profilesRes, historyRes, customApps] = await Promise.all([
        loadSavedConfigurations(),
        loadHistoryEntries(),
        loadCustomApps(),
      ]);
      if (!mounted) return;
      setSavedProfiles(profilesRes.items);
      setBackendOnline(profilesRes.backendOnline);
      setHistoryEntries(historyRes);
      if (customApps.length > 0) {
        setApplications([...customApps, ...APPLICATIONS]);
      }

      setScanningMode('browser');
      const browserProfile = await detectBrowserHardware();
      if (!mounted) return;
      setSystem(browserProfile);
      setAgentNotes([
        'Initial browser hardware scan completed. Inaccessible fields (exact CPU model, physical VRAM, storage type, laptop TGP) remain marked Unknown rather than fabricated.',
      ]);
      setScanningMode('none');
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const optimizationResult = useMemo(
    () => runOptimizationAnalysis(system, selectedApp, profileId),
    [system, selectedApp, profileId]
  );

  const handleRunBrowserScan = async () => {
    setScanningMode('browser');
    const scanned = await detectBrowserHardware();
    setSystem(scanned);
    setAgentNotes([
      'Browser scan refreshed via WebGL, HardwareConcurrency, DeviceMemory, Battery & rAF display refresh probes.',
    ]);
    setScanningMode('none');
  };

  const handleRunLocalAgentScan = async () => {
    setScanningMode('agent');
    try {
      const { profile, agentNotes: notes } = await detectViaLocalAgent();
      setSystem((prev) => ({
        ...profile,
        display: {
          widthPx: profile.display.widthPx ?? prev.display.widthPx,
          heightPx: profile.display.heightPx ?? prev.display.heightPx,
          refreshRateHz: profile.display.refreshRateHz ?? prev.display.refreshRateHz,
          refreshRateEstimated: profile.display.refreshRateHz ? false : prev.display.refreshRateEstimated,
          scaleFactor: profile.display.scaleFactor ?? prev.display.scaleFactor,
        },
      }));
      setBackendOnline(true);
      setAgentNotes(notes);
    } catch {
      setBackendOnline(false);
      setAgentNotes([
        'Local System Agent API (/api/system/detect) is offline. Start the SmartSpec server (`npm run dev`) or run `npm run agent` in terminal.',
      ]);
    } finally {
      setScanningMode('none');
    }
  };

  const handleImportHardwareJson = (rawJson: string): boolean => {
    try {
      const updated = parseImportedHardwareJson(rawJson, system);
      setSystem(updated);
      if (updated.deviceCategory) {
        setProfileId((prev) => normalizeProfileForDevice(prev, updated.deviceCategory!));
      }
      setAgentNotes(['Imported local hardware report JSON directly into SmartSpec Web Workbench.']);
      return true;
    } catch {
      return false;
    }
  };

  const handleLoadPreset = (preset: 'gaming-laptop' | 'gaming-desktop' | 'ultrabook-igpu') => {
    const loaded = createSampleProfile(preset);
    setSystem(loaded);
    setProfileId(normalizeProfileForDevice(profileId, loaded.deviceCategory ?? 'desktop'));
    setAgentNotes([`Loaded reference profile: ${loaded.name}`]);
  };

  const handleSetDeviceCategory = (category: 'desktop' | 'laptop') => {
    setSystem((prev) => ({
      ...prev,
      deviceCategory: category,
      gpu: {
        ...prev.gpu,
        gpuClass:
          prev.gpu.gpuClass === 'integrated'
            ? 'integrated'
            : category === 'laptop'
              ? 'laptop_dedicated'
              : 'desktop_dedicated',
      },
    }));
    setProfileId((prev) => normalizeProfileForDevice(prev, category));
  };

  const handleCreateCustomApp = async (
    name: string,
    category: AppCategory,
    demandTier: 'light' | 'moderate' | 'heavy' | 'extreme',
    options?: CustomWorkloadOptions
  ) => {
    const draft = createCustomApplication(name, category, demandTier, options);
    const created = await createCustomAppRemote(name, category, demandTier, draft, options);
    setApplications((prev) => [created, ...prev.filter((a) => a.id !== created.id)]);
    setSelectedApp(created);
  };

  const handleSaveProfile = async (profileName: string) => {
    const estimatedMetric =
      optimizationResult.prediction.workloadKind === 'game'
        ? `${optimizationResult.prediction.estimatedFpsMin}–${optimizationResult.prediction.estimatedFpsMax} FPS (${optimizationResult.prediction.confidenceLevel} Confidence)`
        : `${optimizationResult.prediction.estimatedRenderIndex}/100 (${optimizationResult.prediction.renderPerformanceTier})`;

    const entry: SavedConfiguration = {
      id: `cfg-${Date.now()}`,
      profileName,
      systemName: system.name,
      deviceCategory: optimizationResult.deviceCategoryUsed,
      appId: selectedApp.id,
      appName: selectedApp.name,
      optimizationMode: optimizationResult.profileId,
      recommendedSummary: optimizationResult.profileLabel,
      estimatedMetric,
      createdAt: new Date().toISOString(),
      payload: {
        system,
        result: optimizationResult,
      },
    };
    await saveConfiguration(entry);
    setSavedProfiles((prev) => [entry, ...prev]);
  };

  const handleLoadSavedProfile = (saved: SavedConfiguration) => {
    setSystem(saved.payload.system);
    const matchedApp = applications.find((a) => a.id === saved.appId);
    if (matchedApp) setSelectedApp(matchedApp);
    setProfileId(saved.optimizationMode);
    setActiveSection('settings');
  };

  const handleDeleteSavedProfile = async (id: string) => {
    await removeSavedConfiguration(id);
    setSavedProfiles((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAddHistory = async (entry: OptimizationHistoryEntry) => {
    await addHistoryEntry(entry);
    setHistoryEntries((prev) => [entry, ...prev]);
  };

  const handleDeleteHistory = async (id: string) => {
    await removeHistoryEntry(id);
    setHistoryEntries((prev) => prev.filter((h) => h.id !== id));
  };

  return (
    <div className="min-h-screen text-slate-100 flex flex-col">
      <CommandDeck
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        deviceCategory={system.deviceCategory}
        deviceName={system.name}
        selectedAppName={selectedApp.name}
        confidenceLevel={optimizationResult.prediction.confidenceLevel}
        backendOnline={backendOnline}
      />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto w-full">
        {activeSection === 'overview' && (
          <DeviceOverview
            system={system}
            selectedApp={selectedApp}
            result={optimizationResult}
            scanningMode={scanningMode}
            agentNotes={agentNotes}
            backendOnline={backendOnline}
            onRunBrowserScan={handleRunBrowserScan}
            onRunLocalAgentScan={handleRunLocalAgentScan}
            onImportHardwareJson={handleImportHardwareJson}
            onChangeSystem={setSystem}
            onLoadPreset={handleLoadPreset}
            onSetDeviceCategory={handleSetDeviceCategory}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'hardware' && (
          <HardwareSpecs
            system={system}
            onChangeSystem={setSystem}
            onRunLocalAgentScan={handleRunLocalAgentScan}
          />
        )}

        {activeSection === 'apps' && (
          <AppOptimizer
            applications={applications}
            selectedApp={selectedApp}
            result={optimizationResult}
            onSelectApp={(app) => setSelectedApp(app)}
            onCreateCustomApp={handleCreateCustomApp}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === 'settings' && (
          <RecommendedSettings
            system={system}
            selectedApp={selectedApp}
            result={optimizationResult}
            activeProfileId={profileId}
            onChangeProfile={setProfileId}
            onSaveProfile={handleSaveProfile}
          />
        )}

        {activeSection === 'predictions' && (
          <PerformancePredictions
            system={system}
            selectedApp={selectedApp}
            result={optimizationResult}
          />
        )}

        {activeSection === 'bottlenecks' && (
          <BottleneckAndUpgrade system={system} selectedApp={selectedApp} result={optimizationResult} />
        )}

        {activeSection === 'history' && (
          <OptimizationHistory
            system={system}
            selectedApp={selectedApp}
            result={optimizationResult}
            savedProfiles={savedProfiles}
            historyEntries={historyEntries}
            onLoadSavedProfile={handleLoadSavedProfile}
            onDeleteSavedProfile={handleDeleteSavedProfile}
            onAddHistoryEntry={handleAddHistory}
            onDeleteHistoryEntry={handleDeleteHistory}
          />
        )}
      </main>
    </div>
  );
}

export default App;
