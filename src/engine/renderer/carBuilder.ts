import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BodyType, CarSpec, DesignSignature, WheelStyle } from '../../types';
import { createCarFasciaTextures } from './carTextures';
import { disposeObject3D } from './dispose';

export interface ProceduralCarHandle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  bodyMaterial: THREE.MeshPhysicalMaterial;
  setPaint: (hex: string) => void;
  setPlate: (plateText: string) => void;
  setBraking: (braking: boolean) => void;
  setRevVisuals: (
    rpmNorm: number,
    throttle: number,
    boostBar: number,
    flameIntensity: number,
    evActiveExhaust?: boolean,
    boosting?: boolean
  ) => void;
  dispose: () => void;
}

/**
 * Normalized side-profile control coordinates (z in [-0.5..+0.5], y in [0..1] of bodyHeight above sillY).
 * +Z is FRONT of car; -Z is REAR of car.
 */
interface BodySilhouetteSpec {
  upperContour: Array<[number, number]>;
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
  bed?: {
    zStart: number;
    zEnd: number;
    floorY: number;
    wallY: number;
  };
}

function getBodySilhouette(bodyType: BodyType): BodySilhouetteSpec {
  switch (bodyType) {
    case 'kei':
      return {
        upperContour: [
          [0.475, 0.0],
          [0.495, 0.16],
          [0.486, 0.36],
          [0.448, 0.44],
          [0.24, 0.5],
          [-0.43, 0.54],
          [-0.485, 0.5],
          [-0.495, 0.2],
          [-0.475, 0.0],
        ],
        cowlZ: 0.23,
        cowlY: 0.49,
        roofFrontZ: 0.1,
        roofPeakZ: -0.14,
        roofPeakY: 0.96,
        roofRearZ: -0.4,
        roofRearY: 0.94,
        backlightBaseZ: -0.46,
        backlightBaseY: 0.53,
        noseTipZ: 0.49,
        noseTipY: 0.34,
        hoodMidZ: 0.35,
        hoodMidY: 0.47,
        tailTopZ: -0.48,
        tailTopY: 0.5,
        rearFaceZ: -0.492,
      };

    case 'hatchback':
      return {
        upperContour: [
          [0.476, 0.0],
          [0.495, 0.16],
          [0.492, 0.36],
          [0.435, 0.44],
          [0.21, 0.52],
          [-0.42, 0.57],
          [-0.484, 0.52],
          [-0.495, 0.22],
          [-0.476, 0.0],
        ],
        cowlZ: 0.2,
        cowlY: 0.51,
        roofFrontZ: 0.0,
        roofPeakZ: -0.16,
        roofPeakY: 0.95,
        roofRearZ: -0.36,
        roofRearY: 0.92,
        backlightBaseZ: -0.46,
        backlightBaseY: 0.55,
        noseTipZ: 0.492,
        noseTipY: 0.33,
        hoodMidZ: 0.33,
        hoodMidY: 0.47,
        tailTopZ: -0.48,
        tailTopY: 0.52,
        rearFaceZ: -0.492,
      };

    case 'fastback':
      return {
        upperContour: [
          [0.478, 0.0],
          [0.497, 0.15],
          [0.493, 0.33],
          [0.43, 0.41],
          [0.21, 0.51],
          [-0.36, 0.57],
          [-0.482, 0.52],
          [-0.496, 0.22],
          [-0.476, 0.0],
        ],
        cowlZ: 0.195,
        cowlY: 0.5,
        roofFrontZ: -0.02,
        roofPeakZ: -0.14,
        roofPeakY: 0.93,
        roofRearZ: -0.28,
        roofRearY: 0.87,
        backlightBaseZ: -0.45,
        backlightBaseY: 0.54,
        noseTipZ: 0.494,
        noseTipY: 0.3,
        hoodMidZ: 0.33,
        hoodMidY: 0.45,
        tailTopZ: -0.48,
        tailTopY: 0.52,
        rearFaceZ: -0.494,
      };

    case 'suv':
      return {
        upperContour: [
          [0.472, 0.0],
          [0.495, 0.19],
          [0.486, 0.42],
          [0.44, 0.49],
          [0.21, 0.55],
          [-0.43, 0.59],
          [-0.485, 0.54],
          [-0.496, 0.24],
          [-0.475, 0.0],
        ],
        cowlZ: 0.2,
        cowlY: 0.54,
        roofFrontZ: 0.03,
        roofPeakZ: -0.16,
        roofPeakY: 0.96,
        roofRearZ: -0.37,
        roofRearY: 0.93,
        backlightBaseZ: -0.455,
        backlightBaseY: 0.57,
        noseTipZ: 0.49,
        noseTipY: 0.39,
        hoodMidZ: 0.34,
        hoodMidY: 0.52,
        tailTopZ: -0.482,
        tailTopY: 0.54,
        rearFaceZ: -0.494,
      };

    case 'mpv':
      return {
        upperContour: [
          [0.472, 0.0],
          [0.495, 0.18],
          [0.482, 0.39],
          [0.425, 0.46],
          [0.27, 0.52],
          [-0.44, 0.56],
          [-0.488, 0.52],
          [-0.496, 0.23],
          [-0.476, 0.0],
        ],
        cowlZ: 0.26,
        cowlY: 0.51,
        roofFrontZ: 0.09,
        roofPeakZ: -0.15,
        roofPeakY: 0.96,
        roofRearZ: -0.41,
        roofRearY: 0.94,
        backlightBaseZ: -0.465,
        backlightBaseY: 0.54,
        noseTipZ: 0.49,
        noseTipY: 0.36,
        hoodMidZ: 0.36,
        hoodMidY: 0.48,
        tailTopZ: -0.485,
        tailTopY: 0.52,
        rearFaceZ: -0.494,
      };

    case 'pickup':
      return {
        upperContour: [
          [0.468, 0.0],
          [0.495, 0.22],
          [0.488, 0.47],
          [0.445, 0.525],
          [0.21, 0.555],
          [-0.15, 0.565],
          [-0.475, 0.555],
          [-0.495, 0.26],
          [-0.478, 0.0],
        ],
        cowlZ: 0.2,
        cowlY: 0.545,
        roofFrontZ: 0.07,
        roofPeakZ: -0.03,
        roofPeakY: 0.96,
        roofRearZ: -0.135,
        roofRearY: 0.95,
        backlightBaseZ: -0.155,
        backlightBaseY: 0.555,
        noseTipZ: 0.49,
        noseTipY: 0.44,
        hoodMidZ: 0.34,
        hoodMidY: 0.535,
        tailTopZ: -0.482,
        tailTopY: 0.54,
        rearFaceZ: -0.493,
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
        upperContour: [
          [0.478, 0.0],
          [0.497, 0.15],
          [0.493, 0.35],
          [0.435, 0.43],
          [0.215, 0.525],
          [-0.34, 0.575],
          [-0.48, 0.535],
          [-0.495, 0.23],
          [-0.476, 0.0],
        ],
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
        hoodMidY: 0.47,
        tailTopZ: -0.48,
        tailTopY: 0.535,
        rearFaceZ: -0.493,
      };
  }
}

