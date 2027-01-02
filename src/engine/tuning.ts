import type { CarSpec, Drivetrain, TuningConfig } from '../types';

export const CC_OPTIONS = [660, 1000, 1300, 1500, 1600, 1800, 2000, 2500, 2800, 3000] as const;

export const AIR_DENSITY = 1.225;
export const GRAVITY = 9.81;
export const ROLLING_RESISTANCE_COEFF = 0.015;

export interface DynoPoint {
  rpm: number;
  speedKmh: number;
  torqueNm: number;
  hp: number;
}

export interface BasePerformance {
  peakHp: number;
  targetPeakHp: number;
  peakTorqueNm: number;
  baseAtmoTorqueNm: number;
  curbWeightKg: number;
  powerToWeightHpPerTon: number;
  effectiveDrivetrain: Drivetrain;
  effectiveDisplacementCc: number;
  effectiveMotorKw: number;
  effectiveRedlineRpm: number;
  idleRpm: number;
  hasTurbo: boolean;
  isSupercharged: boolean;
  maxBoostBar: number;
  spoolTauSec: number;
  spoolThresholdRpm: number;
  tireMu: number;
  drivetrainEfficiency: number;
  gearRatios: number[];
  finalDrive: number;
  evBaseSpeedMs: number;
  hybridBoostTorqueNm: number;
  hybridPowerMult: number;
  regenDecelMs2: number;
  dynoPoints: DynoPoint[];
}

export interface ComputedPerformance extends BasePerformance {
  estimated0to100s: number;
  estimated0to200s: number | null;
  estimatedQuarterMileS: number;
  estimatedTrapKmh: number;
  estimatedSixtyFtS: number;
}

const TIRE_MU: Record<TuningConfig['tires'], number> = {
  street: 1.06,
  semi_slick: 1.28,
  drag_slick: 1.56,
};

const WEIGHT_REDUCTION_KG: Record<TuningConfig['weightStage'], number> = {
  0: 0,
  1: 60,
  2: 130,
};

const HYBRID_ASSIST_MULT = {
  eco: 0.78,
  normal: 1.0,
  sport_plus: 1.28,
} as const;

const EV_INVERTER_MULT = {
  eco: 0.72,
  normal: 1.0,
  sport_plus: 1.12,
  ludicrous: 1.24,
} as const;

const REGEN_DECEL_MS2 = {
  low: 1.1,
  medium: 2.3,
  high: 3.8,
} as const;

function getGearRatios(car: CarSpec, effectiveDrivetrain: Drivetrain): { ratios: number[]; finalDrive: number } {
  if (car.powertrain === 'ev') {
    if (car.hasSimulatedEShift) {
      return { ratios: [3.2, 2.25, 1.65, 1.28, 1.02, 0.84, 0.72, 0.62], finalDrive: 3.9 };
    }
    // Single-speed EV direct drive scaled to balance instant launch & 180-260 km/h top end
    const finalDrive = car.motorKw >= 300 ? 8.8 : 8.2;
    return { ratios: [1.0], finalDrive };
  }

  if (car.powertrain === 'diesel') {
    return { ratios: [3.6, 2.08, 1.38, 1.0, 0.78, 0.64], finalDrive: 3.8 };
  }

  if (car.powertrain === 'hybrid' && car.transmission === 'SingleSpeed') {
    return { ratios: [1.0], finalDrive: 7.4 };
  }

  const finalDrive = effectiveDrivetrain === 'AWD' || effectiveDrivetrain === '4WD' ? 4.25 : 4.05;
  switch (car.gears) {
    case 4:
      return { ratios: [2.85, 1.56, 1.0, 0.7], finalDrive };
    case 5:
      return { ratios: [3.38, 1.98, 1.32, 0.96, 0.74], finalDrive };
    case 6:
      return { ratios: [3.55, 2.18, 1.48, 1.12, 0.88, 0.71], finalDrive };
    case 7:
      return { ratios: [3.72, 2.34, 1.62, 1.22, 0.95, 0.77, 0.64], finalDrive };
    case 8:
    default:
      return { ratios: [3.85, 2.55, 1.85, 1.4, 1.12, 0.92, 0.78, 0.66], finalDrive };
  }
}

