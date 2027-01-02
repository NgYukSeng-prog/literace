import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Flag, Pause, Play, RotateCcw, Trophy, Wrench } from 'lucide-react';
import { getMinimapCoords, sampleSepangAtS, SEPANG_TRACK, stepSepangLateral } from '../data/tracks';
import { LiteRaceAudioEngine } from '../engine/audio';
import { UnifiedInputManager, type CameraMode } from '../engine/input';
import {
  computeCarPerformance,
  createInitialVehicleState,
  getBoostModeLabel,
  stepFreeRevPhysics,
  stepVehiclePhysics,
  type VehicleState,
} from '../engine/physics';
import { SepangScene } from '../engine/renderer/sepangScene';
import { formatRm } from '../state/storage';
import type { CarSpec, GraphicsQuality, TimeOfDay, TuningConfig } from '../types';
import {
  computeLiveEvPowerKw,
  getEvDriveModeBadge,
  MotorsportCluster,
} from './MotorsportCluster';
import { TouchControls } from './TouchControls';

interface SepangScreenProps {
  playerCar: CarSpec;
  playerPaint: string;
  playerPlate: string;
  playerTuning: TuningConfig;
  bestSepangLapS: number | null;
  graphics: GraphicsQuality;
  timeOfDay: TimeOfDay;
  steeringMode: 'pads' | 'wheel';
  soundEnabled: boolean;
  initialRacingLine: boolean;
  onToggleRacingLine: () => void;
  onFinishRun: (result: { bestLapS: number; rewardRm: number }) => void;
  onOpenGarage: () => void;
  onMainMenu: () => void;
}

interface SepangSummary {
  lapTimes: number[];
  bestLapS: number;
  totalTimeS: number;
  isNewPb: boolean;
  rewardRm: number;
}

const TOTAL_LAPS = 2;
const CAMERA_CYCLE: CameraMode[] = ['chase', 'hood', 'bumper'];