export function createPlateTexture(plateText: string): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([9, 9, 11, 255]), 1, 1);
    fallback.needsUpdate = true;
    return fallback as unknown as THREE.CanvasTexture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
    const text = (plateText.trim() || 'W 2026 A').toUpperCase().slice(0, 10);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 34px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([0, 0, 0, 180]), 1, 1);
    fallback.needsUpdate = true;
    return fallback as unknown as THREE.CanvasTexture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 128, 14, 64, 128, 118);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.86)');
    grad.addColorStop(0.58, 'rgba(0, 0, 0, 0.44)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Creates a curved 3D solid strip bent seamlessly along the car's bumper bow arc:
 * zOffset(x) = bowZ * (1 - (2x / refWidth)^2).
 * Positive bowZ curves forward at the center (front nose); negative curves backward (rear tail).
 */
function createCurvedBandGeometry(
  width: number,
  height: number,
  depth: number,
  bowZ: number,
  refWidth = width,
  segments = 14
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, segments, 1, 1);
  const pos = geo.attributes.position;
  const hw = Math.max(0.05, refWidth * 0.5);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const xn = Math.min(1, Math.abs(x) / hw);
    pos.setZ(i, pos.getZ(i) + bowZ * (1 - xn * xn));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a curved UV-mapped plane bent seamlessly along the car's bumper bow arc.
 */
function createCurvedPlaneGeometry(
  width: number,
  height: number,
  bowZ: number,
  refWidth = width,
  segments = 14
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segments, 1);
  const pos = geo.attributes.position;
  const hw = Math.max(0.05, refWidth * 0.5);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const xn = Math.min(1, Math.abs(x) / hw);
    pos.setZ(i, pos.getZ(i) + bowZ * (1 - xn * xn));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted vertex-level deformation for ExtrudeGeometry(steps: 16):
 * - Rounds & tapers front/rear bumper corners in plan view (eliminating 90° flat brick edges!)
 * - Bows nose center forward & rear deck gently backward
 * - Adds subtle side rocker tuck & upper fender shoulder tumblehome while keeping wheel arches protected
 * - Crowns the hood with twin longitudinal power creases
 */
function sculptLowerBodyVertices(
  geo: THREE.ExtrudeGeometry,
  params: {
    length: number;
    outerBodyWidth: number;
    sillY: number;
    beltYAbs: number;
    cowlZAbs: number;
    frontAxleZ: number;
    rearAxleZ: number;
    wheelRadius: number;
    visualArchR: number;
    frontTaper: number;
    rearTaper: number;
    frontBow: number;
    rearBow: number;
  }
): void {
  const {
    length,
    outerBodyWidth,
    sillY,
    beltYAbs,
    cowlZAbs,
    frontAxleZ,
    rearAxleZ,
    wheelRadius,
    visualArchR,
    frontTaper,
    rearTaper,
    frontBow,
    rearBow,
  } = params;

  const pos = geo.attributes.position;
  const halfW = Math.max(0.1, outerBodyWidth * 0.5);
  const bodySpanY = Math.max(0.25, beltYAbs - sillY);

  // Measure actual Z extents prior to sculpting
  let frontMaxZ = length * 0.5;
  let rearMinZ = -length * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (z > frontMaxZ) frontMaxZ = z;
    if (z < rearMinZ) rearMinZ = z;
  }

  const frontStartZ = frontAxleZ + visualArchR * 0.56;
  const rearStartZ = rearAxleZ - visualArchR * 0.56;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const xNorm = Math.min(1, Math.abs(x) / halfW);
    const hNorm = clamp01((y - sillY) / bodySpanY);

    // Protect wheel-arch cutout rim from tucking inward onto tires
    const distF = Math.hypot(z - frontAxleZ, y - wheelRadius);
    const distR = Math.hypot(z - rearAxleZ, y - wheelRadius);
    const archSafe = smoothstep(visualArchR * 1.04, visualArchR * 1.32, Math.min(distF, distR));

    // Plan-view front nose taper & curved bow
    if (z > frontStartZ) {
      const tFront = clamp01((z - frontStartZ) / Math.max(0.1, frontMaxZ - frontStartZ));
      x *= 1 - frontTaper * tFront * tFront;
      z += frontBow * (1 - xNorm * xNorm) * tFront;
      // Subtle aerodynamic lower chin undercut
      if (tFront > 0.55 && hNorm < 0.28) {
        z -= 0.028 * ((tFront - 0.55) / 0.45) * ((0.28 - hNorm) / 0.28);
      }
      // Crowned hood + twin sculpted outer fender power creases
      if (z > cowlZAbs && hNorm > 0.72) {
        const crownBlend = Math.min(1, (hNorm - 0.72) / 0.28);
        const crease = 0.013 * Math.exp(-Math.pow((xNorm - 0.56) / 0.14, 2));
        y += (0.034 * Math.cos(xNorm * Math.PI * 0.5) + crease) * crownBlend * (1 - tFront * 0.45);
      }
    } else if (z > cowlZAbs && hNorm > 0.72) {
      // Hood crown behind front axle line up to cowl
      const crownBlend = Math.min(1, (hNorm - 0.72) / 0.28);
      const crease = 0.012 * Math.exp(-Math.pow((xNorm - 0.56) / 0.14, 2));
      y += (0.032 * Math.cos(xNorm * Math.PI * 0.5) + crease) * crownBlend;
    }

    // Plan-view rear tail taper & curved bow
    if (z < rearStartZ) {
      const tRear = clamp01((rearStartZ - z) / Math.max(0.1, rearStartZ - rearMinZ));
      x *= 1 - rearTaper * tRear * tRear;
      z -= rearBow * (1 - xNorm * xNorm) * tRear;
    }

    // Side-body curvature: subtle rocker sill tuck & smooth upper shoulder tumblehome
    if (hNorm < 0.25 && archSafe > 0) {
      const tuck = 0.042 * Math.pow((0.25 - hNorm) / 0.25, 1.6) * archSafe;
      x *= 1 - tuck;
    }
    if (hNorm > 0.62) {
      const roll = 0.055 * Math.pow((hNorm - 0.62) / 0.38, 1.8) * Math.max(0.25, archSafe);
      x *= 1 - roll;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
}

function buildLowerBodyWithWheelArches(params: {
  sil: BodySilhouetteSpec;
  length: number;
  bodyHeight: number;
  sillY: number;
  frontAxleZ: number;
  rearAxleZ: number;
  wheelRadius: number;
  targetOuterWidth: number;
  bevelSize: number;
  bevelThickness: number;
  frontTaper: number;
  rearTaper: number;
  frontBow: number;
  rearBow: number;
}): { geometry: THREE.ExtrudeGeometry; archAlphaRad: number; visualArchR: number } {
  const {
    sil,
    length,
    bodyHeight,
    sillY,
    frontAxleZ,
    rearAxleZ,
    wheelRadius,
    targetOuterWidth,
    bevelSize,
    bevelThickness,
    frontTaper,
    rearTaper,
    frontBow,
    rearBow,
  } = params;

  const shapeSillY = sillY + bevelSize;
  const maxSafeArchR = Math.min(
    length * 0.455 - Math.abs(frontAxleZ),
    length * 0.455 - Math.abs(rearAxleZ),
    Math.abs(frontAxleZ - rearAxleZ) * 0.44
  );
  const desiredVisualArchR = wheelRadius * 1.155;
  const visualArchR = Math.max(wheelRadius * 1.07, Math.min(desiredVisualArchR, maxSafeArchR - bevelSize));
  const shapeArchR = visualArchR + bevelSize;

  const dyRatio = Math.max(
    -0.5,
    Math.min(0.84, (wheelRadius - shapeSillY) / Math.max(0.1, shapeArchR))
  );
  const alpha = Math.asin(dyRatio);

  const shape = new THREE.Shape();
  const rearStart = sil.upperContour[sil.upperContour.length - 1];
  const rearBottomZ = Math.min(rearStart[0] * length, rearAxleZ - shapeArchR * Math.cos(alpha) - 0.04);
  shape.moveTo(rearBottomZ, shapeSillY);

  // 1. Rear wheel-arch cutout
  const archSegments = 18;
  for (let i = 0; i <= archSegments; i++) {
    const t = i / archSegments;
    const ang = Math.PI + alpha - t * (Math.PI + 2 * alpha);
    shape.lineTo(rearAxleZ + shapeArchR * Math.cos(ang), wheelRadius + shapeArchR * Math.sin(ang));
  }

  // 2. Front wheel-arch cutout
  for (let i = 0; i <= archSegments; i++) {
    const t = i / archSegments;
    const ang = Math.PI + alpha - t * (Math.PI + 2 * alpha);
    shape.lineTo(frontAxleZ + shapeArchR * Math.cos(ang), wheelRadius + shapeArchR * Math.sin(ang));
  }

  // 3. Smooth upper body spline over nose, hood, beltline, rear deck & bumper
  const upperWorld = sil.upperContour.map(
    ([nz, ny]) => [nz * length, sillY + ny * bodyHeight] as const
  );
  const frontBottomZ = Math.max(upperWorld[0][0], frontAxleZ + shapeArchR * Math.cos(alpha) + 0.04);
  shape.lineTo(frontBottomZ, shapeSillY);

  const roundness = 0.28;
  for (let i = 1; i < upperWorld.length - 1; i++) {
    const prev = i === 1 ? ([frontBottomZ, shapeSillY] as const) : upperWorld[i - 1];
    const curr = upperWorld[i];
    const next =
      i === upperWorld.length - 2 ? ([rearBottomZ, shapeSillY] as const) : upperWorld[i + 1];

    const sx = curr[0] + (prev[0] - curr[0]) * roundness;
    const sy = curr[1] + (prev[1] - curr[1]) * roundness;
    const ex = curr[0] + (next[0] - curr[0]) * roundness;
    const ey = curr[1] + (next[1] - curr[1]) * roundness;

    shape.lineTo(sx, sy);
    shape.quadraticCurveTo(curr[0], curr[1], ex, ey);
  }

  shape.lineTo(rearBottomZ, shapeSillY);
  shape.closePath();

  const coreDepth = Math.max(0.4, targetOuterWidth - 2 * bevelThickness);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    steps: 16,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -coreDepth * 0.5);
  geometry.rotateY(-Math.PI / 2);

  sculptLowerBodyVertices(geometry, {
    length,
    outerBodyWidth: targetOuterWidth,
    sillY,
    beltYAbs: sillY + sil.cowlY * bodyHeight,
    cowlZAbs: sil.cowlZ * length,
    frontAxleZ,
    rearAxleZ,
    wheelRadius,
    visualArchR,
    frontTaper,
    rearTaper,
    frontBow,
    rearBow,
  });

  return { geometry, archAlphaRad: alpha, visualArchR };
}

/**
 * Builds the dark reflective glass greenhouse with true inward tumblehome taper,
 * bowed windshield & backlight, crowned curved roof, and tilted A/B/C pillars.
 */
