import type { Language, TopHardwareType, VocabCard } from '../types/vocab';
import { formatFrenchDisplayWord } from './speech';
import { isCardDue } from './srs';

/**
 * Generate a real 2-second 8kHz mono silent PCM WAV Blob URL
 * so iOS Safari / PWA registers an active MediaSession on the Lock Screen.
 */
export function createSilentLoopWavUrl(): string {
  const sampleRate = 8000;
  const durationSec = 2;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.includes(' ') ? text.split(' ') : [...text];
  const lines: string[] = [];
  let line = '';
  const sep = text.includes(' ') ? ' ' : '';

  for (const token of words) {
    const test = line ? `${line}${sep}${token}` : token;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = token;
      if (lines.length === maxLines) {
        break;
      }
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  return lines;
}

export function getCardPrimaryLine(card: VocabCard): string {
  if (card.language === 'fr') return formatFrenchDisplayWord(card);
  return card.word;
}

export function getCardSecondaryLine(card: VocabCard): string {
  if (card.language === 'fr') {
    const g = card.gender === 'm' ? '陽性 m.' : card.gender === 'f' ? '陰性 f.' : card.pos;
    return `${g} · ${card.meaningZh}`;
  }
  if (card.language === 'ja') {
    return `${card.reading ? `${card.reading} · ` : ''}${card.meaningZh}`;
  }
  return `${card.phonetic ? `${card.phonetic} · ` : ''}${card.meaningZh}`;
}

export function renderCardArtworkDataUrl(card: VocabCard, isDark: boolean): string {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '/icons/icon-512.png';

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  if (isDark) {
    grad.addColorStop(0, '#1C1C1E');
    grad.addColorStop(1, '#0B0B0F');
  } else {
    grad.addColorStop(0, '#F5F7FF');
    grad.addColorStop(1, '#E8EEF9');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Inner card surface
  drawRoundedRect(ctx, 28, 28, 456, 456, 36);
  ctx.fillStyle = isDark ? '#242428' : '#FFFFFF';
  ctx.fill();

  // Language pill
  const langLabel =
    card.language === 'fr' ? 'FRANÇAIS' : card.language === 'ja' ? '日本語' : 'ENGLISH';
  const accentColor =
    card.language === 'fr'
      ? card.gender === 'f'
        ? '#FF2D55'
        : '#007AFF'
      : card.language === 'ja'
        ? '#FF9500'
        : '#007AFF';

  drawRoundedRect(ctx, 52, 54, 138, 38, 19);
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(langLabel, 72, 73);

  // Gender / POS badge on right
  const badgeText =
    card.language === 'fr' && card.gender && card.gender !== 'none'
      ? card.gender === 'm'
        ? '陽性 m.'
        : '陰性 f.'
      : card.pos || '';
  if (badgeText) {
    ctx.fillStyle = isDark ? '#A1A1AA' : '#6B7280';
    ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(badgeText, 460, 73);
    ctx.textAlign = 'left';
  }

  // Primary word
  const wordText = getCardPrimaryLine(card);
  ctx.fillStyle = isDark ? '#FFFFFF' : '#1C1C1E';
  ctx.font = 'bold 52px -apple-system, BlinkMacSystemFont, sans-serif';
  const wordSize = wordText.length > 13 ? 38 : wordText.length > 9 ? 44 : 52;
  ctx.font = `bold ${wordSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(wordText, 52, 168, 408);

  // Sub-line (JA reading / EN phonetic / FR gender)
  let subLine = '';
  if (card.language === 'ja' && card.reading) subLine = card.reading;
  if (card.language === 'en' && card.phonetic) subLine = card.phonetic;
  if (card.language === 'fr') subLine = card.pos;
  if (subLine) {
    ctx.fillStyle = accentColor;
    ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(subLine, 52, 224, 408);
  }

  // Chinese meaning
  ctx.fillStyle = isDark ? '#F4F4F5' : '#111827';
  ctx.font = 'bold 30px -apple-system, BlinkMacSystemFont, "PingFang TC", sans-serif';
  const meaningLines = wrapLines(ctx, card.meaningZh, 408, 2);
  meaningLines.forEach((line, i) => {
    ctx.fillText(line, 52, 284 + i * 40, 408);
  });

  // Example excerpt
  if (card.example) {
    ctx.fillStyle = isDark ? '#A1A1AA' : '#52525B';
    ctx.font = '20px -apple-system, BlinkMacSystemFont, sans-serif';
    const exLines = wrapLines(ctx, card.example, 408, 2);
    exLines.forEach((line, i) => {
      ctx.fillText(line, 52, 392 + i * 28, 408);
    });
  }

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return '/icons/icon-512.png';
  }
}

export function generateScriptableWidgetCode(
  cards: VocabCard[],
  languageFilter: Language | 'all'
): string {
  const filtered = cards.filter((c) => languageFilter === 'all' || c.language === languageFilter);
  const due = filtered.filter((c) => isCardDue(c));
  const pool = (due.length > 0 ? due : filtered).slice(0, 40).map((c) => ({
    lang: c.language.toUpperCase(),
    word: getCardPrimaryLine(c),
    sub:
      c.language === 'ja'
        ? c.reading ?? ''
        : c.language === 'en'
          ? c.phonetic ?? ''
          : c.gender === 'm'
            ? 'm.'
            : c.gender === 'f'
              ? 'f.'
              : '',
    gender: c.gender ?? 'none',
    zh: c.meaningZh,
    ex: c.example,
  }));

  return `// Trilingo SE3 - iOS 鎖定螢幕小工具 (Scriptable)
// 安裝步驟：在 iPhone App Store 下載免費的 Scriptable -> 新增腳本貼上此內容 -> 鎖定螢幕加入 Scriptable 小工具
const WORDS = ${JSON.stringify(pool, null, 2)};

const now = new Date();
const slot = Math.floor(now.getTime() / (1000 * 60 * 15)); // 每 15 分鐘自動輪換一個單字
const item = WORDS.length ? WORDS[slot % WORDS.length] : {
  lang: "FR", word: "le soleil", sub: "m.", gender: "m", zh: "太陽；陽光", ex: ""
};

function accentFor(w) {
  if (w.lang === "FR") {
    return w.gender === "f" ? new Color("#FF2D55") : new Color("#0A84FF");
  }
  if (w.lang === "JA") return new Color("#FF9500");
  return new Color("#0A84FF");
}

const widget = new ListWidget();
const family = config.widgetFamily || "accessoryRectangular";

if (family === "accessoryInline") {
  widget.addText(\`[\${item.lang}] \${item.word} · \${item.zh}\`);
} else if (family === "accessoryCircular") {
  const t1 = widget.addText(item.lang);
  t1.font = Font.boldSystemFont(12);
  t1.centerAlignText();
  const t2 = widget.addText(String(WORDS.length));
  t2.font = Font.boldSystemFont(18);
  t2.centerAlignText();
} else if (family === "accessoryRectangular") {
  widget.addAccessoryWidgetBackground = true;
  const header = widget.addText(\`\${item.lang}\${item.sub ? " · " + item.sub : ""}\`);
  header.font = Font.semiboldSystemFont(10);
  header.textOpacity = 0.8;

  const wordTxt = widget.addText(item.word);
  wordTxt.font = Font.boldSystemFont(15);
  wordTxt.minimumScaleFactor = 0.65;
  wordTxt.lineLimit = 1;

  const zhTxt = widget.addText(item.zh);
  zhTxt.font = Font.mediumSystemFont(12);
  zhTxt.textOpacity = 0.9;
  zhTxt.lineLimit = 1;
} else {
  // Home Screen Small / Medium
  widget.backgroundColor = new Color("#1C1C1E");
  widget.setPadding(14, 14, 14, 14);
  const badge = widget.addText(\`\${item.lang}\${item.sub ? " · " + item.sub : ""}\`);
  badge.font = Font.boldSystemFont(11);
  badge.textColor = accentFor(item);

  widget.addSpacer(4);
  const wordTxt = widget.addText(item.word);
  wordTxt.font = Font.boldSystemFont(20);
  wordTxt.textColor = Color.white();
  wordTxt.minimumScaleFactor = 0.7;

  widget.addSpacer(4);
  const zhTxt = widget.addText(item.zh);
  zhTxt.font = Font.mediumSystemFont(14);
  zhTxt.textColor = new Color("#E5E5EA");
  zhTxt.lineLimit = 2;

  if (family === "medium" && item.ex) {
    widget.addSpacer(6);
    const exTxt = widget.addText(item.ex);
    exTxt.font = Font.regularSystemFont(11);
    exTxt.textColor = new Color("#AEAEB2");
    exTxt.lineLimit = 2;
  }
}

if (!config.runsInWidget) {
  await widget.presentAccessoryRectangular();
}
Script.setWidget(widget);
Script.complete();
`;
}

export interface WallpaperOptions {
  theme: 'light' | 'dark';
  languageFilter: Language | 'all';
  width?: number;
  height?: number;
  topHardware?: TopHardwareType;
}

/**
 * Renders a Lock Screen Wallpaper PNG Data URL sized for the detected iPhone resolution
 * (e.g. 750x1334 for SE 3, 1179x2556 for iPhone 15/16, 1320x2868 for Pro Max).
 * Keeps top clock/island safe zone and bottom flashlight/camera safe zone clear.
 */
export function renderLockScreenWallpaper(
  cards: VocabCard[],
  options: WallpaperOptions
): string {
  const width = options.width ?? 750;
  const height = options.height ?? 1334;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const sx = width / 750;
  const isTallModern =
    height / width > 1.9 ||
    options.topHardware === 'notch' ||
    options.topHardware === 'dynamic-island';

  const isDark = options.theme === 'dark';
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  if (isDark) {
    bgGrad.addColorStop(0, '#0B1020');
    bgGrad.addColorStop(0.55, '#131624');
    bgGrad.addColorStop(1, '#1A1124');
  } else {
    bgGrad.addColorStop(0, '#E8F0FF');
    bgGrad.addColorStop(0.5, '#F3F5FB');
    bgGrad.addColorStop(1, '#FCEEF5');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative glow orbs behind cards
  const glow1 = ctx.createRadialGradient(
    width * 0.19,
    height * 0.4,
    20 * sx,
    width * 0.19,
    height * 0.4,
    320 * sx
  );
  glow1.addColorStop(0, isDark ? 'rgba(10,132,255,0.22)' : 'rgba(0,122,255,0.16)');
  glow1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(
    width * 0.83,
    height * 0.72,
    20 * sx,
    width * 0.83,
    height * 0.72,
    340 * sx
  );
  glow2.addColorStop(0, isDark ? 'rgba(255,45,85,0.18)' : 'rgba(255,45,85,0.12)');
  glow2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  const pool = cards.filter(
    (c) => options.languageFilter === 'all' || c.language === options.languageFilter
  );
  const due = pool.filter((c) => isCardDue(c));
  const selected = (due.length > 0 ? due : pool).slice(0, 5);

  const bandTop = isTallModern ? Math.round(height * 0.285) : Math.round(height * 0.309);
  const bandBottom = isTallModern ? Math.round(height * 0.855) : Math.round(height * 0.882);
  const marginX = Math.round(44 * sx);
  const headerY = bandTop - Math.round(24 * sx);

  // Header label just above middle band
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(28,28,30,0.55)';
  ctx.font = `600 ${Math.round(22 * sx)}px -apple-system, BlinkMacSystemFont, "PingFang TC", sans-serif`;
  ctx.fillText('今日鎖屏單字卡 · TRILINGO', Math.round(48 * sx), headerY);

  const gap = Math.round(16 * sx);
  const maxBandH = bandBottom - bandTop;
  const cardH = Math.min(
    Math.round((maxBandH - gap * 4) / 5),
    Math.round(168 * sx)
  );
  const startY = bandTop;

  selected.forEach((card, index) => {
    const y = startY + index * (cardH + gap);
    drawRoundedRect(ctx, marginX, y, width - marginX * 2, cardH, Math.round(26 * sx));
    ctx.fillStyle = isDark ? 'rgba(30, 30, 36, 0.84)' : 'rgba(255, 255, 255, 0.88)';
    ctx.fill();

    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)';
    ctx.lineWidth = Math.max(2, Math.round(2 * sx));
    ctx.stroke();

    const accent =
      card.language === 'fr'
        ? card.gender === 'f'
          ? '#FF2D55'
          : '#0A84FF'
        : card.language === 'ja'
          ? '#FF9500'
          : '#0A84FF';

    // Left accent stripe
    drawRoundedRect(
      ctx,
      marginX + Math.round(16 * sx),
      y + Math.round(cardH * 0.16),
      Math.round(8 * sx),
      cardH - Math.round(cardH * 0.32),
      Math.round(4 * sx)
    );
    ctx.fillStyle = accent;
    ctx.fill();

    // Language + sub pill
    const tagText =
      card.language === 'fr'
        ? `FR · ${card.gender === 'm' ? '陽性 m.' : card.gender === 'f' ? '陰性 f.' : card.pos}`
        : card.language === 'ja'
          ? `JA · ${card.reading ?? ''}`
          : `EN · ${card.phonetic ?? ''}`;

    const textX = marginX + Math.round(42 * sx);
    ctx.fillStyle = accent;
    ctx.font = `bold ${Math.round(21 * sx)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(tagText, textX, y + Math.round(cardH * 0.3), width - marginX * 2 - Math.round(70 * sx));

    // Primary word
    ctx.fillStyle = isDark ? '#FFFFFF' : '#1C1C1E';
    ctx.font = `bold ${Math.round(33 * sx)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(
      getCardPrimaryLine(card),
      textX,
      y + Math.round(cardH * 0.68),
      Math.round(width * 0.47)
    );

    // Meaning on right side
    ctx.fillStyle = isDark ? '#D1D1D6' : '#3A3A3C';
    ctx.font = `600 ${Math.round(24 * sx)}px -apple-system, BlinkMacSystemFont, "PingFang TC", sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(
      card.meaningZh,
      width - marginX - Math.round(24 * sx),
      y + Math.round(cardH * 0.69),
      Math.round(width * 0.36)
    );
    ctx.textAlign = 'left';
  });

  return canvas.toDataURL('image/png');
}
