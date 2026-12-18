import type {
  DesktopCpuBenchmark,
  DesktopGpuBenchmark,
  GpuClass,
  IntegratedGpuBenchmark,
  LaptopCpuBenchmark,
  LaptopGpuBenchmark,
} from '../types/smartspec.js';
import {
  EXTRA_DESKTOP_CPUS,
  EXTRA_DESKTOP_GPUS,
  EXTRA_INTEGRATED_GPUS,
  EXTRA_LAPTOP_CPUS,
  EXTRA_LAPTOP_GPUS,
} from './hardwareCatalog.js';

/**
 * SEPARATE BENCHMARK DATASETS (Section 11.C & 11.H)
 * Desktop GPUs, Laptop GPUs (TGP-aware), Integrated GPUs,
 * Desktop CPUs, and Laptop CPUs are strictly isolated.
 *
 * Baseline reference:
 * - GPU rasterScore1080p = 100 -> NVIDIA RTX 3060 12GB Desktop
 * - CPU singleCoreScore / multiCoreScore = 100 -> AMD Ryzen 5 5600 Desktop
 */

export const DESKTOP_GPUS: DesktopGpuBenchmark[] = [
  {
    id: 'desk-rtx-4090',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4090 (Desktop)',
    architecture: 'Ada Lovelace',
    vramGb: 24,
    tdpWatts: 450,
    recommendedPsuWatts: 850,
    rasterScore1080p: 248,
    rasterScore1440p: 278,
    rasterScore4k: 315,
    rtScore: 310,
    computeScore: 340,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Moderate core (+100-150 MHz), strong memory OC; watch 12VHPWR thermal headroom.',
  },
  {
    id: 'desk-rtx-4080-super',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4080 Super (Desktop)',
    architecture: 'Ada Lovelace',
    vramGb: 16,
    tdpWatts: 320,
    recommendedPsuWatts: 750,
    rasterScore1080p: 208,
    rasterScore1440p: 226,
    rasterScore4k: 242,
    rtScore: 245,
    computeScore: 255,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Good undervolt + memory OC efficiency.',
  },
  {
    id: 'desk-rtx-4080',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4080 (Desktop)',
    architecture: 'Ada Lovelace',
    vramGb: 16,
    tdpWatts: 320,
    recommendedPsuWatts: 750,
    rasterScore1080p: 202,
    rasterScore1440p: 220,
    rasterScore4k: 236,
    rtScore: 238,
    computeScore: 245,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Strong efficiency and undervolt headroom.',
  },
  {
    id: 'desk-rtx-4070-super',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4070 Super (Desktop)',
    architecture: 'Ada Lovelace',
    vramGb: 12,
    tdpWatts: 220,
    recommendedPsuWatts: 650,
    rasterScore1080p: 174,
    rasterScore1440p: 182,
    rasterScore4k: 184,
    rtScore: 192,
    computeScore: 198,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Strong efficiency; +120 MHz core / +1000 MHz VRAM typical with adequate airflow.',
  },
  {
    id: 'desk-rtx-4060-ti',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4060 Ti 8GB (Desktop)',
    architecture: 'Ada Lovelace',
    vramGb: 8,
    tdpWatts: 160,
    recommendedPsuWatts: 550,
    rasterScore1080p: 132,
    rasterScore1440p: 128,
    rasterScore4k: 118,
    rtScore: 138,
    computeScore: 140,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Modest gains; 8GB VRAM buffer is primary constraint above 1080p.',
  },
  {
    id: 'desk-rtx-4060',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4060 (Desktop)',
    architecture: 'Ada Lovelace',
    vramGb: 8,
    tdpWatts: 115,
    recommendedPsuWatts: 500,
    rasterScore1080p: 115,
    rasterScore1440p: 109,
    rasterScore4k: 96,
    rtScore: 118,
    computeScore: 122,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Low power draw; modest +8-10% via curve optimizer.',
  },
  {
    id: 'desk-rtx-3080',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 3080 10GB (Desktop)',
    architecture: 'Ampere',
    vramGb: 10,
    tdpWatts: 320,
    recommendedPsuWatts: 750,
    rasterScore1080p: 158,
    rasterScore1440p: 166,
    rasterScore4k: 168,
    rtScore: 158,
    computeScore: 170,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Undervolting drops memory/core temps cleanly while holding boost.',
  },
  {
    id: 'desk-rtx-3070',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 3070 (Desktop)',
    architecture: 'Ampere',
    vramGb: 8,
    tdpWatts: 220,
    recommendedPsuWatts: 650,
    rasterScore1080p: 138,
    rasterScore1440p: 140,
    rasterScore4k: 132,
    rtScore: 134,
    computeScore: 142,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: '8GB VRAM limits Ultra textures at 1440p/4K; good undervolt headroom.',
  },
  {
    id: 'desk-rtx-3060',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 3060 12GB (Desktop)',
    architecture: 'Ampere',
    vramGb: 12,
    tdpWatts: 170,
    recommendedPsuWatts: 550,
    rasterScore1080p: 100,
    rasterScore1440p: 96,
    rasterScore4k: 88,
    rtScore: 95,
    computeScore: 105,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Good 12GB VRAM capacity for textures/AI; ~6-8% OC headroom.',
  },
  {
    id: 'desk-rtx-3050',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 3050 8GB (Desktop)',
    architecture: 'Ampere',
    vramGb: 8,
    tdpWatts: 130,
    recommendedPsuWatts: 450,
    rasterScore1080p: 76,
    rasterScore1440p: 68,
    rasterScore4k: 54,
    rtScore: 68,
    computeScore: 78,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: 'Entry 1080p card with DLSS support.',
  },
  {
    id: 'desk-rtx-2060',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 2060 (Desktop)',
    architecture: 'Turing',
    vramGb: 6,
    tdpWatts: 160,
    recommendedPsuWatts: 500,
    rasterScore1080p: 82,
    rasterScore1440p: 75,
    rasterScore4k: 62,
    rtScore: 66,
    computeScore: 80,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    overclockPotential: '6GB VRAM constrains Ultra textures in newer AAA games.',
  },
  {
    id: 'desk-gtx-1660-super',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce GTX 1660 Super (Desktop)',
    architecture: 'Turing',
    vramGb: 6,
    tdpWatts: 125,
    recommendedPsuWatts: 450,
    rasterScore1080p: 72,
    rasterScore1440p: 65,
    rasterScore4k: 54,
    rtScore: 22,
    computeScore: 66,
    supportsDlss: false,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: false,
    supportsCuda: true,
    overclockPotential: 'Moderate GDDR6 OC; lacks Tensor/RT cores.',
  },
  {
    id: 'desk-gtx-1650',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce GTX 1650 (Desktop)',
    architecture: 'Turing',
    vramGb: 4,
    tdpWatts: 75,
    recommendedPsuWatts: 350,
    rasterScore1080p: 48,
    rasterScore1440p: 39,
    rasterScore4k: 28,
    rtScore: 12,
    computeScore: 44,
    supportsDlss: false,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: false,
    supportsCuda: true,
    overclockPotential: '75W slot-powered budget card; 4GB VRAM.',
  },
  {
    id: 'desk-rx-7900-xtx',
    vendor: 'AMD',
    name: 'AMD Radeon RX 7900 XTX (Desktop)',
    architecture: 'RDNA 3',
    vramGb: 24,
    tdpWatts: 355,
    recommendedPsuWatts: 850,
    rasterScore1080p: 224,
    rasterScore1440p: 245,
    rasterScore4k: 262,
    rtScore: 185,
    computeScore: 210,
    supportsDlss: false,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: false,
    overclockPotential: 'Strong undervolt + power limit tuning headroom.',
  },
  {
    id: 'desk-rx-7900-xt',
    vendor: 'AMD',
    name: 'AMD Radeon RX 7900 XT (Desktop)',
    architecture: 'RDNA 3',
    vramGb: 20,
    tdpWatts: 315,
    recommendedPsuWatts: 750,
    rasterScore1080p: 198,
    rasterScore1440p: 215,
    rasterScore4k: 224,
    rtScore: 152,
    computeScore: 185,
    supportsDlss: false,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: false,
    overclockPotential: '20GB VRAM buffer handles 4K textures effortlessly.',
  },
  {
    id: 'desk-rx-7800-xt',
    vendor: 'AMD',
    name: 'AMD Radeon RX 7800 XT (Desktop)',
    architecture: 'RDNA 3',
    vramGb: 16,
    tdpWatts: 263,
    recommendedPsuWatts: 700,
    rasterScore1080p: 168,
    rasterScore1440p: 178,
    rasterScore4k: 176,
    rtScore: 132,
    computeScore: 145,
    supportsDlss: false,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: false,
    overclockPotential: 'Undervolting yields lower hotspot temps and higher sustained boost.',
  },
  {
    id: 'desk-rx-6600',
    vendor: 'AMD',
    name: 'AMD Radeon RX 6600 (Desktop)',
    architecture: 'RDNA 2',
    vramGb: 8,
    tdpWatts: 132,
    recommendedPsuWatts: 450,
    rasterScore1080p: 90,
    rasterScore1440p: 82,
    rasterScore4k: 68,
    rtScore: 58,
    computeScore: 76,
    supportsDlss: false,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: false,
    overclockPotential: 'Very efficient 1080p card; good undervolt headroom.',
  },
  {
    id: 'desk-arc-a770',
    vendor: 'Intel',
    name: 'Intel Arc A770 16GB (Desktop)',
    architecture: 'Alchemist',
    vramGb: 16,
    tdpWatts: 225,
    recommendedPsuWatts: 600,
    rasterScore1080p: 112,
    rasterScore1440p: 115,
    rasterScore4k: 105,
    rtScore: 102,
    computeScore: 120,
    supportsDlss: false,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: false,
    overclockPotential: 'Requires Resizable BAR enabled in BIOS for full performance.',
  },
  ...EXTRA_DESKTOP_GPUS,
];

