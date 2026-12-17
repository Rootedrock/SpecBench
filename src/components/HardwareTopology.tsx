import React from 'react';
import type { OptimizationResult, SystemProfile } from '../types/smartspec';
import type { NavSection } from './CommandDeck';

interface HardwareTopologyProps {
  system: SystemProfile;
  result: OptimizationResult;
  onNavigate: (section: NavSection) => void;
}

function scoreColor(score: number): { stroke: string; fill: string; text: string; badge: string } {
  if (score >= 75) {
    return { stroke: '#10b981', fill: 'rgba(16, 185, 129, 0.10)', text: '#6ee7b7', badge: 'OPTIMAL' };
  }
  if (score >= 52) {
    return { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.10)', text: '#fcd34d', badge: 'TIGHT' };
  }
  return { stroke: '#f43f5e', fill: 'rgba(244, 63, 94, 0.12)', text: '#fda4af', badge: 'LIMIT' };
}

export const HardwareTopology: React.FC<HardwareTopologyProps> = ({
  system,
  result,
  onNavigate,
}) => {
  const isLaptop = result.deviceCategoryUsed === 'laptop';
  const scores = result.bottleneck.componentScores;

  const cpuTone = scoreColor(scores.cpu);
  const gpuTone = scoreColor(scores.gpu);
  const ramTone = scoreColor(scores.ram);
  const vramTone = scoreColor(scores.vram);
  const storageTone = scoreColor(scores.storage);
  const thermalTone = scoreColor(scores.thermal);
  const powerTone = scoreColor(scores.power);

  return (
    <div className="workbench-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="text-[11px] mono-telemetry uppercase tracking-widest text-emerald-400">
            Live Silicon Topology Schematic • {isLaptop ? 'Mobile Chassis Architecture' : 'ATX Desktop Bus Architecture'}
          </div>
          <h3 className="text-base font-bold text-white mt-0.5">
            {isLaptop
              ? 'Laptop Thermal-Power & Hybrid Display Signal Path'
              : 'Desktop PCIe, Memory & Power Delivery Signal Path'}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] mono-telemetry">
          <span className="flex items-center gap-1.5 text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Clear (&ge;75)
          </span>
          <span className="flex items-center gap-1.5 text-amber-300">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Tight (52–74)
          </span>
          <span className="flex items-center gap-1.5 text-rose-300">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Bottleneck (&lt;52)
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox="0 0 960 320" className="w-full min-w-[680px] h-auto select-none">
          <defs>
            <marker id="arrow-emerald" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981" />
            </marker>
            <marker id="arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
            </marker>
          </defs>

          {/* Outer Chassis Frame */}
          <rect
            x="10"
            y="10"
            width="940"
            height="300"
            rx="14"
            fill="rgba(7, 10, 16, 0.75)"
            stroke="rgba(71, 85, 105, 0.45)"
            strokeDasharray="6 4"
          />
          <text x="26" y="32" fill="#64748b" fontSize="10" className="mono-telemetry">
            {isLaptop
              ? `CHASSIS: ${system.deviceModel || 'PORTABLE NOTEBOOK'} | COOLING: ${system.laptop.coolingTier.toUpperCase()}`
              : `CHASSIS: ${system.deviceModel || 'DESKTOP ATX'} | AIRFLOW: ${system.desktop.caseAirflow.toUpperCase()}`}
          </text>

          {/* Signal Traces */}
          {/* Power -> CPU & GPU */}
          <path d="M 195 95 L 270 95" stroke={powerTone.stroke} strokeWidth="2" className="trace-flow" markerEnd="url(#arrow-amber)" />
          <path d="M 195 115 L 235 115 L 235 215 L 270 215" stroke={powerTone.stroke} strokeWidth="2" fill="none" className="trace-flow" markerEnd="url(#arrow-amber)" />

          {/* CPU <-> RAM */}
          <path d="M 480 85 L 540 85" stroke={ramTone.stroke} strokeWidth="2" className="trace-flow" markerEnd="url(#arrow-emerald)" />
          {/* CPU -> Storage */}
          <path d="M 375 140 L 375 168 L 540 168" stroke={storageTone.stroke} strokeWidth="1.8" fill="none" strokeDasharray="4 3" />
          {/* CPU -> GPU (PCIe) */}
          <path d="M 340 140 L 340 175" stroke={gpuTone.stroke} strokeWidth="2.5" markerEnd="url(#arrow-emerald)" />
          {/* GPU -> Display / MUX */}
          <path d="M 480 225 L 720 225" stroke={gpuTone.stroke} strokeWidth="2.5" className="trace-flow" markerEnd="url(#arrow-emerald)" />
          {/* Thermal Node linkage */}
          <path d="M 620 245 L 620 270 L 480 270" stroke={thermalTone.stroke} strokeWidth="1.5" fill="none" strokeDasharray="3 3" />

          {/* NODE 1: Power Supply / AC & Battery */}
          <g onClick={() => onNavigate('hardware')} className="cursor-pointer">
            <rect x="28" y="55" width="167" height="90" rx="10" fill={powerTone.fill} stroke={powerTone.stroke} strokeWidth="1.5" />
            <text x="40" y="75" fill={powerTone.text} fontSize="10" fontWeight="700" className="mono-telemetry">
              {isLaptop ? 'POWER / BATTERY' : 'ATX PSU RAIL'}
            </text>
            <text x="40" y="95" fill="#f8fafc" fontSize="12" fontWeight="700">
              {isLaptop
                ? system.laptop.acAdapterConnected === false
                  ? `Battery (${system.laptop.batteryPercent ?? '?'}%)`
                  : system.laptop.acAdapterConnected === true
                    ? `AC Plugged (${system.laptop.batteryPercent ?? 100}%)`
                    : 'AC Status Unknown'
                : system.desktop.psuWattage
                  ? `${system.desktop.psuWattage}W PSU`
                  : 'PSU Unknown'}
            </text>
            <text x="40" y="115" fill="#94a3b8" fontSize="10">
              {isLaptop ? `Mode: ${system.laptop.powerMode}` : `OC: ${system.desktop.overclockingEnabled ? 'Enabled' : 'Stock'}`}
            </text>
            <text x="40" y="133" fill={powerTone.text} fontSize="10" className="mono-telemetry">
              HEADROOM {scores.power}/100
            </text>
          </g>

          {/* NODE 2: Thermal Envelope */}
          <g onClick={() => onNavigate('hardware')} className="cursor-pointer">
            <rect x="28" y="175" width="167" height="105" rx="10" fill={thermalTone.fill} stroke={thermalTone.stroke} strokeWidth="1.5" />
            <text x="40" y="195" fill={thermalTone.text} fontSize="10" fontWeight="700" className="mono-telemetry">
              THERMAL ENVELOPE
            </text>
            <text x="40" y="215" fill="#f8fafc" fontSize="12" fontWeight="700">
              {isLaptop
                ? system.laptop.thermalThrottling === 'none'
                  ? 'No Throttling'
                  : `Throttle: ${system.laptop.thermalThrottling}`
                : `Cooler: ${system.desktop.cpuCoolerType.replace('_', ' ')}`}
            </text>
            <text x="40" y="235" fill="#94a3b8" fontSize="10">
              CPU: {isLaptop ? (system.laptop.cpuTempC ?? '?') : (system.desktop.cpuTempC ?? '?')}°C | GPU:{' '}
              {isLaptop ? (system.laptop.gpuTempC ?? '?') : (system.desktop.gpuTempC ?? '?')}°C
            </text>
            <text x="40" y="262" fill={thermalTone.text} fontSize="10" className="mono-telemetry">
              MARGIN {scores.thermal}/100 [{thermalTone.badge}]
            </text>
          </g>

          {/* NODE 3: CPU */}
          <g onClick={() => onNavigate('hardware')} className="cursor-pointer">
            <rect x="270" y="45" width="210" height="95" rx="10" fill={cpuTone.fill} stroke={cpuTone.stroke} strokeWidth="1.5" />
            <text x="284" y="65" fill={cpuTone.text} fontSize="10" fontWeight="700" className="mono-telemetry">
              PROCESSOR [{system.provenance.cpu.toUpperCase()}]
            </text>
            <text x="284" y="85" fill="#f8fafc" fontSize="12" fontWeight="700">
              {(system.cpu.model || 'CPU Unknown').slice(0, 26)}
            </text>
            <text x="284" y="104" fill="#94a3b8" fontSize="10">
              {system.cpu.cores ?? '?'}C / {system.cpu.threads ?? '?'}T {system.cpu.maxClockGhz ? `@ ${system.cpu.maxClockGhz} GHz` : ''}
            </text>
            <text x="284" y="125" fill={cpuTone.text} fontSize="10" className="mono-telemetry">
              HEADROOM {scores.cpu}/100 [{cpuTone.badge}]
            </text>
          </g>

          {/* NODE 4: GPU */}
          <g onClick={() => onNavigate('hardware')} className="cursor-pointer">
            <rect x="270" y="175" width="210" height="105" rx="10" fill={gpuTone.fill} stroke={gpuTone.stroke} strokeWidth="1.8" />
            <text x="284" y="195" fill={gpuTone.text} fontSize="10" fontWeight="700" className="mono-telemetry">
              {result.gpuClassUsed.replace('_', ' ').toUpperCase()}
            </text>
            <text x="284" y="215" fill="#f8fafc" fontSize="12" fontWeight="700">
              {(system.gpu.model || 'GPU Unknown').slice(0, 26)}
            </text>
            <text x="284" y="234" fill="#94a3b8" fontSize="10">
              VRAM: {system.gpu.vramGb !== null ? `${system.gpu.vramGb} GB` : 'Unknown'}
              {isLaptop && result.gpuClassUsed === 'laptop_dedicated'
                ? ` • TGP: ${system.laptop.gpuTgpWatts ? `${system.laptop.gpuTgpWatts}W` : 'Unknown'}`
                : ''}
            </text>
            <text x="284" y="262" fill={vramTone.text} fontSize="10" className="mono-telemetry">
              GPU {scores.gpu}/100 • VRAM {scores.vram}/100
            </text>
          </g>

          {/* NODE 5: RAM */}
          <g onClick={() => onNavigate('hardware')} className="cursor-pointer">
            <rect x="540" y="45" width="175" height="82" rx="10" fill={ramTone.fill} stroke={ramTone.stroke} strokeWidth="1.5" />
            <text x="554" y="65" fill={ramTone.text} fontSize="10" fontWeight="700" className="mono-telemetry">
              MEMORY BUS
            </text>
            <text x="554" y="84" fill="#f8fafc" fontSize="12" fontWeight="700">
              {system.ram.totalGb !== null ? `${system.ram.totalGb} GB ${system.ram.type ?? 'RAM'}` : 'RAM Unknown'}
            </text>
            <text x="554" y="102" fill="#94a3b8" fontSize="10">
              {system.ram.channelConfig.toUpperCase()} CH {system.ram.browserCapped ? '(Capped)' : ''}
            </text>
            <text x="554" y="118" fill={ramTone.text} fontSize="10" className="mono-telemetry">
              HEADROOM {scores.ram}/100
            </text>
          </g>

          {/* NODE 6: Storage */}
          <g onClick={() => onNavigate('hardware')} className="cursor-pointer">
            <rect x="540" y="138" width="175" height="70" rx="10" fill={storageTone.fill} stroke={storageTone.stroke} strokeWidth="1.5" />
            <text x="554" y="156" fill={storageTone.text} fontSize="10" fontWeight="700" className="mono-telemetry">
              STORAGE I/O
            </text>
            <text x="554" y="174" fill="#f8fafc" fontSize="12" fontWeight="700">
              {system.storage.type !== 'unknown' ? system.storage.type : 'Drive Type Unknown'}
            </text>
            <text x="554" y="194" fill={storageTone.text} fontSize="10" className="mono-telemetry">
              {system.storage.availableGb !== null ? `${system.storage.availableGb} GB Free • ` : ''}
              {scores.storage}/100
            </text>
          </g>

          {/* NODE 7: Display / MUX Path */}
          <g onClick={() => onNavigate('settings')} className="cursor-pointer">
            <rect x="740" y="55" width="190" height="225" rx="10" fill="rgba(15, 23, 42, 0.85)" stroke="#38bdf8" strokeWidth="1.5" />
            <text x="754" y="77" fill="#38bdf8" fontSize="10" fontWeight="700" className="mono-telemetry">
              {isLaptop ? 'DISPLAY / MUX ROUTE' : 'TARGET OUTPUT'}
            </text>
            <text x="754" y="102" fill="#f8fafc" fontSize="15" fontWeight="800">
              {system.display.widthPx && system.display.heightPx
                ? `${system.display.widthPx}×${system.display.heightPx}`
                : 'Resolution Unk.'}
            </text>
            <text x="754" y="122" fill="#94a3b8" fontSize="11">
              Refresh: {system.display.refreshRateHz ? `${system.display.refreshRateHz} Hz` : 'Unknown'}
            </text>
            {isLaptop && (
              <text x="754" y="142" fill="#cbd5e1" fontSize="10">
                Route: {system.laptop.hybridGraphics.replace('_', ' ')}
              </text>
            )}
            <line x1="754" y1="162" x2="916" y2="162" stroke="#1e293b" />
            <text x="754" y="184" fill="#94a3b8" fontSize="10" className="mono-telemetry">
              MODELED OUTPUT
            </text>
            <text x="754" y="210" fill="#10b981" fontSize="20" fontWeight="800" className="mono-telemetry">
              {result.prediction.workloadKind === 'game'
                ? `${result.prediction.estimatedFpsMin}–${result.prediction.estimatedFpsMax} FPS`
                : `${result.prediction.estimatedRenderIndex}/100`}
            </text>
            <text x="754" y="232" fill="#f59e0b" fontSize="10" fontWeight="600">
              Bottleneck: {result.bottleneck.primaryBottleneck}
            </text>
            <text x="754" y="260" fill="#64748b" fontSize="10">
              Click any node to configure →
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
};
