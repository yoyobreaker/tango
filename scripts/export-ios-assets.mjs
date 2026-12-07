import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createSeedCards } from '../src/data/seedData.ts';
import { DAILY_WORD_BANK } from '../src/data/dailyWordBank.ts';

const root = process.cwd();
const sharedResourcesDir = path.join(root, 'ios-native/Shared/Resources');
const assetsDir = path.join(root, 'ios-native/TrilingoApp/Assets.xcassets');
const appIconDir = path.join(assetsDir, 'AppIcon.appiconset');
const accentDir = path.join(assetsDir, 'AccentColor.colorset');

fs.mkdirSync(sharedResourcesDir, { recursive: true });
fs.mkdirSync(appIconDir, { recursive: true });
fs.mkdirSync(accentDir, { recursive: true });

// 1. Export TrilingoWordBank.json
const seedCards = createSeedCards(0);
const bundle = {
  version: 2,
  seedCards,
  dailyBank: DAILY_WORD_BANK,
};

const jsonPath = path.join(sharedResourcesDir, 'TrilingoWordBank.json');
fs.writeFileSync(jsonPath, JSON.stringify(bundle, null, 2), 'utf8');

const countsByLang = { fr: 0, ja: 0, en: 0 };
for (const item of DAILY_WORD_BANK) {
  countsByLang[item.language] += 1;
}
console.log(
  `Exported TrilingoWordBank.json: ${seedCards.length} seedCards, ${DAILY_WORD_BANK.length} dailyBank (FR=${countsByLang.fr}, JA=${countsByLang.ja}, EN=${countsByLang.en})`
);

// 2. Write Assets.xcassets Contents.json files
fs.writeFileSync(
  path.join(assetsDir, 'Contents.json'),
  JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2)
);

fs.writeFileSync(
  path.join(accentDir, 'Contents.json'),
  JSON.stringify(
    {
      colors: [
        {
          color: {
            'color-space': 'srgb',
            components: { alpha: '1.000', blue: '1.000', green: '0.478', red: '0.000' },
          },
          idiom: 'universal',
        },
      ],
      info: { author: 'xcode', version: 1 },
    },
    null,
    2
  )
);

fs.writeFileSync(
  path.join(appIconDir, 'Contents.json'),
  JSON.stringify(
    {
      images: [
        {
          filename: 'AppIcon-1024.png',
          idiom: 'universal',
          platform: 'ios',
          size: '1024x1024',
        },
      ],
      info: { author: 'xcode', version: 1 },
    },
    null,
    2
  )
);

// 3. Generate opaque 1024x1024 AppIcon-1024.png (Apple App Store requires no alpha transparency)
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
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRGBPNG(width, height, rgb) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB (no alpha channel for iOS AppIcon compliance)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgb.copy(raw, y * stride + 1, y * width * 3, (y + 1) * width * 3);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const mix = (c1, c2, t) => [
  c1[0] + (c2[0] - c1[0]) * t,
  c1[1] + (c2[1] - c1[1]) * t,
  c1[2] + (c2[2] - c1[2]) * t,
];

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  const outDist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inDist = Math.min(Math.max(dx, dy), 0);
  return outDist + inDist - r;
}

function blendRGB(buf, idx, r, g, b, a) {
  const alpha = clamp(a, 0, 1);
  buf[idx] = Math.round(r * alpha + buf[idx] * (1 - alpha));
  buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * (1 - alpha));
  buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * (1 - alpha));
}

function renderAppIcon(size) {
  const rgb = Buffer.alloc(size * size * 3);
  const cTop = [10, 132, 255];
  const cBottom = [88, 86, 214];
  const pills = [
    { cx: 0.365, color: [0, 122, 255] },
    { cx: 0.475, color: [255, 149, 0] },
    { cx: 0.585, color: [255, 45, 85] },
  ];

  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;
      const idx = (y * size + x) * 3;
      const t = clamp(nx * 0.35 + ny * 0.65, 0, 1);
      const bg = mix(cTop, cBottom, t);
      rgb[idx] = Math.round(bg[0]);
      rgb[idx + 1] = Math.round(bg[1]);
      rgb[idx + 2] = Math.round(bg[2]);

      const backDist = sdRoundedBox(nx, ny, 0.535, 0.48, 0.25, 0.27, 0.055);
      if (backDist < 0.008) {
        const cov = clamp(0.5 - backDist * size * 0.5, 0, 1);
        blendRGB(rgb, idx, 255, 255, 255, cov * 0.28);
      }

      const cardDist = sdRoundedBox(nx, ny, 0.475, 0.52, 0.255, 0.275, 0.06);
      if (cardDist < 0.008) {
        const cov = clamp(0.5 - cardDist * size * 0.5, 0, 1);
        blendRGB(rgb, idx, 255, 255, 255, cov * 0.98);
      }

      for (const p of pills) {
        const pDist = sdRoundedBox(nx, ny, p.cx, 0.37, 0.042, 0.022, 0.02);
        if (pDist < 0.006) {
          const cov = clamp(0.5 - pDist * size * 0.5, 0, 1);
          blendRGB(rgb, idx, p.color[0], p.color[1], p.color[2], cov);
        }
      }

      const line1 = sdRoundedBox(nx, ny, 0.475, 0.505, 0.145, 0.026, 0.018);
      if (line1 < 0.006) {
        const cov = clamp(0.5 - line1 * size * 0.5, 0, 1);
        blendRGB(rgb, idx, 28, 28, 30, cov * 0.85);
      }
      const line2 = sdRoundedBox(nx, ny, 0.44, 0.605, 0.11, 0.02, 0.015);
      if (line2 < 0.006) {
        const cov = clamp(0.5 - line2 * size * 0.5, 0, 1);
        blendRGB(rgb, idx, 142, 142, 147, cov * 0.7);
      }
    }
  }
  return encodeRGBPNG(size, size, rgb);
}

fs.writeFileSync(path.join(appIconDir, 'AppIcon-1024.png'), renderAppIcon(1024));
console.log('Generated AppIcon-1024.png and Xcode Asset Catalog');