export const LAPTOP_GPUS: LaptopGpuBenchmark[] = [
  {
    id: 'lap-rtx-4090',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4090 Laptop GPU',
    architecture: 'Ada Lovelace (AD103 Mobile)',
    vramGb: 16,
    minTgpWatts: 80,
    maxTgpWatts: 175,
    referenceTgpWatts: 150,
    dynamicBoostMaxWatts: 25,
    rasterScore1080pAtRefTgp: 178,
    rasterScore1440pAtRefTgp: 190,
    rtScoreAtRefTgp: 195,
    computeScoreAtRefTgp: 215,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: 'Uses AD103 silicon (closer to desktop 4080 die) power-limited to 80-175W depending on chassis.',
  },
  {
    id: 'lap-rtx-4080',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4080 Laptop GPU',
    architecture: 'Ada Lovelace (AD104 Mobile)',
    vramGb: 12,
    minTgpWatts: 60,
    maxTgpWatts: 175,
    referenceTgpWatts: 150,
    dynamicBoostMaxWatts: 25,
    rasterScore1080pAtRefTgp: 155,
    rasterScore1440pAtRefTgp: 162,
    rtScoreAtRefTgp: 165,
    computeScoreAtRefTgp: 175,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: 'Huge performance delta between 80W creator laptops and 175W thick gaming chassis.',
  },
  {
    id: 'lap-rtx-4070',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4070 Laptop GPU',
    architecture: 'Ada Lovelace (AD106 Mobile)',
    vramGb: 8,
    minTgpWatts: 35,
    maxTgpWatts: 140,
    referenceTgpWatts: 105,
    dynamicBoostMaxWatts: 25,
    rasterScore1080pAtRefTgp: 118,
    rasterScore1440pAtRefTgp: 114,
    rtScoreAtRefTgp: 122,
    computeScoreAtRefTgp: 125,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: 'Voltage-limited above ~105W in most games; 8GB VRAM limits 1440p ultra textures.',
  },
  {
    id: 'lap-rtx-4060',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4060 Laptop GPU',
    architecture: 'Ada Lovelace (AD107 Mobile)',
    vramGb: 8,
    minTgpWatts: 35,
    maxTgpWatts: 140,
    referenceTgpWatts: 100,
    dynamicBoostMaxWatts: 25,
    rasterScore1080pAtRefTgp: 104,
    rasterScore1440pAtRefTgp: 97,
    rtScoreAtRefTgp: 106,
    computeScoreAtRefTgp: 110,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: 'Scales steeply from 45W thin laptops (~74 index) up to ~100W (~104 index); plateaus above 105W.',
  },
  {
    id: 'lap-rtx-4050',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 4050 Laptop GPU',
    architecture: 'Ada Lovelace (AD107 Mobile)',
    vramGb: 6,
    minTgpWatts: 35,
    maxTgpWatts: 115,
    referenceTgpWatts: 85,
    dynamicBoostMaxWatts: 20,
    rasterScore1080pAtRefTgp: 84,
    rasterScore1440pAtRefTgp: 74,
    rtScoreAtRefTgp: 82,
    computeScoreAtRefTgp: 88,
    supportsDlss: true,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: '6GB VRAM requires Medium/High texture budgeting in modern AAA titles.',
  },
  {
    id: 'lap-rtx-3070-ti',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 3070 Ti Laptop GPU',
    architecture: 'Ampere (GA104 Mobile)',
    vramGb: 8,
    minTgpWatts: 80,
    maxTgpWatts: 150,
    referenceTgpWatts: 125,
    dynamicBoostMaxWatts: 25,
    rasterScore1080pAtRefTgp: 112,
    rasterScore1440pAtRefTgp: 108,
    rtScoreAtRefTgp: 105,
    computeScoreAtRefTgp: 116,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: 'Strong QHD Ampere mobile GPU when paired with 125-150W cooling.',
  },
  {
    id: 'lap-rtx-3060',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 3060 Laptop GPU',
    architecture: 'Ampere (GA106 Mobile)',
    vramGb: 6,
    minTgpWatts: 60,
    maxTgpWatts: 140,
    referenceTgpWatts: 115,
    dynamicBoostMaxWatts: 15,
    rasterScore1080pAtRefTgp: 88,
    rasterScore1440pAtRefTgp: 79,
    rtScoreAtRefTgp: 80,
    computeScoreAtRefTgp: 90,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: 'Distinct from RTX 3060 Desktop (6GB vs 12GB VRAM and lower sustained clocks).',
  },
  {
    id: 'lap-rtx-3050',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 3050 Laptop GPU (4GB)',
    architecture: 'Ampere (GA107 Mobile)',
    vramGb: 4,
    minTgpWatts: 35,
    maxTgpWatts: 95,
    referenceTgpWatts: 75,
    dynamicBoostMaxWatts: 15,
    rasterScore1080pAtRefTgp: 58,
    rasterScore1440pAtRefTgp: 48,
    rtScoreAtRefTgp: 42,
    computeScoreAtRefTgp: 60,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: '4GB VRAM severely constrains modern AAA texture quality and ray tracing.',
  },
  {
    id: 'lap-rtx-2050',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce RTX 2050 Laptop GPU',
    architecture: 'Ampere (GA107 Mobile)',
    vramGb: 4,
    minTgpWatts: 30,
    maxTgpWatts: 70,
    referenceTgpWatts: 45,
    dynamicBoostMaxWatts: 15,
    rasterScore1080pAtRefTgp: 48,
    rasterScore1440pAtRefTgp: 38,
    rtScoreAtRefTgp: 32,
    computeScoreAtRefTgp: 50,
    supportsDlss: true,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: true,
    notes: 'Entry thin-laptop dGPU with DLSS support and 4GB VRAM.',
  },
  {
    id: 'lap-gtx-1650',
    vendor: 'NVIDIA',
    name: 'NVIDIA GeForce GTX 1650 Laptop GPU',
    architecture: 'Turing (TU117 Mobile)',
    vramGb: 4,
    minTgpWatts: 35,
    maxTgpWatts: 50,
    referenceTgpWatts: 50,
    dynamicBoostMaxWatts: 0,
    rasterScore1080pAtRefTgp: 42,
    rasterScore1440pAtRefTgp: 32,
    rtScoreAtRefTgp: 10,
    computeScoreAtRefTgp: 38,
    supportsDlss: false,
    supportsFrameGen: false,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: false,
    supportsCuda: true,
    notes: 'Budget 1080p Low/Medium laptop GPU; relies on FSR for modern games.',
  },
  {
    id: 'lap-rx-7600s',
    vendor: 'AMD',
    name: 'AMD Radeon RX 7600S / 7600M XT',
    architecture: 'RDNA 3 Mobile',
    vramGb: 8,
    minTgpWatts: 50,
    maxTgpWatts: 120,
    referenceTgpWatts: 85,
    dynamicBoostMaxWatts: 15,
    rasterScore1080pAtRefTgp: 88,
    rasterScore1440pAtRefTgp: 80,
    rtScoreAtRefTgp: 58,
    computeScoreAtRefTgp: 72,
    supportsDlss: false,
    supportsFrameGen: true,
    supportsFsr: true,
    supportsXess: true,
    supportsRayTracing: true,
    supportsCuda: false,
    notes: 'Strong 1080p raster efficiency in AMD Advantage laptops.',
  },
  ...EXTRA_LAPTOP_GPUS,
];

