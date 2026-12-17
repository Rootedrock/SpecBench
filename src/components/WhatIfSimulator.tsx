import React, { useMemo, useState } from 'react';
import { RotateCcw, SlidersHorizontal, Zap } from 'lucide-react';
import { runOptimizationAnalysis } from '../engine/recommendationEngine';
import type { ApplicationEntry, OptimizationProfileId, OptimizationResult, SystemProfile } from '../types/smartspec';

interface WhatIfSimulatorProps {
  system: SystemProfile;
  selectedApp: ApplicationEntry;
  profileId: OptimizationProfileId;
  baselineResult: OptimizationResult;
}

export const WhatIfSimulator: React.FC<WhatIfSimulatorProps> = ({
  system,
  selectedApp,
  profileId,
  baselineResult,
}) => {
  const isLaptop = baselineResult.deviceCategoryUsed === 'laptop';

  const [simTgp, setSimTgp] = useState<number>(system.laptop.gpuTgpWatts ?? 90);
  const [simAc, setSimAc] = useState<boolean>(system.laptop.acAdapterConnected !== false);
  const [simMux, setSimMux] = useState<'mux_dedicated' | 'optimus_hybrid'>(
    system.laptop.hybridGraphics === 'mux_dedicated' ? 'mux_dedicated' : 'optimus_hybrid'
  );
  const [simThrottle, setSimThrottle] = useState<'none' | 'moderate' | 'severe'>(
    system.laptop.thermalThrottling === 'unknown' ? 'none' : system.laptop.thermalThrottling
  );

  const [simResHeight, setSimResHeight] = useState<number>(system.display.heightPx ?? 1080);
  const [simRamChannel, setSimRamChannel] = useState<'single' | 'dual'>(
    system.ram.channelConfig === 'single' ? 'single' : 'dual'
  );
  const [simCooler, setSimCooler] = useState<'stock' | 'air_tower' | 'aio_liquid'>(
    system.desktop.cpuCoolerType === 'stock'
      ? 'stock'
      : system.desktop.cpuCoolerType === 'aio_liquid'
        ? 'aio_liquid'
        : 'air_tower'
  );

  const simulatedResult = useMemo(() => {
    const cloned: SystemProfile = {
      ...system,
      ram: {
        ...system.ram,
        channelConfig: simRamChannel,
      },
      display: {
        ...system.display,
        widthPx: simResHeight === 2160 ? 3840 : simResHeight === 1440 ? 2560 : 1920,
        heightPx: simResHeight,
      },
      laptop: {
        ...system.laptop,
        gpuTgpWatts: isLaptop && system.gpu.gpuClass === 'laptop_dedicated' ? simTgp : system.laptop.gpuTgpWatts,
        acAdapterConnected: simAc,
        hybridGraphics: system.gpu.gpuClass === 'integrated' ? 'igpu_only' : simMux,
        thermalThrottling: simThrottle,
      },
      desktop: {
        ...system.desktop,
        cpuCoolerType: simCooler,
      },
    };
    return runOptimizationAnalysis(cloned, selectedApp, profileId);
  }, [system, selectedApp, profileId, isLaptop, simTgp, simAc, simMux, simThrottle, simResHeight, simRamChannel, simCooler]);

  const baseVal =
    baselineResult.prediction.workloadKind === 'game'
      ? baselineResult.prediction.estimatedFpsAvg ?? 0
      : baselineResult.prediction.estimatedRenderIndex ?? 0;
  const simVal =
    simulatedResult.prediction.workloadKind === 'game'
      ? simulatedResult.prediction.estimatedFpsAvg ?? 0
      : simulatedResult.prediction.estimatedRenderIndex ?? 0;
  const delta = simVal - baseVal;

  const handleReset = () => {
    setSimTgp(system.laptop.gpuTgpWatts ?? 90);
    setSimAc(system.laptop.acAdapterConnected !== false);
    setSimMux(system.laptop.hybridGraphics === 'mux_dedicated' ? 'mux_dedicated' : 'optimus_hybrid');
    setSimThrottle(system.laptop.thermalThrottling === 'unknown' ? 'none' : system.laptop.thermalThrottling);
    setSimResHeight(system.display.heightPx ?? 1080);
    setSimRamChannel(system.ram.channelConfig === 'single' ? 'single' : 'dual');
    setSimCooler(
      system.desktop.cpuCoolerType === 'stock'
        ? 'stock'
        : system.desktop.cpuCoolerType === 'aio_liquid'
          ? 'aio_liquid'
          : 'air_tower'
    );
  };

  return (
    <div className="workbench-panel-amber rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[11px] mono-telemetry uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Interactive Silicon What-If Simulator
          </div>
          <h3 className="text-base font-bold text-white mt-0.5">
            Test {isLaptop ? 'TGP, Battery, MUX & Thermal' : 'Resolution, RAM Channel & Cooling'} Impact Live
          </h3>
        </div>
        <button
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs cursor-pointer self-start"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset to Actual Specs
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Controls */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          {isLaptop ? (
            <>
              {system.gpu.gpuClass === 'laptop_dedicated' && (
                <label className="block space-y-1.5 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <div className="flex justify-between">
                    <span className="text-slate-300 font-medium">Simulated GPU TGP</span>
                    <span className="mono-telemetry font-bold text-amber-300">{simTgp} W</span>
                  </div>
                  <input
                    type="range"
                    min={35}
                    max={175}
                    step={5}
                    value={simTgp}
                    onChange={(e) => setSimTgp(Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>35W Thin-Light</span>
                    <span>105W Mainstream</span>
                    <span>175W Flagship</span>
                  </div>
                </label>
              )}

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                <span className="text-slate-300 font-medium block">Power Source & Thermal State</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSimAc(true)}
                    className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      simAc ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    AC Plugged
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimAc(false)}
                    className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      !simAc ? 'bg-rose-500/20 text-rose-300 border-rose-500/50' : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    On Battery
                  </button>
                </div>
                <select
                  value={simThrottle}
                  onChange={(e) => setSimThrottle(e.target.value as 'none' | 'moderate' | 'severe')}
                  className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-200"
                >
                  <option value="none">Cooling: Clean / No Throttling</option>
                  <option value="moderate">Cooling: Moderate Heat Soak (-16%)</option>
                  <option value="severe">Cooling: Severe Dust / Choked Vents (-34%)</option>
                </select>
              </div>

              {system.gpu.gpuClass !== 'integrated' && (
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                  <span className="text-slate-300 font-medium block">Display Routing (MUX vs Optimus)</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSimMux('mux_dedicated')}
                      className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        simMux === 'mux_dedicated'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                          : 'bg-slate-900 text-slate-400 border-slate-800'
                      }`}
                    >
                      Direct MUX
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimMux('optimus_hybrid')}
                      className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        simMux === 'optimus_hybrid'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                          : 'bg-slate-900 text-slate-400 border-slate-800'
                      }`}
                    >
                      Hybrid Optimus
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
              <span className="text-slate-300 font-medium block">CPU Cooler & Airflow Tier</span>
              <select
                value={simCooler}
                onChange={(e) => setSimCooler(e.target.value as 'stock' | 'air_tower' | 'aio_liquid')}
                className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-200"
              >
                <option value="stock">Stock Cooler (-8% Thermal Headroom)</option>
                <option value="air_tower">Tower Air Cooler (Standard)</option>
                <option value="aio_liquid">AIO Liquid Cooler (+2% Sustained)</option>
              </select>
            </div>
          )}

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
            <span className="text-slate-300 font-medium block">Target Resolution & Memory Bus</span>
            <div className="flex gap-2">
              {[
                [1080, '1080p'],
                [1440, '1440p'],
                [2160, '4K'],
              ].map(([h, lbl]) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setSimResHeight(Number(h))}
                  className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    simResHeight === h
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSimRamChannel('dual')}
                className={`flex-1 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  simRamChannel === 'dual'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-800'
                }`}
              >
                Dual-Channel RAM
              </button>
              <button
                type="button"
                onClick={() => setSimRamChannel('single')}
                className={`flex-1 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  simRamChannel === 'single'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-800'
                }`}
              >
                Single-Channel RAM
              </button>
            </div>
          </div>
        </div>

        {/* Live Simulated Output */}
        <div className="lg:col-span-4 rounded-xl bg-slate-950/90 border border-amber-500/35 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-amber-400" /> Simulated Output
            </span>
            <span
              className={`mono-telemetry font-bold px-2 py-0.5 rounded text-[11px] ${
                delta > 0
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : delta < 0
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-slate-800 text-slate-300'
              }`}
            >
              {delta > 0 ? `+${delta}` : delta} {simulatedResult.prediction.workloadKind === 'game' ? 'FPS' : 'pts'} vs Actual
            </span>
          </div>
          <div className="text-3xl font-extrabold text-white mono-telemetry">
            {simulatedResult.prediction.workloadKind === 'game'
              ? `${simulatedResult.prediction.estimatedFpsMin}–${simulatedResult.prediction.estimatedFpsMax} FPS`
              : `${simulatedResult.prediction.estimatedRenderIndex} / 100`}
          </div>
          <div className="text-xs text-slate-400">
            Simulated Bottleneck:{' '}
            <span className="text-amber-300 font-semibold">{simulatedResult.bottleneck.primaryBottleneck}</span>
          </div>
          <div className="text-[11px] text-slate-500">
            Does not overwrite your detected hardware specs; use this to evaluate thermal/TGP/resolution trade-offs.
          </div>
        </div>
      </div>
    </div>
  );
};
