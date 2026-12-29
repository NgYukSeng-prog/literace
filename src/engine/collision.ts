import { HIGHWAY_LANE_X } from './highwayRules';

export interface TrafficCollider {
  x: number;
  z: number;
  width: number;
  length: number;
  speedMs: number;
  hitCooldownS: number;
  wobbleTimer: number;
  hazardTimer: number;
  lateralVelMs?: number;
}

export interface HighwayTrafficCollisionResult {
  collided: boolean;
  shouldPenalize: boolean;
  kind: 'none' | 'rear_end' | 'side_swipe';
  playerX: number;
  playerZ: number;
  playerSpeedMs: number;
  yawImpulse: number;
  contactX: number;
  contactY: number;
  contactZ: number;
  sparkDirX: number;
  sparkDirZ: number;
}

export const HIGHWAY_TOLL_PILLAR_XS = [-7.2, -3.6, 0, 3.6, 7.2] as const;

/**
 * Solid AABB collision resolution against highway traffic cars.
 * NEVER permanently disables collision on a traffic car so players can never ghost
 * through lorries, buses, Myvis, or Hiluxes. Uses hitCooldownS only to throttle
 * score penalties / audio thuds.
 */
export function resolveHighwayTrafficCollision(params: {
  playerX: number;
  playerZ: number;
  playerWidth: number;
  playerLength: number;
  playerSpeedMs: number;
  traffic: TrafficCollider;
}): HighwayTrafficCollisionResult {
  const { traffic } = params;
  const hitX = (traffic.width + params.playerWidth) * 0.48;
  const hitZ = (traffic.length + params.playerLength) * 0.48;

  const signedDx = params.playerX - traffic.x;
  const signedDz = params.playerZ - traffic.z;
  const absDx = Math.abs(signedDx);
  const absDz = Math.abs(signedDz);

  if (absDx >= hitX || absDz >= hitZ) {
    return {
      collided: false,
      shouldPenalize: false,
      kind: 'none',
      playerX: params.playerX,
      playerZ: params.playerZ,
      playerSpeedMs: params.playerSpeedMs,
      yawImpulse: 0,
      contactX: 0,
      contactY: 0,
      contactZ: 0,
      sparkDirX: 0,
      sparkDirZ: 0,
    };
  }

  const overlapX = hitX - absDx;
  const overlapZ = hitZ - absDz;
  const shouldPenalize = traffic.hitCooldownS <= 0;

  if (shouldPenalize) {
    traffic.hitCooldownS = 0.45;
  }
  traffic.wobbleTimer = Math.max(traffic.wobbleTimer, 0.75);
  traffic.hazardTimer = Math.max(traffic.hazardTimer, 2.0);

  const isAxialImpact = overlapZ < overlapX || absDx < hitX * 0.55;
  if (isAxialImpact) {
    // Rear-end or front-end solid impact (prevents dead-center high-speed side-warp)
    const pushBack = signedDz <= 0;
    const nextPlayerZ = pushBack ? traffic.z - hitZ - 0.06 : traffic.z + hitZ + 0.06;
    const relSpeed = Math.max(0, params.playerSpeedMs - traffic.speedMs);
    if (pushBack) {
      traffic.speedMs = Math.min(46, traffic.speedMs + Math.min(10, relSpeed * 0.35));
    } else {
      traffic.speedMs = Math.max(6, traffic.speedMs - Math.min(6, relSpeed * 0.25));
    }
    const nextSpeedMs = pushBack
      ? Math.min(params.playerSpeedMs * 0.45, Math.max(0, traffic.speedMs * 0.85))
      : Math.max(params.playerSpeedMs * 0.82, traffic.speedMs + 2);

    const contactX = (params.playerX + traffic.x) * 0.5;
    const contactZ = pushBack ? traffic.z - traffic.length * 0.48 : traffic.z + traffic.length * 0.48;
    const lateralSign = signedDx === 0 ? 1 : Math.sign(signedDx);

    return {
      collided: true,
      shouldPenalize,
      kind: 'rear_end',
      playerX: params.playerX,
      playerZ: nextPlayerZ,
      playerSpeedMs: nextSpeedMs,
      yawImpulse: lateralSign * 0.14,
      contactX,
      contactY: 0.72,
      contactZ,
      sparkDirX: lateralSign * 0.4,
      sparkDirZ: pushBack ? -1 : 1,
    };
  }

  // Side-swipe solid separation + lateral knockback
  const sepSign = signedDx < 0 ? -1 : 1;
  const nextPlayerX = Math.max(-8.8, Math.min(8.0, traffic.x + sepSign * (hitX + 0.08)));
  traffic.x = Math.max(-6.8, Math.min(6.8, traffic.x - sepSign * 0.28));
  traffic.lateralVelMs = (traffic.lateralVelMs ?? 0) - sepSign * 1.4;

  const contactX = traffic.x + sepSign * traffic.width * 0.48;
  const contactZ = (params.playerZ + traffic.z) * 0.5;

  return {
    collided: true,
    shouldPenalize,
    kind: 'side_swipe',
    playerX: nextPlayerX,
    playerZ: params.playerZ,
    playerSpeedMs: params.playerSpeedMs * 0.78,
    yawImpulse: sepSign * 0.18,
    contactX,
    contactY: 0.68,
    contactZ,
    sparkDirX: sepSign,
    sparkDirZ: -0.6,
  };
}

