import { describe, expect, it } from 'vitest';
import {
  resolveHighwayGuardrailCollision,
  resolveHighwayTrafficCollision,
  resolveTollPlazaObstacleCollision,
  type TrafficCollider,
} from '../engine/collision';

describe('Solid Malaysian Highway & Plaza Tol Collisions', () => {
  it('blocks rear-end hits solidly without ghosting and knocks the traffic car forward', () => {
    const lorry: TrafficCollider = {
      x: -5.4,
      z: 100,
      width: 2.3,
      length: 7.4,
      speedMs: 18,
      hitCooldownS: 0,
      wobbleTimer: 0,
      hazardTimer: 0,
    };

    const hit1 = resolveHighwayTrafficCollision({
      playerX: -5.4,
      playerZ: 97.2,
      playerWidth: 1.85,
      playerLength: 4.5,
      playerSpeedMs: 42,
      traffic: lorry,
    });

    expect(hit1.collided).toBe(true);
    expect(hit1.shouldPenalize).toBe(true);
    expect(hit1.kind).toBe('rear_end');
    expect(hit1.playerZ).toBeLessThan(lorry.z - (lorry.length + 4.5) * 0.48);
    expect(hit1.playerSpeedMs).toBeLessThan(22);
    expect(lorry.speedMs).toBeGreaterThan(18);
    expect(lorry.wobbleTimer).toBeGreaterThan(0);
    expect(lorry.hazardTimer).toBeGreaterThan(0);

    // Repeating overlap while cooldown active MUST STILL physically separate (zero ghosting!)
    const hit2 = resolveHighwayTrafficCollision({
      playerX: -5.4,
      playerZ: 97.2,
      playerWidth: 1.85,
      playerLength: 4.5,
      playerSpeedMs: 30,
      traffic: lorry,
    });
    expect(hit2.collided).toBe(true);
    expect(hit2.shouldPenalize).toBe(false);
    expect(hit2.playerZ).toBeLessThan(lorry.z - (lorry.length + 4.5) * 0.48);
  });

  it('separates side-swipes laterally and nudges traffic', () => {
    const myvi: TrafficCollider = {
      x: 1.8,
      z: 50,
      width: 1.72,
      length: 3.9,
      speedMs: 32,
      hitCooldownS: 0,
      wobbleTimer: 0,
      hazardTimer: 0,
    };

    const origX = myvi.x;
    const hit = resolveHighwayTrafficCollision({
      playerX: 0.45,
      playerZ: 50,
      playerWidth: 1.85,
      playerLength: 4.5,
      playerSpeedMs: 40,
      traffic: myvi,
    });

    expect(hit.collided).toBe(true);
    expect(hit.kind).toBe('side_swipe');
    expect(hit.playerX).toBeLessThan(0.45);
    expect(myvi.x).toBeGreaterThan(origX);
    expect(hit.playerSpeedMs).toBeLessThan(40);
  });

  it('contains player inside steel guardrails except when entering R&R bay on the left', () => {
    const normalLeft = resolveHighwayGuardrailCollision(-8.1, 0.92, 40, false);
    expect(normalLeft.collided).toBe(true);
    expect(normalLeft.playerX).toBeGreaterThan(-7.3);
    expect(normalLeft.playerSpeedMs).toBeLessThan(40);

    const rnrLeft = resolveHighwayGuardrailCollision(-7.6, 0.92, 18, true);
    expect(rnrLeft.collided).toBe(false);

    const normalRight = resolveHighwayGuardrailCollision(8.0, 0.92, 40, false);
    expect(normalRight.collided).toBe(true);
    expect(normalRight.playerX).toBeLessThan(7.3);
  });

  it('blocks concrete toll booth pillars and stalled blocked-lane car solidly', () => {
    const boothHit = resolveTollPlazaObstacleCollision({
      playerX: 0,
      playerZ: 1595,
      playerWidth: 1.85,
      playerLength: 4.5,
      playerSpeedMs: 30,
      tollZ: 1600,
      blockedLaneIdx: 3,
    });
    expect(boothHit.collided).toBe(true);
    expect(boothHit.obstacle).toBe('booth');
    expect(boothHit.playerSpeedMs).toBeLessThan(15);

    const blockedHit = resolveTollPlazaObstacleCollision({
      playerX: 5.4,
      playerZ: 1592.5,
      playerWidth: 1.85,
      playerLength: 4.5,
      playerSpeedMs: 28,
      tollZ: 1600,
      blockedLaneIdx: 3,
    });
    expect(blockedHit.collided).toBe(true);
    expect(blockedHit.obstacle).toBe('blocked_car');
    expect(blockedHit.playerSpeedMs).toBeLessThan(12);
  });
});