export const INTEGRATED_GPUS: IntegratedGpuBenchmark[] = [
  {
    id: 'igpu-radeon-780m',
    vendor: 'AMD',
    name: 'AMD Radeon 780M (RDNA 3 iGPU)',
    architecture: 'RDNA 3 Integrated',
    sharedMemoryDependent: true,
    rasterScore1080p: 36,
    computeScore: 34,
    supportsFsr: true,
    supportsXess: true,
    notes: 'Depends heavily on dual-channel DDR5/LPDDR5X memory bandwidth.',
  },
  {
    id: 'igpu-intel-arc-igpu',
    vendor: 'Intel',
    name: 'Intel Arc Graphics (Core Ultra Integrated)',
    architecture: 'Xe-LPG Integrated',
    sharedMemoryDependent: true,
    rasterScore1080p: 34,
    computeScore: 36,
    supportsFsr: true,
    supportsXess: true,
    notes: 'Requires dual-channel RAM to run in Arc mode rather than Iris Xe fallback.',
  },
  {
    id: 'igpu-intel-iris-xe',
    vendor: 'Intel',
    name: 'Intel Iris Xe Graphics (96 EU)',
    architecture: 'Xe-LP Integrated',
    sharedMemoryDependent: true,
    rasterScore1080p: 21,
    computeScore: 20,
    supportsFsr: true,
    supportsXess: true,
    notes: 'Best suited for esports titles at 720p/1080p Low and lightweight creative apps.',
  },
  {
    id: 'igpu-amd-vega-8',
    vendor: 'AMD',
    name: 'AMD Radeon Vega 7 / Vega 8 (Integrated)',
    architecture: 'GCN Vega Integrated',
    sharedMemoryDependent: true,
    rasterScore1080p: 19,
    computeScore: 18,
    supportsFsr: true,
    supportsXess: false,
    notes: 'Shared system RAM; allocate 2GB+ UMA buffer if BIOS permits and ensure dual-channel RAM.',
  },
  {
    id: 'igpu-intel-uhd',
    vendor: 'Intel',
    name: 'Intel UHD Graphics (Integrated)',
    architecture: 'Gen11 / UHD Integrated',
    sharedMemoryDependent: true,
    rasterScore1080p: 11,
    computeScore: 10,
    supportsFsr: true,
    supportsXess: false,
    notes: 'Display/productivity GPU; modern 3D games will require 720p Low + FSR Ultra Performance.',
  },
  {
    id: 'igpu-apple-m3',
    vendor: 'Apple',
    name: 'Apple M3 / M2 10-Core Integrated GPU',
    architecture: 'Apple Silicon Unified',
    sharedMemoryDependent: true,
    rasterScore1080p: 48,
    computeScore: 55,
    supportsFsr: true,
    supportsXess: false,
    notes: 'Unified high-bandwidth memory; 8GB total RAM Macs face memory pressure in heavy scenes.',
  },
  ...EXTRA_INTEGRATED_GPUS,
];

