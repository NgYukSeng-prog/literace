import * as THREE from 'three';
import { POWERTRAIN_THEMES } from '../../data/cars';
import type { CarSpec, GraphicsQuality, TimeOfDay } from '../../types';
import { buildProceduralCar, type ProceduralCarHandle } from './carBuilder';
import { disposeObject3D } from './dispose';
import {
  createJalurGemilangFlag,
  createMalaysiaSkyDome,
  createMalaysiaSkylineGroup,
  type MalaysiaSkylineHandle,
  type SkyDomeHandle,
} from './malaysiaBackdrop';
import { tryLoadGlbCar } from './modelLoader';
import { setupStudioEnvironment, type StudioEnvHandle } from './studioLighting';

export interface ShowcaseSceneOptions {
  container: HTMLElement;
  car: CarSpec;
  paintHex: string;
  plate: string;
  timeOfDay: TimeOfDay;
  graphics: GraphicsQuality;
}

interface BackdropPreset {
  bg: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  keyColor: number;
  keyInt: number;
  rimColor: number;
  rimInt: number;
  floorColor: number;
  gridColor: number;
}

const BACKDROPS: Record<TimeOfDay, BackdropPreset> = {
  night: {
    bg: 0x070b14,
    fog: 0x070b14,
    hemiSky: 0x38bdf8,
    hemiGround: 0x0f172a,
    hemiInt: 0.72,
    keyColor: 0xf8fafc,
    keyInt: 2.3,
    rimColor: 0x06b6d4,
    rimInt: 1.8,
    floorColor: 0x0b1220,
    gridColor: 0x1e293b,
  },
  sunset: {
    bg: 0x2a1426,
    fog: 0x2a1426,
    hemiSky: 0xfb923c,
    hemiGround: 0x1e1b4b,
    hemiInt: 0.9,
    keyColor: 0xfed7aa,
    keyInt: 2.6,
    rimColor: 0xf43f5e,
    rimInt: 1.5,
    floorColor: 0x191220,
    gridColor: 0x4c1d45,
  },
  day: {
    bg: 0x1e3a5f,
    fog: 0x1e3a5f,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x334155,
    hemiInt: 1.15,
    keyColor: 0xffffff,
    keyInt: 2.7,
    rimColor: 0x38bdf8,
    rimInt: 1.1,
    floorColor: 0x1b2638,
    gridColor: 0x3b4d68,
  },
};

function createFiaRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const stripes = 32;
    const sw = canvas.width / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f1f5f9';
      ctx.fillRect(i * sw, 0, sw + 1, canvas.height);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class ShowcaseScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly bounceLight: THREE.DirectionalLight;
  private readonly frontFillLight: THREE.DirectionalLight;
  private readonly floorMat: THREE.MeshStandardMaterial;
  private readonly ringMat: THREE.MeshStandardMaterial;
  private readonly turretGroup: THREE.Group;
  private readonly skyDome: SkyDomeHandle;
  private readonly skyline: MalaysiaSkylineHandle;
  private readonly studioEnv: StudioEnvHandle;
  private readonly resizeObserver: ResizeObserver;

  private carHandle: ProceduralCarHandle | null = null;
  private currentCarId = '';
  private currentPaintHex = '';
  private currentPlate = '';
  private currentGlbRevision = -1;
  private loadGeneration = 0;
  private graphics: GraphicsQuality;

  // Dramatic front-3/4 showroom angle (~35° azimuth from front +Z, heroic low eye-level pitch)
  private orbitYaw = 0.61;
  private orbitPitch = 0.17;
  private orbitDist = 5.65;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private lastInteractionMs = 0;

  private offsetXRatio = 0;
  private offsetYRatio = 0;
  private camShake = 0;
  private rafId: number | null = null;
  private lastTimeMs = 0;
  private disposed = false;

  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: () => void;
  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onResizeBound: () => void;

  constructor(options: ShowcaseSceneOptions) {
    this.container = options.container;
    this.graphics = options.graphics;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(BACKDROPS[options.timeOfDay].fog, 0.012);
    this.scene.background = new THREE.Color(BACKDROPS[options.timeOfDay].bg);

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 640);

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
    this.applyGraphics(options.graphics);

    this.container.appendChild(this.renderer.domElement);

    // Studio PMREM reflections for clearcoat paint, chrome, and automotive glass
    this.studioEnv = setupStudioEnvironment(this.renderer, this.scene, options.timeOfDay);

    // Malaysian Atmospheric Sky Dome, KLCC/Merdeka 118/Menara KL Horizon Skyline & Paddock Flags
    this.skyDome = createMalaysiaSkyDome(options.timeOfDay, 420);
    this.scene.add(this.skyDome.mesh);
    this.skyline = createMalaysiaSkylineGroup(options.timeOfDay, 0.78);
    this.skyline.group.position.set(-165, -8, -265);
    this.skyline.group.rotation.y = 0.58;
    this.scene.add(this.skyline.group);
    for (const side of [-1, 1]) {
      const flag = createJalurGemilangFlag(5.2);
      flag.position.set(side * 5.2, -0.14, -5.8);
      flag.rotation.y = 0.45;
      this.scene.add(flag);
    }

    // Lighting rig
    const preset = BACKDROPS[options.timeOfDay];
    this.hemiLight = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, preset.hemiInt);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(preset.keyColor, preset.keyInt);
    this.keyLight.position.set(6, 9, 7);
    this.keyLight.castShadow = options.graphics !== 'low';
    this.keyLight.shadow.mapSize.width = options.graphics === 'high' ? 1024 : 512;
    this.keyLight.shadow.mapSize.height = options.graphics === 'high' ? 1024 : 512;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 25;
    const d = 5.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(preset.rimColor, preset.rimInt * 1.18);
    this.rimLight.position.set(-6.5, 4.2, -6.5);
    this.scene.add(this.rimLight);

    // Warm rear/side studio bounce light + crisp front fascia fill light
    this.bounceLight = new THREE.DirectionalLight(0xfde68a, 0.95);
    this.bounceLight.position.set(5.8, 2.4, -6.2);
    this.scene.add(this.bounceLight);

    this.frontFillLight = new THREE.DirectionalLight(0xe0f2fe, 0.78);
    this.frontFillLight.position.set(-1.5, 1.8, 7.8);
    this.scene.add(this.frontFillLight);

    // Ground plane
    this.floorMat = new THREE.MeshStandardMaterial({
      color: preset.floorColor,
      roughness: 0.42,
      metalness: 0.35,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 48), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.14;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle radial grid
    const grid = new THREE.GridHelper(32, 32, preset.gridColor, preset.gridColor);
    grid.position.y = -0.132;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.25;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.25;
    }
    this.scene.add(grid);

    // Motorsport turntable plinth
    this.turretGroup = new THREE.Group();
    this.scene.add(this.turretGroup);

    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.72,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.55, 0.14, 48), plinthMat);
    plinth.position.y = -0.07;
    plinth.receiveShadow = true;
    this.turretGroup.add(plinth);

    // Glowing powertrain-colored ring
    this.ringMat = new THREE.MeshStandardMaterial({
      color: POWERTRAIN_THEMES[options.car.powertrain].ringColor,
      emissive: POWERTRAIN_THEMES[options.car.powertrain].ringColor,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.2,
    });
    const neonRing = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.045, 12, 72), this.ringMat);
    neonRing.rotation.x = Math.PI / 2;
    neonRing.position.y = 0.005;
    this.turretGroup.add(neonRing);

    // FIA red-white outer curb trim
    const curbTex = createFiaRingTexture();
    const curbMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.65,
      metalness: 0.1,
    });
    const curbRing = new THREE.Mesh(new THREE.RingGeometry(3.38, 3.72, 64), curbMat);
    curbRing.rotation.x = -Math.PI / 2;
    curbRing.position.y = -0.13;
    this.turretGroup.add(curbRing);

    // Overhead studio arch accent poles for motorsport showroom depth
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.6,
    });
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.2, 0.18), archMat);
      pole.position.set(Math.cos(angle) * 7.8, 2.9, Math.sin(angle) * 7.8);
      this.scene.add(pole);

      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.08, 0.2),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      );
      lamp.position.set(Math.cos(angle) * 7.1, 5.8, Math.sin(angle) * 7.1);
      lamp.lookAt(0, 0, 0);
      this.scene.add(lamp);
    }

    // Load initial car
    this.setCar(options.car, options.paintHex, options.plate);
    this.resize();
    this.updateCamera();

    // Events
    const el = this.renderer.domElement;
    this.onPointerDownBound = (e: PointerEvent) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.lastInteractionMs = performance.now();
      el.setPointerCapture?.(e.pointerId);
    };
    this.onPointerMoveBound = (e: PointerEvent) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.lastInteractionMs = performance.now();
      this.orbitYaw -= dx * 0.008;
      this.orbitPitch = Math.max(0.1, Math.min(0.95, this.orbitPitch + dy * 0.005));
    };
    this.onPointerUpBound = () => {
      this.dragging = false;
      this.lastInteractionMs = performance.now();
    };
    this.onWheelBound = (e: WheelEvent) => {
      e.preventDefault();
      this.orbitDist = Math.max(4.4, Math.min(9.5, this.orbitDist + e.deltaY * 0.004));
      this.lastInteractionMs = performance.now();
    };
    this.onResizeBound = () => this.resize();

    el.addEventListener('pointerdown', this.onPointerDownBound);
    el.addEventListener('pointermove', this.onPointerMoveBound);
    el.addEventListener('pointerup', this.onPointerUpBound);
    el.addEventListener('pointercancel', this.onPointerUpBound);
    el.addEventListener('wheel', this.onWheelBound, { passive: false });
    window.addEventListener('resize', this.onResizeBound);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);

    this.lastTimeMs = performance.now();
    this.lastInteractionMs = this.lastTimeMs;
    this.tick(this.lastTimeMs);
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
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.type =
      q === 'high' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    if (this.keyLight) {
      this.keyLight.castShadow = q !== 'low';
    }
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    const preset = BACKDROPS[tod];
    this.scene.background = new THREE.Color(preset.bg);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(preset.fog);
    }
    this.hemiLight.color.setHex(preset.hemiSky);
    this.hemiLight.groundColor.setHex(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiInt;
    this.keyLight.color.setHex(preset.keyColor);
    this.keyLight.intensity = preset.keyInt;
    this.rimLight.color.setHex(preset.rimColor);
    this.rimLight.intensity = preset.rimInt;
    this.floorMat.color.setHex(preset.floorColor);
    this.skyDome.setTimeOfDay(tod);
    this.skyline.setTimeOfDay(tod);
    this.studioEnv.setTimeOfDay(tod);
  }

  public setCar(car: CarSpec, paintHex: string, plate: string, glbRevision = 0): void {
    const theme = POWERTRAIN_THEMES[car.powertrain];
    this.ringMat.color.setHex(theme.ringColor);
    this.ringMat.emissive.setHex(theme.ringColor);
    this.currentPaintHex = paintHex;
    this.currentPlate = plate;

    if (
      this.currentCarId === car.id &&
      this.currentGlbRevision === glbRevision &&
      this.carHandle
    ) {
      this.carHandle.setPaint(paintHex);
      this.carHandle.setPlate(plate);
      return;
    }

    if (this.currentCarId !== car.id) {
      // Frame newly selected car at the signature front-3/4 showroom hero stance
      this.orbitYaw = 0.61;
      this.orbitPitch = 0.17;
      this.lastInteractionMs = performance.now();
    }

    if (this.carHandle) {
      this.turretGroup.remove(this.carHandle.group);
      this.carHandle.dispose();
      this.carHandle = null;
    }

    const gen = ++this.loadGeneration;
    this.currentCarId = car.id;
    this.currentGlbRevision = glbRevision;
    this.carHandle = buildProceduralCar(car, paintHex, plate);
    this.turretGroup.add(this.carHandle.group);

    // Optional drop-in 1:1 .glb upgrade (or live Garage custom .glb preview!)
    void tryLoadGlbCar(car, paintHex, plate).then((glbHandle) => {
      if (!glbHandle) return;
      if (this.disposed || this.loadGeneration !== gen || this.currentCarId !== car.id) {
        glbHandle.dispose();
        return;
      }
      glbHandle.setPaint(this.currentPaintHex);
      glbHandle.setPlate(this.currentPlate);
      if (this.carHandle) {
        this.turretGroup.remove(this.carHandle.group);
        this.carHandle.dispose();
      }
      this.carHandle = glbHandle;
      this.turretGroup.add(glbHandle.group);
    });
  }

  public setPaint(hex: string): void {
    this.carHandle?.setPaint(hex);
  }

  public setPlate(plate: string): void {
    this.carHandle?.setPlate(plate);
  }

  public setRevVisuals(
    rpmNorm: number,
    throttle: number,
    boostBar: number,
    flameIntensity: number,
    evActiveExhaust = false
  ): void {
    this.carHandle?.setRevVisuals(rpmNorm, throttle, boostBar, flameIntensity, evActiveExhaust);
    if (flameIntensity > 0.4) {
      this.camShake = Math.max(this.camShake, flameIntensity * 0.045);
    }
  }

  public setViewportOffset(offsetXRatio: number, offsetYRatio: number): void {
    this.offsetXRatio = offsetXRatio;
    this.offsetYRatio = offsetYRatio;
    this.applyViewOffset();
  }

  private applyViewOffset(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    if (this.offsetXRatio === 0 && this.offsetYRatio === 0) {
      this.camera.clearViewOffset();
    } else {
      // Positive offsetX shifts the rendered view left so the car sits in the open left space
      this.camera.setViewOffset(
        width,
        height,
        this.offsetXRatio * width,
        this.offsetYRatio * height,
        width,
        height
      );
    }
    this.camera.updateProjectionMatrix();
  }

  private resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.applyViewOffset();
    this.renderer.setPixelRatio(this.getMaxPixelRatio(this.graphics));
    this.renderer.setSize(width, height, false);
  }

  private updateCamera(): void {
    const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
    const x = Math.sin(this.orbitYaw) * horiz;
    const z = Math.cos(this.orbitYaw) * horiz;
    const y = Math.sin(this.orbitPitch) * this.orbitDist + 0.52;
    const jx = this.camShake > 0.001 ? (Math.random() - 0.5) * this.camShake : 0;
    const jy = this.camShake > 0.001 ? (Math.random() - 0.5) * this.camShake : 0;
    this.camera.position.set(x + jx, y + jy, z);
    this.camera.lookAt(0, 0.62, 0);
  }

  private tick(nowMs: number): void {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame((t) => this.tick(t));

    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    this.camShake = Math.max(0, this.camShake - dt * 0.35);

    // Pause briefly at the front-3/4 hero angle on load/selection before gently orbiting
    if (!this.dragging && nowMs - this.lastInteractionMs > 3600) {
      this.orbitYaw += dt * 0.18;
    }

    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.resizeObserver.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDownBound);
    el.removeEventListener('pointermove', this.onPointerMoveBound);
    el.removeEventListener('pointerup', this.onPointerUpBound);
    el.removeEventListener('pointercancel', this.onPointerUpBound);
    el.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('resize', this.onResizeBound);

    if (this.carHandle) {
      this.turretGroup.remove(this.carHandle.group);
      this.carHandle.dispose();
      this.carHandle = null;
    }

    disposeObject3D(this.scene);
    this.skyDome.dispose();
    this.skyline.dispose();
    this.studioEnv.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    if (el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
}
