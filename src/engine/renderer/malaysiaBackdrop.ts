import * as THREE from 'three';
import type { TimeOfDay } from '../../types';

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  setTimeOfDay: (tod: TimeOfDay) => void;
  dispose: () => void;
}

export interface MalaysiaSkylineHandle {
  group: THREE.Group;
  setTimeOfDay: (tod: TimeOfDay) => void;
  dispose: () => void;
}

function makeFallbackDataTex(r: number, g: number, b: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
}

function paintSkyCanvas(canvas: HTMLCanvasElement, tod: TimeOfDay): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const horizonY = h * 0.56;

  // Vertical equatorial sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (tod === 'night') {
    grad.addColorStop(0.0, '#071330');
    grad.addColorStop(0.32, '#0f234d');
    grad.addColorStop(0.49, '#1f3668');
    grad.addColorStop(0.56, '#394c7a'); // Soft humid KL night horizon glow
    grad.addColorStop(0.62, '#1f2942');
    grad.addColorStop(1.0, '#0b1222');
  } else if (tod === 'sunset') {
    grad.addColorStop(0.0, '#1e1b4b');
    grad.addColorStop(0.28, '#581c5b');
    grad.addColorStop(0.45, '#be185d');
    grad.addColorStop(0.52, '#f97316');
    grad.addColorStop(0.57, '#fde047'); // Blazing Malaysian golden-hour horizon
    grad.addColorStop(0.65, '#451a30');
    grad.addColorStop(1.0, '#190f24');
  } else {
    grad.addColorStop(0.0, '#0284c7');
    grad.addColorStop(0.3, '#0ea5e9');
    grad.addColorStop(0.49, '#7dd3fc');
    grad.addColorStop(0.57, '#e0f2fe');
    grad.addColorStop(0.64, '#93c5fd');
    grad.addColorStop(1.0, '#1f5f35');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle city-light dome glow near the horizon (KL metropolitan warmth)
  if (tod === 'night') {
    const cityGlow = ctx.createRadialGradient(w * 0.5, horizonY, 10, w * 0.5, horizonY, w * 0.34);
    cityGlow.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
    cityGlow.addColorStop(0.45, 'rgba(251, 191, 36, 0.14)');
    cityGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = cityGlow;
    ctx.fillRect(0, h * 0.24, w, h * 0.48);

    // Crisp equatorial stars
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 240; i++) {
      const sx = rand() * w;
      const sy = rand() * (horizonY * 0.82);
      const sr = 0.45 + rand() * 0.85;
      ctx.fillStyle = `rgba(248, 250, 252, ${(0.45 + rand() * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crescent moon (subtle Malaysian night motif)
    const mx = w * 0.72;
    const my = h * 0.22;
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(mx, my, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f234d';
    ctx.beginPath();
    ctx.arc(mx + 8, my - 4, 17, 0, Math.PI * 2);
    ctx.fill();
  } else if (tod === 'sunset') {
    const sunX = w * 0.5;
    const sunY = horizonY - 12;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 160);
    sunGlow.addColorStop(0, 'rgba(255, 251, 235, 0.96)');
    sunGlow.addColorStop(0.28, 'rgba(253, 224, 71, 0.65)');
    sunGlow.addColorStop(0.65, 'rgba(249, 115, 22, 0.24)');
    sunGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sunX = w * 0.68;
    const sunY = h * 0.2;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 110);
    sunGlow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    sunGlow.addColorStop(0.4, 'rgba(254, 249, 195, 0.45)');
    sunGlow.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);
  }

  // Layered soft volumetric tropical cumulus clouds (bright sunlit tops + cool shadowed bases)
  let cSeed = 1337;
  const crand = () => {
    cSeed = (cSeed * 48271) % 2147483647;
    return (cSeed - 1) / 2147483646;
  };
  const topRGB =
    tod === 'night' ? '148,163,210' : tod === 'sunset' ? '254,215,170' : '255,255,255';
  const baseRGB =
    tod === 'night' ? '30,41,82' : tod === 'sunset' ? '136,52,96' : '148,184,218';
  const alphaMax = tod === 'night' ? 0.24 : tod === 'sunset' ? 0.56 : 0.78;

  for (let i = 0; i < 30; i++) {
    const cx = crand() * w;
    const cy = h * (0.24 + crand() * 0.22);
    const rw = (58 + crand() * 110) * (w / 1536);
    const rh = (16 + crand() * 26) * (h / 768);
    const puffs = 4 + Math.floor(crand() * 4);
    for (let p = 0; p < puffs; p++) {
      const px = cx + (p - puffs * 0.5) * rw * 0.26 + (crand() - 0.5) * rw * 0.14;
      const py = cy - Math.abs(Math.sin((p / puffs) * Math.PI)) * rh * 0.55;
      const pr = rw * (0.26 + crand() * 0.18);
      // Soft lower shadow lobe
      const sGrad = ctx.createRadialGradient(px, py + rh * 0.24, pr * 0.08, px, py + rh * 0.24, pr);
      sGrad.addColorStop(0, `rgba(${baseRGB}, ${(alphaMax * 0.52).toFixed(2)})`);
      sGrad.addColorStop(1, `rgba(${baseRGB}, 0)`);
      ctx.fillStyle = sGrad;
      ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2.2);
      // Lit cumulus puff top
      const tGrad = ctx.createRadialGradient(px, py - rh * 0.12, pr * 0.05, px, py, pr * 0.92);
      tGrad.addColorStop(0, `rgba(${topRGB}, ${alphaMax.toFixed(2)})`);
      tGrad.addColorStop(0.55, `rgba(${topRGB}, ${(alphaMax * 0.36).toFixed(2)})`);
      tGrad.addColorStop(1, `rgba(${topRGB}, 0)`);
      ctx.fillStyle = tGrad;
      ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }
  }

  // Painted multi-layer atmospheric Banjaran Titiwangsa distant mountain ridges (replaces cartoon cones)
  const ridgeLayers =
    tod === 'day'
      ? [
          { yOff: -0.055, amp: 0.048, col: 'rgba(100, 152, 186, 0.55)', f1: 3, f2: 7, ph: 0.5 },
          { yOff: -0.032, amp: 0.038, col: 'rgba(54, 114, 128, 0.72)', f1: 4, f2: 11, ph: 1.9 },
          { yOff: -0.012, amp: 0.025, col: 'rgba(30, 82, 74, 0.85)', f1: 5, f2: 15, ph: 3.1 },
        ]
      : tod === 'sunset'
        ? [
            { yOff: -0.055, amp: 0.048, col: 'rgba(124, 45, 92, 0.58)', f1: 3, f2: 7, ph: 0.5 },
            { yOff: -0.032, amp: 0.036, col: 'rgba(72, 26, 68, 0.76)', f1: 4, f2: 11, ph: 1.9 },
            { yOff: -0.012, amp: 0.024, col: 'rgba(39, 18, 46, 0.88)', f1: 5, f2: 15, ph: 3.1 },
          ]
        : [
            { yOff: -0.055, amp: 0.046, col: 'rgba(36, 56, 98, 0.58)', f1: 3, f2: 7, ph: 0.5 },
            { yOff: -0.032, amp: 0.036, col: 'rgba(20, 36, 68, 0.78)', f1: 4, f2: 11, ph: 1.9 },
            { yOff: -0.012, amp: 0.024, col: 'rgba(11, 22, 42, 0.9)', f1: 5, f2: 15, ph: 3.1 },
          ];

  for (const r of ridgeLayers) {
    ctx.fillStyle = r.col;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const t = (x / w) * Math.PI * 2;
      const n =
        Math.sin(t * r.f1 + r.ph) * 0.5 +
        Math.sin(t * r.f2 + r.ph * 2.1) * 0.3 +
        Math.sin(t * (r.f2 * 2 + 1) - r.ph) * 0.2;
      const y = horizonY + r.yOff * h - Math.max(-0.2, n + 0.35) * r.amp * h;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  // Soft horizon aerial perspective haze band
  const hazeGrad = ctx.createLinearGradient(0, horizonY - h * 0.05, 0, horizonY + h * 0.05);
  const hazeRGB = tod === 'day' ? '224,242,254' : tod === 'sunset' ? '253,186,116' : '30,58,108';
  hazeGrad.addColorStop(0, `rgba(${hazeRGB}, 0)`);
  hazeGrad.addColorStop(0.55, `rgba(${hazeRGB}, ${tod === 'night' ? 0.26 : 0.42})`);
  hazeGrad.addColorStop(1, `rgba(${hazeRGB}, 0)`);
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(0, horizonY - h * 0.05, w, h * 0.1);
}

/**
 * Large inverted atmospheric Malaysian sky dome (fog: false so it never collapses to black).
 */
export function createMalaysiaSkyDome(
  timeOfDay: TimeOfDay,
  radius = 440
): SkyDomeHandle {
  const geo = new THREE.SphereGeometry(radius, 40, 24);
  let tex: THREE.Texture;
  let canvas: HTMLCanvasElement | null = null;

  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    paintSkyCanvas(canvas, timeOfDay);
    const cTex = new THREE.CanvasTexture(canvas);
    cTex.colorSpace = THREE.SRGBColorSpace;
    tex = cTex;
  } else {
    tex = makeFallbackDataTex(24, 52, 98);
  }

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;

  return {
    mesh,
    setTimeOfDay(tod: TimeOfDay) {
      if (canvas) {
        paintSkyCanvas(canvas, tod);
        tex.needsUpdate = true;
      }
    },
    dispose() {
      tex.dispose();
      mat.dispose();
      geo.dispose();
    },
  };
}

function paintGlassFacadeCanvas(canvas: HTMLCanvasElement, tod: TimeOfDay, stainless = false): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  if (stainless) {
    if (tod === 'day') {
      baseGrad.addColorStop(0, '#cbd5e1');
      baseGrad.addColorStop(0.42, '#f8fafc');
      baseGrad.addColorStop(0.68, '#94a3b8');
      baseGrad.addColorStop(1, '#e2e8f0');
    } else if (tod === 'sunset') {
      baseGrad.addColorStop(0, '#fed7aa');
      baseGrad.addColorStop(0.5, '#cbd5e1');
      baseGrad.addColorStop(1, '#475569');
    } else {
      baseGrad.addColorStop(0, '#334155');
      baseGrad.addColorStop(0.5, '#94a3b8');
      baseGrad.addColorStop(1, '#1e293b');
    }
  } else if (tod === 'day') {
    baseGrad.addColorStop(0, '#3b5c7e');
    baseGrad.addColorStop(0.45, '#6a96bd');
    baseGrad.addColorStop(0.7, '#4a6b8a');
    baseGrad.addColorStop(1, '#2b4259');
  } else if (tod === 'sunset') {
    baseGrad.addColorStop(0, '#4c234a');
    baseGrad.addColorStop(0.45, '#9d4b64');
    baseGrad.addColorStop(0.85, '#c2714f');
    baseGrad.addColorStop(1, '#311b36');
  } else {
    baseGrad.addColorStop(0, '#0f172a');
    baseGrad.addColorStop(0.45, '#1e3050');
    baseGrad.addColorStop(1, '#0b1324');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical curtain-wall mullions
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let x = 0; x < w; x += 12) {
    ctx.fillRect(x, 0, 2, h);
  }

  // Horizontal architectural floor spandrels & realistic muted interior office windows
  for (let y = 8; y < h - 4; y += 12) {
    ctx.fillStyle = tod === 'day' ? 'rgba(15, 23, 42, 0.22)' : 'rgba(2, 6, 23, 0.42)';
    ctx.fillRect(0, y, w, 4);
    for (let x = 4; x < w - 8; x += 12) {
      const hash = (x * 37 + y * 17) % 23;
      if (tod === 'night' && hash > 13) {
        ctx.fillStyle = hash > 19 ? 'rgba(254, 240, 138, 0.58)' : 'rgba(186, 230, 253, 0.42)';
        ctx.fillRect(x, y + 4, 8, 5);
      } else if (tod === 'sunset' && hash > 16) {
        ctx.fillStyle = 'rgba(254, 215, 170, 0.36)';
        ctx.fillRect(x, y + 4, 8, 5);
      } else if (tod === 'day' && hash > 14) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
        ctx.fillRect(x, y + 4, 8, 5);
      }
    }
  }

  // Diagonal sky reflection band across tower glass
  const sheen = ctx.createLinearGradient(0, 0, w, h * 0.4);
  sheen.addColorStop(0.25, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.14)');
  sheen.addColorStop(0.65, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
}

function createGlassFacadeTexture(tod: TimeOfDay, stainless = false): {
  tex: THREE.Texture;
  canvas: HTMLCanvasElement | null;
} {
  if (typeof document === 'undefined') {
    return { tex: makeFallbackDataTex(130, 160, 195), canvas: null };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  paintGlassFacadeCanvas(canvas, tod, stainless);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return { tex, canvas };
}

/**
 * Iconic Kuala Lumpur Horizon Skyline with realistic glass curtain-wall facades
 * and soft atmospheric depth haze (no cartoon pure-black boxes or cone hills):
 * - Petronas Twin Towers (KLCC) + glowing Skybridge + twin spires
 * - Merdeka 118 faceted supertall + tall spire
 * - Menara KL (KL Tower) pod & illuminated spire
 * - Exchange 106 (TRX) + surrounding lit city blocks
 */
export function createMalaysiaSkylineGroup(
  timeOfDay: TimeOfDay,
  scale = 1
): MalaysiaSkylineHandle {
  const group = new THREE.Group();
  const glassFacade = createGlassFacadeTexture(timeOfDay, false);
  const steelFacade = createGlassFacadeTexture(timeOfDay, true);
  const textures: THREE.Texture[] = [glassFacade.tex, steelFacade.tex];

  const getColors = (tod: TimeOfDay) => ({
    towerTint: tod === 'day' ? 0xdbeafe : tod === 'sunset' ? 0xf5d0d6 : 0xcbd5e1,
    petronasTint: tod === 'day' ? 0xffffff : tod === 'sunset' ? 0xffedd5 : 0xe0f2fe,
    spire: tod === 'day' ? 0xe2e8f0 : tod === 'sunset' ? 0xfde68a : 0xbae6fd,
    accent: tod === 'day' ? 0x7dd3fc : tod === 'sunset' ? 0xfdba74 : 0x67e8f9,
    foothill: tod === 'day' ? 0x3b6e75 : tod === 'sunset' ? 0x4b2442 : 0x15253e,
    opacity: tod === 'day' ? 0.9 : 0.94,
  });

  const c = getColors(timeOfDay);

  const towerMat = new THREE.MeshBasicMaterial({
    color: c.towerTint,
    map: glassFacade.tex,
    transparent: true,
    opacity: c.opacity,
    fog: false,
  });
  const petronasMat = new THREE.MeshBasicMaterial({
    color: c.petronasTint,
    map: steelFacade.tex,
    transparent: true,
    opacity: 0.95,
    fog: false,
  });
  const spireMat = new THREE.MeshBasicMaterial({
    color: c.spire,
    fog: false,
  });
  const accentMat = new THREE.MeshBasicMaterial({
    color: c.accent,
    fog: false,
  });
  const hillMat = new THREE.MeshBasicMaterial({
    color: c.foothill,
    transparent: true,
    opacity: 0.42,
    fog: false,
  });
  const goldMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    fog: false,
  });

  // Soft low-contrast atmospheric foothills behind skyline (main ridges live in sky dome!)
  const foothillSpecs: Array<[number, number, number, number]> = [
    [-165, -36, 130, 28],
    [-40, -48, 150, 24],
    [115, -42, 145, 26],
  ];
  for (const [hx, hz, hr, hh] of foothillSpecs) {
    const hillGeo = new THREE.SphereGeometry(hr, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    hillGeo.scale(1.15, hh / hr, 0.45);
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.position.set(hx, -4, hz);
    group.add(hill);
  }

  // 1. PETRONAS TWIN TOWERS (KLCC) — center-left hero landmark
  const klcc = new THREE.Group();
  klcc.position.set(-22, 0, 0);
  for (const side of [-1, 1]) {
    const tx = side * 12;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 46, 12), petronasMat);
    base.position.set(tx, 23, 0);
    klcc.add(base);

    const mid = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 5.2, 22, 12), petronasMat);
    mid.position.set(tx, 56, 0);
    klcc.add(mid);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.9, 13, 12), petronasMat);
    top.position.set(tx, 72, 0);
    klcc.add(top);

    const pinnacle = new THREE.Mesh(new THREE.ConeGeometry(1.4, 24, 8), spireMat);
    pinnacle.position.set(tx, 89, 0);
    klcc.add(pinnacle);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 6), accentMat);
    beacon.position.set(tx, 101, 0);
    klcc.add(beacon);
  }
  // Glowing KLCC Double-Deck Skybridge
  const skybridge = new THREE.Mesh(new THREE.BoxGeometry(19, 2.2, 2.4), accentMat);
  skybridge.position.set(0, 38, 0);
  klcc.add(skybridge);
  group.add(klcc);

  // 2. MERDEKA 118 — iconic faceted tapered supertall & giant spire (right-center)
  const m118 = new THREE.Group();
  m118.position.set(34, 0, -4);
  const mBody = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 9.2, 74, 5), towerMat);
  mBody.position.y = 37;
  mBody.rotation.y = 0.4;
  m118.add(mBody);
  const mCrown = new THREE.Mesh(new THREE.BoxGeometry(7.2, 14, 7.2), accentMat);
  mCrown.position.y = 78;
  mCrown.rotation.z = -0.08;
  m118.add(mCrown);
  const mSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.15, 36, 6), spireMat);
  mSpire.position.set(2.2, 100, 0);
  m118.add(mSpire);
  group.add(m118);

  // 3. MENARA KL (KL Tower) — right flank
  const klTower = new THREE.Group();
  klTower.position.set(78, 0, 8);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.6, 54, 10), towerMat);
  shaft.position.y = 27;
  klTower.add(shaft);
  const podLower = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 2.2, 7.5, 14), petronasMat);
  podLower.position.y = 54;
  klTower.add(podLower);
  const podRing = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 1.6, 14), goldMat);
  podRing.position.y = 58.5;
  klTower.add(podRing);
  const podTop = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 6.8, 4.5, 14), petronasMat);
  podTop.position.y = 61.5;
  klTower.add(podTop);
  const klSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.75, 22, 6), spireMat);
  klSpire.position.y = 74;
  klTower.add(klSpire);
  group.add(klTower);

  // 4. EXCHANGE 106 (TRX) — glowing diamond crown (far-left flank)
  const trx = new THREE.Group();
  trx.position.set(-72, 0, 6);
  const trxShaft = new THREE.Mesh(new THREE.BoxGeometry(14, 68, 12), towerMat);
  trxShaft.position.y = 34;
  trx.add(trxShaft);
  const trxCrown = new THREE.Mesh(new THREE.ConeGeometry(8.5, 16, 4), accentMat);
  trxCrown.position.y = 76;
  trxCrown.rotation.y = Math.PI / 4;
  trx.add(trxCrown);
  group.add(trx);

  // Surrounding lit KL mid/high-rise city cluster
  const buildings: Array<[number, number, number, number, number]> = [
    [-112, 10, 14, 34, 10],
    [-95, 14, 12, 46, 10],
    [-52, 14, 11, 38, 10],
    [-4, 12, 10, 42, 9],
    [12, 15, 13, 35, 10],
    [54, 14, 12, 44, 10],
    [98, 12, 14, 32, 10],
    [118, 10, 15, 28, 10],
  ];
  for (const [bx, bz, bw, bh, bd] of buildings) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), towerMat);
    b.position.set(bx, bh * 0.5, bz);
    group.add(b);
  }

  group.scale.setScalar(scale);

  return {
    group,
    setTimeOfDay(tod: TimeOfDay) {
      if (glassFacade.canvas) {
        paintGlassFacadeCanvas(glassFacade.canvas, tod, false);
        glassFacade.tex.needsUpdate = true;
      }
      if (steelFacade.canvas) {
        paintGlassFacadeCanvas(steelFacade.canvas, tod, true);
        steelFacade.tex.needsUpdate = true;
      }
      const nc = getColors(tod);
      towerMat.color.setHex(nc.towerTint);
      towerMat.opacity = nc.opacity;
      petronasMat.color.setHex(nc.petronasTint);
      spireMat.color.setHex(nc.spire);
      accentMat.color.setHex(nc.accent);
      hillMat.color.setHex(nc.foothill);
    },
    dispose() {
      for (const tex of textures) tex.dispose();
      towerMat.dispose();
      petronasMat.dispose();
      spireMat.dispose();
      accentMat.dispose();
      hillMat.dispose();
      goldMat.dispose();
    },
  };
}

/**
 * Realistic Malaysian oil palm tree with ringed tapered trunk, coconut crown cluster,
 * and 9 gracefully arching multi-segment drooping fronds.
 */
export function createLushOilPalm(
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  heightScale = 1
): THREE.Group {
  const grp = new THREE.Group();
  const trunkH = 6.4 * heightScale;
  const lowerTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28 * heightScale, 0.42 * heightScale, trunkH * 0.55, 9),
    trunkMat
  );
  lowerTrunk.position.y = trunkH * 0.275;
  grp.add(lowerTrunk);
  const upperTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2 * heightScale, 0.28 * heightScale, trunkH * 0.5, 9),
    trunkMat
  );
  upperTrunk.position.y = trunkH * 0.78;
  grp.add(upperTrunk);

  // Subtle dark palm crown/bulb
  const crownBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.42 * heightScale, 8, 6),
    trunkMat
  );
  crownBulb.position.y = trunkH;
  grp.add(crownBulb);

  const crown = new THREE.Group();
  crown.position.y = trunkH + 0.08 * heightScale;

  // 9 arching multi-segment drooping fronds (upper tier + lower drooping tier)
  const seg1Geo = new THREE.BoxGeometry(0.58 * heightScale, 0.06 * heightScale, 1.85 * heightScale);
  seg1Geo.translate(0, 0, 0.92 * heightScale);
  const seg2Geo = new THREE.BoxGeometry(0.76 * heightScale, 0.05 * heightScale, 1.95 * heightScale);
  seg2Geo.translate(0, 0, 0.97 * heightScale);
  const seg3Geo = new THREE.BoxGeometry(0.44 * heightScale, 0.04 * heightScale, 1.55 * heightScale);
  seg3Geo.translate(0, 0, 0.77 * heightScale);

  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.14;
    const isUpper = i % 3 === 0;
    const pivot = new THREE.Group();
    pivot.rotation.y = yaw;

    const s1 = new THREE.Mesh(seg1Geo, frondMat);
    s1.rotation.x = isUpper ? -0.34 : -0.08;
    pivot.add(s1);

    const s2 = new THREE.Mesh(seg2Geo, frondMat);
    s2.position.set(0, isUpper ? 0.6 : 0.14, 1.72 * heightScale);
    s2.rotation.x = isUpper ? 0.14 : 0.34;
    pivot.add(s2);

    const s3 = new THREE.Mesh(seg3Geo, frondMat);
    s3.position.set(0, isUpper ? 0.34 : -0.48, 3.45 * heightScale);
    s3.rotation.x = isUpper ? 0.62 : 0.88;
    pivot.add(s3);

    crown.add(pivot);
  }
  grp.add(crown);
  return grp;
}

function paintJalurGemilangCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const stripeH = h / 14;

  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#cc0001' : '#ffffff';
    ctx.fillRect(0, i * stripeH, w, stripeH + 0.5);
  }

  // Blue canton spanning 8 stripes high x half width
  ctx.fillStyle = '#010066';
  ctx.fillRect(0, 0, w * 0.5, stripeH * 8);

  // Golden crescent moon
  ctx.fillStyle = '#ffcc00';
  ctx.beginPath();
  ctx.arc(w * 0.2, stripeH * 4, stripeH * 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#010066';
  ctx.beginPath();
  ctx.arc(w * 0.23, stripeH * 4, stripeH * 2.05, 0, Math.PI * 2);
  ctx.fill();

  // 14-point Federal Star
  const sx = w * 0.34;
  const sy = stripeH * 4;
  ctx.fillStyle = '#ffcc00';
  ctx.beginPath();
  for (let p = 0; p < 28; p++) {
    const r = p % 2 === 0 ? stripeH * 1.9 : stripeH * 0.85;
    const ang = (p / 28) * Math.PI * 2 - Math.PI / 2;
    const px = sx + Math.cos(ang) * r;
    const py = sy + Math.sin(ang) * r;
    if (p === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Procedural Malaysian Jalur Gemilang flag on metallic pole (double-sided).
 */
export function createJalurGemilangFlag(poleHeight = 6.2): THREE.Group {
  const grp = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.8,
    roughness: 0.25,
  });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, poleHeight, 8), poleMat);
  pole.position.y = poleHeight * 0.5;
  grp.add(pole);

  let tex: THREE.Texture;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    paintJalurGemilangCanvas(canvas);
    const cTex = new THREE.CanvasTexture(canvas);
    cTex.colorSpace = THREE.SRGBColorSpace;
    tex = cTex;
  } else {
    tex = makeFallbackDataTex(204, 0, 1);
  }

  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.2),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  flag.position.set(1.22, poleHeight - 0.72, 0);
  grp.add(flag);

  return grp;
}