export interface GuardrailCollisionResult {
  collided: boolean;
  playerX: number;
  playerSpeedMs: number;
  yawImpulse: number;
  contactX: number;
  sparkDirX: number;
}

/**
 * Solid steel guardrail containment along the PLUS/Karak highway.
 * Relaxes the left boundary while in the R&R bay so players can pull in to refuel / DC fast charge.
 */
export function resolveHighwayGuardrailCollision(
  playerX: number,
  playerHalfWidth: number,
  playerSpeedMs: number,
  inRnrZone: boolean
): GuardrailCollisionResult {
  const minX = (inRnrZone ? -9.0 : -8.2) + playerHalfWidth;
  const maxX = 8.2 - playerHalfWidth;

  if (playerX < minX) {
    return {
      collided: true,
      playerX: minX + 0.04,
      playerSpeedMs: playerSpeedMs * 0.88,
      yawImpulse: 0.14,
      contactX: minX - playerHalfWidth,
      sparkDirX: 1,
    };
  }
  if (playerX > maxX) {
    return {
      collided: true,
      playerX: maxX - 0.04,
      playerSpeedMs: playerSpeedMs * 0.88,
      yawImpulse: -0.14,
      contactX: maxX + playerHalfWidth,
      sparkDirX: -1,
    };
  }
  return {
    collided: false,
    playerX,
    playerSpeedMs,
    yawImpulse: 0,
    contactX: playerX,
    sparkDirX: 0,
  };
}

export interface TollObstacleCollisionResult {
  collided: boolean;
  obstacle: 'none' | 'booth' | 'blocked_car';
  playerX: number;
  playerZ: number;
  playerSpeedMs: number;
  yawImpulse: number;
  contactX: number;
  contactY: number;
  contactZ: number;
  sparkDirX: number;
  sparkDirZ: number;
}

/**
 * Solid collision against Plaza Tol concrete booth islands (x = -7.2, -3.6, 0, 3.6, 7.2)
 * and the stalled "BAKI TIDAK MENCUKUPI" car waiting inside the blocked lane.
 */