export function getDrivetrainEfficiency(car: CarSpec, drivetrain: Drivetrain): number {
  let base = 0.86;
  if (car.powertrain === 'ev') base = 0.93;
  else if (car.transmission === 'Manual' || car.transmission === 'DCT' || car.transmission === 'DSG') base = 0.89;
  else if (car.transmission === 'Auto') base = 0.85;
  else if (car.transmission === 'CVT') base = 0.83;

  // Slight parasitic loss on AWD compared to 2WD (compensated by huge launch grip)
  if ((drivetrain === 'AWD' || drivetrain === '4WD') && car.drivetrain !== 'AWD' && car.drivetrain !== '4WD') {
    base -= 0.02;
  }
  return base;
}

export function getTractionFactor(drivetrain: Drivetrain): number {
  switch (drivetrain) {
    case 'AWD':
    case '4WD':
      return 0.98;
    case 'RWD':
      return 0.68;
    case 'FWD':
    default:
      return 0.56;
  }
}

/**
 * Evaluates instantaneous engine / motor torque (Nm) for both the live Dyno graph and physics engine.
 */
export function evaluateTorqueCurveNm(
  car: CarSpec,
  tuning: TuningConfig,
  perf: BasePerformance,
  rpm: number,
  currentBoostBar: number,
  speedMs: number
): number {
  if (car.powertrain === 'ev') {
    // EV: 100% instant flat torque from 0 RPM / 0 km/h up to base speed, then constant-power taper
    const peakPowerWatts = perf.effectiveMotorKw * 1000;
    if (speedMs <= perf.evBaseSpeedMs) {
      return perf.peakTorqueNm;
    }
    const baseOmega = perf.evBaseSpeedMs / Math.max(0.2, car.visual.wheelRadius);
    const omega = speedMs / Math.max(0.2, car.visual.wheelRadius);
    const ratio = baseOmega / Math.max(baseOmega, omega);
    const taperTorque = perf.peakTorqueNm * ratio;
    const maxPowerTorque = (peakPowerWatts / Math.max(1, omega)) / Math.max(1, perf.finalDrive * perf.gearRatios[0]);
    return Math.min(perf.peakTorqueNm, Math.max(taperTorque * 0.98, maxPowerTorque));
  }

  const rpmNorm = Math.max(0.08, Math.min(1.05, rpm / Math.max(1000, perf.effectiveRedlineRpm)));

  // Base atmospheric torque shape across RPM (real-life strong low-end torque at 2,000 RPM)
  let shape = 0.8;
  if (car.powertrain === 'diesel') {
    // Low-RPM massive grunt strong right off idle, peak plateau ~1,400-2,600 RPM
    if (rpmNorm < 0.3) {
      shape = 0.84 + (rpmNorm / 0.3) * 0.16;
    } else if (rpmNorm <= 0.58) {
      shape = 1.0 - (rpmNorm - 0.3) * 0.1;
    } else {
      shape = Math.max(0.62, 1.0 - (rpmNorm - 0.58) * 0.9);
    }
  } else if (car.powertrain === 'hybrid') {
    // Hybrid combines flat electric assist low down with strong ICE mid-to-top pull
    const iceShape =
      rpmNorm < 0.35
        ? 0.78 + (rpmNorm / 0.35) * 0.16
        : rpmNorm <= 0.78
          ? 0.94 + ((rpmNorm - 0.35) / 0.43) * 0.06
          : Math.max(0.78, 1.0 - (rpmNorm - 0.78) * 0.8);
    const electricFade = Math.max(0, 1 - speedMs / 48); // strong e-assist up to ~170 km/h
    const baseIceTorque = perf.baseAtmoTorqueNm * iceShape;
    const boostMult = perf.maxBoostBar > 0 ? 1 + (perf.isSupercharged ? 0.46 : 0.6) * currentBoostBar : 1;
    const rawHybridTq = baseIceTorque * boostMult + perf.hybridBoostTorqueNm * electricFade * perf.hybridPowerMult;
    const hybridCap = perf.targetPeakHp > 0 ? (perf.targetPeakHp * 7127) / Math.max(1000, rpm) : Infinity;
    return Math.min(rawHybridTq, hybridCap);
  } else {
    // Petrol NA / Turbo / Supercharger
    const vtecBump =
      tuning.soundProfile === 'vtec_screamer' && rpm > 5500 ? 0.06 : 0;
    if (car.powertrain === 'petrol_turbo') {
      // Modern direct-injected turbo: flat torque table strong from ~1,800-2,000 RPM
      if (rpmNorm < 0.28) {
        shape = 0.8 + (rpmNorm / 0.28) * 0.17;
      } else if (rpmNorm <= 0.66) {
        shape = 0.97 + ((rpmNorm - 0.28) / 0.38) * 0.03;
      } else {
        shape = Math.max(0.74, 1.0 - ((rpmNorm - 0.66) / 0.38) * 0.26);
      }
    } else if (rpmNorm < 0.3) {
      // Modern Dual-VVT-i NA: punchy low-end response at 2,000 RPM
      shape = 0.78 + (rpmNorm / 0.3) * 0.12;
    } else if (rpmNorm < 0.7) {
      shape = 0.9 + ((rpmNorm - 0.3) / 0.4) * 0.1;
    } else {
      shape = Math.max(0.8, 1.0 - ((rpmNorm - 0.7) / 0.34) * 0.2);
    }
    shape += vtecBump;
  }

  // Forced induction multiplier
  let boostGain = 0.62;
  if (tuning.aspiration === 'twin_turbo') boostGain = 0.58;
  else if (tuning.aspiration === 'supercharger') boostGain = 0.46;
  else if (car.powertrain === 'diesel') boostGain = 0.52;

  const boostMult = perf.hasTurbo || perf.isSupercharged ? 1 + boostGain * Math.max(0, currentBoostBar) : 1.0;
  const rawTorque = perf.baseAtmoTorqueNm * shape * boostMult;
  const softCapTorque = perf.targetPeakHp > 0 ? (perf.targetPeakHp * 7127) / Math.max(1000, rpm) : Infinity;
  return Math.min(rawTorque, softCapTorque);
}

