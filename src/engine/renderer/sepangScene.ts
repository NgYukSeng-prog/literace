import * as THREE from 'three';
import { sampleSepangAtS, SEPANG_TRACK } from '../../data/tracks';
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
import { ImpactSparkPool, TireSmokePool } from './particles';
import { setupStudioEnvironment, type StudioEnvHandle } from './studioLighting';

export interface SepangSceneOptions {
  container: HTMLElement;
  playerCar: CarSpec;
  playerPaint: string;
  playerPlate: string;
  timeOfDay: TimeOfDay;
  graphics: GraphicsQuality;
  showRacingLine: boolean;
}

const SEPANG_PALETTES: Record<
  TimeOfDay,
  { bg: number; fog: number; hemiSky: number; hemiGround: number; hemiInt: number; sunColor: number; sunInt: number; grass: number }
> = {
  night: {
    bg: 0x050912,
    fog: 0x060b16,
    hemiSky: 0x38bdf8,
    hemiGround: 0x0f172a,
    hemiInt: 0.78,
    sunColor: 0xe0f2fe,
    sunInt: 1.5,
    grass: 0x0b2218,
  },
  sunset: {
    bg: 0x3c1b30,
    fog: 0x4b2232,
    hemiSky: 0xfb923c,
    hemiGround: 0x1e1b4b,
    hemiInt: 0.96,
    sunColor: 0xfdba74,
    sunInt: 2.35,
    grass: 0x1d351d,
  },
  day: {
    bg: 0x38bdf8,
    fog: 0x7dd3fc,
    hemiSky: 0xf0f9ff,
    hemiGround: 0x334155,
    hemiInt: 1.18,
    sunColor: 0xffffff,
    sunInt: 2.55,
    grass: 0x1f6b3a,
  },
};

