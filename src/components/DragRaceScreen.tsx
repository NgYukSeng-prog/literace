import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Wrench } from 'lucide-react';
import { CAR_BY_ID } from '../data/cars';
import { LiteRaceAudioEngine } from '../engine/audio';
import {
  buildRivalTuning,
  calculateDragRewardRm,
  evaluateLaunchQuality,
  type DragRunSummary,
  type DragSetupConfig,
} from '../engine/dragRules';
import { UnifiedInputManager, type CameraMode } from '../engine/input';
import {
  computeCarPerformance,
  createInitialVehicleState,
  getBoostModeLabel,
  stepFreeRevPhysics,
  stepVehiclePhysics,
  type VehicleState,
} from '../engine/physics';
import { DragScene, type DragTreeState } from '../engine/renderer/dragScene';
import type { CarSpec, GraphicsQuality, TimeOfDay, TuningConfig } from '../types';
import { computeLiveEvPowerKw, getEvDriveModeBadge } from './MotorsportCluster';
import { RaceHUD, type RaceHudTelemetry } from './RaceHUD';
import { TelemetryModal } from './TelemetryModal';
import { TouchControls } from './TouchControls';

interface DragRaceScreenProps {
  config: DragSetupConfig;
  playerCar: CarSpec;
  playerPaint: string;
  playerPlate: string;
  playerTuning: TuningConfig;
  best0to100s: number | null;
  bestQuarterMileS: number | null;
  graphics: GraphicsQuality;
  timeOfDay: TimeOfDay;
  steeringMode: 'pads' | 'wheel';
  soundEnabled: boolean;
  onFinishRun: (summary: DragRunSummary) => void;
  onOpenGarage: () => void;
  onMainMenu: () => void;
}

const QUARTER_MILE_M = 402.336;
const SIXTY_FT_M = 18.288;
const CAMERA_CYCLE: CameraMode[] = ['chase', 'hood', 'bumper'];

