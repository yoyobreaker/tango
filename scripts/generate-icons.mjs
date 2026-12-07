import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(outDir, { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function mixColor(c1, c2, t) {
  return [
    c1[0] + (c2[0] - c1[0]) * t,
    c1[1] + (c2[1] - c1[1]) * t,
    c1[2] + (c2[2] - c1[2]) * t,
  ];
}

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  const outDist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inDist = Math.min(Math.max(dx, dy), 0);
  return outDist + inDist - r;
}

function alphaOver(dst, idx, r, g, b, a) {
  const srcA = clamp(a, 0, 1);
  const dstA = dst[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  dst[idx] = Math.round((r * srcA + dst[idx] * dstA * (1 - srcA)) / outA);
  dst[idx + 1] = Math.round((g * srcA + dst[idx + 1] * dstA * (1 - srcA)) / outA);
  dst[idx + 2] = Math.round((b * srcA + dst[idx + 2] * dstA * (1 - srcA)) / outA);
  dst[idx + 3] = Math.round(outA * 255);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cTop = [10, 132, 255]; // iOS Blue
  const cBottom = [88, 86, 214]; // iOS Indigo

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      // Full square gradient background (iOS clips to squircle automatically; maskable safe)
      const t = clamp(nx * 0.35 + ny * 0.65, 0, 1);
      const bg = mixColor(cTop, cBottom, t);
      rgba[idx] = Math.round(bg[0]);
      rgba[idx + 1] = Math.round(bg[1]);
      rgba[idx + 2] = Math.round(bg[2]);
      rgba[idx + 3] = 255;

      // Subtle back card shadow / stacked card
      const backDist = sdRoundedBox(nx, ny, 0.535, 0.48, 0.25, 0.27, 0.055);
      if (backDist < 0.015) {
        const cov = clamp(0.5 - backDist * size * 0.5, 0, 1);
        alphaOver(rgba, idx, 255, 255, 255, cov * 0.28);
      }

      // Main front card
      const cardDist = sdRoundedBox(nx, ny, 0.475, 0.52, 0.255, 0.275, 0.06);
      if (cardDist < 0.015) {
        const cov = clamp(0.5 - cardDist * size * 0.5, 0, 1);
        alphaOver(rgba, idx, 255, 255, 255, cov * 0.98);
      }

      // Three language color accent pills inside front card (EN blue, JA orange, FR pink)
      const pills = [
        { cx: 0.365, color: [0, 122, 255] },
        { cx: 0.475, color: [255, 149, 0] },
        { cx: 0.585, color: [255, 45, 85] },
      ];
      for (const p of pills) {
        const pDist = sdRoundedBox(nx, ny, p.cx, 0.37, 0.042, 0.022, 0.02);
        if (pDist < 0.01) {
          const cov = clamp(0.5 - pDist * size * 0.5, 0, 1);
          alphaOver(rgba, idx, p.color[0], p.color[1], p.color[2], cov);
        }
      }

      // Clean typography-like horizontal bars on card
      const line1 = sdRoundedBox(nx, ny, 0.475, 0.505, 0.145, 0.026, 0.018);
      if (line1 < 0.01) {
        const cov = clamp(0.5 - line1 * size * 0.5, 0, 1);
        alphaOver(rgba, idx, 28, 28, 30, cov * 0.85);
      }
      const line2 = sdRoundedBox(nx, ny, 0.44, 0.605, 0.11, 0.02, 0.015);
      if (line2 < 0.01) {
        const cov = clamp(0.5 - line2 * size * 0.5, 0, 1);
        alphaOver(rgba, idx, 142, 142, 147, cov * 0.7);
      }
    }
  }

  return encodePNG(size, size, rgba);
}

for (const [filename, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  fs.writeFileSync(path.join(outDir, filename), renderIcon(size));
}

console.log('Generated PNG icons in public/icons/');
