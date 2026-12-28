import * as THREE from 'three';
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
 * Normalized side-profile control coordinates (z in [-0.5..+0.5], y in [0..1] of bodyHeight above baseY).
 * +Z is FRONT of car; -Z is REAR of car.
 */
interface BodySilhouetteSpec {
  // Upper body contour going RIGHT-TO-LEFT from front lower dam -> nose -> hood -> cowl -> rear deck -> rear bumper bottom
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
          [0.47, 0.04],
          [0.495, 0.16],
          [0.485, 0.36],
          [0.45, 0.43],
          [0.24, 0.49],
          [-0.43, 0.52],
          [-0.485, 0.48],
          [-0.495, 0.2],
          [-0.475, 0.04],
        ],
        cowlZ: 0.23,
        cowlY: 0.48,
        roofFrontZ: 0.1,
        roofPeakZ: -0.14,
        roofPeakY: 0.96,
        roofRearZ: -0.4,
        roofRearY: 0.94,
        backlightBaseZ: -0.46,
        backlightBaseY: 0.51,
        noseTipZ: 0.49,
        noseTipY: 0.34,
        hoodMidZ: 0.35,
        hoodMidY: 0.46,
        tailTopZ: -0.48,
        tailTopY: 0.48,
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
          [0.465, 0.04],
          [0.495, 0.19],
          [0.485, 0.42],
          [0.44, 0.49],
          [0.21, 0.55],
          [-0.43, 0.59],
          [-0.485, 0.54],
          [-0.496, 0.24],
          [-0.472, 0.05],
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
          [0.468, 0.04],
          [0.495, 0.18],
          [0.48, 0.39],
          [0.42, 0.45],
          [0.27, 0.51],
          [-0.44, 0.56],
          [-0.488, 0.52],
          [-0.496, 0.23],
          [-0.474, 0.04],
        ],
        cowlZ: 0.26,
        cowlY: 0.5,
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
        hoodMidY: 0.47,
        tailTopZ: -0.485,
        tailTopY: 0.52,
        rearFaceZ: -0.494,
      };

    case 'pickup':
      return {
        upperContour: [
          [0.462, 0.05],
          [0.495, 0.22],
          [0.486, 0.47],
          [0.44, 0.52],
          [0.21, 0.55],
          [-0.15, 0.56],
          [-0.475, 0.55],
          [-0.495, 0.26],
          [-0.475, 0.06],
        ],
        cowlZ: 0.2,
        cowlY: 0.54,
        roofFrontZ: 0.07,
        roofPeakZ: -0.03,
        roofPeakY: 0.96,
        roofRearZ: -0.135,
        roofRearY: 0.95,
        backlightBaseZ: -0.155,
        backlightBaseY: 0.55,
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
          wallY: 0.55,
        },
      };

    case 'sedan':
    default:
      // Sleek modern fastback-sedan proportions (Proton S70 / Honda Civic FE / Almera VLT / BYD Seal / Model 3)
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

/**
 * Builds the lower sculpted car body WITH genuine concentric wheel-arch cutouts
 * at frontAxleZ and rearAxleZ so the painted body NEVER clips or swallows the tires.
 * Also compensates coreDepth for bevelThickness so the outer body width is exact.
 */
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
  } = params;

  // Compensate for ExtrudeGeometry bevel expansion:
  // Outer bottom sill expands downward by bevelSize; concave arch shrinks inward by bevelSize.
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

  // Start at rear bumper bottom corner
  const rearStart = sil.upperContour[sil.upperContour.length - 1];
  const rearBottomZ = Math.min(rearStart[0] * length, rearAxleZ - shapeArchR * Math.cos(alpha) - 0.04);
  shape.moveTo(rearBottomZ, shapeSillY);

  // 1. Trace Rear Wheel-Arch Cutout (concentric around rearAxleZ, wheelRadius)
  const archSegments = 18;
  for (let i = 0; i <= archSegments; i++) {
    const t = i / archSegments;
    const ang = Math.PI + alpha - t * (Math.PI + 2 * alpha);
    const az = rearAxleZ + shapeArchR * Math.cos(ang);
    const ay = wheelRadius + shapeArchR * Math.sin(ang);
    shape.lineTo(az, ay);
  }

  // 2. Center Rocker Sill -> Front Wheel-Arch Cutout (concentric around frontAxleZ, wheelRadius)
  for (let i = 0; i <= archSegments; i++) {
    const t = i / archSegments;
    const ang = Math.PI + alpha - t * (Math.PI + 2 * alpha);
    const az = frontAxleZ + shapeArchR * Math.cos(ang);
    const ay = wheelRadius + shapeArchR * Math.sin(ang);
    shape.lineTo(az, ay);
  }

  // 3. Front lower chin -> smooth quadratic spline over nose, sloping hood, beltline, trunk & rear bumper
  const upperWorld = sil.upperContour.map(
    ([nz, ny]) => [nz * length, sillY + ny * bodyHeight] as const
  );
  const frontBottomZ = Math.max(upperWorld[0][0], frontAxleZ + shapeArchR * Math.cos(alpha) + 0.04);
  shape.lineTo(frontBottomZ, shapeSillY);

  const roundness = 0.24;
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
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -coreDepth * 0.5);
  geometry.rotateY(-Math.PI / 2);
  geometry.computeVertexNormals();

  return { geometry, archAlphaRad: alpha, visualArchR };
}

/**
 * Builds the dark reflective glass greenhouse + flush curved roof & A/C-pillar frame
 * (zero floating roof slab!).
 */
