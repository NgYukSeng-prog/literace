import * as THREE from 'three';
import type { CarSpec, GraphicsQuality, TimeOfDay } from '../../types';
import {
  HIGHWAY_LANE_X,
  TOLL_LANE_META,
  type TollLaneType,
} from '../highwayRules';
import type { CameraMode } from '../input';
import { buildProceduralCar, type ProceduralCarHandle } from './carBuilder';
import { disposeObject3D } from './dispose';
import { tryLoadGlbCar } from './modelLoader';
import { TireSmokePool } from './particles';
import { setupStudioEnvironment, type StudioEnvHandle } from './studioLighting';

export type TrafficKind = 'lorry' | 'bus' | 'sedan' | 'myvi' | 'hilux';

export interface TrafficRenderItem {
  id: number;
  kind: TrafficKind;
  x: number;
  z: number;
  speedMs: number;
  flashing: boolean;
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

function createRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b2028';
    ctx.fillRect(0, 0, 512, 512);

    // Asphalt grain
    for (let i = 0; i < 2400; i++) {
      const v = 24 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 3);
    }

    // Emergency shoulder yellow edge lines (road covers 18m: lanes occupy central 14.4m)
    const leftEdge = Math.round((1.8 / 18) * 512);
    const rightEdge = 512 - leftEdge;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(leftEdge - 3, 0, 6, 512);
    ctx.fillRect(rightEdge - 3, 0, 6, 512);

    // 3 dashed white lane dividers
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
  headlightMat: THREE.MeshBasicMaterial;
  hazardMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  const hazardMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });

  let bodyLen = 4.2;
  let bodyW = 1.75;
  let bodyH = 1.3;
  let bodyColor = 0x64748b;

  if (kind === 'lorry') {
    bodyLen = 7.4;
    bodyW = 2.3;
    bodyH = 2.9;
    bodyColor = 0xe2e8f0;
  } else if (kind === 'bus') {
    bodyLen = 10.6;
    bodyW = 2.5;
    bodyH = 3.2;
    bodyColor = 0x0ea5e9;
  } else if (kind === 'hilux') {
    bodyLen = 5.2;
    bodyW = 1.95;
    bodyH = 1.75;
    bodyColor = 0x1e293b;
  } else if (kind === 'myvi') {
    bodyLen = 3.85;
    bodyW = 1.72;
    bodyH = 1.48;
    bodyColor = 0xdc2626;
  } else {
    bodyColor = [0x94a3b8, 0xe8edf5, 0x334155, 0x2563eb][Math.floor(Math.random() * 4)];
  }

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness: kind === 'lorry' || kind === 'bus' ? 0.25 : 0.55,
    roughness: 0.35,
  });

  if (kind === 'lorry') {
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(bodyW, 2.35, 5.2), bodyMat);
    cargo.position.set(0, 1.75, -0.9);
    group.add(cargo);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.92, 1.7, 1.8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
    );
    cab.position.set(0, 1.25, 2.65);
    group.add(cab);
  } else {
    const main = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH * 0.62, bodyLen), bodyMat);
    main.position.set(0, 0.35 + bodyH * 0.31, 0);
    group.add(main);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.88, bodyH * 0.42, bodyLen * (kind === 'bus' ? 0.94 : 0.55)),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 })
    );
    cabin.position.set(0, 0.35 + bodyH * 0.78, kind === 'bus' ? 0 : -0.15);
    group.add(cabin);
  }

  // Headlights (front = +Z) & Taillights (rear = -Z)
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.12), headlightMat);
    hl.position.set(side * (bodyW * 0.34), 0.72, bodyLen * 0.5 + 0.02);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.12), tailMat);
    tl.position.set(side * (bodyW * 0.34), 0.75, -bodyLen * 0.5 - 0.02);
    group.add(tl);
  }

  const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-bodyW * 0.48, bodyLen * 0.33],
    [bodyW * 0.48, bodyLen * 0.33],
    [-bodyW * 0.48, -bodyLen * 0.33],
    [bodyW * 0.48, -bodyLen * 0.33],
  ]) {
    const w = new THREE.Mesh(wGeo, wheelMat);
    w.position.set(wx, 0.34, wz);
    group.add(w);
  }

  return { group, headlightMat, hazardMat };
}

