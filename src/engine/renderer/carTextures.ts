import * as THREE from 'three';
import type { CarSpec, DesignSignature } from '../../types';

export interface CarFasciaTextureSet {
  frontTex: THREE.CanvasTexture;
  rearTex: THREE.CanvasTexture;
  sideTex: THREE.CanvasTexture;
  setPaintTint: (paintHex: string) => void;
  dispose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawHoneycombMesh(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  step = 18
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 1.6;
  for (let row = y; row < y + h; row += step * 0.78) {
    for (let col = x; col < x + w; col += step) {
      const ox = ((Math.round(row / (step * 0.78)) % 2) * step) / 2;
      ctx.beginPath();
      ctx.arc(col + ox, row, step * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawInfiniteWeave(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  bowColor: string
): void {
  // Trapezoidal Proton grille core
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.5, cy - h * 0.45);
  ctx.lineTo(cx + w * 0.5, cy - h * 0.45);
  ctx.lineTo(cx + w * 0.4, cy + h * 0.5);
  ctx.lineTo(cx - w * 0.4, cy + h * 0.5);
  ctx.closePath();
  ctx.fillStyle = '#070b12';
  ctx.fill();
  ctx.clip();

  // Diamond Infinite Weave studs
  ctx.fillStyle = 'rgba(226,232,240,0.48)';
  for (let y = cy - h * 0.42; y <= cy + h * 0.46; y += 18) {
    for (let x = cx - w * 0.48; x <= cx + w * 0.48; x += 26) {
      const dist = Math.abs(x - cx) / (w * 0.5);
      const sz = 2.6 + (1 - dist) * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y - sz);
      ctx.lineTo(x + sz, y);
      ctx.lineTo(x, y + sz);
      ctx.lineTo(x - sz, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Iconic Ethereal Bow underline
  ctx.save();
  ctx.strokeStyle = bowColor;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.46, cy + h * 0.52);
  ctx.quadraticCurveTo(cx, cy + h * 0.68, cx + w * 0.46, cy + h * 0.52);
  ctx.stroke();
  ctx.restore();
}

function drawHeadlightPair(
  ctx: CanvasRenderingContext2D,
  style: 'sharp' | 'pixel' | 'blade' | 'boomerang' | 'round' | 'c_lamp',
  y = 148
): void {
  const drawOne = (isRight: boolean) => {
    ctx.save();
    if (isRight) {
      ctx.translate(1024, 0);
      ctx.scale(-1, 1);
    }

    if (style === 'pixel') {
      // Hyundai Ioniq 5 N Parametric Pixel LEDs
      drawRoundedRect(ctx, 42, y - 24, 240, 76, 12);
      ctx.fillStyle = '#090d16';
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(62 + i * 34, y - 8, 22, 20);
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(62 + i * 34, y + 20, 22, 16);
      }
    } else if (style === 'boomerang') {
      // Nissan Almera VLT boomerang DRL
      ctx.beginPath();
      ctx.moveTo(38, y - 26);
      ctx.lineTo(276, y + 10);
      ctx.lineTo(256, y + 54);
      ctx.lineTo(64, y + 40);
      ctx.closePath();
      ctx.fillStyle = '#0b1322';
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(58, y - 8);
      ctx.lineTo(246, y + 22);
      ctx.lineTo(74, y + 32);
      ctx.stroke();
      ctx.fillStyle = '#f0f9ff';
      ctx.beginPath();
      ctx.arc(140, y + 14, 15, 0, Math.PI * 2);
      ctx.arc(198, y + 20, 13, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'blade') {
      // Slim EV upper DRL blades
      ctx.fillStyle = '#070b14';
      drawRoundedRect(ctx, 36, y - 10, 250, 42, 18);
      ctx.fill();
      ctx.fillStyle = '#67e8f9';
      drawRoundedRect(ctx, 48, y - 2, 226, 12, 6);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      drawRoundedRect(ctx, 76, y + 12, 130, 14, 6);
      ctx.fill();
    } else if (style === 'round') {
      // Classic Kei / Kancil 660T housing
      drawRoundedRect(ctx, 48, y - 22, 195, 92, 18);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(145, y + 24, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(145, y + 24, 18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sharp multi-projector LED headlights
      ctx.beginPath();
      ctx.moveTo(32, y - 20);
      ctx.lineTo(278, y + 4);
      ctx.lineTo(260, y + 54);
      ctx.lineTo(54, y + 44);
      ctx.closePath();
      ctx.fillStyle = '#090e19';
      ctx.fill();

      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(46, y + 32);
      ctx.lineTo(256, y + 42);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      drawRoundedRect(ctx, 84, y + 4, 48, 22, 6);
      ctx.fill();
      drawRoundedRect(ctx, 148, y + 10, 44, 20, 6);
      ctx.fill();
    }
    ctx.restore();
  };

  drawOne(false);
  drawOne(true);
}

function paintFrontCanvas(
  canvas: HTMLCanvasElement,
  car: CarSpec,
  sig: DesignSignature,
  paintHex: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Base automotive paint fill with subtle vertical studio shading
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, paintHex);
  grad.addColorStop(0.6, paintHex);
  grad.addColorStop(1, '#0b101b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle hood/bumper crease lines
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 88, 1024, 8);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 424, 1024, 88);

  const accent = car.visual.accentColor || '#ef4444';

  switch (sig) {
    case 'proton_s70_na':
    case 'proton_s70_rs': {
      const isRs = sig === 'proton_s70_rs';
      drawInfiniteWeave(ctx, 512, 232, 410, 118, isRs ? '#ef4444' : '#e2e8f0');
      drawHeadlightPair(ctx, 'sharp', 150);
      // Lower wide intake + side corner intakes
      drawRoundedRect(ctx, 210, 344, 604, 88, 14);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 224, 356, 576, 68, 18);
      if (isRs) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(140, 434, 744, 12);
      }
      // Side intake blades
      ctx.fillStyle = '#090e18';
      drawRoundedRect(ctx, 48, 304, 130, 112, 14);
      ctx.fill();
      drawRoundedRect(ctx, 846, 304, 130, 112, 14);
      ctx.fill();
      break;
    }

    case 'proton_x50':
    case 'proton_x70':
    case 'proton_saga':
    case 'proton_classic':
    case 'proton_r3_wira': {
      const isSport = sig === 'proton_x50' || sig === 'proton_r3_wira';
      drawInfiniteWeave(ctx, 512, 220, sig === 'proton_saga' ? 370 : 420, 112, isSport ? '#ef4444' : '#e2e8f0');
      drawHeadlightPair(ctx, 'sharp', 148);
      drawRoundedRect(ctx, 185, 340, 654, 96, 14);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 200, 350, 624, 76, 18);
      if (sig === 'proton_r3_wira') {
        // Intercooler peeking through lower bumper
        ctx.fillStyle = '#cbd5e1';
        drawRoundedRect(ctx, 310, 356, 404, 62, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,0.5)';
        for (let y = 368; y < 414; y += 10) ctx.fillRect(318, y, 388, 3);
      }
      break;
    }

    case 'perodua_myvi': {
      // Gen 3 Facelift sharp trapezoidal honeycomb + vertical fang DRLs
      drawRoundedRect(ctx, 228, 226, 568, 178, 20);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 240, 238, 544, 152, 20);
      ctx.fillStyle = accent;
      ctx.fillRect(240, 214, 544, 10);
      drawHeadlightPair(ctx, 'sharp', 132);
      // Signature vertical LED fang vents
      for (const sx of [96, 898]) {
        drawRoundedRect(ctx, sx - 24, 278, 48, 128, 12);
        ctx.fillStyle = '#0b101b';
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(sx - 6, 294, 12, 92);
      }
      break;
    }

    case 'perodua_kancil': {
      drawHeadlightPair(ctx, 'round', 152);
      // Upper thin classic grille
      drawRoundedRect(ctx, 300, 175, 424, 52, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(312, 198, 400, 6);
      // Classic exposed L200s Mira intercooler
      drawRoundedRect(ctx, 250, 286, 524, 134, 14);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawRoundedRect(ctx, 308, 306, 408, 94, 8);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      for (let y = 318; y < 394; y += 10) ctx.fillRect(316, y, 392, 4);
      break;
    }

    case 'perodua_modern': {
      // Perodua X-motif grille
      drawRoundedRect(ctx, 260, 200, 504, 82, 14);
      ctx.fillStyle = '#0b111c';
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(280, 224, 464, 10);
      drawRoundedRect(ctx, 210, 312, 604, 108, 16);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 222, 322, 580, 88, 20);
      drawHeadlightPair(ctx, 'sharp', 132);
      break;
    }

    case 'nissan_almera': {
      // Iconic chrome V-Motion grille + boomerang LEDs
      ctx.beginPath();
      ctx.moveTo(298, 168);
      ctx.lineTo(726, 168);
      ctx.lineTo(638, 368);
      ctx.lineTo(386, 368);
      ctx.closePath();
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 330, 184, 364, 174, 18);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 22;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(294, 166);
      ctx.lineTo(388, 372);
      ctx.lineTo(636, 372);
      ctx.lineTo(730, 166);
      ctx.stroke();
      drawHeadlightPair(ctx, 'boomerang', 130);
      break;
    }

    case 'honda_type_r': {
      // Wide FL5 honeycomb aero bumper + red Honda H accent
      drawRoundedRect(ctx, 240, 182, 544, 72, 12);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 252, 190, 520, 56, 14);
      // Red Type R badge
      drawRoundedRect(ctx, 480, 194, 64, 48, 8);
      ctx.fillStyle = '#dc2626';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 32px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', 512, 220);

      drawRoundedRect(ctx, 130, 290, 764, 142, 16);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 146, 302, 732, 118, 18);
      drawHeadlightPair(ctx, 'sharp', 136);
      break;
    }

    case 'honda_civic_city': {
      drawRoundedRect(ctx, 280, 186, 464, 52, 10);
      ctx.fillStyle = '#090e18';
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(298, 200, 428, 10);
      drawRoundedRect(ctx, 198, 316, 628, 108, 14);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 212, 328, 600, 84, 18);
      drawHeadlightPair(ctx, 'sharp', 138);
      break;
    }

    case 'toyota_hilux_grs': {
      // Bold hexagonal heritage "TOYOTA" GR Sport grille
      ctx.beginPath();
      ctx.moveTo(260, 126);
      ctx.lineTo(764, 126);
      ctx.lineTo(806, 236);
      ctx.lineTo(754, 344);
      ctx.lineTo(270, 344);
      ctx.lineTo(218, 236);
      ctx.closePath();
      ctx.fillStyle = '#090d14';
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#334155';
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 68px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TOYOTA', 512, 238);

      // GR red mini badge
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(674, 282, 68, 30);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px Arial';
      ctx.fillText('GR', 708, 298);

      drawHeadlightPair(ctx, 'sharp', 124);
      // Skid plate
      drawRoundedRect(ctx, 240, 386, 544, 62, 10);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      break;
    }

    case 'toyota_gr': {
      // Giant squared functional GR intercooler grille
      drawRoundedRect(ctx, 174, 244, 676, 188, 16);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 190, 258, 644, 160, 18);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(726, 266, 66, 30);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 19px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('GR', 759, 287);
      drawHeadlightPair(ctx, 'sharp', 136);
      break;
    }

    case 'vw_gti': {
      drawRoundedRect(ctx, 224, 184, 576, 50, 8);
      ctx.fillStyle = '#090d16';
      ctx.fill();
      // Signature GTI red grille stripe + white lightbar
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(48, 180, 928, 10);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(48, 168, 928, 8);
      drawRoundedRect(ctx, 148, 296, 728, 134, 16);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 162, 310, 700, 108, 20);
      drawHeadlightPair(ctx, 'sharp', 136);
      break;
    }

    case 'ev_ioniq_5n': {
      // Sealed aero EV fascia with Parametric Pixel LEDs & luminous orange trim
      drawHeadlightPair(ctx, 'pixel', 148);
      ctx.fillStyle = '#070b12';
      ctx.fillRect(42, 226, 940, 22);
      drawRoundedRect(ctx, 174, 336, 676, 96, 14);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(88, 434, 848, 18);
      break;
    }

    case 'ev_byd': {
      // Ocean-X sealed nose + rippled LED DRL slashes
      drawHeadlightPair(ctx, 'blade', 152);
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 8;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(86 + i * 24, 290 + i * 20);
        ctx.lineTo(186 + i * 16, 330 + i * 20);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(938 - i * 24, 290 + i * 20);
        ctx.lineTo(838 - i * 16, 330 + i * 20);
        ctx.stroke();
      }
      drawRoundedRect(ctx, 290, 358, 444, 68, 16);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      break;
    }

    case 'ev_tesla': {
      // Ultra-clean minimalist nose & razor slim headlights
      drawHeadlightPair(ctx, 'blade', 166);
      drawRoundedRect(ctx, 286, 378, 452, 54, 14);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      break;
    }

    case 'ev_malaysian':
    case 'ev_brabus_zeekr': {
      drawHeadlightPair(ctx, 'blade', 142);
      drawRoundedRect(ctx, 250, 344, 524, 78, 18);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(220, 428, 584, 10);
      break;
    }

    case 'mazda_kodo':
    case 'chery_jaecoo':
    case 'toyota_modern':
    default: {
      drawRoundedRect(ctx, 254, 186, 516, 134, 20);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      drawHoneycombMesh(ctx, 266, 198, 492, 110, 18);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 8;
      ctx.stroke();
      drawHeadlightPair(ctx, 'sharp', 136);
      drawRoundedRect(ctx, 240, 360, 544, 64, 12);
      ctx.fillStyle = '#070b12';
      ctx.fill();
      break;
    }
  }
}

