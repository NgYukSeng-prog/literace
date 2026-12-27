import * as THREE from 'three';
import type { BodyType, CarSpec, WheelStyle } from '../../types';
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

interface SculptProfile {
  lowerBody: Array<[number, number]>;
  cabinGlass: Array<[number, number]>;
  roofZStart: number;
  roofZEnd: number;
  roofY: number;
  beltY: number;
  noseY: number;
  tailY: number;
  frontZ: number;
  rearZ: number;
  hoodZMid: number;
  hoodY: number;
  bed?: {
    zStart: number;
    zEnd: number;
    wallY: number;
  };
}

function getSculptProfile(bodyType: BodyType): SculptProfile {
  switch (bodyType) {
    case 'kei':
      return {
        lowerBody: [
          [-0.48, 0.03],
          [0.48, 0.03],
          [0.5, 0.2],
          [0.48, 0.45],
          [0.24, 0.49],
          [-0.44, 0.52],
          [-0.49, 0.48],
          [-0.5, 0.22],
        ],
        cabinGlass: [
          [0.22, 0.49],
          [0.09, 0.94],
          [-0.4, 0.94],
          [-0.46, 0.51],
        ],
        roofZStart: -0.4,
        roofZEnd: 0.09,
        roofY: 0.94,
        beltY: 0.49,
        noseY: 0.34,
        tailY: 0.44,
        frontZ: 0.49,
        rearZ: -0.49,
        hoodZMid: 0.36,
        hoodY: 0.47,
      };

    case 'hatchback':
      return {
        lowerBody: [
          [-0.48, 0.03],
          [0.48, 0.03],
          [0.5, 0.2],
          [0.47, 0.41],
          [0.22, 0.48],
          [-0.42, 0.52],
          [-0.48, 0.48],
          [-0.5, 0.22],
        ],
        cabinGlass: [
          [0.2, 0.47],
          [0.01, 0.91],
          [-0.35, 0.92],
          [-0.45, 0.5],
        ],
        roofZStart: -0.35,
        roofZEnd: 0.01,
        roofY: 0.92,
        beltY: 0.48,
        noseY: 0.31,
        tailY: 0.44,
        frontZ: 0.49,
        rearZ: -0.49,
        hoodZMid: 0.34,
        hoodY: 0.45,
      };

    case 'fastback':
      return {
        lowerBody: [
          [-0.48, 0.03],
          [0.48, 0.03],
          [0.5, 0.19],
          [0.47, 0.36],
          [0.21, 0.46],
          [-0.38, 0.5],
          [-0.48, 0.44],
          [-0.5, 0.22],
        ],
        cabinGlass: [
          [0.19, 0.45],
          [-0.03, 0.9],
          [-0.25, 0.85],
          [-0.44, 0.48],
        ],
        roofZStart: -0.25,
        roofZEnd: -0.02,
        roofY: 0.89,
        beltY: 0.46,
        noseY: 0.27,
        tailY: 0.42,
        frontZ: 0.49,
        rearZ: -0.49,
        hoodZMid: 0.34,
        hoodY: 0.41,
      };

    case 'suv':
      return {
        lowerBody: [
          [-0.48, 0.04],
          [0.48, 0.04],
          [0.5, 0.24],
          [0.48, 0.49],
          [0.21, 0.55],
          [-0.44, 0.58],
          [-0.49, 0.54],
          [-0.5, 0.24],
        ],
        cabinGlass: [
          [0.19, 0.54],
          [0.03, 0.94],
          [-0.37, 0.94],
          [-0.45, 0.57],
        ],
        roofZStart: -0.37,
        roofZEnd: 0.03,
        roofY: 0.94,
        beltY: 0.55,
        noseY: 0.38,
        tailY: 0.5,
        frontZ: 0.49,
        rearZ: -0.49,
        hoodZMid: 0.34,
        hoodY: 0.52,
      };

    case 'mpv':
      return {
        lowerBody: [
          [-0.48, 0.03],
          [0.48, 0.03],
          [0.5, 0.22],
          [0.47, 0.44],
          [0.28, 0.51],
          [-0.45, 0.55],
          [-0.49, 0.52],
          [-0.5, 0.24],
        ],
        cabinGlass: [
          [0.26, 0.5],
          [0.11, 0.94],
          [-0.4, 0.94],
          [-0.46, 0.54],
        ],
        roofZStart: -0.4,
        roofZEnd: 0.11,
        roofY: 0.94,
        beltY: 0.52,
        noseY: 0.34,
        tailY: 0.47,
        frontZ: 0.49,
        rearZ: -0.49,
        hoodZMid: 0.38,
        hoodY: 0.47,
      };

    case 'pickup':
      return {
        lowerBody: [
          [-0.49, 0.05],
          [0.47, 0.05],
          [0.5, 0.26],
          [0.48, 0.5],
          [0.21, 0.54],
          [-0.16, 0.55],
          [-0.48, 0.54],
          [-0.5, 0.26],
        ],
        cabinGlass: [
          [0.19, 0.53],
          [0.08, 0.95],
          [-0.13, 0.95],
          [-0.16, 0.55],
        ],
        roofZStart: -0.13,
        roofZEnd: 0.08,
        roofY: 0.95,
        beltY: 0.54,
        noseY: 0.4,
        tailY: 0.48,
        frontZ: 0.49,
        rearZ: -0.49,
        hoodZMid: 0.34,
        hoodY: 0.52,
        bed: {
          zStart: -0.48,
          zEnd: -0.17,
          wallY: 0.54,
        },
      };

    case 'sedan':
    default:
      return {
        lowerBody: [
          [-0.48, 0.03],
          [0.48, 0.03],
          [0.5, 0.2],
          [0.47, 0.38],
          [0.22, 0.47],
          [-0.36, 0.51],
          [-0.48, 0.47],
          [-0.5, 0.22],
        ],
        cabinGlass: [
          [0.2, 0.46],
          [0.03, 0.91],
          [-0.22, 0.91],
          [-0.35, 0.5],
        ],
        roofZStart: -0.22,
        roofZEnd: 0.03,
        roofY: 0.91,
        beltY: 0.47,
        noseY: 0.29,
        tailY: 0.42,
        frontZ: 0.49,
        rearZ: -0.49,
        hoodZMid: 0.34,
        hoodY: 0.43,
      };
  }
}

