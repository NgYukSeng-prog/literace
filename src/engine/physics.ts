import type { CarSpec, TuningConfig } from '../types';
import {
  AIR_DENSITY,
  computeBasePerformance,
  evaluateTorqueCurveNm,
  getTractionFactor,
  GRAVITY,
  ROLLING_RESISTANCE_COEFF,
  type BasePerformance,
  type ComputedPerformance,
} from './tuning';

export interface VehicleState {
  speedMs: number;
  distanceM: number;
  rpm: number;
  gear: number; // 1-based gear index
  shiftCooldownSec: number;
  perfectShiftTimerSec: number;
  boostBar: number;
  boostHeat: number; // 0..1 (heat soak > 0.85 reduces boost)
  boostCharge: number; // 0..1 universal Boost charge (all 42 cars)
  boostActive: boolean;
  boostAutoTimerSec: number; // automatic 2.5s surge on single tap/click
  batteryPct: number; // 0..100 (EV & Hybrid)
  fuelPct: number; // 0..100 (ICE / Diesel / Hybrid)
  wheelspinRatio: number; // 0..1
  accelMs2: number;
  gForce: number;
  bovTrigger: number; // one-frame event strength 0..1
  backfireTrigger: number; // one-frame event strength 0..1
  flameIntensity: number; // decaying visual flame 0..1
  overrunTimerSec: number;
  prevThrottle: number;
  revBounceTimer: number;
  simulatedEShiftKick: number;
}

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  boostButton: boolean;
  boostTap?: boolean;
  shiftUp?: boolean;
  shiftDown?: boolean;
}

export interface StandingRunResult {
  zeroTo100s: number;
  zeroTo200s: number | null;
  quarterMileS: number;
  quarterMileTrapKmh: number;
  sixtyFtS: number;
}

const QUARTER_MILE_M = 402.336;
const SIXTY_FT_M = 18.288;

export function createInitialVehicleState(perf: BasePerformance): VehicleState {
  return {
    speedMs: 0,
    distanceM: 0,
    rpm: perf.idleRpm,
    gear: 1,
    shiftCooldownSec: 0,
    perfectShiftTimerSec: 0,
    boostBar: perf.isSupercharged ? perf.maxBoostBar * 0.25 : 0,
    boostHeat: 0,
    boostCharge: 1.0,
    boostActive: false,
    boostAutoTimerSec: 0,
    batteryPct: 100,
    fuelPct: 100,
    wheelspinRatio: 0,
    accelMs2: 0,
    gForce: 0,
    bovTrigger: 0,
    backfireTrigger: 0,
    flameIntensity: 0,
    overrunTimerSec: 0,
    prevThrottle: 0,
    revBounceTimer: 0,
    simulatedEShiftKick: 0,
  };
}

function getShiftDelaySec(car: CarSpec, tuning: TuningConfig): number {
  if (car.powertrain === 'ev') {
    return car.hasSimulatedEShift ? 0.08 : 0;
  }
  if (car.transmission === 'SingleSpeed') return 0;
  if (car.transmission === 'CVT') return 0.06;
  if (car.transmission === 'DCT' || car.transmission === 'DSG') return 0.09;
  if (tuning.manualMode) return 0.16;
  return 0.2;
}

