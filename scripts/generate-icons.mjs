import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../public');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeOpaqueRgbPng(width, height, rgb) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB (no alpha -> guaranteed opaque for iOS Home Screen)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    rgb.copy(raw, rowStart + 1, y * width * 3, (y + 1) * width * 3);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pointInPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function blend(bg, fg, alpha) {
  return [
    Math.round(bg[0] * (1 - alpha) + fg[0] * alpha),
    Math.round(bg[1] * (1 - alpha) + fg[1] * alpha),
    Math.round(bg[2] * (1 - alpha) + fg[2] * alpha),
  ];
}

// Polygons in 0..100 coordinate space
const letterL = [
  [18, 69],
  [26, 29],
  [37, 29],
  [31.5, 57],
  [44.5, 57],
  [42, 69],
];

const letterR = [
  [47, 69],
  [55, 29],
  [74.5, 29],
  [82, 33],
  [83.5, 41],
  [81.5, 49.5],
  [74.5, 53.5],
  [80.5, 69],
  [68.5, 69],
  [64, 54.5],
  [59.5, 54.5],
  [56.5, 69],
];

const letterRHole = [
  [62, 39],
  [70.5, 39],
  [72.8, 41.5],
  [72.2, 44.5],
  [69.5, 46.5],
  [60.5, 46.5],
];

const barCyan = [
  [16, 76.5],
  [57, 76.5],
  [56, 80.5],
  [15, 80.5],
];

const barAmber = [
  [60, 76.5],
  [82, 76.5],
  [81, 80.5],
  [59, 80.5],
];

const stripe1 = [
  [-5, 80],
  [105, 44],
  [105, 51],
  [-5, 87],
];

const stripe2 = [
  [-5, 89],
  [105, 53],
  [105, 58],
  [-5, 94],
];

function sampleColor(u, v) {
  // Background carbon navy gradient
  const t = 0.5 * (u + v) / 100;
  let col = [
    Math.round(13 * (1 - t) + 7 * t),
    Math.round(23 * (1 - t) + 16 * t),
    Math.round(44 * (1 - t) + 32 * t),
  ];

  // Subtle radial spotlight behind logo
  const dx = u - 50;
  const dy = v - 48;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 46) {
    const glow = (1 - dist / 46) ** 2 * 0.28;
    col = blend(col, [14, 116, 144], glow);
  }

  // Subtle diagonal carbon texture
  if (((Math.floor((u + v) * 0.55) % 2) + 2) % 2 === 0) {
    col = blend(col, [255, 255, 255], 0.02);
  }

  // Subtle inner frame stroke
  const border = Math.min(u, 100 - u, v, 100 - v);
  if (border >= 5 && border <= 6.4) {
    col = blend(col, [56, 189, 248], 0.28);
  }

  // Speed stripes
  if (pointInPolygon(u, v, stripe1)) {
    col = blend(col, [6, 182, 212], 0.28);
  }
  if (pointInPolygon(u, v, stripe2)) {
    col = blend(col, [245, 158, 11], 0.38);
  }

  // Emblem L (crisp white)
  if (pointInPolygon(u, v, letterL)) {
    col = [248, 250, 252];
  }

  // Emblem R (electric cyan gradient)
  if (pointInPolygon(u, v, letterR) && !pointInPolygon(u, v, letterRHole)) {
    const gt = Math.max(0, Math.min(1, (v - 29) / 40));
    col = [
      Math.round(56 * (1 - gt) + 6 * gt),
      Math.round(189 * (1 - gt) + 182 * gt),
      Math.round(248 * (1 - gt) + 212 * gt),
    ];
  }

  // Accent bars under monogram
  if (pointInPolygon(u, v, barCyan)) {
    col = [6, 182, 212];
  }
  if (pointInPolygon(u, v, barAmber)) {
    const gt = Math.max(0, Math.min(1, (u - 59) / 23));
    col = [
      Math.round(245 * (1 - gt) + 239 * gt),
      Math.round(158 * (1 - gt) + 68 * gt),
      Math.round(11 * (1 - gt) + 68 * gt),
    ];
  }

  return col;
}

function generateIcon(size, filename) {
  const rgb = Buffer.alloc(size * size * 3);
  const subOffsets = [0.25, 0.75]; // 2x2 supersampling for crisp edges
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (const oy of subOffsets) {
        for (const ox of subOffsets) {
          const u = ((x + ox) / size) * 100;
          const v = ((y + oy) / size) * 100;
          const c = sampleColor(u, v);
          r += c[0];
          g += c[1];
          b += c[2];
        }
      }
      const idx = (y * size + x) * 3;
      rgb[idx] = Math.round(r / 4);
      rgb[idx + 1] = Math.round(g / 4);
      rgb[idx + 2] = Math.round(b / 4);
    }
  }
  const png = encodeOpaqueRgbPng(size, size, rgb);
  const outPath = path.join(publicDir, filename);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes, ${size}x${size} opaque RGB PNG)`);
}

fs.mkdirSync(publicDir, { recursive: true });
generateIcon(180, 'apple-touch-icon.png');
generateIcon(192, 'icon-192.png');
generateIcon(512, 'icon-512.png');
