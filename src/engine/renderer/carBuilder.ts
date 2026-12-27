import * as THREE from 'three';
import type { BodyType, CarSpec } from '../../types';
import { disposeObject3D } from './dispose';

export interface ProceduralCarHandle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  bodyMaterial: THREE.MeshStandardMaterial;
  setPaint: (hex: string) => void;
  setPlate: (plateText: string) => void;
  setRevVisuals: (
    rpmNorm: number,
    throttle: number,
    boostBar: number,
    flameIntensity: number,
    evActiveExhaust?: boolean
  ) => void;
  dispose: () => void;
}

interface ProfilePoints {
  body: Array<[number, number]>;
  glass: Array<[number, number]>;
  hoodFrontZ: number;
  noseY: number;
  rearZ: number;
  tailY: number;
  roofZStart: number;
  roofZEnd: number;
  roofY: number;
  bed?: {
    zStart: number;
    zEnd: number;
    floorY: number;
    wallY: number;
  };
}

/**
 * Generates normalized side-profile polygons in (z, y) coordinates where
 * z ∈ [-0.5, +0.5] (+0.5 is front bumper) and y is normalized from groundClearance (0) to height (1).
 */
function getBodyProfile(bodyType: BodyType): ProfilePoints {
  switch (bodyType) {
    case 'kei':
      return {
        body: [
          [-0.49, 0.04],
          [0.49, 0.04],
          [0.5, 0.25],
          [0.46, 0.44],
          [0.24, 0.48],
          [0.1, 0.94],
          [-0.41, 0.95],
          [-0.48, 0.56],
          [-0.5, 0.26],
        ],
        glass: [
          [0.21, 0.51],
          [0.08, 0.87],
          [-0.37, 0.87],
          [-0.42, 0.53],
        ],
        hoodFrontZ: 0.48,
        noseY: 0.4,
        rearZ: -0.49,
        tailY: 0.48,
        roofZStart: -0.39,
        roofZEnd: 0.09,
        roofY: 0.94,
      };

    case 'hatchback':
      return {
        body: [
          [-0.48, 0.04],
          [0.47, 0.04],
          [0.5, 0.22],
          [0.46, 0.41],
          [0.21, 0.47],
          [0.02, 0.92],
          [-0.35, 0.93],
          [-0.47, 0.52],
          [-0.5, 0.26],
        ],
        glass: [
          [0.17, 0.5],
          [0.01, 0.85],
          [-0.32, 0.85],
          [-0.41, 0.53],
        ],
        hoodFrontZ: 0.48,
        noseY: 0.37,
        rearZ: -0.49,
        tailY: 0.47,
        roofZStart: -0.34,
        roofZEnd: 0.01,
        roofY: 0.93,
      };

    case 'fastback':
      return {
        body: [
          [-0.48, 0.04],
          [0.48, 0.04],
          [0.5, 0.2],
          [0.46, 0.36],
          [0.19, 0.45],
          [-0.02, 0.9],
          [-0.25, 0.86],
          [-0.47, 0.5],
          [-0.5, 0.26],
        ],
        glass: [
          [0.15, 0.49],
          [-0.02, 0.82],
          [-0.23, 0.79],
          [-0.4, 0.52],
        ],
        hoodFrontZ: 0.48,
        noseY: 0.32,
        rearZ: -0.49,
        tailY: 0.45,
        roofZStart: -0.24,
        roofZEnd: -0.02,
        roofY: 0.89,
      };

    case 'suv':
      return {
        body: [
          [-0.48, 0.04],
          [0.47, 0.04],
          [0.5, 0.28],
          [0.47, 0.49],
          [0.2, 0.53],
          [0.04, 0.94],
          [-0.37, 0.94],
          [-0.47, 0.58],
          [-0.5, 0.3],
        ],
        glass: [
          [0.16, 0.56],
          [0.03, 0.87],
          [-0.33, 0.87],
          [-0.42, 0.58],
        ],
        hoodFrontZ: 0.48,
        noseY: 0.45,
        rearZ: -0.49,
        tailY: 0.54,
        roofZStart: -0.36,
        roofZEnd: 0.03,
        roofY: 0.94,
      };

    case 'mpv':
      return {
        body: [
          [-0.49, 0.04],
          [0.47, 0.04],
          [0.5, 0.25],
          [0.46, 0.44],
          [0.28, 0.5],
          [0.12, 0.94],
          [-0.41, 0.94],
          [-0.49, 0.56],
          [-0.5, 0.26],
        ],
        glass: [
          [0.24, 0.53],
          [0.1, 0.87],
          [-0.38, 0.87],
          [-0.44, 0.56],
        ],
        hoodFrontZ: 0.48,
        noseY: 0.4,
        rearZ: -0.49,
        tailY: 0.52,
        roofZStart: -0.4,
        roofZEnd: 0.11,
        roofY: 0.94,
      };

    case 'pickup':
      return {
        body: [
          [-0.49, 0.06],
          [0.47, 0.06],
          [0.5, 0.32],
          [0.47, 0.52],
          [0.2, 0.54],
          [0.09, 0.95],
          [-0.14, 0.95],
          [-0.16, 0.54],
          [-0.48, 0.54],
          [-0.5, 0.3],
        ],
        glass: [
          [0.16, 0.57],
          [0.07, 0.88],
          [-0.11, 0.88],
          [-0.12, 0.57],
        ],
        hoodFrontZ: 0.48,
        noseY: 0.46,
        rearZ: -0.49,
        tailY: 0.48,
        roofZStart: -0.14,
        roofZEnd: 0.08,
        roofY: 0.95,
        bed: {
          zStart: -0.48,
          zEnd: -0.17,
          floorY: 0.38,
          wallY: 0.54,
        },
      };

    case 'sedan':
    default:
      return {
        body: [
          [-0.48, 0.04],
          [0.48, 0.04],
          [0.5, 0.22],
          [0.46, 0.38],
          [0.2, 0.46],
          [0.04, 0.92],
          [-0.22, 0.92],
          [-0.36, 0.54],
          [-0.48, 0.48],
          [-0.5, 0.25],
        ],
        glass: [
          [0.16, 0.5],
          [0.03, 0.85],
          [-0.2, 0.85],
          [-0.32, 0.53],
        ],
        hoodFrontZ: 0.48,
        noseY: 0.34,
        rearZ: -0.49,
        tailY: 0.45,
        roofZStart: -0.21,
        roofZEnd: 0.03,
        roofY: 0.92,
      };
  }
}

