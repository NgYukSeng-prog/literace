import { describe, expect, it } from 'vitest';
import {
  calculateHighwayRewardRm,
  evaluateAesCamera,
  evaluateTollPass,
  generateTollPlazaLanes,
} from '../engine/highwayRules';
import { createDefaultSave, recordHighwayRun } from '../state/storage';

describe('Touch n Go Toll Plaza & Highway Rules', () => {
  it('generates all 4 unique lane types per toll plaza', () => {
    for (let i = 0; i < 12; i++) {
      const lanes = generateTollPlazaLanes(i);
      expect(lanes).toHaveLength(4);
      const unique = new Set(lanes);
      expect(unique.has('rfid')).toBe(true);
      expect(unique.has('smarttag')).toBe(true);
      expect(unique.has('tng_card')).toBe(true);
      expect(unique.has('blocked')).toBe(true);
    }
  });

  it('enforces MYRFID (≤50), SmartTAG (≤30), TnG Card (≤12 + Tap), and Blocked rules', () => {
    // MYRFID
    const rfidOk = evaluateTollPass('rfid', 48, false, 20);
    expect(rfidOk.status).toBe('pass');
    expect(rfidOk.feeDeducted).toBe(2.5);
    expect(rfidOk.newBalance).toBe(17.5);
    expect(evaluateTollPass('rfid', 58, false, 20).status).toBe('overspeed');

    // SmartTAG
    expect(evaluateTollPass('smarttag', 30, false, 20).status).toBe('pass');
    expect(evaluateTollPass('smarttag', 42, false, 20).status).toBe('overspeed');

    // TnG Card
    expect(evaluateTollPass('tng_card', 10, false, 20).status).toBe('need_card_tap');
    expect(evaluateTollPass('tng_card', 10, true, 20).status).toBe('pass');
    expect(evaluateTollPass('tng_card', 18, true, 20).status).toBe('overspeed');

    // Blocked lane
    expect(evaluateTollPass('blocked', 5, true, 20).status).toBe('blocked_crash');
  });

  it('triggers Emergency Top-Up when TnG eWallet balance is below RM 2.50', () => {
    const res = evaluateTollPass('rfid', 40, false, 1.0);
    expect(res.status).toBe('pass');
    expect(res.emergencyTopUp).toBe(true);
    expect(res.newBalance).toBe(8.5); // 1.0 + 10.0 - 2.5
  });

  it('evaluates AES speed camera traps above 110 km/h', () => {
    expect(evaluateAesCamera(108).flashed).toBe(false);
    const flashed = evaluateAesCamera(145);
    expect(flashed.flashed).toBe(true);
    expect(flashed.styleBonus).toBeGreaterThan(0);
    expect(flashed.message).toContain('AES FLASH');
  });

  it('calculates rewards and persists highway high score & TnG balance', () => {
    const reward = calculateHighwayRewardRm(2400, 5.1, true);
    expect(reward).toBeGreaterThan(1800);

    const s0 = createDefaultSave();
    const r1 = recordHighwayRun(s0, { score: 3200, rewardRm: reward, newTngBalance: 42.5 });
    expect(r1.isNewPb).toBe(true);
    expect(r1.save.records.bestHighwayScore).toBe(3200);
    expect(r1.save.tngBalance).toBe(42.5);

    const r2 = recordHighwayRun(r1.save, { score: 1500, rewardRm: 800, newTngBalance: 40 });
    expect(r2.isNewPb).toBe(false);
    expect(r2.save.records.bestHighwayScore).toBe(3200);
    expect(r2.save.tngBalance).toBe(40);
  });
});