function buildRibbonGeometry(
  innerOffset: number,
  outerOffset: number,
  y: number,
  uScale = 1,
  vScale = 0.08,
  colorFn?: (zone: 'fast' | 'medium' | 'brake') => [number, number, number]
): THREE.BufferGeometry {
  const samples = SEPANG_TRACK.samples;
  const count = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= count; i++) {
    const pt = samples[i % count];
    const sAccum = i === count ? SEPANG_TRACK.totalLengthM : pt.s;

    const ix = pt.x + pt.nx * innerOffset;
    const iz = pt.z + pt.nz * innerOffset;
    const ox = pt.x + pt.nx * outerOffset;
    const oz = pt.z + pt.nz * outerOffset;

    positions.push(ix, y, iz, ox, y, oz);
    uvs.push(0, sAccum * vScale, uScale, sAccum * vScale);

    if (colorFn) {
      const [r, g, b] = colorFn(pt.zone);
      colors.push(r, g, b, r, g, b);
    }

    if (i < count) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colorFn) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createKerbStripTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 64, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(title: string, sub: string, bg = '#0f172a', accent = '#f59e0b'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 42px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 52);
    ctx.fillStyle = accent;
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(sub, 256, 94);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTrackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b2028';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const v = 22 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    // Subtle rubber racing-line wear groove along center track
    for (const offset of [78, 178]) {
      const g = ctx.createLinearGradient(offset - 24, 0, offset + 24, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, 'rgba(5,7,12,0.34)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(offset - 24, 0, 48, 256);
    }
    ctx.fillStyle = 'rgba(248,250,252,0.85)';
    ctx.fillRect(8, 0, 6, 256);
    ctx.fillRect(242, 0, 6, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class SepangScene {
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
  private readonly racingLineMesh: THREE.Mesh;
  private readonly resizeObserver: ResizeObserver;

  private readonly playerCar: CarSpec;
  private cameraMode: CameraMode = 'chase';
  private graphics: GraphicsQuality;
  private wheelAngle = 0;
  private smokeTimer = 0;
  private disposed = false;

  private readonly onResizeBound: () => void;

  constructor(options: SepangSceneOptions) {
    this.container = options.container;
    this.playerCar = options.playerCar;
    this.graphics = options.graphics;

    const palette = SEPANG_PALETTES[options.timeOfDay];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(palette.bg);
    this.scene.fog = new THREE.FogExp2(palette.fog, 0.0022);

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.2, 720);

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
    sun.position.set(160, 180, 120);
    this.scene.add(sun);

    this.applyGraphics(options.graphics);

    // Malaysian Atmospheric Sky Dome & Distant Kuala Lumpur Skyline (ahead of Pit Straight +Z!)
    this.skyDome = createMalaysiaSkyDome(options.timeOfDay, 540);
    this.scene.add(this.skyDome.mesh);
    this.skyline = createMalaysiaSkylineGroup(options.timeOfDay, 1.65);
    this.skyline.group.position.set(70, -2, 465);
    this.skyline.group.rotation.y = Math.PI;
    this.scene.add(this.skyline.group);

    // Base grass terrain
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({ color: palette.grass, roughness: 0.96 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(160, -0.08, 20);
    this.scene.add(grass);

    // Closed-loop Asphalt Ribbon
    const hw = SEPANG_TRACK.roadHalfWidthM;
    const kw = SEPANG_TRACK.kerbOuterM;
    const gw = SEPANG_TRACK.gravelOuterM;

    const asphaltMat = new THREE.MeshStandardMaterial({
      map: createAsphaltTrackTexture(),
      roughness: 0.62,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const roadMesh = new THREE.Mesh(buildRibbonGeometry(-hw, hw, 0, 1, 0.08), asphaltMat);
    this.scene.add(roadMesh);

    // Red-White FIA Kerbs
    const kerbMat = new THREE.MeshStandardMaterial({
      map: createKerbStripTexture(),
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    this.scene.add(new THREE.Mesh(buildRibbonGeometry(-kw, -hw, 0.02, 1, 0.25), kerbMat));
    this.scene.add(new THREE.Mesh(buildRibbonGeometry(hw, kw, 0.02, 1, 0.25), kerbMat));

    // Gravel runoff traps
    const gravelMat = new THREE.MeshStandardMaterial({
      color: 0xa89878,
      roughness: 0.98,
      side: THREE.DoubleSide,
    });
    this.scene.add(new THREE.Mesh(buildRibbonGeometry(-gw, -kw, -0.02, 1, 0.1), gravelMat));
    this.scene.add(new THREE.Mesh(buildRibbonGeometry(kw, gw, -0.02, 1, 0.1), gravelMat));

    // Toggleable Dynamic Racing Line (Emerald flat-out, Amber medium, Crimson braking)
    const lineGeo = buildRibbonGeometry(-0.42, 0.42, 0.04, 1, 0.1, (zone) =>
      zone === 'brake' ? [0.95, 0.2, 0.2] : zone === 'medium' ? [0.98, 0.72, 0.1] : [0.06, 0.85, 0.55]
    );
    const lineMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    this.racingLineMesh = new THREE.Mesh(lineGeo, lineMat);
    this.racingLineMesh.visible = options.showRacingLine;
    this.scene.add(this.racingLineMesh);

    // Iconic Start/Finish Timing Gantry + Checkered Strip at s = 0
    const startPt = sampleSepangAtS(0);
    const startAngle = Math.atan2(startPt.tx, startPt.tz);
    const gantryGroup = new THREE.Group();
    gantryGroup.position.set(startPt.x, 0, startPt.z);
    gantryGroup.rotation.y = startAngle;

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8.5, 0.8), pillarMat);
      p.position.set(side * (hw + 2.2), 4.25, 0);
      gantryGroup.add(p);
    }
    const signTex = createSignTexture('SEPANG CIRCUIT', 'MALAYSIA · LITERACE', '#070b14', '#ef4444');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(18.5, 2.4, 0.6),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    board.position.set(0, 7.6, 0);
    gantryGroup.add(board);

    const sfStripe = new THREE.Mesh(
      new THREE.PlaneGeometry(hw * 2, 1.8),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
    );
    sfStripe.rotation.x = -Math.PI / 2;
    sfStripe.position.y = 0.03;
    gantryGroup.add(sfStripe);
    this.scene.add(gantryGroup);

    // Iconic Lotus-Leaf Main Grandstand straddling the twin straights (x ~ 24)
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.42,
      metalness: 0.16,
      side: THREE.DoubleSide,
    });
    const tierMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const redAccent = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    const gsBase = new THREE.Mesh(new THREE.BoxGeometry(18, 6.5, 220), tierMat);
    gsBase.position.set(24, 3.25, 40);
    this.scene.add(gsBase);
    const roofGeo = new THREE.CylinderGeometry(24, 24, 48, 16, 1, true, Math.PI * 0.12, Math.PI * 0.76);
    roofGeo.rotateX(Math.PI / 2);
    for (let z = -60; z <= 140; z += 50) {
      const leaf = new THREE.Mesh(roofGeo, canopyMat);
      leaf.position.set(24, 12.6, z);
      leaf.scale.set(1, 0.34, 1);
      this.scene.add(leaf);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.35, 44), redAccent);
      stripe.position.set(24, 10.6, z);
      this.scene.add(stripe);
    }

    // Braking Distance Boards (150 / 100 / 50)
    const boardMatPost = new THREE.MeshStandardMaterial({ color: 0x475569 });
    for (const bb of SEPANG_TRACK.brakingBoards) {
      const pt = sampleSepangAtS(bb.s);
      const tex = createSignTexture(`${bb.label}`, 'BRAKE', '#09090b', '#facc15');
      const b = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 1.4),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
      );
      b.position.set(pt.x + pt.nx * (hw + 2.1), 1.9, pt.z + pt.nz * (hw + 2.1));
      b.rotation.y = Math.atan2(pt.tx, pt.tz) + Math.PI;
      this.scene.add(b);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 0.18), boardMatPost);
      post.position.set(b.position.x, 0.8, b.position.z);
      this.scene.add(post);
    }

    // Scattered Tropical Lush Oil Palms & Jalur Gemilang flags around infield
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
    for (let i = 0; i < 42; i++) {
      const pt = SEPANG_TRACK.samples[i * 10];
      if (!pt) continue;
      const side = i % 2 === 0 ? 1 : -1;
      const dist = gw + 8 + (i % 4) * 5;
      const tx = pt.x + pt.nx * side * dist;
      const tz = pt.z + pt.nz * side * dist;
      const palm = createLushOilPalm(trunkMat, leafMat, 0.95 + (i % 3) * 0.14);
      palm.position.set(tx, 0, tz);
      this.scene.add(palm);

      if (i % 7 === 0) {
        const flag = createJalurGemilangFlag(6.6);
        flag.position.set(pt.x - pt.nx * side * (gw + 2), 0, pt.z - pt.nz * side * (gw + 2));
        this.scene.add(flag);
      }
    }

    // Sepang Pit Building & Race Control Tower on main straight
    const pitTower = new THREE.Mesh(
      new THREE.BoxGeometry(8, 22, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
    );
    pitTower.position.set(-22, 11, -30);
    this.scene.add(pitTower);
    const towerDeck = new THREE.Mesh(
      new THREE.BoxGeometry(11, 4.5, 12),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 })
    );
    towerDeck.position.set(-22, 23, -30);
    this.scene.add(towerDeck);

    this.smokePool = new TireSmokePool(34);
    this.scene.add(this.smokePool.group);
    this.sparkPool = new ImpactSparkPool(42);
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

  public setShowRacingLine(show: boolean): void {
    this.racingLineMesh.visible = show;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public applyGraphics(q: GraphicsQuality): void {
    this.graphics = q;
    const dpr = window.devicePixelRatio || 1;
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.renderer.setPixelRatio(
      q === 'low' ? 1 : q === 'medium' || isTouch ? Math.min(dpr, 1.5) : Math.min(dpr, 2.0)
    );
  }

  public emitBarrierSparks(s: number, lateralM: number, sideSign: number): void {
    const pt = sampleSepangAtS(s);
    const sx = pt.x + pt.nx * lateralM;
    const sz = pt.z + pt.nz * lateralM;
    this.sparkPool.emitBurst(sx, 0.72, sz, 14, -pt.nx * sideSign, -pt.tz);
  }

  public updateFrame(params: {
    s: number;
    lateralM: number;
    slipAngleRad: number;
    speedMs: number;
    rpmNorm: number;
    throttle: number;
    boostBar: number;
    flameIntensity: number;
    smokeIntensity: number;
    evActiveExhaust: boolean;
    boosting?: boolean;
    braking?: boolean;
    dt: number;
  }): void {
    if (this.disposed) return;
    const { dt } = params;
    const pt = sampleSepangAtS(params.s);
    const px = pt.x + pt.nx * params.lateralM;
    const pz = pt.z + pt.nz * params.lateralM;
    const yaw = Math.atan2(pt.tx, pt.tz) + params.slipAngleRad;
    const carFx = Math.sin(yaw);
    const carFz = Math.cos(yaw);

    this.playerHandle.setBraking(Boolean(params.braking));
    this.playerHandle.setRevVisuals(
      params.rpmNorm,
      params.throttle,
      params.boostBar,
      params.flameIntensity,
      params.evActiveExhaust,
      Boolean(params.boosting)
    );
    this.playerHandle.group.position.set(px, 0, pz);
    this.playerHandle.group.rotation.y = yaw;

    this.wheelAngle += (params.speedMs / Math.max(0.2, this.playerCar.visual.wheelRadius)) * dt;
    for (const w of this.playerHandle.wheels) {
      w.rotation.x = this.wheelAngle;
    }

    this.smokeTimer += dt;
    if (params.smokeIntensity > 0.2 && this.smokeTimer > 0.05) {
      this.smokeTimer = 0;
      const rearX = px - carFx * 1.4;
      const rearZ = pz - carFz * 1.4;
      this.smokePool.emit(rearX, 0.2, rearZ, 0, 0.85, 0, 0xe2e8f0, 0.5 + params.smokeIntensity * 0.4);
    }
    this.smokePool.update(dt);
    this.sparkPool.update(dt);
    this.skyDome.mesh.position.set(px, 0, pz);

    // Blend chase camera 75% track tangent + 25% car heading so misalignment into corners reads immediately
    const camBx = pt.tx * 0.75 + carFx * 0.25;
    const camBz = pt.tz * 0.75 + carFz * 0.25;
    const camBLen = Math.max(1e-5, Math.hypot(camBx, camBz));
    const bx = camBx / camBLen;
    const bz = camBz / camBLen;

    const fovBoost = Math.min(24, params.speedMs * 0.25 + (params.boosting ? 8 : 0));
    if (this.cameraMode === 'hood') {
      this.camera.fov = 58 + fovBoost;
      this.camera.position.set(
        px + carFx * 0.6,
        this.playerCar.visual.height * 0.72,
        pz + carFz * 0.6
      );
      this.camera.lookAt(px + carFx * 45, this.playerCar.visual.height * 0.62, pz + carFz * 45);
    } else if (this.cameraMode === 'bumper') {
      this.camera.fov = 62 + fovBoost;
      this.camera.position.set(px + carFx * 2.1, 0.6, pz + carFz * 2.1);
      this.camera.lookAt(px + carFx * 50, 0.55, pz + carFz * 50);
    } else {
      this.camera.fov = 52 + fovBoost;
      const camBack = 8.4 + Math.min(1.6, params.speedMs * 0.018);
      this.camera.position.set(px - bx * camBack, 3.25, pz - bz * camBack);
      this.camera.lookAt(px + bx * 22, 1.0, pz + bz * 22);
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
