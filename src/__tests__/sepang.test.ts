import { describe, expect, it } from 'vitest';
import { sampleSepangAtS, SEPANG_TRACK, stepSepangLateral } from '../data/tracks';
import { createDefaultSave, recordSepangRun } from '../state/storage';

describe('Sepang International Circuit Track & Physics', () => {
  it('builds a continuous closed-loop circuit with 3 sectors and braking boards', () => {
    expect(SEPANG_TRACK.samples.length).toBeGreaterThanOrEqual(300);
    expect(SEPANG_TRACK.totalLengthM).toBeGreaterThan(1500);
    expect(SEPANG_TRACK.sectorBoundariesM[0]).toBeLessThan(SEPANG_TRACK.sectorBoundariesM[1]);
    expect(SEPANG_TRACK.brakingBoards.length).toBeGreaterThan(0);
    expect(SEPANG_TRACK.minimapPath.startsWith('M')).toBe(true);
    expect(SEPANG_TRACK.minimapPath.endsWith('Z')).toBe(true);

    const start = sampleSepangAtS(0);
    const wrapped = sampleSepangAtS(SEPANG_TRACK.totalLengthM);
    expect(wrapped.x).toBeCloseTo(start.x, 3);
    expect(wrapped.z).toBeCloseTo(start.z, 3);
  });

  it('steers right toward +n and applies gravel grip/speed penalties off-track', () => {
    const right = stepSepangLateral({
      lateralM: 0,
      steer: 1,
      speedMs: 30,
      curvature: 0,
      tireMu: 1.2,
      dt: 0.05,
    });
    expect(right.lateralM).toBeGreaterThan(0);
    expect(right.onGravel).toBe(false);
    expect(right.speedPenaltyFactor).toBeGreaterThan(0.95);

    const gravel = stepSepangLateral({
      lateralM: 9.5,
      steer: 0,
      speedMs: 40,
      curvature: 0,
      tireMu: 1.2,
      dt: 0.05,
    });
    expect(gravel.onGravel).toBe(true);
    expect(gravel.speedPenaltyFactor).toBeLessThan(0.95);
  });

  it('does NOT auto-steer through curved Sepang corners when steer = 0, and stays on track when steering into the turn', () => {
    // Left-hand corner (positive curvature -> outside is +N / right edge)
    let handsFreeLat = 0;
    let handsFreeHeading = 0;
    let minHandsFreeHeading = 0;
    let steeredLat = 0;
    let steeredHeading = 0;
    const speedMs = 28;
    const curvature = 0.015;
    const dt = 0.025;

    for (let i = 0; i < 65; i++) {
      const noSteer = stepSepangLateral({
        lateralM: handsFreeLat,
        headingErrRad: handsFreeHeading,
        steer: 0,
        speedMs,
        curvature,
        tireMu: 1.2,
        dt,
      });
      handsFreeLat = noSteer.lateralM;
      handsFreeHeading = noSteer.headingErrRad;
      minHandsFreeHeading = Math.min(minHandsFreeHeading, handsFreeHeading);

      // Active left steer (steer = -1) matching track curvature
      const steerCmd = steeredHeading < -0.02 ? -0.35 : steeredHeading > 0.02 ? 0.35 : -0.25;
      const withSteer = stepSepangLateral({
        lateralM: steeredLat,
        headingErrRad: steeredHeading,
        steer: steerCmd,
        speedMs,
        curvature,
        tireMu: 1.2,
        dt,
      });
      steeredLat = withSteer.lateralM;
      steeredHeading = withSteer.headingErrRad;
    }

    // Hands-free runs straight off the outside (+N) onto kerb/gravel/barrier
    expect(minHandsFreeHeading).toBeLessThan(-0.35);
    expect(handsFreeLat).toBeGreaterThan(SEPANG_TRACK.roadHalfWidthM);

    // Opposite steering drives off the opposite edge
    let wrongWayLat = 0;
    let wrongWayHeading = 0;
    for (let i = 0; i < 40; i++) {
      const wrong = stepSepangLateral({
        lateralM: wrongWayLat,
        headingErrRad: wrongWayHeading,
        steer: 1,
        speedMs,
        curvature: 0,
        tireMu: 1.2,
        dt,
      });
      wrongWayLat = wrong.lateralM;
      wrongWayHeading = wrong.headingErrRad;
    }
    expect(wrongWayLat).toBeGreaterThan(SEPANG_TRACK.roadHalfWidthM * 0.8);

    // Active steering keeps the car comfortably inside track limits
    expect(Math.abs(steeredLat)).toBeLessThan(SEPANG_TRACK.roadHalfWidthM * 0.75);
    expect(Math.abs(steeredHeading)).toBeLessThan(0.2);
  });

  it('persists faster Sepang lap records cleanly', () => {
    const s0 = createDefaultSave();
    const r1 = recordSepangRun(s0, { bestLapS: 72.456, rewardRm: 4100 });
    expect(r1.isNewPb).toBe(true);
    expect(r1.save.records.bestSepangLapS).toBe(72.456);

    const r2 = recordSepangRun(r1.save, { bestLapS: 76.2, rewardRm: 2600 });
    expect(r2.isNewPb).toBe(false);
    expect(r2.save.records.bestSepangLapS).toBe(72.456);
  });
});