export function stepVehiclePhysics(
  state: VehicleState,
  input: VehicleInput,
  car: CarSpec,
  tuning: TuningConfig,
  perf: BasePerformance,
  rawDt: number
): VehicleState {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const throttle = Math.max(0, Math.min(1, input.throttle));
  const brake = Math.max(0, Math.min(1, input.brake));

  const next: VehicleState = {
    ...state,
    bovTrigger: 0,
    backfireTrigger: 0,
    flameIntensity: Math.max(0, state.flameIntensity - dt * 4.5),
    shiftCooldownSec: Math.max(0, state.shiftCooldownSec - dt),
    perfectShiftTimerSec: Math.max(0, state.perfectShiftTimerSec - dt),
    boostAutoTimerSec: Math.max(0, state.boostAutoTimerSec - dt),
    simulatedEShiftKick: Math.max(0, state.simulatedEShiftKick - dt * 5),
    prevThrottle: throttle,
  };

  // Universal Tap-or-Hold Boost logic (works on ALL 42 cars!)
  if (input.boostTap && next.boostCharge >= 0.25) {
    next.boostAutoTimerSec = 2.5;
  }
  const canContinueBoost = state.boostActive || next.boostCharge >= 0.25;
  const wantBoost =
    next.boostAutoTimerSec > 0 || (input.boostButton && canContinueBoost);
  if (wantBoost && next.boostCharge > 0.01) {
    next.boostActive = true;
    next.boostCharge = Math.max(0, next.boostCharge - 0.34 * dt);
    if (next.boostCharge <= 0.01) {
      next.boostActive = false;
      next.boostAutoTimerSec = 0;
    }
    next.flameIntensity = Math.max(next.flameIntensity, 0.9);
  } else {
    next.boostActive = false;
    next.boostCharge = Math.min(1, next.boostCharge + 0.145 * dt);
  }

  const isEv = car.powertrain === 'ev';
  const maxGear = perf.gearRatios.length;
  const wheelR = Math.max(0.2, car.visual.wheelRadius);
  const redline = perf.effectiveRedlineRpm;

  // Handle Manual shifting
  if (tuning.manualMode || (isEv && car.hasSimulatedEShift && tuning.manualMode)) {
    if (input.shiftUp && next.gear < maxGear && next.shiftCooldownSec <= 0) {
      const inPerfectBand = next.rpm >= redline * 0.88 && next.rpm <= redline * 1.01;
      next.gear += 1;
      next.shiftCooldownSec = getShiftDelaySec(car, tuning);
      if (inPerfectBand) {
        next.perfectShiftTimerSec = 0.65;
      }
      if (next.boostBar > 0.35) {
        next.bovTrigger = Math.min(1, next.boostBar / 1.4);
      }
      if (
        tuning.soundProfile === 'straight_pipe' ||
        tuning.soundProfile === 'big_turbo_flutter' ||
        (isEv && tuning.soundProfile === 'n_active_exhaust')
      ) {
        next.backfireTrigger = inPerfectBand ? 1.0 : 0.65;
        next.flameIntensity = Math.max(next.flameIntensity, next.backfireTrigger);
      }
      if (isEv && car.hasSimulatedEShift) next.simulatedEShiftKick = 1;
    } else if (input.shiftDown && next.gear > 1 && next.shiftCooldownSec <= 0) {
      next.gear -= 1;
      next.shiftCooldownSec = getShiftDelaySec(car, tuning) * 0.7;
      if (tuning.soundProfile === 'straight_pipe' || tuning.soundProfile === 'n_active_exhaust') {
        next.backfireTrigger = 0.55;
        next.flameIntensity = Math.max(next.flameIntensity, 0.55);
      }
    }
  } else if (maxGear > 1 && next.shiftCooldownSec <= 0) {
    // Automatic / DCT / CVT / Simulated e-Shift upshift, coast-upshift, kickdown & downshift
    const preGearRatio = perf.gearRatios[Math.max(0, Math.min(maxGear - 1, next.gear - 1))];
    const preCoupledRpm = (next.speedMs / (2 * Math.PI * wheelR)) * 60 * preGearRatio * perf.finalDrive;

    if (
      ((throttle >= 0.55 && next.rpm >= redline * 0.94) ||
        (throttle > 0.05 && throttle < 0.55 && next.rpm >= redline * 0.48 && next.speedMs > 5.0)) &&
      next.gear < maxGear
    ) {
      next.gear += 1;
      next.shiftCooldownSec = getShiftDelaySec(car, tuning);
      if (next.boostBar > 0.4) {
        next.bovTrigger = Math.min(1, next.boostBar / 1.6);
      }
      if (
        tuning.soundProfile === 'straight_pipe' ||
        (isEv && tuning.soundProfile === 'n_active_exhaust')
      ) {
        next.backfireTrigger = 0.75;
        next.flameIntensity = Math.max(next.flameIntensity, 0.75);
      }
      if (isEv && car.hasSimulatedEShift) next.simulatedEShiftKick = 0.8;
    } else if (
      throttle <= 0.05 &&
      next.rpm > redline * 0.62 &&
      next.gear < maxGear &&
      next.speedMs > 6.5
    ) {
      // Coast-upshift on lift-off so cruising settles smoothly around 1,800-2,300 RPM
      next.gear += 1;
      next.shiftCooldownSec = 0.22;
      if (next.boostBar > 0.35) {
        next.bovTrigger = Math.max(next.bovTrigger, Math.min(1, next.boostBar / 1.6));
      }
    } else if (
      throttle > 0.85 &&
      preCoupledRpm < Math.max(1500, redline * 0.25) &&
      next.gear > 1
    ) {
      // Only kick down when truly lugging so re-pressing W at ~2,000 RPM pulls linearly in gear
      const lowerRatio = perf.gearRatios[Math.max(0, next.gear - 2)];
      const lowerCoupledRpm =
        (next.speedMs / (2 * Math.PI * wheelR)) * 60 * lowerRatio * perf.finalDrive;
      if (lowerCoupledRpm < redline * 0.72) {
        next.gear -= 1;
        next.shiftCooldownSec = 0.14;
      }
    } else if (next.speedMs < 1.5 && next.gear > 1) {
      next.gear = 1;
      next.shiftCooldownSec = 0.08;
    } else if (
      preCoupledRpm < Math.max(1300, redline * 0.21) &&
      next.gear > 1 &&
      next.speedMs > 1.5
    ) {
      next.gear -= 1;
      next.shiftCooldownSec = 0.08;
    }
  }

  // Update RPM from wheel speed + active gear ratio
  const activeGearRatio = perf.gearRatios[Math.max(0, Math.min(maxGear - 1, next.gear - 1))];
  const totalRatio = activeGearRatio * perf.finalDrive;
  const wheelRpm = (next.speedMs / (2 * Math.PI * wheelR)) * 60;
  const coupledRpm = wheelRpm * totalRatio;

  let targetRpm: number;
  if (isEv && !car.hasSimulatedEShift) {
    targetRpm = Math.min(redline, Math.max(0, throttle > 0.05 ? coupledRpm : coupledRpm * 0.72));
  } else if (throttle > 0.05) {
    // Gentle clutch-engagement floor only near standstill (< 7 m/s) so pressing W climbs
    // smoothly and linearly from idle/2,000 RPM instead of snapping to 4,000 RPM
    const slipBlend = Math.max(0, 1 - next.speedMs / 7);
    const launchFloor =
      perf.idleRpm + throttle * slipBlend * (Math.min(1850, redline * 0.28) - perf.idleRpm);
    const loadLead =
      throttle *
        (car.transmission === 'CVT' ? 320 : 120) *
        (1 - Math.min(0.65, next.speedMs / 40)) +
      next.wheelspinRatio * 650;
    targetRpm = Math.min(
      redline * 1.02,
      Math.max(perf.idleRpm, launchFloor, coupledRpm + loadLead)
    );
  } else {
    // Off-throttle drivetrain unload: clutch smoothly releases toward idle at low speed,
    // and unloaded coasting RPM drops smoothly toward ~1,500-2,200 RPM
    const clutchFactor = Math.max(0, Math.min(1, (next.speedMs - 1.5) / 4.5));
    targetRpm = Math.min(
      redline * 1.02,
      Math.max(perf.idleRpm, coupledRpm * 0.72 * clutchFactor)
    );
  }

  // Realistic gradual, linear flywheel climb & smooth deceleration decay
  if (targetRpm >= state.rpm) {
    const tauUp = isEv ? 0.06 : 0.24;
    const maxClimbPerSec = isEv ? 12000 : 2100 + next.wheelspinRatio * 1800;
    const rawDelta = (targetRpm - state.rpm) * (1 - Math.exp(-dt / tauUp));
    const maxStep = maxClimbPerSec * dt;
    next.rpm = state.rpm + Math.min(rawDelta, maxStep);
  } else {
    const tauDown = isEv ? 0.14 : 0.26;
    const maxDropPerSec = isEv ? 10000 : 2800;
    const rawDrop = (state.rpm - targetRpm) * (1 - Math.exp(-dt / tauDown));
    const maxDrop = maxDropPerSec * dt;
    next.rpm = state.rpm - Math.min(rawDrop, maxDrop);
  }
  next.rpm = isEv && !car.hasSimulatedEShift
    ? Math.max(0, Math.min(redline, next.rpm))
    : Math.max(perf.idleRpm, Math.min(redline * 1.02, next.rpm));

  // Turbo / Supercharger boost spool & heat soak (progressive pre-spool from low RPM)
  if (perf.isSupercharged) {
    const target = perf.maxBoostBar * throttle;
    next.boostBar += (target - next.boostBar) * (1 - Math.exp(-dt / Math.max(0.03, perf.spoolTauSec)));
  } else if (perf.hasTurbo) {
    const spoolSpan = Math.max(450, perf.spoolThresholdRpm - perf.idleRpm + 350);
    const spoolReady = Math.max(0, Math.min(1, (next.rpm - (perf.idleRpm + 200)) / spoolSpan));
    const heatSoakPenalty = next.boostHeat > 0.85 ? 1 - ((next.boostHeat - 0.85) / 0.15) * 0.25 : 1;
    const overboost = next.boostActive ? 1.18 : 1.0;
    const targetBoost =
      throttle > 0.08
        ? perf.maxBoostBar * throttle * (0.22 + 0.78 * spoolReady) * overboost * heatSoakPenalty
        : 0;
    const tau = targetBoost > next.boostBar ? perf.spoolTauSec : 0.11;
    next.boostBar += (targetBoost - next.boostBar) * (1 - Math.exp(-dt / Math.max(0.03, tau)));

    // BOV trigger on sudden throttle lift-off
    if (state.prevThrottle > 0.45 && throttle < 0.15 && state.boostBar > 0.35) {
      next.bovTrigger = Math.max(next.bovTrigger, Math.min(1, state.boostBar / 1.4));
    }

    // Heat accumulation at high boost
    if (next.boostBar > 1.0 && throttle > 0.6) {
      next.boostHeat = Math.min(1, next.boostHeat + dt * 0.045 * (next.boostBar - 0.8));
    } else {
      next.boostHeat = Math.max(0, next.boostHeat - dt * 0.08);
    }
  } else {
    next.boostBar = 0;
    next.boostHeat = Math.max(0, next.boostHeat - dt * 0.12);
  }

  // Overrun crackles on lift-off
  if (state.prevThrottle > 0.5 && throttle < 0.1 && next.rpm > redline * 0.45) {
    next.overrunTimerSec = 0.65;
  }
  if (next.overrunTimerSec > 0 && !isEv) {
    next.overrunTimerSec = Math.max(0, next.overrunTimerSec - dt);
    if (tuning.soundProfile === 'straight_pipe' && throttle < 0.1 && Math.sin(next.overrunTimerSec * 37) > 0.78) {
      next.backfireTrigger = Math.max(next.backfireTrigger, 0.75);
      next.flameIntensity = Math.max(next.flameIntensity, 0.85);
    }
  }

  // Compute drive torque & force at wheels
  const shiftCut = next.shiftCooldownSec > 0 && maxGear > 1 ? 0.15 : 1.0;
  const perfectBonus = next.perfectShiftTimerSec > 0 ? 1.12 : 1.0;
  const overboostMult = next.boostActive ? 1.24 : 1.0;

  const rawTorqueNm = evaluateTorqueCurveNm(
    car,
    tuning,
    perf,
    next.rpm,
    next.boostBar,
    next.speedMs
  );
  const evDriveRatio = car.hasSimulatedEShift ? 8.8 : totalRatio;
  const peakWheelForceEv = (perf.peakTorqueNm * evDriveRatio * perf.drivetrainEfficiency) / wheelR;
  const powerWheelForceEv =
    (perf.effectiveMotorKw * 1000 * perf.drivetrainEfficiency) / Math.max(0.5, next.speedMs);
  const lowSpeedTorqueMult =
    !isEv && throttle > 0.1 ? 1 + 0.18 * Math.max(0, 1 - next.speedMs / 12) : 1;
  const wheelForceRaw = isEv
    ? Math.min(peakWheelForceEv, powerWheelForceEv) *
      throttle *
      shiftCut *
      perfectBonus *
      overboostMult
    : (rawTorqueNm *
        throttle *
        lowSpeedTorqueMult *
        totalRatio *
        perf.drivetrainEfficiency *
        shiftCut *
        perfectBonus *
        overboostMult) /
      wheelR;

  // Traction cap with weight transfer & drivetrain grip (Boost engages launch traction control!)
  const normalForce = perf.curbWeightKg * GRAVITY;
  const boostGripMult = next.boostActive ? 1.2 : 1.0;
  const gripLimitN =
    normalForce * perf.tireMu * getTractionFactor(perf.effectiveDrivetrain) * boostGripMult;
  let driveForceN = wheelForceRaw;

  if (wheelForceRaw > gripLimitN && gripLimitN > 0) {
    const excessRatio = (wheelForceRaw - gripLimitN) / gripLimitN;
    next.wheelspinRatio = Math.min(1, excessRatio * 0.85);
    // Slight kinetic friction drop when severely spinning tires
    const slipLoss = 1 - Math.min(0.22, excessRatio * 0.18);
    driveForceN = gripLimitN * slipLoss;
  } else {
    next.wheelspinRatio = 0;
  }

  // Resistances: aero drag, rolling resistance, braking, ICE engine braking, and EV regen
  const dragForceN = 0.5 * AIR_DENSITY * car.dragCd * car.frontalAreaM2 * next.speedMs * next.speedMs;
  const rollingForceN =
    next.speedMs > 0.05 ? ROLLING_RESISTANCE_COEFF * normalForce : 0;
  const brakeForceN = brake > 0 ? brake * normalForce * Math.min(1.25, perf.tireMu * 0.95) : 0;
  const engineBrakeForceN =
    !isEv && throttle < 0.05 && state.speedMs > 0.4
      ? (() => {
          const rpmFrac = Math.max(
            0,
            Math.min(1, (state.rpm - perf.idleRpm) / Math.max(1000, redline - perf.idleRpm))
          );
          const gearLeverage = Math.min(2.6, totalRatio / 4.2);
          const engineBrakeDecelMs2 = (0.75 + rpmFrac * 2.15) * gearLeverage;
          return engineBrakeDecelMs2 * perf.curbWeightKg;
        })()
      : 0;
  const regenForceN =
    throttle < 0.05 && next.speedMs > 0.8 && (isEv || car.powertrain === 'hybrid')
      ? perf.regenDecelMs2 * perf.curbWeightKg
      : 0;

  const netForceN =
    driveForceN - dragForceN - rollingForceN - brakeForceN - engineBrakeForceN - regenForceN;
  const accelMs2 = netForceN / perf.curbWeightKg;

  next.accelMs2 = accelMs2;
  next.gForce = accelMs2 / GRAVITY;
  next.speedMs = Math.max(0, next.speedMs + accelMs2 * dt);
  next.distanceM += ((state.speedMs + next.speedMs) * 0.5) * dt;

  // Energy consumption / regen
  if (isEv) {
    const drain = (throttle * (perf.effectiveMotorKw / 400)) * 0.12 * dt;
    const regen = regenForceN > 0 ? 0.035 * dt : 0;
    next.batteryPct = Math.max(0, Math.min(100, next.batteryPct - drain + regen));
  } else {
    const ccDrain = perf.effectiveDisplacementCc / 1500;
    const boostDrain = 1 + next.boostBar * 0.32;
    next.fuelPct = Math.max(0, next.fuelPct - throttle * ccDrain * boostDrain * 0.075 * dt);
  }

  return next;
}

