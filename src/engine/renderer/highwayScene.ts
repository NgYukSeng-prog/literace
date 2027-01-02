import * as THREE from 'three';
import type { CarSpec, GraphicsQuality, TimeOfDay } from '../../types';
import {
  HIGHWAY_LANE_X,
  TOLL_LANE_META,
  type TollLaneType,
  type TrafficSignalDir,
} from '../highwayRules';
import type { CameraMode } from '../input';
import { buildProceduralCar, type ProceduralCarHandle } from './carBuilder';
import { disposeObject3D } from './dispose';
import {
  createJalurGemilangFlag,
  createLushOilPalm,
  createMalaysiaSkyDome,
  createMalaysiaSkylineGroup,
  type MalaysiaSkylineHandle,
  type SkyDomeHandle,
} from './malaysiaBackdrop';
import { tryLoadGlbCar } from './modelLoader';
import { ImpactSparkPool, TireSmokePool } from './particles';
import { setupStudioEnvironment, type StudioEnvHandle } from './studioLighting';

export type TrafficKind = 'lorry' | 'bus' | 'sedan' | 'myvi' | 'hilux';

export interface TrafficRenderItem {
  id: number;
  kind: TrafficKind;
  x: number;
  z: number;
  speedMs: number;
  flashing: boolean;
  wobbleTimer?: number;
  hazardTimer?: number;
  signalDir?: TrafficSignalDir;
  laneYawRad?: number;
}

export interface HighwaySceneOptions {
  container: HTMLElement;
  playerCar: CarSpec;
  playerPaint: string;
  playerPlate: string;
  timeOfDay: TimeOfDay;
  graphics: GraphicsQuality;
}

const HIGHWAY_PALETTES: Record<
  TimeOfDay,
  { bg: number; fog: number; hemiSky: number; hemiGround: number; hemiInt: number; sunColor: number; sunInt: number; hill: number; grass: number }
> = {
  night: {
    bg: 0x050912,
    fog: 0x060b16,
    hemiSky: 0x38bdf8,
    hemiGround: 0x0f172a,
    hemiInt: 0.72,
    sunColor: 0xe0f2fe,
    sunInt: 1.35,
    hill: 0x081a15,
    grass: 0x0a2118,
  },
  sunset: {
    bg: 0x451a30,
    fog: 0x582436,
    hemiSky: 0xfb923c,
    hemiGround: 0x1e1b4b,
    hemiInt: 0.95,
    sunColor: 0xfdba74,
    sunInt: 2.3,
    hill: 0x1c2c1b,
    grass: 0x1d361d,
  },
  day: {
    bg: 0x38bdf8,
    fog: 0x93c5fd,
    hemiSky: 0xf0f9ff,
    hemiGround: 0x334155,
    hemiInt: 1.15,
    sunColor: 0xffffff,
    sunInt: 2.5,
    hill: 0x166534,
    grass: 0x1f6b3a,
  },
};

const DEST_SIGNS = [
  ['KUALA LUMPUR', 'E1 · UTARA / SELATAN'],
  ['JOHOR BAHRU', 'PLUS EXPRESSWAY · 295 KM'],
  ['SEPANG / KLIA', 'EXIT 209 · 12 KM'],
  ['MELAKA', 'EXIT 231 · 84 KM'],
  ['GENTING / KARAK', 'E8 · EAST COAST'],
  ['R&R SEREMBAN', 'PETROL · DC CHARGER ↗'],
] as const;

