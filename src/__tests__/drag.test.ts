import { describe, expect, it } from 'vitest';
import { CAR_BY_ID } from '../data/cars';
import {
  buildRivalTuning,
  calculateDragRewardRm,
  evaluateLaunchQuality,
} from '../engine/dragRules';
import { computeCarPerformance } from '../engine/physics';
import { createDefaultSave, recordDragRun } from '../state/storage';

describe('Drag Race Rules & Telemetry Persistence', () => {
  it('evaluates launch control ratings accurately for ICE and EV', () => {
    expect(evaluateLaunchQuality(0.55, false, 1).rating).toBe('PERFECT');
    expect(evaluateLaunchQuality(0.88, false, 1).rating).toBe('WHEELSPIN');
    expect(evaluateLaunchQuality(0.18, false, 0.2).rating).toBe('BOGGED');
    expect(evaluateLaunchQuality(0.35, false, 0.6).rating).toBe('GOOD');

    expect(evaluateLaunchQuality(0, true, 0.9).rating).toBe('PERFECT');
    expect(evaluateLaunchQuality(0, true, 0.2).rating).toBe('GOOD');
  });

  it('calculates drag RM payouts accurately across win, loss, solo, PB, and foul', () => {
    expect(calculateDragRewardRm('quarter_mile', true, false, true)).toBe(0);
    expect(calculateDragRewardRm('zero_to_100', null, false, false)).toBe(1200);
    expect(calculateDragRewardRm('zero_to_100', null, true, false)).toBe(2200);
    expect(calculateDragRewardRm('quarter_mile', true, false, false)).toBe(2800);
    expect(calculateDragRewardRm('quarter_mile', true, true, false)).toBe(4000);
    expect(calculateDragRewardRm('quarter_mile', false, false, false)).toBe(1000);
    expect(calculateDragRewardRm('quarter_mile', null, true, false)).toBe(2700);
  });

  it('scales rival tuning across stock, street, and pro difficulties for ICE and EV', () => {
    const s70 = CAR_BY_ID['proton-s70-rs'];
    const pStock = computeCarPerformance(s70, buildRivalTuning(s70, 'stock'));
    const pStreet = computeCarPerformance(s70, buildRivalTuning(s70, 'street'));
    const pPro = computeCarPerformance(s70, buildRivalTuning(s70, 'pro'));

    expect(pStreet.peakHp).toBeGreaterThan(pStock.peakHp);
    expect(pPro.peakHp).toBeGreaterThan(pStreet.peakHp);
    expect(pPro.estimatedQuarterMileS).toBeLessThan(pStock.estimatedQuarterMileS);

    const emas5 = CAR_BY_ID['proton-emas-5'];
    const eStock = computeCarPerformance(emas5, buildRivalTuning(emas5, 'stock'));
    const ePro = computeCarPerformance(emas5, buildRivalTuning(emas5, 'pro'));
    expect(ePro.peakHp).toBeGreaterThan(eStock.peakHp);
    expect(ePro.effectiveDrivetrain).toBe('AWD');
  });

  it('records personal bests and RM payouts without overwriting faster records', () => {
    let save = createDefaultSave();
    const startRm = save.rmBalance;

    const r1 = recordDragRun(save, {
      mode: 'quarter_mile',
      zeroTo100s: 6.45,
      quarterMileS: 14.32,
      trapKmh: 162.4,
      rewardRm: 2800,
    });
    expect(r1.isNewPb).toBe(true);
    save = r1.save;
    expect(save.rmBalance).toBe(startRm + 2800);
    expect(save.records.best0to100s).toBe(6.45);
    expect(save.records.bestQuarterMileS).toBe(14.32);
    expect(save.records.bestQuarterMileTrapKmh).toBe(162.4);

    // Slower run should not overwrite PBs
    const r2 = recordDragRun(save, {
      mode: 'quarter_mile',
      zeroTo100s: 7.2,
      quarterMileS: 15.1,
      trapKmh: 155.0,
      rewardRm: 1000,
    });
    expect(r2.isNewPb).toBe(false);
    expect(r2.save.rmBalance).toBe(startRm + 3800);
    expect(r2.save.records.best0to100s).toBe(6.45);
    expect(r2.save.records.bestQuarterMileS).toBe(14.32);
  });
});