/**
 * Neutral free-rev simulation for the interactive Garage "HOLD TO REV" pedal.
 * Deterministically tracks RPM surge, rev limiter bounce, turbo spool, BOV flutter & exhaust pops.
 */
export function stepFreeRevPhysics(
  state: VehicleState,
  throttle: number,
  car: CarSpec,
  tuning: TuningConfig,
  perf: BasePerformance,
  rawDt: number,
  nowSec: number
): VehicleState {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const clampedThrottle = Math.max(0, Math.min(1, throttle));
  const isEv = car.powertrain === 'ev';
  const useCombustionFeel = !isEv || tuning.soundProfile === 'n_active_exhaust';
  const redline = isEv && !useCombustionFeel ? car.redlineRpm : perf.effectiveRedlineRpm;
  const idle = isEv && !useCombustionFeel ? 0 : perf.idleRpm;

  const next: VehicleState = {
    ...state,
    bovTrigger: 0,
    backfireTrigger: 0,
    flameIntensity: Math.max(0, state.flameIntensity - dt * 4.2),
    prevThrottle: clampedThrottle,
  };

  // Free-rev inertia scaled by displacement & snappy modern throttle feel
  const revUpRate = isEv
    ? redline * 1.75
    : 6600 + (1500 / Math.max(660, perf.effectiveDisplacementCc)) * 2700;
  const revDownRate = isEv ? redline * 1.25 : 4800;

  if (clampedThrottle > 0.05) {
    next.rpm += revUpRate * clampedThrottle * dt;
    if (next.rpm >= redline) {
      // Aggressive rev-limiter bounce!
      next.revBounceTimer += dt;
      if (next.revBounceTimer >= 0.055) {
        next.revBounceTimer = 0;
        next.rpm = redline * (useCombustionFeel ? 0.935 : 0.985);
        if (
          useCombustionFeel &&
          (tuning.soundProfile === 'straight_pipe' ||
            tuning.soundProfile === 'big_turbo_flutter' ||
            tuning.soundProfile === 'n_active_exhaust' ||
            perf.hasTurbo)
        ) {
          next.backfireTrigger =
            tuning.soundProfile === 'straight_pipe' || tuning.soundProfile === 'n_active_exhaust'
              ? 1.0
              : 0.7;
          next.flameIntensity = Math.max(next.flameIntensity, next.backfireTrigger);
        }
      } else {
        next.rpm = redline;
      }
    } else {
      next.revBounceTimer = 0;
    }
  } else {
    next.rpm = Math.max(idle, next.rpm - revDownRate * dt);
    next.revBounceTimer = 0;
  }

  // Turbo spool buildup while revving under load
  if (perf.hasTurbo) {
    const spoolFactor = Math.max(0, (next.rpm - perf.spoolThresholdRpm * 0.85) / (redline * 0.55));
    const targetBoost =
      clampedThrottle > 0.1 ? perf.maxBoostBar * 0.85 * Math.min(1, spoolFactor) * clampedThrottle : 0;
    const tau = targetBoost > next.boostBar ? Math.max(0.16, perf.spoolTauSec * 0.75) : 0.11;
    next.boostBar += (targetBoost - next.boostBar) * (1 - Math.exp(-dt / tau));

    if (state.prevThrottle > 0.35 && clampedThrottle < 0.1 && state.boostBar > 0.22) {
      next.bovTrigger = Math.min(1, state.boostBar / 1.15);
    }
  } else if (perf.isSupercharged) {
    const target = perf.maxBoostBar * clampedThrottle;
    next.boostBar += (target - next.boostBar) * (1 - Math.exp(-dt / 0.06));
  } else if (tuning.soundProfile === 'big_turbo_flutter' && useCombustionFeel) {
    // Allow players testing Big Turbo Flutter profile on NA cars to hear spool + stututu
    const target = clampedThrottle > 0.1 && next.rpm > redline * 0.35 ? 1.05 * clampedThrottle : 0;
    next.boostBar += (target - next.boostBar) * (1 - Math.exp(-dt / 0.25));
    if (state.prevThrottle > 0.35 && clampedThrottle < 0.1 && state.boostBar > 0.25) {
      next.bovTrigger = Math.min(1, state.boostBar);
    }
  } else {
    next.boostBar = 0;
  }

  // Overrun crackles & exhaust flames when lifting off from high RPM
  if (state.prevThrottle > 0.35 && clampedThrottle < 0.1 && next.rpm > redline * 0.48) {
    next.overrunTimerSec =
      tuning.soundProfile === 'straight_pipe'
        ? 0.95
        : tuning.soundProfile === 'n_active_exhaust' || tuning.soundProfile === 'big_turbo_flutter'
          ? 0.65
          : 0.25;
  }

  if (next.overrunTimerSec > 0 && useCombustionFeel) {
    next.overrunTimerSec = Math.max(0, next.overrunTimerSec - dt);
    const pulse = Math.sin(nowSec * 38) * Math.sin(nowSec * 19.7);
    const threshold = tuning.soundProfile === 'straight_pipe' ? 0.45 : 0.72;
    if (clampedThrottle < 0.1 && next.rpm > redline * 0.32 && pulse > threshold) {
      const strength = tuning.soundProfile === 'straight_pipe' ? 0.95 : 0.68;
      next.backfireTrigger = Math.max(next.backfireTrigger, strength);
      next.flameIntensity = Math.max(next.flameIntensity, strength);
    }
  }

  return next;
}