export function DragRaceScreen({
  config,
  playerCar,
  playerPaint,
  playerPlate,
  playerTuning,
  best0to100s,
  bestQuarterMileS,
  graphics,
  timeOfDay,
  steeringMode,
  soundEnabled,
  onFinishRun,
  onOpenGarage,
  onMainMenu,
}: DragRaceScreenProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DragScene | null>(null);
  const audioRef = useRef<LiteRaceAudioEngine | null>(null);
  const inputRef = useRef<UnifiedInputManager | null>(null);

  const playerPerf = useMemo(
    () => computeCarPerformance(playerCar, playerTuning),
    [playerCar, playerTuning]
  );

  const rivalCar = useMemo(() => {
    if (config.mode !== 'quarter_mile' || !config.useRival) return null;
    return CAR_BY_ID[config.rivalCarId] ?? null;
  }, [config.mode, config.useRival, config.rivalCarId]);

  const rivalTuning = useMemo(
    () => (rivalCar ? buildRivalTuning(rivalCar, config.rivalDifficulty) : null),
    [rivalCar, config.rivalDifficulty]
  );

  const rivalPerf = useMemo(
    () => (rivalCar && rivalTuning ? computeCarPerformance(rivalCar, rivalTuning) : null),
    [rivalCar, rivalTuning]
  );

  const [paused, setPaused] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [summary, setSummary] = useState<DragRunSummary | null>(null);
  const [runKey, setRunKey] = useState(0);

  const [hud, setHud] = useState<Omit<RaceHudTelemetry, 'onCycleCamera' | 'onTogglePause'>>({
    modeLabel: config.mode === 'zero_to_100' ? '0–100 KM/H' : '402M DRAG',
    speedKmh: 0,
    rpm: playerPerf.idleRpm,
    redlineRpm: playerPerf.effectiveRedlineRpm,
    gear: 1,
    maxGears: playerPerf.gearRatios.length,
    manualMode: playerTuning.manualMode,
    hasSimulatedEShift: Boolean(playerCar.hasSimulatedEShift),
    evDriveMode: getEvDriveModeBadge(playerCar, playerTuning),
    isEv: playerCar.powertrain === 'ev',
    evActiveExhaust: playerTuning.soundProfile === 'n_active_exhaust',
    batteryPct: 100,
    fuelPct: 100,
    powerKwNow: 0,
    peakMotorKw: playerPerf.effectiveMotorKw,
    hasBoost: playerPerf.hasTurbo || playerPerf.isSupercharged,
    boostBar: 0,
    maxBoostBar: Math.max(0.5, playerPerf.maxBoostBar),
    boostHeat: 0,
    boostCharge: 1,
    boostActive: false,
    wheelspinRatio: 0,
    elapsedS: 0,
    distanceM: 0,
    targetDistanceM: config.mode === 'zero_to_100' ? 350 : QUARTER_MILE_M,
    rivalProgress: rivalCar ? 0 : undefined,
    rivalGapS: rivalCar ? 0 : null,
    rivalName: rivalCar?.shortName,
    stagingActive: true,
    stagingPrompt:
      playerCar.powertrain === 'ev'
        ? 'HOLD GAS FOR E-LAUNCH · WAIT FOR GREEN'
        : 'HOLD GAS IN GREEN ZONE · WAIT FOR GREEN',
    treePhase: 'idle',
    callout: null,
    calloutColor: 'cyan',
    cameraMode: 'chase',
  });

  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const cameraModeRef = useRef<CameraMode>('chase');
  cameraModeRef.current = cameraMode;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const onFinishRunRef = useRef(onFinishRun);
  onFinishRunRef.current = onFinishRun;
  const pbRef = useRef({ best0to100s, bestQuarterMileS });
  pbRef.current = { best0to100s, bestQuarterMileS };

  const cycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const idx = (CAMERA_CYCLE.indexOf(prev) + 1) % CAMERA_CYCLE.length;
      const next = CAMERA_CYCLE[idx];
      sceneRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      if (next) audioRef.current?.silence();
      return next;
    });
  }, []);

  const handleRestart = useCallback(() => {
    setPaused(false);
    setSummary(null);
    setRunKey((k) => k + 1);
  }, []);

  // Main WebGL + Audio + Physics Lifecycle (strictly disposed on unmount or runKey change)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new DragScene({
      container,
      playerCar,
      playerPaint,
      playerPlate,
      rivalCar,
      rivalPaint: rivalCar?.defaultColor,
      rivalPlate: rivalCar?.defaultPlate,
      timeOfDay,
      graphics,
    });
    scene.setCameraMode(cameraModeRef.current);
    sceneRef.current = scene;

    const audio = new LiteRaceAudioEngine();
    audioRef.current = audio;
    audio.unlock();

    // Race mutable state (lives entirely in closure -> 60 FPS, zero GC)
    let phase: 'staging' | 'launched' | 'finished' = 'staging';
    let stageClock = 0;
    let greenAtS: number | null = null;
    let lastTree: DragTreeState = 'idle';
    let fouled = false;
    let foulDelayS = 0;
    let finishHoldS = 0;
    let launchBonusTimer = 0;
    let launchGripBonus = 1.0;

    let playerState: VehicleState = createInitialVehicleState(playerPerf);
    let rivalState: VehicleState | null = rivalPerf ? createInitialVehicleState(rivalPerf) : null;
    let raceElapsed = 0;
    let rivalFinishedEt: number | null = null;
    let rivalTrapKmh: number | null = null;
    let rivalSixtyFtS: number | null = null;

    let reactionTimeS: number | null = null;
    let zeroTo60s: number | null = null;
    let zeroTo100s: number | null = null;
    let zeroTo200s: number | null = null;
    let sixtyFtS: number | null = null;
    let quarterMileS: number | null = null;
    let trapKmh: number | null = null;
    let peakG = 0;
    let spinAccum = 0;
    let spinSamples = 0;

    let calloutText: string | null = null;
    let calloutColor: 'emerald' | 'amber' | 'rose' | 'cyan' = 'cyan';
    let calloutTimer = 0;
    let launchTriggered = false;

    const setCallout = (text: string, color: 'emerald' | 'amber' | 'rose' | 'cyan', dur = 1.5) => {
      calloutText = text;
      calloutColor = color;
      calloutTimer = dur;
    };

    const executeLaunch = (snapshotThrottle: number) => {
      if (phase !== 'staging' || fouled) return;
      phase = 'launched';
      launchTriggered = true;
      reactionTimeS = greenAtS !== null ? Math.max(0.01, stageClock - greenAtS) : 0.15;

      const isEv = playerCar.powertrain === 'ev';
      const useComb = !isEv || playerTuning.soundProfile === 'n_active_exhaust';
      const redline = isEv && !useComb ? playerCar.redlineRpm : playerPerf.effectiveRedlineRpm;
      const rpmNorm = playerState.rpm / Math.max(1000, redline);
      const evalRes = evaluateLaunchQuality(rpmNorm, isEv, snapshotThrottle);

      launchGripBonus = evalRes.gripBonus;
      launchBonusTimer = 1.1;
      if (playerPerf.hasTurbo) {
        playerState.boostBar = Math.min(
          playerPerf.maxBoostBar,
          playerState.boostBar + evalRes.boostBonus
        );
      }

      setCallout(
        evalRes.label,
        evalRes.rating === 'PERFECT'
          ? 'emerald'
          : evalRes.rating === 'WHEELSPIN'
            ? 'amber'
            : 'cyan',
        1.4
      );
    };

    const input = new UnifiedInputManager({
      onCycleCamera: cycleCamera,
      onTogglePause: togglePause,
      onLaunchPress: () => {
        audio.unlock();
        if (phase === 'staging' && !pausedRef.current && !fouled) {
          if (lastTree !== 'green') {
            // Red Light Foul! Jump start before Green
            fouled = true;
            lastTree = 'foul';
            scene.setTreeState('foul');
            audio.playRedLightFoul();
            setCallout('RED LIGHT FOUL! JUMP START', 'rose', 2.5);
          } else {
            executeLaunch(1);
          }
        }
      },
    });
    inputRef.current = input;

    let rafId = 0;
    let lastMs = performance.now();
    let hudEmitTimer = 0;
    let summaryEmitted = false;

    const finalizeSummary = () => {
      if (summaryEmitted) return;
      summaryEmitted = true;

      let wonVsRival: boolean | null = null;
      if (config.mode === 'quarter_mile' && rivalCar && !fouled) {
        const myEt = quarterMileS ?? 99;
        const rivEt = rivalFinishedEt ?? 99;
        wonVsRival = myEt <= rivEt;
      }

      const prevPb01 = pbRef.current.best0to100s;
      const prevPbQm = pbRef.current.bestQuarterMileS;
      const isNewPb =
        !fouled &&
        ((config.mode === 'zero_to_100' &&
          zeroTo100s !== null &&
          (prevPb01 === null || zeroTo100s < prevPb01)) ||
          (config.mode === 'quarter_mile' &&
            quarterMileS !== null &&
            (prevPbQm === null || quarterMileS < prevPbQm)));

      const rewardRm = calculateDragRewardRm(config.mode, wonVsRival, isNewPb, fouled);

      const finalSummary: DragRunSummary = {
        mode: config.mode,
        include200: config.include200,
        fouled,
        wonVsRival,
        reactionTimeS: fouled ? null : reactionTimeS,
        zeroTo60s,
        zeroTo100s,
        zeroTo200s,
        sixtyFtS,
        quarterMileS,
        trapKmh,
        peakGForce: peakG,
        avgWheelspinPct: spinSamples > 0 ? (spinAccum / spinSamples) * 100 : 0,
        stock0to100s: playerCar.stock0to100s,
        rivalName: rivalCar?.shortName,
        rivalEtS: rivalFinishedEt,
        rivalTrapKmh,
        rivalSixtyFtS,
        isNewPb,
        rewardRm,
      };

      audio.silence();
      setSummary(finalSummary);
      onFinishRunRef.current(finalSummary);
    };

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      if (pausedRef.current) {
        scene.updateFrame({
          playerZ: playerState.distanceM,
          playerSpeedMs: 0,
          playerPitch: 0,
          playerRpmNorm: 0,
          playerThrottle: 0,
          playerBoost: 0,
          playerFlame: 0,
          playerWheelspin: 0,
          playerEvActive: false,
          rivalZ: rivalState?.distanceM,
          rivalSpeedMs: 0,
          dt: 0,
        });
        return;
      }

      const snap = input.consumeSnapshot();
      if (calloutTimer > 0) {
        calloutTimer -= dt;
        if (calloutTimer <= 0) calloutText = null;
      }

      const isEv = playerCar.powertrain === 'ev';
      const evActive = playerTuning.soundProfile === 'n_active_exhaust';
      const useComb = !isEv || evActive;
      const redline = isEv && !useComb ? playerCar.redlineRpm : playerPerf.effectiveRedlineRpm;

      if (phase === 'staging') {
        stageClock += dt;
        if (fouled) {
          foulDelayS += dt;
          if (foulDelayS >= 1.15) {
            phase = 'finished';
            finalizeSummary();
          }
        } else {
          // Christmas tree staging progression
          let nextTree: DragTreeState = 'idle';
          if (stageClock >= 2.1) nextTree = 'green';
          else if (stageClock >= 1.6) nextTree = 'amber3';
          else if (stageClock >= 1.1) nextTree = 'amber2';
          else if (stageClock >= 0.6) nextTree = 'amber1';

          if (nextTree !== lastTree) {
            lastTree = nextTree;
            scene.setTreeState(nextTree);
            if (nextTree === 'green') {
              greenAtS = stageClock;
              audio.playDragLight(true);
            } else if (nextTree !== 'idle') {
              audio.playDragLight(false);
            }
          }

          // Free-rev inside Launch Control sweet spot while waiting
          playerState = stepFreeRevPhysics(
            playerState,
            snap.throttle,
            playerCar,
            playerTuning,
            playerPerf,
            dt,
            nowMs / 1000
          );

          // Auto-launch if holding Gas slightly after Green so casual touch players never stall
          if (lastTree === 'green' && greenAtS !== null) {
            if (snap.throttle > 0.25 && stageClock - greenAtS >= 0.16 && !launchTriggered) {
              executeLaunch(snap.throttle);
            }
          }
        }
      } else if (phase === 'launched') {
        raceElapsed += dt;
        const effectiveThrottle = Math.max(snap.throttle, 0);

        const prevShiftTimer = playerState.perfectShiftTimerSec;
        const stepPerf =
          launchBonusTimer > 0
            ? { ...playerPerf, tireMu: playerPerf.tireMu * launchGripBonus }
            : playerPerf;
        if (launchBonusTimer > 0) {
          launchBonusTimer = Math.max(0, launchBonusTimer - dt);
        }

        playerState = stepVehiclePhysics(
          playerState,
          {
            throttle: effectiveThrottle,
            brake: snap.brake,
            boostButton: snap.boost,
            boostTap: snap.boostTapPressed,
            shiftUp: snap.shiftUpPressed,
            shiftDown: snap.shiftDownPressed,
          },
          playerCar,
          playerTuning,
          stepPerf,
          dt
        );

        if (playerState.perfectShiftTimerSec > prevShiftTimer + 0.2) {
          setCallout('PERFECT SHIFT! +12% TORQUE', 'emerald', 0.95);
        }

        const kmh = playerState.speedMs * 3.6;
        if (playerState.gForce > peakG) peakG = playerState.gForce;
        spinAccum += playerState.wheelspinRatio;
        spinSamples += 1;

        if (zeroTo60s === null && kmh >= 60) zeroTo60s = raceElapsed;
        if (zeroTo100s === null && kmh >= 100) zeroTo100s = raceElapsed;
        if (zeroTo200s === null && kmh >= 200) zeroTo200s = raceElapsed;
        if (sixtyFtS === null && playerState.distanceM >= SIXTY_FT_M) sixtyFtS = raceElapsed;
        if (quarterMileS === null && playerState.distanceM >= QUARTER_MILE_M) {
          quarterMileS = raceElapsed;
          trapKmh = kmh;
        }

        // Step AI Rival
        if (rivalState && rivalCar && rivalTuning && rivalPerf) {
          rivalState = stepVehiclePhysics(
            rivalState,
            { throttle: 1, brake: 0, boostButton: false },
            rivalCar,
            rivalTuning,
            rivalPerf,
            dt
          );
          if (rivalSixtyFtS === null && rivalState.distanceM >= SIXTY_FT_M) {
            rivalSixtyFtS = raceElapsed;
          }
          if (rivalFinishedEt === null && rivalState.distanceM >= QUARTER_MILE_M) {
            rivalFinishedEt = raceElapsed;
            rivalTrapKmh = rivalState.speedMs * 3.6;
          }
        }

        // Completion checks
        const doneZero100 =
          config.mode === 'zero_to_100' &&
          (config.include200 ? zeroTo200s !== null || raceElapsed > 26 : zeroTo100s !== null || raceElapsed > 20);
        const doneQm =
          config.mode === 'quarter_mile' &&
          (quarterMileS !== null || raceElapsed > 26);

        if (doneZero100 || doneQm) {
          finishHoldS += dt;
          if (finishHoldS >= 0.45) {
            phase = 'finished';
            // Estimate rival ET quickly if player beat rival by a wide margin
            if (rivalState && rivalFinishedEt === null && rivalPerf) {
              const remaining = Math.max(0, QUARTER_MILE_M - rivalState.distanceM);
              rivalFinishedEt = raceElapsed + remaining / Math.max(12, rivalState.speedMs);
              rivalTrapKmh = Math.max(rivalState.speedMs * 3.6, rivalPerf.estimatedTrapKmh);
            }
            finalizeSummary();
          }
        }
      }

      // Render 3D scene
      const rpmNorm = Math.max(0, Math.min(1, playerState.rpm / Math.max(1000, redline)));
      const pitch = -Math.max(-0.04, Math.min(0.055, playerState.accelMs2 * 0.0045));
      scene.updateFrame({
        playerZ: playerState.distanceM,
        playerSpeedMs: playerState.speedMs,
        playerPitch: pitch,
        playerRpmNorm: rpmNorm,
        playerThrottle: phase === 'finished' ? 0 : snap.throttle,
        playerBoost: playerState.boostBar,
        playerFlame: playerState.flameIntensity,
        playerWheelspin: playerState.wheelspinRatio,
        playerEvActive: evActive,
        playerBoosting: playerState.boostActive,
        playerBraking: snap.brake > 0.1,
        rivalZ: rivalState?.distanceM,
        rivalSpeedMs: rivalState?.speedMs,
        rivalPitch: rivalState ? -Math.max(-0.04, Math.min(0.05, rivalState.accelMs2 * 0.004)) : 0,
        rivalFlame: rivalState?.flameIntensity ?? 0,
        dt,
      });

      // Audio update
      if (soundEnabledRef.current && phase !== 'finished') {
        audio.update({
          rpm: playerState.rpm,
          redlineRpm: redline,
          throttle: snap.throttle,
          boostBar: playerState.boostBar,
          soundProfile: playerTuning.soundProfile,
          car: playerCar,
          displacementCc: playerPerf.effectiveDisplacementCc || playerCar.displacementCc,
          wheelspin: playerState.wheelspinRatio,
          boosting: playerState.boostActive,
          muted: false,
        });
        if (playerState.bovTrigger > 0.08) {
          const flutter =
            playerTuning.soundProfile === 'big_turbo_flutter' || playerState.boostBar >= 1.1;
          audio.triggerBov(playerState.bovTrigger, flutter);
        }
        if (playerState.backfireTrigger > 0.08) {
          audio.triggerBackfirePop(playerState.backfireTrigger);
        }
      } else {
        audio.silence();
      }

      // Smooth 60 Hz HUD updates for instantaneous RPM needle tracking
      hudEmitTimer += dt;
      if (hudEmitTimer >= 0.016) {
        hudEmitTimer = 0;
        const speedMs = playerState.speedMs;
        const powerKwNow = isEv
          ? computeLiveEvPowerKw(
              speedMs,
              phase === 'finished' ? 0 : snap.throttle,
              snap.brake,
              playerPerf.effectiveMotorKw,
              playerTuning.regenLevel,
              playerState.boostActive
            )
          : 0;
        const rivalGapS =
          rivalState && speedMs > 1
            ? (rivalState.distanceM - playerState.distanceM) / Math.max(8, speedMs)
            : null;

        setHud({
          modeLabel: config.mode === 'zero_to_100' ? '0–100 KM/H' : '402M DRAG',
          speedKmh: speedMs * 3.6,
          rpm: playerState.rpm,
          redlineRpm: redline,
          gear: playerState.gear,
          maxGears: playerPerf.gearRatios.length,
          manualMode: playerTuning.manualMode,
          hasSimulatedEShift: Boolean(playerCar.hasSimulatedEShift),
          evDriveMode: getEvDriveModeBadge(playerCar, playerTuning),
          isEv,
          evActiveExhaust: evActive,
          batteryPct: playerState.batteryPct,
          fuelPct: playerState.fuelPct,
          powerKwNow,
          peakMotorKw: playerPerf.effectiveMotorKw,
          hasBoost: playerPerf.hasTurbo || playerPerf.isSupercharged,
          boostBar: playerState.boostBar,
          maxBoostBar: Math.max(0.5, playerPerf.maxBoostBar),
          boostHeat: playerState.boostHeat,
          boostCharge: playerState.boostCharge,
          boostActive: playerState.boostActive,
          wheelspinRatio: playerState.wheelspinRatio,
          elapsedS: raceElapsed,
          distanceM: playerState.distanceM,
          targetDistanceM: config.mode === 'zero_to_100' ? 350 : QUARTER_MILE_M,
          rivalProgress: rivalState
            ? Math.max(0, Math.min(1, rivalState.distanceM / QUARTER_MILE_M))
            : undefined,
          rivalGapS,
          rivalName: rivalCar?.shortName,
          stagingActive: phase === 'staging',
          stagingPrompt: fouled
            ? 'RED LIGHT FOUL!'
            : lastTree === 'green'
              ? 'GO! GO! GO!'
              : isEv
                ? 'HOLD GAS FOR E-LAUNCH'
                : 'HOLD GAS IN GREEN ZONE',
          treePhase: lastTree,
          callout: calloutText,
          calloutColor,
          cameraMode: cameraModeRef.current,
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
  }, [
    runKey,
    config,
    playerCar,
    playerPaint,
    playerPlate,
    playerTuning,
    playerPerf,
    rivalCar,
    rivalTuning,
    rivalPerf,
    timeOfDay,
    graphics,
    cycleCamera,
    togglePause,
  ]);

  const handleTouchThrottle = (val: number) => {
    audioRef.current?.unlock();
    inputRef.current?.setTouchThrottle(val);
  };

  const handleTouchBoost = (active: boolean) => {
    audioRef.current?.unlock();
    inputRef.current?.setTouchBoost(active);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#050912]">
      <div ref={containerRef} className="fixed inset-0 h-full w-full touch-lock" />

      <RaceHUD
        {...hud}
        onCycleCamera={cycleCamera}
        onTogglePause={togglePause}
      />

      {!paused && !summary && (
        <TouchControls
          showSteering={false}
          steeringMode={steeringMode}
          showManualPaddles={playerTuning.manualMode}
          isEv={playerCar.powertrain === 'ev'}
          boostLabel={hud.stagingActive ? 'LAUNCH' : getBoostModeLabel(playerCar)}
          boostCharge={hud.boostCharge}
          boostActive={hud.boostActive}
          stagingLaunch={hud.stagingActive}
          onThrottle={handleTouchThrottle}
          onBrake={(val) => inputRef.current?.setTouchBrake(val)}
          onSteer={(val) => inputRef.current?.setTouchSteer(val)}
          onBoost={handleTouchBoost}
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
            <h2 className="text-lg font-black tracking-wider text-white uppercase">Paused</h2>
            <p className="mt-1 text-xs text-slate-400">{playerCar.shortName}</p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={togglePause}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-500 py-2.5 text-xs font-black text-slate-950 hover:brightness-110"
              >
                <Play className="h-4 w-4" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-800 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart Run</span>
              </button>
              <button
                type="button"
                onClick={onOpenGarage}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-800 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                <Wrench className="h-4 w-4" />
                <span>Garage &amp; Tune</span>
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="w-full cursor-pointer rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-slate-400 hover:text-white"
              >
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Run Telemetry Sheet */}
      {summary && (
        <TelemetryModal
          summary={summary}
          onRunAgain={handleRestart}
          onOpenGarage={onOpenGarage}
          onMainMenu={onMainMenu}
        />
      )}
    </div>
  );
}
