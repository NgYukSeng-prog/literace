import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CreditCard, Pause, Play, RotateCcw, Trophy, Wrench } from 'lucide-react';
import { LiteRaceAudioEngine } from '../engine/audio';
import {
  resolveHighwayGuardrailCollision,
  resolveHighwayTrafficCollision,
  resolveTollPlazaObstacleCollision,
} from '../engine/collision';
import {
  AES_INTERVAL_M,
  calculateHighwayRewardRm,
  evaluateAesCamera,
  evaluateTollPass,
  FIRST_TOLL_M,
  generateTollPlazaLanes,
  getHighwayLaneIndexFromX,
  getTargetDistanceM,
  HIGHWAY_LANE_X,
  RNR_INTERVAL_M,
  stepTrafficYield,
  TOLL_INTERVAL_M,
  TOLL_LANE_META,
  tryTriggerHighBeamYield,
  type HighwayRunSummary,
  type HighwaySetupConfig,
  type TollLaneType,
  type TrafficSignalDir,
} from '../engine/highwayRules';
import { UnifiedInputManager, type CameraMode } from '../engine/input';
import {
  addBoostCharge,
  computeCarPerformance,
  createInitialVehicleState,
  getBoostModeLabel,
  stepVehiclePhysics,
  type VehicleState,
} from '../engine/physics';
import {
  HighwayScene,
  type TrafficKind,
  type TrafficRenderItem,
} from '../engine/renderer/highwayScene';
import { formatRm } from '../state/storage';
import type { CarSpec, GraphicsQuality, TimeOfDay, TuningConfig } from '../types';
import {
  computeLiveEvPowerKw,
  getEvDriveModeBadge,
  MotorsportCluster,
} from './MotorsportCluster';
import { TouchControls } from './TouchControls';

interface HighwayScreenProps {
  config: HighwaySetupConfig;
  playerCar: CarSpec;
  playerPaint: string;
  playerPlate: string;
  playerTuning: TuningConfig;
  tngBalance: number;
  bestHighwayScore: number | null;
  graphics: GraphicsQuality;
  timeOfDay: TimeOfDay;
  steeringMode: 'pads' | 'wheel';
  soundEnabled: boolean;
  onFinishRun: (summary: HighwayRunSummary, newTngBalance: number) => void;
  onOpenGarage: () => void;
  onMainMenu: () => void;
}

interface SimTrafficCar extends TrafficRenderItem {
  lane: number;
  length: number;
  width: number;
  nearMissed: boolean;
  hitCooldownS: number;
  wobbleTimer: number;
  hazardTimer: number;
  lateralVelMs: number;
  yieldingLeft: boolean;
  yieldDelayS: number;
  targetLane: number;
  targetLaneX: number;
  signalDir: TrafficSignalDir;
  laneYawRad: number;
}

const CAMERA_CYCLE: CameraMode[] = ['chase', 'hood', 'bumper'];

