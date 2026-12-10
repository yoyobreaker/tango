import { createInitialSRS } from '../data/seedData';
import type {
  FrenchArticleIndex,
  FrenchArticleVocabItem,
  FrenchTopicArticle,
} from '../types/frenchArticle';
import type { VocabCard } from '../types/vocab';

export const REMOTE_FR_ARTICLES_BASE_URL =
  'https://raw.githubusercontent.com/yoyobreaker/tango/main/public/data/french-articles';
export const LOCAL_FR_ARTICLES_BASE_URL = './data/french-articles';

const SAFE_ARTICLE_FILE_RE = /^\d{4}-\d{2}-\d{2}\.json$/;
const SAFE_ARTICLE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeArticleFileName(fileOrDate: string): string {
  const trimmed = fileOrDate.trim();
  if (SAFE_ARTICLE_FILE_RE.test(trimmed)) return trimmed;
  if (SAFE_ARTICLE_DATE_RE.test(trimmed)) return `${trimmed}.json`;
  throw new Error('無效的文章日期或檔案名稱格式。');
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

export function validateFrenchArticleIndex(raw: unknown): raw is FrenchArticleIndex {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<FrenchArticleIndex>;
  return (
    typeof obj.updatedAt === 'string' &&
    Array.isArray(obj.articles) &&
    obj.articles.every(
      (a) =>
        Boolean(a) &&
        typeof a.date === 'string' &&
        typeof a.topic === 'string' &&
        typeof a.title_fr === 'string' &&
        typeof a.file === 'string'
    )
  );
}

export function validateFrenchArticle(raw: unknown): raw is FrenchTopicArticle {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<FrenchTopicArticle>;
  return (
    typeof obj.date === 'string' &&
    Boolean(obj.date.trim()) &&
    typeof obj.topic === 'string' &&
    Boolean(obj.topic.trim()) &&
    typeof obj.title_fr === 'string' &&
    Boolean(obj.title_fr.trim()) &&
    typeof obj.title_zh === 'string' &&
    Boolean(obj.title_zh.trim()) &&
    typeof obj.content_fr === 'string' &&
    Boolean(obj.content_fr.trim()) &&
    typeof obj.content_zh === 'string' &&
    Boolean(obj.content_zh.trim()) &&
    Array.isArray(obj.vocabulary) &&
    Array.isArray(obj.grammar)
  );
}

export async function fetchFrenchArticleIndex(): Promise<{
  index: FrenchArticleIndex;
  source: 'remote' | 'local';
}> {
  const tryLoad = async (baseUrl: string): Promise<FrenchArticleIndex> => {
    const data = await fetchJsonWithTimeout<unknown>(`${baseUrl}/index.json`);
    if (!validateFrenchArticleIndex(data) || data.articles.length === 0) {
      throw new Error('法文議題索引格式無效或尚無資料');
    }
    return {
      updatedAt: data.updatedAt,
      articles: [...data.articles].sort((a, b) => b.date.localeCompare(a.date)),
    };
  };

  try {
    const index = await tryLoad(REMOTE_FR_ARTICLES_BASE_URL);
    return { index, source: 'remote' };
  } catch {
    const index = await tryLoad(LOCAL_FR_ARTICLES_BASE_URL);
    return { index, source: 'local' };
  }
}

export async function fetchFrenchArticle(
  fileOrDate: string,
  preferredSource: 'remote' | 'local' = 'remote'
): Promise<FrenchTopicArticle> {
  const fileName = normalizeArticleFileName(fileOrDate);
  const sources =
    preferredSource === 'remote'
      ? [REMOTE_FR_ARTICLES_BASE_URL, LOCAL_FR_ARTICLES_BASE_URL]
      : [LOCAL_FR_ARTICLES_BASE_URL, REMOTE_FR_ARTICLES_BASE_URL];

  let lastError: unknown = null;
  for (const baseUrl of sources) {
    try {
      const data = await fetchJsonWithTimeout<unknown>(`${baseUrl}/${fileName}`);
      if (!validateFrenchArticle(data)) {
        throw new Error('法文議題文章格式不完整');
      }
      return data;
    } catch (err) {
      lastError = err;
    }
  }

  const msg = lastError instanceof Error ? lastError.message : '無法讀取法文議題文章';
  throw new Error(`載入法文議題文章失敗（${msg}）`);
}

export function frenchArticleVocabToCard(
  item: FrenchArticleVocabItem,
  article: Pick<FrenchTopicArticle, 'date' | 'topic'>,
  now = Date.now(),
  idx = 0
): VocabCard {
  return {
    id: `fr-art-${article.date}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    language: 'fr',
    word: item.word.trim(),
    article: item.article?.trim() || undefined,
    gender: item.gender ?? 'none',
    pos: item.pos.trim(),
    phonetic: item.phonetic?.trim() || undefined,
    meaningZh: item.meaning_zh.trim(),
    example: item.context_sentence.trim(),
    exampleZh: item.context_sentence_zh.trim(),
    topic: article.topic.trim(),
    difficulty: 1,
    srs: createInitialSRS(now),
    createdAt: now,
    updatedAt: now,
  };
}