/**
 * Deterministic standing-start simulation used by the live Dyno card and Vitest suite.
 */
export function simulateStandingRun(
  car: CarSpec,
  tuning: TuningConfig,
  perf: BasePerformance
): StandingRunResult {
  const dt = 0.02;
  let state = createInitialVehicleState(perf);
  let elapsed = 0;
  let zeroTo100s: number | null = null;
  let zeroTo200s: number | null = null;
  let sixtyFtS: number | null = null;
  let quarterMileS: number | null = null;
  let quarterMileTrapKmh = 0;

  while (elapsed < 28 && (quarterMileS === null || zeroTo100s === null)) {
    // Auto-shift during dyno sim even if user selected Manual so estimate reflects optimal run
    const simTuning: TuningConfig = { ...tuning, manualMode: false };
    state = stepVehiclePhysics(
      state,
      { throttle: 1, brake: 0, boostButton: false },
      car,
      simTuning,
      perf,
      dt
    );
    elapsed += dt;

    const kmh = state.speedMs * 3.6;
    if (sixtyFtS === null && state.distanceM >= SIXTY_FT_M) {
      sixtyFtS = elapsed;
    }
    if (zeroTo100s === null && kmh >= 100) {
      zeroTo100s = elapsed;
    }
    if (zeroTo200s === null && kmh >= 200) {
      zeroTo200s = elapsed;
    }
    if (quarterMileS === null && state.distanceM >= QUARTER_MILE_M) {
      quarterMileS = elapsed;
      quarterMileTrapKmh = kmh;
    }
  }

  return {
    zeroTo100s: Math.round((zeroTo100s ?? 28) * 100) / 100,
    zeroTo200s: zeroTo200s !== null ? Math.round(zeroTo200s * 100) / 100 : null,
    quarterMileS: Math.round((quarterMileS ?? 28) * 100) / 100,
    quarterMileTrapKmh: Math.round(quarterMileTrapKmh * 10) / 10,
    sixtyFtS: Math.round((sixtyFtS ?? 5) * 100) / 100,
  };
}

