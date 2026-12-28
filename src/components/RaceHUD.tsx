import { Camera, Pause } from 'lucide-react';
import type { CameraMode } from '../engine/input';
import { MotorsportCluster, type EvDriveModeBadge } from './MotorsportCluster';

export interface RaceHudTelemetry {
  modeLabel: string;
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number;
  maxGears: number;
  manualMode?: boolean;
  hasSimulatedEShift?: boolean;
  evDriveMode?: EvDriveModeBadge;
  isEv: boolean;
  evActiveExhaust: boolean;
  batteryPct: number;
  fuelPct: number;
  powerKwNow: number;
  peakMotorKw: number;
  hasBoost: boolean;
  boostBar: number;
  maxBoostBar: number;
  boostHeat: number;
  boostCharge?: number;
  boostActive?: boolean;
  wheelspinRatio: number;
  elapsedS: number;
  distanceM: number;
  targetDistanceM: number;
  rivalProgress?: number; // 0..1
  rivalGapS?: number | null; // negative = player ahead
  rivalName?: string;
  stagingActive: boolean;
  stagingPrompt: string;
  treePhase: 'idle' | 'amber1' | 'amber2' | 'amber3' | 'green' | 'foul';
  callout: string | null;
  calloutColor: 'emerald' | 'amber' | 'rose' | 'cyan';
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  onTogglePause: () => void;
}

