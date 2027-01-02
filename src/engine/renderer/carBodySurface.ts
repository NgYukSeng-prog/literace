import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BodyType, CarSpec, DesignSignature } from '../../types';

/**
 * Normalized side-profile control coordinates (z in [-0.5..+0.5], y in [0..1] of bodyHeight above sillY).
 * +Z is FRONT of car; -Z is REAR of car.
 */
export interface BodySilhouetteSpec {
  cowlZ: number;
  cowlY: number;
  roofFrontZ: number;
  roofPeakZ: number;
  roofPeakY: number;
  roofRearZ: number;
  roofRearY: number;
  backlightBaseZ: number;
  backlightBaseY: number;
  noseTipZ: number;
  noseTipY: number;
  hoodMidZ: number;
  hoodMidY: number;
  tailTopZ: number;
  tailTopY: number;
  rearFaceZ: number;
  deckFrontLipY: number;
  deckRearLipY: number;
  beltMidY: number;
  bed?: {
    zStart: number;
    zEnd: number;
    floorY: number;
    wallY: number;
  };
}

export function getBodySilhouette(bodyType: BodyType): BodySilhouetteSpec {
  switch (bodyType) {
    case 'kei':
      return {
        cowlZ: 0.23,
        cowlY: 0.5,
        roofFrontZ: 0.1,
        roofPeakZ: -0.14,
        roofPeakY: 0.96,
        roofRearZ: -0.4,
        roofRearY: 0.94,
        backlightBaseZ: -0.46,
        backlightBaseY: 0.54,
        noseTipZ: 0.492,
        noseTipY: 0.34,
        hoodMidZ: 0.35,
        hoodMidY: 0.47,
        tailTopZ: -0.48,
        tailTopY: 0.51,
        rearFaceZ: -0.492,
        deckFrontLipY: 0.39,
        deckRearLipY: 0.49,
        beltMidY: 0.52,
      };
    case 'hatchback':
      return {
        cowlZ: 0.2,
        cowlY: 0.51,
        roofFrontZ: 0.0,
        roofPeakZ: -0.16,
        roofPeakY: 0.95,
        roofRearZ: -0.36,
        roofRearY: 0.92,
        backlightBaseZ: -0.458,
        backlightBaseY: 0.56,
        noseTipZ: 0.492,
        noseTipY: 0.33,
        hoodMidZ: 0.33,
        hoodMidY: 0.46,
        tailTopZ: -0.478,
        tailTopY: 0.52,
        rearFaceZ: -0.492,
        deckFrontLipY: 0.37,
        deckRearLipY: 0.5,
        beltMidY: 0.54,
      };
    case 'fastback':
      return {
        cowlZ: 0.195,
        cowlY: 0.5,
        roofFrontZ: -0.02,
        roofPeakZ: -0.14,
        roofPeakY: 0.93,
        roofRearZ: -0.28,
        roofRearY: 0.87,
        backlightBaseZ: -0.448,
        backlightBaseY: 0.545,
        noseTipZ: 0.494,
        noseTipY: 0.3,
        hoodMidZ: 0.33,
        hoodMidY: 0.44,
        tailTopZ: -0.48,
        tailTopY: 0.52,
        rearFaceZ: -0.494,
        deckFrontLipY: 0.33,
        deckRearLipY: 0.5,
        beltMidY: 0.535,
      };
    case 'suv':
      return {
        cowlZ: 0.2,
        cowlY: 0.54,
        roofFrontZ: 0.03,
        roofPeakZ: -0.16,
        roofPeakY: 0.96,
        roofRearZ: -0.37,
        roofRearY: 0.93,
        backlightBaseZ: -0.455,
        backlightBaseY: 0.575,
        noseTipZ: 0.49,
        noseTipY: 0.39,
        hoodMidZ: 0.34,
        hoodMidY: 0.515,
        tailTopZ: -0.48,
        tailTopY: 0.545,
        rearFaceZ: -0.494,
        deckFrontLipY: 0.43,
        deckRearLipY: 0.53,
        beltMidY: 0.565,
      };
    case 'mpv':
      return {
        cowlZ: 0.26,
        cowlY: 0.51,
        roofFrontZ: 0.09,
        roofPeakZ: -0.15,
        roofPeakY: 0.96,
        roofRearZ: -0.41,
        roofRearY: 0.94,
        backlightBaseZ: -0.464,
        backlightBaseY: 0.545,
        noseTipZ: 0.49,
        noseTipY: 0.36,
        hoodMidZ: 0.36,
        hoodMidY: 0.48,
        tailTopZ: -0.485,
        tailTopY: 0.525,
        rearFaceZ: -0.494,
        deckFrontLipY: 0.41,
        deckRearLipY: 0.51,
        beltMidY: 0.535,
      };
    case 'pickup':
      return {
        cowlZ: 0.2,
        cowlY: 0.545,
        roofFrontZ: 0.07,
        roofPeakZ: -0.03,
        roofPeakY: 0.96,
        roofRearZ: -0.135,
        roofRearY: 0.95,
        backlightBaseZ: -0.155,
        backlightBaseY: 0.56,
        noseTipZ: 0.49,
        noseTipY: 0.44,
        hoodMidZ: 0.34,
        hoodMidY: 0.53,
        tailTopZ: -0.482,
        tailTopY: 0.545,
        rearFaceZ: -0.493,
        deckFrontLipY: 0.48,
        deckRearLipY: 0.535,
        beltMidY: 0.558,
        bed: {
          zStart: -0.472,
          zEnd: -0.165,
          floorY: 0.38,
          wallY: 0.555,
        },
      };
    case 'sedan':
    default:
      return {
        cowlZ: 0.205,
        cowlY: 0.515,
        roofFrontZ: -0.005,
        roofPeakZ: -0.13,
        roofPeakY: 0.94,
        roofRearZ: -0.265,
        roofRearY: 0.885,
        backlightBaseZ: -0.41,
        backlightBaseY: 0.555,
        noseTipZ: 0.493,
        noseTipY: 0.32,
        hoodMidZ: 0.335,
        hoodMidY: 0.465,
        tailTopZ: -0.478,
        tailTopY: 0.53,
        rearFaceZ: -0.493,
        deckFrontLipY: 0.365,
        deckRearLipY: 0.515,
        beltMidY: 0.545,
      };
  }
}