function paintRearCanvas(
  canvas: HTMLCanvasElement,
  car: CarSpec,
  sig: DesignSignature,
  paintHex: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, paintHex);
  grad.addColorStop(0.65, paintHex);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Rear diffuser base
  ctx.fillStyle = '#0a0f1a';
  drawRoundedRect(ctx, 90, 372, 844, 126, 22);
  ctx.fill();
  // Diffuser fins
  ctx.fillStyle = '#1e293b';
  for (let x = 220; x <= 804; x += 96) {
    ctx.fillRect(x, 386, 12, 98);
  }

  // Model-specific tail lamp signatures
  const hasFullBar =
    car.visual.lightbarRear ||
    sig === 'proton_s70_na' ||
    sig === 'proton_s70_rs' ||
    sig === 'ev_byd' ||
    sig === 'ev_ioniq_5n' ||
    sig === 'ev_malaysian';

  if (sig === 'ev_ioniq_5n') {
    // Parametric pixel rear bar
    drawRoundedRect(ctx, 48, 128, 928, 72, 12);
    ctx.fillStyle = '#070a10';
    ctx.fill();
    for (let x = 72; x < 944; x += 38) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x, 146, 24, 34);
    }
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(88, 362, 848, 14);
  } else if (hasFullBar) {
    drawRoundedRect(ctx, 48, 134, 928, 56, 14);
    ctx.fillStyle = '#0c0a12';
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    drawRoundedRect(ctx, 64, 150, 896, 22, 10);
    ctx.fill();
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(92, 157, 840, 6);
  } else {
    // Twin C-shaped / angular rear clusters
    for (const isRight of [false, true]) {
      ctx.save();
      if (isRight) {
        ctx.translate(1024, 0);
        ctx.scale(-1, 1);
      }
      drawRoundedRect(ctx, 44, 124, 248, 74, 14);
      ctx.fillStyle = '#120810';
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 14;
      drawRoundedRect(ctx, 62, 140, 212, 42, 8);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Sport accent pin-stripe above diffuser on sporty trims
  if (car.visual.bodykit) {
    ctx.fillStyle = car.visual.accentColor || '#ef4444';
    ctx.fillRect(110, 364, 804, 8);
  }
}

function paintSideCanvas(canvas: HTMLCanvasElement, car: CarSpec, paintHex: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Vertical automotive reflection gradient on side body doors
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, paintHex);
  grad.addColorStop(0.32, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.38, paintHex);
  grad.addColorStop(0.75, paintHex);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle door panel shutlines
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 4;
  for (const dx of [310, 540, 740]) {
    ctx.beginPath();
    ctx.moveTo(dx, 60);
    ctx.lineTo(dx, 420);
    ctx.stroke();
  }

  // Sculpted shoulder crease line
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(80, 180);
  ctx.quadraticCurveTo(512, 148, 944, 170);
  ctx.stroke();

  // Flush / sculpted door handles
  const handleColor = car.powertrain === 'ev' ? '#cbd5e1' : '#0f172a';
  ctx.fillStyle = handleColor;
  drawRoundedRect(ctx, 456, 198, 56, 16, 6);
  ctx.fill();
  if (car.bodyType !== 'kei') {
    drawRoundedRect(ctx, 660, 198, 52, 16, 6);
    ctx.fill();
  }

  // Side accent blade on sporty cars
  if (car.visual.bodykit) {
    ctx.fillStyle = car.visual.accentColor || '#ef4444';
    ctx.fillRect(140, 446, 744, 14);
  }
}