function buildFramedGreenhouse(params: {
  sil: BodySilhouetteSpec;
  bodyType: BodyType;
  sig: DesignSignature;
  length: number;
  bodyHeight: number;
  sillY: number;
  cabinBaseWidth: number;
  glassMat: THREE.Material;
  roofMat: THREE.Material;
  pillarMat: THREE.Material;
  trimDarkMat: THREE.Material;
  beltTrimMat: THREE.Material;
  chromeMat: THREE.Material;
  floatingRoofC: boolean;
}): THREE.Group {
  const {
    sil,
    bodyType,
    sig,
    length,
    bodyHeight,
    sillY,
    cabinBaseWidth,
    glassMat,
    roofMat,
    pillarMat,
    trimDarkMat,
    beltTrimMat,
    chromeMat,
    floatingRoofC,
  } = params;

  const cabinGroup = new THREE.Group();
  const toY = (ny: number) => sillY + ny * bodyHeight;
  const toZ = (nz: number) => nz * length;

  const cowlZ = toZ(sil.cowlZ);
  const cowlY = toY(sil.cowlY - 0.025);
  const rfZ = toZ(sil.roofFrontZ);
  const rfY = toY(sil.roofPeakY - 0.018);
  const rpZ = toZ(sil.roofPeakZ);
  const rpY = toY(sil.roofPeakY);
  const rrZ = toZ(sil.roofRearZ);
  const rrY = toY(sil.roofRearY);
  const blZ = toZ(sil.backlightBaseZ);
  const blY = toY(sil.backlightBaseY - 0.025);
  const midCabinZ = (cowlZ + blZ) * 0.5;

  const isUpright =
    bodyType === 'kei' || bodyType === 'suv' || bodyType === 'mpv' || bodyType === 'pickup';
  const tumble = isUpright ? 0.12 : 0.19;
  const roofWidthTop = cabinBaseWidth * (1 - tumble);

  // 1. Dark Tinted Reflective Glass Core (subdivided across X for true tumblehome & curvature)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(blZ, blY);
  glassShape.lineTo(cowlZ, cowlY);
  glassShape.quadraticCurveTo((cowlZ + rfZ) * 0.5 + 0.04, (cowlY + rfY) * 0.5 + 0.02, rfZ, rfY);
  glassShape.quadraticCurveTo(rpZ, rpY + 0.018, rrZ, rrY);
  glassShape.quadraticCurveTo((rrZ + blZ) * 0.5 - 0.03, (rrY + blY) * 0.5 + 0.02, blZ, blY);
  glassShape.closePath();

  const glassBevel = 0.018;
  const glassDepth = Math.max(0.3, cabinBaseWidth - 0.024 - 2 * glassBevel);
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: glassDepth,
    steps: 14,
    bevelEnabled: true,
    bevelSize: glassBevel,
    bevelThickness: glassBevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
  glassGeo.translate(0, 0, -glassDepth * 0.5);
  glassGeo.rotateY(-Math.PI / 2);

  const gPos = glassGeo.attributes.position;
  const gHalfW = Math.max(0.1, cabinBaseWidth * 0.5);
  const cabinRise = Math.max(0.2, rpY - cowlY);
  for (let i = 0; i < gPos.count; i++) {
    let x = gPos.getX(i);
    let y = gPos.getY(i);
    let z = gPos.getZ(i);
    const xn = Math.min(1, Math.abs(x) / gHalfW);
    const gn = clamp01((y - cowlY) / cabinRise);
    x *= 1 - tumble * gn;
    y += 0.026 * (1 - xn * xn) * gn;
    z += Math.sign(z - midCabinZ) * 0.052 * (1 - xn * xn) * (1 - gn * 0.45);
    gPos.setXYZ(i, x, y, z);
  }
  // Apply smooth vertex normals across curved glass panels while keeping bevel transitions glossy
  glassGeo.computeVertexNormals();
  const smoothGlassGeo = mergeVertices(glassGeo, 1e-3);
  smoothGlassGeo.computeVertexNormals();
  glassGeo.dispose();
  cabinGroup.add(new THREE.Mesh(smoothGlassGeo, glassMat));

  // 2. Flush Crowned Curved Roof Skin (follows tapered roof width — ZERO floating slab!)
  const roofThickness = 0.024;
  const roofBand = new THREE.Shape();
  roofBand.moveTo(rrZ + 0.02, rrY + 0.004);
  roofBand.quadraticCurveTo(rpZ, rpY + 0.024, rfZ - 0.02, rfY + 0.004);
  roofBand.lineTo(rfZ - 0.03, rfY - roofThickness);
  roofBand.quadraticCurveTo(rpZ, rpY + 0.024 - roofThickness, rrZ + 0.03, rrY - roofThickness);
  roofBand.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofBand, {
    depth: roofWidthTop - 0.04,
    steps: 14,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.014,
    bevelSegments: 2,
    curveSegments: 14,
  });
  roofGeo.translate(0, 0, -(roofWidthTop - 0.04) * 0.5);
  roofGeo.rotateY(-Math.PI / 2);

  const rPos = roofGeo.attributes.position;
  const rHalfW = Math.max(0.1, roofWidthTop * 0.5);
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const y = rPos.getY(i);
    const z = rPos.getZ(i);
    const xn = Math.min(1, Math.abs(x) / rHalfW);
    rPos.setXYZ(i, x, y + 0.026 * (1 - xn * xn), z + Math.sign(z - midCabinZ) * 0.028 * (1 - xn * xn));
  }
  roofGeo.computeVertexNormals();
  const smoothRoofGeo = mergeVertices(roofGeo, 1e-3);
  smoothRoofGeo.computeVertexNormals();
  roofGeo.dispose();
  const roofMesh = new THREE.Mesh(smoothRoofGeo, roofMat);
  roofMesh.castShadow = true;
  cabinGroup.add(roofMesh);

  // 3. Tilted Left & Right Framed A/C-Pillar Arches + B-Pillar Dividers (hugging tumblehome!)
  const railThickness = 0.042;
  const archShape = new THREE.Shape();
  archShape.moveTo(blZ - 0.02, blY + 0.01);
  archShape.quadraticCurveTo((rrZ + blZ) * 0.5 - 0.03, (rrY + blY) * 0.5 + 0.025, rrZ, rrY + 0.008);
  archShape.quadraticCurveTo(rpZ, rpY + 0.026, rfZ, rfY + 0.008);
  archShape.quadraticCurveTo((cowlZ + rfZ) * 0.5 + 0.04, (cowlY + rfY) * 0.5 + 0.025, cowlZ + 0.02, cowlY + 0.01);
  archShape.lineTo(cowlZ - 0.055, cowlY + 0.01);
  archShape.quadraticCurveTo((cowlZ + rfZ) * 0.5 + 0.01, (cowlY + rfY) * 0.5 - 0.01, rfZ - 0.02, rfY - railThickness);
  archShape.quadraticCurveTo(rpZ, rpY + 0.022 - railThickness, rrZ + 0.02, rrY - railThickness);
  archShape.quadraticCurveTo((rrZ + blZ) * 0.5 + 0.01, (rrY + blY) * 0.5 - 0.01, blZ + 0.075, blY + 0.01);
  archShape.closePath();

  const railGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelSize: 0.006,
    bevelThickness: 0.008,
    bevelSegments: 2,
    curveSegments: 14,
  });
  railGeo.translate(0, 0, -0.016);
  railGeo.rotateY(-Math.PI / 2);
  // Apply matching tumblehome inward lean directly to rail geometry vertices!
  const railPos = railGeo.attributes.position;
  for (let i = 0; i < railPos.count; i++) {
    const ry = railPos.getY(i);
    const gn = clamp01((ry - cowlY) / cabinRise);
    railPos.setX(i, railPos.getX(i) - cabinBaseWidth * 0.5 * tumble * gn);
  }
  railGeo.computeVertexNormals();

  const bPillarZ = rfZ * 0.42 + rrZ * 0.58;
  const bPillarBottomY = (cowlY + blY) * 0.5 + 0.02;
  const bPillarTopY = rpY - 0.01;
  const bPillarH = Math.max(0.18, bPillarTopY - bPillarBottomY);
  const tumbleAngle = Math.atan2(cabinBaseWidth * 0.5 * tumble, cabinRise);

  const beltLen = Math.max(0.4, cowlZ - blZ - 0.04);
  const beltCenterZ = (cowlZ + blZ) * 0.5;
  const beltCenterY = (cowlY + blY) * 0.5 + 0.028;
  const beltTilt = Math.atan2(blY - cowlY, cowlZ - blZ);

  for (const side of [-1, 1]) {
    // Mirror left/right tumblehome shift properly
    const sideRailGeo = side === 1 ? railGeo : railGeo.clone().scale(-1, 1, 1);
    if (side === -1) sideRailGeo.computeVertexNormals();
    const rail = new THREE.Mesh(sideRailGeo, pillarMat);
    rail.position.x = side * (cabinBaseWidth * 0.5 - 0.016);
    rail.castShadow = true;
    cabinGroup.add(rail);

    // Tilted gloss-black B-pillar divider hugging tapered glass
    const bPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, bPillarH, 0.088),
      trimDarkMat
    );
    bPillar.position.set(
      side * (cabinBaseWidth * 0.5 * (1 - tumble * 0.5) - 0.012),
      bPillarBottomY + bPillarH * 0.5,
      bPillarZ
    );
    bPillar.rotation.z = side * tumbleAngle;
    cabinGroup.add(bPillar);

    // Crisp Window Beltline Trim (chrome or gloss-black sport delete)
    const beltStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.016, beltLen),
      beltTrimMat
    );
    beltStrip.position.set(side * (cabinBaseWidth * 0.5 + 0.004), beltCenterY, beltCenterZ);
    beltStrip.rotation.x = beltTilt;
    cabinGroup.add(beltStrip);

    // Perodua Myvi D51A signature sharply upswept rear quarter-window kink garnish
    if (sig === 'perodua_myvi') {
      const kink = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.095, 0.24), trimDarkMat);
      kink.position.set(
        side * (cabinBaseWidth * 0.5 * (1 - tumble * 0.35)),
        beltCenterY + 0.095,
        blZ + 0.14
      );
      kink.rotation.x = -0.34;
      kink.rotation.z = side * tumbleAngle;
      cabinGroup.add(kink);
    }

    // Nissan Almera N18 floating-roof gloss-black C-pillar slash (aligned along C-pillar slope)
    if (floatingRoofC) {
      const cInsert = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.052, 0.2), trimDarkMat);
      cInsert.position.set(
        side * (cabinBaseWidth * 0.5 * (1 - tumble * 0.54)),
        (rrY + blY) * 0.5 - 0.01,
        (rrZ + blZ) * 0.5 + 0.04
      );
      cInsert.rotation.x = -0.56;
      cInsert.rotation.z = side * tumbleAngle;
      cabinGroup.add(cInsert);
    }

    // Silver roof rails on Proton X50 / X70 / e.MAS 7 / SUVs
    if (bodyType === 'suv' && sig !== 'ev_tesla') {
      const railBarLen = Math.max(0.55, (rfZ - rrZ) * 0.88);
      const rRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, 0.032, railBarLen),
        chromeMat
      );
      rRail.position.set(
        side * (roofWidthTop * 0.41),
        rpY + 0.028,
        (rfZ + rrZ) * 0.5
      );
      cabinGroup.add(rRail);
    }
  }

  return cabinGroup;
}

function createRoundedTireGeometry(radius: number, width: number): THREE.LatheGeometry {
  const hw = width * 0.5;
  const inner = radius * 0.65;
  const shoulder = radius * 0.945;
  const treadEdge = radius * 0.992;
  const profile = [
    new THREE.Vector2(inner, -hw * 0.92),
    new THREE.Vector2(shoulder, -hw),
    new THREE.Vector2(treadEdge, -hw * 0.8),
    new THREE.Vector2(radius, -hw * 0.5),
    new THREE.Vector2(radius, hw * 0.5),
    new THREE.Vector2(treadEdge, hw * 0.8),
    new THREE.Vector2(shoulder, hw),
    new THREE.Vector2(inner, hw * 0.92),
    new THREE.Vector2(inner, -hw * 0.92),
  ];
  const geo = new THREE.LatheGeometry(profile, 32);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

interface WheelAssembly {
  root: THREE.Group;
  spinGroup: THREE.Group;
}

function createDetailedWheel(
  radius: number,
  width: number,
  style: WheelStyle,
  caliperColor: string,
  darkRim: boolean
): WheelAssembly {
  const root = new THREE.Group();
  const spinGroup = new THREE.Group();
  root.add(spinGroup);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x11151c,
    roughness: style === 'all_terrain' ? 0.9 : 0.78,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: darkRim ? 0x3a4556 : 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.9,
    clearcoat: 0.85,
    envMapIntensity: 1.65,
  });
  const machinedLipMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.14,
    metalness: 0.95,
    envMapIntensity: 1.7,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x0b101a,
    roughness: 0.4,
    metalness: 0.75,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0xb6c2d1,
    roughness: 0.25,
    metalness: 0.9,
  });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: caliperColor,
    roughness: 0.24,
    metalness: 0.35,
    clearcoat: 0.9,
  });

  const tire = new THREE.Mesh(createRoundedTireGeometry(radius, width), tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  const rimRadius = radius * 0.68;
  const barrelGeo = new THREE.CylinderGeometry(
    rimRadius * 0.97,
    rimRadius * 0.97,
    width * 0.82,
    28,
    1,
    true
  );
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMatDouble = barrelMat.clone();
  barrelMatDouble.side = THREE.DoubleSide;
  spinGroup.add(new THREE.Mesh(barrelGeo, barrelMatDouble));

  const backPlateGeo = new THREE.CircleGeometry(rimRadius * 0.96, 24);
  backPlateGeo.rotateY(Math.PI / 2);
  const backPlate = new THREE.Mesh(backPlateGeo, barrelMat);
  backPlate.position.x = -width * 0.26;
  spinGroup.add(backPlate);

  const lipGeo = new THREE.TorusGeometry(rimRadius * 0.97, radius * 0.038, 12, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, darkRim ? machinedLipMat : rimMat);
  lip.position.x = width * 0.45;
  spinGroup.add(lip);

  const faceX = width * 0.425;
  if (style === 'y_spoke') {
    const armGeo = new THREE.BoxGeometry(0.024, rimRadius * 0.86, radius * 0.058);
    for (let i = 0; i < 5; i++) {
      const baseAngle = (i / 5) * Math.PI * 2;
      for (const spread of [-0.16, 0.16]) {
        const arm = new THREE.Mesh(armGeo, rimMat);
        arm.position.set(
          faceX,
          Math.cos(baseAngle + spread * 0.65) * rimRadius * 0.5,
          Math.sin(baseAngle + spread * 0.65) * rimRadius * 0.5
        );
        arm.rotation.x = -(baseAngle + spread * 1.35);
        spinGroup.add(arm);
      }
    }
  } else if (style === 'ev_turbine') {
    const bladeGeo = new THREE.BoxGeometry(0.024, rimRadius * 0.88, radius * 0.16);
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, rimMat);
      blade.position.set(
        faceX,
        Math.cos(ang) * rimRadius * 0.48,
        Math.sin(ang) * rimRadius * 0.48
      );
      blade.rotation.x = -(ang + 0.34);
      blade.rotation.y = 0.14;
      spinGroup.add(blade);
    }
  } else if (style === 'mini_classic') {
    const spokeGeo = new THREE.BoxGeometry(0.026, rimRadius * 1.82, radius * 0.16);
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = faceX;
      spoke.rotation.x = (i / 4) * Math.PI;
      spinGroup.add(spoke);
    }
  } else if (style === 'all_terrain') {
    const spokeGeo = new THREE.BoxGeometry(0.03, rimRadius * 0.88, radius * 0.11);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(
        faceX,
        Math.cos(ang) * rimRadius * 0.48,
        Math.sin(ang) * rimRadius * 0.48
      );
      spoke.rotation.x = -ang;
      spinGroup.add(spoke);
    }
  } else {
    const spokeGeo = new THREE.BoxGeometry(0.024, rimRadius * 0.88, radius * 0.055);
    for (let i = 0; i < 5; i++) {
      const baseAngle = (i / 5) * Math.PI * 2;
      for (const offset of [-0.09, 0.09]) {
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.position.set(
          faceX,
          Math.cos(baseAngle + offset) * rimRadius * 0.48,
          Math.sin(baseAngle + offset) * rimRadius * 0.48
        );
        spoke.rotation.x = -baseAngle;
        spinGroup.add(spoke);
      }
    }
  }

  const hubGeo = new THREE.CylinderGeometry(radius * 0.21, radius * 0.23, 0.036, 18);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = faceX + 0.004;
  spinGroup.add(hub);

  const capGeo = new THREE.CylinderGeometry(radius * 0.1, radius * 0.1, 0.042, 16);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, caliperMat);
  cap.position.x = faceX + 0.008;
  spinGroup.add(cap);

  const lugGeo = new THREE.CylinderGeometry(radius * 0.022, radius * 0.022, 0.042, 8);
  lugGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, machinedLipMat);
    lug.position.set(
      faceX + 0.007,
      Math.cos(a) * radius * 0.155,
      Math.sin(a) * radius * 0.155
    );
    spinGroup.add(lug);
  }

  const discGeo = new THREE.CylinderGeometry(rimRadius * 0.78, rimRadius * 0.78, 0.032, 24);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = width * 0.24;
  spinGroup.add(disc);

  const caliperGeo = new THREE.BoxGeometry(0.085, radius * 0.38, radius * 0.21);
  const caliper = new THREE.Mesh(caliperGeo, caliperMat);
  caliper.position.set(width * 0.27, radius * 0.18, -radius * 0.34);
  caliper.rotation.x = 0.45;
  root.add(caliper);

  return { root, spinGroup };
}

