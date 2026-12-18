export type DeviceCategory = 'desktop' | 'laptop';

export type GpuClass = 'desktop_dedicated' | 'laptop_dedicated' | 'integrated';

export type DetectionSource = 'browser' | 'local_agent' | 'manual' | 'unknown';

export type IdentificationState = 'verified' | 'matched' | 'estimated' | 'unknown';

export interface IdentificationStates {
  deviceCategory: IdentificationState;
  cpu: IdentificationState;
  gpu: IdentificationState;
  vram: IdentificationState;
  ram: IdentificationState;
  displayRefresh: IdentificationState;
}

export interface DetectedGpuCandidate {
  index: number;
  model: string;
  manufacturer: string | null;
  gpuClass: GpuClass | null;
  dedicatedVramGb: number | null;
  temperatureC: number | null;
  powerLimitWatts: number | null;
  source: DetectionSource;
}

export type OptimizationProfileId =
  // Desktop profiles (aligned with Section 5 & 11.F)
  | 'max_fps'
  | 'balanced'
  | 'max_quality'
  // Laptop profiles (aligned with Section 11.E)
  | 'performance_mode'
  | 'balanced_mode'
  | 'battery_saver_mode';

export type AppCategory =
  | 'AAA Games'
  | 'Competitive Games'
  | 'Open-world Games'
  | 'RPG & Action RPG'
  | 'FPS & Tactical Shooters'
  | 'Racing & Simulation'
  | 'Survival & Sandbox'
  | 'Strategy & MOBA'
  | 'Fighting & Sports'
  | 'Horror & Story Adventure'
  | 'Video Editing'
  | '3D Modelling and Rendering'
  | 'Programming and Development'
  | 'Machine Learning and AI'
  | 'Streaming and Recording'
  | 'Productivity Applications';

export type WorkloadKind = 'game' | 'pro';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface FieldProvenance {
  cpu: DetectionSource;
  gpu: DetectionSource;
  ram: DetectionSource;
  storage: DetectionSource;
  display: DetectionSource;
  powerThermal: DetectionSource;
}

export interface CpuSpecs {
  manufacturer: string | null;
  model: string | null;
  cores: number | null;
  threads: number | null;
  baseClockGhz: number | null;
  maxClockGhz: number | null;
  architecture: string | null;
  tdpWatts: number | null;
  benchmarkId: string | null;
}

export interface GpuSpecs {
  manufacturer: string | null;
  model: string | null;
  gpuClass: GpuClass | null;
  vramGb: number | null; // Effective dedicated VRAM (null or 0 for iGPUs; never fabricated from shared RAM)
  dedicatedVramGb?: number | null;
  sharedGpuMemoryGb?: number | null;
  gpuMemoryBudgetGb?: number | null;
  graphicsApis: string[];
  rawRendererString: string | null;
  benchmarkId: string | null;
  supportsDlss: boolean;
  supportsFsr: boolean;
  supportsXess: boolean;
  supportsRayTracing: boolean;
  supportsCuda: boolean;
}

export interface RamSpecs {
  totalGb: number | null;
  availableGb: number | null;
  utilizationPercent: number | null;
  type: string | null; // DDR4, DDR5, LPDDR5X, etc.
  speedMhz: number | null;
  channelConfig: 'single' | 'dual' | 'quad' | 'unknown';
  browserCapped: boolean;
}

export interface StorageSpecs {
  type: 'NVMe SSD' | 'SATA SSD' | 'HDD' | 'unknown';
  availableGb: number | null;
  totalGb: number | null;
  isBrowserQuotaOnly: boolean;
}

export interface DisplaySpecs {
  widthPx: number | null;
  heightPx: number | null;
  refreshRateHz: number | null;
  refreshRateEstimated: boolean;
  scaleFactor: number | null;
}

export interface DesktopSpecificSpecs {
  cpuCoolerType: 'stock' | 'air_tower' | 'aio_liquid' | 'custom_loop' | 'unknown';
  gpuCoolingType: 'single_fan' | 'dual_fan' | 'triple_fan' | 'liquid' | 'blower' | 'unknown';
  caseAirflow: 'restricted' | 'standard' | 'high_airflow' | 'open_bench' | 'unknown';
  psuWattage: number | null;
  ambientTempC: number | null;
  cpuTempC: number | null;
  gpuTempC: number | null;
  overclockingEnabled: boolean;
}

