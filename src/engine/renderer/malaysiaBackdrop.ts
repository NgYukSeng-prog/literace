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

  // Layered tropical cumulus clouds
  const cloudColor =
    tod === 'night'
      ? 'rgba(100, 116, 168, 0.24)'
      : tod === 'sunset'
        ? 'rgba(253, 186, 116, 0.36)'
        : 'rgba(255, 255, 255, 0.72)';
  ctx.fillStyle = cloudColor;
  let cSeed = 1337;
  const crand = () => {
    cSeed = (cSeed * 48271) % 2147483647;
    return (cSeed - 1) / 2147483646;
  };
  for (let i = 0; i < 24; i++) {
    const cx = crand() * w;
    const cy = h * (0.28 + crand() * 0.21);
    const rw = 44 + crand() * 75;
    const rh = 10 + crand() * 16;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + rw * 0.35, cy - rh * 0.35, rw * 0.55, rh * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Large inverted atmospheric Malaysian sky dome (fog: false so it never collapses to black).
 */
export function createMalaysiaSkyDome(
  timeOfDay: TimeOfDay,
  radius = 440
): SkyDomeHandle {
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  let tex: THREE.Texture;
  let canvas: HTMLCanvasElement | null = null;

  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = 1536;
    canvas.height = 768;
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

function createWindowStripTexture(accentHex: string): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackDataTex(180, 220, 245);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 10; y < 248; y += 14) {
      for (let x = 8; x < 120; x += 16) {
        const lit = ((x * 13 + y * 7) % 11) > 2;
        ctx.fillStyle = lit
          ? ((x + y) % 5 === 0 ? '#fde68a' : accentHex)
          : 'rgba(51, 65, 85, 0.35)';
        ctx.fillRect(x, y, 10, 7);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Iconic Kuala Lumpur Horizon Skyline + Banjaran Titiwangsa misty hills:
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
  const textures: THREE.Texture[] = [];
  const winTex = createWindowStripTexture(timeOfDay === 'day' ? '#bae6fd' : '#e0f2fe');
  textures.push(winTex);

  const towerColor = timeOfDay === 'day' ? 0xcbd5e1 : timeOfDay === 'sunset' ? 0x6b2152 : 0x334155;
  const hillColor = timeOfDay === 'day' ? 0x166534 : timeOfDay === 'sunset' ? 0x3f1d38 : 0x111f38;
  const towerGlowColor = timeOfDay === 'day' ? 0xe0f2fe : timeOfDay === 'sunset' ? 0xfed7aa : 0xbae6fd;

  const towerMat = new THREE.MeshBasicMaterial({
    color: towerColor,
    map: winTex,
    fog: false,
  });
  const petronasMat = new THREE.MeshBasicMaterial({
    color: timeOfDay === 'day' ? 0xf1f5f9 : 0xe0f2fe,
    map: winTex,
    fog: false,
  });
  const spireMat = new THREE.MeshBasicMaterial({
    color: towerGlowColor,
    fog: false,
  });
  const accentMat = new THREE.MeshBasicMaterial({
    color: timeOfDay === 'day' ? 0x38bdf8 : 0x67e8f9,
    fog: false,
  });
  const hillMat = new THREE.MeshBasicMaterial({
    color: hillColor,
    fog: false,
  });
  const goldMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    fog: false,
  });

  // Layered Banjaran Titiwangsa misty ridge mountains
  const hillSpecs: Array<[number, number, number, number]> = [
    [-165, -24, 92, 42],
    [-90, -34, 80, 36],
    [85, -36, 86, 40],
    [168, -22, 98, 46],
    [0, -48, 120, 30],
  ];
  for (const [hx, hz, hr, hh] of hillSpecs) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 9), hillMat);
    hill.position.set(hx, hh * 0.42, hz);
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
      towerMat.color.setHex(tod === 'day' ? 0xcbd5e1 : tod === 'sunset' ? 0x6b2152 : 0x334155);
      petronasMat.color.setHex(tod === 'day' ? 0xf1f5f9 : 0xe0f2fe);
      spireMat.color.setHex(tod === 'day' ? 0xe0f2fe : tod === 'sunset' ? 0xfed7aa : 0xbae6fd);
      accentMat.color.setHex(tod === 'day' ? 0x38bdf8 : 0x67e8f9);
      hillMat.color.setHex(tod === 'day' ? 0x166534 : tod === 'sunset' ? 0x3f1d38 : 0x111f38);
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
 * Multi-frond lush Malaysian oil palm tree replacing bare single-cone triangles.
 */
export function createLushOilPalm(
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  heightScale = 1
): THREE.Group {
  const grp = new THREE.Group();
  const trunkH = 6.2 * heightScale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2 * heightScale, 0.36 * heightScale, trunkH, 7),
    trunkMat
  );
  trunk.position.y = trunkH * 0.5;
  grp.add(trunk);

  const crown = new THREE.Group();
  crown.position.y = trunkH;
  const frondGeo = new THREE.BoxGeometry(0.72 * heightScale, 0.08 * heightScale, 3.2 * heightScale);
  frondGeo.translate(0, 0, 1.5 * heightScale);

  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.y = yaw;
    const inner = new THREE.Mesh(frondGeo, frondMat);
    inner.rotation.x = 0.25;
    pivot.add(inner);

    const tip = new THREE.Mesh(
      new THREE.BoxGeometry(0.46 * heightScale, 0.06 * heightScale, 1.7 * heightScale),
      frondMat
    );
    tip.position.set(0, -0.58 * heightScale, 3.25 * heightScale);
    tip.rotation.x = 0.62;
    pivot.add(tip);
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
