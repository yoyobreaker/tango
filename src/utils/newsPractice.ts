import type {
  JapaneseNewsArticle,
  JapaneseNewsIndexEntry,
  NewsReviewProgress,
  NewsVocabOption,
  NewsVocabQuestion,
  NewsVocabQuizMode,
  NewsVocabularyItem,
  ShadowingSentence,
} from '../types/news';
import { splitParagraphs, stripRubyMarkup } from './rubyParser';
import { DAY_MS } from './srs';

export const NEWS_REVIEW_LADDER = [1, 3, 7, 14, 21] as const;

/**
 * Estimates spoken Japanese news duration (in ms) from plain text length & speech rate
 * as a fallback when actual audio duration measurement is unavailable.
 */
export function estimateSentenceAudioMs(plainText: string, rate = 1.0): number {
  const cleaned = plainText.replace(/\s+/g, '');
  const charCount = cleaned.length;
  const safeRate = Math.max(0.5, rate || 1.0);
  const estimated = Math.round((charCount * 165) / safeRate);
  return Math.min(20000, Math.max(1200, estimated));
}

/**
 * Computes dynamic per-sentence Shadowing pause duration (audio duration + fixed buffer).
 */
export function computeShadowingPauseMs(
  plainText: string,
  rate: number,
  bufferMs: number,
  measuredAudioMs?: number
): number {
  const hasValidMeasured =
    typeof measuredAudioMs === 'number' &&
    Number.isFinite(measuredAudioMs) &&
    measuredAudioMs >= 500 &&
    measuredAudioMs <= 25000;
  const baseAudioMs = hasValidMeasured
    ? measuredAudioMs
    : estimateSentenceAudioMs(plainText, rate);
  return Math.min(28000, Math.max(1500, Math.round(baseAudioMs + Math.max(0, bufferMs))));
}

const CLOSING_PUNCT_FOLLOWERS = new Set(['」', '』', '）', '”', '’', ')']);

/**
 * Splits a single Japanese paragraph containing `<ruby>...</ruby>` annotations into sentences
 * without ever breaking inside `<ruby>...</ruby>` tags, and keeps closing quotes attached.
 */
function splitRubyParagraphIntoSentences(paragraph: string): string[] {
  const results: string[] = [];
  let buf = '';
  let inRuby = false;
  let i = 0;

  while (i < paragraph.length) {
    if (paragraph.startsWith('<ruby', i)) {
      const closeBracket = paragraph.indexOf('>', i);
      if (closeBracket !== -1) {
        buf += paragraph.slice(i, closeBracket + 1);
        inRuby = true;
        i = closeBracket + 1;
        continue;
      }
    }

    if (paragraph.startsWith('</ruby>', i)) {
      buf += '</ruby>';
      inRuby = false;
      i += 7;
      continue;
    }

    const ch = paragraph[i];
    buf += ch;
    i += 1;

    if (!inRuby && (ch === '。' || ch === '！' || ch === '？')) {
      while (i < paragraph.length && CLOSING_PUNCT_FOLLOWERS.has(paragraph[i])) {
        buf += paragraph[i];
        i += 1;
      }
      const trimmed = buf.trim();
      if (trimmed) results.push(trimmed);
      buf = '';
    }
  }

  const tail = buf.trim();
  if (tail) results.push(tail);
  return results;
}

export function splitNewsSentences(
  contentJp: string,
  contentZh: string
): ShadowingSentence[] {
  const jpParagraphs = splitParagraphs(contentJp);
  const zhParagraphs = splitParagraphs(contentZh);
  const sentences: ShadowingSentence[] = [];

  jpParagraphs.forEach((para, paragraphIndex) => {
    const zhParagraph = zhParagraphs[paragraphIndex] ?? '';
    const parts = splitRubyParagraphIntoSentences(para);
    for (const rubyText of parts) {
      const plainText = stripRubyMarkup(rubyText).trim();
      if (!plainText) continue;
      sentences.push({
        index: sentences.length,
        rubyText,
        plainText,
        zhParagraph,
        paragraphIndex,
      });
    }
  });

  return sentences;
}