export function SepangScreen({
  playerCar,
  playerPaint,
  playerPlate,
  playerTuning,
  bestSepangLapS,
  graphics,
  timeOfDay,
  steeringMode,
  soundEnabled,
  initialRacingLine,
  onToggleRacingLine,
  onFinishRun,
  onOpenGarage,
  onMainMenu,
}: SepangScreenProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SepangScene | null>(null);
  const audioRef = useRef<LiteRaceAudioEngine | null>(null);
  const inputRef = useRef<UnifiedInputManager | null>(null);

  const perf = useMemo(
    () => computeCarPerformance(playerCar, playerTuning),
    [playerCar, playerTuning]
  );

  const [paused, setPaused] = useState(false);
  const [showLine, setShowLine] = useState(initialRacingLine);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [runKey, setRunKey] = useState(0);
  const [summary, setSummary] = useState<SepangSummary | null>(null);

  const startCoord = useMemo(() => {
    const p = sampleSepangAtS(0);
    return getMinimapCoords(p.x, p.z);
  }, []);

  const [hud, setHud] = useState({
    countdown: 3,
    lap: 1,
    lapElapsedS: 0,
    sector: 1,
    lastSectorS: null as number | null,
    bestLapS: null as number | null,
    speedKmh: 0,
    rpm: perf.idleRpm,
    gear: 1,
    fuelPct: 100,
    batteryPct: 100,
    powerKwNow: 0,
    boostBar: 0,
    boostHeat: 0,
    boostCharge: 1,
    boostActive: false,
    wheelspinRatio: 0,
    onGravel: false,
    onKerb: false,
    zone: 'fast' as 'fast' | 'medium' | 'brake',
    mx: startCoord.mx,
    my: startCoord.my,
  });

  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const cameraRef = useRef<CameraMode>('chase');
  cameraRef.current = cameraMode;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const onFinishRef = useRef(onFinishRun);
  onFinishRef.current = onFinishRun;

  const cycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const next = CAMERA_CYCLE[(CAMERA_CYCLE.indexOf(prev) + 1) % CAMERA_CYCLE.length];
      sceneRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      if (!prev) audioRef.current?.silence();
      return !prev;
    });
  }, []);

  const handleRestart = useCallback(() => {
    setPaused(false);
    setSummary(null);
    setRunKey((k) => k + 1);
  }, []);

  useEffect(() => {
    sceneRef.current?.setShowRacingLine(showLine);
  }, [showLine]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new SepangScene({
      container,
      playerCar,
      playerPaint,
      playerPlate,
      timeOfDay,
      graphics,
      showRacingLine: showLine,
    });
    scene.setCameraMode(cameraRef.current);
    sceneRef.current = scene;

    const audio = new LiteRaceAudioEngine();
    audioRef.current = audio;
    audio.unlock();

    const input = new UnifiedInputManager({
      onCycleCamera: cycleCamera,
      onTogglePause: togglePause,
    });
    inputRef.current = input;

    const trackLen = SEPANG_TRACK.totalLengthM;
    const [sec1M, sec2M] = SEPANG_TRACK.sectorBoundariesM;

    let state: VehicleState = createInitialVehicleState(perf);
    let trackS = 0;
    let lateralM = 0;
    let headingErrRad = 0;
    let countdownClock = 3.0;
    let lastBeepInt = 4;

    let lap = 1;
    let lapElapsed = 0;
    let sector = 1;
    let sectorStartS = 0;
    let lastSectorTime: number | null = null;
    const lapTimes: number[] = [];
    let finished = false;
    let rafId = 0;
    let lastMs = performance.now();
    let hudTimer = 0;
    const isEv = playerCar.powertrain === 'ev';
    const evActive = playerTuning.soundProfile === 'n_active_exhaust';

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      if (pausedRef.current || finished) {
        scene.updateFrame({
          s: trackS,
          lateralM,
          slipAngleRad: headingErrRad,
          speedMs: 0,
          rpmNorm: 0,
          throttle: 0,
          boostBar: 0,
          flameIntensity: 0,
          smokeIntensity: 0,
          evActiveExhaust: evActive,
          dt: 0,
        });
        return;
      }

      const snap = input.consumeSnapshot();

      if (countdownClock > 0) {
        countdownClock -= dt;
        const ceilVal = Math.max(0, Math.ceil(countdownClock));
        if (ceilVal < lastBeepInt && ceilVal >= 0) {
          lastBeepInt = ceilVal;
          audio.playDragLight(ceilVal === 0);
        }
        state = stepFreeRevPhysics(
          state,
          snap.throttle,
          playerCar,
          playerTuning,
          perf,
          dt,
          nowMs / 1000
        );
        const cdRedline = isEv && !evActive ? playerCar.redlineRpm : perf.effectiveRedlineRpm;
        const cdRpmNorm = Math.max(0, Math.min(1, state.rpm / Math.max(1000, cdRedline)));
        scene.updateFrame({
          s: trackS,
          lateralM,
          slipAngleRad: 0,
          speedMs: 0,
          rpmNorm: cdRpmNorm,
          throttle: snap.throttle,
          boostBar: state.boostBar,
          flameIntensity: state.flameIntensity,
          smokeIntensity: 0,
          evActiveExhaust: evActive,
          dt,
        });
        setHud((prev) => ({
          ...prev,
          countdown: Math.max(0, ceilVal),
          rpm: state.rpm,
          boostBar: state.boostBar,
        }));
        return;
      }

      // Physics longitudinal step
      state = stepVehiclePhysics(
        state,
        {
          throttle: snap.throttle,
          brake: snap.brake,
          boostButton: snap.boost,
          boostTap: snap.boostTapPressed,
          shiftUp: snap.shiftUpPressed,
          shiftDown: snap.shiftDownPressed,
        },
        playerCar,
        playerTuning,
        perf,
        dt
      );

      // Gentle fuel/battery retention so 2-lap time attack never strands player
      if (isEv) state.batteryPct = Math.min(100, state.batteryPct + 0.08 * dt);
      else state.fuelPct = Math.min(100, state.fuelPct + 0.04 * dt);

      const sample = sampleSepangAtS(trackS);
      const lat = stepSepangLateral({
        lateralM,
        headingErrRad,
        steer: snap.steer,
        speedMs: state.speedMs,
        curvature: sample.curvature,
        tireMu: perf.tireMu,
        dt,
      });

      lateralM = lat.lateralM;
      headingErrRad = lat.headingErrRad;
      state.speedMs *= lat.speedPenaltyFactor;
      const barrierLimit = SEPANG_TRACK.barrierHalfWidthM - 0.15;
      if (Math.abs(lateralM) >= barrierLimit && state.speedMs > 4) {
        const sideSign = Math.sign(lateralM) || 1;
        lateralM = sideSign * (barrierLimit - 0.18);
        if ((sideSign > 0 && headingErrRad < 0) || (sideSign < 0 && headingErrRad > 0)) {
          headingErrRad *= 0.3;
        }
        state.speedMs *= 0.82;
        scene.emitBarrierSparks(trackS, sideSign * SEPANG_TRACK.barrierHalfWidthM, sideSign);
        audio.playScrapeSparks();
      }

      const prevS = trackS;
      trackS = (trackS + lat.forwardProgressMs * dt) % trackLen;
      lapElapsed += dt;

      // Sector split detection
      const nextSector = trackS < sec1M ? 1 : trackS < sec2M ? 2 : 3;
      if (nextSector > sector && prevS < trackS) {
        lastSectorTime = lapElapsed - sectorStartS;
        sectorStartS = lapElapsed;
        sector = nextSector;
      }

      // Lap completion detection (wrap guard prevents reversing fraud)
      if (prevS > trackLen * 0.8 && trackS < trackLen * 0.2) {
        lapTimes.push(lapElapsed);
        lapElapsed = 0;
        sector = 1;
        sectorStartS = 0;

        if (lap >= TOTAL_LAPS) {
          finished = true;
          audio.silence();
          const bestLap = Math.min(...lapTimes);
          const totalTimeS = lapTimes.reduce((a, b) => a + b, 0);
          const isNewPb = bestSepangLapS === null || bestLap < bestSepangLapS;
          const rewardRm = 2600 + (isNewPb ? 1500 : 0);
          const res: SepangSummary = {
            lapTimes,
            bestLapS: bestLap,
            totalTimeS,
            isNewPb,
            rewardRm,
          };
          setSummary(res);
          onFinishRef.current({ bestLapS: bestLap, rewardRm });
          return;
        }
        lap += 1;
      }

      const redline = isEv && !evActive ? playerCar.redlineRpm : perf.effectiveRedlineRpm;
      const rpmNorm = Math.max(0, Math.min(1, state.rpm / Math.max(1000, redline)));
      const smoke = Math.max(state.wheelspinRatio, lat.slipRatio, lat.onGravel ? 0.55 : 0);

      scene.updateFrame({
        s: trackS,
        lateralM,
        slipAngleRad: headingErrRad,
        speedMs: state.speedMs,
        rpmNorm,
        throttle: snap.throttle,
        boostBar: state.boostBar,
        flameIntensity: state.flameIntensity,
        smokeIntensity: smoke,
        evActiveExhaust: evActive,
        boosting: state.boostActive,
        braking: snap.brake > 0.1,
        dt,
      });

      if (soundRef.current) {
        audio.update({
          rpm: state.rpm,
          redlineRpm: redline,
          throttle: snap.throttle,
          boostBar: state.boostBar,
          soundProfile: playerTuning.soundProfile,
          car: playerCar,
          displacementCc: perf.effectiveDisplacementCc || playerCar.displacementCc,
          wheelspin: Math.max(state.wheelspinRatio, lat.slipRatio * 0.85),
          boosting: state.boostActive,
          muted: false,
        });
        if (state.bovTrigger > 0.08) {
          audio.triggerBov(
            state.bovTrigger,
            playerTuning.soundProfile === 'big_turbo_flutter' || state.boostBar >= 1.1
          );
        }
        if (state.backfireTrigger > 0.08) {
          audio.triggerBackfirePop(state.backfireTrigger);
        }
      } else {
        audio.silence();
      }

      hudTimer += dt;
      if (hudTimer >= 0.016) {
        hudTimer = 0;
        const pNow = sampleSepangAtS(trackS);
        const mm = getMinimapCoords(pNow.x + pNow.nx * lateralM, pNow.z + pNow.nz * lateralM);
        const powerKwNow = isEv
          ? computeLiveEvPowerKw(
              state.speedMs,
              snap.throttle,
              snap.brake,
              perf.effectiveMotorKw,
              playerTuning.regenLevel,
              state.boostActive
            )
          : 0;
        setHud({
          countdown: 0,
          lap,
          lapElapsedS: lapElapsed,
          sector,
          lastSectorS: lastSectorTime,
          bestLapS: lapTimes.length > 0 ? Math.min(...lapTimes) : bestSepangLapS,
          speedKmh: state.speedMs * 3.6,
          rpm: state.rpm,
          gear: state.gear,
          fuelPct: state.fuelPct,
          batteryPct: state.batteryPct,
          powerKwNow,
          boostBar: state.boostBar,
          boostHeat: state.boostHeat,
          boostCharge: state.boostCharge,
          boostActive: state.boostActive,
          wheelspinRatio: state.wheelspinRatio,
          onGravel: lat.onGravel,
          onKerb: lat.onKerb,
          zone: sample.zone,
          mx: mm.mx,
          my: mm.my,
        });
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      input.dispose();
      inputRef.current = null;
      audio.dispose();
      audioRef.current = null;
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, playerCar, playerPaint, playerPlate, playerTuning, perf, timeOfDay, graphics, cycleCamera, togglePause]);

  const isEv = playerCar.powertrain === 'ev';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#050912]">
      <div ref={containerRef} className="fixed inset-0 h-full w-full touch-lock" />

      {/* Sepang HUD */}
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-pad-top safe-pad-bottom safe-pad-x">
        <div className="flex items-start justify-between gap-2">
          <div className="glass-chip flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold">
            <Flag className="h-3.5 w-3.5 text-rose-400" />
            <span className="text-white">
              LAP {hud.lap}/{TOTAL_LAPS}
            </span>
            <span className="font-mono text-cyan-300">{hud.lapElapsedS.toFixed(2)}s</span>
            <span className="hidden rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-amber-300 sm:inline">
              S{hud.sector}
              {hud.lastSectorS !== null ? ` (${hud.lastSectorS.toFixed(1)}s)` : ''}
            </span>
          </div>

          <div className="flex items-start gap-2">
            {/* Compact 2D SVG Sepang Minimap */}
            <div className="glass-chip hidden h-20 w-20 rounded-xl p-1 sm:block [@media(max-height:500px)]:h-16 [@media(max-height:500px)]:w-16">
              <svg viewBox="0 0 100 100" className="h-full w-full">
                <path
                  d={SEPANG_TRACK.minimapPath}
                  fill="none"
                  stroke="rgba(226,232,240,0.65)"
                  strokeWidth="5"
                  strokeLinejoin="round"
                />
                <circle cx={hud.mx} cy={hud.my} r="6.5" fill="#06b6d4" stroke="#ffffff" strokeWidth="2" />
              </svg>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={cycleCamera}
                className="glass-chip flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-slate-200 hover:border-cyan-400/50"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={togglePause}
                aria-label="Pause"
                className="glass-chip flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-slate-200 hover:border-cyan-400/50"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Center Countdown or Braking / Surface Alert */}
        <div className="mb-auto mt-3 flex flex-col items-center gap-1.5">
          {hud.countdown > 0 && (
            <div className="rounded-3xl border border-amber-400/60 bg-slate-950/80 px-8 py-3 font-mono text-4xl font-black text-amber-300 shadow-2xl">
              {hud.countdown}
            </div>
          )}
          {hud.countdown === 0 && hud.onGravel && (
            <div className="rounded-xl border border-amber-400/70 bg-amber-500/30 px-3 py-1 text-[11px] font-black text-amber-100 uppercase">
              GRAVEL TRAP — LOW GRIP
            </div>
          )}
          {hud.countdown === 0 && !hud.onGravel && hud.zone === 'brake' && hud.speedKmh > 110 && (
            <div className="rounded-xl border border-rose-400/70 bg-rose-500/30 px-3 py-1 text-[11px] font-black text-rose-100 uppercase">
              BRAKE ZONE!
            </div>
          )}
        </div>

        {/* Bottom Motorsport RPM / EV Instrument Cluster */}
        <div className="max-sm:mb-[148px] max-sm:scale-[0.88] max-sm:origin-bottom self-center sm:mb-1 md:self-start md:ml-40 lg:ml-48 [@media(max-height:500px)]:mb-0.5 [@media(max-height:500px)]:self-center [@media(max-height:500px)]:ml-0 [@media(max-height:500px)]:scale-[0.78] [@media(max-height:500px)]:origin-bottom">
          <MotorsportCluster
            speedKmh={hud.speedKmh}
            rpm={hud.rpm}
            redlineRpm={isEv && playerTuning.soundProfile !== 'n_active_exhaust' ? playerCar.redlineRpm : perf.effectiveRedlineRpm}
            gear={hud.gear}
            maxGears={perf.gearRatios.length}
            manualMode={playerTuning.manualMode}
            stagingNeutral={hud.countdown > 0}
            isEv={isEv}
            evActiveExhaust={playerTuning.soundProfile === 'n_active_exhaust'}
            hasSimulatedEShift={Boolean(playerCar.hasSimulatedEShift)}
            evDriveMode={getEvDriveModeBadge(playerCar, playerTuning)}
            powerKwNow={hud.powerKwNow}
            peakMotorKw={perf.effectiveMotorKw}
            batteryPct={hud.batteryPct}
            fuelPct={hud.fuelPct}
            hasBoost={perf.hasTurbo || perf.isSupercharged}
            boostBar={hud.boostBar}
            maxBoostBar={Math.max(0.5, perf.maxBoostBar)}
            boostHeat={hud.boostHeat}
            boostActive={hud.boostActive}
            wheelspinRatio={hud.wheelspinRatio}
            subLabel={hud.bestLapS !== null ? `PB ${hud.bestLapS.toFixed(2)}s` : null}
          />
        </div>
      </div>

      {!paused && !summary && (
        <TouchControls
          showSteering={true}
          steeringMode={steeringMode}
          showManualPaddles={playerTuning.manualMode}
          isEv={isEv}
          boostLabel={getBoostModeLabel(playerCar)}
          boostCharge={hud.boostCharge}
          boostActive={hud.boostActive}
          onThrottle={(v) => {
            audioRef.current?.unlock();
            inputRef.current?.setTouchThrottle(v);
          }}
          onBrake={(v) => inputRef.current?.setTouchBrake(v)}
          onSteer={(v) => inputRef.current?.setTouchSteer(v)}
          onBoost={(b) => {
            audioRef.current?.unlock();
            inputRef.current?.setTouchBoost(b);
          }}
          onBoostTap={() => {
            audioRef.current?.unlock();
            inputRef.current?.triggerBoostTap();
          }}
          onShiftUp={() => inputRef.current?.triggerShiftUp()}
          onShiftDown={() => inputRef.current?.triggerShiftDown()}
        />
      )}

      {/* Pause Overlay */}
      {paused && !summary && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-xs rounded-3xl p-5 text-center shadow-2xl">
            <h2 className="text-lg font-black text-white uppercase">Paused</h2>
            <button
              type="button"
              onClick={() => {
                setShowLine((v) => !v);
                onToggleRacingLine();
              }}
              className={`mt-3 w-full cursor-pointer rounded-xl border py-2 text-xs font-bold ${
                showLine
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              Racing Line: {showLine ? 'ON' : 'OFF'}
            </button>
            <div className="mt-2.5 space-y-2">
              <button
                type="button"
                onClick={togglePause}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-500 py-2.5 text-xs font-black text-slate-950"
              >
                <Play className="h-4 w-4" /> Resume
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-800 py-2.5 text-xs font-bold text-slate-200"
              >
                <RotateCcw className="h-4 w-4" /> Restart Session
              </button>
              <button
                type="button"
                onClick={onOpenGarage}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-800 py-2.5 text-xs font-bold text-slate-200"
              >
                <Wrench className="h-4 w-4" /> Garage &amp; Tune
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="w-full cursor-pointer rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-slate-400"
              >
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Session Telemetry Summary */}
      {summary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md rounded-3xl p-5 shadow-2xl">
            <div className="rounded-2xl border border-cyan-400/50 bg-cyan-500/15 p-3.5 text-center">
              <p className="text-xl font-black text-cyan-100 uppercase">SEPANG COMPLETE</p>
              {summary.isNewPb && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                  <Trophy className="h-3 w-3" /> New Lap Record!
                </span>
              )}
              <p className="mt-1.5 font-mono text-xs font-bold text-amber-300">
                + {formatRm(summary.rewardRm)} earned
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              {summary.lapTimes.map((lt, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-700/60 bg-slate-900/70 px-3 py-2"
                >
                  <p className="text-[10px] text-slate-400">Lap {idx + 1}</p>
                  <p className="font-mono text-sm font-black text-white">{lt.toFixed(3)}s</p>
                </div>
              ))}
              <div className="rounded-xl border border-cyan-400/50 bg-cyan-500/10 px-3 py-2">
                <p className="text-[10px] text-cyan-200">Best Lap</p>
                <p className="font-mono text-sm font-black text-cyan-200">
                  {summary.bestLapS.toFixed(3)}s
                </p>
              </div>
              <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 px-3 py-2">
                <p className="text-[10px] text-slate-400">Total Time</p>
                <p className="font-mono text-sm font-black text-white">
                  {summary.totalTimeS.toFixed(3)}s
                </p>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleRestart}
                className="flex-1 cursor-pointer rounded-xl bg-cyan-500 py-2.5 text-xs font-black text-slate-950"
              >
                Race Again
              </button>
              <button
                type="button"
                onClick={onOpenGarage}
                className="cursor-pointer rounded-xl bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200"
              >
                Garage
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="cursor-pointer rounded-xl bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
