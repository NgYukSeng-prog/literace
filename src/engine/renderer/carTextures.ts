import * as THREE from 'three';
import type { CarSpec, DesignSignature } from '../../types';

export interface CarFasciaTextureSet {
  grilleTex: THREE.CanvasTexture;
  intakeTex: THREE.CanvasTexture;
  intercoolerTex: THREE.CanvasTexture;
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
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.1)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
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
    // Authentic Proton Infinite Weave recessed diamond-pin mesh (zero painted sheet-metal border!)
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, w, h);

    // Subtle dark backing mesh
    drawHoneycombCells(ctx, w, h, 26);

    for (let y = 26; y <= h - 22; y += 26) {
      const rowShift = (Math.round(y / 26) % 2) * 20;
      for (let x = 30 + rowShift; x <= w - 30; x += 40) {
        const centerDist = Math.abs(x - w * 0.5) / (w * 0.5);
        const pw = 8 + (1 - centerDist) * 4;
        const ph = 4.2;
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(x - pw, y);
        ctx.lineTo(x, y - ph);
        ctx.lineTo(x + pw, y);
        ctx.lineTo(x, y + ph);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Center Proton shield emblem boss
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = sig === 'proton_s70_rs' || sig === 'proton_x50' ? '#ef4444' : '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.48, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (sig === 'toyota_hilux_grs') {
    drawHoneycombCells(ctx, w, h, 24);
    // Bold horizontal heritage crossbar with TOYOTA lettering
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, h * 0.3, w, h * 0.4);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, h * 0.3, w - 4, h * 0.4);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOYOTA', w * 0.5, h * 0.52);

    // GR Sport red badge
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(w - 110, h * 0.62, 68, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.fillText('GR', w - 76, h * 0.78);
    return;
  }

  // Default sporty honeycomb mesh + model-specific emblem accents
  drawHoneycombCells(ctx, w, h, 22);

  if (sig === 'honda_type_r') {
    // Iconic Type R crimson H badge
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
    // Sleek upper chrome/gunmetal horizontal slat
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
 * Generates crisp recessed 3D cavity textures (Infinite Weave diamond grille,
 * honeycomb aero mesh, heritage TOYOTA bar, and finned aluminum intercooler).
 * Never paints flat body-colored stickers onto doors or bumpers.
 */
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
    return {
      grilleTex,
      intakeTex,
      intercoolerTex,
      setPaintTint() {},
      dispose() {
        grilleTex.dispose();
        intakeTex.dispose();
        intercoolerTex.dispose();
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

  const grilleTex = new THREE.CanvasTexture(grilleCanvas);
  grilleTex.colorSpace = THREE.SRGBColorSpace;
  grilleTex.anisotropy = 4;

  const intakeTex = new THREE.CanvasTexture(intakeCanvas);
  intakeTex.colorSpace = THREE.SRGBColorSpace;
  intakeTex.anisotropy = 4;

  const intercoolerTex = new THREE.CanvasTexture(icCanvas);
  intercoolerTex.colorSpace = THREE.SRGBColorSpace;
  intercoolerTex.anisotropy = 4;

  return {
    grilleTex,
    intakeTex,
    intercoolerTex,
    setPaintTint() {
      // Body paint is now 100% real 3D MeshPhysicalMaterial clearcoat (zero 2D paint stickers!)
    },
    dispose() {
      grilleTex.dispose();
      intakeTex.dispose();
      intercoolerTex.dispose();
    },
  };
}