const perfCache = new Map<string, ComputedPerformance>();

export function computeCarPerformance(car: CarSpec, tuning: TuningConfig): ComputedPerformance {
  const key = [
    car.id,
    tuning.displacementCc,
    tuning.aspiration,
    tuning.boostBar.toFixed(2),
    tuning.hybridMap,
    tuning.motorBoostKw,
    tuning.evMap,
    tuning.regenLevel,
    tuning.awdSwap ? 1 : 0,
    tuning.manualMode ? 1 : 0,
    tuning.tires,
    tuning.weightStage,
    tuning.soundProfile,
  ].join('|');

  const cached = perfCache.get(key);
  if (cached) return cached;

  const base = computeBasePerformance(car, tuning);
  const run = simulateStandingRun(car, tuning, base);
  const full: ComputedPerformance = {
    ...base,
    estimated0to100s: run.zeroTo100s,
    estimated0to200s: run.zeroTo200s,
    estimatedQuarterMileS: run.quarterMileS,
    estimatedTrapKmh: run.quarterMileTrapKmh,
    estimatedSixtyFtS: run.sixtyFtS,
  };

  if (perfCache.size > 160) {
    perfCache.clear();
  }
  perfCache.set(key, full);
  return full;
}

export function addBoostCharge(state: VehicleState, delta: number): VehicleState {
  return {
    ...state,
    boostCharge: Math.max(0, Math.min(1, state.boostCharge + delta)),
  };
}

export function getBoostModeLabel(car: CarSpec): string {
  if (car.powertrain === 'ev') {
    return car.hasSimulatedEShift ? 'N-GRIN BOOST' : 'SPORT+ BOOST';
  }
  if (car.powertrain === 'hybrid') return 'E-BOOST';
  if (car.powertrain === 'petrol_turbo' || car.powertrain === 'diesel') return 'OVERBOOST';
  return 'NITRO SURGE';
}