export function makeClozeSentence(sentence: string, word: string): string {
  const cleanSentence = sentence.trim();
  const cleanWord = word.trim();
  if (cleanWord && cleanSentence.includes(cleanWord)) {
    return cleanSentence.replace(cleanWord, '［　　　］');
  }
  return `${cleanSentence}（請選出最適合的詞彙）`;
}

function shuffleArray<T>(arr: T[], seed?: number): T[] {
  const copy = [...arr];
  let s = seed ?? Date.now();
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor((seed !== undefined ? nextRand() : Math.random()) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const FALLBACK_DISTRACTORS: NewsVocabularyItem[] = [
  { word: '対策', reading: 'たいさく', pos: '名詞', meaning_zh: '對策、因應措施', context_sentence: '' },
  { word: '影響', reading: 'えいきょう', pos: '名詞', meaning_zh: '影響', context_sentence: '' },
  { word: '方針', reading: 'ほうしん', pos: '名詞', meaning_zh: '方針、政策方向', context_sentence: '' },
  { word: '背景', reading: 'はいけい', pos: '名詞', meaning_zh: '背景、原因', context_sentence: '' },
  { word: '課題', reading: 'かだい', pos: '名詞', meaning_zh: '課題、待解決的問題', context_sentence: '' },
];

export function buildNewsVocabQuiz(
  article: JapaneseNewsArticle,
  mode: NewsVocabQuizMode,
  extraPool: NewsVocabularyItem[] = [],
  seed?: number
): NewsVocabQuestion[] {
  const vocab = article.vocabulary ?? [];
  if (vocab.length === 0) return [];

  const targetOrder = shuffleArray(vocab, seed);
  const fullPool: NewsVocabularyItem[] = [...vocab];
  for (const candidate of [...extraPool, ...FALLBACK_DISTRACTORS]) {
    if (!fullPool.some((v) => v.word === candidate.word)) {
      fullPool.push(candidate);
    }
  }

  return targetOrder.map((item, qIdx) => {
    const distractorCandidates = shuffleArray(
      fullPool.filter(
        (c) =>
          c.word.trim().toLowerCase() !== item.word.trim().toLowerCase() &&
          c.meaning_zh.trim() !== item.meaning_zh.trim()
      ),
      seed !== undefined ? seed + qIdx + 17 : undefined
    ).slice(0, 3);

    const buildOption = (candidate: NewsVocabularyItem, isCorrect: boolean, idx: number): NewsVocabOption => {
      if (mode === 'cloze') {
        return {
          id: `${qIdx}-opt-${idx}-${candidate.word}`,
          label: candidate.word,
          subLabel: candidate.reading,
          isCorrect,
        };
      }
      if (mode === 'word-to-zh') {
        return {
          id: `${qIdx}-opt-${idx}-${candidate.word}`,
          label: candidate.meaning_zh,
          subLabel: candidate.pos,
          isCorrect,
        };
      }
      return {
        id: `${qIdx}-opt-${idx}-${candidate.word}`,
        label: candidate.word,
        subLabel: candidate.meaning_zh,
        isCorrect,
      };
    };

    const options = shuffleArray(
      [
        buildOption(item, true, 0),
        ...distractorCandidates.map((d, dIdx) => buildOption(d, false, dIdx + 1)),
      ],
      seed !== undefined ? seed + qIdx + 99 : undefined
    );

    if (mode === 'cloze') {
      return {
        item,
        mode,
        promptPrimary: makeClozeSentence(item.context_sentence, item.word),
        promptSecondary: item.meaning_zh,
        options,
      };
    }

    if (mode === 'word-to-zh') {
      return {
        item,
        mode,
        promptPrimary: item.word,
        promptSecondary: `${item.reading} · ${item.pos}`,
        options,
      };
    }

    return {
      item,
      mode,
      promptPrimary: '請聆聽日文發音，選出對應的新聞單字',
      promptSecondary: `${item.pos} · 點擊下方喇叭可重聽`,
      options,
    };
  });
}

function getStageFromInterval(intervalDays: number): 0 | 1 | 2 | 3 | 4 {
  if (intervalDays <= 0) return 0;
  if (intervalDays <= 1) return 1;
  if (intervalDays <= 3) return 2;
  if (intervalDays <= 7) return 3;
  return 4;
}

export function createInitialNewsReview(
  date: string,
  titlePlain: string,
  category?: string
): NewsReviewProgress {
  return {
    date,
    titlePlain,
    category,
    shadowingPasses: 0,
    vocabPracticeRuns: 0,
    bestVocabAccuracy: 0,
    masteredSentences: [],
    stage: 0,
    intervalDays: 0,
    dueAt: 0,
    lastPracticedAt: null,
  };
}

export function computeNextNewsReview(
  prev: NewsReviewProgress | undefined | null,
  meta: { date: string; titlePlain: string; category?: string },
  outcome: 'pass' | 'again',
  extras?: {
    shadowingCompleted?: boolean;
    vocabAccuracy?: number;
    masteredSentences?: number[];
  },
  now = Date.now()
): NewsReviewProgress {
  const base = prev ?? createInitialNewsReview(meta.date, meta.titlePlain, meta.category);

  let nextInterval: number;
  if (outcome === 'again') {
    nextInterval = 1;
  } else {
    const current = base.intervalDays;
    if (current < 1) nextInterval = 1;
    else if (current < 3) nextInterval = 3;
    else if (current < 7) nextInterval = 7;
    else if (current < 14) nextInterval = 14;
    else nextInterval = 21;
  }

  const nextMastered = extras?.masteredSentences
    ? Array.from(new Set(extras.masteredSentences)).sort((a, b) => a - b)
    : base.masteredSentences;

  return {
    date: meta.date,
    titlePlain: meta.titlePlain || base.titlePlain,
    category: meta.category ?? base.category,
    shadowingPasses: base.shadowingPasses + (extras?.shadowingCompleted ? 1 : 0),
    vocabPracticeRuns:
      base.vocabPracticeRuns + (typeof extras?.vocabAccuracy === 'number' ? 1 : 0),
    bestVocabAccuracy:
      typeof extras?.vocabAccuracy === 'number'
        ? Math.max(base.bestVocabAccuracy, Math.round(extras.vocabAccuracy))
        : base.bestVocabAccuracy,
    masteredSentences: nextMastered,
    stage: getStageFromInterval(nextInterval),
    intervalDays: nextInterval,
    dueAt: now + nextInterval * DAY_MS,
    lastPracticedAt: now,
  };
}

export function getNewsReviewStatus(
  entryDate: string,
  reviews: Record<string, NewsReviewProgress>,
  now = Date.now()
): {
  status: 'new' | 'due' | 'scheduled' | 'mastered';
  label: string;
  nextDays: number | null;
  progress: NewsReviewProgress | null;
} {
  const progress = reviews[entryDate] ?? null;
  if (!progress || progress.lastPracticedAt === null || progress.intervalDays <= 0) {
    return { status: 'new', label: '尚未練習', nextDays: null, progress };
  }

  if (progress.dueAt <= now) {
    return { status: 'due', label: '今日待複習', nextDays: 0, progress };
  }

  const daysLeft = Math.max(1, Math.ceil((progress.dueAt - now) / DAY_MS));
  if (progress.intervalDays >= 7) {
    return {
      status: 'mastered',
      label: `已熟記 · ${daysLeft}天後回訪`,
      nextDays: daysLeft,
      progress,
    };
  }

  return {
    status: 'scheduled',
    label: `${progress.intervalDays}天階 · ${daysLeft}天後複習`,
    nextDays: daysLeft,
    progress,
  };
}

export function getDueNewsEntries(
  entries: JapaneseNewsIndexEntry[],
  reviews: Record<string, NewsReviewProgress>,
  now = Date.now()
): JapaneseNewsIndexEntry[] {
  return entries
    .filter((entry) => {
      const p = reviews[entry.date];
      return Boolean(p && p.lastPracticedAt !== null && p.dueAt <= now);
    })
    .sort((a, b) => (reviews[a.date]?.dueAt ?? 0) - (reviews[b.date]?.dueAt ?? 0));
}