export function RaceHUD(t: RaceHudTelemetry) {
  const rpmNorm = Math.max(0, Math.min(1, t.rpm / Math.max(1000, t.redlineRpm)));
  const playerProg = Math.max(0, Math.min(1, t.distanceM / Math.max(1, t.targetDistanceM)));

  const calloutClass =
    t.calloutColor === 'emerald'
      ? 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100'
      : t.calloutColor === 'rose'
        ? 'border-rose-300/70 bg-rose-500/30 text-rose-100'
        : t.calloutColor === 'amber'
          ? 'border-amber-300/70 bg-amber-500/25 text-amber-100'
          : 'border-cyan-300/70 bg-cyan-500/25 text-cyan-100';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-pad-top safe-pad-bottom safe-pad-x">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2">
        <div className="glass-chip flex items-center gap-2 rounded-xl px-2.5 py-1.5 sm:px-3">
          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-cyan-300 uppercase">
            {t.modeLabel}
          </span>
          <span className="font-mono text-sm font-black tabular-nums text-white sm:text-base">
            {t.elapsedS.toFixed(3)}s
          </span>
        </div>

        {/* Center Progress / Rival Bar */}
        <div className="glass-chip hidden min-w-[170px] flex-1 max-w-xs flex-col gap-1 rounded-xl px-3 py-1.5 sm:flex">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-slate-300">
              {Math.min(t.targetDistanceM, Math.round(t.distanceM))}m / {Math.round(t.targetDistanceM)}m
            </span>
            {t.rivalName && t.rivalGapS !== null && t.rivalGapS !== undefined && (
              <span
                className={`font-mono ${t.rivalGapS <= 0 ? 'text-emerald-300' : 'text-rose-300'}`}
              >
                {t.rivalGapS <= 0 ? '' : '+'}
                {t.rivalGapS.toFixed(2)}s vs {t.rivalName}
              </span>
            )}
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-800">
            {typeof t.rivalProgress === 'number' && (
              <div
                className="absolute top-0 bottom-0 w-2.5 -translate-x-1/2 rounded-full bg-rose-500"
                style={{ left: `${Math.max(2, Math.min(98, t.rivalProgress * 100))}%` }}
              />
            )}
            <div
              className="absolute top-0 bottom-0 left-0 rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400"
              style={{ width: `${playerProg * 100}%` }}
            />
          </div>
        </div>

        {/* Controls: Camera & Pause */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={t.onCycleCamera}
            className="glass-chip flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-bold text-slate-200 uppercase hover:border-cyan-400/50"
          >
            <Camera className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden xs:inline">{t.cameraMode}</span>
          </button>
          <button
            type="button"
            onClick={t.onTogglePause}
            aria-label="Pause"
            className="glass-chip flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-slate-200 hover:border-cyan-400/50"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* CENTER STAGING TREE / LAUNCH CONTROL BAR / CALLOUTS */}
      <div className="mb-auto mt-3 flex flex-col items-center gap-2 [@media(max-height:500px)]:mt-1">
        {t.stagingActive && (
          <div className="glass-panel flex flex-col items-center gap-1.5 rounded-2xl px-4 py-2.5 shadow-xl [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1.5">
            {/* Compact HUD Christmas Tree mirror */}
            <div className="flex items-center gap-2">
              {(['amber1', 'amber2', 'amber3', 'green', 'foul'] as const).map((bulb) => {
                const lit =
                  (bulb === 'amber1' &&
                    (t.treePhase === 'amber1' || t.treePhase === 'amber2' || t.treePhase === 'amber3')) ||
                  (bulb === 'amber2' && (t.treePhase === 'amber2' || t.treePhase === 'amber3')) ||
                  (bulb === 'amber3' && t.treePhase === 'amber3') ||
                  (bulb === 'green' && t.treePhase === 'green') ||
                  (bulb === 'foul' && t.treePhase === 'foul');
                const col =
                  bulb === 'green'
                    ? lit ? 'bg-emerald-400 shadow-emerald-400/80' : 'bg-emerald-950'
                    : bulb === 'foul'
                      ? lit ? 'bg-rose-500 shadow-rose-500/80' : 'bg-rose-950'
                      : lit ? 'bg-amber-400 shadow-amber-400/80' : 'bg-amber-950';
                return (
                  <span
                    key={bulb}
                    className={`h-3.5 w-3.5 rounded-full border border-white/20 shadow-md transition ${col}`}
                  />
                );
              })}
            </div>

            <p className="text-[11px] font-black tracking-wider text-white uppercase">
              {t.stagingPrompt}
            </p>

            {/* Launch Control Green Sweet Spot Bar (ICE/Diesel/Hybrid) */}
            {!t.isEv && (
              <div className="relative h-2.5 w-48 overflow-hidden rounded-full bg-slate-800 sm:w-56">
                <div
                  className="absolute top-0 bottom-0 bg-emerald-500/55"
                  style={{ left: '42%', width: '30%' }}
                />
                <div
                  className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full bg-white shadow"
                  style={{ left: `${rpmNorm * 100}%` }}
                />
              </div>
            )}
          </div>
        )}

        {t.callout && (
          <div
            className={`rounded-2xl border px-4 py-1.5 text-xs font-black tracking-widest uppercase backdrop-blur-md shadow-xl sm:text-sm ${calloutClass}`}
          >
            {t.callout}
          </div>
        )}
      </div>

      {/* MOTORSPORT INSTRUMENT CLUSTER (bottom-left cockpit on desktop so center 3D car & flames stay unobstructed; centered cleanly on mobile/iPad) */}
      <div className="max-sm:mb-[148px] max-sm:scale-[0.88] max-sm:origin-bottom self-center sm:mb-1 md:self-start md:ml-32 lg:ml-40 [@media(max-height:500px)]:mb-0.5 [@media(max-height:500px)]:self-center [@media(max-height:500px)]:ml-0 [@media(max-height:500px)]:scale-[0.78] [@media(max-height:500px)]:origin-bottom">
        <MotorsportCluster
          speedKmh={t.speedKmh}
          rpm={t.rpm}
          redlineRpm={t.redlineRpm}
          gear={t.gear}
          maxGears={t.maxGears}
          manualMode={t.manualMode}
          stagingNeutral={t.stagingActive}
          isEv={t.isEv}
          evActiveExhaust={t.evActiveExhaust}
          hasSimulatedEShift={t.hasSimulatedEShift}
          evDriveMode={t.evDriveMode}
          powerKwNow={t.powerKwNow}
          peakMotorKw={t.peakMotorKw}
          batteryPct={t.batteryPct}
          fuelPct={t.fuelPct}
          hasBoost={t.hasBoost}
          boostBar={t.boostBar}
          maxBoostBar={t.maxBoostBar}
          boostHeat={t.boostHeat}
          boostActive={t.boostActive}
          wheelspinRatio={t.wheelspinRatio}
        />
      </div>
    </div>
  );
}
