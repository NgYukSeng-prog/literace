import * as THREE from 'three';
import type { CarSpec, DesignSignature, WheelStyle } from '../../types';
import {
  buildSmoothGreenhouseGroup,
  buildSmoothLowerBodyGeometry,
  computeCarSurfaceMetrics,
} from './carBodySurface';
import { createCarFasciaTextures } from './carTextures';
import { disposeObject3D } from './dispose';

export interface ProceduralCarHandle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  bodyMaterial: THREE.MeshPhysicalMaterial;
  setPaint: (hex: string) => void;
  setPlate: (plateText: string) => void;
  setBraking: (braking: boolean) => void;
  setHighBeam: (active: boolean) => void;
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

export function createHighBeamGradientTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([224, 242, 254, 128]), 1, 1);
    fallback.needsUpdate = true;
    return fallback as unknown as THREE.CanvasTexture;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // flipY=true: y=0 (v=1, radiusTop) is far +Z tip; y=128 (v=0, radiusBottom) is headlamp source
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, 'rgba(224, 242, 254, 0.0)');
    grad.addColorStop(0.45, 'rgba(224, 242, 254, 0.12)');
    grad.addColorStop(0.82, 'rgba(235, 248, 255, 0.34)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.56)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich automotive multi-stage ambient occlusion shadow under floorpan & tires
    const grad = ctx.createRadialGradient(128, 256, 22, 128, 256, 232);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
    grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.62)');
    grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.24)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a solid 3D strip conformed directly to the car's exact curved front or rear fascia surface!
 */