export function createPlateTexture(plateText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Classic Malaysian black plate with crisp white text and silver border
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

    const text = (plateText.trim() || 'W 2026 A').toUpperCase().slice(0, 10);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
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
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 128, 18, 64, 128, 118);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function makeExtrudedSideGeometry(
  pts: Array<[number, number]>,
  length: number,
  bodyHeight: number,
  baseY: number,
  extrudeWidth: number,
  bevelSize: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Shape uses (x = +z, y = height) and after rotateY(-Math.PI/2) shape.x maps to +Z.
  pts.forEach(([nz, ny], i) => {
    const sx = nz * length;
    const sy = baseY + ny * bodyHeight;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeWidth,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize: bevelSize,
    bevelSegments: 2,
    curveSegments: 4,
  });
  // Center along extrusion depth (Z before rotate -> X after rotate)
  geo.translate(0, 0, -extrudeWidth / 2);
  // Rotate so shape's +X aligns with world +Z
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createWheel(
  radius: number,
  width: number,
  caliperColor: string,
  accentMat: THREE.MeshStandardMaterial
): THREE.Group {
  const wheelGroup = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.9,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.35,
    metalness: 0.85,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    roughness: 0.35,
    metalness: 0.55,
  });

  // Tire cylinder (axis along X)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheelGroup.add(tire);

  // Outer alloy rim face
  const rimRadius = radius * 0.67;
  const rimBarrelGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width + 0.014, 20);
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const rimBarrel = new THREE.Mesh(rimBarrelGeo, accentMat);
  wheelGroup.add(rimBarrel);

  // Metallic lip ring on outer side (mirrored via rotation at parent)
  const lipGeo = new THREE.TorusGeometry(rimRadius * 0.96, radius * 0.045, 8, 20);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.x = width * 0.48;
  wheelGroup.add(lip);

  // 5-spoke sporty alloy design
  const spokeGeo = new THREE.BoxGeometry(0.025, rimRadius * 1.85, radius * 0.14);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.position.x = width * 0.47;
    spoke.rotation.x = angle;
    wheelGroup.add(spoke);
  }

  // Center cap
  const capGeo = new THREE.CylinderGeometry(radius * 0.15, radius * 0.15, 0.03, 12);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, caliperMat);
  cap.position.x = width * 0.49;
  wheelGroup.add(cap);

  // Brake rotor disc + caliper inside wheel
  const discGeo = new THREE.CylinderGeometry(rimRadius * 0.72, rimRadius * 0.72, 0.04, 16);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = width * 0.22;
  wheelGroup.add(disc);

  const caliperGeo = new THREE.BoxGeometry(0.06, radius * 0.34, radius * 0.22);
  const caliper = new THREE.Mesh(caliperGeo, caliperMat);
  caliper.position.set(width * 0.28, radius * 0.24, radius * 0.24);
  wheelGroup.add(caliper);

  return wheelGroup;
}

