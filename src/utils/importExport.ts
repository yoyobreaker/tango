import { createInitialSRS } from '../data/seedData';
import type { FrenchGender, Language, VocabCard } from '../types/vocab';

const CSV_HEADERS = [
  'language',
  'word',
  'meaningZh',
  'pos',
  'article',
  'gender',
  'reading',
  'furigana',
  'phonetic',
  'example',
  'exampleZh',
] as const;

function normalizeLanguage(val: unknown): Language | null {
  if (typeof val !== 'string') return null;
  const low = val.trim().toLowerCase();
  if (low === 'en' || low === 'ja' || low === 'fr') return low;
  return null;
}

function normalizeGender(val: unknown): FrenchGender | undefined {
  if (typeof val !== 'string') return undefined;
  const low = val.trim().toLowerCase();
  if (low === 'm' || low === 'f' || low === 'none') return low;
  return undefined;
}

export function buildCardFromPartial(
  raw: Record<string, unknown>,
  now = Date.now()
): VocabCard | null {
  const language = normalizeLanguage(raw.language);
  const word = typeof raw.word === 'string' ? raw.word.trim() : '';
  const meaningZh = typeof raw.meaningZh === 'string' ? raw.meaningZh.trim() : '';
  if (!language || !word || !meaningZh) return null;

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `${language}-${now}-${Math.random().toString(36).slice(2, 8)}`;

  const srsRaw =
    raw.srs && typeof raw.srs === 'object'
      ? (raw.srs as Partial<VocabCard['srs']>)
      : null;

  const srs = srsRaw
    ? {
        repetitions: Number(srsRaw.repetitions ?? 0) || 0,
        intervalDays: Number(srsRaw.intervalDays ?? 0) || 0,
        easeFactor: Number(srsRaw.easeFactor ?? 2.5) || 2.5,
        dueAt: Number(srsRaw.dueAt ?? 0) || 0,
        lastReviewedAt:
          srsRaw.lastReviewedAt === null || srsRaw.lastReviewedAt === undefined
            ? null
            : Number(srsRaw.lastReviewedAt),
        lapses: Number(srsRaw.lapses ?? 0) || 0,
      }
    : createInitialSRS(0);

  return {
    id,
    language,
    word,
    meaningZh,
    pos: typeof raw.pos === 'string' ? raw.pos.trim() : '',
    example: typeof raw.example === 'string' ? raw.example.trim() : '',
    exampleZh: typeof raw.exampleZh === 'string' ? raw.exampleZh.trim() : '',
    article: typeof raw.article === 'string' && raw.article.trim() ? raw.article.trim() : undefined,
    gender: normalizeGender(raw.gender),
    reading: typeof raw.reading === 'string' && raw.reading.trim() ? raw.reading.trim() : undefined,
    furigana:
      typeof raw.furigana === 'string' && raw.furigana.trim() ? raw.furigana.trim() : undefined,
    phonetic:
      typeof raw.phonetic === 'string' && raw.phonetic.trim() ? raw.phonetic.trim() : undefined,
    srs,
    createdAt: Number(raw.createdAt ?? now) || now,
    updatedAt: Number(raw.updatedAt ?? now) || now,
  };
}

export function exportCardsToJSON(cards: VocabCard[]): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'trilingo-se3-pwa',
      count: cards.length,
      cards,
    },
    null,
    2
  );
}

export function parseJSONImport(text: string): { cards: VocabCard[]; errors: string[] } {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { cards: [], errors: ['JSON 格式無效，請檢查語法。'] };
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { cards?: unknown }).cards)
      ? (parsed as { cards: unknown[] }).cards
      : null;

  if (!list) {
    return { cards: [], errors: ['JSON 必須是單字陣列或包含 cards 欄位的備份物件。'] };
  }

  const cards: VocabCard[] = [];
  const now = Date.now();
  list.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      errors.push(`第 ${idx + 1} 筆資料格式錯誤。`);
      return;
    }
    const card = buildCardFromPartial(item as Record<string, unknown>, now + idx);
    if (!card) {
      errors.push(`第 ${idx + 1} 筆缺少必要欄位 (language / word / meaningZh)。`);
      return;
    }
    cards.push(card);
  });

  return { cards, errors };
}

function escapeCSVField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportCardsToCSV(cards: VocabCard[]): string {
  const rows = [CSV_HEADERS.join(',')];
  for (const card of cards) {
    const values = [
      card.language,
      card.word,
      card.meaningZh,
      card.pos,
      card.article ?? '',
      card.gender ?? '',
      card.reading ?? '',
      card.furigana ?? '',
      card.phonetic ?? '',
      card.example,
      card.exampleZh,
    ];
    rows.push(values.map((v) => escapeCSVField(String(v))).join(','));
  }
  return `\uFEFF${rows.join('\r\n')}`;
}

export function getCSVTemplate(): string {
  const sampleRows = [
    CSV_HEADERS.join(','),
    'fr,café,咖啡；咖啡館,n.m.,le,m,,,,"Je bois un café le matin.",我早上喝一杯咖啡。',
    'ja,天気,天氣,名詞,,,てんき,天[てん]気[き],,今日はいい天気ですね。,今天天氣真好呢。',
    'en,average,平均數；平均值；普通的,n. / adj.,,,,,/ˈæv.ər.ɪdʒ/,The average score on the math quiz was eighty-two.,這次數學小考的平均分數是八十二分。',
  ];
  return `\uFEFF${sampleRows.join('\r\n')}`;
}

export function parseCSVRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function parseCSVImport(text: string): { cards: VocabCard[]; errors: string[] } {
  const rows = parseCSVRows(text);
  if (rows.length < 2) {
    return { cards: [], errors: ['CSV 內容至少需包含標題列與一筆單字資料。'] };
  }

  const headers = rows[0].map((h) => h.trim());
  const errors: string[] = [];
  const cards: VocabCard[] = [];
  const now = Date.now();

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = cells[idx] ?? '';
    });

    const card = buildCardFromPartial(record, now + r);
    if (!card) {
      errors.push(`第 ${r + 1} 列缺少或無效的 language / word / meaningZh。`);
      continue;
    }
    cards.push(card);
  }

  return { cards, errors };
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