function createFittedFasciaBand(
  width: number,
  height: number,
  depth: number,
  centerY: number,
  zOffset: number,
  evalSurfaceZ: (x: number, y: number) => number,
  segments = 10
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, segments, 2, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const localY = pos.getY(i);
    const localZ = pos.getZ(i);
    const worldY = centerY + localY;
    pos.setZ(i, evalSurfaceZ(x, worldY) + zOffset + localZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a UV-mapped plane conformed directly to the car's exact curved front or rear fascia surface!
 * Note: For rear planes rotated Math.PI around Y, pass mirrorX=true so local X maps to world -X.
 */
function createFittedFasciaPlane(
  width: number,
  height: number,
  centerY: number,
  zOffset: number,
  evalSurfaceZ: (x: number, y: number) => number,
  mirrorRear = false,
  segments = 10
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segments, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const ly = pos.getY(i);
    const worldX = mirrorRear ? -lx : lx;
    const worldY = centerY + ly;
    const targetZ = evalSurfaceZ(worldX, worldY) + zOffset;
    // Rotate by Math.PI around Y flips local Z -> world -Z
    pos.setZ(i, mirrorRear ? -targetZ : targetZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Subdivides long edges of a 2D automotive polygon so wide curved grilles,
 * wing-shaped Ethereal Bows, and swept headlamps conform smoothly onto curved body fascias.
 */
function subdividePoly(pts: Array<[number, number]>, maxSegLen = 0.14): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(dist / maxSegLen));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function buildConformalShapeGeometry(
  pts2D: Array<[number, number]>,
  centerY: number,
  zOffset: number,
  evalSurfaceZ: (x: number, y: number) => number,
  depth = 0,
  mirrorRear = false,
  holePts?: Array<[number, number]>
): THREE.BufferGeometry {
  const sub = subdividePoly(pts2D, 0.13);
  const shape = new THREE.Shape();
  sub.forEach(([px, py], i) => {
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  });
  shape.closePath();

  if (holePts && holePts.length >= 3) {
    const subH = subdividePoly(holePts, 0.13);
    const hole = new THREE.Path();
    subH.forEach(([px, py], i) => {
      if (i === 0) hole.moveTo(px, py);
      else hole.lineTo(px, py);
    });
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo =
    depth > 0
      ? new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: true,
          bevelSize: 0.004,
          bevelThickness: 0.004,
          bevelSegments: 1,
          curveSegments: 1,
        })
      : new THREE.ShapeGeometry(shape, 1);

  // Normalize planar UVs cleanly over outer polygon bounds
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [px, py] of sub) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const ly = pos.getY(i);
    const lz = pos.getZ(i);
    const worldX = mirrorRear ? -lx : lx;
    const worldY = centerY + ly;
    const baseZ = evalSurfaceZ(worldX, worldY) + zOffset;
    pos.setZ(i, mirrorRear ? -(baseZ - lz) : baseZ + lz);
    if (uv) {
      uv.setXY(i, (lx - minX) / spanX, (ly - minY) / spanY);
    }
  }
  if (uv) uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createConformalPolygonPlate(
  pts2D: Array<[number, number]>,
  centerY: number,
  zOffset: number,
  evalSurfaceZ: (x: number, y: number) => number,
  depth = 0,
  mirrorRear = false
): THREE.BufferGeometry {
  return buildConformalShapeGeometry(pts2D, centerY, zOffset, evalSurfaceZ, depth, mirrorRear);
}

function createConformalFrameRim(
  outerPts: Array<[number, number]>,
  innerPts: Array<[number, number]>,
  centerY: number,
  zOffset: number,
  evalSurfaceZ: (x: number, y: number) => number,
  depth = 0.022
): THREE.BufferGeometry {
  return buildConformalShapeGeometry(
    outerPts,
    centerY,
    zOffset,
    evalSurfaceZ,
    depth,
    false,
    innerPts
  );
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
  const geo = new THREE.LatheGeometry(profile, 36);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedCaliperGeometry(
  rimRadius: number,
  thickness: number,
  arcLenRad = 0.72
): THREE.ExtrudeGeometry {
  const rIn = rimRadius * 0.6;
  const rOut = rimRadius * 0.86;
  const s = new THREE.Shape();
  s.absarc(0, 0, rOut, -arcLenRad * 0.5, arcLenRad * 0.5, false);
  s.absarc(0, 0, rIn, arcLenRad * 0.5, -arcLenRad * 0.5, true);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateY(Math.PI / 2);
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
  darkRim: boolean,
  tireTex: THREE.Texture,
  rotorTex: THREE.Texture
): WheelAssembly {
  const root = new THREE.Group();
  const spinGroup = new THREE.Group();
  root.add(spinGroup);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tireTex,
    bumpMap: tireTex,
    bumpScale: 0.015,
    roughness: style === 'all_terrain' ? 0.92 : 0.82,
    metalness: 0.05,
  });
  const rimPocketMat = new THREE.MeshPhysicalMaterial({
    color: darkRim ? 0x1e2430 : 0x2b3444,
    roughness: 0.22,
    metalness: 0.88,
    clearcoat: 0.8,
    envMapIntensity: 1.5,
  });
  const machinedFaceMat = new THREE.MeshPhysicalMaterial({
    color: darkRim ? 0xcbd5e1 : 0xf1f5f9,
    roughness: 0.12,
    metalness: 0.96,
    clearcoat: 0.9,
    envMapIntensity: 1.85,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x0a0f18,
    roughness: 0.36,
    metalness: 0.78,
    side: THREE.DoubleSide,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    map: rotorTex,
    roughness: 0.24,
    metalness: 0.92,
  });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: caliperColor,
    roughness: 0.2,
    metalness: 0.32,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const tire = new THREE.Mesh(createRoundedTireGeometry(radius, width), tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  const rimRadius = radius * 0.685;
  const barrelGeo = new THREE.CylinderGeometry(
    rimRadius * 0.97,
    rimRadius * 0.97,
    width * 0.84,
    24,
    1,
    true
  );
  barrelGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(barrelGeo, barrelMat));

  const backPlateGeo = new THREE.CircleGeometry(rimRadius * 0.96, 32);
  backPlateGeo.rotateY(Math.PI / 2);
  const backPlate = new THREE.Mesh(backPlateGeo, barrelMat);
  backPlate.position.x = -width * 0.28;
  spinGroup.add(backPlate);

  // Diamond-cut stepped outer forged rim lip
  const lipGeo = new THREE.TorusGeometry(rimRadius * 0.965, radius * 0.036, 14, 40);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, machinedFaceMat);
  lip.position.x = width * 0.445;
  spinGroup.add(lip);

  // Deep-concave two-tone forged spokes (radial pivot X, then concave tilt Z inside spoke plane!)
  const faceX = width * 0.405;
  const concaveAngle = 0.14;
  const addTwoToneSpoke = (angleX: number, len: number, thick: number, offsetZ = 0, skewX = 0) => {
    const radialPivot = new THREE.Group();
    radialPivot.rotation.x = -(angleX + skewX);

    const innerTilt = new THREE.Group();
    innerTilt.position.set(faceX - 0.014, len * 0.5 + radius * 0.055, offsetZ);
    innerTilt.rotation.z = -concaveAngle;

    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, len, thick),
      rimPocketMat
    );
    innerTilt.add(pocket);

    const diamondFace = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, len * 0.96, thick * 0.58),
      machinedFaceMat
    );
    diamondFace.position.x = 0.016;
    innerTilt.add(diamondFace);

    radialPivot.add(innerTilt);
    spinGroup.add(radialPivot);
  };

  if (style === 'y_spoke') {
    for (let i = 0; i < 5; i++) {
      const base = (i / 5) * Math.PI * 2;
      for (const spread of [-0.15, 0.15]) {
        addTwoToneSpoke(base + spread * 0.65, rimRadius * 0.88, radius * 0.06, 0, spread * -1.2);
      }
    }
  } else if (style === 'ev_turbine') {
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      addTwoToneSpoke(ang, rimRadius * 0.9, radius * 0.155, 0, -0.32);
    }
  } else if (style === 'mini_classic') {
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI;
      addTwoToneSpoke(ang, rimRadius * 0.88, radius * 0.15);
      addTwoToneSpoke(ang + Math.PI, rimRadius * 0.88, radius * 0.15);
    }
  } else if (style === 'all_terrain') {
    for (let i = 0; i < 6; i++) {
      addTwoToneSpoke((i / 6) * Math.PI * 2, rimRadius * 0.9, radius * 0.115);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const base = (i / 5) * Math.PI * 2;
      addTwoToneSpoke(base - 0.085, rimRadius * 0.9, radius * 0.056);
      addTwoToneSpoke(base + 0.085, rimRadius * 0.9, radius * 0.056);
    }
  }

  // Deep recessed hub & 5 chrome lug nuts
  const hubGeo = new THREE.CylinderGeometry(radius * 0.21, radius * 0.23, 0.044, 24);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimPocketMat);
  hub.position.x = faceX - 0.032;
  spinGroup.add(hub);

  const capGeo = new THREE.CylinderGeometry(radius * 0.1, radius * 0.1, 0.048, 20);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, caliperMat);
  cap.position.x = faceX - 0.024;
  spinGroup.add(cap);

  const lugGeo = new THREE.CylinderGeometry(radius * 0.022, radius * 0.022, 0.048, 8);
  lugGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, machinedFaceMat);
    lug.position.set(
      faceX - 0.022,
      Math.cos(a) * radius * 0.155,
      Math.sin(a) * radius * 0.155
    );
    spinGroup.add(lug);
  }

  // Cross-drilled steel brake rotor
  const discGeo = new THREE.CylinderGeometry(rimRadius * 0.8, rimRadius * 0.8, 0.03, 32);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = width * 0.22;
  spinGroup.add(disc);

  // Curved multi-piston arc brake caliper (stays stationary!)
  const caliper = new THREE.Mesh(createCurvedCaliperGeometry(rimRadius, 0.092, 0.8), caliperMat);
  caliper.position.set(width * 0.25, 0, 0);
  caliper.rotation.x = 0.55;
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
  const m = computeCarSurfaceMetrics(car);
  const { sil, sillY, bodyHeight, outerW, cabinBaseWidth, frontAxleZ, rearAxleZ, frontTipZ, rearTipZ } = m;

  // High-resolution procedural automotive PBR textures
  const texSet = createCarFasciaTextures(car, paintHex);

  // Ultra-glossy metallic pearl clearcoat with subtle micro-flake normal shimmer
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.72,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    clearcoatNormalMap: texSet.flakeNormalTex,
    clearcoatNormalScale: new THREE.Vector2(0.08, 0.08),
    iridescence: 0.16,
    iridescenceIOR: 1.3,
    envMapIntensity: 1.8,
  });

  const trimDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a0e16,
    roughness: 0.3,
    metalness: 0.35,
    clearcoat: 0.65,
  });

  const matteWellMat = new THREE.MeshStandardMaterial({
    color: 0x06090f,
    roughness: 0.95,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const shutlineMat = new THREE.MeshBasicMaterial({
    color: 0x05070b,
    transparent: true,
    opacity: 0.62,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: v.accentColor || '#ef4444',
    roughness: 0.2,
    metalness: 0.5,
    clearcoat: 1.0,
  });

  const recoveryHookMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.28,
    metalness: 0.45,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x050912,
    roughness: 0.02,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    opacity: 0.9,
    transparent: true,
    envMapIntensity: 2.15,
  });

  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 1.0,
    roughness: 0.05,
    envMapIntensity: 2.0,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x111722,
    roughness: 0.85,
    metalness: 0.08,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.09,
    metalness: 0.98,
    envMapIntensity: 1.9,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: car.powertrain === 'ev' ? 0xbae6fd : 0xf0f9ff,
    emissiveIntensity: 3.4,
    roughness: 0.08,
  });

  const projectorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: sig === 'perodua_kancil' ? 0xfef08a : 0xe0f2fe,
    emissiveIntensity: 3.2,
    roughness: 0.05,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2a2a,
    emissive: 0xdc2626,
    emissiveIntensity: 2.8,
    roughness: 0.1,
  });

  const rearBarMat = new THREE.MeshStandardMaterial({
    map: texSet.rearBarTex,
    emissive: 0xffffff,
    emissiveMap: texSet.rearBarTex,
    emissiveIntensity: 1.45,
    roughness: 0.1,
    metalness: 0.25,
  });

  const lensCoverMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.03,
    metalness: 0.08,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1.0,
  });

  const hlGlowSprites: THREE.Sprite[] = [];
  const tlGlowSprites: THREE.Sprite[] = [];
  const hlGlowMat = new THREE.SpriteMaterial({
    map: texSet.glowSpriteTex,
    color: car.powertrain === 'ev' ? 0xcffafe : 0xf0f9ff,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tlGlowMat = new THREE.SpriteMaterial({
    map: texSet.glowSpriteTex,
    color: 0xff3b3b,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 1. Baked Multi-Layer Ground Contact AO Shadow
  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(v.width * 1.38, v.length * 1.22),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  group.add(shadowPlane);

  // 2. Single-Piece Welded Smooth Parametric Lower Car Body Shell (zero ExtrudeGeometry brick facets!)
  const lowerGeo = buildSmoothLowerBodyGeometry(car, m);
  const lowerMesh = new THREE.Mesh(lowerGeo, bodyMaterial);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  group.add(lowerMesh);

  // Dark underbody floorpan
  const chassisPanLen = Math.max(0.5, v.length * 0.86);
  const chassisPan = new THREE.Mesh(
    new THREE.BoxGeometry(outerW * 0.82, 0.04, chassisPanLen),
    matteWellMat
  );
  chassisPan.position.set(0, sillY + 0.02, 0);
  group.add(chassisPan);

  // 3. Detailed Dark RHD Cabin Interior (visible through tinted compound-curved glass)
  const interiorBaseY = sillY + sil.cowlY * bodyHeight;
  const dashZ = sil.roofFrontZ * v.length + 0.14;
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(cabinBaseWidth * 0.78, 0.22, 0.34),
    interiorMat
  );
  dash.position.set(0, interiorBaseY + 0.02, dashZ);
  group.add(dash);

  // Floating center infotainment screen (authentic modern Malaysian interior detail!)
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.11, 0.02),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.15,
    })
  );
  screen.position.set(0, interiorBaseY + 0.16, dashZ - 0.14);
  group.add(screen);

  // Steering wheel (Malaysian RHD -> right side when facing forward +Z = -X)
  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.105, 0.017, 8, 18),
    trimDarkMat
  );
  steeringWheel.position.set(-cabinBaseWidth * 0.21, interiorBaseY + 0.14, dashZ - 0.16);
  steeringWheel.rotation.x = 0.38;
  group.add(steeringWheel);

  // Interior rear-view mirror
  const rvm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.025), trimDarkMat);
  rvm.position.set(0, sillY + sil.roofPeakY * bodyHeight - 0.08, sil.roofFrontZ * v.length + 0.08);
  group.add(rvm);

  for (const side of [-1, 1]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.095), interiorMat);
    seatBack.position.set(side * cabinBaseWidth * 0.21, interiorBaseY + 0.1, dashZ - 0.54);
    seatBack.rotation.x = -0.22;
    group.add(seatBack);

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.11, 0.078), interiorMat);
    headrest.position.set(side * cabinBaseWidth * 0.21, interiorBaseY + 0.33, dashZ - 0.6);
    group.add(headrest);
  }

  // 4. Compound-Curved Automotive Greenhouse & Flush Glazing
  const hasTwoToneRoof = Boolean(v.roofColor) || sig === 'ev_tesla';
  const roofMat = hasTwoToneRoof
    ? new THREE.MeshPhysicalMaterial({
        color: v.roofColor || '#090d16',
        metalness: 0.48,
        roughness: 0.12,
        clearcoat: 1.0,
        envMapIntensity: 1.65,
      })
    : bodyMaterial;
  const pillarMat = v.roofColor ? roofMat : bodyMaterial;
  const beltTrimMat = v.bodykit || car.powertrain === 'ev' ? trimDarkMat : chromeMat;

  const cabinGroup = buildSmoothGreenhouseGroup({
    car,
    m,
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
  const finGeo = new THREE.ConeGeometry(0.026, 0.09, 4);
  finGeo.scale(0.62, 1, 2.3);
  const fin = new THREE.Mesh(finGeo, trimDarkMat);
  fin.position.set(0, roofRearYAbs + 0.072, roofRearZAbs + 0.14);
  group.add(fin);

  // 5. Real 3D Side Body Details, Panel Shutlines, Door Handles & Wing Mirrors
  const archHalfChord = m.visualArchR * Math.cos(m.archAlphaRad);
  const skirtZStart = rearAxleZ + archHalfChord + 0.03;
  const skirtZEnd = frontAxleZ - archHalfChord - 0.03;
  const skirtLen = Math.max(0.35, skirtZEnd - skirtZStart);
  const skirtMidZ = (skirtZStart + skirtZEnd) * 0.5;

  for (const side of [-1, 1] as const) {
    const xSkirt = m.evalSideXAtZY(skirtMidZ, sillY + 0.03, side);
    const xDoorMid = m.evalSideXAtZY(skirtMidZ, sillY + bodyHeight * 0.36, side);

    // Rocker side skirt / heavy-duty step rail on Hilux GR Sport
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(
        sig === 'toyota_hilux_grs' ? 0.14 : v.bodykit ? 0.048 : 0.03,
        sig === 'toyota_hilux_grs' ? 0.052 : 0.046,
        skirtLen
      ),
      trimDarkMat
    );
    skirt.position.set(
      xSkirt - side * (sig === 'toyota_hilux_grs' ? -0.025 : 0.012),
      sillY + 0.026,
      skirtMidZ
    );
    group.add(skirt);

    if (v.bodykit && sig !== 'toyota_hilux_grs') {
      const skirtAccent = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.012, skirtLen * 0.94),
        accentMat
      );
      skirtAccent.position.set(xSkirt - side * 0.004, sillY + 0.012, skirtMidZ);
      group.add(skirtAccent);
    }

    // Subtle recessed vertical door shutlines
    const doorZs = car.bodyType === 'kei' ? [skirtZStart + 0.1, skirtZEnd - 0.05] : [skirtZStart + 0.06, skirtMidZ - 0.04, skirtZEnd - 0.06];
    for (const dz of doorZs) {
      const syBot = sillY + 0.07;
      const syTop = m.evalDeckY(dz) - 0.02;
      const pts = [
        new THREE.Vector3(m.evalSideXAtZY(dz, syBot, side) + side * 0.003, syBot, dz),
        new THREE.Vector3(m.evalSideXAtZY(dz, (syBot + syTop) * 0.5, side) + side * 0.003, (syBot + syTop) * 0.5, dz),
        new THREE.Vector3(m.evalSideXAtZY(dz, syTop, side) + side * 0.003, syTop, dz),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.004, 4, false), shutlineMat));
    }

    // Fuel filler / EV charge-port outline on left/right rear quarter
    if (side === -1) {
      const portZ = rearAxleZ - 0.04;
      const portY = m.evalDeckY(portZ) - 0.14;
      const portOutline = new THREE.Mesh(
        new THREE.RingGeometry(0.058, 0.066, 16),
        shutlineMat
      );
      portOutline.rotation.y = -Math.PI / 2;
      portOutline.position.set(m.evalSideXAtZY(portZ, portY, side) - 0.004, portY, portZ);
      group.add(portOutline);
    }

    // Real 3D Door Handles positioned flush on curved mid-door skin
    const handleMat =
      car.powertrain === 'ev' || sig === 'perodua_myvi' ? chromeMat : bodyMaterial;
    const handlePositions =
      car.bodyType === 'kei'
        ? [skirtMidZ - 0.05]
        : [skirtMidZ + skirtLen * 0.18, skirtMidZ - skirtLen * 0.24];
    for (const hz of handlePositions) {
      const hy = m.evalDeckY(hz) - 0.15;
      const hx = m.evalSideXAtZY(hz, hy, side);
      const recess = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.032, 0.13), trimDarkMat);
      recess.position.set(hx - side * 0.001, hy, hz);
      group.add(recess);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(car.powertrain === 'ev' ? 0.012 : 0.022, 0.02, 0.12),
        handleMat
      );
      bar.position.set(hx + side * (car.powertrain === 'ev' ? 0.002 : 0.009), hy, hz);
      group.add(bar);
    }

    // Aerodynamic Sculpted Wing Mirrors with actual reflective silver mirror glass on rear face
    const mirrorZ = (sil.cowlZ * 0.7 + sil.roofFrontZ * 0.3) * v.length;
    const mirrorY = interiorBaseY + 0.038;
    const stalkSpan = Math.abs(xDoorMid) - cabinBaseWidth * 0.5 + 0.085;
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(stalkSpan, 0.022, 0.056), trimDarkMat);
    stalk.position.set(side * (cabinBaseWidth * 0.5 + stalkSpan * 0.42), mirrorY - 0.006, mirrorZ);
    stalk.rotation.z = side * 0.18;
    group.add(stalk);

    const mirrorCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.072, 0.14),
      v.roofColor || sig === 'perodua_myvi' ? trimDarkMat : bodyMaterial
    );
    mirrorCap.position.set(side * (m.halfW + 0.052), mirrorY + 0.02, mirrorZ - 0.02);
    mirrorCap.rotation.y = side * 0.2;
    group.add(mirrorCap);

    const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.116, 0.056), mirrorGlassMat);
    mirrorFace.position.set(side * (m.halfW + 0.052), mirrorY + 0.02, mirrorZ - 0.092);
    mirrorFace.rotation.y = Math.PI + side * 0.2;
    group.add(mirrorFace);

    const turnStrip = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.011, 0.014), drlMat);
    turnStrip.position.set(side * (m.halfW + 0.062), mirrorY + 0.018, mirrorZ + 0.048);
    turnStrip.rotation.y = side * 0.2;
    group.add(turnStrip);
  }

  // Optional Hood Scoop (Kancil 660T, Wira GSR, Civic Type R FL5)
  if (v.hoodScoop) {
    const hoodMidZAbs = sil.hoodMidZ * v.length;
    const hoodMidYAbs = m.evalDeckY(hoodMidZAbs) + 0.036;
    const hoodSlopeAngle = Math.atan2(
      m.evalDeckY(sil.cowlZ * v.length) - m.evalDeckY(frontTipZ),
      frontTipZ - sil.cowlZ * v.length
    );
    const scoop = new THREE.Mesh(
      new THREE.BoxGeometry(outerW * 0.26, 0.05, 0.3),
      trimDarkMat
    );
    scoop.position.set(0, hoodMidYAbs + 0.018, hoodMidZAbs + 0.02);
    scoop.rotation.x = hoodSlopeAngle * 0.85;
    group.add(scoop);
  }

  // 6. SURFACE-FITTED PHOTO-ACCURATE FRONT FASCIA (Conformed directly to m.evalFrontZAtX!)
  const noseCenterY = sillY + sil.noseTipY * bodyHeight;
  const frontRefW = outerW * (1 - m.frontTaper * 0.82);

  // Curved flush front chin splitter
  const splitterY = sillY + 0.016;
  const splitter = new THREE.Mesh(
    createFittedFasciaBand(frontRefW * 1.0, 0.042, 0.14, splitterY, -0.02, m.evalFrontZAtX),
    trimDarkMat
  );
  splitter.position.set(0, splitterY, 0);
  group.add(splitter);

  if (v.bodykit || sig === 'ev_ioniq_5n' || sig === 'perodua_myvi') {
    const lipMat =
      sig === 'ev_ioniq_5n'
        ? new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25 })
        : accentMat;
    const chinAccent = new THREE.Mesh(
      createFittedFasciaBand(frontRefW * 0.96, 0.014, 0.04, splitterY - 0.004, 0.055, m.evalFrontZAtX),
      lipMat
    );
    chinAccent.position.set(0, splitterY - 0.004, 0);
    group.add(chinAccent);
  }

  const grilleMat = new THREE.MeshStandardMaterial({
    map: texSet.grilleTex,
    roughness: 0.42,
    metalness: 0.42,
  });
  const intakeMat = new THREE.MeshStandardMaterial({
    map: texSet.intakeTex,
    roughness: 0.54,
    metalness: 0.28,
  });

  if (
    sig === 'proton_s70_rs' ||
    sig === 'proton_s70_na' ||
    sig === 'proton_x50' ||
    sig === 'proton_x70' ||
    sig === 'proton_saga' ||
    sig === 'proton_classic' ||
    sig === 'proton_r3_wira'
  ) {
    // Authentic 6-sided hexagonal Proton Infinite Weave shield + wing-shaped Ethereal Bow!
    const isRedBow = sig === 'proton_s70_rs' || sig === 'proton_x50';
    const bowMat = isRedBow ? accentMat : chromeMat;
    const gW = outerW * (sig === 'proton_saga' ? 0.46 : 0.52);
    const gH = bodyHeight * (sig === 'proton_x50' || sig === 'proton_x70' ? 0.135 : 0.12);
    const gY = noseCenterY - 0.015;
    const hh = gH * 0.5;
    const hwTop = gW * 0.5;
    const hwMid = gW * 0.54;
    const hwBot = gW * 0.4;

    const hexInner: Array<[number, number]> = [
      [-hwBot, -hh],
      [hwBot, -hh],
      [hwMid, hh * 0.2],
      [hwTop, hh],
      [-hwTop, hh],
      [-hwMid, hh * 0.2],
    ];
    const hexOuter: Array<[number, number]> = [
      [-(hwBot + 0.024), -(hh + 0.016)],
      [hwBot + 0.024, -(hh + 0.016)],
      [hwMid + 0.026, hh * 0.2],
      [hwTop + 0.024, hh + 0.016],
      [-(hwTop + 0.024), hh + 0.016],
      [-(hwMid + 0.026), hh * 0.2],
    ];

    const rim = new THREE.Mesh(
      createConformalFrameRim(hexOuter, hexInner, gY, 0.022, m.evalFrontZAtX, 0.024),
      trimDarkMat
    );
    rim.position.y = gY;
    group.add(rim);

    const gInsert = new THREE.Mesh(
      createConformalPolygonPlate(hexInner, gY, 0.038, m.evalFrontZAtX, 0),
      grilleMat
    );
    gInsert.position.y = gY;
    group.add(gInsert);

    // Sweeping wing-shaped Ethereal Bow curving beneath hex grille & kicking up under swept headlights
    const bowY = gY - hh - 0.01;
    const bowWingPts: Array<[number, number]> = [
      [-(outerW * 0.44), 0.036],
      [-(hwMid + 0.02), -0.008],
      [hwMid + 0.02, -0.008],
      [outerW * 0.44, 0.036],
      [outerW * 0.44, 0.018],
      [hwMid + 0.024, -0.025],
      [-(hwMid + 0.024), -0.025],
      [-(outerW * 0.44), 0.018],
    ];
    const bow = new THREE.Mesh(
      createConformalPolygonPlate(bowWingPts, bowY, 0.028, m.evalFrontZAtX, 0.02),
      bowMat
    );
    bow.position.y = bowY;
    group.add(bow);

    // Sculpted trapezoidal lower honeycomb air dam
    const damW = outerW * 0.56;
    const damH = bodyHeight * 0.112;
    const damY = sillY + damH * 0.56 + 0.036;
    const dhh = damH * 0.5;
    const damPts: Array<[number, number]> = [
      [-damW * 0.52, -dhh],
      [damW * 0.52, -dhh],
      [damW * 0.44, dhh],
      [-damW * 0.44, dhh],
    ];
    const damBack = new THREE.Mesh(
      createConformalPolygonPlate(damPts, damY, 0.02, m.evalFrontZAtX, 0.018),
      trimDarkMat
    );
    damBack.position.y = damY;
    group.add(damBack);
    const damFace = new THREE.Mesh(
      createConformalPolygonPlate(damPts, damY, 0.046, m.evalFrontZAtX, 0),
      sig === 'proton_r3_wira'
        ? new THREE.MeshStandardMaterial({ map: texSet.intercoolerTex, metalness: 0.78, roughness: 0.28 })
        : intakeMat
    );
    damFace.position.y = damY;
    group.add(damFace);
  } else if (sig === 'perodua_myvi') {
    // Sleek V-tapered upper Perodua bar + massive flared trapezoidal lower honeycomb mouth
    const barW = outerW * 0.46;
    const barH = 0.068;
    const barY = noseCenterY + 0.056;
    const upperPts: Array<[number, number]> = [
      [-barW * 0.42, -barH * 0.5],
      [barW * 0.42, -barH * 0.5],
      [barW * 0.52, barH * 0.5],
      [-barW * 0.52, barH * 0.5],
    ];
    const upperBar = new THREE.Mesh(
      createConformalPolygonPlate(upperPts, barY, 0.02, m.evalFrontZAtX, 0.018),
      trimDarkMat
    );
    upperBar.position.y = barY;
    group.add(upperBar);
    const badgeFace = new THREE.Mesh(
      createConformalPolygonPlate(upperPts, barY, 0.046, m.evalFrontZAtX, 0),
      grilleMat
    );
    badgeFace.position.y = barY;
    group.add(badgeFace);

    const damW = outerW * 0.62;
    const damH = bodyHeight * 0.17;
    const damY = sillY + damH * 0.54 + 0.036;
    const dhh = damH * 0.5;
    const trapPts: Array<[number, number]> = [
      [-damW * 0.54, -dhh],
      [damW * 0.54, -dhh],
      [damW * 0.42, dhh],
      [-damW * 0.42, dhh],
    ];
    const lowerTrap = new THREE.Mesh(
      createConformalPolygonPlate(trapPts, damY, 0.022, m.evalFrontZAtX, 0.018),
      trimDarkMat
    );
    lowerTrap.position.y = damY;
    group.add(lowerTrap);
    const trapMesh = new THREE.Mesh(
      createConformalPolygonPlate(trapPts, damY, 0.048, m.evalFrontZAtX, 0),
      intakeMat
    );
    trapMesh.position.y = damY;
    group.add(trapMesh);
  } else if (sig === 'nissan_almera') {
    // True tapered trapezoidal V-Motion grille + continuous 3D sculpted V chrome bezel!
    const gW = outerW * 0.48;
    const gH = bodyHeight * 0.19;
    const gY = noseCenterY - 0.018;
    const hh = gH * 0.5;
    const hwTop = gW * 0.52;
    const hwBot = gW * 0.25;

    const innerTrap: Array<[number, number]> = [
      [-hwBot, -hh],
      [hwBot, -hh],
      [hwTop, hh],
      [-hwTop, hh],
    ];
    // Continuous U/V-shaped chrome ribbon (open at top, seamlessly wrapping sides + bottom!)
    const thick = 0.036;
    const vChromeRibbon: Array<[number, number]> = [
      [-(hwTop + thick), hh],
      [-hwTop, hh],
      [-hwBot, -hh],
      [hwBot, -hh],
      [hwTop, hh],
      [hwTop + thick, hh],
      [hwBot + thick * 0.85, -(hh + thick * 0.85)],
      [-(hwBot + thick * 0.85), -(hh + thick * 0.85)],
    ];

    const vBack = new THREE.Mesh(
      createConformalPolygonPlate(innerTrap, gY, 0.022, m.evalFrontZAtX, 0.018),
      trimDarkMat
    );
    vBack.position.y = gY;
    group.add(vBack);

    const vInsert = new THREE.Mesh(
      createConformalPolygonPlate(innerTrap, gY, 0.048, m.evalFrontZAtX, 0),
      grilleMat
    );
    vInsert.position.y = gY;
    group.add(vInsert);

    const vBezel = new THREE.Mesh(
      createConformalPolygonPlate(vChromeRibbon, gY, 0.036, m.evalFrontZAtX, 0.022),
      chromeMat
    );
    vBezel.position.y = gY;
    group.add(vBezel);
  } else if (sig === 'toyota_hilux_grs') {
    // Thick octagonal matte-black Hilux GR Sport grille surround + bold TOYOTA + GR insert
    const gW = outerW * 0.58;
    const gH = bodyHeight * 0.195;
    const gY = noseCenterY - 0.088;
    const hh = gH * 0.5;
    const ch = 0.055;
    const innerOct: Array<[number, number]> = [
      [-(gW * 0.5 - ch), -hh],
      [gW * 0.5 - ch, -hh],
      [gW * 0.5, -(hh - ch)],
      [gW * 0.5, hh - ch],
      [gW * 0.5 - ch, hh],
      [-(gW * 0.5 - ch), hh],
      [-gW * 0.5, hh - ch],
      [-gW * 0.5, -(hh - ch)],
    ];
    const pad = 0.036;
    const outerOct: Array<[number, number]> = [
      [-(gW * 0.5 - ch + pad * 0.4), -(hh + pad)],
      [gW * 0.5 - ch + pad * 0.4, -(hh + pad)],
      [gW * 0.5 + pad, -(hh - ch + pad * 0.4)],
      [gW * 0.5 + pad, hh - ch + pad * 0.4],
      [gW * 0.5 - ch + pad * 0.4, hh + pad],
      [-(gW * 0.5 - ch + pad * 0.4), hh + pad],
      [-(gW * 0.5 + pad), hh - ch + pad * 0.4],
      [-(gW * 0.5 + pad), -(hh - ch + pad * 0.4)],
    ];

    const octFrame = new THREE.Mesh(
      createConformalFrameRim(outerOct, innerOct, gY, 0.02, m.evalFrontZAtX, 0.03),
      trimDarkMat
    );
    octFrame.position.y = gY;
    group.add(octFrame);

    const gInsert = new THREE.Mesh(
      createConformalPolygonPlate(innerOct, gY, 0.04, m.evalFrontZAtX, 0),
      grilleMat
    );
    gInsert.position.y = gY;
    group.add(gInsert);

    const skidY = sillY + 0.068;
    const skidPts: Array<[number, number]> = [
      [-gW * 0.36, -0.05],
      [gW * 0.36, -0.05],
      [gW * 0.3, 0.05],
      [-gW * 0.3, 0.05],
    ];
    const skid = new THREE.Mesh(
      createConformalPolygonPlate(skidPts, skidY, 0.006, m.evalFrontZAtX, 0.026),
      chromeMat
    );
    skid.position.y = skidY;
    group.add(skid);

    for (const side of [-1, 1]) {
      const hx = side * (gW * 0.42);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.011, 8, 16), recoveryHookMat);
      hook.position.set(hx, sillY + 0.072, m.evalFrontZAtX(hx, sillY + 0.072) + 0.026);
      hook.rotation.x = Math.PI / 2;
      group.add(hook);
    }
  } else if (car.powertrain === 'ev') {
    const slotW = outerW * (sig === 'ev_malaysian' ? 0.56 : 0.48);
    const slotH = bodyHeight * (sig === 'ev_malaysian' ? 0.1 : 0.078);
    const slotY = sillY + slotH * 0.55 + 0.034;
    const shh = slotH * 0.5;
    const slotPts: Array<[number, number]> = [
      [-slotW * 0.52, -shh],
      [slotW * 0.52, -shh],
      [slotW * 0.44, shh],
      [-slotW * 0.44, shh],
    ];
    const slot = new THREE.Mesh(
      createConformalPolygonPlate(slotPts, slotY, 0.022, m.evalFrontZAtX, 0.02),
      trimDarkMat
    );
    slot.position.y = slotY;
    group.add(slot);

    if (sig === 'ev_malaysian') {
      const radar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.072, 0.024), interiorMat);
      radar.position.set(0, slotY, m.evalFrontZAtX(0, slotY) + 0.034);
      group.add(radar);
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.012, 20), chromeMat);
      badge.rotation.x = Math.PI / 2;
      badge.position.set(0, noseCenterY + 0.056, m.evalFrontZAtX(0, noseCenterY + 0.056) + 0.006);
      group.add(badge);
    } else if (sig === 'ev_byd') {
      const bydBadge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.014), chromeMat);
      bydBadge.position.set(0, noseCenterY + 0.042, m.evalFrontZAtX(0, noseCenterY + 0.042) + 0.006);
      group.add(bydBadge);
    } else if (sig === 'ev_ioniq_5n') {
      const visorY = noseCenterY + 0.032;
      const visor = new THREE.Mesh(
        createFittedFasciaBand(outerW * 0.84, 0.068, 0.026, visorY, 0.002, m.evalFrontZAtX),
        trimDarkMat
      );
      visor.position.set(0, visorY, 0);
      group.add(visor);
      for (const side of [-1, 1]) {
        for (let p = 0; p < 4; p++) {
          const pxX = side * (outerW * 0.22 + p * 0.046);
          const px = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.026, 0.02), drlMat);
          px.position.set(pxX, visorY, m.evalFrontZAtX(pxX, visorY) + 0.016);
          group.add(px);
        }
      }
    }
  } else {
    const isHuge = sig === 'toyota_gr' || sig === 'chery_jaecoo' || sig === 'mazda_kodo';
    const gW = outerW * (isHuge ? 0.54 : 0.46);
    const gH = bodyHeight * (sig === 'vw_gti' || sig === 'honda_civic_city' ? 0.085 : 0.14);
    const gY = noseCenterY + 0.02;
    const hh = gH * 0.5;
    const hexPts: Array<[number, number]> = [
      [-gW * 0.42, -hh],
      [gW * 0.42, -hh],
      [gW * 0.52, hh * 0.2],
      [gW * 0.48, hh],
      [-gW * 0.48, hh],
      [-gW * 0.52, hh * 0.2],
    ];
    const gBack = new THREE.Mesh(
      createConformalPolygonPlate(hexPts, gY, 0.022, m.evalFrontZAtX, 0.02),
      trimDarkMat
    );
    gBack.position.y = gY;
    group.add(gBack);
    const gInsert = new THREE.Mesh(
      createConformalPolygonPlate(hexPts, gY, 0.048, m.evalFrontZAtX, 0),
      grilleMat
    );
    gInsert.position.y = gY;
    group.add(gInsert);

    if (sig === 'vw_gti') {
      const sY = gY - gH * 0.4;
      const gtiStripe = new THREE.Mesh(
        createFittedFasciaBand(outerW * 0.84, 0.014, 0.022, sY, 0.028, m.evalFrontZAtX),
        accentMat
      );
      gtiStripe.position.set(0, sY, 0);
      group.add(gtiStripe);
    }

    const damW = outerW * (sig === 'toyota_gr' || sig === 'honda_type_r' ? 0.64 : 0.54);
    const damH = bodyHeight * (sig === 'toyota_gr' ? 0.16 : 0.12);
    const damY = sillY + damH * 0.54 + 0.036;
    const dhh = damH * 0.5;
    const damPts: Array<[number, number]> = [
      [-damW * 0.52, -dhh],
      [damW * 0.52, -dhh],
      [damW * 0.44, dhh],
      [-damW * 0.44, dhh],
    ];
    const damBack = new THREE.Mesh(
      createConformalPolygonPlate(damPts, damY, 0.02, m.evalFrontZAtX, 0.018),
      trimDarkMat
    );
    damBack.position.y = damY;
    group.add(damBack);
    const damFace = new THREE.Mesh(
      createConformalPolygonPlate(damPts, damY, 0.046, m.evalFrontZAtX, 0),
      sig === 'perodua_kancil'
        ? new THREE.MeshStandardMaterial({ map: texSet.intercoolerTex, metalness: 0.78, roughness: 0.28 })
        : intakeMat
    );
    damFace.position.y = damY;
    group.add(damFace);
  }

  // Full-width curved front LED lightbar (e.MAS 7, QV-E, Zeekr, GTI)
  if (v.lightbarFront) {
    const fBarY = noseCenterY + 0.068;
    const fBar = new THREE.Mesh(
      createFittedFasciaBand(outerW * 0.82, 0.014, 0.022, fBarY, 0.014, m.evalFrontZAtX),
      drlMat
    );
    fBar.position.set(0, fBarY, 0);
    group.add(fBar);
  }

  // Swept-Back Angular Optical Headlamps (tapered trapezoid housings wrapping fenders!) + Split EV Pods
  const hlY =
    sig === 'toyota_hilux_grs'
      ? noseCenterY - 0.018
      : sig === 'ev_malaysian'
        ? noseCenterY + 0.068
        : noseCenterY + 0.028;
  const hlW = outerW * (sig === 'ev_malaysian' ? 0.22 : sig === 'ev_byd' ? 0.215 : 0.21);
  const hlH = sig === 'perodua_kancil' ? 0.092 : sig === 'ev_malaysian' ? 0.032 : car.powertrain === 'ev' ? 0.044 : 0.066;

  for (const side of [-1, 1] as const) {
    const hlCenterX = side * (outerW * 0.34);
    const hlInnerX = hlCenterX - side * (hlW * 0.5);
    const hlOuterX = hlCenterX + side * (hlW * 0.52);

    // Swept-back angular trapezoid (narrows sharply toward grille, sweeps UP & outward toward fender!)
    const hlTrapPts: Array<[number, number]> =
      side === 1
        ? [
            [hlInnerX, -hlH * 0.42],
            [hlOuterX, -hlH * 0.14],
            [hlOuterX, hlH * 0.66],
            [hlInnerX, hlH * 0.34],
          ]
        : [
            [hlOuterX, -hlH * 0.14],
            [hlInnerX, -hlH * 0.42],
            [hlInnerX, hlH * 0.34],
            [hlOuterX, hlH * 0.66],
          ];

    const housing = new THREE.Mesh(
      createConformalPolygonPlate(hlTrapPts, hlY, 0.002, m.evalFrontZAtX, 0.02),
      trimDarkMat
    );
    housing.position.y = hlY;
    group.add(housing);

    const hlZCenter = m.evalFrontZAtX(hlCenterX, hlY);
    const dZ = m.evalFrontZAtX(hlCenterX + 0.05, hlY) - m.evalFrontZAtX(hlCenterX - 0.05, hlY);
    const hlYaw = -Math.atan2(dZ, 0.1) * 0.92;
    const opticalGrp = new THREE.Group();
    opticalGrp.position.set(hlCenterX, hlY, hlZCenter + 0.024);
    opticalGrp.rotation.y = hlYaw;
    opticalGrp.rotation.z = side * 0.09;

    if (sig === 'perodua_kancil') {
      const roundLamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), projectorMat);
      roundLamp.scale.set(1, 1, 0.45);
      opticalGrp.add(roundLamp);
    } else if (sig === 'proton_s70_rs' || sig === 'proton_s70_na') {
      for (let d = -1; d <= 1; d++) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.23, 0.011, 0.014), drlMat);
        dash.position.set(d * hlW * 0.27, hlH * 0.28, 0.004);
        opticalGrp.add(dash);
      }
      const proj = new THREE.Mesh(new THREE.SphereGeometry(hlH * 0.24, 14, 10), projectorMat);
      proj.scale.set(1.22, 0.85, 0.46);
      proj.position.set(side * -0.022, -hlH * 0.1, 0.002);
      opticalGrp.add(proj);
    } else if (sig === 'perodua_myvi') {
      for (const px of [-hlW * 0.2, hlW * 0.16]) {
        const pod = new THREE.Mesh(new THREE.SphereGeometry(hlH * 0.24, 14, 10), projectorMat);
        pod.scale.set(1.28, 0.82, 0.46);
        pod.position.set(px, hlH * 0.08, 0.002);
        opticalGrp.add(pod);
      }
      const eyelid = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.9, 0.01, 0.014), chromeMat);
      eyelid.position.set(0, -hlH * 0.3, 0.004);
      opticalGrp.add(eyelid);
    } else if (sig === 'ev_malaysian') {
      // Razor-slim upper EV LED DRL blade only (main beams live in lower bumper pods below!)
      const razorBlade = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.92, 0.014, 0.014), drlMat);
      razorBlade.position.set(0, 0, 0.004);
      opticalGrp.add(razorBlade);
    } else {
      for (const px of [-hlW * 0.18, hlW * 0.16]) {
        const pod = new THREE.Mesh(new THREE.SphereGeometry(hlH * 0.24, 14, 10), projectorMat);
        pod.scale.set(1.18, 0.86, 0.46);
        pod.position.set(px, -hlH * 0.04, 0.002);
        opticalGrp.add(pod);
      }
      const drlBlade = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.88, 0.012, 0.014), drlMat);
      drlBlade.position.set(0, hlH * 0.3, 0.004);
      opticalGrp.add(drlBlade);
    }

    const glow = new THREE.Sprite(hlGlowMat);
    glow.scale.set(0.42, 0.2, 1);
    glow.position.set(0, 0, 0.032);
    opticalGrp.add(glow);
    hlGlowSprites.push(glow);
    group.add(opticalGrp);

    const lens = new THREE.Mesh(
      createConformalPolygonPlate(hlTrapPts, hlY, 0.028, m.evalFrontZAtX, 0),
      lensCoverMat
    );
    lens.position.y = hlY;
    group.add(lens);

    // Angled Trapezoidal Outer Bumper Air-Curtain Pockets & Split EV Main Beam Pods
    const ventX = side * (outerW * 0.365);
    const ventH = bodyHeight * (sig === 'perodua_myvi' || sig === 'ev_malaysian' ? 0.21 : 0.135);
    const ventW = outerW * (sig === 'perodua_myvi' ? 0.13 : 0.12);
    const ventY = sillY + ventH * 0.56 + 0.046;
    const vhw = ventW * 0.5;
    const vhh = ventH * 0.5;
    const pocketPts: Array<[number, number]> = [
      [ventX - vhw * 0.85, -vhh],
      [ventX + vhw * 0.85, -vhh],
      [ventX + vhw, vhh],
      [ventX - vhw, vhh],
    ];
    const pocket = new THREE.Mesh(
      createConformalPolygonPlate(pocketPts, ventY, 0.002, m.evalFrontZAtX, 0.018),
      trimDarkMat
    );
    pocket.position.y = ventY;
    group.add(pocket);

    const ventZ = m.evalFrontZAtX(ventX, ventY);
    const vdZ = m.evalFrontZAtX(ventX + 0.05, ventY) - m.evalFrontZAtX(ventX - 0.05, ventY);
    const ventYaw = -Math.atan2(vdZ, 0.1) * 0.92;

    if (sig === 'perodua_myvi') {
      const fangDrl = new THREE.Mesh(new THREE.BoxGeometry(0.018, ventH * 0.82, 0.018), drlMat);
      fangDrl.position.set(ventX, ventY, ventZ + 0.02);
      fangDrl.rotation.y = ventYaw;
      fangDrl.rotation.z = side * -0.14;
      group.add(fangDrl);
    } else if (sig === 'ev_malaysian') {
      // Split-headlamp main EV projector pods tucked cleanly inside outer vertical pockets!
      for (const py of [ventY + ventH * 0.16, ventY - ventH * 0.1]) {
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), projectorMat);
        pod.scale.set(1.15, 0.78, 0.45);
        pod.position.set(ventX, py, m.evalFrontZAtX(ventX, py) + 0.022);
        pod.rotation.y = ventYaw;
        group.add(pod);
      }
    } else if (sig === 'ev_byd') {
      for (let s = 0; s < 4; s++) {
        const slash = new THREE.Mesh(new THREE.BoxGeometry(ventW * 0.68, 0.01, 0.016), drlMat);
        slash.position.set(ventX, ventY - ventH * 0.32 + s * 0.032, ventZ + 0.022);
        slash.rotation.y = ventYaw;
        slash.rotation.z = side * 0.22;
        group.add(slash);
      }
    } else if (sig === 'proton_s70_rs' || sig === 'proton_s70_na') {
      const outerTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, ventH * 0.86, 0.018),
        sig === 'proton_s70_rs' ? accentMat : chromeMat
      );
      outerTrim.position.set(ventX + side * 0.028, ventY, ventZ + 0.022);
      outerTrim.rotation.y = ventYaw;
      outerTrim.rotation.z = side * 0.16;
      group.add(outerTrim);
    }
  }

  // 7. SURFACE-FITTED PHOTO-ACCURATE REAR FASCIA (Conformed directly to m.evalRearZAtX!)
  const tailTopY = m.evalDeckY(rearTipZ);
  const rearRefW = outerW * (1 - m.rearTaper * 0.82);

  // Curved lower sculpted rear diffuser + 5 aero fins
  const diffW = rearRefW * 0.94;
  const diffH = bodyHeight * 0.125;
  const diffY = sillY + diffH * 0.48 + 0.02;
  const diffuser = new THREE.Mesh(
    createFittedFasciaBand(diffW, diffH, 0.056, diffY, -0.004, m.evalRearZAtX),
    trimDarkMat
  );
  diffuser.position.set(0, diffY, 0);
  group.add(diffuser);

  for (let f = -2; f <= 2; f++) {
    const fx = f * (diffW * 0.17);
    const finStrake = new THREE.Mesh(new THREE.BoxGeometry(0.018, diffH * 0.85, 0.068), trimDarkMat);
    finStrake.position.set(fx, diffY - 0.004, m.evalRearZAtX(fx, diffY) - 0.018);
    group.add(finStrake);
  }

  if (v.bodykit || sig === 'ev_ioniq_5n') {
    const rearTrimMat =
      sig === 'ev_ioniq_5n'
        ? new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25 })
        : accentMat;
    const stripeY = diffY + diffH * 0.52;
    const diffStripe = new THREE.Mesh(
      createFittedFasciaBand(diffW * 0.94, 0.013, 0.024, stripeY, -0.016, m.evalRearZAtX),
      rearTrimMat
    );
    diffStripe.position.set(0, stripeY, 0);
    group.add(diffStripe);
  }

  if (sig === 'toyota_hilux_grs') {
    for (const side of [-1, 1]) {
      const hx = side * (diffW * 0.36);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.011, 8, 16), recoveryHookMat);
      hook.position.set(hx, sillY + 0.06, m.evalRearZAtX(hx, sillY + 0.06) - 0.028);
      hook.rotation.x = Math.PI / 2;
      group.add(hook);
    }
  }

  // Model-specific curved smoked rear lightbar / clusters + additive tail glow sprites
  const hasFullRearBar =
    v.lightbarRear ||
    sig === 'proton_s70_rs' ||
    sig === 'proton_s70_na' ||
    sig === 'ev_byd' ||
    sig === 'ev_malaysian' ||
    sig === 'ev_ioniq_5n';
  const tailBarY = tailTopY - 0.072;

  if (hasFullRearBar) {
    const barW = rearRefW * 0.94;
    const barH = sig === 'ev_byd' ? 0.092 : 0.084;
    const barHousing = new THREE.Mesh(
      createFittedFasciaBand(barW, barH, 0.028, tailBarY, -0.002, m.evalRearZAtX),
      trimDarkMat
    );
    barHousing.position.set(0, tailBarY, 0);
    group.add(barHousing);

    const barFace = new THREE.Mesh(
      createFittedFasciaPlane(barW * 0.98, barH * 0.94, tailBarY, -0.018, m.evalRearZAtX, true),
      rearBarMat
    );
    barFace.position.set(0, tailBarY, 0);
    barFace.rotation.y = Math.PI;
    group.add(barFace);

    const tailLens = new THREE.Mesh(
      createFittedFasciaBand(barW, barH, 0.01, tailBarY, -0.024, m.evalRearZAtX),
      lensCoverMat
    );
    tailLens.position.set(0, tailBarY, 0);
    group.add(tailLens);

    for (const side of [-1, 1]) {
      const gx = side * (barW * 0.34);
      const tGlow = new THREE.Sprite(tlGlowMat);
      tGlow.scale.set(0.54, 0.24, 1);
      tGlow.position.set(gx, tailBarY, m.evalRearZAtX(gx, tailBarY) - 0.048);
      group.add(tGlow);
      tlGlowSprites.push(tGlow);
    }
  } else {
    if (sig === 'proton_x50' || sig === 'proton_x70' || sig === 'proton_saga') {
      const bridge = new THREE.Mesh(
        createFittedFasciaBand(rearRefW * 0.44, 0.032, 0.022, tailBarY, -0.01, m.evalRearZAtX),
        chromeMat
      );
      bridge.position.set(0, tailBarY, 0);
      group.add(bridge);
    }

    for (const side of [-1, 1] as const) {
      const tlX = side * (rearRefW * 0.33);
      const tlZ = m.evalRearZAtX(tlX, tailBarY);
      const tdZ = m.evalRearZAtX(tlX + 0.05, tailBarY) - m.evalRearZAtX(tlX - 0.05, tailBarY);
      const tlGroup = new THREE.Group();
      tlGroup.position.set(tlX, tailBarY, tlZ - 0.004);
      tlGroup.rotation.y = -Math.atan2(tdZ, 0.1) * 0.92;

      const tlH = sig === 'toyota_hilux_grs' ? 0.185 : 0.078;
      const tlW = sig === 'toyota_hilux_grs' ? 0.11 : rearRefW * 0.23;
      tlGroup.add(new THREE.Mesh(new THREE.BoxGeometry(tlW, tlH, 0.034), trimDarkMat));

      const ledMain = new THREE.Mesh(new THREE.BoxGeometry(tlW * 0.86, tlH * 0.46, 0.02), taillightMat);
      ledMain.position.set(0, sig === 'perodua_myvi' ? tlH * 0.15 : 0, -0.014);
      tlGroup.add(ledMain);

      if (sig === 'perodua_myvi') {
        const revStrip = new THREE.Mesh(new THREE.BoxGeometry(tlW * 0.78, tlH * 0.22, 0.02), chromeMat);
        revStrip.position.set(0, -tlH * 0.24, -0.014);
        tlGroup.add(revStrip);
      }

      const lens = new THREE.Mesh(new THREE.BoxGeometry(tlW * 1.02, tlH * 1.02, 0.01), lensCoverMat);
      lens.position.z = -0.022;
      tlGroup.add(lens);

      const tGlow = new THREE.Sprite(tlGlowMat);
      tGlow.scale.set(0.42, 0.24, 1);
      tGlow.position.set(0, 0, -0.044);
      tlGroup.add(tGlow);
      tlGlowSprites.push(tGlow);

      group.add(tlGroup);
    }
  }

  if (sig === 'perodua_myvi' || sig === 'ev_byd') {
    for (const side of [-1, 1]) {
      const rx = side * (rearRefW * 0.4);
      const rY = diffY + 0.11;
      const rVent = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.028), trimDarkMat);
      rVent.position.set(rx, rY, m.evalRearZAtX(rx, rY) - 0.004);
      rVent.rotation.y = -side * 0.26;
      group.add(rVent);
    }
  }

  // 8. Pickup Open Cargo Bed + GR Sports Rollbar (Hilux 2.8 GR-S)
  if (sil.bed) {
    const bedLen = (sil.bed.zEnd - sil.bed.zStart) * v.length;
    const bedZ = (sil.bed.zStart + sil.bed.zEnd) * 0.5 * v.length;
    const bedFloorY = sillY + sil.bed.floorY * bodyHeight;
    const bedTopY = m.evalDeckY(bedZ);

    const bedLiner = new THREE.Mesh(
      new THREE.BoxGeometry(outerW * 0.8, 0.032, bedLen * 0.94),
      matteWellMat
    );
    bedLiner.position.set(0, bedFloorY + 0.016, bedZ);
    group.add(bedLiner);

    for (const side of [-1, 1]) {
      const railCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.062, 0.028, bedLen * 0.95),
        trimDarkMat
      );
      railCap.position.set(side * (outerW * 0.44), bedTopY + 0.02, bedZ);
      group.add(railCap);
    }

    const barZ = sil.bed.zEnd * v.length - 0.08;
    const barTopY = sillY + sil.roofPeakY * bodyHeight - 0.03;
    const barH = Math.max(0.25, barTopY - bedTopY);
    const crossBar = new THREE.Mesh(
      new THREE.BoxGeometry(outerW * 0.8, 0.05, 0.055),
      trimDarkMat
    );
    crossBar.position.set(0, barTopY, barZ);
    group.add(crossBar);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, barH, 0.068), trimDarkMat);
      post.position.set(side * (outerW * 0.37), bedTopY + barH * 0.5, barZ);
      group.add(post);

      const kickBrace = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, barH * 1.16, 0.05),
        trimDarkMat
      );
      kickBrace.position.set(side * (outerW * 0.37), bedTopY + barH * 0.48, barZ - 0.34);
      kickBrace.rotation.x = 0.62;
      group.add(kickBrace);
    }
  }

  // 9. Model-Accurate Spoilers & Wings
  if (sig === 'proton_s70_rs') {
    for (const side of [-1, 1]) {
      const sx = side * (rearRefW * 0.24);
      const halfLip = new THREE.Mesh(new THREE.BoxGeometry(rearRefW * 0.34, 0.022, 0.095), trimDarkMat);
      halfLip.position.set(sx, tailTopY + 0.022, m.evalRearZAtX(sx, tailTopY) + 0.052);
      halfLip.rotation.x = -0.14;
      group.add(halfLip);
    }
  } else if (v.spoiler === 'lip') {
    const lip = new THREE.Mesh(
      createFittedFasciaBand(rearRefW * 0.86, 0.024, 0.09, tailTopY + 0.022, 0.052, m.evalRearZAtX),
      trimDarkMat
    );
    lip.position.set(0, tailTopY + 0.022, 0);
    group.add(lip);
  } else if (v.spoiler === 'roof') {
    const isUpright =
      car.bodyType === 'kei' || car.bodyType === 'suv' || car.bodyType === 'mpv' || car.bodyType === 'pickup';
    const wingW = cabinBaseWidth * (1 - (isUpright ? 0.13 : 0.21)) * 0.96;
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(wingW, 0.036, 0.2),
      v.roofColor || sig === 'perodua_myvi' ? trimDarkMat : bodyMaterial
    );
    wing.position.set(0, roofRearYAbs + 0.034, roofRearZAbs - 0.06);
    wing.rotation.x = -0.1;
    group.add(wing);
  } else if (v.spoiler === 'gt') {
    const isHatch = car.bodyType === 'hatchback';
    const wingZ = isHatch ? roofRearZAbs - 0.08 : m.evalRearZAtX(0, tailTopY) + 0.08;
    const baseWingY = isHatch ? roofRearYAbs + 0.02 : tailTopY + 0.026;
    const wingH = isHatch ? 0.13 : 0.22;

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(outerW * 0.92, 0.03, 0.22),
      trimDarkMat
    );
    blade.position.set(0, baseWingY + wingH, wingZ);
    blade.rotation.x = -0.12;
    group.add(blade);

    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.26), accentMat);
      endplate.position.set(side * (outerW * 0.46), baseWingY + wingH, wingZ);
      group.add(endplate);

      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.028, wingH, 0.1), trimDarkMat);
      upright.position.set(side * (outerW * 0.22), baseWingY + wingH * 0.5, wingZ + 0.03);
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
    const outerPipeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.14, 18);
    outerPipeGeo.rotateX(Math.PI / 2);
    const innerBoreGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.146, 16);
    innerBoreGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < exhaustOffsets.length; i++) {
      const ox = exhaustOffsets[i];
      const sc = v.tripleCenterExhaust && i === 1 ? 1.25 : 1;
      const tipGroup = new THREE.Group();
      tipGroup.position.set(ox, sillY + 0.055, m.evalRearZAtX(ox, sillY + 0.055) - 0.012);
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
    fg.position.set(ox, sillY + 0.055, m.evalRearZAtX(ox, sillY + 0.055) - 0.085);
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
      s.position.set(flameOffsets[0], sillY + 0.1, rearTipZ - 0.32);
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
    evGlowPlane.position.set(0, 0.025, rearTipZ - 0.16);
    group.add(evGlowPlane);
  }

  // 12. Surface-Seated Malaysian License Plates
  let plateTex = createPlateTexture(plateText);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateGeo = new THREE.PlaneGeometry(0.48, 0.118);
  const plateFrameGeo = new THREE.BoxGeometry(0.505, 0.135, 0.02);

  const frontPlateY = sig === 'toyota_hilux_grs' ? sillY + 0.15 : sillY + 0.14;
  const frontPlateZ = m.evalFrontZAtX(0, frontPlateY) + 0.05;
  const frontPlateFrame = new THREE.Mesh(plateFrameGeo, trimDarkMat);
  frontPlateFrame.position.set(0, frontPlateY, frontPlateZ);
  group.add(frontPlateFrame);
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, frontPlateY, frontPlateZ + 0.012);
  group.add(frontPlate);

  const rearPlateY = diffY + diffH * 0.5 + 0.105;
  const rearPlateZ = m.evalRearZAtX(0, rearPlateY) - 0.016;
  const rearPlateFrame = new THREE.Mesh(plateFrameGeo, trimDarkMat);
  rearPlateFrame.position.set(0, rearPlateY, rearPlateZ);
  group.add(rearPlateFrame);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, rearPlateY, rearPlateZ - 0.012);
  rearPlate.rotation.y = Math.PI;
  group.add(rearPlate);

  // 13. Flush Deep-Concave Forged Alloy Wheels + Wheel-Well Liners + Subtle Cladding Flares
  const wheels: THREE.Object3D[] = [];
  const halfTrack = outerW * 0.5 - v.wheelWidth * 0.4;
  const wheelStyle: WheelStyle =
    v.wheelStyle ?? (car.powertrain === 'ev' ? 'ev_turbine' : 'five_spoke');
  const darkRim =
    sig === 'honda_type_r' ||
    sig === 'toyota_gr' ||
    sig === 'proton_r3_wira' ||
    sig === 'toyota_hilux_grs' ||
    sig === 'ev_ioniq_5n';

  const flareArcSpan = Math.PI + 2 * m.archAlphaRad;
  const isCladArch =
    sig === 'toyota_hilux_grs' ||
    car.bodyType === 'suv' ||
    sig === 'ev_ioniq_5n';

  const linerGeo = new THREE.CylinderGeometry(
    m.visualArchR * 0.99,
    m.visualArchR * 0.99,
    v.wheelWidth * 1.24,
    24,
    1,
    true,
    -m.archAlphaRad,
    flareArcSpan
  );
  linerGeo.rotateZ(Math.PI / 2);

  const innerDrumGeo = new THREE.CircleGeometry(
    m.visualArchR * 0.985,
    24,
    -m.archAlphaRad,
    flareArcSpan
  );
  innerDrumGeo.rotateY(Math.PI / 2);

  const flareTube = sig === 'toyota_hilux_grs' ? 0.036 : 0.024;
  const flareGeo = isCladArch
    ? new THREE.TorusGeometry(m.visualArchR + flareTube * 0.12, flareTube, 8, 28, flareArcSpan)
    : null;
  if (flareGeo) {
    flareGeo.rotateZ(-m.archAlphaRad);
    flareGeo.rotateY(Math.PI / 2);
  }

  const wheelPositions: Array<[number, number, boolean]> = [
    [-halfTrack, frontAxleZ, true],
    [halfTrack, frontAxleZ, false],
    [-halfTrack, rearAxleZ, true],
    [halfTrack, rearAxleZ, false],
  ];

  for (const [wx, wz, mirrorLeft] of wheelPositions) {
    const sideSign = mirrorLeft ? -1 : 1;

    const liner = new THREE.Mesh(linerGeo, matteWellMat);
    liner.position.set(wx * 0.93, v.wheelRadius, wz);
    group.add(liner);

    const innerWall = new THREE.Mesh(innerDrumGeo, matteWellMat);
    innerWall.position.set(sideSign * (Math.abs(wx) - v.wheelWidth * 0.6), v.wheelRadius, wz);
    group.add(innerWall);

    if (flareGeo) {
      const flare = new THREE.Mesh(flareGeo, trimDarkMat);
      flare.position.set(sideSign * (outerW * 0.5 + 0.01), v.wheelRadius, wz);
      group.add(flare);
    }

    const { root, spinGroup } = createDetailedWheel(
      v.wheelRadius,
      v.wheelWidth,
      wheelStyle,
      v.caliperColor,
      darkRim,
      texSet.tireTex,
      texSet.rotorTex
    );
    root.position.set(wx, v.wheelRadius, wz);
    if (mirrorLeft) root.rotation.y = Math.PI;
    group.add(root);
    wheels.push(spinGroup);
  }

  // Volumetric high-beam headlight cones fanning forward (+Z) with smooth alpha falloff
  const highBeamCones: THREE.Mesh[] = [];
  const highBeamTex = createHighBeamGradientTexture();
  const highBeamConeGeo = new THREE.CylinderGeometry(1.45, 0.12, 20, 16, 1, true);
  highBeamConeGeo.rotateX(Math.PI / 2);
  highBeamConeGeo.translate(0, 0, 10);
  const highBeamConeMat = new THREE.MeshBasicMaterial({
    map: highBeamTex,
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  for (const side of [-1, 1]) {
    const beamX = side * outerW * 0.34;
    const beamY = noseCenterY + 0.05;
    const beamZ = m.evalFrontZAtX(beamX, beamY) + 0.04;
    const cone = new THREE.Mesh(highBeamConeGeo, highBeamConeMat);
    cone.scale.set(1.0, 0.24, 1.0);
    cone.position.set(beamX, beamY, beamZ);
    cone.visible = false;
    group.add(cone);
    highBeamCones.push(cone);
  }
  let highBeamOn = false;

  return {
    group,
    wheels,
    bodyMaterial,
    setPaint(hex: string) {
      bodyMaterial.color.set(hex);
      texSet.setPaintTint(hex);
    },
    setPlate(newPlate: string) {
      const nextTex = createPlateTexture(newPlate);
      plateMat.map = nextTex;
      plateMat.needsUpdate = true;
      plateTex.dispose();
      plateTex = nextTex;
    },
    setBraking(braking: boolean) {
      taillightMat.emissiveIntensity = braking ? 5.6 : 2.8;
      rearBarMat.emissiveIntensity = braking ? 2.8 : 1.45;
      tlGlowMat.opacity = braking ? 0.6 : 0.2;
    },
    setHighBeam(active: boolean) {
      highBeamOn = active;
      for (const cone of highBeamCones) {
        cone.visible = active;
      }
      drlMat.emissiveIntensity = active ? 5.6 : 3.4;
      projectorMat.emissiveIntensity = active ? 7.2 : 3.2;
      hlGlowMat.opacity = active ? 0.88 : 0.22;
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
            sm.position.z = rearTipZ - 0.2 - drift * 1.35;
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

      hlGlowMat.opacity = highBeamOn ? 0.88 : boosting ? 0.44 : 0.22;
      void hlGlowSprites;
      void tlGlowSprites;
    },
    dispose() {
      texSet.dispose();
      disposeObject3D(group);
    },
  };
}