export function buildProceduralCar(
  car: CarSpec,
  paintHex: string,
  plateText: string
): ProceduralCarHandle {
  const group = new THREE.Group();
  const v = car.visual;
  const sig: DesignSignature = v.designSignature ?? 'toyota_modern';
  const sil = getBodySilhouette(car.bodyType);

  const sillY = Math.max(0.11, v.groundClearance);
  const bodyHeight = Math.max(0.95, v.height - sillY);

  const outerBodyWidth = v.width - 0.036;
  const cabinBaseWidth = outerBodyWidth * (car.bodyType === 'suv' || car.bodyType === 'mpv' ? 0.9 : 0.88);
  const bevelSize = 0.022;
  const bevelThickness = 0.032;

  const isBoxy = car.bodyType === 'kei' || car.bodyType === 'pickup';
  const frontTaper = isBoxy ? 0.045 : 0.125;
  const rearTaper = isBoxy ? 0.035 : 0.095;
  const frontBow = isBoxy ? 0.045 : 0.125;
  const rearBow = isBoxy ? 0.032 : 0.085;

  const frontAxleZ = v.wheelbase * 0.5;
  const rearAxleZ = -v.wheelbase * 0.5;

  const frontBowAtX = (x: number) => {
    const xn = Math.min(1, Math.abs(x) / Math.max(0.1, outerBodyWidth * 0.5));
    return frontBow * (1 - xn * xn);
  };
  const rearBowAtX = (x: number) => {
    const xn = Math.min(1, Math.abs(x) / Math.max(0.1, outerBodyWidth * 0.5));
    return rearBow * (1 - xn * xn);
  };

  // Model-specific dark-cavity & smoked taillight textures (zero painted stickers!)
  const cavityTex = createCarFasciaTextures(car, paintHex);

  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.64,
    roughness: 0.17,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.5,
  });

  const trimDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1019,
    roughness: 0.34,
    metalness: 0.35,
    clearcoat: 0.6,
  });

  const matteWellMat = new THREE.MeshStandardMaterial({
    color: 0x070a10,
    roughness: 0.94,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: v.accentColor || '#ef4444',
    roughness: 0.22,
    metalness: 0.48,
    clearcoat: 0.95,
  });

  const recoveryHookMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.3,
    metalness: 0.4,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x07101d,
    roughness: 0.04,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    opacity: 0.84,
    transparent: true,
    envMapIntensity: 1.65,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x10151f,
    roughness: 0.86,
    metalness: 0.08,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.12,
    metalness: 0.96,
    envMapIntensity: 1.7,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: car.powertrain === 'ev' ? 0xbae6fd : 0xf0f9ff,
    emissiveIntensity: 2.8,
    roughness: 0.1,
  });

  const projectorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: sig === 'perodua_kancil' ? 0xfef08a : 0xe0f2fe,
    emissiveIntensity: 1.9,
    roughness: 0.08,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 2.1,
    roughness: 0.12,
  });

  const rearBarMat = new THREE.MeshStandardMaterial({
    map: cavityTex.rearBarTex,
    emissive: 0xffffff,
    emissiveMap: cavityTex.rearBarTex,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.25,
  });

  const lensCoverMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.08,
    transparent: true,
    opacity: 0.24,
    clearcoat: 1.0,
  });

  // 1. Baked Radial Ground Contact AO Shadow
  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(v.width * 1.34, v.length * 1.18),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  group.add(shadowPlane);

  // 2. Sculpted Curved Lower Body Shell WITH Concentric Wheel-Arch Cutouts
  const {
    geometry: lowerGeo,
    archAlphaRad,
    visualArchR,
  } = buildLowerBodyWithWheelArches({
    sil,
    length: v.length,
    bodyHeight,
    sillY,
    frontAxleZ,
    rearAxleZ,
    wheelRadius: v.wheelRadius,
    targetOuterWidth: outerBodyWidth,
    bevelSize,
    bevelThickness,
    frontTaper,
    rearTaper,
    frontBow,
    rearBow,
  });
  const lowerMesh = new THREE.Mesh(lowerGeo, bodyMaterial);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  group.add(lowerMesh);

  // Dark underbody chassis floor pan between axles
  const chassisPanLen = Math.max(0.4, (frontAxleZ - rearAxleZ) - visualArchR * 1.9);
  const chassisPan = new THREE.Mesh(
    new THREE.BoxGeometry(outerBodyWidth * 0.86, 0.045, chassisPanLen),
    matteWellMat
  );
  chassisPan.position.set(0, sillY + 0.025, 0);
  group.add(chassisPan);

  // 3. Sculpted Dark Cabin Interior (Malaysian RHD)
  const interiorBaseY = sillY + sil.cowlY * bodyHeight;
  const dashZ = sil.roofFrontZ * v.length + 0.14;
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(cabinBaseWidth * 0.78, 0.22, 0.34),
    interiorMat
  );
  dash.position.set(0, interiorBaseY + 0.02, dashZ);
  group.add(dash);

  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.105, 0.017, 7, 14),
    trimDarkMat
  );
  steeringWheel.position.set(-cabinBaseWidth * 0.21, interiorBaseY + 0.14, dashZ - 0.16);
  steeringWheel.rotation.x = 0.38;
  group.add(steeringWheel);

  for (const side of [-1, 1]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.095), interiorMat);
    seatBack.position.set(side * cabinBaseWidth * 0.21, interiorBaseY + 0.1, dashZ - 0.54);
    seatBack.rotation.x = -0.22;
    group.add(seatBack);

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.105, 0.075), interiorMat);
    headrest.position.set(side * cabinBaseWidth * 0.21, interiorBaseY + 0.31, dashZ - 0.59);
    group.add(headrest);
  }

  // 4. Tapered Tumblehome Framed Greenhouse + Crowned Flush Roof
  const hasTwoToneRoof = Boolean(v.roofColor) || sig === 'ev_tesla';
  const roofMat = hasTwoToneRoof
    ? new THREE.MeshPhysicalMaterial({
        color: v.roofColor || '#090d16',
        metalness: 0.45,
        roughness: 0.14,
        clearcoat: 1.0,
        envMapIntensity: 1.45,
      })
    : bodyMaterial;
  const pillarMat = v.roofColor ? roofMat : bodyMaterial;
  const beltTrimMat = v.bodykit || car.powertrain === 'ev' ? trimDarkMat : chromeMat;

  const cabinGroup = buildFramedGreenhouse({
    sil,
    bodyType: car.bodyType,
    sig,
    length: v.length,
    bodyHeight,
    sillY,
    cabinBaseWidth,
    glassMat,
    roofMat,
    pillarMat,
    trimDarkMat,
    beltTrimMat,
    chromeMat,
    floatingRoofC: Boolean(v.floatingRoofC),
  });
  group.add(cabinGroup);

  // Sleek Roof Shark-Fin Antenna
  const roofRearZAbs = sil.roofRearZ * v.length;
  const roofRearYAbs = sillY + sil.roofRearY * bodyHeight;
  const finGeo = new THREE.ConeGeometry(0.028, 0.095, 4);
  finGeo.scale(0.62, 1, 2.3);
  const fin = new THREE.Mesh(finGeo, trimDarkMat);
  fin.position.set(0, roofRearYAbs + 0.068, roofRearZAbs + 0.14);
  group.add(fin);

  // 5. Real 3D Side Body Details (zero flat door stickers!)
  const archHalfChord = visualArchR * Math.cos(archAlphaRad);
  const skirtZStart = rearAxleZ + archHalfChord + 0.03;
  const skirtZEnd = frontAxleZ - archHalfChord - 0.03;
  const skirtLen = Math.max(0.35, skirtZEnd - skirtZStart);
  const skirtMidZ = (skirtZStart + skirtZEnd) * 0.5;
  const sideFaceX = outerBodyWidth * 0.5;

  for (const side of [-1, 1]) {
    // Rocker side skirt / heavy-duty rock rail on Hilux GR Sport
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(
        sig === 'toyota_hilux_grs' ? 0.14 : v.bodykit ? 0.048 : 0.028,
        sig === 'toyota_hilux_grs' ? 0.055 : 0.05,
        skirtLen
      ),
      trimDarkMat
    );
    skirt.position.set(
      side * (sideFaceX - (sig === 'toyota_hilux_grs' ? -0.02 : 0.014)),
      sillY + 0.028,
      skirtMidZ
    );
    group.add(skirt);

    if (v.bodykit && sig !== 'toyota_hilux_grs') {
      const skirtAccent = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.012, skirtLen * 0.94),
        accentMat
      );
      skirtAccent.position.set(side * (sideFaceX - 0.006), sillY + 0.012, skirtMidZ);
      group.add(skirtAccent);
    }

    // Subtle sculpted side shoulder character crease
    const doorCrease = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.03, skirtLen * 0.88),
      bodyMaterial
    );
    doorCrease.position.set(side * (sideFaceX - 0.002), sillY + bodyHeight * 0.2, skirtMidZ);
    group.add(doorCrease);

    // Real 3D Door Handles (flush metallic bars on EVs / Myvi chrome)
    const handleMat =
      car.powertrain === 'ev' || sig === 'perodua_myvi' ? chromeMat : bodyMaterial;
    const handlePositions =
      car.bodyType === 'kei'
        ? [skirtMidZ - 0.05]
        : [skirtMidZ + skirtLen * 0.18, skirtMidZ - skirtLen * 0.24];
    for (const hz of handlePositions) {
      const recess = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.032, 0.13), trimDarkMat);
      recess.position.set(side * (sideFaceX - 0.002), sillY + bodyHeight * 0.37, hz);
      group.add(recess);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(car.powertrain === 'ev' ? 0.012 : 0.022, 0.02, 0.12),
        handleMat
      );
      bar.position.set(
        side * (sideFaceX + (car.powertrain === 'ev' ? 0.002 : 0.008)),
        sillY + bodyHeight * 0.37,
        hz
      );
      group.add(bar);
    }

    // Aerodynamic Wing Mirrors mounted cleanly at the A-pillar corner triangle
    const mirrorZ = (sil.cowlZ * 0.72 + sil.roofFrontZ * 0.28) * v.length;
    const mirrorY = interiorBaseY + 0.035;
    const stalkSpan = outerBodyWidth * 0.5 - cabinBaseWidth * 0.5 + 0.075;
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(stalkSpan, 0.024, 0.055), trimDarkMat);
    stalk.position.set(side * (cabinBaseWidth * 0.5 + stalkSpan * 0.4), mirrorY - 0.008, mirrorZ);
    stalk.rotation.z = side * 0.16;
    group.add(stalk);

    const mirrorCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.135, 0.072, 0.145),
      v.roofColor || sig === 'perodua_myvi' ? trimDarkMat : bodyMaterial
    );
    mirrorCap.position.set(side * (outerBodyWidth * 0.5 + 0.044), mirrorY + 0.018, mirrorZ - 0.02);
    mirrorCap.rotation.y = side * 0.2;
    group.add(mirrorCap);

    const turnStrip = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.01, 0.014), drlMat);
    turnStrip.position.set(side * (outerBodyWidth * 0.5 + 0.056), mirrorY + 0.018, mirrorZ + 0.048);
    turnStrip.rotation.y = side * 0.2;
    group.add(turnStrip);
  }

  // Optional Hood Scoop (Kancil 660T, Wira GSR, Civic Type R FL5)
  if (v.hoodScoop) {
    const hoodMidZAbs = sil.hoodMidZ * v.length;
    const hoodMidYAbs = sillY + sil.hoodMidY * bodyHeight;
    const hoodSlopeAngle = Math.atan2(
      (sil.cowlY - sil.noseTipY) * bodyHeight,
      (sil.noseTipZ - sil.cowlZ) * v.length
    );
    const scoop = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.26, 0.052, 0.3),
      trimDarkMat
    );
    scoop.position.set(0, hoodMidYAbs + 0.045, hoodMidZAbs + 0.04);
    scoop.rotation.x = hoodSlopeAngle * 0.85;
    group.add(scoop);
  }

  // 6. CURVED PHOTO-ACCURATE FRONT FASCIA (Flush against bowed sculpted nose!)
  const frontWallZ = sil.noseTipZ * v.length;
  const noseCenterY = sillY + sil.noseTipY * bodyHeight;
  const frontRefW = outerBodyWidth * (1 - frontTaper * 0.85);

  // Curved flush front chin splitter following the exact bumper bow
  const splitterZ = sil.upperContour[0][0] * v.length;
  const splitter = new THREE.Mesh(
    createCurvedBandGeometry(frontRefW * 0.98, 0.042, 0.22, frontBow * 0.92, outerBodyWidth),
    trimDarkMat
  );
  splitter.position.set(0, sillY + 0.018, splitterZ);
  group.add(splitter);

  if (v.bodykit || sig === 'ev_ioniq_5n' || sig === 'perodua_myvi') {
    const lipMat =
      sig === 'ev_ioniq_5n'
        ? new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25 })
        : accentMat;
    const chinAccent = new THREE.Mesh(
      createCurvedBandGeometry(frontRefW * 0.94, 0.014, 0.045, frontBow * 0.92, outerBodyWidth),
      lipMat
    );
    chinAccent.position.set(0, sillY + 0.014, splitterZ + 0.095);
    group.add(chinAccent);
  }

  const grilleMat = new THREE.MeshStandardMaterial({
    map: cavityTex.grilleTex,
    roughness: 0.48,
    metalness: 0.4,
  });
  const intakeMat = new THREE.MeshStandardMaterial({
    map: cavityTex.intakeTex,
    roughness: 0.56,
    metalness: 0.28,
  });

  if (sig === 'proton_s70_rs' || sig === 'proton_s70_na' || sig === 'proton_x50' || sig === 'proton_x70' || sig === 'proton_saga' || sig === 'proton_classic' || sig === 'proton_r3_wira') {
    // Verified Proton Infinite Weave curved grille + sweeping Ethereal Bow under BOTH grille & headlights!
    const isRedBow = sig === 'proton_s70_rs' || sig === 'proton_x50';
    const bowMat = isRedBow ? accentMat : chromeMat;
    const gW = outerBodyWidth * (sig === 'proton_saga' ? 0.46 : 0.5);
    const gH = bodyHeight * (sig === 'proton_x50' || sig === 'proton_x70' ? 0.145 : 0.125);
    const gY = noseCenterY - 0.022;

    const gSurround = new THREE.Mesh(
      createCurvedBandGeometry(gW + 0.026, gH + 0.014, 0.048, frontBow * 0.96, outerBodyWidth),
      trimDarkMat
    );
    gSurround.position.set(0, gY, frontWallZ + 0.006);
    group.add(gSurround);

    const gInsert = new THREE.Mesh(
      createCurvedPlaneGeometry(gW, gH, frontBow * 0.96, outerBodyWidth),
      grilleMat
    );
    gInsert.position.set(0, gY, frontWallZ + 0.032);
    group.add(gInsert);

    // Sweeping full-width Ethereal Bow curving flush beneath grille AND slim headlights
    const bowWidth = outerBodyWidth * 0.88;
    const bow = new THREE.Mesh(
      createCurvedBandGeometry(bowWidth, isRedBow ? 0.019 : 0.015, 0.044, frontBow * 0.98, outerBodyWidth),
      bowMat
    );
    bow.position.set(0, gY - gH * 0.5 - 0.006, frontWallZ + 0.026);
    group.add(bow);

    // Curved lower honeycomb intake dam
    const damW = outerBodyWidth * 0.56;
    const damH = bodyHeight * 0.11;
    const damY = sillY + damH * 0.55 + 0.036;
    const damBox = new THREE.Mesh(
      createCurvedBandGeometry(damW, damH, 0.046, frontBow * 0.88, outerBodyWidth),
      trimDarkMat
    );
    damBox.position.set(0, damY, frontWallZ + 0.002);
    group.add(damBox);
    const damFace = new THREE.Mesh(
      createCurvedPlaneGeometry(damW * 0.94, damH * 0.86, frontBow * 0.88, outerBodyWidth),
      sig === 'proton_r3_wira'
        ? new THREE.MeshStandardMaterial({ map: cavityTex.intercoolerTex, metalness: 0.78, roughness: 0.28 })
        : intakeMat
    );
    damFace.position.set(0, damY, frontWallZ + 0.028);
    group.add(damFace);
  } else if (sig === 'perodua_myvi') {
    // Verified Perodua Myvi 1.5 AV (D51A Facelift): slim upper bar + huge trapezoidal lower honeycomb grille
    const barW = outerBodyWidth * 0.44;
    const barH = 0.068;
    const barY = noseCenterY + 0.048;
    const upperBar = new THREE.Mesh(
      createCurvedBandGeometry(barW, barH, 0.04, frontBow * 0.96, outerBodyWidth),
      trimDarkMat
    );
    upperBar.position.set(0, barY, frontWallZ - 0.004);
    group.add(upperBar);
    const badgeFace = new THREE.Mesh(
      createCurvedPlaneGeometry(barW * 0.92, barH * 0.88, frontBow * 0.96, outerBodyWidth),
      grilleMat
    );
    badgeFace.position.set(0, barY, frontWallZ + 0.019);
    group.add(badgeFace);

    // Massive lower trapezoidal black honeycomb grille
    const damW = outerBodyWidth * 0.62;
    const damH = bodyHeight * 0.175;
    const damY = sillY + damH * 0.52 + 0.036;
    const lowerTrap = new THREE.Mesh(
      createCurvedBandGeometry(damW, damH, 0.044, frontBow * 0.9, outerBodyWidth),
      trimDarkMat
    );
    lowerTrap.position.set(0, damY, frontWallZ - 0.014);
    group.add(lowerTrap);
    const trapMesh = new THREE.Mesh(
      createCurvedPlaneGeometry(damW * 0.94, damH * 0.88, frontBow * 0.9, outerBodyWidth),
      intakeMat
    );
    trapMesh.position.set(0, damY, frontWallZ + 0.01);
    group.add(trapMesh);
  } else if (sig === 'nissan_almera') {
    // Verified Nissan Almera N18 VLT: deep plunging chrome V-Motion grille sitting proud of bowed bumper nose
    const gW = outerBodyWidth * 0.45;
    const gH = bodyHeight * 0.185;
    const gY = noseCenterY - 0.046;
    const vBox = new THREE.Mesh(
      createCurvedBandGeometry(gW + 0.03, gH + 0.02, 0.068, frontBow * 0.99, outerBodyWidth),
      trimDarkMat
    );
    vBox.position.set(0, gY, frontWallZ + 0.028);
    group.add(vBox);
    const vInsert = new THREE.Mesh(
      createCurvedPlaneGeometry(gW, gH, frontBow * 0.99, outerBodyWidth),
      grilleMat
    );
    vInsert.position.set(0, gY, frontWallZ + 0.064);
    group.add(vInsert);

    // Thick chrome V-Motion chevron framing the grille cavity
    for (const side of [-1, 1]) {
      const vx = side * (gW * 0.42);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.028, gH * 1.15, 0.042), chromeMat);
      arm.position.set(vx, gY - 0.004, frontWallZ + frontBowAtX(vx) + 0.058);
      arm.rotation.z = side * 0.34;
      arm.rotation.y = side * 0.16;
      group.add(arm);
    }
    const vBottom = new THREE.Mesh(
      createCurvedBandGeometry(gW * 0.52, 0.024, 0.042, frontBow * 0.99, outerBodyWidth),
      chromeMat
    );
    vBottom.position.set(0, gY - gH * 0.52, frontWallZ + 0.058);
    group.add(vBottom);
  } else if (sig === 'toyota_hilux_grs') {
    // Verified Toyota Hilux 2.8 GR Sport: huge hex TOYOTA + GR grille seated cleanly below hood nose crease
    const gW = outerBodyWidth * 0.58;
    const gH = bodyHeight * 0.195;
    const gY = noseCenterY - 0.118;
    const gBox = new THREE.Mesh(
      createCurvedBandGeometry(gW + 0.036, gH + 0.026, 0.066, frontBow * 0.98, outerBodyWidth),
      trimDarkMat
    );
    gBox.position.set(0, gY, frontWallZ + 0.008);
    group.add(gBox);
    const gInsert = new THREE.Mesh(
      createCurvedPlaneGeometry(gW, gH, frontBow * 0.98, outerBodyWidth),
      grilleMat
    );
    gInsert.position.set(0, gY, frontWallZ + 0.043);
    group.add(gInsert);

    // Dakar-style brushed silver skid plate
    const skid = new THREE.Mesh(
      createCurvedBandGeometry(gW * 0.72, 0.1, 0.05, frontBow * 0.9, outerBodyWidth),
      chromeMat
    );
    skid.position.set(0, sillY + 0.06, frontWallZ - 0.008);
    group.add(skid);

    // Exposed iconic RED GR front recovery hooks!
    for (const side of [-1, 1]) {
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.011, 6, 12), recoveryHookMat);
      hook.position.set(side * (gW * 0.42), sillY + 0.065, frontWallZ + frontBowAtX(gW * 0.42) + 0.034);
      hook.rotation.x = Math.PI / 2;
      group.add(hook);
    }
  } else if (car.powertrain === 'ev') {
    // Sealed Aero EV Nose (zero radiator grille!) + slim low active-aero shutter slot
    const slotW = outerBodyWidth * (sig === 'ev_malaysian' ? 0.56 : 0.48);
    const slotH = bodyHeight * (sig === 'ev_malaysian' ? 0.1 : 0.075);
    const slotY = sillY + slotH * 0.55 + 0.032;
    const slot = new THREE.Mesh(
      createCurvedBandGeometry(slotW, slotH, 0.04, frontBow * 0.9, outerBodyWidth),
      trimDarkMat
    );
    slot.position.set(0, slotY, frontWallZ - 0.014);
    group.add(slot);

    if (sig === 'ev_malaysian') {
      // Centered ADAS radar block inside lower trapezoidal intake + sleek nose emblem
      const radar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.024), interiorMat);
      radar.position.set(0, slotY, frontWallZ + frontBowAtX(0) + 0.008);
      group.add(radar);
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 16), chromeMat);
      badge.rotation.x = Math.PI / 2;
      badge.position.set(0, noseCenterY + 0.06, frontWallZ + frontBowAtX(0) + 0.002);
      group.add(badge);
    } else if (sig === 'ev_byd') {
      // Compact BYD nose badge bar
      const bydBadge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.014), chromeMat);
      bydBadge.position.set(0, noseCenterY + 0.048, frontWallZ + frontBowAtX(0) + 0.004);
      group.add(bydBadge);
    } else if (sig === 'ev_ioniq_5n') {
      // Parametric Pixel full-width dark visor
      const visor = new THREE.Mesh(
        createCurvedBandGeometry(outerBodyWidth * 0.88, 0.068, 0.036, frontBow * 0.95, outerBodyWidth),
        trimDarkMat
      );
      visor.position.set(0, noseCenterY + 0.035, frontWallZ - 0.004);
      group.add(visor);
      for (const side of [-1, 1]) {
        for (let p = 0; p < 4; p++) {
          const pxX = side * (outerBodyWidth * 0.24 + p * 0.048);
          const px = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.026, 0.02), drlMat);
          px.position.set(pxX, noseCenterY + 0.035, frontWallZ + frontBowAtX(pxX) + 0.015);
          group.add(px);
        }
      }
    }
  } else {
    // Remaining ICE models (Honda Type R FL5, Civic FE, Toyota GR Yaris/Corolla, Kancil 660T, GTI, Mazda, Chery/Jaecoo)
    const isHuge = sig === 'toyota_gr' || sig === 'chery_jaecoo' || sig === 'mazda_kodo';
    const gW = outerBodyWidth * (isHuge ? 0.54 : 0.46);
    const gH = bodyHeight * (sig === 'vw_gti' || sig === 'honda_civic_city' ? 0.085 : 0.145);
    const gY = noseCenterY + 0.02;
    const gBox = new THREE.Mesh(
      createCurvedBandGeometry(gW + 0.03, gH + 0.024, 0.048, frontBow * 0.95, outerBodyWidth),
      trimDarkMat
    );
    gBox.position.set(0, gY, frontWallZ - 0.01);
    group.add(gBox);
    const gInsert = new THREE.Mesh(
      createCurvedPlaneGeometry(gW, gH, frontBow * 0.95, outerBodyWidth),
      grilleMat
    );
    gInsert.position.set(0, gY, frontWallZ + 0.015);
    group.add(gInsert);

    if (sig === 'vw_gti') {
      const gtiStripe = new THREE.Mesh(
        createCurvedBandGeometry(outerBodyWidth * 0.86, 0.014, 0.024, frontBow * 0.96, outerBodyWidth),
        accentMat
      );
      gtiStripe.position.set(0, gY - gH * 0.4, frontWallZ + 0.016);
      group.add(gtiStripe);
    }

    const damW = outerBodyWidth * (sig === 'toyota_gr' || sig === 'honda_type_r' ? 0.68 : 0.54);
    const damH = bodyHeight * (sig === 'toyota_gr' ? 0.17 : 0.12);
    const damY = sillY + damH * 0.54 + 0.035;
    const damBox = new THREE.Mesh(
      createCurvedBandGeometry(damW, damH, 0.04, frontBow * 0.88, outerBodyWidth),
      trimDarkMat
    );
    damBox.position.set(0, damY, frontWallZ - 0.016);
    group.add(damBox);
    const damFace = new THREE.Mesh(
      createCurvedPlaneGeometry(damW * 0.94, damH * 0.88, frontBow * 0.88, outerBodyWidth),
      sig === 'perodua_kancil'
        ? new THREE.MeshStandardMaterial({ map: cavityTex.intercoolerTex, metalness: 0.78, roughness: 0.28 })
        : intakeMat
    );
    damFace.position.set(0, damY, frontWallZ + 0.006);
    group.add(damFace);
  }

  // Full-width curved front LED lightbar (e.MAS 7, QV-E, Zeekr, GTI)
  if (v.lightbarFront) {
    const fBar = new THREE.Mesh(
      createCurvedBandGeometry(outerBodyWidth * 0.82, 0.014, 0.024, frontBow * 0.96, outerBodyWidth),
      drlMat
    );
    fBar.position.set(0, noseCenterY + 0.068, frontWallZ + 0.01);
    group.add(fBar);
  }

  // Wrap-Around Curved 3D Headlights + Model-Accurate DRL Signatures & Outer Bumper Air Curtains
  const hlY =
    sig === 'toyota_hilux_grs'
      ? noseCenterY - 0.035
      : sig === 'ev_malaysian'
        ? noseCenterY + 0.052
        : noseCenterY + 0.014;
  const hlW = outerBodyWidth * (sig === 'ev_malaysian' || sig === 'ev_byd' ? 0.22 : 0.21);
  const hlH = sig === 'perodua_kancil' ? 0.095 : car.powertrain === 'ev' ? 0.044 : 0.068;

  for (const side of [-1, 1]) {
    const hlX = side * (outerBodyWidth * 0.34);
    const hlZ = frontWallZ + frontBowAtX(hlX) - 0.002;
    const hlGroup = new THREE.Group();
    hlGroup.position.set(hlX, hlY, hlZ);
    hlGroup.rotation.y = side * (isBoxy ? 0.08 : 0.3);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(hlW, hlH, 0.052), trimDarkMat);
    hlGroup.add(housing);

    if (sig === 'perodua_kancil') {
      const roundLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 16), projectorMat);
      roundLamp.rotation.x = Math.PI / 2;
      roundLamp.position.z = 0.018;
      hlGroup.add(roundLamp);
    } else if (sig === 'proton_s70_rs' || sig === 'proton_s70_na') {
      // Verified S70 3-dash segmented white eyebrow LED DRLs + crisp projector!
      for (let d = -1; d <= 1; d++) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.24, 0.012, 0.024), drlMat);
        dash.position.set(d * hlW * 0.28, hlH * 0.3, 0.024);
        hlGroup.add(dash);
      }
      const proj = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.42, hlH * 0.34, 0.02), projectorMat);
      proj.position.set(side * -0.02, -hlH * 0.08, 0.021);
      hlGroup.add(proj);
    } else if (sig === 'perodua_myvi') {
      // Slim LED headlamps + lower chrome eyelid strip
      for (const px of [-hlW * 0.2, hlW * 0.16]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.28, hlH * 0.36, 0.02), projectorMat);
        pod.position.set(px, hlH * 0.08, 0.022);
        hlGroup.add(pod);
      }
      const eyelid = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.92, 0.011, 0.024), chromeMat);
      eyelid.position.set(0, -hlH * 0.34, 0.024);
      hlGroup.add(eyelid);
    } else {
      for (const px of [-hlW * 0.18, hlW * 0.16]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.24, hlH * 0.38, 0.02), projectorMat);
        pod.position.set(px, -hlH * 0.05, 0.021);
        hlGroup.add(pod);
      }
      const drlBlade = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.9, 0.013, 0.024), drlMat);
      drlBlade.position.set(0, hlH * 0.32, 0.024);
      hlGroup.add(drlBlade);
    }

    const lens = new THREE.Mesh(new THREE.BoxGeometry(hlW * 1.02, hlH * 1.04, 0.014), lensCoverMat);
    lens.position.z = 0.03;
    hlGroup.add(lens);
    group.add(hlGroup);

    // Outer Bumper Air-Curtain Pockets & Signature LED Cheeks
    const ventX = side * (outerBodyWidth * 0.375);
    const ventZ = frontWallZ + frontBowAtX(ventX) - 0.03;
    const ventH = bodyHeight * (sig === 'perodua_myvi' ? 0.21 : 0.13);
    const ventW = outerBodyWidth * (sig === 'perodua_myvi' ? 0.135 : 0.125);
    const ventY = sillY + ventH * 0.56 + 0.045;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(ventW, ventH, 0.04), trimDarkMat);
    pocket.position.set(ventX, ventY, ventZ);
    pocket.rotation.y = side * 0.3;
    group.add(pocket);

    if (sig === 'perodua_myvi') {
      // Iconic Myvi D51A vertical boomerang fang + white vertical LED DRL strip!
      const fangDrl = new THREE.Mesh(new THREE.BoxGeometry(0.018, ventH * 0.82, 0.022), drlMat);
      fangDrl.position.set(ventX, ventY, ventZ + 0.018);
      fangDrl.rotation.y = side * 0.3;
      fangDrl.rotation.z = side * -0.14;
      group.add(fangDrl);
    } else if (sig === 'ev_byd') {
      // Verified BYD Seal Ocean-X: 4 glowing ripple LED DRL slashes inside outer pockets!
      for (let s = 0; s < 4; s++) {
        const slash = new THREE.Mesh(new THREE.BoxGeometry(ventW * 0.62, 0.01, 0.02), drlMat);
        slash.position.set(ventX, ventY - ventH * 0.32 + s * 0.032, ventZ + 0.018);
        slash.rotation.y = side * 0.3;
        slash.rotation.z = side * 0.22;
        group.add(slash);
      }
    } else if (sig === 'proton_s70_rs' || sig === 'proton_s70_na' || sig === 'ev_malaysian') {
      // Sleek L-shaped outer bumper boomerang accent
      const outerTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, ventH * 0.88, 0.022),
        sig === 'proton_s70_rs' ? accentMat : sig === 'ev_malaysian' ? trimDarkMat : chromeMat
      );
      outerTrim.position.set(ventX + side * 0.04, ventY, ventZ + 0.018);
      outerTrim.rotation.y = side * 0.3;
      outerTrim.rotation.z = side * 0.18;
      group.add(outerTrim);
    }
  }

  // 7. CURVED PHOTO-ACCURATE REAR FASCIA (Flush against bowed sculpted tail!)
  const rearWallZ = sil.rearFaceZ * v.length;
  const tailTopY = sillY + sil.tailTopY * bodyHeight;
  const rearRefW = outerBodyWidth * (1 - rearTaper * 0.85);

  // Curved lower sculpted rear diffuser + 5 aero fins
  const diffW = rearRefW * 0.94;
  const diffH = bodyHeight * 0.125;
  const diffY = sillY + diffH * 0.48 + 0.02;
  const diffuser = new THREE.Mesh(
    createCurvedBandGeometry(diffW, diffH, 0.068, -rearBow * 0.88, outerBodyWidth),
    trimDarkMat
  );
  diffuser.position.set(0, diffY, rearWallZ + 0.02);
  group.add(diffuser);

  for (let f = -2; f <= 2; f++) {
    const fx = f * (diffW * 0.17);
    const finStrake = new THREE.Mesh(new THREE.BoxGeometry(0.018, diffH * 0.85, 0.072), trimDarkMat);
    finStrake.position.set(fx, diffY - 0.004, rearWallZ - rearBowAtX(fx) + 0.014);
    group.add(finStrake);
  }

  if (v.bodykit || sig === 'ev_ioniq_5n') {
    const rearTrimMat =
      sig === 'ev_ioniq_5n'
        ? new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25 })
        : accentMat;
    const diffStripe = new THREE.Mesh(
      createCurvedBandGeometry(diffW * 0.94, 0.013, 0.022, -rearBow * 0.88, outerBodyWidth),
      rearTrimMat
    );
    diffStripe.position.set(0, diffY + diffH * 0.52, rearWallZ - 0.008);
    group.add(diffStripe);
  }

  // Hilux GR Sport exposed red rear recovery hooks
  if (sig === 'toyota_hilux_grs') {
    for (const side of [-1, 1]) {
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.011, 6, 12), recoveryHookMat);
      hook.position.set(side * (diffW * 0.36), sillY + 0.06, rearWallZ - rearBowAtX(diffW * 0.36) - 0.02);
      hook.rotation.x = Math.PI / 2;
      group.add(hook);
    }
  }

  // Model-specific curved rear taillight bar / clusters
  const hasFullRearBar =
    v.lightbarRear ||
    sig === 'proton_s70_rs' ||
    sig === 'proton_s70_na' ||
    sig === 'ev_byd' ||
    sig === 'ev_malaysian' ||
    sig === 'ev_ioniq_5n';
  const tailBarY = tailTopY - 0.068;

  if (hasFullRearBar) {
    const barW = rearRefW * 0.94;
    const barH = sig === 'ev_byd' ? 0.09 : 0.082;
    // Note: rearBarTex plane is rotated PI around Y -> positive +rearBow flips to world -rearBow!
    const barHousing = new THREE.Mesh(
      createCurvedBandGeometry(barW, barH, 0.048, -rearBow * 0.94, outerBodyWidth),
      trimDarkMat
    );
    barHousing.position.set(0, tailBarY, rearWallZ + 0.002);
    group.add(barHousing);

    const barFace = new THREE.Mesh(
      createCurvedPlaneGeometry(barW * 0.98, barH * 0.94, rearBow * 0.94, outerBodyWidth),
      rearBarMat
    );
    barFace.position.set(0, tailBarY, rearWallZ - 0.025);
    barFace.rotation.y = Math.PI;
    group.add(barFace);

    const tailLens = new THREE.Mesh(
      createCurvedBandGeometry(barW, barH, 0.012, -rearBow * 0.94, outerBodyWidth),
      lensCoverMat
    );
    tailLens.position.set(0, tailBarY, rearWallZ - 0.032);
    group.add(tailLens);
  } else {
    // Separate left/right wrap-around 3D LED clusters (+ chrome PROTON bridge on X50/X70/Saga)
    if (sig === 'proton_x50' || sig === 'proton_x70' || sig === 'proton_saga') {
      const bridge = new THREE.Mesh(
        createCurvedBandGeometry(rearRefW * 0.44, 0.032, 0.022, -rearBow * 0.94, outerBodyWidth),
        chromeMat
      );
      bridge.position.set(0, tailBarY, rearWallZ - 0.002);
      group.add(bridge);
    }

    for (const side of [-1, 1]) {
      const tlX = side * (rearRefW * 0.34);
      const tlZ = rearWallZ - rearBowAtX(tlX) + 0.012;
      const tlGroup = new THREE.Group();
      tlGroup.position.set(tlX, tailBarY, tlZ);
      tlGroup.rotation.y = -side * (isBoxy ? 0.08 : 0.24);

      const tlH = sig === 'toyota_hilux_grs' ? 0.19 : 0.078;
      const tlW = sig === 'toyota_hilux_grs' ? 0.11 : rearRefW * 0.24;
      tlGroup.add(new THREE.Mesh(new THREE.BoxGeometry(tlW, tlH, 0.044), trimDarkMat));

      const ledMain = new THREE.Mesh(new THREE.BoxGeometry(tlW * 0.86, tlH * 0.46, 0.024), taillightMat);
      ledMain.position.set(0, sig === 'perodua_myvi' ? tlH * 0.15 : 0, -0.018);
      tlGroup.add(ledMain);

      if (sig === 'perodua_myvi') {
        // Clear reverse lamp strip underneath red upper lens
        const revStrip = new THREE.Mesh(new THREE.BoxGeometry(tlW * 0.78, tlH * 0.22, 0.022), chromeMat);
        revStrip.position.set(0, -tlH * 0.24, -0.018);
        tlGroup.add(revStrip);
      }

      const lens = new THREE.Mesh(new THREE.BoxGeometry(tlW * 1.02, tlH * 1.02, 0.012), lensCoverMat);
      lens.position.z = -0.026;
      tlGroup.add(lens);
      group.add(tlGroup);
    }
  }

  // Tall vertical faux corner vents on Perodua Myvi / BYD Seal rear bumper
  if (sig === 'perodua_myvi' || sig === 'ev_byd') {
    for (const side of [-1, 1]) {
      const rx = side * (rearRefW * 0.42);
      const rVent = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.15, 0.032), trimDarkMat);
      rVent.position.set(rx, diffY + 0.11, rearWallZ - rearBowAtX(rx) + 0.008);
      rVent.rotation.y = -side * 0.22;
      group.add(rVent);
    }
  }

  // 8. Pickup Open Cargo Bed + GR Sports Rollbar (Hilux 2.8 GR-S)
  if (sil.bed) {
    const bedLen = (sil.bed.zEnd - sil.bed.zStart) * v.length;
    const bedZ = ((sil.bed.zStart + sil.bed.zEnd) * 0.5) * v.length;
    const bedTopY = sillY + sil.bed.wallY * bodyHeight;

    const bedLiner = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.84, 0.045, bedLen * 0.92),
      matteWellMat
    );
    bedLiner.position.set(0, bedTopY + 0.018, bedZ);
    group.add(bedLiner);

    for (const side of [-1, 1]) {
      const railCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.065, 0.032, bedLen * 0.95),
        trimDarkMat
      );
      railCap.position.set(side * (outerBodyWidth * 0.44), bedTopY + 0.024, bedZ);
      group.add(railCap);
    }

    const barZ = sil.bed.zEnd * v.length - 0.08;
    const barTopY = sillY + sil.roofPeakY * bodyHeight - 0.03;
    const barH = Math.max(0.25, barTopY - bedTopY);
    const crossBar = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.8, 0.052, 0.055),
      trimDarkMat
    );
    crossBar.position.set(0, barTopY, barZ);
    group.add(crossBar);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.052, barH, 0.07), trimDarkMat);
      post.position.set(side * (outerBodyWidth * 0.37), bedTopY + barH * 0.5, barZ);
      group.add(post);

      const kickBrace = new THREE.Mesh(
        new THREE.BoxGeometry(0.046, barH * 1.16, 0.052),
        trimDarkMat
      );
      kickBrace.position.set(side * (outerBodyWidth * 0.37), bedTopY + barH * 0.48, barZ - 0.34);
      kickBrace.rotation.x = 0.62;
      group.add(kickBrace);
    }
  }

  // 9. Model-Accurate Spoilers & Wings (sleek flush center-notched sport lip on Proton S70 RS!)
  if (sig === 'proton_s70_rs') {
    for (const side of [-1, 1]) {
      const halfLip = new THREE.Mesh(new THREE.BoxGeometry(rearRefW * 0.34, 0.022, 0.095), trimDarkMat);
      halfLip.position.set(
        side * (rearRefW * 0.24),
        tailTopY + 0.014,
        rearWallZ - rearBowAtX(rearRefW * 0.24) + 0.065
      );
      halfLip.rotation.x = -0.14;
      group.add(halfLip);
    }
  } else if (v.spoiler === 'lip') {
    const lip = new THREE.Mesh(
      createCurvedBandGeometry(rearRefW * 0.86, 0.026, 0.095, -rearBow * 0.85, outerBodyWidth),
      trimDarkMat
    );
    lip.position.set(0, tailTopY + 0.016, rearWallZ + 0.065);
    lip.rotation.x = -0.14;
    group.add(lip);
  } else if (v.spoiler === 'roof') {
    const wingW = cabinBaseWidth * (1 - (isBoxy || car.bodyType === 'suv' || car.bodyType === 'mpv' ? 0.12 : 0.19)) * 0.96;
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(wingW, 0.036, 0.2),
      v.roofColor || sig === 'perodua_myvi' ? trimDarkMat : bodyMaterial
    );
    wing.position.set(0, roofRearYAbs + 0.034, roofRearZAbs - 0.06);
    wing.rotation.x = -0.1;
    group.add(wing);
  } else if (v.spoiler === 'gt') {
    const isHatch = car.bodyType === 'hatchback';
    const wingZ = isHatch ? roofRearZAbs - 0.08 : rearWallZ + 0.16;
    const baseWingY = isHatch ? roofRearYAbs + 0.02 : tailTopY + 0.02;
    const wingH = isHatch ? 0.13 : 0.22;

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.92, 0.03, 0.22),
      trimDarkMat
    );
    blade.position.set(0, baseWingY + wingH, wingZ);
    blade.rotation.x = -0.12;
    group.add(blade);

    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.26), accentMat);
      endplate.position.set(side * (outerBodyWidth * 0.46), baseWingY + wingH, wingZ);
      group.add(endplate);

      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.028, wingH, 0.1), trimDarkMat);
      upright.position.set(side * (outerBodyWidth * 0.22), baseWingY + wingH * 0.5, wingZ + 0.03);
      group.add(upright);
    }
  }

  // 10. Hollow-Bore Metallic Exhaust Tips
  const exhaustOffsets: number[] = v.tripleCenterExhaust
    ? [-0.105, 0, 0.105]
    : v.exhaustCount === 1
      ? [rearRefW * 0.29]
      : v.exhaustCount === 2
        ? [-rearRefW * 0.29, rearRefW * 0.29]
        : v.exhaustCount === 4
          ? [-rearRefW * 0.35, -rearRefW * 0.25, rearRefW * 0.25, rearRefW * 0.35]
          : [];

  if (exhaustOffsets.length > 0) {
    const outerPipeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.14, 16);
    outerPipeGeo.rotateX(Math.PI / 2);
    const innerBoreGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.146, 14);
    innerBoreGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < exhaustOffsets.length; i++) {
      const sc = v.tripleCenterExhaust && i === 1 ? 1.25 : 1;
      const tipGroup = new THREE.Group();
      tipGroup.position.set(
        exhaustOffsets[i],
        sillY + 0.055,
        rearWallZ - rearBowAtX(exhaustOffsets[i]) - 0.005
      );
      tipGroup.scale.set(sc, sc, 1);
      tipGroup.add(
        new THREE.Mesh(outerPipeGeo, chromeMat),
        new THREE.Mesh(innerBoreGeo, matteWellMat)
      );
      group.add(tipGroup);
    }
  }

  // 11. Boost / Rev Exhaust Flames, Diesel Smoke & EV Diffuser Arcs
  const flameOffsets =
    exhaustOffsets.length > 0 ? exhaustOffsets : [-rearRefW * 0.26, rearRefW * 0.26];
  const flameGroups: THREE.Group[] = [];
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: car.powertrain === 'ev' ? 0x06b6d4 : 0xff6a00,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: car.powertrain === 'ev' ? 0xe0f2fe : 0x38bdf8,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerConeGeo = new THREE.ConeGeometry(0.075, 0.64, 10);
  outerConeGeo.rotateX(-Math.PI / 2);
  outerConeGeo.translate(0, 0, -0.32);
  const innerConeGeo = new THREE.ConeGeometry(0.042, 0.38, 8);
  innerConeGeo.rotateX(-Math.PI / 2);
  innerConeGeo.translate(0, 0, -0.19);

  for (const ox of flameOffsets) {
    const fg = new THREE.Group();
    fg.position.set(ox, sillY + 0.055, rearWallZ - rearBowAtX(ox) - 0.08);
    fg.add(new THREE.Mesh(outerConeGeo, flameOuterMat), new THREE.Mesh(innerConeGeo, flameInnerMat));
    fg.visible = false;
    group.add(fg);
    flameGroups.push(fg);
  }

  const smokeMeshes: THREE.Mesh[] = [];
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x111827,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  if (car.powertrain === 'diesel') {
    const smokeGeo = new THREE.SphereGeometry(0.14, 10, 8);
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(smokeGeo, smokeMat);
      s.position.set(flameOffsets[0], sillY + 0.1, rearWallZ - 0.32);
      s.visible = false;
      group.add(s);
      smokeMeshes.push(s);
    }
  }

  const evGlowMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  let evGlowPlane: THREE.Mesh | null = null;
  if (car.powertrain === 'ev') {
    evGlowPlane = new THREE.Mesh(new THREE.PlaneGeometry(v.width * 0.78, 0.68), evGlowMat);
    evGlowPlane.rotation.x = -Math.PI / 2;
    evGlowPlane.position.set(0, 0.025, rearWallZ - 0.16);
    group.add(evGlowPlane);
  }

  // 12. Recessed Malaysian License Plates seated cleanly at the bowed nose/tail center
  let plateTex = createPlateTexture(plateText);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateGeo = new THREE.PlaneGeometry(0.48, 0.118);
  const plateFrameGeo = new THREE.BoxGeometry(0.505, 0.135, 0.02);

  const frontPlateZ = frontWallZ + frontBow + (sig === 'toyota_hilux_grs' ? 0.032 : 0.022);
  const frontPlateY = sig === 'toyota_hilux_grs' ? sillY + 0.145 : sillY + 0.135;
  const frontPlateFrame = new THREE.Mesh(plateFrameGeo, trimDarkMat);
  frontPlateFrame.position.set(0, frontPlateY, frontPlateZ);
  group.add(frontPlateFrame);
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, frontPlateY, frontPlateZ + 0.012);
  group.add(frontPlate);

  const rearPlateY = diffY + diffH * 0.5 + 0.11;
  const rearPlateZ = rearWallZ - rearBow - 0.024;
  const rearPlateFrame = new THREE.Mesh(plateFrameGeo, trimDarkMat);
  rearPlateFrame.position.set(0, rearPlateY, rearPlateZ);
  group.add(rearPlateFrame);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, rearPlateY, rearPlateZ - 0.012);
  rearPlate.rotation.y = Math.PI;
  group.add(rearPlate);

  // 13. Flush 3D Alloy Wheels + Wheel-Well Liners + Sculpted Fender Flare Arches
  const wheels: THREE.Object3D[] = [];
  const halfTrack = outerBodyWidth * 0.5 - v.wheelWidth * 0.45;
  const wheelStyle: WheelStyle =
    v.wheelStyle ?? (car.powertrain === 'ev' ? 'ev_turbine' : 'five_spoke');
  const darkRim =
    sig === 'honda_type_r' ||
    sig === 'toyota_gr' ||
    sig === 'proton_r3_wira' ||
    sig === 'toyota_hilux_grs' ||
    sig === 'ev_ioniq_5n';

  const flareArcSpan = Math.PI + 2 * archAlphaRad;
  const flareTube = sig === 'toyota_hilux_grs' ? 0.044 : v.widebody ? 0.032 : 0.019;
  const flareGeo = new THREE.TorusGeometry(
    visualArchR + flareTube * 0.25,
    flareTube,
    8,
    24,
    flareArcSpan
  );
  flareGeo.rotateZ(-archAlphaRad);
  flareGeo.rotateY(Math.PI / 2);

  const linerGeo = new THREE.CylinderGeometry(
    visualArchR * 0.985,
    visualArchR * 0.985,
    v.wheelWidth * 1.18,
    20,
    1,
    true,
    -archAlphaRad,
    flareArcSpan
  );
  linerGeo.rotateZ(Math.PI / 2);

  const innerDrumGeo = new THREE.CircleGeometry(
    visualArchR * 0.98,
    20,
    -archAlphaRad,
    flareArcSpan
  );
  innerDrumGeo.rotateY(Math.PI / 2);

  const isCladArch =
    sig === 'toyota_hilux_grs' ||
    car.bodyType === 'suv' ||
    sig === 'ev_ioniq_5n';
  const flareMat = isCladArch ? trimDarkMat : bodyMaterial;

  const wheelPositions: Array<[number, number, boolean]> = [
    [-halfTrack, frontAxleZ, true],
    [halfTrack, frontAxleZ, false],
    [-halfTrack, rearAxleZ, true],
    [halfTrack, rearAxleZ, false],
  ];

  for (const [wx, wz, mirrorLeft] of wheelPositions) {
    const sideSign = mirrorLeft ? -1 : 1;

    const liner = new THREE.Mesh(linerGeo, matteWellMat);
    liner.position.set(wx * 0.95, v.wheelRadius, wz);
    group.add(liner);

    const innerWall = new THREE.Mesh(innerDrumGeo, matteWellMat);
    innerWall.position.set(sideSign * (Math.abs(wx) - v.wheelWidth * 0.56), v.wheelRadius, wz);
    group.add(innerWall);

    const flare = new THREE.Mesh(flareGeo, flareMat);
    flare.position.set(sideSign * (outerBodyWidth * 0.5 - 0.004), v.wheelRadius, wz);
    group.add(flare);

    const { root, spinGroup } = createDetailedWheel(
      v.wheelRadius,
      v.wheelWidth,
      wheelStyle,
      v.caliperColor,
      darkRim
    );
    root.position.set(wx, v.wheelRadius, wz);
    if (mirrorLeft) root.rotation.y = Math.PI;
    group.add(root);
    wheels.push(spinGroup);
  }

  return {
    group,
    wheels,
    bodyMaterial,
    setPaint(hex: string) {
      bodyMaterial.color.set(hex);
      cavityTex.setPaintTint(hex);
    },
    setPlate(newPlate: string) {
      const nextTex = createPlateTexture(newPlate);
      plateMat.map = nextTex;
      plateMat.needsUpdate = true;
      plateTex.dispose();
      plateTex = nextTex;
    },
    setBraking(braking: boolean) {
      taillightMat.emissiveIntensity = braking ? 5.0 : 2.1;
      rearBarMat.emissiveIntensity = braking ? 2.4 : 0.85;
    },
    setRevVisuals(
      rpmNorm,
      throttle,
      boostBar,
      flameIntensity,
      evActiveExhaust = false,
      boosting = false
    ) {
      const activeBoostFlame = boosting ? Math.max(flameIntensity, 0.92) : flameIntensity;
      const shakeAmp = Math.max(0, throttle * rpmNorm * 0.005 + activeBoostFlame * 0.009);
      const t = performance.now() * 0.06;
      group.position.y = Math.sin(t * 2.1) * shakeAmp;
      group.rotation.z =
        Math.sin(t * 1.3) * shakeAmp * 0.85 - throttle * (car.powertrain === 'ev' ? 0.004 : 0.015);

      const showFlames =
        activeBoostFlame > 0.05 && (car.powertrain !== 'ev' || evActiveExhaust || boosting);
      for (let i = 0; i < flameGroups.length; i++) {
        const fg = flameGroups[i];
        fg.visible = showFlames;
        if (showFlames) {
          const flicker = 0.72 + Math.abs(Math.sin(t * 3.1 + i * 2.2)) * 0.58;
          const s =
            activeBoostFlame * flicker * (boosting ? 1.4 : 0.78 + Math.min(0.8, boostBar * 0.35));
          fg.scale.set(0.9 + s * 0.28, 0.9 + s * 0.28, s);
        }
      }
      if (showFlames) {
        flameOuterMat.opacity = Math.min(0.96, activeBoostFlame * 0.96);
        flameInnerMat.opacity = Math.min(1, activeBoostFlame * 1.05);
      }

      if (smokeMeshes.length > 0) {
        const smokeStrength = Math.max(0, throttle * (0.25 + boostBar * 0.55) * rpmNorm);
        smokeMat.opacity = Math.min(0.65, smokeStrength * 0.75);
        for (let i = 0; i < smokeMeshes.length; i++) {
          const sm = smokeMeshes[i];
          sm.visible = smokeStrength > 0.08;
          if (sm.visible) {
            const drift = (performance.now() * 0.002 + i * 0.33) % 1;
            sm.position.z = rearWallZ - 0.2 - drift * 1.35;
            sm.position.y = sillY + 0.12 + drift * 0.42;
            const sc = 0.65 + drift * 1.6;
            sm.scale.set(sc, sc, sc);
          }
        }
      }

      if (evGlowPlane) {
        evGlowMat.opacity = Math.min(
          0.95,
          throttle * rpmNorm * 0.65 + activeBoostFlame * 0.45 + (boosting ? 0.55 : 0)
        );
      }
    },
    dispose() {
      cavityTex.dispose();
      disposeObject3D(group);
    },
  };
}