export function buildProceduralCar(
  car: CarSpec,
  paintHex: string,
  plateText: string
): ProceduralCarHandle {
  const group = new THREE.Group();
  const v = car.visual;
  const profile = getBodyProfile(car.bodyType);

  const baseY = v.groundClearance;
  const bodyHeight = Math.max(0.95, v.height - baseY);
  const bodyWidth = v.width - (v.widebody ? 0.12 : 0.08);
  const bevel = 0.055;

  // Shared materials
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: paintHex,
    metalness: 0.62,
    roughness: 0.22,
  });

  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.55,
    metalness: 0.35,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: v.accentColor,
    roughness: 0.35,
    metalness: 0.55,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x091322,
    roughness: 0.08,
    metalness: 0.92,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.95,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf0f9ff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });

  const drlCyanMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: car.powertrain === 'ev' ? 0x06b6d4 : 0xbae6fd,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 2.1,
    roughness: 0.15,
  });

  // Ground contact shadow
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(v.width * 1.32, v.length * 1.18),
    shadowMat
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  group.add(shadowPlane);

  // Main extruded body silhouette
  const bodyGeo = makeExtrudedSideGeometry(
    profile.body,
    v.length,
    bodyHeight,
    baseY,
    bodyWidth,
    bevel
  );
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMaterial);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Optional contrasting roof cap (e.g., Ativa, Iriz Active, GR Yaris, GR Corolla, Smart #1 Brabus, Zeekr X)
  if (v.roofColor) {
    const roofMat = new THREE.MeshStandardMaterial({
      color: v.roofColor,
      metalness: 0.45,
      roughness: 0.28,
    });
    const roofLen = (profile.roofZEnd - profile.roofZStart) * v.length * 0.98;
    const roofZ = ((profile.roofZEnd + profile.roofZStart) * 0.5) * v.length;
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth * 0.94, 0.055, roofLen),
      roofMat
    );
    roofCap.position.set(0, baseY + profile.roofY * bodyHeight + 0.032, roofZ);
    group.add(roofCap);
  }

  // Greenhouse / side glass band slightly wider than body core for clean wrap-around windows
  const glassGeo = makeExtrudedSideGeometry(
    profile.glass,
    v.length,
    bodyHeight,
    baseY,
    bodyWidth + bevel * 2 + 0.012,
    0.01
  );
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  group.add(glassMesh);

  // Pickup open cargo bed liner + motorsport rollbar
  if (profile.bed) {
    const bedLen = (profile.bed.zEnd - profile.bed.zStart) * v.length;
    const bedZ = ((profile.bed.zStart + profile.bed.zEnd) * 0.5) * v.length;
    const bedLiner = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth * 0.88, 0.06, bedLen * 0.92),
      trimDarkMat
    );
    bedLiner.position.set(0, baseY + profile.bed.wallY * bodyHeight + 0.035, bedZ);
    group.add(bedLiner);

    // Sports bar / rollbar behind cab
    const barZ = profile.bed.zEnd * v.length - 0.08;
    const barTopY = baseY + profile.roofY * bodyHeight - 0.02;
    const barBaseY = baseY + profile.bed.wallY * bodyHeight + 0.04;
    const barH = barTopY - barBaseY;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.84, 0.06, 0.06), trimDarkMat);
    topBar.position.set(0, barTopY, barZ);
    group.add(topBar);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, barH, 0.08), trimDarkMat);
      post.position.set(side * (bodyWidth * 0.4), barBaseY + barH / 2, barZ);
      group.add(post);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.05, barH * 1.15, 0.06), trimDarkMat);
      brace.position.set(side * (bodyWidth * 0.4), barBaseY + barH * 0.46, barZ - 0.34);
      brace.rotation.x = 0.62;
      group.add(brace);
    }
  }

  // Dark lower chassis floor / rocker skirt
  const underbody = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth * 0.98, 0.08, v.length * 0.96),
    trimDarkMat
  );
  underbody.position.set(0, baseY + 0.04, 0);
  group.add(underbody);

  // Sporty bodykit: front splitter, side skirts, rear diffuser
  if (v.bodykit) {
    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.99, 0.045, 0.24),
      trimDarkMat
    );
    splitter.position.set(0, baseY + 0.02, v.length * 0.5 + 0.01);
    group.add(splitter);

    const splitterAccent = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.96, 0.018, 0.05),
      accentMat
    );
    splitterAccent.position.set(0, baseY + 0.028, v.length * 0.5 + 0.115);
    group.add(splitterAccent);

    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.07, v.wheelbase * 0.88),
        trimDarkMat
      );
      skirt.position.set(side * (v.width * 0.48), baseY + 0.035, 0);
      group.add(skirt);

      const skirtPin = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, 0.018, v.wheelbase * 0.84),
        accentMat
      );
      skirtPin.position.set(side * (v.width * 0.525), baseY + 0.04, 0);
      group.add(skirtPin);
    }

    const diffuser = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.9, 0.13, 0.16),
      trimDarkMat
    );
    diffuser.position.set(0, baseY + 0.08, -v.length * 0.5 - 0.01);
    group.add(diffuser);
  }

  // Front fascia (grille style)
  const frontZ = v.length * 0.5 + bevel * 0.92;
  const noseAbsY = baseY + profile.noseY * bodyHeight;
  if (v.grilleStyle === 'ev_closed') {
    const lowerIntake = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.62, 0.13, 0.06),
      trimDarkMat
    );
    lowerIntake.position.set(0, baseY + 0.16, frontZ);
    group.add(lowerIntake);

    const trimLine = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.58, 0.02, 0.05),
      accentMat
    );
    trimLine.position.set(0, baseY + 0.24, frontZ + 0.005);
    group.add(trimLine);
  } else if (v.grilleStyle === 'rugged') {
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.6, 0.34, 0.08),
      trimDarkMat
    );
    grille.position.set(0, noseAbsY - 0.16, frontZ);
    group.add(grille);

    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(v.width * 0.54, 0.032, 0.09),
        chromeMat
      );
      slat.position.set(0, noseAbsY - 0.06 - i * 0.1, frontZ + 0.006);
      group.add(slat);
    }
  } else if (v.grilleStyle === 'slat') {
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.56, 0.2, 0.07),
      trimDarkMat
    );
    grille.position.set(0, noseAbsY - 0.12, frontZ);
    group.add(grille);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.54, 0.028, 0.08),
      chromeMat
    );
    bar.position.set(0, noseAbsY - 0.08, frontZ + 0.004);
    group.add(bar);
  } else {
    // Mesh sporty grille
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.66, 0.22, 0.07),
      trimDarkMat
    );
    grille.position.set(0, noseAbsY - 0.14, frontZ);
    group.add(grille);
  }

  // Headlights + optional front LED lightbar
  const hlY = noseAbsY - 0.02;
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.21, 0.075, 0.09),
      headlightMat
    );
    hl.position.set(side * (v.width * 0.34), hlY, frontZ - 0.02);
    group.add(hl);
  }
  if (v.lightbarFront) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.86, 0.026, 0.065),
      drlCyanMat
    );
    bar.position.set(0, hlY + 0.028, frontZ + 0.005);
    group.add(bar);
  }

  // Taillights + optional rear LED lightbar
  const rearZ = -v.length * 0.5 - bevel * 0.92;
  const tailAbsY = baseY + profile.tailY * bodyHeight;
  for (const side of [-1, 1]) {
    const tl = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.24, 0.08, 0.08),
      taillightMat
    );
    tl.position.set(side * (v.width * 0.33), tailAbsY, rearZ + 0.01);
    group.add(tl);
  }
  if (v.lightbarRear) {
    const rBar = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.88, 0.032, 0.06),
      taillightMat
    );
    rBar.position.set(0, tailAbsY + 0.01, rearZ + 0.004);
    group.add(rBar);
  }

  // Side mirrors
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.09, 0.16),
      v.roofColor ? trimDarkMat : bodyMaterial
    );
    mirror.position.set(
      side * (v.width * 0.52),
      baseY + bodyHeight * 0.56,
      v.length * 0.15
    );
    group.add(mirror);
  }

  // Spoilers
  if (v.spoiler === 'lip') {
    const lip = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth * 0.92, 0.04, 0.12),
      trimDarkMat
    );
    lip.position.set(0, tailAbsY + 0.09, rearZ + 0.12);
    group.add(lip);
  } else if (v.spoiler === 'roof') {
    const roofWing = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth * 0.88, 0.055, 0.2),
      v.roofColor ? trimDarkMat : bodyMaterial
    );
    roofWing.position.set(
      0,
      baseY + profile.roofY * bodyHeight + 0.025,
      profile.roofZStart * v.length - 0.04
    );
    roofWing.rotation.x = 0.12;
    group.add(roofWing);
  } else if (v.spoiler === 'gt') {
    const wingZ = car.bodyType === 'hatchback' || car.bodyType === 'fastback'
      ? profile.roofZStart * v.length - 0.06
      : rearZ + 0.18;
    const baseWingY = car.bodyType === 'hatchback'
      ? baseY + profile.roofY * bodyHeight + 0.02
      : tailAbsY + 0.1;
    const wingHeight = car.bodyType === 'hatchback' ? 0.12 : 0.22;

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(v.width * 0.96, 0.04, 0.22),
      trimDarkMat
    );
    blade.position.set(0, baseWingY + wingHeight, wingZ);
    blade.rotation.x = 0.12;
    group.add(blade);

    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, 0.14, 0.28),
        accentMat
      );
      endplate.position.set(side * (v.width * 0.48), baseWingY + wingHeight, wingZ);
      group.add(endplate);

      const upright = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, wingHeight, 0.1),
        trimDarkMat
      );
      upright.position.set(side * (v.width * 0.26), baseWingY + wingHeight * 0.5, wingZ + 0.02);
      group.add(upright);
    }
  }

  // Exhaust tips + procedural rev flames / diesel boost smoke / EV diffuser arc
  const exhaustOffsets: number[] =
    v.exhaustCount === 1
      ? [bodyWidth * 0.28]
      : v.exhaustCount === 2
        ? [-bodyWidth * 0.28, bodyWidth * 0.28]
        : v.exhaustCount === 4
          ? [-bodyWidth * 0.34, -bodyWidth * 0.23, bodyWidth * 0.23, bodyWidth * 0.34]
          : [-bodyWidth * 0.26, bodyWidth * 0.26]; // virtual tips for EV N-Active exhaust flames

  if (v.exhaustCount > 0) {
    const pipeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.14, 14);
    pipeGeo.rotateX(Math.PI / 2);
    for (const ox of exhaustOffsets) {
      const pipe = new THREE.Mesh(pipeGeo, chromeMat);
      pipe.position.set(ox, baseY + 0.11, rearZ - 0.02);
      group.add(pipe);
    }
  }

  const flameGroups: THREE.Group[] = [];
  const smokeMeshes: THREE.Mesh[] = [];
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff6a00,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerConeGeo = new THREE.ConeGeometry(0.075, 0.56, 10);
  outerConeGeo.rotateX(-Math.PI / 2);
  outerConeGeo.translate(0, 0, -0.28);
  const innerConeGeo = new THREE.ConeGeometry(0.042, 0.34, 8);
  innerConeGeo.rotateX(-Math.PI / 2);
  innerConeGeo.translate(0, 0, -0.17);

  for (const ox of exhaustOffsets) {
    const fg = new THREE.Group();
    fg.position.set(ox, baseY + 0.11, rearZ - 0.09);
    const outer = new THREE.Mesh(outerConeGeo, flameOuterMat);
    const inner = new THREE.Mesh(innerConeGeo, flameInnerMat);
    fg.add(outer, inner);
    fg.visible = false;
    group.add(fg);
    flameGroups.push(fg);
  }

  // Dark diesel boost smoke spheres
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
      s.position.set(exhaustOffsets[0], baseY + 0.14 + i * 0.08, rearZ - 0.25 - i * 0.32);
      s.visible = false;
      group.add(s);
      smokeMeshes.push(s);
    }
  }

  // Subtle cyan under-diffuser glow for EV surge / revving
  const evGlowMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  let evGlowPlane: THREE.Mesh | null = null;
  if (car.powertrain === 'ev') {
    evGlowPlane = new THREE.Mesh(new THREE.PlaneGeometry(v.width * 0.72, 0.55), evGlowMat);
    evGlowPlane.rotation.x = -Math.PI / 2;
    evGlowPlane.position.set(0, 0.025, rearZ - 0.12);
    group.add(evGlowPlane);
  }

  // Malaysian license plates (front & rear)
  let plateTex = createPlateTexture(plateText);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateGeo = new THREE.PlaneGeometry(0.5, 0.125);

  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, baseY + 0.21, frontZ + 0.045);
  group.add(frontPlate);

  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, tailAbsY - 0.12, rearZ - 0.042);
  rearPlate.rotation.y = Math.PI;
  group.add(rearPlate);

  // Wheels & optional widebody arches
  const wheels: THREE.Object3D[] = [];
  const halfTrack = v.width * 0.5 - v.wheelWidth * 0.36;
  const frontAxleZ = v.wheelbase * 0.5;
  const rearAxleZ = -v.wheelbase * 0.5;

  const wheelPositions: Array<[number, number, boolean]> = [
    [-halfTrack, frontAxleZ, true],
    [halfTrack, frontAxleZ, false],
    [-halfTrack, rearAxleZ, true],
    [halfTrack, rearAxleZ, false],
  ];

  for (const [wx, wz, mirrorLeft] of wheelPositions) {
    // Dark wheel well arch liner behind tire so wheel feels recessed
    const wellGeo = new THREE.CylinderGeometry(v.wheelRadius * 1.12, v.wheelRadius * 1.12, v.wheelWidth * 1.25, 16);
    wellGeo.rotateZ(Math.PI / 2);
    const well = new THREE.Mesh(wellGeo, trimDarkMat);
    well.position.set(wx * 0.94, v.wheelRadius + 0.01, wz);
    group.add(well);

    // Widebody flare arch
    if (v.widebody) {
      const flareGeo = new THREE.TorusGeometry(v.wheelRadius * 1.1, 0.045, 8, 16, Math.PI);
      flareGeo.rotateY(Math.PI / 2);
      const flare = new THREE.Mesh(flareGeo, bodyMaterial);
      flare.position.set(
        (mirrorLeft ? -1 : 1) * (v.width * 0.49),
        v.wheelRadius,
        wz
      );
      group.add(flare);
    }

    const wheel = createWheel(v.wheelRadius, v.wheelWidth, v.caliperColor, accentMat);
    wheel.position.set(wx, v.wheelRadius, wz);
    if (mirrorLeft) {
      wheel.rotation.y = Math.PI;
    }
    group.add(wheel);
    wheels.push(wheel);
  }

  return {
    group,
    wheels,
    bodyMaterial,
    setPaint(hex: string) {
      bodyMaterial.color.set(hex);
    },
    setPlate(newPlate: string) {
      const nextTex = createPlateTexture(newPlate);
      plateMat.map = nextTex;
      plateMat.needsUpdate = true;
      plateTex.dispose();
      plateTex = nextTex;
    },
    setRevVisuals(rpmNorm, throttle, boostBar, flameIntensity, evActiveExhaust = false) {
      const shakeAmp = Math.max(0, throttle * rpmNorm * 0.006 + flameIntensity * 0.01);
      const t = performance.now() * 0.06;
      group.position.y = Math.sin(t * 2.1) * shakeAmp;
      group.rotation.z =
        Math.sin(t * 1.3) * shakeAmp * 0.9 -
        throttle * (car.powertrain === 'ev' ? 0.004 : 0.016);

      const showFlames =
        flameIntensity > 0.05 && (car.powertrain !== 'ev' || evActiveExhaust);
      for (let i = 0; i < flameGroups.length; i++) {
        const fg = flameGroups[i];
        fg.visible = showFlames;
        if (showFlames) {
          const flicker = 0.72 + Math.abs(Math.sin(t * 3.1 + i * 2.2)) * 0.55;
          const s = flameIntensity * flicker * (0.75 + Math.min(0.8, boostBar * 0.35));
          fg.scale.set(0.85 + s * 0.3, 0.85 + s * 0.3, s);
        }
      }
      if (showFlames) {
        flameOuterMat.opacity = Math.min(0.95, flameIntensity * 0.95);
        flameInnerMat.opacity = Math.min(1, flameIntensity * 1.05);
      }

      if (smokeMeshes.length > 0) {
        const smokeStrength = Math.max(0, throttle * (0.25 + boostBar * 0.55) * rpmNorm);
        smokeMat.opacity = Math.min(0.65, smokeStrength * 0.75);
        for (let i = 0; i < smokeMeshes.length; i++) {
          const sm = smokeMeshes[i];
          sm.visible = smokeStrength > 0.08;
          if (sm.visible) {
            const drift = ((performance.now() * 0.002 + i * 0.33) % 1);
            sm.position.z = rearZ - 0.22 - drift * 1.35;
            sm.position.y = baseY + 0.14 + drift * 0.42;
            const sc = 0.65 + drift * 1.6;
            sm.scale.set(sc, sc, sc);
          }
        }
      }

      if (evGlowPlane) {
        evGlowMat.opacity = Math.min(0.85, throttle * rpmNorm * 0.7 + flameIntensity * 0.35);
      }
    },
    dispose() {
      disposeObject3D(group);
    },
  };
}