export function createPlateTexture(plateText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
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
    const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 118);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a smooth curved side-profile ExtrudeGeometry using midpoint quadratic curves
 * so hoods, rooflines, and bumpers flow smoothly rather than looking blocky.
 */
function makeSmoothExtrude(
  pts: Array<[number, number]>,
  length: number,
  bodyHeight: number,
  baseY: number,
  extrudeWidth: number,
  bevelSize: number,
  roundness = 0.25
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const worldPts = pts.map(([nz, ny]) => [nz * length, baseY + ny * bodyHeight] as const);
  const n = worldPts.length;

  for (let i = 0; i < n; i++) {
    const prev = worldPts[(i - 1 + n) % n];
    const curr = worldPts[i];
    const next = worldPts[(i + 1) % n];

    const startX = curr[0] + (prev[0] - curr[0]) * roundness;
    const startY = curr[1] + (prev[1] - curr[1]) * roundness;
    const endX = curr[0] + (next[0] - curr[0]) * roundness;
    const endY = curr[1] + (next[1] - curr[1]) * roundness;

    if (i === 0) shape.moveTo(startX, startY);
    else shape.lineTo(startX, startY);
    shape.quadraticCurveTo(curr[0], curr[1], endX, endY);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeWidth,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.translate(0, 0, -extrudeWidth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createRoundedTireGeometry(radius: number, width: number): THREE.LatheGeometry {
  const hw = width * 0.5;
  const inner = radius * 0.66;
  const shoulder = radius * 0.94;
  // Lathe revolves around Y axis -> rotateZ(PI/2) puts axle along X
  const profile = [
    new THREE.Vector2(inner, -hw * 0.92),
    new THREE.Vector2(shoulder, -hw),
    new THREE.Vector2(radius, -hw * 0.72),
    new THREE.Vector2(radius, hw * 0.72),
    new THREE.Vector2(shoulder, hw),
    new THREE.Vector2(inner, hw * 0.92),
    new THREE.Vector2(inner, -hw * 0.92),
  ];
  const geo = new THREE.LatheGeometry(profile, 28);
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
    color: 0x0f1218,
    roughness: style === 'all_terrain' ? 0.92 : 0.84,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: darkRim ? 0x262e3c : 0xdbe4ef,
    roughness: 0.2,
    metalness: 0.92,
    envMapIntensity: 1.5,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.75,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.88,
  });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: caliperColor,
    roughness: 0.28,
    metalness: 0.4,
    clearcoat: 0.8,
  });

  // Rounded-sidewall tire
  const tireGeo = createRoundedTireGeometry(radius, width);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  const rimRadius = radius * 0.67;
  const barrelGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width * 0.88, 24);
  barrelGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(barrelGeo, barrelMat));

  // Outer machined lip ring
  const lipGeo = new THREE.TorusGeometry(rimRadius * 0.96, radius * 0.04, 10, 24);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.x = width * 0.46;
  spinGroup.add(lip);

  // Model-specific spoke patterns
  const faceX = width * 0.44;
  if (style === 'y_spoke') {
    const armGeo = new THREE.BoxGeometry(0.022, rimRadius * 0.92, radius * 0.08);
    for (let i = 0; i < 5; i++) {
      const baseAngle = (i / 5) * Math.PI * 2;
      for (const spread of [-0.17, 0.17]) {
        const arm = new THREE.Mesh(armGeo, rimMat);
        arm.position.set(
          faceX,
          Math.cos(baseAngle + spread * 0.7) * rimRadius * 0.48,
          Math.sin(baseAngle + spread * 0.7) * rimRadius * 0.48
        );
        arm.rotation.x = -(baseAngle + spread * 1.4);
        spinGroup.add(arm);
      }
    }
  } else if (style === 'ev_turbine') {
    // Aerodynamic bladed EV turbine wheel
    const bladeGeo = new THREE.BoxGeometry(0.022, rimRadius * 0.92, radius * 0.24);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, rimMat);
      blade.position.set(
        faceX,
        Math.cos(ang) * rimRadius * 0.45,
        Math.sin(ang) * rimRadius * 0.45
      );
      blade.rotation.x = -(ang + 0.35);
      blade.rotation.y = 0.16;
      spinGroup.add(blade);
    }
  } else if (style === 'mini_classic') {
    const spokeGeo = new THREE.BoxGeometry(0.024, rimRadius * 1.84, radius * 0.22);
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = faceX;
      spoke.rotation.x = (i / 4) * Math.PI;
      spinGroup.add(spoke);
    }
  } else if (style === 'all_terrain') {
    const spokeGeo = new THREE.BoxGeometry(0.032, rimRadius * 1.88, radius * 0.16);
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = faceX;
      spoke.rotation.x = (i / 6) * Math.PI;
      spinGroup.add(spoke);
    }
  } else {
    const spokeGeo = new THREE.BoxGeometry(0.024, rimRadius * 1.88, radius * 0.14);
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = faceX;
      spoke.rotation.x = (i / 5) * Math.PI * 2;
      spinGroup.add(spoke);
    }
  }

  // Center cap
  const capGeo = new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, 0.03, 14);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, caliperMat);
  cap.position.x = faceX + 0.015;
  spinGroup.add(cap);

  // Ventilated brake rotor (spins with wheel)
  const discGeo = new THREE.CylinderGeometry(rimRadius * 0.72, rimRadius * 0.72, 0.036, 18);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = width * 0.18;
  spinGroup.add(disc);

  // STATIONARY brake caliper mounted on root (does NOT spin when wheel rotates!)
  const caliperGeo = new THREE.BoxGeometry(0.075, radius * 0.34, radius * 0.22);
  const caliper = new THREE.Mesh(caliperGeo, caliperMat);
  caliper.position.set(width * 0.26, radius * 0.24, radius * 0.24);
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
  const p = getSculptProfile(car.bodyType);

  const baseY = v.groundClearance;
  const bodyHeight = Math.max(0.95, v.height - baseY);
  const lowerWidth = v.width - (v.widebody ? 0.08 : 0.06);
  const cabinWidth = lowerWidth * 0.84; // Authentic inward tumblehome!
  const bevel = 0.065;

  // High-res 1024x512 model-specific fascia & side textures
  const fasciaTex = createCarFasciaTextures(car, paintHex);

  // Clearcoat Metallic Automotive Paint
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.62,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.45,
  });

  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0b1019,
    roughness: 0.42,
    metalness: 0.35,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: v.accentColor,
    roughness: 0.25,
    metalness: 0.5,
    clearcoat: 0.9,
  });

  // Reflective tinted automotive glass revealing sculpted dark interior inside
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    roughness: 0.05,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    opacity: 0.78,
    transparent: true,
    envMapIntensity: 1.6,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.88,
    metalness: 0.05,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.96,
    envMapIntensity: 1.6,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.6,
    roughness: 0.12,
  });

  const lensCoverMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1.0,
  });

  // Ground baked ambient occlusion shadow
  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(v.width * 1.36, v.length * 1.2),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  group.add(shadowPlane);

  // Smooth sculpted lower body shell
  const lowerGeo = makeSmoothExtrude(p.lowerBody, v.length, bodyHeight, baseY, lowerWidth, bevel, 0.26);
  const lowerMesh = new THREE.Mesh(lowerGeo, bodyMaterial);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  group.add(lowerMesh);

  // Dark sculpted cabin interior (seats, dash, steering wheel) visible through tinted glass
  const dashZ = p.roofZEnd * v.length + 0.12;
  const interiorY = baseY + p.beltY * bodyHeight;
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(cabinWidth * 0.82, 0.24, 0.34),
    interiorMat
  );
  dash.position.set(0, interiorY + 0.06, dashZ);
  group.add(dash);

  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.018, 6, 12),
    trimDarkMat
  );
  steeringWheel.position.set(cabinWidth * 0.24, interiorY + 0.2, dashZ - 0.16);
  steeringWheel.rotation.x = 0.4;
  group.add(steeringWheel);

  for (const side of [-1, 1]) {
    const seatBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.36, 0.1),
      interiorMat
    );
    seatBack.position.set(side * cabinWidth * 0.22, interiorY + 0.14, dashZ - 0.56);
    seatBack.rotation.x = -0.2;
    group.add(seatBack);

    const headrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.11, 0.08),
      interiorMat
    );
    headrest.position.set(side * cabinWidth * 0.22, interiorY + 0.36, dashZ - 0.61);
    group.add(headrest);
  }

  // Smooth inward-tapered glass cabin greenhouse
  const glassGeo = makeSmoothExtrude(
    p.cabinGlass,
    v.length,
    bodyHeight,
    baseY,
    cabinWidth,
    0.04,
    0.22
  );
  group.add(new THREE.Mesh(glassGeo, glassMat));

  // Painted / contrasting two-tone roof cap
  const roofMat = v.roofColor
    ? new THREE.MeshPhysicalMaterial({
        color: v.roofColor,
        metalness: 0.48,
        roughness: 0.18,
        clearcoat: 1.0,
        envMapIntensity: 1.35,
      })
    : bodyMaterial;
  const roofLen = Math.max(0.45, (p.roofZEnd - p.roofZStart) * v.length * 0.96);
  const roofZ = ((p.roofZEnd + p.roofZStart) * 0.5) * v.length;
  const roofYAbs = baseY + p.roofY * bodyHeight + 0.032;
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(cabinWidth * 0.98, 0.052, roofLen),
    roofMat
  );
  roofCap.position.set(0, roofYAbs, roofZ);
  group.add(roofCap);

  // Roof shark-fin antenna
  const finGeo = new THREE.ConeGeometry(0.032, 0.11, 4);
  finGeo.scale(0.65, 1, 2.2);
  const fin = new THREE.Mesh(finGeo, trimDarkMat);
  fin.position.set(0, roofYAbs + 0.068, roofZ - roofLen * 0.34);
  group.add(fin);

  // Blacked-out B-pillars & optional Almera "floating roof" C-pillar kick-up
  for (const side of [-1, 1]) {
    const bPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, bodyHeight * 0.38, 0.09),
      trimDarkMat
    );
    bPillar.position.set(side * (cabinWidth * 0.5 + 0.034), interiorY + bodyHeight * 0.19, roofZ + 0.06);
    group.add(bPillar);

    if (v.floatingRoofC) {
      const cTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, bodyHeight * 0.16, 0.34),
        trimDarkMat
      );
      cTrim.position.set(
        side * (cabinWidth * 0.5 + 0.036),
        interiorY + bodyHeight * 0.25,
        p.roofZStart * v.length - 0.18
      );
      cTrim.rotation.x = 0.45;
      group.add(cTrim);
    }
  }

  // Optional hood scoop (Kancil 660T, Wira GSR, Civic Type R FL5)
  if (v.hoodScoop) {
    const scoop = new THREE.Mesh(
      new THREE.BoxGeometry(lowerWidth * 0.28, 0.058, 0.32),
      trimDarkMat
    );
    scoop.position.set(0, baseY + p.hoodY * bodyHeight + 0.045, p.hoodZMid * v.length);
    group.add(scoop);
  }

  // Mapped side body character-line door panels (with door shutlines & flush handles!)
  const sideMat = new THREE.MeshPhysicalMaterial({
    map: fasciaTex.sideTex,
    roughness: 0.2,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.3,
  });
  const doorLen = v.wheelbase * 0.72;
  const doorH = bodyHeight * 0.36;
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(doorLen, doorH), sideMat);
    panel.position.set(side * (lowerWidth * 0.5 + bevel + 0.004), baseY + bodyHeight * 0.28, 0);
    panel.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(panel);
  }

  // Model-specific high-res FRONT fascia panel + clear lens glow strip
  const frontZAbs = p.frontZ * v.length + bevel * 0.92;
  const fasciaH = bodyHeight * 0.34;
  const frontPanelMat = new THREE.MeshPhysicalMaterial({
    map: fasciaTex.frontTex,
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.9,
    emissive: 0xffffff,
    emissiveMap: fasciaTex.frontTex,
    emissiveIntensity: 0.28,
  });
  const frontPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(lowerWidth * 0.94, fasciaH),
    frontPanelMat
  );
  frontPanel.position.set(0, baseY + fasciaH * 0.56, frontZAbs);
  group.add(frontPanel);

  // Thin clear headlamp lens cover across upper front fascia
  const frontLens = new THREE.Mesh(
    new THREE.BoxGeometry(lowerWidth * 0.92, fasciaH * 0.32, 0.02),
    lensCoverMat
  );
  frontLens.position.set(0, baseY + fasciaH * 0.85, frontZAbs + 0.012);
  group.add(frontLens);

  // Model-specific high-res REAR fascia panel + dynamic emissive brake bar
  const rearZAbs = p.rearZ * v.length - bevel * 0.92;
  const rearPanelH = bodyHeight * 0.38;
  const rearPanelMat = new THREE.MeshPhysicalMaterial({
    map: fasciaTex.rearTex,
    roughness: 0.24,
    metalness: 0.3,
    clearcoat: 0.85,
    emissive: 0xffffff,
    emissiveMap: fasciaTex.rearTex,
    emissiveIntensity: 0.22,
  });
  const rearPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(lowerWidth * 0.94, rearPanelH),
    rearPanelMat
  );
  rearPanel.position.set(0, baseY + rearPanelH * 0.58, rearZAbs);
  rearPanel.rotation.y = Math.PI;
  group.add(rearPanel);

  // Dynamic glowing rear brake lamp strip
  const tailAbsY = baseY + p.tailY * bodyHeight;
  const brakeBar = new THREE.Mesh(
    new THREE.BoxGeometry(v.lightbarRear ? lowerWidth * 0.88 : lowerWidth * 0.28, 0.036, 0.04),
    taillightMat
  );
  brakeBar.position.set(0, tailAbsY - 0.02, rearZAbs - 0.01);
  if (v.lightbarRear) {
    group.add(brakeBar);
  } else {
    for (const side of [-1, 1]) {
      const lamp = brakeBar.clone();
      lamp.position.set(side * lowerWidth * 0.31, tailAbsY - 0.02, rearZAbs - 0.01);
      group.add(lamp);
    }
  }

  // Underbody splitter, skirts & diffuser
  if (v.bodykit) {
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(v.width * 0.99, 0.04, 0.24), trimDarkMat);
    splitter.position.set(0, baseY + 0.02, frontZAbs - 0.02);
    group.add(splitter);

    const splitterLip = new THREE.Mesh(new THREE.BoxGeometry(v.width * 0.95, 0.016, 0.05), accentMat);
    splitterLip.position.set(0, baseY + 0.026, frontZAbs + 0.085);
    group.add(splitterLip);

    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, v.wheelbase * 0.88), trimDarkMat);
      skirt.position.set(side * (v.width * 0.48), baseY + 0.03, 0);
      group.add(skirt);
    }
  }

  // Pickup open cargo bed + GR sports rollbar
  if (p.bed) {
    const bedLen = (p.bed.zEnd - p.bed.zStart) * v.length;
    const bedZ = ((p.bed.zStart + p.bed.zEnd) * 0.5) * v.length;
    const bedLiner = new THREE.Mesh(new THREE.BoxGeometry(lowerWidth * 0.88, 0.06, bedLen * 0.92), trimDarkMat);
    bedLiner.position.set(0, baseY + p.bed.wallY * bodyHeight + 0.035, bedZ);
    group.add(bedLiner);

    const barZ = p.bed.zEnd * v.length - 0.08;
    const barTopY = baseY + p.roofY * bodyHeight - 0.03;
    const barBaseY = baseY + p.bed.wallY * bodyHeight + 0.04;
    const barH = barTopY - barBaseY;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(lowerWidth * 0.82, 0.058, 0.058), trimDarkMat);
    topBar.position.set(0, barTopY, barZ);
    group.add(topBar);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.058, barH, 0.075), trimDarkMat);
      post.position.set(side * (lowerWidth * 0.39), barBaseY + barH / 2, barZ);
      group.add(post);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.048, barH * 1.15, 0.055), trimDarkMat);
      brace.position.set(side * (lowerWidth * 0.39), barBaseY + barH * 0.46, barZ - 0.36);
      brace.rotation.x = 0.62;
      group.add(brace);
    }
  }

  // Aero wing mirrors on stalks
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.05), trimDarkMat);
    stalk.position.set(side * (lowerWidth * 0.5 + 0.05), interiorY + 0.05, p.roofZEnd * v.length + 0.24);
    group.add(stalk);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.16), v.roofColor ? trimDarkMat : bodyMaterial);
    mirror.position.set(side * (v.width * 0.52), interiorY + 0.07, p.roofZEnd * v.length + 0.21);
    mirror.rotation.y = side * 0.16;
    group.add(mirror);
  }

  // Spoilers
  if (v.spoiler === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(lowerWidth * 0.9, 0.04, 0.12), trimDarkMat);
    lip.position.set(0, tailAbsY + 0.07, rearZAbs + 0.12);
    group.add(lip);
  } else if (v.spoiler === 'roof') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(cabinWidth * 0.98, 0.05, 0.21), v.roofColor ? trimDarkMat : bodyMaterial);
    wing.position.set(0, roofYAbs + 0.015, p.roofZStart * v.length - 0.04);
    wing.rotation.x = 0.12;
    group.add(wing);
  } else if (v.spoiler === 'gt') {
    const isHatch = car.bodyType === 'hatchback' || car.bodyType === 'fastback';
    const wingZ = isHatch ? p.roofZStart * v.length - 0.08 : rearZAbs + 0.18;
    const baseWingY = isHatch ? roofYAbs : tailAbsY + 0.08;
    const wingH = isHatch ? 0.12 : 0.24;

    const blade = new THREE.Mesh(new THREE.BoxGeometry(v.width * 0.96, 0.036, 0.24), trimDarkMat);
    blade.position.set(0, baseWingY + wingH, wingZ);
    blade.rotation.x = 0.1;
    group.add(blade);
    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.14, 0.28), accentMat);
      endplate.position.set(side * (v.width * 0.48), baseWingY + wingH, wingZ);
      group.add(endplate);
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.034, wingH, 0.11), trimDarkMat);
      upright.position.set(side * (v.width * 0.24), baseWingY + wingH * 0.5, wingZ + 0.03);
      group.add(upright);
    }
  }

  // Exhaust tips (including signature triple center-mounted exhaust on Civic Type R FL5 / GR Corolla!)
  const exhaustOffsets: number[] = v.tripleCenterExhaust
    ? [-0.11, 0, 0.11]
    : v.exhaustCount === 1
      ? [lowerWidth * 0.28]
      : v.exhaustCount === 2
        ? [-lowerWidth * 0.28, lowerWidth * 0.28]
        : v.exhaustCount === 4
          ? [-lowerWidth * 0.34, -lowerWidth * 0.23, lowerWidth * 0.23, lowerWidth * 0.34]
          : [-lowerWidth * 0.26, lowerWidth * 0.26];

  if (v.exhaustCount > 0 || v.tripleCenterExhaust) {
    const pipeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.14, 14);
    pipeGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < exhaustOffsets.length; i++) {
      const s = v.tripleCenterExhaust && i === 1 ? 1.25 : 1;
      const pipe = new THREE.Mesh(pipeGeo, chromeMat);
      pipe.scale.set(s, s, 1);
      pipe.position.set(exhaustOffsets[i], baseY + 0.1, rearZAbs - 0.01);
      group.add(pipe);
    }
  }

  // Procedural Boost / Rev Exhaust Flames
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
  const outerConeGeo = new THREE.ConeGeometry(0.08, 0.65, 10);
  outerConeGeo.rotateX(-Math.PI / 2);
  outerConeGeo.translate(0, 0, -0.32);
  const innerConeGeo = new THREE.ConeGeometry(0.045, 0.4, 8);
  innerConeGeo.rotateX(-Math.PI / 2);
  innerConeGeo.translate(0, 0, -0.2);

  for (const ox of exhaustOffsets) {
    const fg = new THREE.Group();
    fg.position.set(ox, baseY + 0.1, rearZAbs - 0.09);
    fg.add(new THREE.Mesh(outerConeGeo, flameOuterMat), new THREE.Mesh(innerConeGeo, flameInnerMat));
    fg.visible = false;
    group.add(fg);
    flameGroups.push(fg);
  }

  // Dark diesel boost smoke spheres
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
      s.position.set(exhaustOffsets[0], baseY + 0.14, rearZAbs - 0.3);
      s.visible = false;
      group.add(s);
      smokeMeshes.push(s);
    }
  }

  // Cyan under-diffuser EV surge glow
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
    evGlowPlane.position.set(0, 0.025, rearZAbs - 0.14);
    group.add(evGlowPlane);
  }

  // Live Malaysian License Plates (front & rear)
  let plateTex = createPlateTexture(plateText);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateGeo = new THREE.PlaneGeometry(0.5, 0.125);
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, baseY + 0.16, frontZAbs + 0.015);
  group.add(frontPlate);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, baseY + rearPanelH * 0.56, rearZAbs - 0.016);
  rearPlate.rotation.y = Math.PI;
  group.add(rearPlate);

  // Wheels + stationary calipers + optional widebody arches
  const wheels: THREE.Object3D[] = [];
  const halfTrack = v.width * 0.5 - v.wheelWidth * 0.35;
  const frontAxleZ = v.wheelbase * 0.5;
  const rearAxleZ = -v.wheelbase * 0.5;
  const wheelStyle: WheelStyle = v.wheelStyle ?? (car.powertrain === 'ev' ? 'ev_turbine' : 'five_spoke');
  const darkRim = v.designSignature === 'proton_s70_rs' || v.designSignature === 'honda_type_r' || v.designSignature === 'toyota_gr' || v.designSignature === 'proton_r3_wira';

  const wheelPositions: Array<[number, number, boolean]> = [
    [-halfTrack, frontAxleZ, true],
    [halfTrack, frontAxleZ, false],
    [-halfTrack, rearAxleZ, true],
    [halfTrack, rearAxleZ, false],
  ];

  for (const [wx, wz, mirrorLeft] of wheelPositions) {
    const wellGeo = new THREE.CylinderGeometry(v.wheelRadius * 1.13, v.wheelRadius * 1.13, v.wheelWidth * 1.32, 16);
    wellGeo.rotateZ(Math.PI / 2);
    const well = new THREE.Mesh(wellGeo, trimDarkMat);
    well.position.set(wx * 0.94, v.wheelRadius + 0.01, wz);
    group.add(well);

    if (v.widebody) {
      const flareGeo = new THREE.TorusGeometry(v.wheelRadius * 1.11, 0.048, 8, 18, Math.PI);
      flareGeo.rotateY(Math.PI / 2);
      const flare = new THREE.Mesh(flareGeo, v.designSignature === 'toyota_hilux_grs' ? trimDarkMat : bodyMaterial);
      flare.position.set((mirrorLeft ? -1 : 1) * (v.width * 0.49), v.wheelRadius, wz);
      group.add(flare);
    }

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
      fasciaTex.setPaintTint(hex);
    },
    setPlate(newPlate: string) {
      const nextTex = createPlateTexture(newPlate);
      plateMat.map = nextTex;
      plateMat.needsUpdate = true;
      plateTex.dispose();
      plateTex = nextTex;
    },
    setBraking(braking: boolean) {
      taillightMat.emissiveIntensity = braking ? 4.4 : 1.6;
      rearPanelMat.emissiveIntensity = braking ? 0.52 : 0.22;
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
            sm.position.z = rearZAbs - 0.22 - drift * 1.35;
            sm.position.y = baseY + 0.14 + drift * 0.42;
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
      fasciaTex.dispose();
      disposeObject3D(group);
    },
  };
}
