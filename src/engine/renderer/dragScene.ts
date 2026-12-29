import * as THREE from 'three';
import type { CarSpec, GraphicsQuality, TimeOfDay } from '../../types';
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
import { TireSmokePool } from './particles';
import { setupStudioEnvironment, type StudioEnvHandle } from './studioLighting';

export type DragTreeState = 'idle' | 'amber1' | 'amber2' | 'amber3' | 'green' | 'foul';

export interface DragSceneOptions {
  container: HTMLElement;
  playerCar: CarSpec;
  playerPaint: string;
  playerPlate: string;
  rivalCar?: CarSpec | null;
  rivalPaint?: string;
  rivalPlate?: string;
  timeOfDay: TimeOfDay;
  graphics: GraphicsQuality;
}

interface EnvPalette {
  bg: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  sunColor: number;
  sunInt: number;
  grass: number;
}

const ENV_PALETTES: Record<TimeOfDay, EnvPalette> = {
  night: {
    bg: 0x050912,
    fog: 0x060b16,
    hemiSky: 0x38bdf8,
    hemiGround: 0x0f172a,
    hemiInt: 0.72,
    sunColor: 0xe0f2fe,
    sunInt: 1.55,
    grass: 0x0c2119,
  },
  sunset: {
    bg: 0x3b1b32,
    fog: 0x3b1b32,
    hemiSky: 0xfb923c,
    hemiGround: 0x1f1630,
    hemiInt: 0.95,
    sunColor: 0xffc88a,
    sunInt: 2.35,
    grass: 0x1d3118,
  },
  day: {
    bg: 0x38bdf8,
    fog: 0x7dd3fc,
    hemiSky: 0xf0f9ff,
    hemiGround: 0x334155,
    hemiInt: 1.15,
    sunColor: 0xffffff,
    sunInt: 2.5,
    grass: 0x1f5f35,
  },
};

function createBannerTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  checkered = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (checkered) {
      const sz = 24;
      for (let x = 0; x < canvas.width; x += sz) {
        ctx.fillStyle = (x / sz) % 2 === 0 ? '#ffffff' : '#09090b';
        ctx.fillRect(x, 0, sz, sz);
        ctx.fillStyle = (x / sz) % 2 === 0 ? '#09090b' : '#ffffff';
        ctx.fillRect(x, canvas.height - sz, sz, sz);
      }
    } else {
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, canvas.width, 12);
      ctx.fillRect(0, canvas.height - 12, canvas.width, 12);
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, canvas.width / 2, 68);

    ctx.fillStyle = accentHex;
    ctx.font = '700 28px "Segoe UI", Arial, sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 118);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createDistanceSignTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 244, 116);
    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 56px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createKerbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f1f5f9';
      ctx.fillRect(0, i * 64, 64, 64);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 140);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#191d26';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle aggregate grit
    for (let i = 0; i < 3200; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 22 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      ctx.fillRect(x, y, 2, 3);
    }

    // Center dashed line
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(250, 32, 12, 180);
    ctx.fillRect(250, 288, 12, 180);

    // Edge lines
    ctx.fillStyle = 'rgba(248,250,252,0.8)';
    ctx.fillRect(10, 0, 10, 512);
    ctx.fillRect(492, 0, 10, 512);

    // Rubber tire tracks in both lanes
    ctx.fillStyle = 'rgba(5,7,12,0.34)';
    ctx.fillRect(92, 0, 36, 512);
    ctx.fillRect(156, 0, 36, 512);
    ctx.fillRect(320, 0, 36, 512);
    ctx.fillRect(384, 0, 36, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 95);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class DragScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly keyLight: THREE.DirectionalLight;
  private playerHandle: ProceduralCarHandle;
  private rivalHandle: ProceduralCarHandle | null = null;
  private readonly smokePool: TireSmokePool;
  private readonly skyDome: SkyDomeHandle;
  private readonly skyline: MalaysiaSkylineHandle;
  private readonly studioEnv: StudioEnvHandle;
  private readonly resizeObserver: ResizeObserver;

  private readonly treeBulbs: {
    amber1: THREE.MeshStandardMaterial;
    amber2: THREE.MeshStandardMaterial;
    amber3: THREE.MeshStandardMaterial;
    green: THREE.MeshStandardMaterial;
    red: THREE.MeshStandardMaterial;
  };

  private readonly playerCar: CarSpec;
  private readonly rivalCar: CarSpec | null;
  private cameraMode: CameraMode = 'chase';
  private graphics: GraphicsQuality;
  private smokeTimer = 0;
  private wheelAngleP = 0;
  private wheelAngleR = 0;
  private camShake = 0;
  private lastPlayerZ = 0;
  private lastPlayerSpeedMs = 0;
  private disposed = false;

  private readonly onResizeBound: () => void;

  constructor(options: DragSceneOptions) {
    this.container = options.container;
    this.playerCar = options.playerCar;
    this.rivalCar = options.rivalCar ?? null;
    this.graphics = options.graphics;

    const palette = ENV_PALETTES[options.timeOfDay];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(palette.bg);
    this.scene.fog = new THREE.FogExp2(palette.fog, 0.0022);

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.2, 650);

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

    // Studio metallic reflections
    this.studioEnv = setupStudioEnvironment(this.renderer, this.scene, options.timeOfDay);

    // Lighting
    const hemi = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, palette.hemiInt);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(palette.sunColor, palette.sunInt);
    this.keyLight.position.set(22, 48, 30);
    this.keyLight.castShadow = false; // Crisp contact shadows keep mobile Safari locked at 60 FPS
    this.scene.add(this.keyLight);

    this.applyGraphics(options.graphics);

    // Malaysian Atmospheric Sky Dome & Kuala Lumpur Horizon Skyline
    this.skyDome = createMalaysiaSkyDome(options.timeOfDay, 480);
    this.scene.add(this.skyDome.mesh);
    this.skyline = createMalaysiaSkylineGroup(options.timeOfDay, 1.4);
    this.skyline.group.position.set(0, -1, 355);
    this.scene.add(this.skyline.group);

    // Surrounding ground
    const groundMat = new THREE.MeshStandardMaterial({
      color: palette.grass,
      roughness: 0.95,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(360, 1250), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, 500);
    this.scene.add(ground);

    // Drag Strip Asphalt (14m wide x 1120m long)
    const asphaltTex = createAsphaltTexture();
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.62,
      metalness: 0.14,
    });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(14, 1120), asphaltMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0, 500);
    this.scene.add(strip);

    // Start & Finish lines
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const startLine = new THREE.Mesh(new THREE.PlaneGeometry(13.8, 0.5), whiteLineMat);
    startLine.rotation.x = -Math.PI / 2;
    startLine.position.set(0, 0.01, 0);
    this.scene.add(startLine);

    const sixtyFtLine = new THREE.Mesh(
      new THREE.PlaneGeometry(13.8, 0.25),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    sixtyFtLine.rotation.x = -Math.PI / 2;
    sixtyFtLine.position.set(0, 0.01, 18.288);
    this.scene.add(sixtyFtLine);

    // Checkered 402m Finish Strip
    const finTex = createBannerTexture('', '', '#ffffff', '#000000', true);
    const finStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 2.4),
      new THREE.MeshBasicMaterial({ map: finTex })
    );
    finStrip.rotation.x = -Math.PI / 2;
    finStrip.position.set(0, 0.012, 402.336);
    this.scene.add(finStrip);

    // FIA Red-White Kerbs
    const kerbTex = createKerbTexture();
    const kerbMat = new THREE.MeshStandardMaterial({
      map: kerbTex,
      roughness: 0.72,
    });
    for (const side of [-1, 1]) {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 1120), kerbMat);
      kerb.position.set(side * 7.45, 0.02, 500);
      this.scene.add(kerb);
    }

    // Concrete Pit Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.35, 1120), wallMat);
      wall.position.set(side * 10.6, 0.65, 500);
      this.scene.add(wall);
    }

    // Stylized Sepang Lotus-Leaf Grandstand Canopy (left side)
    this.buildSepangGrandstand();

    // Start & Finish Gantries
    this.buildGantry(0, 'SEPANG DRAG · LITERACE', '402M QUARTER MILE STRIP', '#070b14', '#06b6d4', false);
    this.buildGantry(402.336, '402M FINISH', 'TRAP SPEED TIMING BEAM', '#0f172a', '#f59e0b', true);

    // Distance Boards along right wall
    const boards: Array<[number, string]> = [
      [18.288, '60 FT'],
      [100, '100 M'],
      [200, '200 M'],
      [300, '300 M'],
      [402.336, '402 M'],
    ];
    const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
    for (const [z, label] of boards) {
      const tex = createDistanceSignTexture(label);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 1.6),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
      );
      sign.position.set(9.4, 2.2, z);
      sign.rotation.y = Math.PI;
      this.scene.add(sign);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), postMat);
      post.position.set(9.4, 1.1, z);
      this.scene.add(post);
    }

    // Floodlight Towers
    const lampMat = new THREE.MeshBasicMaterial({
      color: options.timeOfDay === 'night' ? 0xe0f2fe : 0xfef3c7,
    });
    for (let z = 30; z <= 520; z += 70) {
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.35, 13, 0.35), postMat);
        pole.position.set(side * 12.2, 6.5, z);
        this.scene.add(pole);

        const head = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.7), lampMat);
        head.position.set(side * 11.4, 12.8, z);
        this.scene.add(head);
      }
    }

    // Christmas Tree Staging Column between lanes at z = 12
    const treeGroup = new THREE.Group();
    treeGroup.position.set(0, 0, 12);
    const treePost = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 3.8, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.5, metalness: 0.6 })
    );
    treePost.position.y = 1.9;
    treeGroup.add(treePost);

    const makeBulb = (y: number, color: number) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: color,
        emissiveIntensity: 0.05,
        roughness: 0.2,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat);
      bulb.position.set(0, y, -0.22);
      treeGroup.add(bulb);
      return mat;
    };
    const whiteStage = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.16, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
    );
    whiteStage.position.set(0, 3.55, -0.2);
    treeGroup.add(whiteStage);

    this.treeBulbs = {
      amber1: makeBulb(3.0, 0xf59e0b),
      amber2: makeBulb(2.45, 0xf59e0b),
      amber3: makeBulb(1.9, 0xf59e0b),
      green: makeBulb(1.3, 0x22c55e),
      red: makeBulb(0.75, 0xef4444),
    };
    this.scene.add(treeGroup);

    // Smoke Particle Pool
    this.smokePool = new TireSmokePool(38);
    this.scene.add(this.smokePool.group);

    // Player & Rival Cars (with automatic 1:1 .glb / custom preview upgrade)
    this.playerHandle = buildProceduralCar(options.playerCar, options.playerPaint, options.playerPlate);
    this.playerHandle.group.position.set(-2.35, 0, 0);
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

    if (this.rivalCar) {
      const rCar = this.rivalCar;
      const rPaint = options.rivalPaint || rCar.defaultColor;
      const rPlate = options.rivalPlate || rCar.defaultPlate;
      this.rivalHandle = buildProceduralCar(rCar, rPaint, rPlate);
      this.rivalHandle.group.position.set(2.35, 0, 0);
      this.scene.add(this.rivalHandle.group);

      void tryLoadGlbCar(rCar, rPaint, rPlate).then((glb) => {
        if (!glb) return;
        if (this.disposed || !this.rivalHandle) {
          glb.dispose();
          return;
        }
        glb.group.position.copy(this.rivalHandle.group.position);
        glb.group.rotation.copy(this.rivalHandle.group.rotation);
        this.scene.remove(this.rivalHandle.group);
        this.rivalHandle.dispose();
        this.rivalHandle = glb;
        this.scene.add(glb.group);
      });
    }

    this.resize();
    this.updateCamera(0, 0, 0);
    this.renderer.render(this.scene, this.camera);

    this.onResizeBound = () => this.resize();
    window.addEventListener('resize', this.onResizeBound);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
  }

  private buildSepangGrandstand(): void {
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.45,
      metalness: 0.15,
      side: THREE.DoubleSide,
    });
    const tierMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.45,
    });

    // Stepped seating block
    const seating = new THREE.Mesh(new THREE.BoxGeometry(10, 7.5, 220), tierMat);
    seating.position.set(-18, 3.6, 120);
    this.scene.add(seating);

    // Iconic scalloped curved white lotus-leaf roof sections
    const roofGeo = new THREE.CylinderGeometry(16, 16, 44, 16, 1, true, Math.PI * 0.15, Math.PI * 0.7);
    roofGeo.rotateX(Math.PI / 2);
    for (let z = 30; z <= 210; z += 45) {
      const leaf = new THREE.Mesh(roofGeo, canopyMat);
      leaf.position.set(-18, 12.2, z);
      leaf.scale.set(1, 0.36, 1);
      this.scene.add(leaf);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.35, 42), accentMat);
      stripe.position.set(-11.8, 10.6, z);
      this.scene.add(stripe);
    }

    // Opposite-side Sepang Pit Building & Race Control Tower
    const pitBuilding = new THREE.Mesh(new THREE.BoxGeometry(10, 8.2, 160), tierMat);
    pitBuilding.position.set(19, 4.1, 110);
    this.scene.add(pitBuilding);
    const towerShaft = new THREE.Mesh(new THREE.BoxGeometry(4.5, 22, 5.2), tierMat);
    towerShaft.position.set(19, 11, 22);
    this.scene.add(towerShaft);
    const towerPod = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 4.8, 7.6),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32 })
    );
    towerPod.position.set(19, 23.5, 22);
    this.scene.add(towerPod);

    // Jalur Gemilang flags & lush oil palms lining the Sepang drag strip
    const palmTrunk = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const palmFrond = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.84 });
    for (let z = 18; z <= 380; z += 56) {
      const flagR = createJalurGemilangFlag(6.2);
      flagR.position.set(11.4, 1.3, z);
      this.scene.add(flagR);
      const flagL = createJalurGemilangFlag(6.2);
      flagL.position.set(-11.4, 1.3, z + 24);
      this.scene.add(flagL);

      const palmR = createLushOilPalm(palmTrunk, palmFrond, 1.0 + ((z / 56) % 2) * 0.2);
      palmR.position.set(28, 0, z + 12);
      this.scene.add(palmR);
      const palmL = createLushOilPalm(palmTrunk, palmFrond, 1.1);
      palmL.position.set(-30, 0, z + 18);
      this.scene.add(palmL);
    }
  }

  private buildGantry(
    z: number,
    title: string,
    subtitle: string,
    bg: string,
    accent: string,
    checkered: boolean
  ): void {
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.7,
      roughness: 0.35,
    });
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.2, 0.65), pillarMat);
      p.position.set(side * 9.8, 4.1, z);
      this.scene.add(p);
    }
    const tex = createBannerTexture(title, subtitle, bg, accent, checkered);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(20.4, 2.5, 0.5),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    board.position.set(0, 7.6, z);
    this.scene.add(board);
  }

  private getMaxPixelRatio(q: GraphicsQuality): number {
    const dpr = window.devicePixelRatio || 1;
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (q === 'low') return 1;
    if (q === 'medium' || isTouch) return Math.min(dpr, 1.5);
    return Math.min(dpr, 2.0);
  }

  public applyGraphics(q: GraphicsQuality): void {
    this.graphics = q;
    this.renderer.setPixelRatio(this.getMaxPixelRatio(q));
  }

  public setTreeState(state: DragTreeState): void {
    const set = (m: THREE.MeshStandardMaterial, on: boolean, intensity = 3.5) => {
      m.emissiveIntensity = on ? intensity : 0.05;
      m.color.setHex(on ? 0xffffff : 0x1e293b);
    };
    set(this.treeBulbs.amber1, state === 'amber1' || state === 'amber2' || state === 'amber3');
    set(this.treeBulbs.amber2, state === 'amber2' || state === 'amber3');
    set(this.treeBulbs.amber3, state === 'amber3');
    set(this.treeBulbs.green, state === 'green', 4.5);
    set(this.treeBulbs.red, state === 'foul', 4.5);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public updateFrame(params: {
    playerZ: number;
    playerSpeedMs: number;
    playerPitch: number;
    playerRpmNorm: number;
    playerThrottle: number;
    playerBoost: number;
    playerFlame: number;
    playerWheelspin: number;
    playerEvActive: boolean;
    playerBoosting?: boolean;
    playerBraking?: boolean;
    rivalZ?: number;
    rivalSpeedMs?: number;
    rivalPitch?: number;
    rivalFlame?: number;
    dt: number;
  }): void {
    if (this.disposed) return;

    const { dt } = params;
    this.lastPlayerZ = params.playerZ;
    this.lastPlayerSpeedMs = params.playerSpeedMs;

    // Position & wheel spin — Player
    this.playerHandle.group.position.set(-2.35, 0, params.playerZ);
    this.playerHandle.group.rotation.x = params.playerPitch;
    this.playerHandle.setBraking(Boolean(params.playerBraking));
    this.playerHandle.setRevVisuals(
      params.playerRpmNorm,
      params.playerThrottle,
      params.playerBoost,
      params.playerFlame,
      params.playerEvActive,
      Boolean(params.playerBoosting)
    );
    this.playerHandle.group.position.x = -2.35;
    this.playerHandle.group.position.z = params.playerZ;

    this.wheelAngleP += (params.playerSpeedMs / Math.max(0.2, this.playerCar.visual.wheelRadius)) * dt;
    for (const w of this.playerHandle.wheels) {
      w.rotation.x = this.wheelAngleP;
    }

    // Tire smoke puffs under heavy wheelspin
    this.smokeTimer += dt;
    if (params.playerWheelspin > 0.18 && this.smokeTimer > 0.045) {
      this.smokeTimer = 0;
      const rearZ = params.playerZ - this.playerCar.visual.wheelbase * 0.5;
      for (const side of [-0.72, 0.72]) {
        this.smokePool.emit(
          -2.35 + side,
          0.18,
          rearZ,
          (Math.random() - 0.5) * 0.6,
          0.9 + Math.random() * 0.5,
          -Math.max(1, params.playerSpeedMs * 0.15),
          0xe2e8f0,
          0.45 + params.playerWheelspin * 0.35
        );
      }
    }

    // Position & wheel spin — Rival
    if (this.rivalHandle && this.rivalCar && typeof params.rivalZ === 'number') {
      const rSpeed = params.rivalSpeedMs ?? 0;
      this.rivalHandle.group.position.set(2.35, 0, params.rivalZ);
      this.rivalHandle.group.rotation.x = params.rivalPitch ?? 0;
      this.rivalHandle.setRevVisuals(
        Math.min(1, rSpeed / 70),
        rSpeed > 0.2 ? 1 : 0.3,
        0.5,
        params.rivalFlame ?? 0,
        false
      );
      this.rivalHandle.group.position.x = 2.35;
      this.rivalHandle.group.position.z = params.rivalZ;
      this.wheelAngleR += (rSpeed / Math.max(0.2, this.rivalCar.visual.wheelRadius)) * dt;
      for (const w of this.rivalHandle.wheels) {
        w.rotation.x = this.wheelAngleR;
      }
    }

    this.smokePool.update(dt);
    this.skyDome.mesh.position.set(0, 0, params.playerZ);
    this.skyline.group.position.set(0, -1, params.playerZ + 355);
    this.camShake = Math.max(
      this.camShake - dt * 0.4,
      params.playerFlame * 0.04 +
        params.playerWheelspin * 0.02 +
        (params.playerBoosting ? 0.055 : 0) +
        Math.max(0, params.playerSpeedMs - 45) * 0.0005
    );
    this.updateCamera(
      this.lastPlayerZ,
      this.lastPlayerSpeedMs + (params.playerBoosting ? 24 : 0),
      this.camShake
    );
    this.renderer.render(this.scene, this.camera);
  }

  private updateCamera(playerZ: number, speedMs: number, shake: number): void {
    const jx = shake > 0.001 ? (Math.random() - 0.5) * shake : 0;
    const jy = shake > 0.001 ? (Math.random() - 0.5) * shake : 0;
    const speedFovBoost = Math.min(18, speedMs * 0.26);

    if (this.cameraMode === 'hood') {
      this.camera.fov = 58 + speedFovBoost * 0.9;
      this.camera.position.set(
        -2.35 + jx * 0.4,
        this.playerCar.visual.height * 0.72 + jy * 0.4,
        playerZ + 0.55
      );
      this.camera.lookAt(-2.35, this.playerCar.visual.height * 0.65, playerZ + 42);
    } else if (this.cameraMode === 'bumper') {
      this.camera.fov = 62 + speedFovBoost;
      this.camera.position.set(-2.35 + jx * 0.5, 0.58 + jy * 0.4, playerZ + this.playerCar.visual.length * 0.5 + 0.2);
      this.camera.lookAt(-2.35, 0.55, playerZ + 48);
    } else {
      // Dynamic Chase Camera slightly framing Rival lane too
      const lookX = this.rivalHandle ? -0.95 : -2.35;
      this.camera.fov = 50 + speedFovBoost;
      this.camera.position.set(-1.6 + jx, 2.75 + jy, playerZ - 7.8 - Math.min(1.6, speedMs * 0.02));
      this.camera.lookAt(lookX, 1.05, playerZ + 18);
    }
    this.camera.updateProjectionMatrix();
  }

  private resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.getMaxPixelRatio(this.graphics));
    this.renderer.setSize(width, height, false);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.onResizeBound);

    this.playerHandle.dispose();
    this.rivalHandle?.dispose();
    this.smokePool.dispose();
    this.skyDome.dispose();
    this.skyline.dispose();
    disposeObject3D(this.scene);
    this.studioEnv.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();

    const el = this.renderer.domElement;
    if (el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
}