export interface LaptopSpecificSpecs {
  manufacturer: string | null;
  model: string | null;
  gpuTgpWatts: number | null;
  dynamicBoostSupported: boolean | null;
  dynamicBoostWatts: number | null;
  hybridGraphics: 'mux_dedicated' | 'optimus_hybrid' | 'igpu_only' | 'unknown';
  coolingTier: 'thin_light' | 'mainstream_dual_fan' | 'gaming_vapor_chamber' | 'unknown';
  thermalThrottling: 'none' | 'moderate' | 'severe' | 'unknown';
  batteryCapacityWh: number | null;
  batteryPercent: number | null;
  acAdapterConnected: boolean | null;
  powerMode: 'performance' | 'balanced' | 'battery_saver' | 'unknown';
  cpuPowerLimitWatts: number | null;
  cpuTempC: number | null;
  gpuTempC: number | null;
}

export interface SystemProfile {
  id: string;
  name: string;
  deviceCategory: DeviceCategory | null; // Must be validated!
  osName: string | null;
  osVersion: string | null;
  deviceManufacturer: string | null;
  deviceModel: string | null;
  cpu: CpuSpecs;
  gpu: GpuSpecs;
  ram: RamSpecs;
  storage: StorageSpecs;
  display: DisplaySpecs;
  desktop: DesktopSpecificSpecs;
  laptop: LaptopSpecificSpecs;
  provenance: FieldProvenance;
  identificationStates?: IdentificationStates;
  detectedGpus?: DetectedGpuCandidate[];
  lastScannedAt: string;
}

// --- Dataset 2 & 3: Traceable Real-World Benchmark Observations ---

export type ResolutionTier = '720p' | '1080p' | '1440p' | '4k';

export type PresetTier = 'low' | 'medium' | 'high' | 'ultra';

export interface GameBenchmarkObservation {
  id: string;
  gameId: string;
  gameName: string;
  cpuId: string;
  gpuId: string;
  gpuClass: GpuClass;
  laptopTgpWatts?: number;
  resolution: ResolutionTier;
  preset: string;
  presetTier: PresetTier;
  upscaling: string;
  rayTracing: string;
  averageFps: number;
  onePercentLowFps: number | null;
  minimumFps?: number | null;
  testConfig: {
    cpuModel: string;
    gpuModel: string;
    ramConfig: string;
  };
  sourceName: string;
  sourceSuite: string;
  sourceUrl: string;
  benchmarkDate: string;
  gameVersion: string | null;
  driverVersion: string | null;
  verificationStatus: 'verified_single_rig' | 'verified_table';
  verificationNotes?: string;
  isValidationHoldout: boolean;
}

export interface BenchmarkSourceMeta {
  sourceName: string;
  sourceSuite: string;
  sourceUrl: string;
  verifiedDate: string;
  notes?: string;
}

// --- Separate Benchmark Datasets (Section 11.C & 11.H) ---

export interface DesktopGpuBenchmark {
  id: string;
  vendor: 'NVIDIA' | 'AMD' | 'Intel';
  name: string;
  architecture: string;
  vramGb: number;
  tdpWatts: number;
  recommendedPsuWatts: number;
  rasterScore1080p: number; // Relative index (RTX 3060 Desktop = 100)
  rasterScore1440p: number;
  rasterScore4k: number;
  rtScore: number;
  computeScore: number;
  supportsDlss: boolean;
  supportsFrameGen: boolean;
  supportsFsr: boolean;
  supportsXess: boolean;
  supportsRayTracing: boolean;
  supportsCuda: boolean;
  overclockPotential: string;
}

export interface LaptopGpuBenchmark {
  id: string;
  vendor: 'NVIDIA' | 'AMD' | 'Intel';
  name: string;
  architecture: string;
  vramGb: number;
  minTgpWatts: number;
  maxTgpWatts: number;
  referenceTgpWatts: number; // TGP for baseline scores below
  dynamicBoostMaxWatts: number;
  rasterScore1080pAtRefTgp: number; // Same scale (RTX 3060 Desktop = 100)
  rasterScore1440pAtRefTgp: number;
  rtScoreAtRefTgp: number;
  computeScoreAtRefTgp: number;
  supportsDlss: boolean;
  supportsFrameGen: boolean;
  supportsFsr: boolean;
  supportsXess: boolean;
  supportsRayTracing: boolean;
  supportsCuda: boolean;
  notes: string;
}

