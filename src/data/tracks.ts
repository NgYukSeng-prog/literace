export interface TrackSample {
  s: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  curvature: number; // signed rad/m
  recommendedSpeedMs: number;
  zone: 'fast' | 'medium' | 'brake';
}

export interface BrakingBoardMeta {
  s: number;
  label: '150' | '100' | '50';
}

export interface SepangTrackData {
  samples: TrackSample[];
  totalLengthM: number;
  roadHalfWidthM: number;
  kerbOuterM: number;
  gravelOuterM: number;
  barrierHalfWidthM: number;
  sectorBoundariesM: [number, number];
  brakingBoards: BrakingBoardMeta[];
  minimapPath: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/**
 * Closed-loop stylized Sepang International Circuit control points (clockwise).
 * Features Pit Straight, T1–T2 hairpin, T3–T6 sweeping S-curves, T7–T8 right,
 * T9 hairpin, twin Back Straight, and T15 final hairpin returning to Pit Straight.
 */
const CONTROL_POINTS: Array<[number, number]> = [
  [0, -180],
  [0, 60],
  [0, 260],
  [28, 355],
  [105, 360],
  [145, 295],
  [120, 200],
  [175, 130],
  [265, 165],
  [335, 115],
  [350, 20],
  [275, -55],
  [255, -145],
  [310, -230],
  [265, -315],
  [175, -320],
  [135, -240],
  [118, -60],
  [92, 195],
  [52, 235],
  [48, -140],
  [30, -255],
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildSepangTrack(): SepangTrackData {
  const nCtrl = CONTROL_POINTS.length;
  const rawPts: Array<{ x: number; z: number }> = [];
  const subPerSeg = 22;

  for (let i = 0; i < nCtrl; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + nCtrl) % nCtrl];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % nCtrl];
    const p3 = CONTROL_POINTS[(i + 2) % nCtrl];
    for (let j = 0; j < subPerSeg; j++) {
      const t = j / subPerSeg;
      rawPts.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        z: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
      });
    }
  }

  // Arc-length table
  const cumLen: number[] = [0];
  for (let i = 1; i <= rawPts.length; i++) {
    const a = rawPts[i - 1];
    const b = rawPts[i % rawPts.length];
    cumLen.push(cumLen[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const totalLengthM = cumLen[rawPts.length];

  // Re-sample evenly
  const sampleCount = 420;
  const evenPts: Array<{ s: number; x: number; z: number }> = [];
  let cursor = 0;
  for (let i = 0; i < sampleCount; i++) {
    const targetS = (i / sampleCount) * totalLengthM;
    while (cursor < rawPts.length - 1 && cumLen[cursor + 1] < targetS) {
      cursor += 1;
    }
    const segStart = cumLen[cursor];
    const segEnd = cumLen[cursor + 1];
    const frac = segEnd > segStart ? (targetS - segStart) / (segEnd - segStart) : 0;
    const a = rawPts[cursor];
    const b = rawPts[(cursor + 1) % rawPts.length];
    evenPts.push({
      s: targetS,
      x: a.x + (b.x - a.x) * frac,
      z: a.z + (b.z - a.z) * frac,
    });
  }

  // Tangents, normals & smoothed curvature
  const samples: TrackSample[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < sampleCount; i++) {
    const prev = evenPts[(i - 1 + sampleCount) % sampleCount];
    const curr = evenPts[i];
    const next = evenPts[(i + 1) % sampleCount];

    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.max(1e-5, Math.hypot(dx, dz));
    const tx = dx / len;
    const tz = dz / len;
    // Left-hand normal pointing right from forward tangent (+Z -> -X right)
    const nx = -tz;
    const nz = tx;

    const a1 = Math.atan2(curr.x - prev.x, curr.z - prev.z);
    const a2 = Math.atan2(next.x - curr.x, next.z - curr.z);
    let dAngle = a2 - a1;
    while (dAngle > Math.PI) dAngle -= Math.PI * 2;
    while (dAngle < -Math.PI) dAngle += Math.PI * 2;
    const ds = totalLengthM / sampleCount;
    const curvature = dAngle / ds;
    const absK = Math.abs(curvature);

    const recommendedSpeedMs = Math.max(16, Math.min(82, Math.sqrt(12.2 / Math.max(0.001, absK))));
    const zone: TrackSample['zone'] =
      absK > 0.014 ? 'brake' : absK > 0.007 ? 'medium' : 'fast';

    if (curr.x < minX) minX = curr.x;
    if (curr.x > maxX) maxX = curr.x;
    if (curr.z < minZ) minZ = curr.z;
    if (curr.z > maxZ) maxZ = curr.z;

    samples.push({
      s: curr.s,
      x: curr.x,
      z: curr.z,
      tx,
      tz,
      nx,
      nz,
      curvature,
      recommendedSpeedMs,
      zone,
    });
  }

  // Braking boards placed before major heavy braking zones
  const brakingBoards: BrakingBoardMeta[] = [];
  let lastZoneStart = -200;
  for (let i = 0; i < sampleCount; i++) {
    const prev = samples[(i - 1 + sampleCount) % sampleCount];
    const curr = samples[i];
    if (curr.zone === 'brake' && prev.zone !== 'brake' && curr.s - lastZoneStart > 220) {
      lastZoneStart = curr.s;
      brakingBoards.push({ s: (curr.s - 150 + totalLengthM) % totalLengthM, label: '150' });
      brakingBoards.push({ s: (curr.s - 100 + totalLengthM) % totalLengthM, label: '100' });
      brakingBoards.push({ s: (curr.s - 50 + totalLengthM) % totalLengthM, label: '50' });
    }
  }

  // Minimap SVG path (100x100 viewBox)
  const pad = 10;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = (100 - pad * 2) / Math.max(spanX, spanZ);
  const mapX = (x: number) => pad + (x - minX) * scale + (100 - pad * 2 - spanX * scale) * 0.5;
  const mapY = (z: number) => 100 - (pad + (z - minZ) * scale + (100 - pad * 2 - spanZ * scale) * 0.5);

  const minimapPath =
    samples
      .filter((_, idx) => idx % 3 === 0)
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(pt.x).toFixed(1)} ${mapY(pt.z).toFixed(1)}`)
      .join(' ') + ' Z';

  return {
    samples,
    totalLengthM,
    roadHalfWidthM: 7.2,
    kerbOuterM: 8.1,
    gravelOuterM: 11.2,
    barrierHalfWidthM: 11.6,
    sectorBoundariesM: [totalLengthM / 3, (totalLengthM * 2) / 3],
    brakingBoards,
    minimapPath,
    bounds: { minX, maxX, minZ, maxZ },
  };
}

export const SEPANG_TRACK: SepangTrackData = buildSepangTrack();

export function sampleSepangAtS(s: number): TrackSample {
  const len = SEPANG_TRACK.totalLengthM;
  const normS = ((s % len) + len) % len;
  const count = SEPANG_TRACK.samples.length;
  const idxF = (normS / len) * count;
  const i0 = Math.floor(idxF) % count;
  const i1 = (i0 + 1) % count;
  const frac = idxF - Math.floor(idxF);
  const a = SEPANG_TRACK.samples[i0];
  const b = SEPANG_TRACK.samples[i1];

  const tx = a.tx + (b.tx - a.tx) * frac;
  const tz = a.tz + (b.tz - a.tz) * frac;
  const tLen = Math.max(1e-5, Math.hypot(tx, tz));
  const utx = tx / tLen;
  const utz = tz / tLen;

  return {
    s: normS,
    x: a.x + (b.x - a.x) * frac,
    z: a.z + (b.z - a.z) * frac,
    tx: utx,
    tz: utz,
    nx: -utz,
    nz: utx,
    curvature: a.curvature + (b.curvature - a.curvature) * frac,
    recommendedSpeedMs: a.recommendedSpeedMs + (b.recommendedSpeedMs - a.recommendedSpeedMs) * frac,
    zone: a.zone,
  };
}

export interface SepangLateralState {
  lateralM: number; // signed offset along track normal (-roadHalfWidth..+roadHalfWidth)
  headingErrRad: number; // car yaw relative to track tangent (+ = visual left, - = visual right)
  lateralVelMs: number;
  forwardProgressMs: number;
  slipRatio: number; // 0..1 cornering scrub/drift
  onKerb: boolean;
  onGravel: boolean;
  speedPenaltyFactor: number;
}

export function stepSepangLateral(params: {
  lateralM: number;
  headingErrRad?: number;
  steer: number; // -1 left .. +1 right
  speedMs: number;
  curvature: number;
  tireMu: number;
  dt: number;
}): SepangLateralState {
  const dt = Math.min(0.05, Math.max(0.001, params.dt));
  const prevHeading = params.headingErrRad ?? 0;
  const absLat = Math.abs(params.lateralM);
  const onKerb = absLat > SEPANG_TRACK.roadHalfWidthM - 0.8 && absLat <= SEPANG_TRACK.kerbOuterM;
  const onGravel = absLat > SEPANG_TRACK.kerbOuterM;

  const surfaceGrip = onGravel ? 0.56 : onKerb ? 0.92 : 1.0;
  const speedBlend = Math.min(1, params.speedMs / 3.5);
  // Track tangent T = (sin θ, cos θ), normal N = (-tz, tx) points visual RIGHT.
  // Steering right (steer = +1) rotates heading negatively (yawRate < 0) so v_N = -v*sin(heading) > 0.
  const desiredYawRate =
    -params.steer * (1.25 + Math.min(0.65, params.speedMs * 0.012)) * speedBlend * surfaceGrip;
  const maxLatAccel = params.tireMu * surfaceGrip * 13.8;
  const maxGripYawRate = maxLatAccel / Math.max(7.5, params.speedMs);
  const yawRate = Math.sign(desiredYawRate) * Math.min(Math.abs(desiredYawRate), maxGripYawRate);

  const cornerAccel = Math.abs(params.speedMs * params.speedMs * params.curvature);
  const steerOverGrip = Math.max(0, Math.abs(desiredYawRate) - maxGripYawRate);
  const cornerOverGrip = Math.abs(params.steer) > 0.1 ? Math.max(0, cornerAccel - maxLatAccel) : 0;
  const slipRatio = Math.min(1, steerOverGrip / 1.1 + cornerOverGrip / 14);

  const forwardProgressMs = Math.max(0, params.speedMs * Math.cos(prevHeading));
  let nextHeading = prevHeading + (yawRate - params.curvature * forwardProgressMs) * dt;

  // Straight-line micro-caster only so players don't fight 1-deg keyboard wobble on straights;
  // corners have ZERO auto-steer!
  if (
    Math.abs(params.steer) < 0.05 &&
    Math.abs(params.curvature) < 0.0012 &&
    Math.abs(nextHeading) < 0.055
  ) {
    nextHeading *= Math.exp(-dt * 2.0);
  }
  nextHeading = Math.max(-0.95, Math.min(0.95, nextHeading));

  const midHeading = (prevHeading + nextHeading) * 0.5;
  const lateralVelMs = -params.speedMs * Math.sin(midHeading);

  const clampedLat = Math.max(
    -SEPANG_TRACK.barrierHalfWidthM,
    Math.min(SEPANG_TRACK.barrierHalfWidthM, params.lateralM + lateralVelMs * dt)
  );

  // Deflect outbound heading back toward parallel when scraping the barrier
  if (Math.abs(clampedLat) >= SEPANG_TRACK.barrierHalfWidthM - 0.01) {
    if (clampedLat > 0 && nextHeading < 0) nextHeading *= 0.25;
    if (clampedLat < 0 && nextHeading > 0) nextHeading *= 0.25;
  }

  // Gentle speed scrub during heavy corner slip or gravel runoff
  const speedPenaltyFactor = onGravel ? 0.9 : Math.max(0.95, 1 - slipRatio * 0.045);

  return {
    lateralM: clampedLat,
    headingErrRad: nextHeading,
    lateralVelMs,
    forwardProgressMs,
    slipRatio,
    onKerb,
    onGravel,
    speedPenaltyFactor,
  };
}

export function getMinimapCoords(x: number, z: number): { mx: number; my: number } {
  const { minX, maxX, minZ, maxZ } = SEPANG_TRACK.bounds;
  const pad = 10;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = (100 - pad * 2) / Math.max(spanX, spanZ);
  return {
    mx: pad + (x - minX) * scale + (100 - pad * 2 - spanX * scale) * 0.5,
    my: 100 - (pad + (z - minZ) * scale + (100 - pad * 2 - spanZ * scale) * 0.5),
  };
}