export const DESKTOP_CPUS: DesktopCpuBenchmark[] = [
  {
    id: 'dcpu-ryzen-7-7800x3d',
    vendor: 'AMD',
    name: 'AMD Ryzen 7 7800X3D (Desktop)',
    architecture: 'Zen 4 + 3D V-Cache',
    cores: 8,
    threads: 16,
    baseClockGhz: 4.2,
    boostClockGhz: 5.0,
    tdpWatts: 120,
    singleCoreScore: 152,
    multiCoreScore: 168,
    overclockable: false,
  },
  {
    id: 'dcpu-ryzen-9-7950x',
    vendor: 'AMD',
    name: 'AMD Ryzen 9 7950X (Desktop)',
    architecture: 'Zen 4',
    cores: 16,
    threads: 32,
    baseClockGhz: 4.5,
    boostClockGhz: 5.7,
    tdpWatts: 170,
    singleCoreScore: 148,
    multiCoreScore: 285,
    overclockable: true,
  },
  {
    id: 'dcpu-ryzen-5-7600',
    vendor: 'AMD',
    name: 'AMD Ryzen 5 7600 (Desktop)',
    architecture: 'Zen 4',
    cores: 6,
    threads: 12,
    baseClockGhz: 3.8,
    boostClockGhz: 5.1,
    tdpWatts: 65,
    singleCoreScore: 134,
    multiCoreScore: 135,
    overclockable: true,
  },
  {
    id: 'dcpu-ryzen-5-5600',
    vendor: 'AMD',
    name: 'AMD Ryzen 5 5600 (Desktop)',
    architecture: 'Zen 3',
    cores: 6,
    threads: 12,
    baseClockGhz: 3.5,
    boostClockGhz: 4.4,
    tdpWatts: 65,
    singleCoreScore: 100,
    multiCoreScore: 100,
    overclockable: true,
  },
  {
    id: 'dcpu-i9-14900k',
    vendor: 'Intel',
    name: 'Intel Core i9-14900K (Desktop)',
    architecture: 'Raptor Lake Refresh',
    cores: 24,
    threads: 32,
    baseClockGhz: 3.2,
    boostClockGhz: 6.0,
    tdpWatts: 125,
    singleCoreScore: 158,
    multiCoreScore: 295,
    overclockable: true,
  },
  {
    id: 'dcpu-i7-14700k',
    vendor: 'Intel',
    name: 'Intel Core i7-14700K (Desktop)',
    architecture: 'Raptor Lake Refresh',
    cores: 20,
    threads: 28,
    baseClockGhz: 3.4,
    boostClockGhz: 5.6,
    tdpWatts: 125,
    singleCoreScore: 149,
    multiCoreScore: 248,
    overclockable: true,
  },
  {
    id: 'dcpu-i5-13600k',
    vendor: 'Intel',
    name: 'Intel Core i5-13600K (Desktop)',
    architecture: 'Raptor Lake',
    cores: 14,
    threads: 20,
    baseClockGhz: 3.5,
    boostClockGhz: 5.1,
    tdpWatts: 125,
    singleCoreScore: 136,
    multiCoreScore: 185,
    overclockable: true,
  },
  {
    id: 'dcpu-i9-13900k',
    vendor: 'Intel',
    name: 'Intel Core i9-13900K (Desktop)',
    architecture: 'Raptor Lake',
    cores: 24,
    threads: 32,
    baseClockGhz: 3.0,
    boostClockGhz: 5.8,
    tdpWatts: 125,
    singleCoreScore: 154,
    multiCoreScore: 282,
    overclockable: true,
  },
  {
    id: 'dcpu-i5-12400f',
    vendor: 'Intel',
    name: 'Intel Core i5-12400F (Desktop)',
    architecture: 'Alder Lake',
    cores: 6,
    threads: 12,
    baseClockGhz: 2.5,
    boostClockGhz: 4.4,
    tdpWatts: 65,
    singleCoreScore: 108,
    multiCoreScore: 105,
    overclockable: false,
  },
  {
    id: 'dcpu-ryzen-5-3600',
    vendor: 'AMD',
    name: 'AMD Ryzen 5 3600 (Desktop)',
    architecture: 'Zen 2',
    cores: 6,
    threads: 12,
    baseClockGhz: 3.6,
    boostClockGhz: 4.2,
    tdpWatts: 65,
    singleCoreScore: 84,
    multiCoreScore: 82,
    overclockable: true,
  },
  {
    id: 'dcpu-i3-12100f',
    vendor: 'Intel',
    name: 'Intel Core i3-12100F (Desktop)',
    architecture: 'Alder Lake',
    cores: 4,
    threads: 8,
    baseClockGhz: 3.3,
    boostClockGhz: 4.3,
    tdpWatts: 58,
    singleCoreScore: 102,
    multiCoreScore: 76,
    overclockable: false,
  },
  {
    id: 'dcpu-i9-9900k',
    vendor: 'Intel',
    name: 'Intel Core i9-9900K (Desktop)',
    architecture: 'Coffee Lake Refresh',
    cores: 8,
    threads: 16,
    baseClockGhz: 3.6,
    boostClockGhz: 5.0,
    tdpWatts: 95,
    singleCoreScore: 98,
    multiCoreScore: 108,
    overclockable: true,
  },
  ...EXTRA_DESKTOP_CPUS,
];