export interface IntegratedGpuBenchmark {
  id: string;
  vendor: 'AMD' | 'Intel' | 'Apple';
  name: string;
  architecture: string;
  sharedMemoryDependent: boolean;
  rasterScore1080p: number; // Same scale (RTX 3060 Desktop = 100)
  computeScore: number;
  supportsFsr: boolean;
  supportsXess: boolean;
  notes: string;
}

export interface DesktopCpuBenchmark {
  id: string;
  vendor: 'AMD' | 'Intel' | 'Apple';
  name: string;
  architecture: string;
  cores: number;
  threads: number;
  baseClockGhz: number;
  boostClockGhz: number;
  tdpWatts: number;
  singleCoreScore: number; // Relative index (Ryzen 5 5600 = 100)
  multiCoreScore: number;  // Relative index (Ryzen 5 5600 = 100)
  overclockable: boolean;
}

export interface LaptopCpuBenchmark {
  id: string;
  vendor: 'AMD' | 'Intel' | 'Apple' | 'Qualcomm';
  name: string;
  architecture: string;
  cores: number;
  threads: number;
  baseClockGhz: number;
  boostClockGhz: number;
  baseTdpWatts: number;
  maxTurboWatts: number;
  singleCoreScoreAtBaseTdp: number;
  multiCoreScoreAtBaseTdp: number;
  thermalSensitivity: 'low' | 'medium' | 'high';
}

// --- Applications Database ---

export interface ApplicationEntry {
  id: string;
  name: string;
  category: AppCategory;
  kind: WorkloadKind;
  developer: string;
  description: string;
  isCustom?: boolean;
  requirements: {
    minCpuSingle: number;
    minCpuMulti: number;
    minGpuScore1080p: number;
    minRamGb: number;
    minVramGb: number;
    minStorageGb: number;
    prefersNvme: boolean;
    recommendedCpuSingle: number;
    recommendedCpuMulti: number;
    recommendedGpuScore1080p: number;
    recommendedRamGb: number;
    recommendedVramGb: number;
  };
  workloadWeights: {
    gpuWeight: number; // 0-1
    cpuSingleWeight: number;
    cpuMultiWeight: number;
    vramSensitivity: 'low' | 'medium' | 'high' | 'extreme';
    ramSensitivity: 'low' | 'medium' | 'high' | 'extreme';
    storageSensitivity: 'low' | 'medium' | 'high';
    supportsDlss: boolean;
    supportsFsr: boolean;
    supportsXess: boolean;
    supportsRayTracing: boolean;
    supportsCudaAcceleration: boolean;
  };
  // Reference FPS at 1080p High for RTX 3060 Desktop (gpuScore=100, cpuSingle=100)
  baselineFps1080pHigh?: number;
  engineFpsCap?: number;
  // Game-specific resolution scaling & upscaling compatibility (Fixes #1, #8, #11)
  resolutionScaling?: Partial<Record<ResolutionTier, number>>;
  presetScale?: Partial<Record<PresetTier, number>>;
  upscalerCompatibility?: {
    dlssVersion?: string | null;
    fsrVersion?: string | null;
    xessVersion?: string | null;
    frameGenSupported?: boolean;
    reflexSupported?: boolean;
    typicalUpscaleGain?: number; // e.g. 1.24 vs 1.38 at Quality
  };
  gameSpecificTuning?: Record<
    string,
    {
      label?: string;
      recommended?: string;
      explanation?: string;
    }
  >;
  benchmarkSourceNote: string;
}

// --- Analysis, Validation & Recommendations ---

export interface ValidationIssue {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  field: string;
  title: string;
  message: string;
  actionLabel?: string;
}

export interface HardwareValidationResult {
  isReadyForHighConfidence: boolean;
  deviceCategoryConfirmed: boolean;
  gpuClassConfirmed: boolean;
  cpuConfirmed: boolean;
  missingFields: string[];
  issues: ValidationIssue[];
}

export type BottleneckType =
  | 'CPU Bottlenecked'
  | 'GPU Bottlenecked'
  | 'RAM Limited'
  | 'VRAM Limited'
  | 'Thermally Constrained'
  | 'Power / Battery Constrained'
  | 'Balanced';

export interface BottleneckDetail {
  primaryBottleneck: BottleneckType;
  secondaryBottleneck: BottleneckType | null;
  severityScore: number; // 0-100 (higher = worse bottleneck)
  componentScores: {
    cpu: number; // headroom 0-100
    gpu: number;
    vram: number;
    ram: number;
    storage: number;
    thermal: number;
    power: number;
  };
  explanation: string;
  mitigationSteps: string[];
}