function createTropicalGrassTexture(tod: TimeOfDay): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const base = tod === 'day' ? '#1e5c31' : tod === 'sunset' ? '#253b1e' : '#0b2217';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    let seed = 5113;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 3200; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const bright = rand() > 0.45;
      ctx.fillStyle =
        tod === 'day'
          ? bright
            ? 'rgba(42, 122, 62, 0.45)'
            : 'rgba(18, 62, 34, 0.5)'
          : tod === 'sunset'
            ? bright
              ? 'rgba(66, 86, 36, 0.4)'
              : 'rgba(20, 34, 18, 0.5)'
            : bright
              ? 'rgba(20, 60, 44, 0.45)'
              : 'rgba(6, 18, 12, 0.55)';
      ctx.fillRect(x, y, 3, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 72);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b2028';
    ctx.fillRect(0, 0, 512, 512);

    // Fine highway asphalt micro-grain
    for (let i = 0; i < 4800; i++) {
      const v = 22 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    // Emergency shoulder yellow edge lines (road covers 18m: lanes occupy central 14.4m)
    const leftEdge = Math.round((1.8 / 18) * 512);
    const rightEdge = 512 - leftEdge;

    // Subtle darkened tire wear tracks inside each of the 4 highway lanes
    const laneSpan = (rightEdge - leftEdge) / 4;
    for (let l = 0; l < 4; l++) {
      const cx = leftEdge + (l + 0.5) * laneSpan;
      for (const offset of [-laneSpan * 0.22, laneSpan * 0.22]) {
        const g = ctx.createLinearGradient(cx + offset - 14, 0, cx + offset + 14, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.5, 'rgba(6,8,12,0.34)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx + offset - 14, 0, 28, 512);
      }
    }

    ctx.fillStyle = '#facc15';
    ctx.fillRect(leftEdge - 3, 0, 6, 512);
    ctx.fillRect(rightEdge - 3, 0, 6, 512);

    // 3 crisp reflective dashed white lane dividers
    ctx.fillStyle = '#f8fafc';
    for (let l = 1; l <= 3; l++) {
      const x = leftEdge + (l / 4) * (rightEdge - leftEdge) - 2;
      ctx.fillRect(x, 24, 5, 190);
      ctx.fillRect(x, 280, 5, 190);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 20);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGreenSignTexture(top: string, sub: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#047857'; // Authentic PLUS emerald green
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(top, 256, 50);
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(sub, 256, 92);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLaneHeaderTexture(laneType: TollLaneType): THREE.CanvasTexture {
  const meta = TOLL_LANE_META[laneType];
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = meta.colorHex;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 246, 118);
    ctx.fillStyle = laneType === 'smarttag' ? '#09090b' : '#ffffff';
    ctx.font = '900 32px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.label.slice(0, 11), 128, 48);
    ctx.font = '800 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText(meta.shortLabel, 128, 92);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlockedTextTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BAKI TIDAK MENCUKUPI', 128, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTrafficMesh(kind: TrafficKind): {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  headlightMat: THREE.MeshBasicMaterial;
  leftSignalMat: THREE.MeshBasicMaterial;
  rightSignalMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  // Camera looks +Z -> +X (side = +1) is visual LEFT; -X (side = -1) is visual RIGHT
  const leftSignalMat = new THREE.MeshBasicMaterial({ color: 0x451a03 });
  const rightSignalMat = new THREE.MeshBasicMaterial({ color: 0x451a03 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f131a, roughness: 0.88, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.22, metalness: 0.88 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b1526, roughness: 0.12, metalness: 0.75 });
  const plateMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
  const plateTextMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  let bodyLen = 4.2;
  let bodyW = 1.75;
  let bodyH = 1.3;
  let bodyColor = 0x64748b;
  let wheelR = 0.33;
  let wheelW = 0.23;

  if (kind === 'lorry') {
    bodyLen = 7.4;
    bodyW = 2.3;
    bodyH = 2.9;
    bodyColor = 0xe2e8f0;
    wheelR = 0.44;
    wheelW = 0.28;
  } else if (kind === 'bus') {
    bodyLen = 10.6;
    bodyW = 2.5;
    bodyH = 3.2;
    bodyColor = 0x0284c7;
    wheelR = 0.48;
    wheelW = 0.3;
  } else if (kind === 'hilux') {
    bodyLen = 5.2;
    bodyW = 1.95;
    bodyH = 1.75;
    bodyColor = 0x1e293b;
    wheelR = 0.4;
    wheelW = 0.27;
  } else if (kind === 'myvi') {
    bodyLen = 3.85;
    bodyW = 1.72;
    bodyH = 1.48;
    bodyColor = 0xdc2626;
    wheelR = 0.31;
    wheelW = 0.21;
  } else {
    bodyColor = [0x94a3b8, 0xe8edf5, 0x334155, 0x2563eb][Math.floor(Math.random() * 4)];
  }

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness: kind === 'lorry' || kind === 'bus' ? 0.25 : 0.6,
    roughness: 0.3,
  });

  if (kind === 'lorry') {
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(bodyW, 2.35, 5.2), bodyMat);
    cargo.position.set(0, 1.85, -0.9);
    group.add(cargo);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.03, 0.22, 5.15),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    stripe.position.set(0, 1.25, -0.9);
    group.add(stripe);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.92, 1.7, 1.8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32 })
    );
    cab.position.set(0, 1.32, 2.65);
    group.add(cab);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.84, 0.62, 0.08), glassMat);
    windshield.position.set(0, 1.65, 3.55);
    group.add(windshield);
  } else if (kind === 'bus') {
    const main = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH * 0.56, bodyLen), bodyMat);
    main.position.set(0, wheelR * 0.95 + bodyH * 0.28, 0);
    group.add(main);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.88, bodyH * 0.44, bodyLen * 0.94),
      glassMat
    );
    cabin.position.set(0, wheelR * 0.95 + bodyH * 0.74, 0);
    group.add(cabin);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.84, 0.08, bodyLen * 0.92),
      bodyMat
    );
    roof.position.set(0, wheelR * 0.95 + bodyH * 0.96, 0);
    group.add(roof);
    // Express bus Malaysian livery accent stripe
    const busStripe = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.03, 0.3, bodyLen * 0.98),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    busStripe.position.set(0, wheelR * 0.95 + bodyH * 0.32, 0);
    group.add(busStripe);
  } else {
    // Sleeker extruded sloped-profile AI traffic silhouette (sedan / Myvi / Hilux)
    const lowerY = wheelR * 0.85;
    const shape = new THREE.Shape();
    const hl = bodyLen * 0.5;
    shape.moveTo(-hl, lowerY);
    shape.lineTo(hl, lowerY);
    shape.lineTo(hl, lowerY + bodyH * 0.38);
    shape.lineTo(hl * 0.86, lowerY + bodyH * 0.48);
    shape.lineTo(hl * 0.42, lowerY + bodyH * 0.53);
    if (kind === 'myvi') {
      shape.lineTo(hl * 0.06, lowerY + bodyH * 0.96);
      shape.lineTo(-hl * 0.76, lowerY + bodyH * 0.94);
      shape.lineTo(-hl * 0.96, lowerY + bodyH * 0.54);
    } else if (kind === 'hilux') {
      shape.lineTo(hl * 0.14, lowerY + bodyH * 0.96);
      shape.lineTo(-hl * 0.24, lowerY + bodyH * 0.96);
      shape.lineTo(-hl * 0.28, lowerY + bodyH * 0.54);
      shape.lineTo(-hl, lowerY + bodyH * 0.52);
    } else {
      shape.lineTo(hl * 0.02, lowerY + bodyH * 0.95);
      shape.lineTo(-hl * 0.52, lowerY + bodyH * 0.92);
      shape.lineTo(-hl * 0.8, lowerY + bodyH * 0.56);
      shape.lineTo(-hl, lowerY + bodyH * 0.5);
    }
    shape.lineTo(-hl, lowerY);
    shape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(shape, {
      depth: bodyW - 0.12,
      bevelEnabled: true,
      bevelSize: 0.04,
      bevelThickness: 0.06,
      bevelSegments: 2,
    });
    bodyGeo.translate(0, 0, -(bodyW - 0.12) * 0.5);
    bodyGeo.rotateY(-Math.PI / 2);
    group.add(new THREE.Mesh(bodyGeo, bodyMat));

    // Recessed tinted cabin glazing shell
    const glassGeo = new THREE.BoxGeometry(
      bodyW * 0.88,
      bodyH * 0.34,
      kind === 'myvi' ? bodyLen * 0.58 : kind === 'hilux' ? bodyLen * 0.34 : bodyLen * 0.48
    );
    const cabin = new THREE.Mesh(glassGeo, glassMat);
    cabin.position.set(
      0,
      lowerY + bodyH * 0.72,
      kind === 'myvi' ? -bodyLen * 0.14 : kind === 'hilux' ? bodyLen * 0.02 : -bodyLen * 0.06
    );
    group.add(cabin);
  }

  // Headlights (+Z), Taillights (-Z), Amber Hazard Indicators & Rear Plate
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.12), headlightMat);
    hl.position.set(side * (bodyW * 0.34), wheelR + 0.42, bodyLen * 0.5 + 0.02);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.12), tailMat);
    tl.position.set(side * (bodyW * 0.34), wheelR + 0.45, -bodyLen * 0.5 - 0.02);
    group.add(tl);

    const sigMat = side === 1 ? leftSignalMat : rightSignalMat;
    const rearSig = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.12), sigMat);
    rearSig.position.set(side * (bodyW * 0.44), wheelR + 0.45, -bodyLen * 0.5 - 0.03);
    group.add(rearSig);

    const frontSig = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.11), sigMat);
    frontSig.position.set(side * (bodyW * 0.44), wheelR + 0.42, bodyLen * 0.5 + 0.03);
    group.add(frontSig);
  }
  const plateBg = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
  plateBg.position.set(0, wheelR + 0.36, -bodyLen * 0.5 - 0.03);
  plateBg.rotation.y = Math.PI;
  group.add(plateBg);
  const plateTxt = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.05), plateTextMat);
  plateTxt.position.set(0, wheelR + 0.36, -bodyLen * 0.5 - 0.035);
  plateTxt.rotation.y = Math.PI;
  group.add(plateTxt);

  // Detailed Multi-Part Wheels (dark tire + machined silver alloy rim + 5 spokes + hub cap)
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimLipGeo = new THREE.CylinderGeometry(wheelR * 0.68, wheelR * 0.68, wheelW * 0.92, 16);
  rimLipGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(wheelW + 0.02, wheelR * 1.18, wheelR * 0.17);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.24, wheelR * 0.24, wheelW + 0.03, 12);
  hubGeo.rotateZ(Math.PI / 2);

  for (const [wx, wz] of [
    [-bodyW * 0.47, bodyLen * 0.33],
    [bodyW * 0.47, bodyLen * 0.33],
    [-bodyW * 0.47, -bodyLen * 0.33],
    [bodyW * 0.47, -bodyLen * 0.33],
  ]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, wheelR, wz);
    wPivot.add(new THREE.Mesh(tireGeo, tireMat));
    wPivot.add(new THREE.Mesh(rimLipGeo, rimMat));
    for (let sp = 0; sp < 3; sp++) {
      const spoke = new THREE.Mesh(spokeGeo, hubMat);
      spoke.rotation.x = (sp / 3) * Math.PI;
      wPivot.add(spoke);
    }
    wPivot.add(new THREE.Mesh(hubGeo, rimMat));
    group.add(wPivot);
    wheels.push(wPivot);
  }

  return { group, wheels, headlightMat, leftSignalMat, rightSignalMat };
}

