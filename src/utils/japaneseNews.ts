import type { JapaneseNewsArticle, JapaneseNewsIndex } from '../types/news';

export const REMOTE_NEWS_BASE_URL =
  'https://raw.githubusercontent.com/yoyobreaker/tango/main/public/data/japanese-news';
export const LOCAL_NEWS_BASE_URL = './data/japanese-news';

const SAFE_NEWS_FILE_RE = /^\d{4}-\d{2}-\d{2}\.json$/;
const SAFE_NEWS_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeNewsFileName(fileOrDate: string): string {
  const trimmed = fileOrDate.trim();
  if (SAFE_NEWS_FILE_RE.test(trimmed)) return trimmed;
  if (SAFE_NEWS_DATE_RE.test(trimmed)) return `${trimmed}.json`;
  throw new Error('無效的新聞日期或檔案名稱格式。');
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function validateNewsIndex(raw: unknown): raw is JapaneseNewsIndex {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<JapaneseNewsIndex>;
  return (
    typeof obj.updatedAt === 'string' &&
    Array.isArray(obj.articles) &&
    obj.articles.every(
      (a) =>
        Boolean(a) &&
        typeof a.date === 'string' &&
        typeof a.title === 'string' &&
        typeof a.url === 'string' &&
        typeof a.file === 'string'
    )
  );
}

export function validateNewsArticle(raw: unknown): raw is JapaneseNewsArticle {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<JapaneseNewsArticle>;
  return (
    typeof obj.title === 'string' &&
    Boolean(obj.title.trim()) &&
    typeof obj.url === 'string' &&
    Boolean(obj.url.trim()) &&
    typeof obj.date === 'string' &&
    Boolean(obj.date.trim()) &&
    typeof obj.content_jp === 'string' &&
    Boolean(obj.content_jp.trim()) &&
    typeof obj.content_zh === 'string' &&
    Boolean(obj.content_zh.trim()) &&
    Array.isArray(obj.vocabulary) &&
    Array.isArray(obj.grammar)
  );
}

export async function fetchNewsIndex(): Promise<{
  index: JapaneseNewsIndex;
  source: 'remote' | 'local';
}> {
  const tryLoad = async (baseUrl: string): Promise<JapaneseNewsIndex> => {
    const data = await fetchJsonWithTimeout<unknown>(`${baseUrl}/index.json`);
    if (!validateNewsIndex(data) || data.articles.length === 0) {
      throw new Error('新聞索引格式無效或尚無資料');
    }
    return {
      updatedAt: data.updatedAt,
      articles: [...data.articles].sort((a, b) => b.date.localeCompare(a.date)),
    };
  };

  try {
    const index = await tryLoad(REMOTE_NEWS_BASE_URL);
    return { index, source: 'remote' };
  } catch {
    const index = await tryLoad(LOCAL_NEWS_BASE_URL);
    return { index, source: 'local' };
  }
}

export async function fetchNewsArticle(
  fileOrDate: string,
  preferredSource: 'remote' | 'local' = 'remote'
): Promise<JapaneseNewsArticle> {
  const fileName = normalizeNewsFileName(fileOrDate);
  const sources =
    preferredSource === 'remote'
      ? [REMOTE_NEWS_BASE_URL, LOCAL_NEWS_BASE_URL]
      : [LOCAL_NEWS_BASE_URL, REMOTE_NEWS_BASE_URL];

  let lastError: unknown = null;
  for (const baseUrl of sources) {
    try {
      const data = await fetchJsonWithTimeout<unknown>(`${baseUrl}/${fileName}`);
      if (!validateNewsArticle(data)) {
        throw new Error('新聞內容格式不完整');
      }
      return data;
    } catch (err) {
      lastError = err;
    }
  }

  const msg = lastError instanceof Error ? lastError.message : '無法讀取新聞資料';
  throw new Error(`載入每日新聞失敗（${msg}）`);
}
