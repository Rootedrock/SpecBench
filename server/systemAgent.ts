import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { promisify } from 'node:util';
import { matchCpuBenchmark, matchGpuBenchmark } from '../src/data/benchmarks.js';
import type { DeviceCategory, GpuClass, SystemProfile } from '../src/types/smartspec.js';

const execFileAsync = promisify(execFile);

async function safeExec(cmd: string, args: string[], timeoutMs = 2500): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout: timeoutMs });
    return stdout?.trim() || null;
  } catch {
    return null;
  }
}

function safeReadFile(filePath: string): string | null {
  try {
    if (!existsSync(filePath)) return null;
    return readFileSync(filePath, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

export async function collectLocalSystemSpecs(): Promise<{
  profile: SystemProfile;
  agentNotes: string[];
}> {
  const platform = os.platform();
  const cpus = os.cpus();
  const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const availableRamGb = Number((os.freemem() / 1024 ** 3).toFixed(1));
  const utilizationPercent = Math.round(((totalRamGb - availableRamGb) / Math.max(0.1, totalRamGb)) * 100);
  const agentNotes: string[] = [];

  let cpuModel: string | null = cpus[0]?.model?.trim() || null;
  let cpuManufacturer: string | null = null;
  if (cpuModel) {
    if (/intel/i.test(cpuModel)) cpuManufacturer = 'Intel';
    else if (/amd|ryzen|epyc|athlon/i.test(cpuModel)) cpuManufacturer = 'AMD';
    else if (/apple/i.test(cpuModel)) cpuManufacturer = 'Apple';
  }

  const threads = cpus.length || null;
  let cores: number | null = null;
  let baseClockGhz: number | null = cpus[0]?.speed ? Number((cpus[0].speed / 1000).toFixed(2)) : null;
  let maxClockGhz: number | null = null;

  let deviceManufacturer: string | null = null;
  let deviceModel: string | null = null;
  let deviceCategory: DeviceCategory | null = null;

  let gpuModel: string | null = null;
  let gpuManufacturer: string | null = null;
  let gpuVramGb: number | null = null;
  let gpuTempC: number | null = null;
  let gpuTgpWatts: number | null = null;
  let cpuTempC: number | null = null;

  let batteryPercent: number | null = null;
  let acAdapterConnected: boolean | null = null;
  let batteryCapacityWh: number | null = null;

  let storageType: 'NVMe SSD' | 'SATA SSD' | 'HDD' | 'unknown' = 'unknown';
  let storageTotalGb: number | null = null;
  let storageAvailableGb: number | null = null;

  let osVersion: string | null = os.release();
  let osName: string | null =
    platform === 'linux' ? 'Linux' : platform === 'win32' ? 'Windows' : platform === 'darwin' ? 'macOS' : platform;

  if (platform === 'linux') {
    const osRelease = safeReadFile('/etc/os-release');
    const prettyName = osRelease?.match(/PRETTY_NAME="([^"]+)"/)?.[1];
    if (prettyName) osName = prettyName;

    deviceManufacturer = safeReadFile('/sys/devices/virtual/dmi/id/sys_vendor');
    deviceModel = safeReadFile('/sys/devices/virtual/dmi/id/product_name');
    const chassisType = safeReadFile('/sys/devices/virtual/dmi/id/chassis_type');
    // SMBIOS chassis types: 8,9,10,14,31,32 = Portable/Laptop/Notebook/Convertible; 3,4,5,6,7,15 = Desktop/Tower
    if (chassisType) {
      const code = parseInt(chassisType, 10);
      if ([8, 9, 10, 11, 14, 30, 31, 32].includes(code)) deviceCategory = 'laptop';
      else if ([3, 4, 5, 6, 7, 13, 15, 16].includes(code)) deviceCategory = 'desktop';
    }

    // lscpu for physical cores & max MHz
    const lscpuOut = await safeExec('lscpu', []);
    if (lscpuOut) {
      const coresPerSocket = parseInt(lscpuOut.match(/Core\(s\) per socket:\s*(\d+)/i)?.[1] || '0', 10);
      const sockets = parseInt(lscpuOut.match(/Socket\(s\):\s*(\d+)/i)?.[1] || '1', 10);
      if (coresPerSocket > 0) cores = coresPerSocket * Math.max(1, sockets);
      const maxMhz = parseFloat(lscpuOut.match(/CPU max MHz:\s*([\d.]+)/i)?.[1] || '0');
      if (maxMhz > 0) maxClockGhz = Number((maxMhz / 1000).toFixed(2));
      const minMhz = parseFloat(lscpuOut.match(/CPU min MHz:\s*([\d.]+)/i)?.[1] || '0');
      if (!baseClockGhz && minMhz > 0) baseClockGhz = Number((minMhz / 1000).toFixed(2));
    }

    // Battery & AC check
    try {
      const psDir = '/sys/class/power_supply';
      if (existsSync(psDir)) {
        const entries = readdirSync(psDir);
        const bat = entries.find((e) => e.startsWith('BAT'));
        if (bat) {
          deviceCategory = 'laptop';
          const cap = safeReadFile(`${psDir}/${bat}/capacity`);
          if (cap) batteryPercent = parseInt(cap, 10);
          const energyFull = safeReadFile(`${psDir}/${bat}/energy_full`);
          if (energyFull) batteryCapacityWh = Number((parseInt(energyFull, 10) / 1_000_000).toFixed(1));
        }
        const ac = entries.find((e) => e.startsWith('AC') || e.startsWith('ADP'));
        if (ac) {
          const online = safeReadFile(`${psDir}/${ac}/online`);
          if (online === '1') acAdapterConnected = true;
          else if (online === '0') acAdapterConnected = false;
        }
      }
    } catch {
      // ignore
    }

    // Thermal sensors
    try {
      const thermalDir = '/sys/class/thermal';
      if (existsSync(thermalDir)) {
        const zones = readdirSync(thermalDir).filter((z) => z.startsWith('thermal_zone'));
        for (const z of zones) {
          const type = safeReadFile(`${thermalDir}/${z}/type`)?.toLowerCase() || '';
          const tempStr = safeReadFile(`${thermalDir}/${z}/temp`);
          if (tempStr && (type.includes('x86_pkg') || type.includes('cpu') || type.includes('tctl') || type.includes('acpitz'))) {
            const c = Math.round(parseInt(tempStr, 10) / 1000);
            if (c > 10 && c < 120) {
              cpuTempC = c;
              break;
            }
          }
        }
      }
    } catch {
      // ignore
    }

    // NVIDIA SMI if present
    const nvidiaOut = await safeExec('nvidia-smi', [
      '--query-gpu=name,memory.total,temperature.gpu,power.limit',
      '--format=csv,noheader,nounits',
    ]);
    if (nvidiaOut) {
      const [name, memMb, temp, powerLimit] = nvidiaOut.split('\n')[0].split(',').map((s) => s.trim());
      if (name) {
        gpuModel = name;
        gpuManufacturer = 'NVIDIA';
      }
      if (memMb && !Number.isNaN(Number(memMb))) {
        gpuVramGb = Math.round(Number(memMb) / 1024);
      }
      if (temp && !Number.isNaN(Number(temp))) {
        gpuTempC = Math.round(Number(temp));
      }
      if (powerLimit && !Number.isNaN(Number(powerLimit))) {
        gpuTgpWatts = Math.round(Number(powerLimit));
      }
    } else {
      // Fallback to lspci VGA controller
      const lspciOut = await safeExec('lspci', []);
      if (lspciOut) {
        const vgaLines = lspciOut
          .split('\n')
          .filter((l) => /VGA compatible controller|3D controller|Display controller/i.test(l));
        const discrete = vgaLines.find((l) => /NVIDIA|AMD\/ATI.*Radeon RX/i.test(l)) || vgaLines[0];
        if (discrete) {
          const parsed = discrete.split(':').slice(2).join(':').trim();
          gpuModel = parsed || discrete;
          if (/nvidia/i.test(gpuModel)) gpuManufacturer = 'NVIDIA';
          else if (/amd|ati|radeon/i.test(gpuModel)) gpuManufacturer = 'AMD';
          else if (/intel/i.test(gpuModel)) gpuManufacturer = 'Intel';
        }
      }
    }

    // Storage via lsblk & df
    const lsblkOut = await safeExec('lsblk', ['-d', '-o', 'NAME,ROTA,TRAN,SIZE', '-n']);
    if (lsblkOut) {
      const lines = lsblkOut.split('\n').filter((l) => l.trim() && !l.startsWith('loop'));
      if (lines.some((l) => /nvme/i.test(l))) storageType = 'NVMe SSD';
      else if (lines.some((l) => /\s0\s/.test(l))) storageType = 'SATA SSD';
      else if (lines.some((l) => /\s1\s/.test(l))) storageType = 'HDD';
    }
    const dfOut = await safeExec('df', ['-BG', '--output=size,avail', '/']);
    if (dfOut) {
      const lastLine = dfOut.split('\n').pop()?.trim();
      const nums = lastLine?.match(/(\d+)G\s+(\d+)G/);
      if (nums) {
        storageTotalGb = parseInt(nums[1], 10);
        storageAvailableGb = parseInt(nums[2], 10);
      }
    }
  } else if (platform === 'win32') {
    const psCmd = await safeExec('powershell', [
      '-NoProfile',
      '-Command',
      'Get-CimInstance Win32_VideoController | Select-Object -First 1 Name,AdapterRAM | ConvertTo-Json',
    ]);
    if (psCmd) {
      try {
        const parsed = JSON.parse(psCmd);
        if (parsed.Name) gpuModel = parsed.Name;
        if (parsed.AdapterRAM) gpuVramGb = Math.round(Number(parsed.AdapterRAM) / 1024 ** 3);
      } catch {
        // ignore
      }
    }
  } else if (platform === 'darwin') {
    const model = await safeExec('sysctl', ['-n', 'hw.model']);
    if (model) {
      deviceManufacturer = 'Apple';
      deviceModel = model;
      deviceCategory = /Book/i.test(model) ? 'laptop' : 'desktop';
    }
  }

  let gpuClass: GpuClass | null = null;
  if (gpuModel) {
    const lower = gpuModel.toLowerCase();
    if (lower.includes('iris') || lower.includes('uhd') || lower.includes('vega') || lower.includes('780m') || lower.includes('apple')) {
      gpuClass = 'integrated';
    } else if (deviceCategory === 'laptop' || lower.includes('laptop') || lower.includes('mobile')) {
      gpuClass = 'laptop_dedicated';
    } else if (deviceCategory === 'desktop') {
      gpuClass = 'desktop_dedicated';
    }
  }

  const matchedGpu = matchGpuBenchmark(gpuModel, gpuClass);
  const matchedCpu = matchCpuBenchmark(cpuModel, deviceCategory);

  agentNotes.push(`Local System Agent scanned ${osName} (${os.arch()}) on host "${os.hostname()}".`);
  if (!gpuModel) agentNotes.push('No discrete/OpenGL GPU string exposed via OS CLI; confirm GPU manually if needed.');
  if (deviceCategory === null) agentNotes.push('Chassis type could not be verified automatically; confirm Desktop PC vs Laptop.');

  const profile: SystemProfile = {
    id: 'local-agent-scan',
    name: `${deviceModel || os.hostname()} (Local Agent)`,
    deviceCategory,
    osName,
    osVersion,
    deviceManufacturer,
    deviceModel,
    cpu: {
      manufacturer: cpuManufacturer,
      model: cpuModel,
      cores,
      threads,
      baseClockGhz,
      maxClockGhz,
      architecture: os.arch(),
      tdpWatts: matchedCpu?.desktop?.tdpWatts ?? matchedCpu?.laptop?.baseTdpWatts ?? null,
      benchmarkId: matchedCpu?.id ?? null,
    },
    gpu: {
      manufacturer: gpuManufacturer,
      model: gpuModel,
      gpuClass: matchedGpu?.kind ?? gpuClass,
      vramGb: gpuVramGb ?? matchedGpu?.desktop?.vramGb ?? matchedGpu?.laptop?.vramGb ?? null,
      graphicsApis: platform === 'linux' ? ['Vulkan', 'OpenGL'] : platform === 'win32' ? ['DirectX 12', 'Vulkan'] : ['Metal'],
      rawRendererString: gpuModel,
      benchmarkId: matchedGpu?.id ?? null,
      supportsDlss: gpuManufacturer === 'NVIDIA' && /rtx/i.test(gpuModel || ''),
      supportsFsr: true,
      supportsXess: gpuManufacturer !== 'Apple',
      supportsRayTracing: /rtx|rx 6\d00|rx 7\d00|arc/i.test(gpuModel || ''),
      supportsCuda: gpuManufacturer === 'NVIDIA',
    },
    ram: {
      totalGb: totalRamGb,
      availableGb: availableRamGb,
      utilizationPercent,
      type: null,
      speedMhz: null,
      channelConfig: 'unknown',
      browserCapped: false,
    },
    storage: {
      type: storageType,
      availableGb: storageAvailableGb,
      totalGb: storageTotalGb,
      isBrowserQuotaOnly: false,
    },
    display: {
      widthPx: null,
      heightPx: null,
      refreshRateHz: null,
      refreshRateEstimated: false,
      scaleFactor: null,
    },
    desktop: {
      cpuCoolerType: 'unknown',
      gpuCoolingType: 'unknown',
      caseAirflow: 'unknown',
      psuWattage: null,
      ambientTempC: null,
      cpuTempC: deviceCategory === 'desktop' ? cpuTempC : null,
      gpuTempC: deviceCategory === 'desktop' ? gpuTempC : null,
      overclockingEnabled: false,
    },
    laptop: {
      manufacturer: deviceCategory === 'laptop' ? deviceManufacturer : null,
      model: deviceCategory === 'laptop' ? deviceModel : null,
      gpuTgpWatts: deviceCategory === 'laptop' ? gpuTgpWatts : null,
      dynamicBoostSupported: null,
      dynamicBoostWatts: null,
      hybridGraphics: 'unknown',
      coolingTier: 'unknown',
      thermalThrottling: 'unknown',
      batteryCapacityWh,
      batteryPercent,
      acAdapterConnected,
      powerMode: 'unknown',
      cpuPowerLimitWatts: null,
      cpuTempC: deviceCategory === 'laptop' ? cpuTempC : null,
      gpuTempC: deviceCategory === 'laptop' ? gpuTempC : null,
    },
    provenance: {
      cpu: cpuModel ? 'local_agent' : 'unknown',
      gpu: gpuModel ? 'local_agent' : 'unknown',
      ram: 'local_agent',
      storage: storageType !== 'unknown' || storageTotalGb !== null ? 'local_agent' : 'unknown',
      display: 'unknown',
      powerThermal: batteryPercent !== null || cpuTempC !== null || gpuTempC !== null ? 'local_agent' : 'unknown',
    },
    lastScannedAt: new Date().toISOString(),
  };

  return { profile, agentNotes };
}
