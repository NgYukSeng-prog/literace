import {
  CAR_BY_ID,
  CARS,
  getDefaultSoundProfileForCar,
  getDefaultTuningForCar,
  isValidSoundProfileForCar,
} from '../data/cars';
import type { CarCustomization, SaveData, TuningConfig, UserSettings } from '../types';

export const SAVE_STORAGE_KEY = 'literace_save_v1';

const STARTER_UNLOCKED_IDS = CARS.filter((c) => c.starterUnlocked).map((c) => c.id);

export const DEFAULT_SETTINGS: UserSettings = {
  graphics: 'medium',
  timeOfDay: 'night',
  steeringMode: 'pads',
  soundEnabled: true,
  racingLine: true,
};

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    rmBalance: 35000,
    tngBalance: 50,
    freePlayUnlockAll: false,
    selectedCarId: 'perodua-myvi-15',
    unlockedCarIds: [...STARTER_UNLOCKED_IDS],
    customizations: {},
    records: {
      best0to100s: null,
      best0to200s: null,
      bestQuarterMileS: null,
      bestQuarterMileTrapKmh: null,
      bestHighwayScore: null,
      bestSepangLapS: null,
    },
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = createDefaultSave();
    const validSelected =
      parsed.selectedCarId && CAR_BY_ID[parsed.selectedCarId]
        ? parsed.selectedCarId
        : defaults.selectedCarId;
    const validUnlocked = Array.isArray(parsed.unlockedCarIds)
      ? Array.from(
          new Set([
            ...STARTER_UNLOCKED_IDS,
            ...parsed.unlockedCarIds.filter((id) => typeof id === 'string' && Boolean(CAR_BY_ID[id])),
          ])
        )
      : defaults.unlockedCarIds;

    return {
      version: 1,
      rmBalance:
        typeof parsed.rmBalance === 'number' && Number.isFinite(parsed.rmBalance) && parsed.rmBalance >= 0
          ? Math.round(parsed.rmBalance)
          : defaults.rmBalance,
      tngBalance:
        typeof parsed.tngBalance === 'number' && Number.isFinite(parsed.tngBalance) && parsed.tngBalance >= 0
          ? Math.round(parsed.tngBalance * 100) / 100
          : defaults.tngBalance,
      freePlayUnlockAll: Boolean(parsed.freePlayUnlockAll),
      selectedCarId: validSelected,
      unlockedCarIds: validUnlocked,
      customizations:
        parsed.customizations && typeof parsed.customizations === 'object' ? parsed.customizations : {},
      records: {
        ...defaults.records,
        ...(parsed.records && typeof parsed.records === 'object' ? parsed.records : {}),
      },
      settings: {
        ...defaults.settings,
        ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}),
      },
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota/private-mode storage failures gracefully
  }
}

export function getCarCustomization(save: SaveData, carId: string): CarCustomization {
  const car = CAR_BY_ID[carId] ?? CARS[0];
  const defaultTuning = getDefaultTuningForCar(car);
  const existing = save.customizations[car.id];
  if (existing) {
    const mergedTuning: TuningConfig = {
      ...defaultTuning,
      ...existing.tuning,
    };
    const isEv = car.powertrain === 'ev';
    if (!isValidSoundProfileForCar(mergedTuning.soundProfile, isEv)) {
      mergedTuning.soundProfile = getDefaultSoundProfileForCar(car);
    }
    return {
      paintHex: existing.paintHex || car.defaultColor,
      plate: existing.plate || car.defaultPlate,
      tuning: mergedTuning,
    };
  }
  return {
    paintHex: car.defaultColor,
    plate: car.defaultPlate,
    tuning: defaultTuning,
  };
}

export function isCarUnlocked(save: SaveData, carId: string): boolean {
  if (save.freePlayUnlockAll) return true;
  const car = CAR_BY_ID[carId];
  if (!car) return false;
  return Boolean(car.starterUnlocked) || save.unlockedCarIds.includes(carId);
}

export function sanitizePlate(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, 10);
}

