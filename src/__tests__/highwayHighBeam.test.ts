import { describe, expect, it } from 'vitest';
import {
  HIGHWAY_LANE_X,
  stepTrafficYield,
  tryTriggerHighBeamYield,
  type YieldableTrafficState,
} from '../engine/highwayRules';

function makeTraffic(overrides: Partial<YieldableTrafficState> = {}): YieldableTrafficState {
  const lane = overrides.lane ?? 1;
  const x = overrides.x ?? HIGHWAY_LANE_X[lane];
  return {
    id: overrides.id ?? 1,
    lane,
    x,
    z: overrides.z ?? 45,
    length: overrides.length ?? 4.3,
    yieldingLeft: overrides.yieldingLeft ?? false,
    yieldDelayS: overrides.yieldDelayS ?? 0,
    targetLane: overrides.targetLane ?? lane,
    targetLaneX: overrides.targetLaneX ?? x,
    signalDir: overrides.signalDir ?? 0,
    laneYawRad: overrides.laneYawRad ?? 0,
  };
}

describe('Malaysian Highway High-Beam Flash & Yield-Left', () => {
  it('blinks left turn signal first, delays 0.35s, then moves visual left (+X) into lane + 1', () => {
    const frontCar = makeTraffic({ id: 10, lane: 0, z: 42 }); // rightmost fast lane (-5.4)
    const res = tryTriggerHighBeamYield(HIGHWAY_LANE_X[0], 0, [frontCar]);

    expect(res).toEqual({
      status: 'yielding',
      targetId: 10,
      targetLane: 1,
      targetLaneX: HIGHWAY_LANE_X[1],
    });
    expect(frontCar.signalDir).toBe(-1);
    expect(frontCar.yieldingLeft).toBe(true);
    expect(frontCar.yieldDelayS).toBeCloseTo(0.35, 3);

    // During pre-signal delay (0.2s), blinker stays on and car has not shifted yet
    for (let i = 0; i < 4; i++) stepTrafficYield(frontCar, 0.05);
    expect(frontCar.signalDir).toBe(-1);
    expect(frontCar.x).toBe(HIGHWAY_LANE_X[0]);

    // After delay completes and move progresses, car steers toward +X (visual left)
    for (let i = 0; i < 10; i++) stepTrafficYield(frontCar, 0.05);
    expect(frontCar.x).toBeGreaterThan(HIGHWAY_LANE_X[0]);
    expect(frontCar.laneYawRad).toBeGreaterThan(0);
    expect(frontCar.signalDir).toBe(-1);

    // Finishes settling into lane 1 (-1.8) and cancels left blinker
    for (let i = 0; i < 40; i++) stepTrafficYield(frontCar, 0.05);
    expect(frontCar.x).toBe(HIGHWAY_LANE_X[1]);
    expect(frontCar.lane).toBe(1);
    expect(frontCar.yieldingLeft).toBe(false);
    expect(frontCar.signalDir).toBe(0);
    expect(frontCar.laneYawRad).toBe(0);
  });

  it('refuses to yield if the adjacent visual-left lane (+X) is occupied nearby', () => {
    const frontCar = makeTraffic({ id: 1, lane: 1, z: 40 });
    const blocker = makeTraffic({ id: 2, lane: 2, z: 44 }); // right next to frontCar in +X lane
    const res = tryTriggerHighBeamYield(HIGHWAY_LANE_X[1], 0, [frontCar, blocker]);

    expect(res).toEqual({ status: 'left_lane_blocked', targetId: 1 });
    expect(frontCar.yieldingLeft).toBe(false);
    expect(frontCar.signalDir).toBe(0);
  });

  it('reports already_leftmost when the car ahead is already in slow lane 3 (+5.4)', () => {
    const slowLorry = makeTraffic({ id: 3, lane: 3, z: 36, length: 7.4 });
    const res = tryTriggerHighBeamYield(HIGHWAY_LANE_X[3], 0, [slowLorry]);

    expect(res).toEqual({ status: 'already_leftmost', targetId: 3 });
    expect(slowLorry.yieldingLeft).toBe(false);
  });
});