function buildFramedGreenhouse(params: {
  sil: BodySilhouetteSpec;
  length: number;
  bodyHeight: number;
  sillY: number;
  cabinOuterWidth: number;
  glassMat: THREE.Material;
  roofMat: THREE.Material;
  pillarMat: THREE.Material;
  trimDarkMat: THREE.Material;
  beltTrimMat: THREE.Material;
  floatingRoofC: boolean;
}): THREE.Group {
  const {
    sil,
    length,
    bodyHeight,
    sillY,
    cabinOuterWidth,
    glassMat,
    roofMat,
    pillarMat,
    trimDarkMat,
    beltTrimMat,
    floatingRoofC,
  } = params;

  const cabinGroup = new THREE.Group();
  const toY = (ny: number) => sillY + ny * bodyHeight;
  const toZ = (nz: number) => nz * length;

  // 1. Dark Tinted Reflective Glass Core (sits slightly recessed inside the A/C pillar rails)
  const glassShape = new THREE.Shape();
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

  glassShape.moveTo(blZ, blY);
  glassShape.lineTo(cowlZ, cowlY);
  // Smooth raked front windshield
  glassShape.quadraticCurveTo((cowlZ + rfZ) * 0.5 + 0.04, (cowlY + rfY) * 0.5 + 0.02, rfZ, rfY);
  // Gently crowned curved roofline
  glassShape.quadraticCurveTo(rpZ, rpY + 0.018, rrZ, rrY);
  // Smooth fastback / rear window slope
  glassShape.quadraticCurveTo((rrZ + blZ) * 0.5 - 0.03, (rrY + blY) * 0.5 + 0.02, blZ, blY);
  glassShape.closePath();

  const glassBevel = 0.02;
  const glassWidth = cabinOuterWidth - 0.024;
  const glassDepth = Math.max(0.3, glassWidth - 2 * glassBevel);
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: glassDepth,
    bevelEnabled: true,
    bevelSize: glassBevel,
    bevelThickness: glassBevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
  glassGeo.translate(0, 0, -glassDepth * 0.5);
  glassGeo.rotateY(-Math.PI / 2);
  glassGeo.computeVertexNormals();
  cabinGroup.add(new THREE.Mesh(glassGeo, glassMat));

  // 2. Flush Curved Roof Skin (follows the EXACT crowned roof spline between front & rear headers — NO flat slab!)
  const roofThickness = 0.024;
  const roofBand = new THREE.Shape();
  roofBand.moveTo(rrZ + 0.02, rrY + 0.004);
  roofBand.quadraticCurveTo(rpZ, rpY + 0.024, rfZ - 0.02, rfY + 0.004);
  roofBand.lineTo(rfZ - 0.03, rfY - roofThickness);
  roofBand.quadraticCurveTo(rpZ, rpY + 0.024 - roofThickness, rrZ + 0.03, rrY - roofThickness);
  roofBand.closePath();

  const roofWidth = cabinOuterWidth - 0.07;
  const roofGeo = new THREE.ExtrudeGeometry(roofBand, {
    depth: roofWidth,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.014,
    bevelSegments: 2,
    curveSegments: 14,
  });
  roofGeo.translate(0, 0, -roofWidth * 0.5);
  roofGeo.rotateY(-Math.PI / 2);
  roofGeo.computeVertexNormals();
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.castShadow = true;
  cabinGroup.add(roofMesh);

  // 3. True Left & Right Framed A-Pillar -> Curved Roof Rail -> C-Pillar Arches
  const railThickness = 0.044;
  const archShape = new THREE.Shape();
  archShape.moveTo(blZ - 0.02, blY + 0.01);
  archShape.quadraticCurveTo(
    (rrZ + blZ) * 0.5 - 0.03,
    (rrY + blY) * 0.5 + 0.025,
    rrZ,
    rrY + 0.008
  );
  archShape.quadraticCurveTo(rpZ, rpY + 0.026, rfZ, rfY + 0.008);
  archShape.quadraticCurveTo(
    (cowlZ + rfZ) * 0.5 + 0.04,
    (cowlY + rfY) * 0.5 + 0.025,
    cowlZ + 0.02,
    cowlY + 0.01
  );
  archShape.lineTo(cowlZ - 0.055, cowlY + 0.01);
  archShape.quadraticCurveTo(
    (cowlZ + rfZ) * 0.5 + 0.01,
    (cowlY + rfY) * 0.5 - 0.01,
    rfZ - 0.02,
    rfY - railThickness
  );
  archShape.quadraticCurveTo(rpZ, rpY + 0.022 - railThickness, rrZ + 0.02, rrY - railThickness);
  archShape.quadraticCurveTo(
    (rrZ + blZ) * 0.5 + 0.01,
    (rrY + blY) * 0.5 - 0.01,
    blZ + 0.075,
    blY + 0.01
  );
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
  railGeo.computeVertexNormals();

  const railX = cabinOuterWidth * 0.5 - 0.014;
  const bPillarZ = rfZ * 0.42 + rrZ * 0.58;
  const bPillarBottomY = (cowlY + blY) * 0.5 + 0.02;
  const bPillarTopY = rpY - 0.01;
  const bPillarH = Math.max(0.18, bPillarTopY - bPillarBottomY);

  const beltLen = Math.max(0.4, cowlZ - blZ - 0.04);
  const beltCenterZ = (cowlZ + blZ) * 0.5;
  const beltCenterY = (cowlY + blY) * 0.5 + 0.028;
  const beltTilt = Math.atan2(blY - cowlY, cowlZ - blZ);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, pillarMat);
    rail.position.x = side * railX;
    rail.castShadow = true;
    cabinGroup.add(rail);

    // Gloss-black recessed B-Pillar divider between front & rear doors
    const bPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, bPillarH, 0.085),
      trimDarkMat
    );
    bPillar.position.set(side * (railX - 0.004), bPillarBottomY + bPillarH * 0.5, bPillarZ);
    cabinGroup.add(bPillar);

    // Crisp Window Beltline Trim (chrome or gloss-black sport delete)
    const beltStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.018, beltLen),
      beltTrimMat
    );
    beltStrip.position.set(side * (railX + 0.01), beltCenterY, beltCenterZ);
    beltStrip.rotation.x = beltTilt;
    cabinGroup.add(beltStrip);

    // Nissan Almera / Sport floating-roof black C-pillar accent
    if (floatingRoofC) {
      const cInsert = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, 0.075, 0.24),
        trimDarkMat
      );
      cInsert.position.set(
        side * (railX + 0.003),
        (rrY + blY) * 0.5 + 0.02,
        (rrZ + blZ) * 0.5
      );
      cInsert.rotation.x = 0.48;
      cabinGroup.add(cInsert);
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

  // 1. Rounded-sidewall tire
  const tire = new THREE.Mesh(createRoundedTireGeometry(radius, width), tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  // 2. Deep-dish dark inner alloy barrel (hollow ring so brake disc & red caliper shine through!)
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

  // Rear inner backing plate deep inboard so you don't see sky through the wheel
  const backPlateGeo = new THREE.CircleGeometry(rimRadius * 0.96, 24);
  backPlateGeo.rotateY(Math.PI / 2);
  const backPlate = new THREE.Mesh(backPlateGeo, barrelMat);
  backPlate.position.x = -width * 0.26;
  spinGroup.add(backPlate);

  // 3. Outer machined alloy rim flange ring
  const lipGeo = new THREE.TorusGeometry(rimRadius * 0.97, radius * 0.038, 12, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, darkRim ? machinedLipMat : rimMat);
  lip.position.x = width * 0.45;
  spinGroup.add(lip);

  // 4. Crisp 3D Alloy Spokes (Twin 5-spoke / Y-spoke / EV Turbine / GR 6-spoke / Classic 4-spoke)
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
    // Sleek Twin-5-Spoke Sport Alloy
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

  // 5. Center Hub Boss + Accent Center Cap + 5 Chrome Lug Nuts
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

  // 6. Ventilated Metallic Brake Disc Rotor (visible right behind spokes!)
  const discGeo = new THREE.CylinderGeometry(rimRadius * 0.78, rimRadius * 0.78, 0.032, 24);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = width * 0.24;
  spinGroup.add(disc);

  // 7. STATIONARY Painted Brake Caliper mounted on root (stays fixed as wheel spins!)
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

  // Exact outer body & cabin tumblehome widths
  const outerBodyWidth = v.width - 0.036;
  const cabinOuterWidth = outerBodyWidth * (car.bodyType === 'suv' || car.bodyType === 'mpv' ? 0.85 : 0.82);
  const bevelSize = 0.022;
  const bevelThickness = 0.032;

  const frontAxleZ = v.wheelbase * 0.5;
  const rearAxleZ = -v.wheelbase * 0.5;

  // Recessed grille / intake / intercooler textures (zero painted stickers!)
  const cavityTex = createCarFasciaTextures(car, paintHex);

  // Real Automotive Clearcoat Metallic Paint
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
    emissiveIntensity: 2.6,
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

  const lensCoverMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.08,
    transparent: true,
    opacity: 0.26,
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

  // 2. Sculpted Lower Body Shell WITH True Concentric Wheel-Arch Cutouts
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
  });
  const lowerMesh = new THREE.Mesh(lowerGeo, bodyMaterial);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  group.add(lowerMesh);

  // Dark underbody chassis floor pan between axles (prevents seeing floor underneath through gaps)
  const chassisPanLen = Math.max(0.4, (frontAxleZ - rearAxleZ) - visualArchR * 1.9);
  const chassisPan = new THREE.Mesh(
    new THREE.BoxGeometry(outerBodyWidth * 0.88, 0.045, chassisPanLen),
    matteWellMat
  );
  chassisPan.position.set(0, sillY + 0.025, 0);
  group.add(chassisPan);

  // 3. Sculpted Dark Cabin Interior (Dashboard, Steering Wheel, Bucket Seats & Headrests)
  const interiorBaseY = sillY + sil.cowlY * bodyHeight;
  const dashZ = sil.roofFrontZ * v.length + 0.14;
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(cabinOuterWidth * 0.82, 0.22, 0.34),
    interiorMat
  );
  dash.position.set(0, interiorBaseY + 0.02, dashZ);
  group.add(dash);

  // Malaysian Right-Hand Drive (RHD -> driver sits on car's right side, -X when facing +Z!)
  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.105, 0.017, 7, 14),
    trimDarkMat
  );
  steeringWheel.position.set(-cabinOuterWidth * 0.22, interiorBaseY + 0.14, dashZ - 0.16);
  steeringWheel.rotation.x = 0.38;
  group.add(steeringWheel);

  for (const side of [-1, 1]) {
    const seatBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.34, 0.095),
      interiorMat
    );
    seatBack.position.set(side * cabinOuterWidth * 0.22, interiorBaseY + 0.1, dashZ - 0.54);
    seatBack.rotation.x = -0.22;
    group.add(seatBack);

    const headrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.105, 0.075),
      interiorMat
    );
    headrest.position.set(side * cabinOuterWidth * 0.22, interiorBaseY + 0.31, dashZ - 0.59);
    group.add(headrest);
  }

  // 4. Framed Greenhouse + Seamless Flush Curved Roof (ZERO floating roof slab!)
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
    length: v.length,
    bodyHeight,
    sillY,
    cabinOuterWidth,
    glassMat,
    roofMat,
    pillarMat,
    trimDarkMat,
    beltTrimMat,
    floatingRoofC: Boolean(v.floatingRoofC),
  });
  group.add(cabinGroup);

  // Sleek Roof Shark-Fin Antenna mounted flush on rear roof crown
  const roofRearZAbs = sil.roofRearZ * v.length;
  const roofRearYAbs = sillY + sil.roofRearY * bodyHeight;
  const finGeo = new THREE.ConeGeometry(0.028, 0.095, 4);
  finGeo.scale(0.62, 1, 2.3);
  const fin = new THREE.Mesh(finGeo, trimDarkMat);
  fin.position.set(0, roofRearYAbs + 0.042, roofRearZAbs + 0.14);
  group.add(fin);

  // 5. Real 3D Side Body Details (NO flat door sticker!)
  // Rocker Side Skirts strictly fitted BETWEEN front and rear wheel arches
  const archHalfChord = visualArchR * Math.cos(archAlphaRad);
  const skirtZStart = rearAxleZ + archHalfChord + 0.03;
  const skirtZEnd = frontAxleZ - archHalfChord - 0.03;
  const skirtLen = Math.max(0.35, skirtZEnd - skirtZStart);
  const skirtMidZ = (skirtZStart + skirtZEnd) * 0.5;
  const sideFaceX = outerBodyWidth * 0.5;

  for (const side of [-1, 1]) {
    // Sculpted gloss-black lower rocker skirt
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(v.bodykit ? 0.048 : 0.028, 0.052, skirtLen),
      trimDarkMat
    );
    skirt.position.set(side * (sideFaceX - 0.004), sillY + 0.032, skirtMidZ);
    group.add(skirt);

    if (v.bodykit) {
      const skirtAccent = new THREE.Mesh(
        new THREE.BoxGeometry(0.054, 0.012, skirtLen * 0.96),
        accentMat
      );
      skirtAccent.position.set(side * sideFaceX, sillY + 0.014, skirtMidZ);
      group.add(skirtAccent);
    }

    // Subtle 3D sculpted lower-door character blade (body-colored, catches real reflections!)
    const doorCrease = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.034, skirtLen * 0.86),
      bodyMaterial
    );
    doorCrease.position.set(side * (sideFaceX + 0.002), sillY + bodyHeight * 0.19, skirtMidZ);
    group.add(doorCrease);

    // Real 3D Door Handles (front & rear doors)
    const handleMat = car.powertrain === 'ev' ? chromeMat : bodyMaterial;
    const handlePositions =
      car.bodyType === 'kei' ? [skirtMidZ - 0.05] : [skirtMidZ + skirtLen * 0.18, skirtMidZ - skirtLen * 0.24];
    for (const hz of handlePositions) {
      const recess = new THREE.Mesh(
        new THREE.BoxGeometry(0.01, 0.032, 0.13),
        trimDarkMat
      );
      recess.position.set(side * (sideFaceX + 0.001), sillY + bodyHeight * 0.37, hz);
      group.add(recess);

      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(car.powertrain === 'ev' ? 0.014 : 0.024, 0.02, 0.12),
        handleMat
      );
      bar.position.set(side * (sideFaceX + (car.powertrain === 'ev' ? 0.004 : 0.01)), sillY + bodyHeight * 0.37, hz);
      group.add(bar);
    }

    // Aerodynamic Wing Mirrors mounted cleanly at the front window A-pillar corner triangle
    const mirrorZ = (sil.cowlZ * 0.72 + sil.roofFrontZ * 0.28) * v.length;
    const mirrorY = interiorBaseY + 0.035;
    const stalkSpan = outerBodyWidth * 0.5 - cabinOuterWidth * 0.5 + 0.07;
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(stalkSpan, 0.024, 0.055), trimDarkMat);
    stalk.position.set(
      side * (cabinOuterWidth * 0.5 + stalkSpan * 0.42),
      mirrorY - 0.008,
      mirrorZ
    );
    stalk.rotation.z = side * 0.16;
    group.add(stalk);

    const mirrorCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.135, 0.072, 0.145),
      v.roofColor ? trimDarkMat : bodyMaterial
    );
    mirrorCap.position.set(side * (outerBodyWidth * 0.5 + 0.048), mirrorY + 0.018, mirrorZ - 0.02);
    mirrorCap.rotation.y = side * 0.2;
    group.add(mirrorCap);

    // Thin LED mirror turn-signal strip
    const turnStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.088, 0.01, 0.014),
      drlMat
    );
    turnStrip.position.set(side * (outerBodyWidth * 0.5 + 0.06), mirrorY + 0.018, mirrorZ + 0.048);
    turnStrip.rotation.y = side * 0.2;
    group.add(turnStrip);
  }

  // 6. Sloping Sculpted Hood Power-Dome / Twin Crease Lines + Optional Hood Scoop
  const hoodMidZAbs = sil.hoodMidZ * v.length;
  const hoodMidYAbs = sillY + sil.hoodMidY * bodyHeight;
  const hoodLen = Math.max(0.45, (sil.noseTipZ - sil.cowlZ) * v.length * 0.76);
  const hoodSlopeAngle = Math.atan2(
    (sil.cowlY - sil.noseTipY) * bodyHeight,
    (sil.noseTipZ - sil.cowlZ) * v.length
  );

  for (const side of [-1, 1]) {
    const crease = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.016, hoodLen),
      bodyMaterial
    );
    crease.position.set(side * (outerBodyWidth * 0.24), hoodMidYAbs + 0.012, hoodMidZAbs);
    crease.rotation.x = hoodSlopeAngle;
    group.add(crease);
  }

  if (v.hoodScoop) {
    const scoop = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.26, 0.052, 0.3),
      trimDarkMat
    );
    scoop.position.set(0, hoodMidYAbs + 0.032, hoodMidZAbs + 0.04);
    scoop.rotation.x = hoodSlopeAngle * 0.85;
    group.add(scoop);
  }

  // 7. True 3D Front Fascia: Recessed Grille, Model Trim, Angled 3D LED Headlights & Aero Intakes
  const frontNoseZ = sil.noseTipZ * v.length + bevelSize * 0.28;
  const noseCenterY = sillY + sil.noseTipY * bodyHeight;

  // Integrated flush front chin splitter (fused cleanly with lower front bumper, zero air gap!)
  const splitterZ = sil.upperContour[0][0] * v.length + 0.02;
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(outerBodyWidth * 0.96, 0.048, 0.24),
    trimDarkMat
  );
  splitter.position.set(0, sillY + 0.018, splitterZ);
  group.add(splitter);

  if (v.bodykit || sig === 'ev_ioniq_5n') {
    const lipMat =
      sig === 'ev_ioniq_5n'
        ? new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25 })
        : accentMat;
    const chinAccent = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.94, 0.013, 0.045),
      lipMat
    );
    chinAccent.position.set(0, sillY + 0.012, splitterZ + 0.095);
    group.add(chinAccent);
  }

  const grilleMat = new THREE.MeshStandardMaterial({
    map: cavityTex.grilleTex,
    roughness: 0.55,
    metalness: 0.35,
  });
  const intakeMat = new THREE.MeshStandardMaterial({
    map: cavityTex.intakeTex,
    roughness: 0.6,
    metalness: 0.25,
  });

  if (car.powertrain !== 'ev') {
    // Upper Main 3D Recessed Grille Cavity (Proton Infinite Weave / Hilux Heritage / Sport Honeycomb)
    const isLargeGrille =
      sig === 'toyota_hilux_grs' || sig === 'chery_jaecoo' || sig === 'mazda_kodo';
    const isSlimSlot = sig === 'honda_civic_city' || sig === 'vw_gti' || sig === 'perodua_kancil';
    const grilleW = outerBodyWidth * (isLargeGrille ? 0.56 : 0.48);
    const grilleH = bodyHeight * (isLargeGrille ? 0.22 : isSlimSlot ? 0.085 : 0.145);
    const grilleY = noseCenterY + (isLargeGrille ? -0.02 : 0.02);

    // Dark recessed grille surround box + textured mesh insert
    const grilleSurround = new THREE.Mesh(
      new THREE.BoxGeometry(grilleW + 0.03, grilleH + 0.026, 0.052),
      trimDarkMat
    );
    grilleSurround.position.set(0, grilleY, frontNoseZ + 0.002);
    group.add(grilleSurround);

    const grilleInsert = new THREE.Mesh(
      new THREE.PlaneGeometry(grilleW, grilleH),
      grilleMat
    );
    grilleInsert.position.set(0, grilleY, frontNoseZ + 0.029);
    group.add(grilleInsert);

    // Model-Specific 3D Grille Trim Signatures
    if (
      sig === 'proton_s70_na' ||
      sig === 'proton_s70_rs' ||
      sig === 'proton_x50' ||
      sig === 'proton_x70' ||
      sig === 'proton_saga' ||
      sig === 'proton_classic'
    ) {
      // Iconic 3D Proton Ethereal Bow underline hugging the lower grille edge seamlessly
      const bowMat = sig === 'proton_s70_rs' || sig === 'proton_x50' ? accentMat : chromeMat;
      const bowCenter = new THREE.Mesh(
        new THREE.BoxGeometry(grilleW + 0.024, 0.018, 0.03),
        bowMat
      );
      bowCenter.position.set(0, grilleY - grilleH * 0.5 - 0.006, frontNoseZ + 0.024);
      group.add(bowCenter);
    } else if (sig === 'nissan_almera') {
      // 3D Chrome V-Motion Chevron Bars
      for (const side of [-1, 1]) {
        const vArm = new THREE.Mesh(
          new THREE.BoxGeometry(0.026, grilleH * 1.15, 0.028),
          chromeMat
        );
        vArm.position.set(side * (grilleW * 0.42), grilleY - 0.01, frontNoseZ + 0.018);
        vArm.rotation.z = side * 0.36;
        group.add(vArm);
      }
      const vBase = new THREE.Mesh(
        new THREE.BoxGeometry(grilleW * 0.62, 0.022, 0.028),
        chromeMat
      );
      vBase.position.set(0, grilleY - grilleH * 0.54, frontNoseZ + 0.018);
      group.add(vBase);
    } else if (sig === 'vw_gti') {
      const gtiStripe = new THREE.Mesh(
        new THREE.BoxGeometry(outerBodyWidth * 0.88, 0.014, 0.025),
        accentMat
      );
      gtiStripe.position.set(0, grilleY - grilleH * 0.4, frontNoseZ + 0.016);
      group.add(gtiStripe);
    }

    // Lower Bumper Air Dam + Exposed Intercooler on Tuner / Turbo Cars
    const damW = outerBodyWidth * (sig === 'toyota_gr' || sig === 'honda_type_r' ? 0.68 : 0.54);
    const damH = bodyHeight * (sig === 'toyota_gr' ? 0.16 : 0.115);
    const damY = sillY + damH * 0.55 + 0.035;

    const lowerDam = new THREE.Mesh(
      new THREE.BoxGeometry(damW, damH, 0.045),
      trimDarkMat
    );
    lowerDam.position.set(0, damY, frontNoseZ - 0.022);
    group.add(lowerDam);

    if (sig === 'perodua_kancil' || sig === 'proton_r3_wira') {
      const icMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(damW * 0.82, damH * 0.82),
        new THREE.MeshStandardMaterial({
          map: cavityTex.intercoolerTex,
          metalness: 0.75,
          roughness: 0.3,
        })
      );
      icMesh.position.set(0, damY, frontNoseZ + 0.003);
      group.add(icMesh);
    } else {
      const damMesh = new THREE.Mesh(new THREE.PlaneGeometry(damW * 0.94, damH * 0.88), intakeMat);
      damMesh.position.set(0, damY, frontNoseZ + 0.003);
      group.add(damMesh);
    }
  } else {
    // EV Sealed Aero Nose: sleek lower active-aero cooling slot ONLY (no fake radiator grille!)
    const slotW = outerBodyWidth * 0.48;
    const slotH = bodyHeight * 0.075;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(slotW, slotH, 0.04), trimDarkMat);
    slot.position.set(0, sillY + slotH * 0.6 + 0.03, frontNoseZ - 0.024);
    group.add(slot);

    if (sig === 'ev_ioniq_5n') {
      // Parametric Pixel Full-Width Dark Front Visor
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(outerBodyWidth * 0.9, 0.068, 0.035),
        trimDarkMat
      );
      visor.position.set(0, noseCenterY + 0.035, frontNoseZ - 0.004);
      group.add(visor);
      for (const side of [-1, 1]) {
        for (let p = 0; p < 4; p++) {
          const px = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.028, 0.02), drlMat);
          px.position.set(
            side * (outerBodyWidth * 0.24 + p * 0.048),
            noseCenterY + 0.035,
            frontNoseZ + 0.012
          );
          group.add(px);
        }
      }
    }
  }

  // Full-width front LED lightbar (Proton e.MAS 7 / Perodua QV-E / Zeekr / GTI)
  if (v.lightbarFront) {
    const fBar = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.86, 0.015, 0.024),
      drlMat
    );
    fBar.position.set(0, noseCenterY + 0.062, frontNoseZ + 0.012);
    group.add(fBar);
  }

  // Angled 3D Left & Right Headlight Housings + Corner Bumper Air Intakes
  const hlY = noseCenterY + 0.038;
  const hlW = outerBodyWidth * 0.2;
  const hlH = sig === 'perodua_kancil' ? 0.095 : car.powertrain === 'ev' ? 0.052 : 0.074;

  for (const side of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * (outerBodyWidth * 0.355), hlY, frontNoseZ - 0.022);
    hlGroup.rotation.y = side * 0.12; // Wraps naturally into front fender corner!

    // Dark recessed housing
    const housing = new THREE.Mesh(new THREE.BoxGeometry(hlW, hlH, 0.055), trimDarkMat);
    hlGroup.add(housing);

    if (sig === 'perodua_kancil') {
      const roundLamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.025, 16),
        projectorMat
      );
      roundLamp.rotation.x = Math.PI / 2;
      roundLamp.position.z = 0.02;
      hlGroup.add(roundLamp);
    } else {
      // Twin LED projector pods
      for (const px of [-hlW * 0.18, hlW * 0.16]) {
        const pod = new THREE.Mesh(
          new THREE.BoxGeometry(hlW * 0.24, hlH * 0.38, 0.02),
          projectorMat
        );
        pod.position.set(px, -hlH * 0.05, 0.022);
        hlGroup.add(pod);
      }
      // Crisp glowing LED DRL upper/lower signature blade
      const drlBlade = new THREE.Mesh(
        new THREE.BoxGeometry(hlW * 0.9, 0.014, 0.024),
        drlMat
      );
      drlBlade.position.set(0, hlH * 0.32, 0.024);
      hlGroup.add(drlBlade);
    }

    // Glossy clear outer lens cover
    const lens = new THREE.Mesh(
      new THREE.BoxGeometry(hlW * 1.02, hlH * 1.04, 0.014),
      lensCoverMat
    );
    lens.position.z = 0.03;
    hlGroup.add(lens);
    group.add(hlGroup);

    // Sculpted Lower Corner Air-Intake Pockets (+ vertical LED fang DRL on Myvi / Ocean-X slashes on BYD!)
    const ventH = bodyHeight * 0.11;
    const ventW = outerBodyWidth * 0.12;
    const ventY = sillY + ventH * 0.68 + 0.045;
    const cornerVent = new THREE.Mesh(
      new THREE.BoxGeometry(ventW, ventH, 0.04),
      trimDarkMat
    );
    cornerVent.position.set(side * (outerBodyWidth * 0.39), ventY, frontNoseZ - 0.028);
    cornerVent.rotation.y = side * 0.22;
    group.add(cornerVent);

    if (sig === 'perodua_myvi' || sig === 'ev_byd') {
      const fangDrl = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, ventH * 0.76, 0.02),
        drlMat
      );
      fangDrl.position.set(side * (outerBodyWidth * 0.4), ventY, frontNoseZ - 0.008);
      fangDrl.rotation.y = side * 0.22;
      group.add(fangDrl);
    }
  }

  // 8. True 3D Rear Fascia: Smoked LED Lightbar / Clusters, Sculpted Diffuser Fins & Hollow Exhausts
  const rearFaceZ = sil.rearFaceZ * v.length - bevelSize * 0.7;
  const tailTopY = sillY + sil.tailTopY * bodyHeight;

  // Lower Sculpted 3D Rear Diffuser + 5 Vertical Aero Fins
  const diffW = outerBodyWidth * 0.88;
  const diffH = bodyHeight * 0.115;
  const diffY = sillY + diffH * 0.48 + 0.02;
  const diffuser = new THREE.Mesh(
    new THREE.BoxGeometry(diffW, diffH, 0.065),
    trimDarkMat
  );
  diffuser.position.set(0, diffY, rearFaceZ + 0.022);
  group.add(diffuser);

  for (let f = -2; f <= 2; f++) {
    const finStrake = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, diffH * 0.86, 0.075),
      trimDarkMat
    );
    finStrake.position.set(f * (diffW * 0.17), diffY - 0.005, rearFaceZ + 0.008);
    group.add(finStrake);
  }

  if (v.bodykit || sig === 'ev_ioniq_5n') {
    const rearTrimMat =
      sig === 'ev_ioniq_5n'
        ? new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25 })
        : accentMat;
    const diffStripe = new THREE.Mesh(
      new THREE.BoxGeometry(diffW * 0.96, 0.013, 0.02),
      rearTrimMat
    );
    diffStripe.position.set(0, diffY + diffH * 0.52, rearFaceZ - 0.006);
    group.add(diffStripe);
  }

  // Recessed Smoked 3D Taillight Channel & Glowing Crimson LED Lightbar / Twin Clusters
  const hasFullRearBar =
    v.lightbarRear ||
    sig === 'proton_s70_na' ||
    sig === 'proton_s70_rs' ||
    sig === 'ev_byd' ||
    sig === 'ev_ioniq_5n' ||
    sig === 'ev_malaysian';
  const tailBarY = tailTopY - 0.065;

  if (hasFullRearBar) {
    // Full-width smoked 3D housing (Proton S70 signature horizontal lightbar, BYD Seal, e.MAS, QV-E, Ioniq 5 N)
    const barHousing = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.92, 0.062, 0.045),
      trimDarkMat
    );
    barHousing.position.set(0, tailBarY, rearFaceZ + 0.022);
    group.add(barHousing);

    if (sig === 'ev_ioniq_5n') {
      // Parametric Pixel Red LED Blocks
      for (let i = -8; i <= 8; i++) {
        const px = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.024), taillightMat);
        px.position.set(i * (outerBodyWidth * 0.05), tailBarY, rearFaceZ + 0.002);
        group.add(px);
      }
    } else {
      const crimsonBar = new THREE.Mesh(
        new THREE.BoxGeometry(outerBodyWidth * 0.88, 0.024, 0.026),
        taillightMat
      );
      crimsonBar.position.set(0, tailBarY, rearFaceZ + 0.002);
      group.add(crimsonBar);

      for (const side of [-1, 1]) {
        const outerClaw = new THREE.Mesh(
          new THREE.BoxGeometry(outerBodyWidth * 0.14, 0.046, 0.028),
          taillightMat
        );
        outerClaw.position.set(side * (outerBodyWidth * 0.39), tailBarY - 0.004, rearFaceZ + 0.004);
        outerClaw.rotation.y = -side * 0.14;
        group.add(outerClaw);
      }
    }

    const tailLens = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.92, 0.064, 0.012),
      lensCoverMat
    );
    tailLens.position.set(0, tailBarY, rearFaceZ - 0.008);
    group.add(tailLens);
  } else {
    // Sculpted Left & Right Wrap-Around 3D LED Tail Clusters
    for (const side of [-1, 1]) {
      const tlGroup = new THREE.Group();
      tlGroup.position.set(side * (outerBodyWidth * 0.35), tailBarY, rearFaceZ + 0.01);
      tlGroup.rotation.y = -side * 0.18;

      const housing = new THREE.Mesh(
        new THREE.BoxGeometry(outerBodyWidth * 0.23, 0.074, 0.045),
        trimDarkMat
      );
      tlGroup.add(housing);

      const ledC = new THREE.Mesh(
        new THREE.BoxGeometry(outerBodyWidth * 0.2, 0.036, 0.024),
        taillightMat
      );
      ledC.position.z = -0.018;
      tlGroup.add(ledC);

      const lens = new THREE.Mesh(
        new THREE.BoxGeometry(outerBodyWidth * 0.235, 0.076, 0.012),
        lensCoverMat
      );
      lens.position.z = -0.026;
      tlGroup.add(lens);
      group.add(tlGroup);
    }
  }

  // 9. Pickup Open Cargo Bed + GR Sports Rollbar (Toyota Hilux 2.8 GR Sport)
  if (sil.bed) {
    const bedLen = (sil.bed.zEnd - sil.bed.zStart) * v.length;
    const bedZ = ((sil.bed.zStart + sil.bed.zEnd) * 0.5) * v.length;
    const bedTopY = sillY + sil.bed.wallY * bodyHeight;

    // Dark recessed bed liner tray
    const bedLiner = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.84, 0.045, bedLen * 0.92),
      matteWellMat
    );
    bedLiner.position.set(0, bedTopY + 0.018, bedZ);
    group.add(bedLiner);

    // Side bed rail caps
    for (const side of [-1, 1]) {
      const railCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.065, 0.032, bedLen * 0.95),
        trimDarkMat
      );
      railCap.position.set(side * (outerBodyWidth * 0.45), bedTopY + 0.024, bedZ);
      group.add(railCap);
    }

    // GR Sports Rollbar behind double-cab
    const barZ = sil.bed.zEnd * v.length - 0.08;
    const barTopY = sillY + sil.roofPeakY * bodyHeight - 0.03;
    const barH = Math.max(0.25, barTopY - bedTopY);
    const crossBar = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.84, 0.052, 0.055),
      trimDarkMat
    );
    crossBar.position.set(0, barTopY, barZ);
    group.add(crossBar);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.052, barH, 0.07), trimDarkMat);
      post.position.set(side * (outerBodyWidth * 0.39), bedTopY + barH * 0.5, barZ);
      group.add(post);

      const kickBrace = new THREE.Mesh(
        new THREE.BoxGeometry(0.046, barH * 1.16, 0.052),
        trimDarkMat
      );
      kickBrace.position.set(side * (outerBodyWidth * 0.39), bedTopY + barH * 0.48, barZ - 0.34);
      kickBrace.rotation.x = 0.62;
      group.add(kickBrace);
    }
  }

  // 10. Model-Accurate Spoilers & Wings (Lip on S70 RS / Almera, Hatch Roof Wing on Myvi / GR, GT Pedestal Wing on Type R FL5)
  if (v.spoiler === 'lip') {
    const lip = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.88, 0.032, 0.105),
      trimDarkMat
    );
    lip.position.set(0, tailTopY + 0.024, rearFaceZ + 0.09);
    lip.rotation.x = -0.14;
    group.add(lip);
  } else if (v.spoiler === 'roof') {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(cabinOuterWidth * 0.96, 0.036, 0.2),
      v.roofColor ? trimDarkMat : bodyMaterial
    );
    wing.position.set(0, roofRearYAbs + 0.014, roofRearZAbs - 0.06);
    wing.rotation.x = -0.1;
    group.add(wing);
  } else if (v.spoiler === 'gt') {
    const isHatch = car.bodyType === 'hatchback';
    const wingZ = isHatch ? roofRearZAbs - 0.08 : rearFaceZ + 0.16;
    const baseWingY = isHatch ? roofRearYAbs : tailTopY + 0.02;
    const wingH = isHatch ? 0.13 : 0.22;

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(outerBodyWidth * 0.95, 0.03, 0.22),
      trimDarkMat
    );
    blade.position.set(0, baseWingY + wingH, wingZ);
    blade.rotation.x = -0.12;
    group.add(blade);

    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.13, 0.26),
        accentMat
      );
      endplate.position.set(side * (outerBodyWidth * 0.475), baseWingY + wingH, wingZ);
      group.add(endplate);

      const upright = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, wingH, 0.1),
        trimDarkMat
      );
      upright.position.set(side * (outerBodyWidth * 0.24), baseWingY + wingH * 0.5, wingZ + 0.03);
      group.add(upright);
    }
  }

  // 11. Hollow-Bore Metallic Exhaust Tips (including Triple Center on Type R FL5 / GR Corolla)
  const exhaustOffsets: number[] = v.tripleCenterExhaust
    ? [-0.105, 0, 0.105]
    : v.exhaustCount === 1
      ? [outerBodyWidth * 0.29]
      : v.exhaustCount === 2
        ? [-outerBodyWidth * 0.29, outerBodyWidth * 0.29]
        : v.exhaustCount === 4
          ? [
              -outerBodyWidth * 0.35,
              -outerBodyWidth * 0.25,
              outerBodyWidth * 0.25,
              outerBodyWidth * 0.35,
            ]
          : [];

  if (exhaustOffsets.length > 0) {
    const outerPipeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.14, 16);
    outerPipeGeo.rotateX(Math.PI / 2);
    const innerBoreGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.146, 14);
    innerBoreGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < exhaustOffsets.length; i++) {
      const sc = v.tripleCenterExhaust && i === 1 ? 1.25 : 1;
      const tipGroup = new THREE.Group();
      tipGroup.position.set(exhaustOffsets[i], sillY + 0.055, rearFaceZ - 0.005);
      tipGroup.scale.set(sc, sc, 1);
      tipGroup.add(
        new THREE.Mesh(outerPipeGeo, chromeMat),
        new THREE.Mesh(innerBoreGeo, matteWellMat)
      );
      group.add(tipGroup);
    }
  }

  // 12. Procedural Boost / Rev Exhaust Flames, Diesel Smoke & EV Diffuser Arcs
  const flameOffsets =
    exhaustOffsets.length > 0 ? exhaustOffsets : [-outerBodyWidth * 0.26, outerBodyWidth * 0.26];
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
    fg.position.set(ox, sillY + 0.055, rearFaceZ - 0.08);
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
      s.position.set(flameOffsets[0], sillY + 0.1, rearFaceZ - 0.28);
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
    evGlowPlane.position.set(0, 0.025, rearFaceZ - 0.12);
    group.add(evGlowPlane);
  }

  // 13. Recessed 3D Malaysian License Plates (Front & Rear)
  let plateTex = createPlateTexture(plateText);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateGeo = new THREE.PlaneGeometry(0.48, 0.118);
  const plateFrameGeo = new THREE.BoxGeometry(0.505, 0.135, 0.02);

  const frontPlateFrame = new THREE.Mesh(plateFrameGeo, trimDarkMat);
  frontPlateFrame.position.set(0, sillY + 0.135, frontNoseZ + 0.008);
  group.add(frontPlateFrame);
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, sillY + 0.135, frontNoseZ + 0.02);
  group.add(frontPlate);

  const rearPlateY = diffY + diffH * 0.5 + 0.11;
  const rearPlateFrame = new THREE.Mesh(plateFrameGeo, trimDarkMat);
  rearPlateFrame.position.set(0, rearPlateY, rearFaceZ - 0.004);
  group.add(rearPlateFrame);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, rearPlateY, rearFaceZ - 0.016);
  rearPlate.rotation.y = Math.PI;
  group.add(rearPlate);

  // 14. Flush 3D Alloy Wheels + Recessed Inner Wheel-Well Liners + Sculpted 3D Fender Arches
  const wheels: THREE.Object3D[] = [];
  // Place wheel outer alloy face flush with outer fender lip (100% outside any inner liner!)
  const halfTrack = outerBodyWidth * 0.5 - v.wheelWidth * 0.45;
  const wheelStyle: WheelStyle =
    v.wheelStyle ?? (car.powertrain === 'ev' ? 'ev_turbine' : 'five_spoke');
  const darkRim =
    sig === 'proton_s70_rs' ||
    sig === 'honda_type_r' ||
    sig === 'toyota_gr' ||
    sig === 'proton_r3_wira' ||
    sig === 'ev_ioniq_5n';

  // Sculpted 3D fender flare arch ring matching our exact wheel-arch cutout!
  const flareArcSpan = Math.PI + 2 * archAlphaRad;
  const flareTube = v.widebody ? 0.032 : 0.019;
  const flareGeo = new THREE.TorusGeometry(
    visualArchR + flareTube * 0.25,
    flareTube,
    8,
    24,
    flareArcSpan
  );
  flareGeo.rotateZ(-archAlphaRad);
  flareGeo.rotateY(Math.PI / 2);

  // Dark matte overhead wheel-arch splash liner (centered at +Y top of arch, never dipping below sillY!)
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

  // Inner wheelhouse backing semi-disc (sits INBOARD of the wheel & strictly above sillY!)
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

    // Overhead dark matte arch splash liner
    const liner = new THREE.Mesh(linerGeo, matteWellMat);
    liner.position.set(wx * 0.95, v.wheelRadius, wz);
    group.add(liner);

    // Inboard dark backing wall
    const innerWall = new THREE.Mesh(innerDrumGeo, matteWellMat);
    innerWall.position.set(sideSign * (Math.abs(wx) - v.wheelWidth * 0.56), v.wheelRadius, wz);
    group.add(innerWall);

    // Sculpted 3D Fender Arch Lip around outer body cutout
    const flare = new THREE.Mesh(flareGeo, flareMat);
    flare.position.set(sideSign * (outerBodyWidth * 0.5 - 0.004), v.wheelRadius, wz);
    group.add(flare);

    // Full 3D Multi-Spoke Alloy Wheel + Rounded Tire + Rotor + Stationary Caliper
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
            sm.position.z = rearFaceZ - 0.2 - drift * 1.35;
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