export interface CarSurfaceMetrics {
  sil: BodySilhouetteSpec;
  length: number;
  width: number;
  outerW: number;
  halfW: number;
  cabinBaseWidth: number;
  sillY: number;
  bodyHeight: number;
  frontAxleZ: number;
  rearAxleZ: number;
  wheelRadius: number;
  visualArchR: number;
  archAlphaRad: number;
  frontTipZ: number;
  rearTipZ: number;
  frontBow: number;
  rearBow: number;
  frontTaper: number;
  rearTaper: number;
  isBoxy: boolean;
  evalDeckY: (z: number) => number;
  evalFrontZAtX: (x: number, y?: number) => number;
  evalRearZAtX: (x: number, y?: number) => number;
  evalSideXAtZY: (z: number, y: number, side: -1 | 1) => number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-5, e1 - e0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function evalCatmull1D(pts: Array<[number, number]>, z: number): number {
  if (z <= pts[0][0]) return pts[0][1];
  const n = pts.length;
  if (z >= pts[n - 1][0]) return pts[n - 1][1];
  for (let i = 0; i < n - 1; i++) {
    const [z1, y1] = pts[i];
    const [z2, y2] = pts[i + 1];
    if (z >= z1 && z <= z2) {
      const t = (z - z1) / Math.max(1e-5, z2 - z1);
      const y0 = i > 0 ? pts[i - 1][1] : y1 - (y2 - y1) * 0.5;
      const y3 = i + 2 < n ? pts[i + 2][1] : y2 + (y2 - y1) * 0.5;
      const t2 = t * t;
      const t3 = t2 * t;
      return (
        0.5 *
        (2 * y1 +
          (-y0 + y2) * t +
          (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 +
          (-y0 + 3 * y1 - 3 * y2 + y3) * t3)
      );
    }
  }
  return pts[n - 1][1];
}

export function computeCarSurfaceMetrics(car: CarSpec): CarSurfaceMetrics {
  const v = car.visual;
  const sig: DesignSignature = v.designSignature ?? 'toyota_modern';
  const sil = getBodySilhouette(car.bodyType);

  const length = v.length;
  const width = v.width;
  const sillY = Math.max(0.11, v.groundClearance);
  const bodyHeight = Math.max(0.95, v.height - sillY);
  const outerW = width - 0.03;
  const halfW = outerW * 0.5;
  const cabinBaseWidth =
    outerW * (car.bodyType === 'suv' || car.bodyType === 'mpv' ? 0.89 : 0.86);

  const frontAxleZ = v.wheelbase * 0.5;
  const rearAxleZ = -v.wheelbase * 0.5;
  const frontTipZ = sil.noseTipZ * length;
  const rearTipZ = sil.rearFaceZ * length;

  const isBoxy = car.bodyType === 'kei' || car.bodyType === 'pickup';
  const frontBow = isBoxy ? 0.055 : 0.14;
  const rearBow = isBoxy ? 0.038 : 0.095;
  const frontTaper = isBoxy ? 0.09 : 0.165;
  const rearTaper = isBoxy ? 0.065 : 0.12;

  const maxSafeArchR = Math.min(
    frontTipZ - 0.16 - frontAxleZ,
    rearAxleZ - (rearTipZ + 0.16),
    Math.abs(frontAxleZ - rearAxleZ) * 0.43
  );
  const visualArchR = Math.max(
    v.wheelRadius * 1.07,
    Math.min(v.wheelRadius * 1.155, maxSafeArchR)
  );
  const dyRatio = Math.max(
    -0.45,
    Math.min(0.82, (v.wheelRadius - sillY) / Math.max(0.1, visualArchR))
  );
  const archAlphaRad = Math.asin(dyRatio);

  // Smooth Catmull-Rom beltline / hood / trunk deck profile (z sorted ascending rear->front)
  const deckPts: Array<[number, number]> = [
    [rearTipZ, sillY + sil.deckRearLipY * bodyHeight],
    [sil.tailTopZ * length, sillY + sil.tailTopY * bodyHeight],
    [sil.backlightBaseZ * length, sillY + sil.backlightBaseY * bodyHeight],
    [-0.12 * length, sillY + sil.beltMidY * bodyHeight],
    [sil.cowlZ * length, sillY + sil.cowlY * bodyHeight],
    [sil.hoodMidZ * length, sillY + sil.hoodMidY * bodyHeight],
    [frontTipZ, sillY + sil.deckFrontLipY * bodyHeight],
  ];
  const evalDeckY = (z: number) => evalCatmull1D(deckPts, z);

  // Shared corner super-ellipse rounding + side S-curve sculpture (single source of truth!)
  const frontTaperStart = Math.min(frontTipZ - 0.25, frontAxleZ + visualArchR * 0.65);
  const rearTaperStart = Math.max(rearTipZ + 0.25, rearAxleZ - visualArchR * 0.65);
  const flareStrength =
    sig === 'toyota_hilux_grs' || v.widebody
      ? 0.044
      : sig === 'toyota_gr' || sig === 'honda_type_r'
        ? 0.036
        : 0.022;

  const evalCornerScaleX = (z: number): number => {
    if (z > frontTaperStart) {
      const u = clamp01((z - frontTaperStart) / Math.max(0.12, frontTipZ - frontTaperStart));
      return 1 - frontTaper + frontTaper * Math.pow(Math.max(0, 1 - Math.pow(u, 2.75)), 0.55);
    }
    if (z < rearTaperStart) {
      const u = clamp01((rearTaperStart - z) / Math.max(0.12, rearTaperStart - rearTipZ));
      return 1 - rearTaper + rearTaper * Math.pow(Math.max(0, 1 - Math.pow(u, 2.75)), 0.55);
    }
    return 1;
  };

  const evalSideCurveScale = (z: number, y: number): number => {
    const deckY = evalDeckY(z);
    const hNorm = clamp01((y - sillY) / Math.max(0.22, deckY - sillY));
    const distF = Math.hypot(z - frontAxleZ, y - v.wheelRadius);
    const distR = Math.hypot(z - rearAxleZ, y - v.wheelRadius);
    const archSafe = smoothstep(visualArchR * 1.03, visualArchR * 1.28, Math.min(distF, distR));

    // Lower rocker sill tuck
    const rockerTuck = 0.055 * Math.pow(clamp01((0.26 - hNorm) / 0.26), 1.6) * archSafe;
    // Athletic mid-door subtle scallop crease
    const doorMask =
      smoothstep(rearAxleZ + visualArchR * 0.9, rearAxleZ + visualArchR * 1.45, z) *
      smoothstep(frontAxleZ - visualArchR * 0.9, frontAxleZ - visualArchR * 1.45, z);
    const scallop =
      0.018 * Math.exp(-Math.pow((hNorm - 0.34) / 0.12, 2)) * doorMask * (isBoxy ? 0.3 : 1);
    // Gentle mid-body convex swell
    const swell = 0.022 * Math.sin(hNorm * Math.PI);
    // Upper shoulder tumblehome roll into beltline
    const shoulderRoll = 0.068 * Math.pow(clamp01((hNorm - 0.68) / 0.32), 1.75);

    return 1 + swell - rockerTuck - scallop - shoulderRoll;
  };

  const evalFenderBlister = (z: number, y: number): number => {
    const distF = Math.hypot(z - frontAxleZ, y - v.wheelRadius);
    const distR = Math.hypot(z - rearAxleZ, y - v.wheelRadius);
    const dMin = Math.min(distF, distR);
    if (dMin > visualArchR * 1.48) return 0;
    const t = clamp01((dMin - visualArchR) / (visualArchR * 0.48));
    // Smooth outward muscular arch flare peaking right at the wheel lip
    return flareStrength * Math.pow(1 - t, 1.85);
  };

  const evalSideXAtZY = (z: number, y: number, side: -1 | 1): number => {
    const w =
      halfW * evalCornerScaleX(z) * evalSideCurveScale(z, y) + evalFenderBlister(z, y);
    return side * w;
  };

  const evalFrontZAtX = (x: number, y = sillY + sil.noseTipY * bodyHeight): number => {
    const deckY = evalDeckY(frontTipZ);
    const hNorm = clamp01((y - sillY) / Math.max(0.22, deckY - sillY));
    const xn = Math.min(1, Math.abs(x) / Math.max(0.1, halfW));
    const bow = frontBow * Math.pow(Math.max(0, 1 - xn * xn), 0.72);
    // Subtle bumper aerodynamic profile: nose peak around mid-height, slight lower chin undercut & upper hood roll-back
    const midBulge = 0.048 * Math.sin(hNorm * Math.PI);
    const chinTuck = hNorm < 0.2 ? -0.025 * ((0.2 - hNorm) / 0.2) : 0;
    const topRoll = hNorm > 0.78 ? -0.068 * Math.pow((hNorm - 0.78) / 0.22, 1.6) : 0;
    return frontTipZ - frontBow * 0.72 + bow + midBulge + chinTuck + topRoll;
  };

  const evalRearZAtX = (x: number, y = sillY + sil.tailTopY * bodyHeight * 0.7): number => {
    const deckY = evalDeckY(rearTipZ);
    const hNorm = clamp01((y - sillY) / Math.max(0.22, deckY - sillY));
    const xn = Math.min(1, Math.abs(x) / Math.max(0.1, halfW));
    const bow = rearBow * Math.pow(Math.max(0, 1 - xn * xn), 0.72);
    const midBulge = 0.03 * Math.sin(hNorm * Math.PI);
    const diffTuck = hNorm < 0.22 ? 0.03 * ((0.22 - hNorm) / 0.22) : 0;
    const topRoll = hNorm > 0.8 ? 0.042 * Math.pow((hNorm - 0.8) / 0.2, 1.5) : 0;
    return rearTipZ + rearBow * 0.72 - bow - midBulge + diffTuck + topRoll;
  };

  return {
    sil,
    length,
    width,
    outerW,
    halfW,
    cabinBaseWidth,
    sillY,
    bodyHeight,
    frontAxleZ,
    rearAxleZ,
    wheelRadius: v.wheelRadius,
    visualArchR,
    archAlphaRad,
    frontTipZ,
    rearTipZ,
    frontBow,
    rearBow,
    frontTaper,
    rearTaper,
    isBoxy,
    evalDeckY,
    evalFrontZAtX,
    evalRearZAtX,
    evalSideXAtZY,
  };
}

/**
 * Helper to append an indexed quad grid into flat vertex/index buffers.
 */
class MeshBuf {
  pos: number[] = [];
  idx: number[] = [];

  vert(x: number, y: number, z: number): number {
    const id = this.pos.length / 3;
    this.pos.push(x, y, z);
    return id;
  }

  quad(a: number, b: number, c: number, d: number, flip = false): void {
    if (!flip) {
      this.idx.push(a, b, c, a, c, d);
    } else {
      this.idx.push(a, c, b, a, d, c);
    }
  }

  toGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setIndex(this.idx);
    const welded = mergeVertices(geo, 1e-4);
    geo.dispose();
    welded.computeVertexNormals();
    return welded;
  }
}

function addGridPatch(
  buf: MeshBuf,
  cols: number,
  rows: number,
  evalPt: (u: number, v: number) => [number, number, number],
  flip: boolean
): void {
  const grid: number[][] = [];
  for (let r = 0; r <= rows; r++) {
    const rv = r / rows;
    const row: number[] = [];
    for (let c = 0; c <= cols; c++) {
      const cu = c / cols;
      const [x, y, z] = evalPt(cu, rv);
      row.push(buf.vert(x, y, z));
    }
    grid.push(row);
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      buf.quad(grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c], flip);
    }
  }
}