export function createCarFasciaTextures(car: CarSpec, paintHex: string): CarFasciaTextureSet {
  const sig: DesignSignature = car.visual.designSignature ?? 'toyota_modern';

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = 1024;
  frontCanvas.height = 512;
  paintFrontCanvas(frontCanvas, car, sig, paintHex);

  const rearCanvas = document.createElement('canvas');
  rearCanvas.width = 1024;
  rearCanvas.height = 512;
  paintRearCanvas(rearCanvas, car, sig, paintHex);

  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 1024;
  sideCanvas.height = 512;
  paintSideCanvas(sideCanvas, car, paintHex);

  const frontTex = new THREE.CanvasTexture(frontCanvas);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.anisotropy = 4;

  const rearTex = new THREE.CanvasTexture(rearCanvas);
  rearTex.colorSpace = THREE.SRGBColorSpace;
  rearTex.anisotropy = 4;

  const sideTex = new THREE.CanvasTexture(sideCanvas);
  sideTex.colorSpace = THREE.SRGBColorSpace;
  sideTex.anisotropy = 4;

  return {
    frontTex,
    rearTex,
    sideTex,
    setPaintTint(nextHex: string) {
      paintFrontCanvas(frontCanvas, car, sig, nextHex);
      paintRearCanvas(rearCanvas, car, sig, nextHex);
      paintSideCanvas(sideCanvas, car, nextHex);
      frontTex.needsUpdate = true;
      rearTex.needsUpdate = true;
      sideTex.needsUpdate = true;
    },
    dispose() {
      frontTex.dispose();
      rearTex.dispose();
      sideTex.dispose();
    },
  };
}
