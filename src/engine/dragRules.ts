import { getDefaultTuningForCar } from '../data/cars';
import type { CarSpec, TuningConfig } from '../types';

export type DragModeType = 'zero_to_100' | 'quarter_mile';
export type RivalDifficulty = 'stock' | 'street' | 'pro';
export type LaunchRating = 'PERFECT' | 'GOOD' | 'WHEELSPIN' | 'BOGGED';

export interface LaunchEvaluation {
  rating: LaunchRating;
  gripBonus: number;
  boostBonus: number;
  label: string;
}

export interface DragRunSummary {
  mode: DragModeType;
  include200: boolean;
  fouled: boolean;
  wonVsRival: boolean | null;
  reactionTimeS: number | null;
  zeroTo60s: number | null;
  zeroTo100s: number | null;
  zeroTo200s: number | null;
  sixtyFtS: number | null;
  quarterMileS: number | null;
  trapKmh: number | null;
  peakGForce: number;
  avgWheelspinPct: number;
  stock0to100s: number;
  rivalName?: string;
  rivalEtS?: number | null;
  rivalTrapKmh?: number | null;
  rivalSixtyFtS?: number | null;
  isNewPb: boolean;
  rewardRm: number;
}

export interface DragSetupConfig {
  mode: DragModeType;
  include200: boolean;
  useRival: boolean;
  rivalCarId: string;
  rivalDifficulty: RivalDifficulty;
}

export function evaluateLaunchQuality(
  rpmNorm: number,
  isEv: boolean,
  throttle: number
): LaunchEvaluation {
  if (isEv) {
    if (throttle >= 0.45) {
      return {
        rating: 'PERFECT',
        gripBonus: 1.06,
        boostBonus: 0,
        label: 'INSTANT E-LAUNCH!',
      };
    }
    return {
      rating: 'GOOD',
      gripBonus: 1.0,
      boostBonus: 0,
      label: 'CLEAN LAUNCH',
    };
  }

  if (rpmNorm >= 0.42 && rpmNorm <= 0.72) {
    return {
      rating: 'PERFECT',
      gripBonus: 1.08,
      boostBonus: 0.25,
      label: 'PERFECT LAUNCH!',
    };
  }
  if (rpmNorm > 0.72) {
    return {
      rating: 'WHEELSPIN',
      gripBonus: 0.86,
      boostBonus: 0.15,
      label: 'HEAVY WHEELSPIN',
    };
  }
  if (rpmNorm < 0.28) {
    return {
      rating: 'BOGGED',
      gripBonus: 0.92,
      boostBonus: 0,
      label: 'BOGGED LAUNCH',
    };
  }
  return {
    rating: 'GOOD',
    gripBonus: 1.0,
    boostBonus: 0.1,
    label: 'GOOD LAUNCH',
  };
}

export function calculateDragRewardRm(
  mode: DragModeType,
  wonVsRival: boolean | null,
  isNewPb: boolean,
  fouled: boolean
): number {
  if (fouled) return 0;
  if (mode === 'zero_to_100') {
    return 1200 + (isNewPb ? 1000 : 0);
  }
  const base = wonVsRival === true ? 2800 : wonVsRival === false ? 1000 : 1500;
  return base + (isNewPb ? 1200 : 0);
}

export function buildRivalTuning(car: CarSpec, difficulty: RivalDifficulty): TuningConfig {
  const base = getDefaultTuningForCar(car);
  if (difficulty === 'stock') {
    return { ...base, manualMode: false };
  }

  if (car.powertrain === 'ev') {
    if (difficulty === 'street') {
      return {
        ...base,
        motorBoostKw: 50,
        evMap: 'sport_plus',
        tires: 'semi_slick',
        manualMode: false,
      };
    }
    return {
      ...base,
      motorBoostKw: 130,
      evMap: 'ludicrous',
      awdSwap: true,
      tires: 'drag_slick',
      weightStage: 2,
      manualMode: false,
    };
  }

  if (difficulty === 'street') {
    return {
      ...base,
      aspiration: base.aspiration === 'na' ? 'single_turbo' : base.aspiration,
      boostBar: Math.min(2.4, Math.max(0.8, car.stockBoostBar + 0.4)),
      tires: 'semi_slick',
      weightStage: 1,
      manualMode: false,
    };
  }

  return {
    ...base,
    displacementCc: Math.min(3000, Math.max(car.displacementCc, car.displacementCc + 400)),
    aspiration: 'twin_turbo',
    boostBar: Math.min(2.4, Math.max(1.6, car.stockBoostBar + 0.85)),
    awdSwap: true,
    tires: 'drag_slick',
    weightStage: 2,
    manualMode: false,
  };
}

export const ICONIC_RIVAL_PRESETS: Array<{
  label: string;
  carId: string;
  difficulty: RivalDifficulty;
}> = [
  { label: 'Civic 1.5T FE', carId: 'honda-civic-fe', difficulty: 'stock' },
  { label: 'S70 1.5T RS', carId: 'proton-s70-rs', difficulty: 'stock' },
  { label: 'BYD Seal AWD', carId: 'byd-seal-perf', difficulty: 'stock' },
  { label: 'GR Yaris', carId: 'toyota-gr-yaris', difficulty: 'street' },
  { label: 'Ioniq 5 N', carId: 'hyundai-ioniq-5-n', difficulty: 'stock' },
  { label: 'Myvi 1.5 King', carId: 'perodua-myvi-15', difficulty: 'pro' },
];