function applyEndBowToZ(m: CarSurfaceMetrics, x: number, y: number, z: number): number {
  const fStart = m.frontTipZ - 0.55;
  const rStart = m.rearTipZ + 0.55;
  if (z > fStart) {
    const t = clamp01((z - fStart) / 0.55);
    const fTarget = m.evalFrontZAtX(x, y);
    return lerp(z, fTarget, Math.pow(t, 1.8));
  }
  if (z < rStart) {
    const t = clamp01((rStart - z) / 0.55);
    const rTarget = m.evalRearZAtX(x, y);
    return lerp(z, rTarget, Math.pow(t, 1.8));
  }
  return z;
}

/**
 * Adds a conformal radial-polar wheel-arch patch (zero flat-slab ExtrudeGeometry facets!)
 * with a rolled inner sheet-metal return flange.
 */
function addWheelArchPatch(
  buf: MeshBuf,
  m: CarSurfaceMetrics,
  axleZ: number,
  zMin: number,
  zMax: number,
  side: -1 | 1
): void {
  const rInner = m.visualArchR;
  const cy = m.wheelRadius;
  const alpha = m.archAlphaRad;
  const angStart = Math.PI + alpha; // rear-bottom intersection with sillY
  const angEnd = -alpha; // front-bottom intersection with sillY

  const segRear = 5;
  const segTop = 6;
  const segFront = 5;
  const totalAng = segRear + segTop + segFront;
  const radialRings = 3;

  const yTopRear = m.evalDeckY(zMin);
  const yTopFront = m.evalDeckY(zMax);

  // Outer perimeter samples matching exact edges of adjacent door & bumper wrap patches
  const outerPts: Array<[number, number]> = [];
  for (let i = 0; i < segRear; i++) {
    const t = i / segRear;
    outerPts.push([zMin, lerp(m.sillY, yTopRear, t)]);
  }
  for (let i = 0; i < segTop; i++) {
    const t = i / segTop;
    const z = lerp(zMin, zMax, t);
    outerPts.push([z, m.evalDeckY(z)]);
  }
  for (let i = 0; i <= segFront; i++) {
    const t = i / segFront;
    outerPts.push([zMax, lerp(yTopFront, m.sillY, t)]);
  }

  // Match inner circular arc points smoothly to outer box angles
  const cornerRearAng = Math.atan2(yTopRear - cy, zMin - axleZ);
  const cornerFrontAng = Math.atan2(yTopFront - cy, zMax - axleZ);
  const innerAngles: number[] = [];
  for (let i = 0; i < segRear; i++) {
    const t = i / segRear;
    innerAngles.push(lerp(angStart, cornerRearAng, t));
  }
  for (let i = 0; i < segTop; i++) {
    const t = i / segTop;
    innerAngles.push(lerp(cornerRearAng, cornerFrontAng, t));
  }
  for (let i = 0; i <= segFront; i++) {
    const t = i / segFront;
    innerAngles.push(lerp(cornerFrontAng, angEnd, t));
  }

  // Build radial rings: ring 0 = inner wheel-well return flange (-0.05m inward),
  // ring 1 = crisp rolled wheel lip, rings 2..radialRings+1 = smooth outer fender surface
  const grid: number[][] = [];
  for (let r = 0; r <= radialRings + 1; r++) {
    const row: number[] = [];
    for (let a = 0; a <= totalAng; a++) {
      const ang = innerAngles[a];
      const iz = axleZ + rInner * Math.cos(ang);
      const iy = Math.max(m.sillY, cy + rInner * Math.sin(ang));
      if (r === 0) {
        // Stamped wheel-well return lip curving cleanly inward into the dark liner
        const x = m.evalSideXAtZY(iz, iy, side) - side * 0.055;
        row.push(buf.vert(x, iy, applyEndBowToZ(m, x, iy, iz)));
      } else {
        const radT = (r - 1) / radialRings;
        const [oz, oy] = outerPts[a];
        const z = lerp(iz, oz, radT);
        const y = lerp(iy, oy, radT);
        // Rolled lip bevel at r === 1
        const lipRoll = r === 1 ? -side * 0.008 : 0;
        const x = m.evalSideXAtZY(z, y, side) + lipRoll;
        row.push(buf.vert(x, y, applyEndBowToZ(m, x, y, z)));
      }
    }
    grid.push(row);
  }

  // Winding check: on +X side, d_rad x d_ang = (+Y) x (+Z) = (+X outward)
  const flip = side === -1;
  for (let r = 0; r <= radialRings; r++) {
    for (let a = 0; a < totalAng; a++) {
      buf.quad(grid[r][a], grid[r + 1][a], grid[r + 1][a + 1], grid[r][a + 1], flip);
    }
  }
}