export function resolveTollPlazaObstacleCollision(params: {
  playerX: number;
  playerZ: number;
  playerWidth: number;
  playerLength: number;
  playerSpeedMs: number;
  tollZ: number;
  blockedLaneIdx: number;
}): TollObstacleCollisionResult {
  const halfW = params.playerWidth * 0.5;
  const halfL = params.playerLength * 0.5;

  // 1. Concrete toll booth islands (width 0.84m -> half-width 0.42m, z ∈ [tollZ - 4.0, tollZ + 4.0])
  const boothHalfW = 0.42;
  const boothHalfL = 4.0;
  for (const bx of HIGHWAY_TOLL_PILLAR_XS) {
    const dx = params.playerX - bx;
    const dz = params.playerZ - params.tollZ;
    const hitX = boothHalfW + halfW;
    const hitZ = boothHalfL + halfL;
    if (Math.abs(dx) < hitX && Math.abs(dz) < hitZ) {
      const overlapX = hitX - Math.abs(dx);
      const overlapZ = hitZ - Math.abs(dz);
      if (overlapZ < overlapX || Math.abs(dx) < hitX * 0.55) {
        const pushBack = dz <= 0;
        const nextZ = pushBack ? params.tollZ - hitZ - 0.06 : params.tollZ + hitZ + 0.06;
        return {
          collided: true,
          obstacle: 'booth',
          playerX: params.playerX,
          playerZ: nextZ,
          playerSpeedMs: params.playerSpeedMs * 0.35,
          yawImpulse: (dx < 0 ? -1 : 1) * 0.2,
          contactX: bx + (dx < 0 ? -boothHalfW : boothHalfW),
          contactY: 0.78,
          contactZ: pushBack ? params.tollZ - boothHalfL : params.tollZ + boothHalfL,
          sparkDirX: dx < 0 ? -0.6 : 0.6,
          sparkDirZ: pushBack ? -1 : 1,
        };
      }
      const sepSign = dx < 0 ? -1 : 1;
      return {
        collided: true,
        obstacle: 'booth',
        playerX: bx + sepSign * (hitX + 0.06),
        playerZ: params.playerZ,
        playerSpeedMs: params.playerSpeedMs * 0.76,
        yawImpulse: sepSign * 0.16,
        contactX: bx + sepSign * boothHalfW,
        contactY: 0.75,
        contactZ: params.playerZ,
        sparkDirX: sepSign,
        sparkDirZ: -0.5,
      };
    }
  }

  // 2. Stalled car in the blocked lane (parked at z = tollZ - 5.2)
  if (params.blockedLaneIdx >= 0 && params.blockedLaneIdx < HIGHWAY_LANE_X.length) {
    const carX = HIGHWAY_LANE_X[params.blockedLaneIdx];
    const carZ = params.tollZ - 5.2;
    const hitX = (1.75 + params.playerWidth) * 0.48;
    const hitZ = (4.2 + params.playerLength) * 0.48;
    const dx = params.playerX - carX;
    const dz = params.playerZ - carZ;
    if (Math.abs(dx) < hitX && Math.abs(dz) < hitZ) {
      const overlapX = hitX - Math.abs(dx);
      const overlapZ = hitZ - Math.abs(dz);
      if (overlapZ < overlapX || Math.abs(dx) < hitX * 0.55) {
        const pushBack = dz <= 0;
        const nextZ = pushBack ? carZ - hitZ - 0.06 : carZ + hitZ + 0.06;
        return {
          collided: true,
          obstacle: 'blocked_car',
          playerX: params.playerX,
          playerZ: nextZ,
          playerSpeedMs: params.playerSpeedMs * 0.3,
          yawImpulse: (dx < 0 ? -1 : 1) * 0.16,
          contactX: (params.playerX + carX) * 0.5,
          contactY: 0.72,
          contactZ: pushBack ? carZ - 2.0 : carZ + 2.0,
          sparkDirX: dx < 0 ? -0.5 : 0.5,
          sparkDirZ: pushBack ? -1 : 1,
        };
      }
      const sepSign = dx < 0 ? -1 : 1;
      return {
        collided: true,
        obstacle: 'blocked_car',
        playerX: carX + sepSign * (hitX + 0.06),
        playerZ: params.playerZ,
        playerSpeedMs: params.playerSpeedMs * 0.75,
        yawImpulse: sepSign * 0.16,
        contactX: carX + sepSign * 0.85,
        contactY: 0.68,
        contactZ: (params.playerZ + carZ) * 0.5,
        sparkDirX: sepSign,
        sparkDirZ: -0.5,
      };
    }
  }

  return {
    collided: false,
    obstacle: 'none',
    playerX: params.playerX,
    playerZ: params.playerZ,
    playerSpeedMs: params.playerSpeedMs,
    yawImpulse: 0,
    contactX: 0,
    contactY: 0,
    contactZ: 0,
    sparkDirX: 0,
    sparkDirZ: 0,
  };
}