export function computeBasePerformance(car: CarSpec, tuning: TuningConfig): BasePerformance {
  const isEv = car.powertrain === 'ev';
  const isDiesel = car.powertrain === 'diesel';
  const isHybrid = car.powertrain === 'hybrid';

  const effectiveDrivetrain: Drivetrain = tuning.awdSwap
    ? car.drivetrain === '4WD'
      ? '4WD'
      : 'AWD'
    : car.drivetrain;

  const addedAwdWeight =
    tuning.awdSwap && car.drivetrain !== 'AWD' && car.drivetrain !== '4WD'
      ? isEv
        ? 95
        : 75
      : 0;

  let curbWeightKg = car.weightKg - WEIGHT_REDUCTION_KG[tuning.weightStage] + addedAwdWeight;

  const { ratios: gearRatios, finalDrive } = getGearRatios(car, effectiveDrivetrain);
  const drivetrainEfficiency = getDrivetrainEfficiency(car, effectiveDrivetrain);
  const tireMu = TIRE_MU[tuning.tires];

  if (isEv) {
    const awdPowerBonus =
      tuning.awdSwap && car.drivetrain !== 'AWD' && car.drivetrain !== '4WD' ? 1.12 : 1.0;
    const awdTorqueBonus =
      tuning.awdSwap && car.drivetrain !== 'AWD' && car.drivetrain !== '4WD' ? 1.15 : 1.0;
    const invMult = EV_INVERTER_MULT[tuning.evMap];

    const effectiveMotorKw = Math.round((car.motorKw + tuning.motorBoostKw) * awdPowerBonus * invMult);
    const powerScale = effectiveMotorKw / Math.max(1, car.motorKw);
    const peakTorqueNm = Math.round(car.torqueNm * (car.motorKw + tuning.motorBoostKw) / Math.max(1, car.motorKw) * awdTorqueBonus * (0.65 + 0.35 * invMult));
    const peakHp = Math.round(effectiveMotorKw * 1.34102);

    // Weight slightly increases with extra inverter/motor kW upgrade
    curbWeightKg = Math.max(520, Math.round(curbWeightKg + tuning.motorBoostKw * 0.25));

    // Base speed where motor transitions from constant-torque to constant-power
    const evDriveRatio = car.hasSimulatedEShift ? 8.8 : finalDrive * gearRatios[0];
    const peakWheelForce = (peakTorqueNm * evDriveRatio * drivetrainEfficiency) / Math.max(0.2, car.visual.wheelRadius);
    const evBaseSpeedMs = Math.max(12, Math.min(34, (effectiveMotorKw * 1000 * 0.92) / Math.max(1, peakWheelForce)));

    const basePerf: BasePerformance = {
      peakHp: Math.max(car.hp * 0.5, peakHp),
      targetPeakHp: Math.max(car.hp * 0.5, peakHp),
      peakTorqueNm: Math.max(80, peakTorqueNm),
      baseAtmoTorqueNm: 0,
      curbWeightKg,
      powerToWeightHpPerTon: Math.round((peakHp / (curbWeightKg / 1000)) * 10) / 10,
      effectiveDrivetrain,
      effectiveDisplacementCc: 0,
      effectiveMotorKw,
      effectiveRedlineRpm: car.redlineRpm,
      idleRpm: 0,
      hasTurbo: false,
      isSupercharged: false,
      maxBoostBar: 0,
      spoolTauSec: 0,
      spoolThresholdRpm: 0,
      tireMu,
      drivetrainEfficiency,
      gearRatios,
      finalDrive,
      evBaseSpeedMs,
      hybridBoostTorqueNm: 0,
      hybridPowerMult: 1,
      regenDecelMs2: REGEN_DECEL_MS2[tuning.regenLevel],
      dynoPoints: [],
    };

    // Build 24-point EV dyno curve plotted vs Speed (0..220 km/h) mapped linearly into RPM slots
    const points: DynoPoint[] = [];
    for (let i = 0; i <= 23; i++) {
      const frac = i / 23;
      const speedKmh = Math.round(frac * 220);
      const speedMs = speedKmh / 3.6;
      const rpm = Math.round(frac * car.redlineRpm);
      const tq = evaluateTorqueCurveNm(car, tuning, basePerf, rpm, 0, speedMs);
      const omegaWheel = speedMs / Math.max(0.2, car.visual.wheelRadius);
      const powerKwAtSpeed =
        speedMs <= evBaseSpeedMs
          ? effectiveMotorKw * (speedMs / evBaseSpeedMs)
          : effectiveMotorKw * (0.98 - 0.08 * Math.max(0, (speedKmh - 140) / 80));
      const hp = Math.round(Math.max(0, Math.min(peakHp, powerKwAtSpeed * 1.34102)));
      // Keep EV torque scaled consistently with powerScale
      void powerScale;
      void omegaWheel;
      points.push({ rpm, speedKmh, torqueNm: Math.round(tq), hp });
    }
    basePerf.dynoPoints = points;
    return basePerf;
  }

  // ICE / DIESEL / HYBRID
  const effectiveDisplacementCc = Math.max(660, Math.min(3000, tuning.displacementCc || car.displacementCc));
  const ccDeltaL = (effectiveDisplacementCc - car.displacementCc) / 1000;
  const hasForced = tuning.aspiration !== 'na';
  const hasTurbo = tuning.aspiration === 'single_turbo' || tuning.aspiration === 'twin_turbo';
  const isSupercharged = tuning.aspiration === 'supercharger';
  const maxBoostBar = hasForced ? Math.max(0, Math.min(2.4, tuning.boostBar)) : 0;

  const fiWeight =
    tuning.aspiration === 'single_turbo'
      ? 18
      : tuning.aspiration === 'twin_turbo'
        ? 28
        : tuning.aspiration === 'supercharger'
          ? 24
          : 0;
  const stockFiWeight = car.stockBoostBar > 0 ? 18 : 0;
  curbWeightKg = Math.max(520, Math.round(curbWeightKg + ccDeltaL * 32 + fiWeight - stockFiWeight));

  // Derive car's baseline atmospheric torque from stock spec
  const stockBoostGain = isDiesel ? 0.52 : 0.56;
  const stockTorqueBaseline = isHybrid
    ? (car.torqueNm * 0.55)
    : car.stockBoostBar > 0
      ? car.torqueNm / (1 + stockBoostGain * car.stockBoostBar)
      : car.torqueNm;

  const ccScale = Math.pow(effectiveDisplacementCc / Math.max(600, car.displacementCc), 0.88);
  const baseAtmoTorqueNm = stockTorqueBaseline * ccScale;

  // Hybrid electric motor torque contribution
  const hybridPowerMult = isHybrid ? HYBRID_ASSIST_MULT[tuning.hybridMap] : 1;
  const hybridBoostTorqueNm = isHybrid ? car.torqueNm * 0.45 : 0;

  // Redline scales modestly with displacement (smaller revs slightly higher)
  const rpmCcAdj = (1 - (effectiveDisplacementCc - car.displacementCc) / 7000);
  const effectiveRedlineRpm = Math.round(
    Math.max(4200, Math.min(8800, car.redlineRpm * Math.max(0.88, Math.min(1.12, rpmCcAdj))))
  );
  const idleRpm = isDiesel ? 750 : effectiveDisplacementCc <= 1000 ? 950 : 850;

  const spoolTauSec = isSupercharged
    ? 0.04
    : isDiesel
      ? 0.18 + 0.08 * maxBoostBar
      : tuning.aspiration === 'twin_turbo'
        ? 0.11 + 0.05 * maxBoostBar
        : 0.19 + 0.14 * maxBoostBar;

  const spoolThresholdRpm = isSupercharged
    ? idleRpm
    : isDiesel
      ? Math.round(Math.max(1050, effectiveRedlineRpm * 0.22))
      : tuning.aspiration === 'twin_turbo'
        ? Math.round(Math.max(1200, effectiveRedlineRpm * 0.19))
        : Math.round(Math.max(1300, effectiveRedlineRpm * 0.21));

  const boostGain =
    tuning.aspiration === 'twin_turbo'
      ? 0.58
      : tuning.aspiration === 'supercharger'
        ? 0.46
        : isDiesel
          ? 0.52
          : 0.62;
  const stockBoostFactor = 1 + stockBoostGain * car.stockBoostBar;
  const targetBoostFactor = hasForced ? 1 + boostGain * maxBoostBar : 1.0;
  const targetPeakHp = Math.round(
    car.hp * ccScale * (targetBoostFactor / stockBoostFactor) * (isHybrid ? hybridPowerMult : 1)
  );

  const basePerf: BasePerformance = {
    peakHp: 0,
    targetPeakHp,
    peakTorqueNm: 0,
    baseAtmoTorqueNm,
    curbWeightKg,
    powerToWeightHpPerTon: 0,
    effectiveDrivetrain,
    effectiveDisplacementCc,
    effectiveMotorKw: car.motorKw,
    effectiveRedlineRpm,
    idleRpm,
    hasTurbo,
    isSupercharged,
    maxBoostBar,
    spoolTauSec,
    spoolThresholdRpm,
    tireMu,
    drivetrainEfficiency,
    gearRatios,
    finalDrive,
    evBaseSpeedMs: 0,
    hybridBoostTorqueNm,
    hybridPowerMult,
    regenDecelMs2: isHybrid ? 1.4 : 0,
    dynoPoints: [],
  };

  // Sample dyno curve across RPM assuming progressive turbo spool past spoolThresholdRpm
  const points: DynoPoint[] = [];
  let maxTq = 0;
  let maxHp = 0;
  for (let i = 0; i <= 23; i++) {
    const frac = i / 23;
    const rpm = Math.round(idleRpm + frac * (effectiveRedlineRpm - idleRpm));
    let boostAtRpm = 0;
    if (isSupercharged) {
      boostAtRpm = maxBoostBar;
    } else if (hasTurbo) {
      const preSpoolStart = idleRpm + 250;
      const fullSpoolRpm = spoolThresholdRpm + 550;
      const ramp = (rpm - preSpoolStart) / Math.max(400, fullSpoolRpm - preSpoolStart);
      boostAtRpm = maxBoostBar * Math.max(0.18, Math.min(1, ramp));
    }
    const approxSpeedMs = (rpm / effectiveRedlineRpm) * 38;
    const tq = evaluateTorqueCurveNm(car, tuning, basePerf, rpm, boostAtRpm, approxSpeedMs);
    const hp = (tq * rpm) / 7127;
    if (tq > maxTq) maxTq = tq;
    if (hp > maxHp) maxHp = hp;
    points.push({
      rpm,
      speedKmh: Math.round((rpm / effectiveRedlineRpm) * 210),
      torqueNm: Math.round(tq),
      hp: Math.round(hp),
    });
  }

  basePerf.peakTorqueNm = Math.round(maxTq);
  basePerf.peakHp = Math.round(maxHp);
  basePerf.powerToWeightHpPerTon = Math.round((basePerf.peakHp / (curbWeightKg / 1000)) * 10) / 10;
  basePerf.dynoPoints = points;
  return basePerf;
}
