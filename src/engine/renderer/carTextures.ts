import * as THREE from 'three';
import type { CarSpec, DesignSignature } from '../../types';

export interface CarFasciaTextureSet {
  grilleTex: THREE.CanvasTexture;
  intakeTex: THREE.CanvasTexture;
  intercoolerTex: THREE.CanvasTexture;
  rearBarTex: THREE.CanvasTexture;
  flakeNormalTex: THREE.CanvasTexture;
  tireTex: THREE.CanvasTexture;
  rotorTex: THREE.CanvasTexture;
  glowSpriteTex: THREE.CanvasTexture;
  setPaintTint: (paintHex: string) => void;
  dispose: () => void;
}

function drawHoneycombCells(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cellSize = 22
): void {
  ctx.fillStyle = '#05080f';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
  ctx.lineWidth = 2.2;
  const rowH = cellSize * 0.84;
  for (let y = 0; y <= h + rowH; y += rowH) {
    const rowIdx = Math.round(y / rowH);
    const offset = (rowIdx % 2) * (cellSize * 0.5);
    for (let x = -cellSize; x <= w + cellSize; x += cellSize) {
      const cx = x + offset;
      const r = cellSize * 0.42;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + r * Math.cos(ang);
        const py = y + r * Math.sin(ang);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Recessed top shadow vignette inside cavity
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.48)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function paintGrilleCavity(canvas: HTMLCanvasElement, sig: DesignSignature): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  if (
    sig === 'proton_s70_na' ||
    sig === 'proton_s70_rs' ||
    sig === 'proton_x50' ||
    sig === 'proton_x70' ||
    sig === 'proton_saga' ||
    sig === 'proton_classic' ||
    sig === 'proton_r3_wira'
  ) {
    // Authentic Proton Infinite Weave star-pin diamond mesh (real paultan.org 2026 S70 / X50 look)
    ctx.fillStyle = '#04070d';
    ctx.fillRect(0, 0, w, h);
    drawHoneycombCells(ctx, w, h, 26);

    for (let y = 26; y <= h - 22; y += 26) {
      const rowShift = (Math.round(y / 26) % 2) * 20;
      for (let x = 28 + rowShift; x <= w - 28; x += 40) {
        const centerDist = Math.abs(x - w * 0.5) / (w * 0.5);
        const pw = 8.5 + (1 - centerDist) * 4.5;
        const ph = 4.5;
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.moveTo(x - pw, y);
        ctx.lineTo(x, y - ph);
        ctx.lineTo(x + pw, y);
        ctx.lineTo(x, y + ph);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Center Proton tiger emblem boss
    ctx.fillStyle = '#0b101b';
    ctx.strokeStyle = sig === 'proton_s70_rs' || sig === 'proton_x50' ? '#ef4444' : '#e2e8f0';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.46, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '900 18px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', w * 0.5, h * 0.47);
    return;
  }

  if (sig === 'perodua_myvi') {
    // Glossy-black Myvi D51A honeycomb grille with centered oval chrome Perodua emblem
    drawHoneycombCells(ctx, w, h, 20);
    ctx.fillStyle = '#090d16';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.5, 42, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (sig === 'toyota_hilux_grs') {
    // Huge matte-black hex mesh grille with bold white TOYOTA bar & red GR badge
    drawHoneycombCells(ctx, w, h, 24);
    ctx.fillStyle = '#0d1118';
    ctx.fillRect(0, h * 0.28, w, h * 0.44);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, h * 0.28, w - 4, h * 0.44);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOYOTA', w * 0.5, h * 0.51);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(w - 112, h * 0.64, 72, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('GR', w - 76, h * 0.8);
    return;
  }

  if (sig === 'nissan_almera') {
    drawHoneycombCells(ctx, w, h, 20);
    // Nissan circular chrome badge centered high inside V-Motion cavity
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(w * 0.5 - 30, h * 0.36, 60, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NISSAN', w * 0.5, h * 0.43);
    return;
  }

  // Default sporty honeycomb mesh + model-specific emblem accents
  drawHoneycombCells(ctx, w, h, 22);

  if (sig === 'honda_type_r') {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 28, h * 0.5 - 24, 56, 48, 10);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', w * 0.5, h * 0.52);
  } else if (sig === 'toyota_gr') {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(w - 108, h * 0.52, 64, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GR', w - 76, h * 0.68);
  } else if (sig === 'perodua_modern' || sig === 'honda_civic_city') {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(20, h * 0.44, w - 40, 12);
  }
}

function paintIntercoolerCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#64748b');
  grad.addColorStop(0.15, '#cbd5e1');
  grad.addColorStop(0.85, '#cbd5e1');
  grad.addColorStop(1, '#64748b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#1e293b';
  for (let y = 10; y < h; y += 16) {
    ctx.fillRect(10, y, w - 20, 5);
  }
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 1.5;
  for (let x = 14; x < w - 14; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, h - 6);
    ctx.stroke();
  }
}

/**
 * Paints model-specific smoked rear taillight / full-width LED lightbar & brand wordmark
 * on a dark smoked glass canvas (never painted sheet metal — zero door/body sticker seams!).
 */
function paintRearBarCanvas(canvas: HTMLCanvasElement, car: CarSpec, sig: DesignSignature): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  // Deep smoked automotive acrylic backing
  ctx.fillStyle = '#090b12';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal specular sheen
  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  if (sig === 'proton_s70_rs' || sig === 'proton_s70_na') {
    // Verified paultan.org 2026 Proton S70 Rear Lightbar:
    // Top continuous bright crimson LED line end-to-end, centered spaced PROTON wordmark below,
    // sharp segmented angled inner crimson blades & sweeping outer wing signatures.
    ctx.fillStyle = '#ff2a2a';
    ctx.fillRect(16, 16, w - 32, 16);
    ctx.fillStyle = '#fecaca';
    ctx.fillRect(24, 21, w - 48, 5);

    // Centered spaced silver PROTON wordmark inside dark acrylic center
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 30px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P  R  O  T  O  N', w * 0.5, h * 0.62);

    // Sharp segmented inner crimson LED blades & sweeping outer wing tails
    for (const side of [-1, 1]) {
      ctx.save();
      if (side === 1) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      // 3 angled segmented inner blades
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        const bx = 212 + i * 38;
        ctx.moveTo(bx, 50);
        ctx.lineTo(bx + 24, 50);
        ctx.lineTo(bx + 12, 108);
        ctx.lineTo(bx - 12, 108);
        ctx.closePath();
        ctx.fill();
      }
      // Outer sweeping wing boomerang LED
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(18, 16);
      ctx.lineTo(192, 52);
      ctx.lineTo(176, 108);
      ctx.lineTo(26, 92);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(26, 62, 146, 10);
      ctx.restore();
    }
    return;
  }

  if (sig === 'ev_malaysian') {
    // Verified Proton e.MAS 7 / e.MAS 5 / Perodua QV-E: razor-slim continuous LED bar + spaced wordmark
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(16, 26, w - 32, 18);
    ctx.fillStyle = '#fecaca';
    ctx.fillRect(24, 31, w - 48, 6);

    for (const side of [-1, 1]) {
      const ox = side === -1 ? 22 : w - 188;
      ctx.fillStyle = '#ff2a2a';
      ctx.fillRect(ox, 62, 166, 14);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(ox + 12, 65, 142, 6);
    }

    const label = car.brand.toUpperCase() === 'PERODUA' ? 'P  E  R  O  D  U  A' : 'P  R  O  T  O  N';
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w * 0.5, 86);
    return;
  }

  if (sig === 'ev_byd') {
    // Verified BYD Seal Performance: upper silver trim strip + full-width crimson bar widening into dot-matrix water-drops
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(20, 8, w - 40, 8);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(20, 48, w - 40, 16);
    ctx.fillStyle = '#fecaca';
    ctx.fillRect(28, 53, w - 56, 5);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 22px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('B  Y  D', w * 0.5, 32);

    // Water-drop crystalline dot-matrix outer lenses
    for (const side of [-1, 1]) {
      const startX = side === -1 ? 30 : w - 210;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          ctx.fillStyle = r === 1 ? '#fca5a5' : '#ef4444';
          ctx.beginPath();
          ctx.arc(startX + c * 30 + 12, 34 + r * 28, 8 - c * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return;
  }

  if (sig === 'ev_ioniq_5n') {
    // Parametric Pixel red LED matrix strip
    for (let x = 22; x < w - 30; x += 36) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x, 30, 24, 24);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(x + 4, 34, 16, 10);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(x, 66, 24, 22);
    }
    return;
  }

  if (sig === 'proton_x50' || sig === 'proton_x70' || sig === 'proton_saga') {
    // Chrome/smoked tailgate bridge with PROTON lettering between outer horizontal tails
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(210, 44, w - 420, 32);
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 22px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P R O T O N', w * 0.5, 61);
  }

  // Fallback / twin outer LED tails (for separate cluster textures if sampled)
  for (const side of [-1, 1]) {
    const x = side === -1 ? 18 : w - 206;
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x, 22, 188, 44);
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(x + 12, 36, 164, 12);
    if (sig === 'perodua_myvi') {
      // Clear reverse strip inside lower outer edge
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x + 18, 74, 152, 22);
    }
  }
}

function paintFlakeNormalCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.createImageData(w, h);
  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    // Subtle random pearl/metallic micro-flake tilt normals around neutral (128,128,255)
    const nx = 128 + Math.round((rand() - 0.5) * 42);
    const ny = 128 + Math.round((rand() - 0.5) * 42);
    img.data[i] = nx;
    img.data[i + 1] = ny;
    img.data[i + 2] = 248;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function paintTireSidewallCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#12161d';
  ctx.fillRect(0, 0, w, h);

  // Subtle tread shoulder grooves & molded tire sidewall ribbing
  ctx.fillStyle = '#090c11';
  for (let y = 0; y < h; y += 22) {
    ctx.fillRect(0, y, w * 0.22, 8);
    ctx.fillRect(w * 0.78, y, w * 0.22, 8);
    // Angled center water sipes
    ctx.beginPath();
    ctx.moveTo(w * 0.25, y);
    ctx.lineTo(w * 0.46, y + 10);
    ctx.lineTo(w * 0.46, y + 14);
    ctx.lineTo(w * 0.25, y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.75, y);
    ctx.lineTo(w * 0.54, y + 10);
    ctx.lineTo(w * 0.54, y + 14);
    ctx.lineTo(w * 0.75, y + 4);
    ctx.closePath();
    ctx.fill();
  }
  // Longitudinal water-evacuation channels
  ctx.fillRect(w * 0.34, 0, 12, h);
  ctx.fillRect(w * 0.66 - 12, 0, 12, h);
  ctx.fillRect(w * 0.49, 0, 9, h);

  // Subtle satin rubber grain & crisp sidewall compound micro-marks
  ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
  ctx.font = '800 18px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(w * 0.11, h * 0.26);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('SPORT · LITEWORK', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(w * 0.89, h * 0.74);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('PILOT · MY', 0, 0);
  ctx.restore();
}

function paintBrakeRotorCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const cx = w * 0.5;
  const cy = w * 0.5;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, w);

  // Radial brushed steel friction ring
  const ringGrad = ctx.createRadialGradient(cx, cy, w * 0.16, cx, cy, w * 0.49);
  ringGrad.addColorStop(0, '#334155');
  ringGrad.addColorStop(0.32, '#94a3b8');
  ringGrad.addColorStop(0.66, '#cbd5e1');
  ringGrad.addColorStop(0.95, '#64748b');
  ringGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Concentric lathe turning striations
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 1.2;
  for (let r = w * 0.22; r < w * 0.47; r += 4) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cross-drilled motorsport cooling holes
  ctx.fillStyle = '#0b1019';
  for (let arm = 0; arm < 10; arm++) {
    const base = (arm / 10) * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const r = w * (0.28 + k * 0.068);
      const a = base + k * 0.14;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Dark anodized inner rotor hat
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.21, 0, Math.PI * 2);
  ctx.fill();
}

function paintGlowSpriteCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const grad = ctx.createRadialGradient(w * 0.5, w * 0.5, 1, w * 0.5, w * 0.5, w * 0.48);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.24, 'rgba(255, 255, 255, 0.62)');
  grad.addColorStop(0.58, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, w);
}

function makeFallbackTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([8, 12, 20, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export function createCarFasciaTextures(car: CarSpec, _paintHex?: string): CarFasciaTextureSet {
  if (typeof document === 'undefined') {
    const grilleTex = makeFallbackTexture() as unknown as THREE.CanvasTexture;
    const intakeTex = makeFallbackTexture() as unknown as THREE.CanvasTexture;
    const intercoolerTex = makeFallbackTexture() as unknown as THREE.CanvasTexture;
    const rearBarTex = makeFallbackTexture() as unknown as THREE.CanvasTexture;
    const flakeNormalTex = makeFallbackTexture() as unknown as THREE.CanvasTexture;
    const tireTex = makeFallbackTexture() as unknown as THREE.CanvasTexture;
    const rotorTex = makeFallbackTexture() as unknown as THREE.CanvasTexture;
    const glowSpriteTex = makeFallbackTexture() as unknown as THREE.CanvasTexture;
    return {
      grilleTex,
      intakeTex,
      intercoolerTex,
      rearBarTex,
      flakeNormalTex,
      tireTex,
      rotorTex,
      glowSpriteTex,
      setPaintTint() {},
      dispose() {
        grilleTex.dispose();
        intakeTex.dispose();
        intercoolerTex.dispose();
        rearBarTex.dispose();
        flakeNormalTex.dispose();
        tireTex.dispose();
        rotorTex.dispose();
        glowSpriteTex.dispose();
      },
    };
  }

  const sig: DesignSignature = car.visual.designSignature ?? 'toyota_modern';

  const grilleCanvas = document.createElement('canvas');
  grilleCanvas.width = 512;
  grilleCanvas.height = 192;
  paintGrilleCavity(grilleCanvas, sig);

  const intakeCanvas = document.createElement('canvas');
  intakeCanvas.width = 512;
  intakeCanvas.height = 128;
  const intakeCtx = intakeCanvas.getContext('2d');
  if (intakeCtx) {
    drawHoneycombCells(intakeCtx, 512, 128, 20);
  }

  const icCanvas = document.createElement('canvas');
  icCanvas.width = 256;
  icCanvas.height = 128;
  paintIntercoolerCanvas(icCanvas);

  const rearBarCanvas = document.createElement('canvas');
  rearBarCanvas.width = 1024;
  rearBarCanvas.height = 128;
  paintRearBarCanvas(rearBarCanvas, car, sig);

  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = 256;
  flakeCanvas.height = 256;
  paintFlakeNormalCanvas(flakeCanvas);

  const tireCanvas = document.createElement('canvas');
  tireCanvas.width = 512;
  tireCanvas.height = 512;
  paintTireSidewallCanvas(tireCanvas);

  const rotorCanvas = document.createElement('canvas');
  rotorCanvas.width = 256;
  rotorCanvas.height = 256;
  paintBrakeRotorCanvas(rotorCanvas);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  paintGlowSpriteCanvas(glowCanvas);

  const grilleTex = new THREE.CanvasTexture(grilleCanvas);
  grilleTex.colorSpace = THREE.SRGBColorSpace;
  grilleTex.anisotropy = 4;

  const intakeTex = new THREE.CanvasTexture(intakeCanvas);
  intakeTex.colorSpace = THREE.SRGBColorSpace;
  intakeTex.anisotropy = 4;

  const intercoolerTex = new THREE.CanvasTexture(icCanvas);
  intercoolerTex.colorSpace = THREE.SRGBColorSpace;
  intercoolerTex.anisotropy = 4;

  const rearBarTex = new THREE.CanvasTexture(rearBarCanvas);
  rearBarTex.colorSpace = THREE.SRGBColorSpace;
  rearBarTex.anisotropy = 4;

  const flakeNormalTex = new THREE.CanvasTexture(flakeCanvas);
  flakeNormalTex.wrapS = THREE.RepeatWrapping;
  flakeNormalTex.wrapT = THREE.RepeatWrapping;
  flakeNormalTex.repeat.set(6, 6);

  const tireTex = new THREE.CanvasTexture(tireCanvas);
  tireTex.wrapS = THREE.RepeatWrapping;
  tireTex.wrapT = THREE.RepeatWrapping;
  tireTex.colorSpace = THREE.SRGBColorSpace;
  tireTex.anisotropy = 4;

  const rotorTex = new THREE.CanvasTexture(rotorCanvas);
  rotorTex.colorSpace = THREE.SRGBColorSpace;
  rotorTex.anisotropy = 4;

  const glowSpriteTex = new THREE.CanvasTexture(glowCanvas);
  glowSpriteTex.colorSpace = THREE.SRGBColorSpace;

  return {
    grilleTex,
    intakeTex,
    intercoolerTex,
    rearBarTex,
    flakeNormalTex,
    tireTex,
    rotorTex,
    glowSpriteTex,
    setPaintTint() {
      // Body paint is 100% real 3D MeshPhysicalMaterial clearcoat (zero 2D paint stickers)
    },
    dispose() {
      grilleTex.dispose();
      intakeTex.dispose();
      intercoolerTex.dispose();
      rearBarTex.dispose();
      flakeNormalTex.dispose();
      tireTex.dispose();
      rotorTex.dispose();
      glowSpriteTex.dispose();
    },
  };
}