export function HighwayScreen({
  config,
  playerCar,
  playerPaint,
  playerPlate,
  playerTuning,
  tngBalance,
  bestHighwayScore,
  graphics,
  timeOfDay,
  steeringMode,
  soundEnabled,
  onFinishRun,
  onOpenGarage,
  onMainMenu,
}: HighwayScreenProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HighwayScene | null>(null);
  const audioRef = useRef<LiteRaceAudioEngine | null>(null);
  const inputRef = useRef<UnifiedInputManager | null>(null);

  const perf = useMemo(
    () => computeCarPerformance(playerCar, playerTuning),
    [playerCar, playerTuning]
  );

  const [paused, setPaused] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [runKey, setRunKey] = useState(0);
  const [summary, setSummary] = useState<HighwayRunSummary | null>(null);
  const [aesFlashAlpha, setAesFlashAlpha] = useState(0);

  const [hud, setHud] = useState({
    speedKmh: 0,
    rpm: perf.idleRpm,
    gear: 1,
    score: 0,
    combo: 1,
    distanceKm: 0,
    tngBalance,
    fuelPct: 100,
    batteryPct: 100,
    powerKwNow: 0,
    boostBar: 0,
    boostHeat: 0,
    boostCharge: 1,
    boostActive: false,
    wheelspinRatio: 0,
    tollDistanceM: FIRST_TOLL_M,
    tollLanes: generateTollPlazaLanes(0) as TollLaneType[],
    activeLane: 1,
    showTngTap: false,
    highBeamActive: false,
    emergencyHoldS: 0,
    banner: null as string | null,
    bannerTone: 'cyan' as 'cyan' | 'emerald' | 'amber' | 'rose',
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
    setAesFlashAlpha(0);
    setRunKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new HighwayScene({
      container,
      playerCar,
      playerPaint,
      playerPlate,
      timeOfDay,
      graphics,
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

    const targetDistM = getTargetDistanceM(config.lengthMode);
    const activeCount = config.density === 'chill' ? 7 : config.density === 'peak' ? 14 : 10;

    let state: VehicleState = createInitialVehicleState(perf);
    let playerX = -1.8;
    let steerYaw = 0;
    let curTng = tngBalance;
    let tngSpent = 0;
    let score = 0;
    let combo = 1;
    let comboTimer = 0;
    let nearMisses = 0;
    let tollsCleared = 0;
    let aesFlashes = 0;
    let crashes = 0;
    let topSpeedKmh = 0;
    let emergencyHoldS = 0;
    let highBeamPulseTimer = 0;
    let highBeamHoldCheckCooldown = 0;

    let plazaIndex = 0;
    let nextTollZ = FIRST_TOLL_M;
    let tollLanes = generateTollPlazaLanes(0);
    let tollResolved = false;
    let cardTappedForPlaza = false;
    scene.setTollLanes(tollLanes);

    let nextRnrZ = RNR_INTERVAL_M;
    let nextAesZ = AES_INTERVAL_M;
    let aesPassedForCycle = false;

    let banner: string | null = null;
    let bannerTone: 'cyan' | 'emerald' | 'amber' | 'rose' = 'cyan';
    let bannerTimer = 0;
    const setBanner = (msg: string, tone: 'cyan' | 'emerald' | 'amber' | 'rose', dur = 1.8) => {
      banner = msg;
      bannerTone = tone;
      bannerTimer = dur;
    };

    // Spawn traffic ahead in authentic Malaysian lane roles
    const traffic: SimTrafficCar[] = [];
    const spawnTrafficAt = (id: number, z: number): SimTrafficCar => {
      const lanePick = id % 4;
      let kind: TrafficKind = 'sedan';
      let speedMs = 24;
      let length = 4.3;
      let width = 1.8;
      let flashing = false;
      // Authentic Malaysian left-hand highway roles (+X = lane 3 leftmost slow lane, -X = lane 0 rightmost fast lane)
      if (lanePick === 3) {
        kind = id % 3 === 0 ? 'bus' : 'lorry';
        speedMs = kind === 'bus' ? 23 : 19;
        length = kind === 'bus' ? 10.6 : 7.4;
        width = kind === 'bus' ? 2.5 : 2.3;
      } else if (lanePick === 0) {
        kind = id % 2 === 0 ? 'myvi' : 'hilux';
        speedMs = kind === 'myvi' ? 35 : 33;
        length = kind === 'hilux' ? 5.2 : 3.9;
        width = kind === 'hilux' ? 1.95 : 1.75;
        flashing = true;
      } else {
        kind = 'sedan';
        speedMs = 25 + (id % 5) * 1.6;
      }
      return {
        id,
        lane: lanePick,
        kind,
        x: HIGHWAY_LANE_X[lanePick],
        z,
        speedMs,
        length,
        width,
        flashing,
        nearMissed: false,
        hitCooldownS: 0,
        wobbleTimer: 0,
        hazardTimer: 0,
        lateralVelMs: 0,
        yieldingLeft: false,
        yieldDelayS: 0,
        targetLane: lanePick,
        targetLaneX: HIGHWAY_LANE_X[lanePick],
        signalDir: 0,
        laneYawRad: 0,
      };
    };

    for (let i = 0; i < activeCount; i++) {
      traffic.push(spawnTrafficAt(i, 95 + i * (440 / activeCount)));
    }

    let rafId = 0;
    let lastMs = performance.now();
    let hudTimer = 0;
    let finished = false;
    const isEv = playerCar.powertrain === 'ev';
    const evActive = playerTuning.soundProfile === 'n_active_exhaust';

    const finishRun = (completedTarget: boolean, outOfEnergy: boolean) => {
      if (finished) return;
      finished = true;
      audio.silence();
      const distKm = Math.round((state.distanceM / 1000) * 100) / 100;
      const finalScore = Math.max(0, Math.round(score));
      const rewardRm = calculateHighwayRewardRm(finalScore, distKm, completedTarget);
      const isNewPb = bestHighwayScore === null || finalScore > bestHighwayScore;
      const res: HighwayRunSummary = {
        completedTarget,
        outOfEnergy,
        lengthMode: config.lengthMode,
        distanceKm: distKm,
        score: finalScore,
        nearMisses,
        tollsCleared,
        aesFlashes,
        crashes,
        tngSpentRm: Math.round(tngSpent * 100) / 100,
        topSpeedKmh: Math.round(topSpeedKmh),
        isNewPb,
        rewardRm,
      };
      setSummary(res);
      onFinishRef.current(res, curTng);
    };

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      if (pausedRef.current || finished) {
        scene.updateFrame({
          playerX,
          playerZ: state.distanceM,
          playerSpeedMs: 0,
          playerSteerYaw: steerYaw,
          playerRpmNorm: 0,
          playerThrottle: 0,
          playerBoost: 0,
          playerFlame: 0,
          playerEvActive: evActive,
          tollZ: nextTollZ,
          rnrZ: nextRnrZ,
          aesZ: nextAesZ,
          traffic,
          dt: 0,
        });
        return;
      }

      const snap = input.consumeSnapshot();
      if (snap.tapTngPressed) {
        cardTappedForPlaza = true;
      }

      // Malaysian "Bagi High Beam" flash — signals front car to blink left & yield left
      if (highBeamPulseTimer > 0) {
        highBeamPulseTimer = Math.max(0, highBeamPulseTimer - dt);
      }
      if (highBeamHoldCheckCooldown > 0) {
        highBeamHoldCheckCooldown = Math.max(0, highBeamHoldCheckCooldown - dt);
      }
      if (snap.highBeamPressed || (snap.highBeam && highBeamHoldCheckCooldown <= 0)) {
        if (snap.highBeamPressed) {
          highBeamPulseTimer = 0.55;
          audio.playHighBeamClick();
        }
        highBeamHoldCheckCooldown = 0.45;
        const yieldRes = tryTriggerHighBeamYield(playerX, state.distanceM, traffic);
        if (yieldRes.status === 'yielding') {
          setBanner('HIGH BEAM! FRONT CAR SIGNALS LEFT', 'cyan', 1.6);
        } else if (yieldRes.status === 'already_leftmost' && snap.highBeamPressed) {
          setBanner('CAR ALREADY IN LEFTMOST LANE', 'amber', 1.2);
        } else if (yieldRes.status === 'left_lane_blocked' && snap.highBeamPressed) {
          setBanner('LEFT LANE FULL — CAR CANNOT YIELD', 'amber', 1.2);
        }
      }
      const highBeamActive = snap.highBeam || highBeamPulseTimer > 0;

      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) banner = null;
      }
      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) combo = 1;
      }
      setAesFlashAlpha((prev) => (prev > 0.01 ? Math.max(0, prev - dt * 2.4) : 0));

      // Emergency Top-Up hold freezes car briefly if TnG hit RM 0
      const holdingForEmergency = emergencyHoldS > 0;
      if (holdingForEmergency) {
        emergencyHoldS = Math.max(0, emergencyHoldS - dt);
        state = { ...state, speedMs: Math.max(0, state.speedMs - 25 * dt) };
      } else {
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
      }

      // Highway gentler fuel/battery drain so 5–10km sprints feel exhilarating
      if (isEv) {
        state.batteryPct = Math.min(100, state.batteryPct + 0.06 * dt);
      } else {
        state.fuelPct = Math.min(100, state.fuelPct + 0.03 * dt);
      }

      const speedKmh = state.speedMs * 3.6;
      if (speedKmh > topSpeedKmh) topSpeedKmh = speedKmh;

      // High-speed streak scoring
      if (speedKmh > 130) {
        score += (speedKmh - 120) * 0.25 * combo * dt;
      }

      // Lateral steering (camera at -Z looking +Z -> +X is LEFT, -X is RIGHT)
      const latSpeed = (5.8 + Math.min(4.8, state.speedMs * 0.1)) * dt;
      playerX -= snap.steer * latSpeed;
      const targetYaw = -snap.steer * 0.14;
      steerYaw = Math.max(-0.32, Math.min(0.32, steerYaw + (targetYaw - steerYaw) * Math.min(1, dt * 10)));

      // Solid steel guardrail collision (relaxes left side inside R&R bay)
      const inRnrZone = Math.abs(state.distanceM - nextRnrZ) < 28;
      const railHit = resolveHighwayGuardrailCollision(
        playerX,
        playerCar.visual.width * 0.5,
        state.speedMs,
        inRnrZone
      );
      if (railHit.collided) {
        playerX = railHit.playerX;
        state = { ...state, speedMs: railHit.playerSpeedMs };
        steerYaw = Math.max(-0.28, Math.min(0.28, railHit.yawImpulse));
        scene.emitCollisionSparks(railHit.contactX, 0.58, state.distanceM, railHit.sparkDirX, -0.6, 12);
        scene.triggerImpactShake(0.16);
        audio.playScrapeSparks();
      }

      // Solid Plaza Tol concrete booth islands & stalled blocked-lane car
      if (Math.abs(state.distanceM - nextTollZ) < 16) {
        const blockedLaneIdx = tollLanes.indexOf('blocked');
        const tollHit = resolveTollPlazaObstacleCollision({
          playerX,
          playerZ: state.distanceM,
          playerWidth: playerCar.visual.width,
          playerLength: playerCar.visual.length,
          playerSpeedMs: state.speedMs,
          tollZ: nextTollZ,
          blockedLaneIdx,
        });
        if (tollHit.collided) {
          playerX = tollHit.playerX;
          state = {
            ...state,
            distanceM: tollHit.playerZ,
            speedMs: tollHit.playerSpeedMs,
          };
          steerYaw = Math.max(-0.32, Math.min(0.32, steerYaw + tollHit.yawImpulse));
          scene.emitCollisionSparks(
            tollHit.contactX,
            tollHit.contactY,
            tollHit.contactZ,
            tollHit.sparkDirX,
            tollHit.sparkDirZ,
            18
          );
          scene.triggerImpactShake(0.3);
          audio.playImpactThud();
          audio.playScrapeSparks();
          if (tollHit.obstacle === 'blocked_car') {
            setBanner('STALLED CAR HIT! SWITCH LANE', 'rose', 1.4);
          } else {
            setBanner('TOLL BOOTH IMPACT!', 'rose', 1.1);
          }
        }
      }

      // Update traffic & solid car-to-car collisions (zero ghosting!) / near-misses
      for (let i = 0; i < traffic.length; i++) {
        const t = traffic[i];
        t.z += t.speedMs * dt;
        t.hitCooldownS = Math.max(0, t.hitCooldownS - dt);
        t.wobbleTimer = Math.max(0, t.wobbleTimer - dt);
        t.hazardTimer = Math.max(0, t.hazardTimer - dt);
        if (Math.abs(t.lateralVelMs) > 0.05) {
          t.x = Math.max(-6.8, Math.min(6.8, t.x + t.lateralVelMs * dt));
          t.lateralVelMs *= Math.exp(-dt * 6);
        }
        stepTrafficYield(t, dt);

        // Recycle behind player
        if (t.z < state.distanceM - 28) {
          const recycled = spawnTrafficAt(t.id, state.distanceM + 260 + Math.random() * 140);
          traffic[i] = recycled;
          continue;
        }
        // Keep traffic out of active toll plaza apron
        if (Math.abs(t.z - nextTollZ) < 42) {
          t.z += 65;
        }

        const hit = resolveHighwayTrafficCollision({
          playerX,
          playerZ: state.distanceM,
          playerWidth: playerCar.visual.width,
          playerLength: playerCar.visual.length,
          playerSpeedMs: state.speedMs,
          traffic: t,
        });

        if (hit.collided) {
          playerX = hit.playerX;
          state = {
            ...state,
            distanceM: hit.playerZ,
            speedMs: hit.playerSpeedMs,
          };
          steerYaw = Math.max(-0.32, Math.min(0.32, steerYaw + hit.yawImpulse));
          scene.emitCollisionSparks(
            hit.contactX,
            hit.contactY,
            hit.contactZ,
            hit.sparkDirX,
            hit.sparkDirZ,
            hit.kind === 'rear_end' ? 20 : 14
          );
          if (hit.shouldPenalize) {
            crashes += 1;
            combo = 1;
            score = Math.max(0, score - 250);
            scene.triggerImpactShake(hit.kind === 'rear_end' ? 0.34 : 0.22);
            audio.playImpactThud();
            audio.playScrapeSparks();
            setBanner(
              hit.kind === 'rear_end' ? 'REAR-END CRASH! -250' : 'SIDE-SWIPE! -250',
              'rose',
              1.2
            );
          }
        } else {
          const dx = Math.abs(playerX - t.x);
          const dz = Math.abs(state.distanceM - t.z);
          const hitX = (t.width + playerCar.visual.width) * 0.48;
          const hitZ = (t.length + playerCar.visual.length) * 0.48;
          if (
            !t.nearMissed &&
            t.hitCooldownS <= 0 &&
            speedKmh > 120 &&
            dz < hitZ + 2.2 &&
            dx >= hitX &&
            dx < hitX + 1.35 &&
            t.z < state.distanceM + 1.5
          ) {
            t.nearMissed = true;
            nearMisses += 1;
            combo = Math.min(5, combo + 1);
            comboTimer = 4.2;
            const pts = 150 * combo;
            score += pts;
            state = addBoostCharge(state, 0.18);
            setBanner(`NEAR MISS x${combo}! +${pts} · +BOOST`, 'cyan', 1.0);
          }
        }
      }

      // Toll Plaza evaluation
      const distToToll = nextTollZ - state.distanceM;
      const activeLane = getHighwayLaneIndexFromX(playerX);
      const laneType = tollLanes[activeLane];

      if (!tollResolved && distToToll <= 5 && distToToll >= -8) {
        const res = evaluateTollPass(laneType, speedKmh, cardTappedForPlaza, curTng);
        if (res.status === 'need_card_tap' && state.speedMs < 5) {
          // Wait gently inside TnG lane while player taps button
          state = { ...state, speedMs: 0 };
          setBanner(res.message, 'amber', 0.4);
        } else if (res.status === 'pass') {
          tollResolved = true;
          tollsCleared += 1;
          curTng = res.newBalance;
          tngSpent += res.feeDeducted;
          score += res.scoreBonus;
          state = addBoostCharge(state, 0.25);
          scene.setGateOpen(activeLane, true);
          audio.playTngBeep();
          if (res.emergencyTopUp) {
            emergencyHoldS = 3.0;
            setBanner(res.message, 'amber', 3.0);
          } else {
            setBanner(res.message, 'emerald', 2.0);
          }
        } else if (res.status === 'blocked_crash' || res.status === 'overspeed') {
          tollResolved = true;
          crashes += 1;
          score = Math.max(0, score + res.scoreBonus);
          state = { ...state, speedMs: state.speedMs * 0.35 };
          scene.setGateOpen(activeLane, true);
          scene.triggerImpactShake();
          audio.playImpactThud();
          setBanner(res.message, 'rose', 2.2);
        }
      }

      // Advance to next toll plaza after passing current one
      if (state.distanceM > nextTollZ + 45) {
        plazaIndex += 1;
        nextTollZ += TOLL_INTERVAL_M;
        tollLanes = generateTollPlazaLanes(plazaIndex);
        tollResolved = false;
        cardTappedForPlaza = false;
        scene.setTollLanes(tollLanes);
      }

      // R&R Refuel / DC Fast-Charge pit lane
      if (Math.abs(state.distanceM - nextRnrZ) < 24 && playerX < -6.1) {
        if (isEv) state.batteryPct = Math.min(100, state.batteryPct + 42 * dt);
        else state.fuelPct = Math.min(100, state.fuelPct + 42 * dt);
        setBanner(isEv ? 'DC FAST CHARGING ⚡' : 'R&R REFUELING ⛽', 'emerald', 0.45);
      }
      if (state.distanceM > nextRnrZ + 55) {
        nextRnrZ += RNR_INTERVAL_M;
      }

      // AES Speed Camera trap
      if (!aesPassedForCycle && state.distanceM >= nextAesZ) {
        aesPassedForCycle = true;
        const aes = evaluateAesCamera(speedKmh);
        if (aes.flashed) {
          aesFlashes += 1;
          score += aes.styleBonus;
          setAesFlashAlpha(0.75);
          audio.playAesFlash();
          setBanner(aes.message, 'amber', 2.2);
        }
      }
      if (state.distanceM > nextAesZ + 60) {
        nextAesZ += AES_INTERVAL_M;
        aesPassedForCycle = false;
      }

      // Completion / Out-of-energy checks
      if (state.distanceM >= targetDistM) {
        finishRun(true, false);
        return;
      }
      if ((isEv && state.batteryPct <= 0.1) || (!isEv && state.fuelPct <= 0.1)) {
        finishRun(false, true);
        return;
      }

      const redline = isEv && !evActive ? playerCar.redlineRpm : perf.effectiveRedlineRpm;
      const rpmNorm = Math.max(0, Math.min(1, state.rpm / Math.max(1000, redline)));

      scene.updateFrame({
        playerX,
        playerZ: state.distanceM,
        playerSpeedMs: state.speedMs,
        playerSteerYaw: steerYaw,
        playerRpmNorm: rpmNorm,
        playerThrottle: snap.throttle,
        playerBoost: state.boostBar,
        playerFlame: state.flameIntensity,
        playerEvActive: evActive,
        playerBoosting: state.boostActive,
        playerBraking: snap.brake > 0.1,
        playerHighBeam: highBeamActive,
        tollZ: nextTollZ,
        rnrZ: nextRnrZ,
        aesZ: nextAesZ,
        traffic,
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
          wheelspin: state.wheelspinRatio,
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
        const showTngTap =
          !tollResolved && laneType === 'tng_card' && distToToll > -8 && distToToll < 95;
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
          speedKmh,
          rpm: state.rpm,
          gear: state.gear,
          score: Math.round(score),
          combo,
          distanceKm: state.distanceM / 1000,
          tngBalance: curTng,
          fuelPct: state.fuelPct,
          batteryPct: state.batteryPct,
          powerKwNow,
          boostBar: state.boostBar,
          boostHeat: state.boostHeat,
          boostCharge: state.boostCharge,
          boostActive: state.boostActive,
          wheelspinRatio: state.wheelspinRatio,
          tollDistanceM: Math.max(0, Math.round(distToToll)),
          tollLanes,
          activeLane,
          showTngTap,
          highBeamActive,
          emergencyHoldS,
          banner,
          bannerTone,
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
    perf,
    tngBalance,
    bestHighwayScore,
    timeOfDay,
    graphics,
    cycleCamera,
    togglePause,
  ]);

  const showTollStrip = hud.tollDistanceM <= 1050;
  const isEv = playerCar.powertrain === 'ev';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#050912]">
      <div ref={containerRef} className="fixed inset-0 h-full w-full touch-lock" />

      {/* AES White Flash Overlay */}
      {aesFlashAlpha > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-30 bg-white"
          style={{ opacity: aesFlashAlpha }}
        />
      )}

      {/* Highway HUD */}
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-pad-top safe-pad-bottom safe-pad-x">
        <div className="flex flex-col gap-1.5">
          {/* Top bar */}
          <div className="flex items-start justify-between gap-2">
            <div className="glass-chip flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold">
              <span className="font-mono text-amber-300">{hud.score.toLocaleString()}</span>
              {hud.combo > 1 && (
                <span className="rounded bg-cyan-500 px-1 text-[9px] font-black text-slate-950">
                  x{hud.combo}
                </span>
              )}
              <span className="text-slate-400">
                {hud.distanceKm.toFixed(2)}
                {config.lengthMode !== 'endless'
                  ? `/${config.lengthMode}`
                  : ' km'}
              </span>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <div className="glass-chip hidden items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-bold text-sky-300 xs:flex">
                <CreditCard className="h-3.5 w-3.5" />
                <span>{formatRm(hud.tngBalance, 2)}</span>
              </div>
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

          {/* 4-Lane Touch 'n Go Gantry Warning Strip */}
          {showTollStrip && (
            <div className="glass-panel mx-auto flex w-full max-w-sm flex-col gap-1 rounded-xl px-2.5 py-1.5">
              <div className="flex items-center justify-between text-[10px] font-black uppercase">
                <span className="text-sky-300">Plaza Tol Ahead</span>
                <span className="font-mono text-amber-300">{hud.tollDistanceM} m</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {hud.tollLanes.map((lt, idx) => {
                  const meta = TOLL_LANE_META[lt];
                  const active = idx === hud.activeLane;
                  return (
                    <div
                      key={`${idx}-${lt}`}
                      className={`rounded-md py-0.5 text-center text-[9px] font-black ${
                        active ? 'ring-2 ring-white' : 'opacity-75'
                      }`}
                      style={{
                        backgroundColor: meta.colorHex,
                        color: lt === 'smarttag' ? '#09090b' : '#ffffff',
                      }}
                    >
                      {meta.shortLabel}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Event Banner */}
          {hud.banner && (
            <div
              className={`mx-auto rounded-xl border px-3 py-1 text-center text-[11px] font-black tracking-wide uppercase backdrop-blur-md shadow-lg ${
                hud.bannerTone === 'emerald'
                  ? 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100'
                  : hud.bannerTone === 'rose'
                    ? 'border-rose-300/70 bg-rose-500/30 text-rose-100'
                    : hud.bannerTone === 'amber'
                      ? 'border-amber-300/70 bg-amber-500/25 text-amber-100'
                      : 'border-cyan-300/70 bg-cyan-500/25 text-cyan-100'
              }`}
            >
              {hud.banner}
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
          />
        </div>
      </div>

      {!paused && !summary && (
        <TouchControls
          showSteering={true}
          steeringMode={steeringMode}
          showManualPaddles={playerTuning.manualMode}
          showTngTap={hud.showTngTap}
          showHighBeam={true}
          highBeamActive={hud.highBeamActive}
          isEv={isEv}
          boostLabel={getBoostModeLabel(playerCar)}
          boostCharge={hud.boostCharge}
          boostActive={hud.boostActive}
          onHighBeam={(active) => {
            audioRef.current?.unlock();
            inputRef.current?.setTouchHighBeam(active);
          }}
          onHighBeamTap={() => {
            audioRef.current?.unlock();
            inputRef.current?.triggerHighBeamTap();
          }}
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
          onTapTng={() => inputRef.current?.triggerTapTng()}
        />
      )}

      {/* Pause Overlay */}
      {paused && !summary && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-xs rounded-3xl p-5 text-center shadow-2xl">
            <h2 className="text-lg font-black text-white uppercase">Paused</h2>
            <div className="mt-4 space-y-2">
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
                <RotateCcw className="h-4 w-4" /> Restart Run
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

      {/* Post-Run Summary */}
      {summary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md rounded-3xl p-5 shadow-2xl">
            <div className="rounded-2xl border border-emerald-400/45 bg-emerald-500/15 p-3.5 text-center">
              <p className="text-xl font-black text-emerald-100 uppercase">
                {summary.outOfEnergy
                  ? isEv
                    ? 'BATTERY EMPTY!'
                    : 'OUT OF FUEL!'
                  : 'HIGHWAY COMPLETE'}
              </p>
              {summary.isNewPb && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                  <Trophy className="h-3 w-3" /> New High Score!
                </span>
              )}
              <p className="mt-1.5 font-mono text-xs font-bold text-amber-300">
                + {formatRm(summary.rewardRm)} earned
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <Tile label="Score" value={summary.score.toLocaleString()} />
              <Tile label="Distance" value={`${summary.distanceKm.toFixed(2)} km`} />
              <Tile label="Near Misses" value={`${summary.nearMisses}`} />
              <Tile label="Tolls Cleared" value={`${summary.tollsCleared}`} />
              <Tile label="AES Flashes" value={`${summary.aesFlashes}`} />
              <Tile label="Top Speed" value={`${summary.topSpeedKmh} km/h`} />
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleRestart}
                className="flex-1 cursor-pointer rounded-xl bg-cyan-500 py-2.5 text-xs font-black text-slate-950"
              >
                Drive Again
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

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 px-3 py-2">
      <p className="text-[10px] text-slate-400">{label}</p>
      <p className="font-mono text-sm font-black text-white">{value}</p>
    </div>
  );
}