export class HighwayScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private playerHandle: ProceduralCarHandle;
  private readonly smokePool: TireSmokePool;
  private readonly sparkPool: ImpactSparkPool;
  private readonly skyDome: SkyDomeHandle;
  private readonly skyline: MalaysiaSkylineHandle;
  private readonly studioEnv: StudioEnvHandle;
  private readonly resizeObserver: ResizeObserver;

  private readonly playerCar: CarSpec;
  private readonly roadChunks: THREE.Mesh[] = [];
  private readonly propGroups: THREE.Group[] = [];
  private readonly greenSignGroups: THREE.Group[] = [];
  private readonly tollGroup: THREE.Group;
  private readonly tollHeaderMats: THREE.MeshBasicMaterial[] = [];
  private readonly tollGatePivots: THREE.Group[] = [];
  private readonly blockedCarGroup: THREE.Group;
  private readonly blockedLeftSignalMat: THREE.MeshBasicMaterial;
  private readonly blockedRightSignalMat: THREE.MeshBasicMaterial;
  private readonly rnrGroup: THREE.Group;
  private readonly aesGroup: THREE.Group;
  private readonly aesBulbMat: THREE.MeshBasicMaterial;
  private readonly trafficPool: Array<{
    group: THREE.Group;
    wheels: THREE.Object3D[];
    wheelAngle: number;
    kind: TrafficKind;
    headlightMat: THREE.MeshBasicMaterial;
    leftSignalMat: THREE.MeshBasicMaterial;
    rightSignalMat: THREE.MeshBasicMaterial;
  }> = [];

  private graphics: GraphicsQuality;
  private cameraMode: CameraMode = 'chase';
  private wheelAngle = 0;
  private camShake = 0;
  private gateOpenStates = [false, false, false, false];
  private gateAngles = [0, 0, 0, 0];
  private currentTollLanes: TollLaneType[] = ['tng_card', 'smarttag', 'rfid', 'blocked'];
  private disposed = false;

  private readonly onResizeBound: () => void;

  constructor(options: HighwaySceneOptions) {
    this.container = options.container;
    this.playerCar = options.playerCar;
    this.graphics = options.graphics;

    const palette = HIGHWAY_PALETTES[options.timeOfDay];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(palette.bg);
    this.scene.fog = new THREE.FogExp2(palette.fog, 0.0024);

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.2, 640);

    this.renderer = new THREE.WebGLRenderer({
      antialias: options.graphics !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.classList.add('touch-lock');
    this.container.appendChild(this.renderer.domElement);

    this.studioEnv = setupStudioEnvironment(this.renderer, this.scene, options.timeOfDay);

    const hemi = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, palette.hemiInt);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(palette.sunColor, palette.sunInt);
    sun.position.set(24, 50, -10);
    this.scene.add(sun);

    this.applyGraphics(options.graphics);

    // Malaysian Atmospheric Sky Dome & Kuala Lumpur Horizon Skyline (KLCC / Merdeka 118 / Menara KL)
    this.skyDome = createMalaysiaSkyDome(options.timeOfDay, 460);
    this.scene.add(this.skyDome.mesh);
    this.skyline = createMalaysiaSkylineGroup(options.timeOfDay, 1.45);
    this.skyline.group.position.set(0, -1, 330);
    this.scene.add(this.skyline.group);

    // Repeating textured tropical Malaysian turf ground & rolling highway asphalt chunks (3 chunks x 240m)
    const grassTex = createTropicalGrassTexture(options.timeOfDay);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: grassTex,
      roughness: 0.96,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 900), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.06, 200);
    this.scene.add(ground);

    const roadTex = createRoadTexture();
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.65, metalness: 0.12 });
    const chunkGeo = new THREE.PlaneGeometry(18, 240);
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(chunkGeo, roadMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, 0, i * 240);
      this.scene.add(mesh);
      this.roadChunks.push(mesh);
    }

    // Steel Guardrails + Oil Palms + Hills + Streetlights repeating pool
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.4 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
    const hillMat = new THREE.MeshStandardMaterial({ color: palette.hill, roughness: 0.95 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
    const lampMat = new THREE.MeshBasicMaterial({
      color: options.timeOfDay === 'night' ? 0xfef3c7 : 0xe0f2fe,
    });
    const shopWallMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.78 });
    const shopRoofMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 });
    const shopWinMat = new THREE.MeshBasicMaterial({
      color: options.timeOfDay === 'day' ? 0xbae6fd : 0xfde68a,
    });
    const chevronMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    for (let i = 0; i < 16; i++) {
      const grp = new THREE.Group();
      grp.position.z = i * 32 - 32;

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.75, 32.2), railMat);
        rail.position.set(side * 9.3, 0.45, 0);
        grp.add(rail);

        // Reflective highway cat's-eye chevron reflector posts
        const marker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.14), chevronMat);
        marker.position.set(side * 9.15, 0.92, 0);
        grp.add(marker);

        // Lush multi-frond Malaysian Oil Palm tree
        const palm = createLushOilPalm(trunkMat, frondMat, 0.9 + (i % 3) * 0.14);
        palm.position.set(side * (14.5 + (i % 3) * 3.5), 0, (i % 2) * 8);
        grp.add(palm);

        // Overhead Streetlight every 2nd segment
        if (i % 2 === 0) {
          const pole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 8.5, 0.22), poleMat);
          pole.position.set(side * 9.9, 4.25, 0);
          grp.add(pole);

          const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.18), poleMat);
          arm.position.set(side * 8.9, 8.4, 0);
          grp.add(arm);

          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.35), lampMat);
          lamp.position.set(side * 8.0, 8.3, 0);
          grp.add(lamp);
        }
      }

      // Roadside Malaysian kampung house / shoplot silhouette
      if (i % 3 === 1) {
        const sSide = i % 2 === 0 ? -1 : 1;
        const shop = new THREE.Group();
        const walls = new THREE.Mesh(new THREE.BoxGeometry(8.5, 5.2, 11), shopWallMat);
        walls.position.y = 2.6;
        shop.add(walls);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.2, 4), shopRoofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 6.2;
        shop.add(roof);
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.4, 7.2), shopWinMat);
        win.position.set(-sSide * 4.3, 2.8, 0);
        shop.add(win);
        shop.position.set(sSide * 26, 0, 10);
        grp.add(shop);
      }

      if (i % 4 === 0) {
        // Smooth organic rainforest rolling hills with clustered canopy tops (zero pyramid cones!)
        const hillGeo = new THREE.SphereGeometry(48, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
        hillGeo.scale(1.4, 0.34, 1.15);
        const hillL = new THREE.Mesh(hillGeo, hillMat);
        hillL.position.set(-76, -1.5, 0);
        grp.add(hillL);
        const hillR = new THREE.Mesh(hillGeo, hillMat);
        hillR.position.set(82, -1.5, 14);
        grp.add(hillR);

        for (const side of [-1, 1]) {
          for (let c = 0; c < 3; c++) {
            const canopy = new THREE.Mesh(new THREE.SphereGeometry(8.5 + c * 2.5, 10, 8), frondMat);
            canopy.scale.set(1.2, 0.65, 1.1);
            canopy.position.set(side * (34 + c * 14), 5.2 + (c % 2) * 3.8, (c - 1) * 10);
            grp.add(canopy);
          }
        }
      }

      this.scene.add(grp);
      this.propGroups.push(grp);
    }

    // Overhead Emerald Malaysian PLUS Signboards
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      for (const side of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), poleMat);
        p.position.set(side * 10.2, 3.8, 0);
        grp.add(p);
      }
      const [top, sub] = DEST_SIGNS[i % DEST_SIGNS.length];
      const tex = createGreenSignTexture(top, sub);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(11.5, 2.2, 0.3),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      board.position.set(0, 7.0, 0);
      grp.add(board);
      grp.position.z = 160 + i * 210;
      this.scene.add(grp);
      this.greenSignGroups.push(grp);
    }

    // Reusable 4-Lane Touch 'n Go Toll Plaza Assembly
    this.tollGroup = new THREE.Group();
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(20.6, 1.3, 12), canopyMat);
    canopy.position.set(0, 6.2, 0);
    this.tollGroup.add(canopy);

    const plazaBannerTex = createGreenSignTexture('PLAZA TOL PLUS · LITERACE', 'MYRFID · SmartTAG · TnG');
    const plazaBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 1.8),
      new THREE.MeshBasicMaterial({ map: plazaBannerTex })
    );
    plazaBanner.position.set(0, 7.7, -5.9);
    plazaBanner.rotation.y = Math.PI;
    this.tollGroup.add(plazaBanner);

    const boothMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    for (let i = 0; i <= 4; i++) {
      const bx = -7.2 + i * 3.6;
      const booth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 5.6, 7.5), boothMat);
      booth.position.set(bx, 2.8, 0);
      this.tollGroup.add(booth);
    }

    for (let i = 0; i < 4; i++) {
      const lx = HIGHWAY_LANE_X[i];
      const headerMat = new THREE.MeshBasicMaterial({
        map: createLaneHeaderTexture(this.currentTollLanes[i]),
      });
      this.tollHeaderMats.push(headerMat);
      const header = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.5), headerMat);
      header.position.set(lx, 4.9, -6.05);
      header.rotation.y = Math.PI;
      this.tollGroup.add(header);

      // Boom gate pivot
      const pivot = new THREE.Group();
      pivot.position.set(lx + 1.45, 1.05, 0.8);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(2.85, 0.14, 0.14),
        new THREE.MeshBasicMaterial({ color: i === 2 ? 0xef4444 : 0xfacc15 })
      );
      bar.position.x = -1.4;
      pivot.add(bar);
      this.tollGroup.add(pivot);
      this.tollGatePivots.push(pivot);
    }

    // Stalled Car in Blocked Lane with glowing "BAKI TIDAK MENCUKUPI" board
    const blocked = buildTrafficMesh('sedan');
    this.blockedCarGroup = blocked.group;
    this.blockedLeftSignalMat = blocked.leftSignalMat;
    this.blockedRightSignalMat = blocked.rightSignalMat;
    const signTex = createBlockedTextTexture();
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.7),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    signBoard.position.set(0, 2.35, -1.6);
    signBoard.rotation.y = Math.PI;
    this.blockedCarGroup.add(signBoard);
    this.blockedCarGroup.position.set(HIGHWAY_LANE_X[3], 0, -5.2);
    this.tollGroup.add(this.blockedCarGroup);

    // Jalur Gemilang flags flanking the Plaza Tol canopy
    for (const side of [-1, 1]) {
      const flag = createJalurGemilangFlag(5.6);
      flag.position.set(side * 9.6, 6.5, -5.2);
      this.tollGroup.add(flag);
    }

    this.tollGroup.visible = false;
    this.scene.add(this.tollGroup);

    // R&R Petrol / DC Fast-Charger Pit Layby (left shoulder)
    this.rnrGroup = new THREE.Group();
    const rnrTex = createGreenSignTexture('R&R SEREMBAN', 'PETROL · DC FAST CHARGE');
    const rnrRoof = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 0.7, 34),
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.4 })
    );
    rnrRoof.position.set(-10.2, 4.6, 0);
    this.rnrGroup.add(rnrRoof);
    const rnrSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 1.5),
      new THREE.MeshBasicMaterial({ map: rnrTex })
    );
    rnrSign.position.set(-10.2, 5.7, -17.05);
    rnrSign.rotation.y = Math.PI;
    this.rnrGroup.add(rnrSign);
    const rnrBay = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 34),
      new THREE.MeshBasicMaterial({ color: 0x0891b2, transparent: true, opacity: 0.32 })
    );
    rnrBay.rotation.x = -Math.PI / 2;
    rnrBay.position.set(-7.6, 0.02, 0);
    this.rnrGroup.add(rnrBay);
    this.rnrGroup.visible = false;
    this.scene.add(this.rnrGroup);

    // AES Speed Camera Assembly (right shoulder)
    this.aesGroup = new THREE.Group();
    const camPole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.4, 0.32), poleMat);
    camPole.position.set(10.0, 2.7, 0);
    this.aesGroup.add(camPole);
    this.aesBulbMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.6), this.aesBulbMat);
    camBox.position.set(9.6, 5.4, 0);
    this.aesGroup.add(camBox);
    this.aesGroup.visible = false;
    this.scene.add(this.aesGroup);

    // Pre-allocated Traffic Pool (14 slots)
    const kinds: TrafficKind[] = [
      'lorry', 'bus', 'sedan', 'myvi', 'hilux', 'sedan', 'lorry',
      'sedan', 'myvi', 'bus', 'hilux', 'sedan', 'sedan', 'myvi',
    ];
    for (const k of kinds) {
      const built = buildTrafficMesh(k);
      built.group.visible = false;
      this.scene.add(built.group);
      this.trafficPool.push({
        group: built.group,
        wheels: built.wheels,
        wheelAngle: 0,
        kind: k,
        headlightMat: built.headlightMat,
        leftSignalMat: built.leftSignalMat,
        rightSignalMat: built.rightSignalMat,
      });
    }

    // Smoke Pool, Collision Spark Pool & Player Car
    this.smokePool = new TireSmokePool(30);
    this.scene.add(this.smokePool.group);
    this.sparkPool = new ImpactSparkPool(54);
    this.scene.add(this.sparkPool.group);

    this.playerHandle = buildProceduralCar(options.playerCar, options.playerPaint, options.playerPlate);
    this.scene.add(this.playerHandle.group);

    void tryLoadGlbCar(options.playerCar, options.playerPaint, options.playerPlate).then((glb) => {
      if (!glb) return;
      if (this.disposed) {
        glb.dispose();
        return;
      }
      glb.group.position.copy(this.playerHandle.group.position);
      glb.group.rotation.copy(this.playerHandle.group.rotation);
      this.scene.remove(this.playerHandle.group);
      this.playerHandle.dispose();
      this.playerHandle = glb;
      this.scene.add(glb.group);
    });

    this.resize();
    this.onResizeBound = () => this.resize();
    window.addEventListener('resize', this.onResizeBound);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
  }

  public setTollLanes(lanes: TollLaneType[]): void {
    this.currentTollLanes = lanes;
    this.gateOpenStates = [false, false, false, false];
    this.gateAngles = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const oldTex = this.tollHeaderMats[i].map;
      this.tollHeaderMats[i].map = createLaneHeaderTexture(lanes[i]);
      this.tollHeaderMats[i].needsUpdate = true;
      oldTex?.dispose();
      if (lanes[i] === 'blocked') {
        this.blockedCarGroup.position.x = HIGHWAY_LANE_X[i];
      }
    }
  }

  public setGateOpen(laneIdx: number, open: boolean): void {
    if (laneIdx >= 0 && laneIdx < 4) {
      this.gateOpenStates[laneIdx] = open;
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public applyGraphics(q: GraphicsQuality): void {
    this.graphics = q;
    const dpr = window.devicePixelRatio || 1;
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.renderer.setPixelRatio(q === 'low' ? 1 : q === 'medium' || isTouch ? Math.min(dpr, 1.5) : Math.min(dpr, 2.0));
  }

  public triggerImpactShake(intensity = 0.28): void {
    this.camShake = Math.max(this.camShake, intensity);
  }

  public emitCollisionSparks(x: number, y: number, z: number, dirX = 0, dirZ = -1, count = 16): void {
    this.sparkPool.emitBurst(x, y, z, count, dirX, dirZ);
  }

  public updateFrame(params: {
    playerX: number;
    playerZ: number;
    playerSpeedMs: number;
    playerSteerYaw: number;
    playerRpmNorm: number;
    playerThrottle: number;
    playerBoost: number;
    playerFlame: number;
    playerEvActive: boolean;
    playerBoosting?: boolean;
    playerBraking?: boolean;
    playerHighBeam?: boolean;
    tollZ: number | null;
    rnrZ: number | null;
    aesZ: number | null;
    traffic: TrafficRenderItem[];
    dt: number;
  }): void {
    if (this.disposed) return;
    const { dt, playerX, playerZ } = params;

    // Keep Sky Dome & KL Horizon Skyline anchored ahead of player
    this.skyDome.mesh.position.set(playerX, 0, playerZ);
    this.skyline.group.position.set(playerX * 0.25, -2, playerZ + 330);

    // Recycle repeating road chunks around playerZ
    for (const chunk of this.roadChunks) {
      while (chunk.position.z < playerZ - 180) chunk.position.z += 720;
      while (chunk.position.z > playerZ + 540) chunk.position.z -= 720;
    }
    for (const prop of this.propGroups) {
      while (prop.position.z < playerZ - 64) prop.position.z += 512;
    }
    for (const sign of this.greenSignGroups) {
      while (sign.position.z < playerZ - 45) sign.position.z += 630;
    }

    // Toll Plaza positioning & smooth boom gate lifting
    if (params.tollZ !== null && params.tollZ > playerZ - 60 && params.tollZ < playerZ + 440) {
      this.tollGroup.visible = true;
      this.tollGroup.position.z = params.tollZ;
      const blinkOn = Math.floor(performance.now() / 260) % 2 === 0;
      const blockedColor = blinkOn ? 0xf59e0b : 0x451a03;
      this.blockedLeftSignalMat.color.setHex(blockedColor);
      this.blockedRightSignalMat.color.setHex(blockedColor);
      for (let i = 0; i < 4; i++) {
        const target = this.gateOpenStates[i] ? 1.35 : 0;
        this.gateAngles[i] += (target - this.gateAngles[i]) * Math.min(1, dt * 8);
        this.tollGatePivots[i].rotation.z = this.gateAngles[i];
      }
    } else {
      this.tollGroup.visible = false;
    }

    // R&R pit stop
    if (params.rnrZ !== null && params.rnrZ > playerZ - 70 && params.rnrZ < playerZ + 420) {
      this.rnrGroup.visible = true;
      this.rnrGroup.position.z = params.rnrZ;
    } else {
      this.rnrGroup.visible = false;
    }

    // AES Camera pole
    if (params.aesZ !== null && params.aesZ > playerZ - 50 && params.aesZ < playerZ + 420) {
      this.aesGroup.visible = true;
      this.aesGroup.position.z = params.aesZ;
    } else {
      this.aesGroup.visible = false;
    }

    // Traffic pool sync (with spinning alloy wheels, impact wobble & directional turn signals)
    const flashOn = Math.floor(performance.now() / 160) % 2 === 0;
    const signalBlink = Math.floor(performance.now() / 170) % 2 === 0;
    for (let i = 0; i < this.trafficPool.length; i++) {
      const slot = this.trafficPool[i];
      const item = params.traffic[i];
      if (!item) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      slot.group.position.set(item.x, 0, item.z);
      const wobble = (item.wobbleTimer ?? 0) > 0
        ? Math.sin(performance.now() * 0.045) * Math.min(0.14, (item.wobbleTimer ?? 0) * 0.22)
        : 0;
      slot.group.rotation.y = (item.laneYawRad ?? 0) + wobble;
      slot.group.rotation.z = wobble * 0.55;
      slot.headlightMat.color.setHex(item.flashing && flashOn ? 0xffffff : 0xfef9c3);
      const leftOn = (item.signalDir === -1 || (item.hazardTimer ?? 0) > 0) && signalBlink;
      const rightOn = (item.signalDir === 1 || (item.hazardTimer ?? 0) > 0) && signalBlink;
      slot.leftSignalMat.color.setHex(leftOn ? 0xfbbf24 : 0x451a03);
      slot.rightSignalMat.color.setHex(rightOn ? 0xfbbf24 : 0x451a03);
      slot.wheelAngle += (item.speedMs / 0.36) * dt;
      for (const w of slot.wheels) {
        w.rotation.x = slot.wheelAngle;
      }
    }

    // Player car
    this.playerHandle.setBraking(Boolean(params.playerBraking));
    this.playerHandle.setHighBeam(Boolean(params.playerHighBeam));
    this.playerHandle.setRevVisuals(
      params.playerRpmNorm,
      params.playerThrottle,
      params.playerBoost,
      params.playerFlame,
      params.playerEvActive,
      Boolean(params.playerBoosting)
    );
    this.playerHandle.group.position.set(playerX, 0, playerZ);
    const clampedYaw = Math.max(-0.32, Math.min(0.32, params.playerSteerYaw));
    this.playerHandle.group.rotation.y = clampedYaw;
    this.playerHandle.group.rotation.z = Math.max(-0.06, Math.min(0.06, -clampedYaw * 0.18));

    this.wheelAngle += (params.playerSpeedMs / Math.max(0.2, this.playerCar.visual.wheelRadius)) * dt;
    for (const w of this.playerHandle.wheels) {
      w.rotation.x = this.wheelAngle;
    }

    this.smokePool.update(dt);
    this.sparkPool.update(dt);
    this.camShake = Math.max(
      this.camShake - dt * 0.85,
      params.playerBoosting ? 0.05 : 0
    );
    const jx = this.camShake > 0.001 ? (Math.random() - 0.5) * this.camShake : 0;
    const jy = this.camShake > 0.001 ? (Math.random() - 0.5) * this.camShake : 0;
    const fovBoost = Math.min(24, params.playerSpeedMs * 0.24 + (params.playerBoosting ? 8 : 0));

    if (this.cameraMode === 'hood') {
      this.camera.fov = 58 + fovBoost;
      this.camera.position.set(playerX + jx * 0.4, this.playerCar.visual.height * 0.72 + jy * 0.4, playerZ + 0.6);
      this.camera.lookAt(playerX + params.playerSteerYaw * 6, this.playerCar.visual.height * 0.64, playerZ + 52);
    } else if (this.cameraMode === 'bumper') {
      this.camera.fov = 62 + fovBoost;
      this.camera.position.set(playerX + jx * 0.4, 0.58 + jy * 0.3, playerZ + this.playerCar.visual.length * 0.5 + 0.25);
      this.camera.lookAt(playerX + params.playerSteerYaw * 6, 0.55, playerZ + 58);
    } else {
      this.camera.fov = 52 + fovBoost;
      this.camera.position.set(playerX * 0.78 + jx, 3.3 + jy, playerZ - 8.4 - Math.min(1.6, params.playerSpeedMs * 0.018));
      this.camera.lookAt(playerX * 0.9, 1.05, playerZ + 22);
    }
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyGraphics(this.graphics);
    this.renderer.setSize(w, h, false);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.onResizeBound);
    this.playerHandle.dispose();
    this.smokePool.dispose();
    this.sparkPool.dispose();
    this.skyDome.dispose();
    this.skyline.dispose();
    disposeObject3D(this.scene);
    this.studioEnv.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    const el = this.renderer.domElement;
    if (el.parentNode) el.parentNode.removeChild(el);
  }
}
