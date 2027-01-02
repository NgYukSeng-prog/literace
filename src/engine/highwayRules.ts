export type TollLaneType = 'rfid' | 'smarttag' | 'tng_card' | 'blocked';
export type HighwayLengthMode = 'endless' | '5km' | '10km';
export type TrafficDensity = 'chill' | 'normal' | 'peak';

export const HIGHWAY_LANE_X = [-5.4, -1.8, 1.8, 5.4] as const;
export const HIGHWAY_LANE_WIDTH = 3.6;
export const TOLL_FEE_RM = 2.5;
export const TOLL_INTERVAL_M = 2200;
export const FIRST_TOLL_M = 1600;
export const RNR_INTERVAL_M = 2600;
export const AES_INTERVAL_M = 1900;
export const AES_SPEED_LIMIT_KMH = 110;

export const TOLL_LANE_META: Record<
  TollLaneType,
  { label: string; shortLabel: string; maxKmh: number; colorHex: string; colorNum: number }
> = {
  rfid: {
    label: 'MYRFID',
    shortLabel: 'RFID ≤50',
    maxKmh: 50,
    colorHex: '#ec4899',
    colorNum: 0xec4899,
  },
  smarttag: {
    label: 'SmartTAG',
    shortLabel: 'TAG ≤30',
    maxKmh: 30,
    colorHex: '#eab308',
    colorNum: 0xeab308,
  },
  tng_card: {
    label: 'Touch n Go',
    shortLabel: 'TnG ≤12',
    maxKmh: 12,
    colorHex: '#3b82f6',
    colorNum: 0x3b82f6,
  },
  blocked: {
    label: 'BAKI TIDAK MENCUKUPI',
    shortLabel: 'BLOCKED',
    maxKmh: 0,
    colorHex: '#ef4444',
    colorNum: 0xef4444,
  },
};

export interface HighwaySetupConfig {
  lengthMode: HighwayLengthMode;
  density: TrafficDensity;
}

export interface HighwayRunSummary {
  completedTarget: boolean;
  outOfEnergy: boolean;
  lengthMode: HighwayLengthMode;
  distanceKm: number;
  score: number;
  nearMisses: number;
  tollsCleared: number;
  aesFlashes: number;
  crashes: number;
  tngSpentRm: number;
  topSpeedKmh: number;
  isNewPb: boolean;
  rewardRm: number;
}

export interface TollPassResult {
  status: 'pass' | 'overspeed' | 'need_card_tap' | 'blocked_crash';
  feeDeducted: number;
  scoreBonus: number;
  emergencyTopUp: boolean;
  newBalance: number;
  message: string;
}

/**
 * Deterministic permutation ensuring every plaza has exactly one MYRFID, SmartTAG,
 * Touch 'n Go Card, and Blocked ("BAKI TIDAK MENCUKUPI") lane.
 */
const PLAZA_PERMS: Array<[TollLaneType, TollLaneType, TollLaneType, TollLaneType]> = [
  ['tng_card', 'smarttag', 'rfid', 'blocked'],
  ['blocked', 'tng_card', 'smarttag', 'rfid'],
  ['smarttag', 'blocked', 'rfid', 'tng_card'],
  ['rfid', 'tng_card', 'blocked', 'smarttag'],
  ['tng_card', 'rfid', 'smarttag', 'blocked'],
  ['smarttag', 'rfid', 'blocked', 'tng_card'],
];

export function generateTollPlazaLanes(
  plazaIndex: number
): [TollLaneType, TollLaneType, TollLaneType, TollLaneType] {
  const idx = ((plazaIndex % PLAZA_PERMS.length) + PLAZA_PERMS.length) % PLAZA_PERMS.length;
  return [...PLAZA_PERMS[idx]] as [TollLaneType, TollLaneType, TollLaneType, TollLaneType];
}