export const LAPTOP_CPUS: LaptopCpuBenchmark[] = [
  {
    id: 'lcpu-i9-14900hx',
    vendor: 'Intel',
    name: 'Intel Core i9-14900HX (Laptop)',
    architecture: 'Raptor Lake-HX',
    cores: 24,
    threads: 32,
    baseClockGhz: 2.2,
    boostClockGhz: 5.8,
    baseTdpWatts: 55,
    maxTurboWatts: 157,
    singleCoreScoreAtBaseTdp: 138,
    multiCoreScoreAtBaseTdp: 210,
    thermalSensitivity: 'high',
  },
  {
    id: 'lcpu-i9-13900hx',
    vendor: 'Intel',
    name: 'Intel Core i9-13900HX (Laptop)',
    architecture: 'Raptor Lake-HX',
    cores: 24,
    threads: 32,
    baseClockGhz: 2.2,
    boostClockGhz: 5.4,
    baseTdpWatts: 55,
    maxTurboWatts: 157,
    singleCoreScoreAtBaseTdp: 132,
    multiCoreScoreAtBaseTdp: 196,
    thermalSensitivity: 'high',
  },
  {
    id: 'lcpu-i7-13700h',
    vendor: 'Intel',
    name: 'Intel Core i7-13700H (Laptop)',
    architecture: 'Raptor Lake-H',
    cores: 14,
    threads: 20,
    baseClockGhz: 2.4,
    boostClockGhz: 5.0,
    baseTdpWatts: 45,
    maxTurboWatts: 115,
    singleCoreScoreAtBaseTdp: 118,
    multiCoreScoreAtBaseTdp: 138,
    thermalSensitivity: 'high',
  },
  {
    id: 'lcpu-ultra7-155h',
    vendor: 'Intel',
    name: 'Intel Core Ultra 7 155H (Laptop)',
    architecture: 'Meteor Lake',
    cores: 16,
    threads: 22,
    baseClockGhz: 1.4,
    boostClockGhz: 4.8,
    baseTdpWatts: 28,
    maxTurboWatts: 115,
    singleCoreScoreAtBaseTdp: 106,
    multiCoreScoreAtBaseTdp: 125,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-i5-11400h',
    vendor: 'Intel',
    name: 'Intel Core i5-11400H (Laptop)',
    architecture: 'Tiger Lake-H',
    cores: 6,
    threads: 12,
    baseClockGhz: 2.7,
    boostClockGhz: 4.5,
    baseTdpWatts: 45,
    maxTurboWatts: 65,
    singleCoreScoreAtBaseTdp: 86,
    multiCoreScoreAtBaseTdp: 84,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-i5-13450hx',
    vendor: 'Intel',
    name: 'Intel Core i5-13450HX (Laptop)',
    architecture: 'Raptor Lake-HX',
    cores: 10,
    threads: 16,
    baseClockGhz: 2.4,
    boostClockGhz: 4.6,
    baseTdpWatts: 55,
    maxTurboWatts: 157,
    singleCoreScoreAtBaseTdp: 112,
    multiCoreScoreAtBaseTdp: 134,
    thermalSensitivity: 'high',
  },
  {
    id: 'lcpu-i7-13620h',
    vendor: 'Intel',
    name: 'Intel Core i7-13620H (Laptop)',
    architecture: 'Raptor Lake-H',
    cores: 10,
    threads: 16,
    baseClockGhz: 2.4,
    boostClockGhz: 4.9,
    baseTdpWatts: 45,
    maxTurboWatts: 115,
    singleCoreScoreAtBaseTdp: 115,
    multiCoreScoreAtBaseTdp: 128,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-i7-12700h',
    vendor: 'Intel',
    name: 'Intel Core i7-12700H (Laptop)',
    architecture: 'Alder Lake-H',
    cores: 14,
    threads: 20,
    baseClockGhz: 2.3,
    boostClockGhz: 4.7,
    baseTdpWatts: 45,
    maxTurboWatts: 115,
    singleCoreScoreAtBaseTdp: 108,
    multiCoreScoreAtBaseTdp: 132,
    thermalSensitivity: 'high',
  },
  {
    id: 'lcpu-i7-11800h',
    vendor: 'Intel',
    name: 'Intel Core i7-11800H (Laptop)',
    architecture: 'Tiger Lake-H',
    cores: 8,
    threads: 16,
    baseClockGhz: 2.3,
    boostClockGhz: 4.6,
    baseTdpWatts: 45,
    maxTurboWatts: 109,
    singleCoreScoreAtBaseTdp: 92,
    multiCoreScoreAtBaseTdp: 106,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-i5-12500h',
    vendor: 'Intel',
    name: 'Intel Core i5-12500H (Laptop)',
    architecture: 'Alder Lake-H',
    cores: 12,
    threads: 16,
    baseClockGhz: 2.5,
    boostClockGhz: 4.5,
    baseTdpWatts: 45,
    maxTurboWatts: 95,
    singleCoreScoreAtBaseTdp: 102,
    multiCoreScoreAtBaseTdp: 114,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-ryzen-9-7945hx',
    vendor: 'AMD',
    name: 'AMD Ryzen 9 7945HX (Laptop)',
    architecture: 'Dragon Range (Zen 4 Mobile)',
    cores: 16,
    threads: 32,
    baseClockGhz: 2.5,
    boostClockGhz: 5.4,
    baseTdpWatts: 55,
    maxTurboWatts: 120,
    singleCoreScoreAtBaseTdp: 134,
    multiCoreScoreAtBaseTdp: 225,
    thermalSensitivity: 'high',
  },
  {
    id: 'lcpu-ryzen-9-7940hs',
    vendor: 'AMD',
    name: 'AMD Ryzen 9 7940HS (Laptop)',
    architecture: 'Phoenix (Zen 4 Mobile)',
    cores: 8,
    threads: 16,
    baseClockGhz: 4.0,
    boostClockGhz: 5.2,
    baseTdpWatts: 35,
    maxTurboWatts: 54,
    singleCoreScoreAtBaseTdp: 121,
    multiCoreScoreAtBaseTdp: 138,
    thermalSensitivity: 'low',
  },
  {
    id: 'lcpu-ryzen-7-7840hs',
    vendor: 'AMD',
    name: 'AMD Ryzen 7 7840HS (Laptop)',
    architecture: 'Phoenix (Zen 4 Mobile)',
    cores: 8,
    threads: 16,
    baseClockGhz: 3.8,
    boostClockGhz: 5.1,
    baseTdpWatts: 35,
    maxTurboWatts: 65,
    singleCoreScoreAtBaseTdp: 118,
    multiCoreScoreAtBaseTdp: 132,
    thermalSensitivity: 'low',
  },
  {
    id: 'lcpu-ryzen-7-7840u',
    vendor: 'AMD',
    name: 'AMD Ryzen 7 7840U (Laptop)',
    architecture: 'Phoenix (Zen 4 U-Series)',
    cores: 8,
    threads: 16,
    baseClockGhz: 3.3,
    boostClockGhz: 5.1,
    baseTdpWatts: 15,
    maxTurboWatts: 30,
    singleCoreScoreAtBaseTdp: 110,
    multiCoreScoreAtBaseTdp: 118,
    thermalSensitivity: 'low',
  },
  {
    id: 'lcpu-ryzen-7-5800h',
    vendor: 'AMD',
    name: 'AMD Ryzen 7 5800H (Laptop)',
    architecture: 'Cezanne (Zen 3 Mobile)',
    cores: 8,
    threads: 16,
    baseClockGhz: 3.2,
    boostClockGhz: 4.4,
    baseTdpWatts: 45,
    maxTurboWatts: 54,
    singleCoreScoreAtBaseTdp: 91,
    multiCoreScoreAtBaseTdp: 112,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-ryzen-5-5600h',
    vendor: 'AMD',
    name: 'AMD Ryzen 5 5600H (Laptop)',
    architecture: 'Cezanne (Zen 3 Mobile)',
    cores: 6,
    threads: 12,
    baseClockGhz: 3.3,
    boostClockGhz: 4.2,
    baseTdpWatts: 45,
    maxTurboWatts: 54,
    singleCoreScoreAtBaseTdp: 88,
    multiCoreScoreAtBaseTdp: 88,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-ryzen-5-5500u',
    vendor: 'AMD',
    name: 'AMD Ryzen 5 5500U (Laptop)',
    architecture: 'Lucienne (Zen 2 Mobile)',
    cores: 6,
    threads: 12,
    baseClockGhz: 2.1,
    boostClockGhz: 4.0,
    baseTdpWatts: 15,
    maxTurboWatts: 25,
    singleCoreScoreAtBaseTdp: 70,
    multiCoreScoreAtBaseTdp: 68,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-ryzen-5-3500u',
    vendor: 'AMD',
    name: 'AMD Ryzen 5 3500U (Laptop)',
    architecture: 'Picasso (Zen+ Mobile)',
    cores: 4,
    threads: 8,
    baseClockGhz: 2.1,
    boostClockGhz: 3.7,
    baseTdpWatts: 15,
    maxTurboWatts: 25,
    singleCoreScoreAtBaseTdp: 54,
    multiCoreScoreAtBaseTdp: 46,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-i5-1135g7',
    vendor: 'Intel',
    name: 'Intel Core i5-1135G7 (Laptop)',
    architecture: 'Tiger Lake-U',
    cores: 4,
    threads: 8,
    baseClockGhz: 2.4,
    boostClockGhz: 4.2,
    baseTdpWatts: 15,
    maxTurboWatts: 28,
    singleCoreScoreAtBaseTdp: 74,
    multiCoreScoreAtBaseTdp: 58,
    thermalSensitivity: 'medium',
  },
  {
    id: 'lcpu-ultrabook-u',
    vendor: 'Intel',
    name: 'Intel Core i5-1335U / 15W Ultrabook CPU',
    architecture: 'Raptor Lake-U',
    cores: 10,
    threads: 12,
    baseClockGhz: 1.3,
    boostClockGhz: 4.6,
    baseTdpWatts: 15,
    maxTurboWatts: 55,
    singleCoreScoreAtBaseTdp: 84,
    multiCoreScoreAtBaseTdp: 68,
    thermalSensitivity: 'high',
  },
  ...EXTRA_LAPTOP_CPUS,
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeHardwareQuery(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\((?:tm|r|desktop|laptop|integrated|mobile)\)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsBoundaryToken(haystack: string, token: string): boolean {
  const cleanToken = token.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!cleanToken) return false;
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(cleanToken).replace(/\\ /g, '[\\s-]*')}(?:[^a-z0-9]|$)`, 'i');
  return pattern.test(haystack);
}

function pickBestScoreMatch<T extends { id: string; name: string }>(
  items: T[],
  rawInput: string,
  extractTokens: (item: T) => string[]
): T | null {
  const query = normalizeHardwareQuery(rawInput);
  if (!query) return null;

  let bestItem: T | null = null;
  let bestScore = -1;

  for (const item of items) {
    const normalizedName = normalizeHardwareQuery(item.name);
    if (query === normalizedName) return item;

    const tokens = extractTokens(item);
    for (const token of tokens) {
      if (containsBoundaryToken(query, token)) {
        const specificity = token.length * 10 + (token.split(/\s+/).length * 4);
        if (specificity > bestScore) {
          bestScore = specificity;
          bestItem = item;
        }
      }
    }
  }

  return bestItem;
}

function extractGpuTokens(name: string, id: string): string[] {
  const lower = normalizeHardwareQuery(name);
  const tokens: string[] = [];

  const patterns = [
    /rtx\s*6000\s*ada/i,
    /rtx\s*a\d{4}/i,
    /rtx\s*\d{4}\s*(?:ti\s*super|ti|super|d)?(?:\s*\d+\s*gb)?/i,
    /gtx\s*\d{3,4}\s*(?:ti|super)?(?:\s*\d+\s*gb)?/i,
    /gt\s*\d{3,4}/i,
    /mx\s*\d{3}/i,
    /rx\s*\d{3,4}\s*(?:m\s*xt|xtx|xt|gre|s|m)?(?:\s*\d+\s*gb)?/i,
    /(?:rx\s*)?vega\s*\d{1,2}/i,
    /arc\s*(?:b|a)\d{3}m?/i,
    /arc\s*\d{3}v/i,
    /radeon\s*\d{3}m/i,
    /iris\s*(?:xe\s*graphics\s*\(\d+\s*eu\)|xe|plus)/i,
    /uhd\s*(?:graphics\s*)?\d{3}/i,
    /hd\s*(?:graphics\s*)?\d{3,4}/i,
    /apple\s*m\d+(?:\s*(?:ultra|max|pro))?/i,
    /adreno\s*x\d+/i,
  ];

  for (const pat of patterns) {
    const m = lower.match(pat);
    if (m?.[0]) {
      const cleaned = m[0].replace(/\s+/g, ' ').trim();
      tokens.push(cleaned);
      // Also allow matching without capacity suffix (e.g. "RTX 3060" without "12GB") at slightly lower length
      const withoutGb = cleaned.replace(/\s*\d+\s*gb$/i, '').trim();
      if (withoutGb && withoutGb !== cleaned && !id.endsWith('-8g') && !id.endsWith('-3g') && !id.endsWith('-6g') && !id.endsWith('-16g') && !id.endsWith('-12g')) {
        tokens.push(withoutGb);
      }
    }
  }

  // Generic integrated GPU fallbacks
  if (id === 'igpu-intel-uhd') tokens.push('intel uhd');
  if (id === 'igpu-intel-arc-igpu') tokens.push('intel arc graphics');
  if (id === 'igpu-amd-vega-8') tokens.push('vega 8', 'vega 7', 'picasso', 'raven');
  if (id === 'igpu-apple-m3') tokens.push('apple m3', 'apple m2');
  if (id === 'igpu-intel-iris-xe') tokens.push('iris xe');

  return tokens;
}

function extractCpuTokens(name: string): string[] {
  const lower = normalizeHardwareQuery(name);
  const tokens: string[] = [];

  const patterns = [
    /i[3579][-\s]\d{4,5}[a-z0-9]*/i,
    /ultra\s*\d\s*\d{3}[a-z]*/i,
    /core\s*[3579]\s*\d{3}[a-z]*/i,
    /ryzen\s*ai\s*\d(?:\s*hx)?\s*\d{3}[a-z]*/i,
    /ryzen\s*threadripper(?:\s*pro)?\s*\d{4}[a-z0-9]*/i,
    /ryzen\s*\d\s*\d{4}[a-z0-9]*/i,
    /fx[-\s]\d{4}/i,
    /athlon(?:\s*silver)?\s*\d{4}[a-z]?/i,
    /pentium(?:\s*gold)?\s*[a-z]?\d{4}/i,
    /celeron\s*[a-z]?\d{4}/i,
    /processor\s*n\d{3}/i,
    /\bn\d{3}\b/i,
    /xeon\s*[a-z]\d[-\s]\d{4}[a-z0-9]*/i,
    /apple\s*m\d(?:\s*(?:ultra|max|pro))?/i,
    /snapdragon\s*x\s*(?:elite|plus)/i,
  ];

  for (const pat of patterns) {
    const m = lower.match(pat);
    if (m?.[0]) {
      tokens.push(m[0].replace(/\s+/g, ' ').trim());
    }
  }

  return tokens;
}

/**
 * Matches a raw GPU model/renderer string strictly within the selected GPU class,
 * ranking by token specificity so variants like "RTX 4070 Ti Super" never collide with "RTX 4070".
 */
export function matchGpuBenchmark(
  modelOrRenderer: string | null,
  gpuClass: GpuClass | null
): {
  id: string;
  name: string;
  kind: GpuClass;
  exactMatch: boolean;
  desktop?: DesktopGpuBenchmark;
  laptop?: LaptopGpuBenchmark;
  integrated?: IntegratedGpuBenchmark;
} | null {
  if (!modelOrRenderer) return null;
  const normalized = modelOrRenderer.toLowerCase();

  const effectiveClass: GpuClass =
    gpuClass ??
    (normalized.includes('laptop') || normalized.includes('mobile') || normalized.includes('max-q') || /\bmx\s*\d{3}\b/i.test(normalized)
      ? 'laptop_dedicated'
      : normalized.includes('iris') ||
          normalized.includes('uhd') ||
          normalized.includes('hd graphics') ||
          normalized.includes('vega') ||
          /(610|660|680|740|760|780|880|890)m\b/.test(normalized) ||
          /(130|140)v\b/.test(normalized) ||
          normalized.includes('apple m') ||
          normalized.includes('adreno') ||
          normalized.includes('mesa')
        ? 'integrated'
        : 'desktop_dedicated');

  if (effectiveClass === 'integrated') {
    const igpuMatch = pickBestScoreMatch(INTEGRATED_GPUS, modelOrRenderer, (g) => extractGpuTokens(g.name, g.id));
    if (igpuMatch) {
      return { id: igpuMatch.id, name: igpuMatch.name, kind: 'integrated', exactMatch: true, integrated: igpuMatch };
    }
    if (normalized.includes('radeon graphics')) {
      const fallbackAmd = INTEGRATED_GPUS.find((g) => g.id === 'igpu-amd-vega-8')!;
      return { id: fallbackAmd.id, name: fallbackAmd.name, kind: 'integrated', exactMatch: true, integrated: fallbackAmd };
    }
    return null;
  }

  if (effectiveClass === 'laptop_dedicated') {
    const lgpuMatch = pickBestScoreMatch(LAPTOP_GPUS, modelOrRenderer, (g) => extractGpuTokens(g.name, g.id));
    if (lgpuMatch) {
      return { id: lgpuMatch.id, name: lgpuMatch.name, kind: 'laptop_dedicated', exactMatch: true, laptop: lgpuMatch };
    }
    return null;
  }

  const dgpuMatch = pickBestScoreMatch(DESKTOP_GPUS, modelOrRenderer, (g) => extractGpuTokens(g.name, g.id));
  if (dgpuMatch) {
    return { id: dgpuMatch.id, name: dgpuMatch.name, kind: 'desktop_dedicated', exactMatch: true, desktop: dgpuMatch };
  }
  return null;
}

export function matchCpuBenchmark(
  model: string | null,
  deviceCategory: 'desktop' | 'laptop' | null
): {
  id: string;
  name: string;
  exactMatch: boolean;
  desktop?: DesktopCpuBenchmark;
  laptop?: LaptopCpuBenchmark;
} | null {
  if (!model) return null;
  const normalized = model.toLowerCase();

  const looksMobile =
    /\b\d{4,5}(h|hx|hs|u|p|v|hk|g\d)\b/i.test(normalized) ||
    /\bryzen\s*ai\b/i.test(normalized) ||
    /\bsnapdragon\b/i.test(normalized) ||
    /\bcore\s*(?:ultra\s*\d\s*\d{3}[huv]|(?:5|7)\s*\d{3}u)\b/i.test(normalized) ||
    /\bn100\b|\bn4500\b/i.test(normalized);

  const searchLaptopFirst = deviceCategory === 'laptop' || looksMobile;

  if (searchLaptopFirst) {
    const lapMatch = pickBestScoreMatch(LAPTOP_CPUS, model, (c) => extractCpuTokens(c.name));
    if (lapMatch) {
      return { id: lapMatch.id, name: lapMatch.name, exactMatch: true, laptop: lapMatch };
    }
    const deskFallback = pickBestScoreMatch(DESKTOP_CPUS, model, (c) => extractCpuTokens(c.name));
    if (deskFallback) {
      return { id: deskFallback.id, name: deskFallback.name, exactMatch: true, desktop: deskFallback };
    }
    return null;
  }

  const deskMatch = pickBestScoreMatch(DESKTOP_CPUS, model, (c) => extractCpuTokens(c.name));
  if (deskMatch) {
    return { id: deskMatch.id, name: deskMatch.name, exactMatch: true, desktop: deskMatch };
  }
  const lapFallback = pickBestScoreMatch(LAPTOP_CPUS, model, (c) => extractCpuTokens(c.name));
  if (lapFallback) {
    return { id: lapFallback.id, name: lapFallback.name, exactMatch: true, laptop: lapFallback };
  }

  return null;
}