export interface SettingRecommendation {
  key: string;
  label: string;
  value: string;
  impactPerformance: 'High' | 'Medium' | 'Low' | 'Neutral';
  impactVisual: 'High' | 'Medium' | 'Low' | 'None';
  explanation: string;
}

export interface SettingsComparisonRow {
  settingLabel: string;
  currentOrBaseline: string;
  recommended: string;
  maxFps: string;
  maxQuality: string;
}

export type PredictionSource =
  | 'Benchmark Dataset (Matched Measurement)'
  | 'Benchmark Dataset (Matched Hardware)'
  | 'Scaled Hardware Model (Interpolated)'
  | 'Heuristic Estimate (Incomplete Specs)';

export interface AssumedFieldInfo {
  field: string;
  assumedValue: string;
  reason: string;
}

export interface PerformancePrediction {
  workloadKind: WorkloadKind;
  // Games
  estimatedFpsMin?: number;
  estimatedFpsMax?: number;
  estimatedFpsAvg?: number;
  estimated1PercentLow?: number;
  isEstimatedFps?: boolean;
  uncertaintyPercent?: number;
  // Pro apps
  renderPerformanceTier?: string;
  relativeSpeedupLabel?: string;
  estimatedRenderIndex?: number; // 0-100
  // Shared metrics
  expectedGpuUtilization: number; // %
  expectedCpuUtilization: number; // %
  estimatedRamUsageGb: number;
  estimatedVramRequiredGb: number;
  sharedMemoryNote?: string;
  compatibilityStatus: 'Optimal' | 'Playable / Capable' | 'Playable with Compromises' | 'Below Minimum';
  compatibilityLimitations: string[];
  source: PredictionSource;
  confidenceLevel: ConfidenceLevel;
  confidenceReasons: string[];
  assumedFields?: AssumedFieldInfo[];
  matchedObservation?: GameBenchmarkObservation;
  disclaimer: string;
}

export interface UpgradeSuggestion {
  component: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  estimatedGain: string;
  reason: string;
  applicableTo: 'desktop' | 'laptop';
  cautionNote?: string;
}

export interface PurchaseTierSpec {
  tierName: 'Minimum Playable' | 'Recommended Smooth' | 'Ultra / High-Refresh';
  processor: string;
  processorNote: string;
  ram: string;
  ramNote: string;
  graphics: string;
  graphicsNote: string;
}

export interface PurchaseRecommendation {
  appName: string;
  deviceCategory: DeviceCategory;
  purchasingGuidanceNote: string;
  currentStatus: {
    processorMeetsRec: boolean;
    ramMeetsRec: boolean;
    graphicsMeetsRec: boolean;
  };
  tiers: PurchaseTierSpec[];
}

export interface OptimizationResult {
  profileId: OptimizationProfileId;
  profileLabel: string;
  deviceCategoryUsed: DeviceCategory;
  gpuClassUsed: GpuClass;
  identificationStates?: IdentificationStates;
  validation: HardwareValidationResult;
  bottleneck: BottleneckDetail;
  gameSettings?: SettingRecommendation[];
  proSettings?: SettingRecommendation[];
  comparisonRows: SettingsComparisonRow[];
  prediction: PerformancePrediction;
  systemGuidance: string[];
  manualApplyChecklist: string[];
  safetyNotes: string[];
  upgradeSuggestions: UpgradeSuggestion[];
  purchaseGuide: PurchaseRecommendation;
}

// --- Saved Profiles & History ---

export interface SavedConfiguration {
  id: string;
  profileName: string;
  systemName: string;
  deviceCategory: DeviceCategory;
  appId: string;
  appName: string;
  optimizationMode: OptimizationProfileId;
  recommendedSummary: string;
  estimatedMetric: string;
  createdAt: string;
  payload: {
    system: SystemProfile;
    result: OptimizationResult;
  };
}

export interface OptimizationHistoryEntry {
  id: string;
  appId: string;
  appName: string;
  deviceName: string;
  deviceCategory: DeviceCategory;
  profileUsed: string;
  metricUnit: 'FPS' | 'Render Score' | 'Build Time (s)';
  beforeValue: number;
  afterValue: number;
  beforeTempC: number | null;
  afterTempC: number | null;
  notes: string;
  recordedAt: string;
}