export class HighwayScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private playerHandle: ProceduralCarHandle;
  private readonly smokePool: TireSmokePool;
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
  private readonly blockedHazardMat: THREE.MeshBasicMaterial;
  private readonly rnrGroup: THREE.Group;
  private readonly aesGroup: THREE.Group;
  private readonly aesBulbMat: THREE.MeshBasicMaterial;
  private readonly trafficPool: Array<{
    group: THREE.Group;
    kind: TrafficKind;
    headlightMat: THREE.MeshBasicMaterial;
    hazardMat: THREE.MeshBasicMaterial;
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
    this.scene.fog = new THREE.FogExp2(palette.fog, 0.0046);

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.2, 480);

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

    // Repeating ground plane & rolling highway asphalt chunks (3 chunks x 220m)
    const groundMat = new THREE.MeshStandardMaterial({ color: palette.grass, roughness: 0.95 });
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

    for (let i = 0; i < 16; i++) {
      const grp = new THREE.Group();
      grp.position.z = i * 32 - 32;

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.75, 32.2), railMat);
        rail.position.set(side * 9.3, 0.45, 0);
        grp.add(rail);

        // Oil Palm tree
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 6.2, 6), trunkMat);
        trunk.position.set(side * (14 + (i % 3) * 3.5), 3.1, (i % 2) * 8);
        grp.add(trunk);

        const crown = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.2, 7), frondMat);
        crown.position.set(trunk.position.x, 6.6, trunk.position.z);
        grp.add(crown);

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

      if (i % 4 === 0) {
        const hillL = new THREE.Mesh(new THREE.ConeGeometry(34, 18, 7), hillMat);
        hillL.position.set(-52, 8, 0);
        grp.add(hillL);
        const hillR = new THREE.Mesh(new THREE.ConeGeometry(38, 22, 7), hillMat);
        hillR.position.set(56, 10, 14);
        grp.add(hillR);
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
    this.blockedHazardMat = blocked.hazardMat;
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
        kind: k,
        headlightMat: built.headlightMat,
        hazardMat: built.hazardMat,
      });
    }

    // Smoke Pool & Player Car
    this.smokePool = new TireSmokePool(30);
    this.scene.add(this.smokePool.group);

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

  public triggerImpactShake(): void {
    this.camShake = 0.28;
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
    tollZ: number | null;
    rnrZ: number | null;
    aesZ: number | null;
    traffic: TrafficRenderItem[];
    dt: number;
  }): void {
    if (this.disposed) return;
    const { dt, playerX, playerZ } = params;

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
      this.blockedHazardMat.color.setHex(blinkOn ? 0xf59e0b : 0x451a03);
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

    // Traffic pool sync
    const flashOn = Math.floor(performance.now() / 160) % 2 === 0;
    for (let i = 0; i < this.trafficPool.length; i++) {
      const slot = this.trafficPool[i];
      const item = params.traffic[i];
      if (!item) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      slot.group.position.set(item.x, 0, item.z);
      slot.headlightMat.color.setHex(item.flashing && flashOn ? 0xffffff : 0xfef9c3);
    }

    // Player car
    this.playerHandle.setBraking(Boolean(params.playerBraking));
    this.playerHandle.setRevVisuals(
      params.playerRpmNorm,
      params.playerThrottle,
      params.playerBoost,
      params.playerFlame,
      params.playerEvActive,
      Boolean(params.playerBoosting)
    );
    this.playerHandle.group.position.set(playerX, 0, playerZ);
    this.playerHandle.group.rotation.y = params.playerSteerYaw;
    this.playerHandle.group.rotation.z = -params.playerSteerYaw * 0.25;

    this.wheelAngle += (params.playerSpeedMs / Math.max(0.2, this.playerCar.visual.wheelRadius)) * dt;
    for (const w of this.playerHandle.wheels) {
      w.rotation.x = this.wheelAngle;
    }

    this.smokePool.update(dt);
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
    disposeObject3D(this.scene);
    this.studioEnv.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    const el = this.renderer.domElement;
    if (el.parentNode) el.parentNode.removeChild(el);
  }
}
