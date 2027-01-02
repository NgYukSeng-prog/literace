import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { TimeOfDay } from '../../types';

export interface StudioEnvHandle {
  setTimeOfDay: (tod: TimeOfDay) => void;
  dispose: () => void;
}

const ENV_INTENSITY: Record<TimeOfDay, number> = {
  day: 1.15,
  sunset: 1.0,
  night: 0.88,
};

/**
 * Paints a photographic 1024×512 equirectangular automotive studio + equatorial sky map:
 * - Upper hemisphere: smooth sky gradient with 2 parallel overhead softbox light-strips
 *   and lateral side diffuser banks that sweep liquid-metal highlights across hoods & roofs.
 * - Horizon band: crisp atmospheric glow line creating realistic door/fender horizon reflections.
 * - Lower hemisphere: rich dark charcoal-slate studio asphalt bounce.
 */
function paintAutomotiveEnvCanvas(canvas: HTMLCanvasElement, tod: TimeOfDay): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (tod === 'day') {
    skyGrad.addColorStop(0.0, '#1e3a5f');
    skyGrad.addColorStop(0.22, '#3b82f6');
    skyGrad.addColorStop(0.44, '#bae6fd');
    skyGrad.addColorStop(0.5, '#f8fafc');
    skyGrad.addColorStop(0.54, '#334155');
    skyGrad.addColorStop(0.7, '#111827');
    skyGrad.addColorStop(1.0, '#090d16');
  } else if (tod === 'sunset') {
    skyGrad.addColorStop(0.0, '#1e1b4b');
    skyGrad.addColorStop(0.24, '#581c5b');
    skyGrad.addColorStop(0.43, '#e11d48');
    skyGrad.addColorStop(0.49, '#fde047');
    skyGrad.addColorStop(0.53, '#7c2d12');
    skyGrad.addColorStop(0.65, '#1e1624');
    skyGrad.addColorStop(1.0, '#0b0912');
  } else {
    skyGrad.addColorStop(0.0, '#070f24');
    skyGrad.addColorStop(0.28, '#13244a');
    skyGrad.addColorStop(0.46, '#38bdf8');
    skyGrad.addColorStop(0.5, '#e0f2fe');
    skyGrad.addColorStop(0.55, '#1e293b');
    skyGrad.addColorStop(0.72, '#0a0f1d');
    skyGrad.addColorStop(1.0, '#05080f');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft overhead studio softbox diffuser ribbons (wrap continuously across azimuth)
  const drawSoftbox = (
    cx: number,
    cy: number,
    bw: number,
    bh: number,
    coreColor: string,
    glowAlpha: number
  ) => {
    const grad = ctx.createRadialGradient(cx, cy, bh * 0.1, cx, cy, Math.max(bw, bh) * 0.72);
    grad.addColorStop(0, coreColor);
    grad.addColorStop(0.35, `rgba(255, 255, 255, ${glowAlpha.toFixed(2)})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - bw, cy - bh * 1.4, bw * 2, bh * 2.8);

    // Crisp bright center tube inside softbox for liquid-metal clearcoat reflection edges
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.roundRect(cx - bw * 0.48, cy - bh * 0.34, bw * 0.96, bh * 0.68, bh * 0.25);
    ctx.fill();
  };

  const mainCore = tod === 'sunset' ? '#fff7ed' : '#ffffff';
  const warmAccent = tod === 'sunset' ? '#fed7aa' : tod === 'night' ? '#bae6fd' : '#f8fafc';

  // Two parallel long ceiling softboxes (sweeping reflections down hood/roof/fenders)
  drawSoftbox(w * 0.26, h * 0.16, w * 0.2, 26, mainCore, 0.55);
  drawSoftbox(w * 0.74, h * 0.16, w * 0.2, 26, mainCore, 0.55);

  // Side studio rim light banks hugging the horizon (carves crisp side shoulder creases)
  drawSoftbox(w * 0.12, h * 0.39, w * 0.1, 20, warmAccent, 0.45);
  drawSoftbox(w * 0.5, h * 0.37, w * 0.16, 22, mainCore, 0.5);
  drawSoftbox(w * 0.88, h * 0.39, w * 0.1, 20, warmAccent, 0.45);

  // Bright subtle sun/key specular spot
  const sunX = tod === 'sunset' ? w * 0.5 : w * 0.68;
  const sunY = tod === 'sunset' ? h * 0.45 : h * 0.26;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 85);
  sunGrad.addColorStop(0, tod === 'sunset' ? 'rgba(255, 251, 235, 1)' : 'rgba(255, 255, 255, 0.95)');
  sunGrad.addColorStop(0.28, tod === 'sunset' ? 'rgba(253, 186, 116, 0.6)' : 'rgba(224, 242, 254, 0.4)');
  sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - 95, sunY - 95, 190, 190);
}

/**
 * Generates crisp real-time automotive studio + sky reflections across clearcoat paint,
 * automotive glass, chrome trim, and forged alloy wheels using PMREMGenerator.
 * Disposes previous textures and render targets cleanly on time-of-day switches and unmount.
 */
export function setupStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  timeOfDay: TimeOfDay
): StudioEnvHandle {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  let currentEnvRT: THREE.WebGLRenderTarget | null = null;
  let currentEquirectTex: THREE.CanvasTexture | null = null;
  let fallbackRoomEnv: RoomEnvironment | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let disposed = false;

  const buildForTimeOfDay = (tod: TimeOfDay) => {
    if (disposed) return;

    const prevRT = currentEnvRT;
    const prevTex = currentEquirectTex;
    const prevRoom = fallbackRoomEnv;

    if (typeof document !== 'undefined') {
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
      }
      paintAutomotiveEnvCanvas(canvas, tod);
      const equirect = new THREE.CanvasTexture(canvas);
      equirect.mapping = THREE.EquirectangularReflectionMapping;
      equirect.colorSpace = THREE.SRGBColorSpace;
      equirect.needsUpdate = true;

      const envRT = pmrem.fromEquirectangular(equirect);
      scene.environment = envRT.texture;
      scene.environmentIntensity = ENV_INTENSITY[tod];
      currentEquirectTex = equirect;
      currentEnvRT = envRT;
      fallbackRoomEnv = null;
    } else {
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = ENV_INTENSITY[tod];
      currentEquirectTex = null;
      currentEnvRT = envRT;
      fallbackRoomEnv = roomEnv;
    }

    if (prevRoom) prevRoom.dispose();
    if (prevTex) prevTex.dispose();
    if (prevRT) prevRT.dispose();
  };

  buildForTimeOfDay(timeOfDay);

  return {
    setTimeOfDay(tod: TimeOfDay) {
      buildForTimeOfDay(tod);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (currentEnvRT && scene.environment === currentEnvRT.texture) {
        scene.environment = null;
      }
      fallbackRoomEnv?.dispose();
      currentEquirectTex?.dispose();
      currentEnvRT?.dispose();
      pmrem.dispose();
    },
  };
}
