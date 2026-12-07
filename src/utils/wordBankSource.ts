import {
  DEFAULT_REMOTE_WORD_BANK_URL,
  LOCAL_FALLBACK_WORD_BANK_URL,
} from '../data/dailyWordBank';
import type { DifficultyLevel, ExternalWordItem, FrenchGender, Language } from '../types/vocab';
import { parseCSVRows } from './importExport';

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

function makeSlug(text: string, fallbackIndex: number): string {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `w${fallbackIndex}`;
}

function normalizeDifficulty(val: unknown): DifficultyLevel | undefined {
  const num = typeof val === 'number' ? val : typeof val === 'string' ? Number(val.trim()) : NaN;
  if (num === 1 || num === 2 || num === 3) return num;
  return undefined;
}

function buildItemFromRaw(
  raw: Record<string, unknown>,
  index: number
): ExternalWordItem | null {
  const language = normalizeLanguage(raw.language);
  const word = typeof raw.word === 'string' ? raw.word.trim() : '';
  const meaningZh = typeof raw.meaningZh === 'string' ? raw.meaningZh.trim() : '';
  if (!language || !word || !meaningZh) return null;

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `ext-${language}-${makeSlug(word, index)}`;

  const cleanOpt = (v: unknown): string | undefined =>
    typeof v === 'string' && v.trim() ? v.trim() : undefined;

  return {
    id,
    language,
    word,
    meaningZh,
    pos: typeof raw.pos === 'string' ? raw.pos.trim() : '',
    example: typeof raw.example === 'string' ? raw.example.trim() : '',
    exampleZh: typeof raw.exampleZh === 'string' ? raw.exampleZh.trim() : '',
    article: cleanOpt(raw.article),
    gender: normalizeGender(raw.gender),
    reading: cleanOpt(raw.reading),
    furigana: cleanOpt(raw.furigana),
    phonetic: cleanOpt(raw.phonetic),
    difficulty: normalizeDifficulty(raw.difficulty),
    topic: cleanOpt(raw.topic),
  };
}

export function parseExternalWordBankText(
  text: string,
  fallbackName = '外部單字庫'
): { name: string; items: ExternalWordItem[]; errors: string[] } {
  const clean = text.replace(/^\uFEFF/, '').trim();
  if (!clean) {
    return { name: fallbackName, items: [], errors: ['單字庫內容為空。'] };
  }

  let rawList: unknown[] = [];
  let resolvedName = fallbackName;
  const errors: string[] = [];

  if (clean.startsWith('{') || clean.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(clean);
    } catch {
      return { name: fallbackName, items: [], errors: ['JSON 格式無效，請檢查語法。'] };
    }

    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as {
        name?: unknown;
        items?: unknown;
        cards?: unknown;
      };
      if (typeof obj.name === 'string' && obj.name.trim()) {
        resolvedName = obj.name.trim();
      }
      if (Array.isArray(obj.items)) {
        rawList = obj.items;
      } else if (Array.isArray(obj.cards)) {
        rawList = obj.cards;
      } else {
        return {
          name: fallbackName,
          items: [],
          errors: ['JSON 必須是陣列或包含 items / cards 欄位。'],
        };
      }
    }
  } else {
    const rows = parseCSVRows(clean);
    if (rows.length < 2) {
      return {
        name: fallbackName,
        items: [],
        errors: ['CSV 至少需包含標題列與一筆單字資料。'],
      };
    }
    const headers = rows[0].map((h) => h.trim());
    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      const record: Record<string, string> = {};
      headers.forEach((h, idx) => {
        record[h] = cells[idx] ?? '';
      });
      rawList.push(record);
    }
  }

  const seenKeys = new Set<string>();
  const items: ExternalWordItem[] = [];

  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      errors.push(`第 ${idx + 1} 筆格式錯誤。`);
      return;
    }
    const item = buildItemFromRaw(entry as Record<string, unknown>, idx + 1);
    if (!item) {
      errors.push(`第 ${idx + 1} 筆缺少必要欄位 (language / word / meaningZh)。`);
      return;
    }
    const key = `${item.language}:${item.word.trim().toLowerCase()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    items.push(item);
  });

  return { name: resolvedName, items, errors };
}

export async function fetchExternalWordBank(
  url: string
): Promise<{ name: string; items: ExternalWordItem[]; usedFallback: boolean }> {
  const trimmed = url.trim();
  if (!trimmed) {
    throw new Error('請輸入有效的單字庫 JSON 或 CSV 網址。');
  }

  const tryFetch = async (targetUrl: string) => {
    const res = await fetch(targetUrl, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    const parsed = parseExternalWordBankText(text);
    if (parsed.items.length === 0) {
      throw new Error(parsed.errors[0] || '外部單字庫沒有可用的單字資料。');
    }
    return parsed;
  };

  try {
    const parsed = await tryFetch(trimmed);
    return { name: parsed.name, items: parsed.items, usedFallback: false };
  } catch (err) {
    if (trimmed === DEFAULT_REMOTE_WORD_BANK_URL) {
      try {
        const fallback = await tryFetch(LOCAL_FALLBACK_WORD_BANK_URL);
        return { name: fallback.name, items: fallback.items, usedFallback: true };
      } catch {
        // Fall through to throw primary error
      }
    }
    const msg = err instanceof Error ? err.message : '網路連線失敗';
    throw new Error(`無法載入外部單字庫（${msg}）`);
  }
}

export function mergeWordBankPools(
  existing: ExternalWordItem[],
  incoming: ExternalWordItem[],
  mode: 'replace' | 'merge'
): ExternalWordItem[] {
  if (mode === 'replace') return incoming;
  const map = new Map<string, ExternalWordItem>();
  for (const item of existing) {
    map.set(`${item.language}:${item.word.trim().toLowerCase()}`, item);
  }
  for (const item of incoming) {
    map.set(`${item.language}:${item.word.trim().toLowerCase()}`, item);
  }
  return [...map.values()];
}