/**
 * Builds the single-piece welded smooth parametric lower car body shell:
 * - Seamless 5-zone sculpted sides with conformal radial-polar wheel arches
 * - Double-crowned hood with twin longitudinal power creases & smooth trunk deck
 * - Wrapped curved front and rear bumper fascias sharing exact perimeter vertices
 */
export function buildSmoothLowerBodyGeometry(
  car: CarSpec,
  m: CarSurfaceMetrics
): THREE.BufferGeometry {
  const buf = new MeshBuf();
  const hasBed = Boolean(m.sil.bed);

  const archBoxHalfZ = Math.min(
    m.visualArchR * 1.24,
    (m.frontTipZ - 0.12 - m.frontAxleZ) * 0.96,
    (m.rearAxleZ - (m.rearTipZ + 0.12)) * 0.96,
    Math.abs(m.frontAxleZ - m.rearAxleZ) * 0.44
  );
  const zF0 = m.frontAxleZ - archBoxHalfZ;
  const zF1 = m.frontAxleZ + archBoxHalfZ;
  const zR0 = m.rearAxleZ - archBoxHalfZ;
  const zR1 = m.rearAxleZ + archBoxHalfZ;

  // 1. Both Left & Right 5-Zone Smooth Side Body Panels
  for (const side of [-1, 1] as const) {
    const flip = side === -1;
    // Zone 1: Rear bumper wrap
    addGridPatch(
      buf,
      6,
      6,
      (u, v) => {
        const z = lerp(m.rearTipZ, zR0, u);
        const y = lerp(m.sillY, m.evalDeckY(z), v);
        const x = m.evalSideXAtZY(z, y, side);
        return [x, y, applyEndBowToZ(m, x, y, z)];
      },
      // +X side: u increases +Z, v increases +Y -> (u0v0, u1v0, u1v1, u0v1) gives (+Z)x(+Y) = -X, so flip!
      !flip
    );

    // Zone 2: Rear radial-polar wheel arch
    addWheelArchPatch(buf, m, m.rearAxleZ, zR0, zR1, side);

    // Zone 3: Sculpted door & rocker panel between wheel arches
    addGridPatch(
      buf,
      10,
      6,
      (u, v) => {
        const z = lerp(zR1, zF0, u);
        const y = lerp(m.sillY, m.evalDeckY(z), v);
        const x = m.evalSideXAtZY(z, y, side);
        return [x, y, applyEndBowToZ(m, x, y, z)];
      },
      !flip
    );

    // Zone 4: Front radial-polar wheel arch
    addWheelArchPatch(buf, m, m.frontAxleZ, zF0, zF1, side);

    // Zone 5: Front bumper wrap
    addGridPatch(
      buf,
      6,
      6,
      (u, v) => {
        const z = lerp(zF1, m.frontTipZ, u);
        const y = lerp(m.sillY, m.evalDeckY(z), v);
        const x = m.evalSideXAtZY(z, y, side);
        return [x, y, applyEndBowToZ(m, x, y, z)];
      },
      !flip
    );
  }

  // 2. Crowned Upper Surface (Hood with twin sculpted power creases, cowl, beltline & rear deck)
  const cowlZ = m.sil.cowlZ * m.length;
  const bedStartZ = m.sil.bed ? m.sil.bed.zStart * m.length : 0;
  const bedEndZ = m.sil.bed ? m.sil.bed.zEnd * m.length : 0;
  const bedFloorY = m.sil.bed ? m.sillY + m.sil.bed.floorY * m.bodyHeight : 0;

  addGridPatch(
    buf,
    12,
    26,
    (u, v) => {
      const z = lerp(m.rearTipZ, m.frontTipZ, v);
      const yEdge = m.evalDeckY(z);
      const xLeft = m.evalSideXAtZY(z, yEdge, -1);
      const xRight = m.evalSideXAtZY(z, yEdge, 1);
      const x = lerp(xLeft, xRight, u);
      const xn = u * 2 - 1; // -1..+1
      const absXn = Math.abs(xn);

      // Crowned hood + twin sculpted performance creases ahead of cowl
      let crown = 0.022 * (1 - absXn * absXn);
      if (z > cowlZ) {
        const hoodFade = smoothstep(cowlZ, cowlZ + 0.25, z) * (1 - 0.5 * smoothstep(m.frontTipZ - 0.3, m.frontTipZ, z));
        const powerCrease = 0.015 * Math.exp(-Math.pow((absXn - 0.56) / 0.13, 2));
        const centerDome = car.visual.widebody ? 0.012 * Math.exp(-Math.pow(absXn / 0.28, 2)) : 0;
        crown = (0.042 * Math.cos(absXn * Math.PI * 0.5) + powerCrease + centerDome) * Math.max(0.35, hoodFade);
      } else if (hasBed && z > bedStartZ && z < bedEndZ && absXn < 0.84) {
        // Recessed open pickup cargo bed on Hilux 2.8 GR-S
        return [x, bedFloorY, applyEndBowToZ(m, x, bedFloorY, z)];
      } else {
        // Gentle crowned rear trunk deck & subtle shoulder roll
        crown = 0.026 * Math.cos(absXn * Math.PI * 0.5);
      }

      const y = yEdge + crown;
      return [x, y, applyEndBowToZ(m, x, y, z)];
    },
    // u increases +X, v increases +Z -> (u0v0, u1v0, u1v1, u0v1) gives (+X)x(+Z) = -Y, so flip!
    true
  );

  // 3. Wrapped Curved Front Fascia Skin (shares exact corner vertices with front bumper wraps & hood lip!)
  addGridPatch(
    buf,
    12,
    6,
    (u, v) => {
      const yTop = m.evalDeckY(m.frontTipZ);
      const y = lerp(m.sillY, yTop, v);
      const xLeft = m.evalSideXAtZY(m.frontTipZ, y, -1);
      const xRight = m.evalSideXAtZY(m.frontTipZ, y, 1);
      const x = lerp(xLeft, xRight, u);
      const z = m.evalFrontZAtX(x, y);
      return [x, y, z];
    },
    // u=+X, v=+Y -> (+X)x(+Y) = +Z outward!
    false
  );

  // 4. Wrapped Curved Rear Fascia Skin (shares exact corner vertices with rear bumper wraps & trunk lip!)
  addGridPatch(
    buf,
    12,
    6,
    (u, v) => {
      const yTop = m.evalDeckY(m.rearTipZ);
      const y = lerp(m.sillY, yTop, v);
      const xLeft = m.evalSideXAtZY(m.rearTipZ, y, -1);
      const xRight = m.evalSideXAtZY(m.rearTipZ, y, 1);
      const x = lerp(xLeft, xRight, u);
      const z = m.evalRearZAtX(x, y);
      return [x, y, z];
    },
    // flip for -Z outward!
    true
  );

  return buf.toGeometry();
}