export function getHighwayLaneIndexFromX(x: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < HIGHWAY_LANE_X.length; i++) {
    const d = Math.abs(x - HIGHWAY_LANE_X[i]);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function roundRm(val: number): number {
  return Math.round(val * 100) / 100;
}

export function evaluateTollPass(
  laneType: TollLaneType,
  speedKmh: number,
  cardTapped: boolean,
  tngBalanceRm: number
): TollPassResult {
  if (laneType === 'blocked') {
    return {
      status: 'blocked_crash',
      feeDeducted: 0,
      scoreBonus: -400,
      emergencyTopUp: false,
      newBalance: roundRm(tngBalanceRm),
      message: 'CRASHED INTO "BAKI TIDAK MENCUKUPI" QUEUE!',
    };
  }

  const maxKmh = TOLL_LANE_META[laneType].maxKmh;
  if (speedKmh > maxKmh + 0.5) {
    return {
      status: 'overspeed',
      feeDeducted: 0,
      scoreBonus: -150,
      emergencyTopUp: false,
      newBalance: roundRm(tngBalanceRm),
      message: `TOO FAST FOR ${TOLL_LANE_META[laneType].label} (≤${maxKmh} km/h)!`,
    };
  }

  if (laneType === 'tng_card' && !cardTapped) {
    return {
      status: 'need_card_tap',
      feeDeducted: 0,
      scoreBonus: 0,
      emergencyTopUp: false,
      newBalance: roundRm(tngBalanceRm),
      message: 'TAP TnG CARD (T / BUTTON)!',
    };
  }

  const emergencyTopUp = tngBalanceRm < TOLL_FEE_RM;
  const fundedBalance = emergencyTopUp ? tngBalanceRm + 10 : tngBalanceRm;
  const newBalance = roundRm(Math.max(0, fundedBalance - TOLL_FEE_RM));
  const bonus = laneType === 'rfid' ? 500 : laneType === 'smarttag' ? 350 : 250;

  return {
    status: 'pass',
    feeDeducted: TOLL_FEE_RM,
    scoreBonus: bonus,
    emergencyTopUp,
    newBalance,
    message: emergencyTopUp
      ? `EMERGENCY TOP-UP +RM10! -RM${TOLL_FEE_RM.toFixed(2)}`
      : `${TOLL_LANE_META[laneType].label} BEEP! +${bonus}`,
  };
}

export function evaluateAesCamera(speedKmh: number): {
  flashed: boolean;
  styleBonus: number;
  message: string;
} {
  if (speedKmh > AES_SPEED_LIMIT_KMH) {
    return {
      flashed: true,
      styleBonus: 350,
      message: 'AES FLASH! +350 Style Points (Saman RM 300 avoided)',
    };
  }
  return { flashed: false, styleBonus: 0, message: '' };
}

export function calculateHighwayRewardRm(
  score: number,
  distanceKm: number,
  completedTarget: boolean
): number {
  const base = Math.round(score * 0.45 + distanceKm * 180);
  const targetBonus = completedTarget ? 1800 : 0;
  return Math.max(250, base + targetBonus);
}

export function getTargetDistanceM(mode: HighwayLengthMode): number {
  if (mode === '5km') return 5000;
  if (mode === '10km') return 10000;
  return Infinity;
}

/** -1 = visual LEFT amber signal (+X), 0 = off, 1 = visual RIGHT amber signal (-X). */
export type TrafficSignalDir = -1 | 0 | 1;

export interface YieldableTrafficState {
  id: number;
  lane: number;
  x: number;
  z: number;
  length: number;
  yieldingLeft: boolean;
  yieldDelayS: number;
  targetLane: number;
  targetLaneX: number;
  signalDir: TrafficSignalDir;
  laneYawRad: number;
}

export type HighBeamYieldResult =
  | { status: 'no_target' }
  | { status: 'already_yielding'; targetId: number }
  | { status: 'already_leftmost'; targetId: number }
  | { status: 'left_lane_blocked'; targetId: number }
  | { status: 'yielding'; targetId: number; targetLane: number; targetLaneX: number };

/**
 * Evaluates Malaysian "bagi high beam": finds the closest car ahead in the player's lane,
 * checks if the adjacent visual-LEFT lane (lane + 1, toward +X) exists and is safe,
 * then initiates left turn-signal blink followed by a smooth lane yield.
 */
export function tryTriggerHighBeamYield(
  playerX: number,
  playerZ: number,
  traffic: YieldableTrafficState[]
): HighBeamYieldResult {
  let closest: YieldableTrafficState | null = null;
  let closestDz = Infinity;

  for (const t of traffic) {
    const dz = t.z - playerZ;
    if (dz < 4 || dz > 88) continue;
    if (Math.abs(t.x - playerX) >= 1.95) continue;
    if (dz < closestDz) {
      closestDz = dz;
      closest = t;
    }
  }

  if (!closest) return { status: 'no_target' };
  if (closest.yieldingLeft) {
    return { status: 'already_yielding', targetId: closest.id };
  }

  const currentLane = getHighwayLaneIndexFromX(closest.x);
  if (currentLane >= HIGHWAY_LANE_X.length - 1) {
    return { status: 'already_leftmost', targetId: closest.id };
  }

  const nextLane = currentLane + 1;
  const nextX = HIGHWAY_LANE_X[nextLane];

  for (const other of traffic) {
    if (other.id === closest.id) continue;
    const occupiesNextLane =
      Math.abs(other.x - nextX) < 1.85 ||
      (other.yieldingLeft && other.targetLane === nextLane);
    if (!occupiesNextLane) continue;
    const safeGapZ = (other.length + closest.length) * 0.6 + 11;
    if (Math.abs(other.z - closest.z) < safeGapZ) {
      return { status: 'left_lane_blocked', targetId: closest.id };
    }
  }

  closest.yieldingLeft = true;
  closest.yieldDelayS = 0.35;
  closest.targetLane = nextLane;
  closest.targetLaneX = nextX;
  closest.signalDir = -1;

  return {
    status: 'yielding',
    targetId: closest.id,
    targetLane: nextLane,
    targetLaneX: nextX,
  };
}

/**
 * Advances a traffic car's pre-signal pause and smooth lateral lane yield toward +X (visual left).
 */
export function stepTrafficYield(t: YieldableTrafficState, dt: number): void {
  if (!t.yieldingLeft) {
    t.laneYawRad *= Math.exp(-dt * 8);
    if (Math.abs(t.laneYawRad) < 0.001) t.laneYawRad = 0;
    return;
  }

  t.signalDir = -1;
  if (t.yieldDelayS > 0) {
    t.yieldDelayS = Math.max(0, t.yieldDelayS - dt);
    return;
  }

  const diff = t.targetLaneX - t.x;
  const step = Math.min(Math.abs(diff), 2.65 * dt);
  t.x += Math.sign(diff || 1) * step;
  t.laneYawRad += (0.095 - t.laneYawRad) * Math.min(1, dt * 8);

  if (Math.abs(t.targetLaneX - t.x) <= 0.04) {
    t.x = t.targetLaneX;
    t.lane = t.targetLane;
    t.yieldingLeft = false;
    t.yieldDelayS = 0;
    t.signalDir = 0;
    t.laneYawRad = 0;
  }
}
