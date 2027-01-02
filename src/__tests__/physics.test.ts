import { describe, expect, it } from 'vitest';
import {
  CAR_BY_ID,
  CARS,
  getDefaultTuningForCar,
  isValidSoundProfileForCar,
} from '../data/cars';
import {
  computeCarPerformance,
  createInitialVehicleState,
  stepFreeRevPhysics,
  stepVehiclePhysics,
} from '../engine/physics';
import { evaluateTorqueCurveNm } from '../engine/tuning';

describe('LiteRace Physics & Tuning Engine', () => {
  it('computes valid dyno telemetry and realistic times for all 42 cars', () => {
    for (const car of CARS) {
      const tuning = getDefaultTuningForCar(car);
      expect(isValidSoundProfileForCar(tuning.soundProfile, car.powertrain === 'ev')).toBe(true);

      const perf = computeCarPerformance(car, tuning);
      expect(perf.peakHp).toBeGreaterThan(20);
      expect(perf.peakTorqueNm).toBeGreaterThan(40);
      expect(perf.curbWeightKg).toBeGreaterThan(500);
      expect(perf.dynoPoints.length).toBeGreaterThanOrEqual(20);
      expect(Number.isFinite(perf.estimated0to100s)).toBe(true);
      expect(perf.estimated0to100s).toBeGreaterThan(1.5);
      expect(perf.estimated0to100s).toBeLessThan(25);
      expect(perf.estimatedQuarterMileS).toBeGreaterThan(7);
      expect(perf.estimatedQuarterMileS).toBeLessThan(26);
      expect(perf.estimatedTrapKmh).toBeGreaterThan(80);
    }
  });

  it('shows stock Proton S70 1.5T RS accelerates faster than Proton S70 1.5 NA', () => {
    const s70Na = CAR_BY_ID['proton-s70-na'];
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const perfNa = computeCarPerformance(s70Na, getDefaultTuningForCar(s70Na));
    const perfRs = computeCarPerformance(s70Rs, getDefaultTuningForCar(s70Rs));

    expect(perfRs.peakHp).toBeGreaterThan(perfNa.peakHp);
    expect(perfRs.peakTorqueNm).toBeGreaterThan(perfNa.peakTorqueNm);
    expect(perfRs.estimated0to100s).toBeLessThan(perfNa.estimated0to100s);
    expect(perfRs.estimatedQuarterMileS).toBeLessThan(perfNa.estimatedQuarterMileS);
  });

  it('measurably improves 0-100 and 402m when increasing CC and Turbo Boost', () => {
    const myvi = CAR_BY_ID['perodua-myvi-15'];
    const stock = getDefaultTuningForCar(myvi);
    const bigCc = { ...stock, displacementCc: 2500 };
    const boosted = {
      ...stock,
      displacementCc: 2000,
      aspiration: 'single_turbo' as const,
      boostBar: 1.8,
      awdSwap: true,
      tires: 'drag_slick' as const,
    };

    const pStock = computeCarPerformance(myvi, stock);
    const pBigCc = computeCarPerformance(myvi, bigCc);
    const pBoosted = computeCarPerformance(myvi, boosted);

    expect(pBigCc.peakHp).toBeGreaterThan(pStock.peakHp);
    expect(pBigCc.estimatedQuarterMileS).toBeLessThan(pStock.estimatedQuarterMileS);
    expect(pBoosted.peakHp).toBeGreaterThan(pBigCc.peakHp);
    expect(pBoosted.estimated0to100s).toBeLessThan(pStock.estimated0to100s - 2.0);
    expect(pBoosted.estimatedQuarterMileS).toBeLessThan(pStock.estimatedQuarterMileS - 2.0);
  });

  it('delivers 100% peak torque at 0 km/h on EVs while turbo petrol spools progressively', () => {
    const seal = CAR_BY_ID['byd-seal-perf'];
    const sealTuning = getDefaultTuningForCar(seal);
    const sealPerf = computeCarPerformance(seal, sealTuning);
    const tqAtZero = evaluateTorqueCurveNm(seal, sealTuning, sealPerf, 0, 0, 0);
    expect(tqAtZero).toBeCloseTo(sealPerf.peakTorqueNm, 1);

    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const rsTuning = getDefaultTuningForCar(s70Rs);
    const rsPerf = computeCarPerformance(s70Rs, rsTuning);
    let state = createInitialVehicleState(rsPerf);
    const initialBoost = state.boostBar;
    for (let i = 0; i < 40; i++) {
      state = stepVehiclePhysics(
        state,
        { throttle: 1, brake: 0, boostButton: false },
        s70Rs,
        rsTuning,
        rsPerf,
        0.025
      );
    }
    expect(initialBoost).toBe(0);
    expect(state.boostBar).toBeGreaterThan(0.35);
    expect(state.speedMs).toBeGreaterThan(4.5);
  });

  it('reduces launch wheelspin and speeds up 0-100 with AWD swap + Drag Slicks', () => {
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const base = {
      ...getDefaultTuningForCar(s70Rs),
      boostBar: 2.0,
      tires: 'street' as const,
      awdSwap: false,
    };
    const gripped = {
      ...base,
      tires: 'drag_slick' as const,
      awdSwap: true,
    };

    const pBase = computeCarPerformance(s70Rs, base);
    const pGrip = computeCarPerformance(s70Rs, gripped);
    expect(pGrip.estimated0to100s).toBeLessThan(pBase.estimated0to100s);
    expect(pGrip.estimatedSixtyFtS).toBeLessThan(pBase.estimatedSixtyFtS);
  });

  it('free-rev simulation spools boost, triggers BOV on lift-off, and pops on straight-pipe overrun', () => {
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const tuning = {
      ...getDefaultTuningForCar(s70Rs),
      soundProfile: 'straight_pipe' as const,
    };
    const perf = computeCarPerformance(s70Rs, tuning);

    let state = createInitialVehicleState(perf);
    let sawBov = false;
    let sawPop = false;
    let t = 0;

    // Hold throttle for 1.6s
    for (let i = 0; i < 80; i++) {
      t += 0.02;
      state = stepFreeRevPhysics(state, 1, s70Rs, tuning, perf, 0.02, t);
      if (state.backfireTrigger > 0) sawPop = true;
    }
    expect(state.rpm).toBeGreaterThan(perf.effectiveRedlineRpm * 0.75);
    expect(state.boostBar).toBeGreaterThan(0.25);

    // Lift off for 1.0s
    for (let i = 0; i < 50; i++) {
      t += 0.02;
      state = stepFreeRevPhysics(state, 0, s70Rs, tuning, perf, 0.02, t);
      if (state.bovTrigger > 0) sawBov = true;
      if (state.backfireTrigger > 0) sawPop = true;
    }
    expect(sawBov).toBe(true);
    expect(sawPop).toBe(true);
  });

  it('activates universal Boost via single tap (2.5s surge) or hold across NA, Turbo, Hybrid, and EV', () => {
    const ids = ['perodua-myvi-15', 'proton-s70-rs', 'honda-city-ehev', 'byd-seal-perf'];
    for (const id of ids) {
      const car = CAR_BY_ID[id];
      const tuning = getDefaultTuningForCar(car);
      const perf = computeCarPerformance(car, tuning);

      let noBoost = createInitialVehicleState(perf);
      let tapped = createInitialVehicleState(perf);

      // Single tap at frame 0 (no hold) triggers sustained surge
      tapped = stepVehiclePhysics(
        tapped,
        { throttle: 1, brake: 0, boostButton: false, boostTap: true },
        car,
        tuning,
        perf,
        0.04
      );
      noBoost = stepVehiclePhysics(
        noBoost,
        { throttle: 1, brake: 0, boostButton: false },
        car,
        tuning,
        perf,
        0.04
      );
      expect(tapped.boostActive).toBe(true);
      expect(tapped.boostAutoTimerSec).toBeGreaterThan(2.0);

      for (let i = 0; i < 45; i++) {
        tapped = stepVehiclePhysics(
          tapped,
          { throttle: 1, brake: 0, boostButton: false },
          car,
          tuning,
          perf,
          0.04
        );
        noBoost = stepVehiclePhysics(
          noBoost,
          { throttle: 1, brake: 0, boostButton: false },
          car,
          tuning,
          perf,
          0.04
        );
      }

      expect(tapped.speedMs).toBeGreaterThan(noBoost.speedMs);
      expect(tapped.boostCharge).toBeLessThan(0.5);
    }

    // Cannot reactivate Boost when charge < 25%
    const myvi = CAR_BY_ID['perodua-myvi-15'];
    const mt = getDefaultTuningForCar(myvi);
    const mp = computeCarPerformance(myvi, mt);
    const low = { ...createInitialVehicleState(mp), boostCharge: 0.15, boostActive: false };
    const afterTap = stepVehiclePhysics(
      low,
      { throttle: 1, brake: 0, boostButton: false, boostTap: true },
      myvi,
      mt,
      mp,
      0.04
    );
    expect(afterTap.boostActive).toBe(false);
    expect(afterTap.boostCharge).toBeGreaterThan(0.15);
  });

  it('drops RPM and decelerates physically on throttle release, then climbs again on re-press', () => {
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const tuning = getDefaultTuningForCar(s70Rs);
    const perf = computeCarPerformance(s70Rs, tuning);

    let state = createInitialVehicleState(perf);
    // 1. Hold W (throttle = 1) for 2.2s to build speed and high RPM
    for (let i = 0; i < 110; i++) {
      state = stepVehiclePhysics(
        state,
        { throttle: 1, brake: 0, boostButton: false },
        s70Rs,
        tuning,
        perf,
        0.02
      );
    }
    const peakRpm = state.rpm;
    const peakSpeed = state.speedMs;
    expect(peakRpm).toBeGreaterThan(3800);
    expect(peakSpeed).toBeGreaterThan(10);

    // 2. Release W (throttle = 0) for 1.8s -> RPM & speed MUST drop physically
    for (let i = 0; i < 90; i++) {
      state = stepVehiclePhysics(
        state,
        { throttle: 0, brake: 0, boostButton: false },
        s70Rs,
        tuning,
        perf,
        0.02
      );
    }
    const coastRpm = state.rpm;
    const coastSpeed = state.speedMs;
    expect(coastRpm).toBeLessThan(peakRpm - 1000);
    expect(coastSpeed).toBeLessThan(peakSpeed - 1.5);

    // 3. Re-press W (throttle = 1) for 0.8s -> RPM surges back up sharply!
    for (let i = 0; i < 40; i++) {
      state = stepVehiclePhysics(
        state,
        { throttle: 1, brake: 0, boostButton: false },
        s70Rs,
        tuning,
        perf,
        0.02
      );
    }
    expect(state.rpm).toBeGreaterThan(coastRpm + 800);
    expect(state.speedMs).toBeGreaterThan(coastSpeed);
  });

  it('delivers >= 85% peak torque at 2,000 RPM on modern turbo petrol and turbodiesel cars', () => {
    for (const id of ['proton-s70-rs', 'toyota-hilux-grs']) {
      const car = CAR_BY_ID[id];
      const tuning = getDefaultTuningForCar(car);
      const perf = computeCarPerformance(car, tuning);
      const boostAt2k = perf.maxBoostBar * 0.92;
      const tqAt2k = evaluateTorqueCurveNm(car, tuning, perf, 2000, boostAt2k, 8);
      expect(tqAt2k).toBeGreaterThanOrEqual(perf.peakTorqueNm * 0.85);

      // Standing acceleration pulls briskly right through 1,800-2,500 RPM
      let state = createInitialVehicleState(perf);
      for (let i = 0; i < 40; i++) {
        state = stepVehiclePhysics(
          state,
          { throttle: 1, brake: 0, boostButton: false },
          car,
          tuning,
          perf,
          0.02
        );
      }
      expect(state.rpm).toBeGreaterThan(2000);
      expect(state.speedMs).toBeGreaterThan(4.0);
    }
  });

  it('responds sensitively to a 0.15s throttle blip and decays smoothly within 0.6s', () => {
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const tuning = getDefaultTuningForCar(s70Rs);
    const perf = computeCarPerformance(s70Rs, tuning);

    let state = createInitialVehicleState(perf);
    const idleRpm = state.rpm;

    // 0.15s throttle tap (15 * 0.01s)
    for (let i = 0; i < 15; i++) {
      state = stepVehiclePhysics(
        state,
        { throttle: 1, brake: 0, boostButton: false },
        s70Rs,
        tuning,
        perf,
        0.01
      );
    }
    const afterBlipRpm = state.rpm;
    expect(afterBlipRpm - idleRpm).toBeGreaterThanOrEqual(500);

    // Release for 0.6s (60 * 0.01s)
    for (let i = 0; i < 60; i++) {
      state = stepVehiclePhysics(
        state,
        { throttle: 0, brake: 0, boostButton: false },
        s70Rs,
        tuning,
        perf,
        0.01
      );
    }
    expect(state.rpm).toBeLessThan(afterBlipRpm - 350);
  });
});