/**
 * Builds a compound-curved automotive greenhouse (windshield curved horizontally AND vertically,
 * curved tumblehome side windows, curved rear backlight, flush double-crowned roof panel,
 * contoured A/C pillars, and gloss-black B-pillar dividers).
 */
export function buildSmoothGreenhouseGroup(params: {
  car: CarSpec;
  m: CarSurfaceMetrics;
  glassMat: THREE.Material;
  roofMat: THREE.Material;
  pillarMat: THREE.Material;
  trimDarkMat: THREE.Material;
  beltTrimMat: THREE.Material;
  chromeMat: THREE.Material;
  floatingRoofC: boolean;
}): THREE.Group {
  const {
    car,
    m,
    glassMat,
    roofMat,
    pillarMat,
    trimDarkMat,
    beltTrimMat,
    chromeMat,
    floatingRoofC,
  } = params;
  const sig: DesignSignature = car.visual.designSignature ?? 'toyota_modern';
  const group = new THREE.Group();
  const sil = m.sil;

  const toY = (ny: number) => m.sillY + ny * m.bodyHeight;
  const toZ = (nz: number) => nz * m.length;

  const cowlZ = toZ(sil.cowlZ);
  const cowlY = toY(sil.cowlY - 0.015);
  const rfZ = toZ(sil.roofFrontZ);
  const rfY = toY(sil.roofPeakY - 0.016);
  const rpZ = toZ(sil.roofPeakZ);
  const rpY = toY(sil.roofPeakY);
  const rrZ = toZ(sil.roofRearZ);
  const rrY = toY(sil.roofRearY);
  const blZ = toZ(sil.backlightBaseZ);
  const blY = toY(sil.backlightBaseY - 0.015);

  const isUpright =
    car.bodyType === 'kei' ||
    car.bodyType === 'suv' ||
    car.bodyType === 'mpv' ||
    car.bodyType === 'pickup';
  const tumble = isUpright ? 0.13 : 0.21;
  const baseHalfW = m.cabinBaseWidth * 0.5;
  const topHalfW = baseHalfW * (1 - tumble);

  // Smooth cabin top curve helper
  const evalRoofY = (z: number): number => {
    const t = clamp01((z - rrZ) / Math.max(0.1, rfZ - rrZ));
    // Smooth quad curve peaking at rpY
    const midWeight = 4 * t * (1 - t);
    return lerp(rrY, rfY, t) + (rpY - lerp(rrY, rfY, 0.5)) * midWeight;
  };

  // Compound-curved glass surface builder
  const glassBuf = new MeshBuf();

  // 1. Compound-curved Front Windshield (+Z,+Y facing)
  addGridPatch(
    glassBuf,
    12,
    8,
    (u, v) => {
      const xn = u * 2 - 1;
      const hw = lerp(baseHalfW - 0.025, topHalfW - 0.025, v);
      const x = xn * hw;
      // Curved rake profile + smooth horizontal bow around A-pillars
      const y = lerp(cowlY, rfY, v) + 0.018 * Math.sin(v * Math.PI) + 0.026 * (1 - xn * xn) * v;
      const z = lerp(cowlZ, rfZ, v) + 0.088 * (1 - xn * xn) * (1 - v * 0.35);
      return [x, y, z];
    },
    false
  );

  // 2. Compound-curved Rear Backlight Glass (-Z,+Y facing)
  addGridPatch(
    glassBuf,
    12,
    6,
    (u, v) => {
      const xn = u * 2 - 1;
      const hw = lerp(baseHalfW - 0.025, topHalfW - 0.025, v);
      const x = xn * hw;
      const y = lerp(blY, rrY, v) + 0.016 * Math.sin(v * Math.PI) + 0.024 * (1 - xn * xn) * v;
      const z = lerp(blZ, rrZ, v) - 0.068 * (1 - xn * xn) * (1 - v * 0.35);
      return [x, y, z];
    },
    true
  );

  // 3. Curved Tumblehome Side Windows (left & right)
  for (const side of [-1, 1] as const) {
    addGridPatch(
      glassBuf,
      12,
      6,
      (u, v) => {
        const zBase = lerp(blZ, cowlZ, u);
        const zTop = lerp(rrZ, rfZ, u);
        const z = lerp(zBase, zTop, v);
        const yBase = lerp(blY, cowlY, u);
        const yTop = evalRoofY(zTop);
        const y = lerp(yBase, yTop, v);
        // Subtle convex automotive door-glass curvature
        const bowOut = 0.022 * Math.sin(v * Math.PI);
        const x = side * (lerp(baseHalfW, topHalfW, v) - 0.012 + bowOut);
        return [x, y, z];
      },
      side === 1
    );
  }

  group.add(new THREE.Mesh(glassBuf.toGeometry(), glassMat));

  // 4. Double-Crowned Flush Smooth Roof Skin (+Y facing)
  const roofBuf = new MeshBuf();
  addGridPatch(
    roofBuf,
    12,
    10,
    (u, v) => {
      const xn = u * 2 - 1;
      const z = lerp(rrZ, rfZ, v) + (v - 0.5) * 0.04;
      const x = xn * (topHalfW + 0.015);
      const y =
        evalRoofY(lerp(rrZ, rfZ, v)) +
        0.028 * (1 - xn * xn) +
        0.012 * Math.sin(v * Math.PI) +
        0.008;
      return [x, y, z + (v > 0.5 ? 0.056 : -0.044) * (1 - xn * xn) * Math.abs(v - 0.5) * 2];
    },
    true
  );
  const roofMesh = new THREE.Mesh(roofBuf.toGeometry(), roofMat);
  roofMesh.castShadow = true;
  group.add(roofMesh);

  // 5. Smooth Contoured Painted A-Pillars & C-Pillars + Gloss-Black B-Pillar Dividers & Beltline Trim
  const mkPillarTube = (points: THREE.Vector3[], radius: number, mat: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const tubeGeo = new THREE.TubeGeometry(curve, 8, radius, 6, false);
    const mesh = new THREE.Mesh(tubeGeo, mat);
    mesh.castShadow = true;
    group.add(mesh);
  };

  for (const side of [-1, 1] as const) {
    // Sleek contoured A-pillar hugging exact windshield curvature
    mkPillarTube(
      [
        new THREE.Vector3(side * (baseHalfW - 0.008), cowlY, cowlZ),
        new THREE.Vector3(
          side * (lerp(baseHalfW, topHalfW, 0.5) - 0.002),
          lerp(cowlY, rfY, 0.5) + 0.02,
          lerp(cowlZ, rfZ, 0.5) + 0.016
        ),
        new THREE.Vector3(side * topHalfW, rfY + 0.008, rfZ + 0.008),
      ],
      0.032,
      pillarMat
    );

    // Roof side cantrail connecting A-pillar smoothly into C-pillar
    mkPillarTube(
      [
        new THREE.Vector3(side * topHalfW, rfY + 0.008, rfZ),
        new THREE.Vector3(side * topHalfW, rpY + 0.008, rpZ),
        new THREE.Vector3(side * topHalfW, rrY + 0.008, rrZ),
      ],
      0.03,
      pillarMat
    );

    // Contoured C-pillar hugging backlight edge
    mkPillarTube(
      [
        new THREE.Vector3(side * topHalfW, rrY + 0.008, rrZ),
        new THREE.Vector3(
          side * (lerp(baseHalfW, topHalfW, 0.5) + 0.002),
          lerp(blY, rrY, 0.5) + 0.018,
          lerp(blZ, rrZ, 0.5) - 0.01
        ),
        new THREE.Vector3(side * (baseHalfW - 0.006), blY, blZ),
      ],
      car.bodyType === 'pickup' ? 0.036 : 0.044,
      pillarMat
    );

    // Flush gloss-black B-pillar divider hugging convex door-glass curve
    const uB = 0.44;
    const zB0 = lerp(blZ, cowlZ, uB);
    const zB1 = lerp(rrZ, rfZ, uB);
    mkPillarTube(
      [
        new THREE.Vector3(side * (baseHalfW - 0.006), lerp(blY, cowlY, uB), zB0),
        new THREE.Vector3(
          side * (lerp(baseHalfW, topHalfW, 0.5) + 0.01),
          lerp(lerp(blY, cowlY, uB), evalRoofY(zB1), 0.5),
          lerp(zB0, zB1, 0.5)
        ),
        new THREE.Vector3(side * (topHalfW - 0.004), evalRoofY(zB1), zB1),
      ],
      0.022,
      trimDarkMat
    );

    // Crisp chrome/black window beltline weatherstrip
    mkPillarTube(
      [
        new THREE.Vector3(side * (baseHalfW + 0.004), blY + 0.012, blZ),
        new THREE.Vector3(side * (baseHalfW + 0.006), lerp(blY, cowlY, 0.5) + 0.012, (blZ + cowlZ) * 0.5),
        new THREE.Vector3(side * (baseHalfW + 0.004), cowlY + 0.012, cowlZ),
      ],
      0.011,
      beltTrimMat
    );

    // Perodua Myvi D51A gloss-black upswept quarter-window garnish
    if (sig === 'perodua_myvi') {
      mkPillarTube(
        [
          new THREE.Vector3(side * (baseHalfW + 0.002), blY + 0.025, blZ + 0.02),
          new THREE.Vector3(side * lerp(baseHalfW, topHalfW, 0.35), lerp(blY, rrY, 0.35), lerp(blZ, rrZ, 0.35) + 0.08),
        ],
        0.024,
        trimDarkMat
      );
    }

    // Nissan Almera N18 floating-roof gloss-black C-pillar slash
    if (floatingRoofC) {
      mkPillarTube(
        [
          new THREE.Vector3(side * (lerp(baseHalfW, topHalfW, 0.72) + 0.014), lerp(blY, rrY, 0.72), lerp(blZ, rrZ, 0.72) - 0.006),
          new THREE.Vector3(side * (lerp(baseHalfW, topHalfW, 0.4) + 0.018), lerp(blY, rrY, 0.4), lerp(blZ, rrZ, 0.4) + 0.04),
        ],
        0.02,
        trimDarkMat
      );
    }

    // Silver roof rails on Proton X50 / X70 / e.MAS 7 / SUVs
    if (car.bodyType === 'suv' && sig !== 'ev_tesla') {
      mkPillarTube(
        [
          new THREE.Vector3(side * (topHalfW * 0.8), rfY + 0.036, rfZ - 0.04),
          new THREE.Vector3(side * (topHalfW * 0.8), rpY + 0.048, rpZ),
          new THREE.Vector3(side * (topHalfW * 0.8), rrY + 0.036, rrZ + 0.04),
        ],
        0.018,
        chromeMat
      );
    }
  }

  // 6. Dark Windshield Cowl Panel + Dual 3D Windshield Wiper Blades
  const cowlWidth = m.cabinBaseWidth * 0.96;
  const cowlBar = new THREE.Mesh(
    new THREE.BoxGeometry(cowlWidth, 0.024, 0.14),
    trimDarkMat
  );
  cowlBar.position.set(0, cowlY - 0.004, cowlZ + 0.06);
  group.add(cowlBar);

  for (const offset of [-0.28, 0.18]) {
    const wiper = new THREE.Mesh(
      new THREE.BoxGeometry(cowlWidth * 0.36, 0.014, 0.022),
      trimDarkMat
    );
    wiper.position.set(offset * cowlWidth, cowlY + 0.014, cowlZ + 0.04);
    wiper.rotation.y = 0.08;
    group.add(wiper);
  }

  // Note: Unused sil references kept intentionally clear
  void sil;

  return group;
}