export function formatRm(amount: number, decimals = 0): string {
  return `RM ${amount.toLocaleString('en-MY', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function updateCarCustomization(
  save: SaveData,
  carId: string,
  patch: Partial<CarCustomization>
): SaveData {
  const current = getCarCustomization(save, carId);
  return {
    ...save,
    customizations: {
      ...save.customizations,
      [carId]: {
        ...current,
        ...patch,
      },
    },
  };
}

export function updateCarTuning(
  save: SaveData,
  carId: string,
  patch: Partial<TuningConfig>
): SaveData {
  const current = getCarCustomization(save, carId);
  return {
    ...save,
    customizations: {
      ...save.customizations,
      [carId]: {
        ...current,
        tuning: {
          ...current.tuning,
          ...patch,
        },
      },
    },
  };
}

export function resetCarTuning(save: SaveData, carId: string): SaveData {
  const car = CAR_BY_ID[carId];
  if (!car) return save;
  const current = getCarCustomization(save, carId);
  return {
    ...save,
    customizations: {
      ...save.customizations,
      [carId]: {
        ...current,
        tuning: getDefaultTuningForCar(car),
      },
    },
  };
}

export function purchaseCar(save: SaveData, carId: string): { save: SaveData; ok: boolean } {
  const car = CAR_BY_ID[carId];
  if (!car) return { save, ok: false };
  if (save.unlockedCarIds.includes(carId) || car.starterUnlocked) {
    return { save: { ...save, selectedCarId: carId }, ok: true };
  }
  if (save.rmBalance < car.priceRm) return { save, ok: false };
  return {
    save: {
      ...save,
      rmBalance: save.rmBalance - car.priceRm,
      unlockedCarIds: [...save.unlockedCarIds, carId],
      selectedCarId: carId,
    },
    ok: true,
  };
}

export function topUpTng(save: SaveData, amountRm = 50): { save: SaveData; ok: boolean } {
  if (save.rmBalance < amountRm) return { save, ok: false };
  return {
    save: {
      ...save,
      rmBalance: save.rmBalance - amountRm,
      tngBalance: Math.round((save.tngBalance + amountRm) * 100) / 100,
    },
    ok: true,
  };
}

export function recordDragRun(
  save: SaveData,
  result: {
    mode: 'zero_to_100' | 'quarter_mile';
    zeroTo100s?: number | null;
    zeroTo200s?: number | null;
    quarterMileS?: number | null;
    trapKmh?: number | null;
    rewardRm: number;
  }
): { save: SaveData; isNewPb: boolean } {
  const prev = save.records;
  const next = { ...prev };
  let isNewPb = false;

  if (
    typeof result.zeroTo100s === 'number' &&
    result.zeroTo100s > 0 &&
    (prev.best0to100s === null || result.zeroTo100s < prev.best0to100s)
  ) {
    next.best0to100s = Math.round(result.zeroTo100s * 1000) / 1000;
    isNewPb = true;
  }
  if (
    typeof result.zeroTo200s === 'number' &&
    result.zeroTo200s > 0 &&
    (prev.best0to200s === null || result.zeroTo200s < prev.best0to200s)
  ) {
    next.best0to200s = Math.round(result.zeroTo200s * 1000) / 1000;
    if (result.mode === 'zero_to_100') isNewPb = true;
  }
  if (
    typeof result.quarterMileS === 'number' &&
    result.quarterMileS > 0 &&
    (prev.bestQuarterMileS === null || result.quarterMileS < prev.bestQuarterMileS)
  ) {
    next.bestQuarterMileS = Math.round(result.quarterMileS * 1000) / 1000;
    next.bestQuarterMileTrapKmh =
      typeof result.trapKmh === 'number' ? Math.round(result.trapKmh * 10) / 10 : prev.bestQuarterMileTrapKmh;
    isNewPb = true;
  }

  return {
    save: {
      ...save,
      rmBalance: save.rmBalance + Math.max(0, Math.round(result.rewardRm)),
      records: next,
    },
    isNewPb,
  };
}

export function recordHighwayRun(
  save: SaveData,
  result: { score: number; rewardRm: number; newTngBalance: number }
): { save: SaveData; isNewPb: boolean } {
  const prev = save.records.bestHighwayScore;
  const roundedScore = Math.max(0, Math.round(result.score));
  const isNewPb = prev === null || roundedScore > prev;
  return {
    save: {
      ...save,
      rmBalance: save.rmBalance + Math.max(0, Math.round(result.rewardRm)),
      tngBalance: Math.round(Math.max(0, result.newTngBalance) * 100) / 100,
      records: {
        ...save.records,
        bestHighwayScore: isNewPb ? roundedScore : prev,
      },
    },
    isNewPb,
  };
}

export function recordSepangRun(
  save: SaveData,
  result: { bestLapS: number; rewardRm: number }
): { save: SaveData; isNewPb: boolean } {
  const prev = save.records.bestSepangLapS;
  const lap = Math.round(result.bestLapS * 1000) / 1000;
  const isNewPb = lap > 0 && (prev === null || lap < prev);
  return {
    save: {
      ...save,
      rmBalance: save.rmBalance + Math.max(0, Math.round(result.rewardRm)),
      records: {
        ...save.records,
        bestSepangLapS: isNewPb ? lap : prev,
      },
    },
    isNewPb,
  };
}
