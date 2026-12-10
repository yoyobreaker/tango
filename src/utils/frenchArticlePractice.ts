import type {
  FrenchArticleIndexEntry,
  FrenchArticleReviewProgress,
  FrenchArticleVocabItem,
  FrenchTopicArticle,
  FrenchVocabOption,
  FrenchVocabQuestion,
  FrenchVocabQuizMode,
} from '../types/frenchArticle';
import { formatFrenchDisplayWord } from './speech';
import { DAY_MS } from './srs';

export const FRENCH_ARTICLE_REVIEW_LADDER = [1, 3, 7, 14, 21] as const;

export type ParagraphSegment =
  | { type: 'text'; text: string }
  | { type: 'vocab'; text: string; vocabIndex: number };

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getCandidateForms(item: FrenchArticleVocabItem): string[] {
  const forms = new Set<string>();
  if (Array.isArray(item.surface_forms)) {
    for (const f of item.surface_forms) {
      const trimmed = f?.trim();
      if (trimmed) forms.add(trimmed);
    }
  }
  const base = item.word.trim();
  if (base) forms.add(base);
  return [...forms].sort((a, b) => b.length - a.length);
}

/**
 * Builds a Unicode-safe French word-boundary RegExp (avoids `\b` pitfalls on accented letters).
 */
export function buildFrenchWordRegex(term: string, globalFlag = false): RegExp {
  const escaped = escapeRegExp(term.trim());
  const flags = globalFlag ? 'giu' : 'iu';
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, flags);
}

export function segmentParagraphWithVocab(
  paragraph: string,
  vocabulary: FrenchArticleVocabItem[]
): ParagraphSegment[] {
  if (!paragraph || vocabulary.length === 0) {
    return paragraph ? [{ type: 'text', text: paragraph }] : [];
  }

  const patterns: Array<{ form: string; vocabIndex: number }> = [];
  vocabulary.forEach((item, vocabIndex) => {
    for (const form of getCandidateForms(item)) {
      patterns.push({ form, vocabIndex });
    }
  });
  patterns.sort((a, b) => b.form.length - a.form.length);

  interface MatchSpan {
    start: number;
    end: number;
    text: string;
    vocabIndex: number;
  }

  const candidates: MatchSpan[] = [];
  for (const { form, vocabIndex } of patterns) {
    const regex = buildFrenchWordRegex(form, true);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(paragraph)) !== null) {
      candidates.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        vocabIndex,
      });
      if (match[0].length === 0) break;
    }
  }

  // Prefer earlier start, then longer match, and skip overlaps
  candidates.sort((a, b) => a.start - b.start || b.end - a.end);

  const chosen: MatchSpan[] = [];
  let cursor = 0;
  for (const span of candidates) {
    if (span.start < cursor) continue;
    chosen.push(span);
    cursor = span.end;
  }

  if (chosen.length === 0) {
    return [{ type: 'text', text: paragraph }];
  }

  const segments: ParagraphSegment[] = [];
  let pos = 0;
  for (const span of chosen) {
    if (span.start > pos) {
      segments.push({ type: 'text', text: paragraph.slice(pos, span.start) });
    }
    segments.push({ type: 'vocab', text: span.text, vocabIndex: span.vocabIndex });
    pos = span.end;
  }
  if (pos < paragraph.length) {
    segments.push({ type: 'text', text: paragraph.slice(pos) });
  }
  return segments;
}

export function makeFrenchClozeSentence(
  sentence: string,
  item: FrenchArticleVocabItem
): string {
  const cleanSentence = sentence.trim();
  const forms = getCandidateForms(item);
  for (const form of forms) {
    const regex = buildFrenchWordRegex(form, false);
    if (regex.test(cleanSentence)) {
      return cleanSentence.replace(regex, '［　　　］');
    }
  }
  return `${cleanSentence}（請選出最適合的法文詞彙）`;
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

const FALLBACK_FR_DISTRACTORS: FrenchArticleVocabItem[] = [
  {
    word: 'quartier',
    article: 'le',
    gender: 'm',
    pos: 'n.m.',
    phonetic: '/kaʁ.tje/',
    meaning_zh: '街區；社區',
    context_sentence: '',
    context_sentence_zh: '',
  },
  {
    word: 'temps',
    article: 'le',
    gender: 'm',
    pos: 'n.m.',
    phonetic: '/tɑ̃/',
    meaning_zh: '時間；天氣',
    context_sentence: '',
    context_sentence_zh: '',
  },
  {
    word: 'santé',
    article: 'la',
    gender: 'f',
    pos: 'n.f.',
    phonetic: '/sɑ̃.te/',
    meaning_zh: '健康',
    context_sentence: '',
    context_sentence_zh: '',
  },
  {
    word: 'partager',
    gender: 'none',
    pos: 'v.tr.',
    phonetic: '/paʁ.ta.ʒe/',
    meaning_zh: '分享、分擔',
    context_sentence: '',
    context_sentence_zh: '',
  },
  {
    word: 'journée',
    article: 'la',
    gender: 'f',
    pos: 'n.f.',
    phonetic: '/ʒuʁ.ne/',
    meaning_zh: '一天、整日',
    context_sentence: '',
    context_sentence_zh: '',
  },
];

export function buildFrenchVocabQuiz(
  article: FrenchTopicArticle,
  mode: FrenchVocabQuizMode,
  extraPool: FrenchArticleVocabItem[] = [],
  seed?: number
): FrenchVocabQuestion[] {
  const vocab = article.vocabulary ?? [];
  if (vocab.length === 0) return [];

  const targetOrder = shuffleArray(vocab, seed);
  const fullPool: FrenchArticleVocabItem[] = [...vocab];
  for (const candidate of [...extraPool, ...FALLBACK_FR_DISTRACTORS]) {
    if (!fullPool.some((v) => v.word.toLowerCase() === candidate.word.toLowerCase())) {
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

    const buildOption = (
      candidate: FrenchArticleVocabItem,
      isCorrect: boolean,
      idx: number
    ): FrenchVocabOption => {
      const displayWord = formatFrenchDisplayWord(candidate);
      if (mode === 'cloze') {
        return {
          id: `${qIdx}-opt-${idx}-${candidate.word}`,
          label: displayWord,
          subLabel: candidate.pos,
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
        label: displayWord,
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
        promptPrimary: makeFrenchClozeSentence(item.context_sentence, item),
        promptSecondary: item.meaning_zh,
        options,
      };
    }

    if (mode === 'word-to-zh') {
      return {
        item,
        mode,
        promptPrimary: formatFrenchDisplayWord(item),
        promptSecondary: [item.phonetic, item.pos].filter(Boolean).join(' · '),
        options,
      };
    }

    return {
      item,
      mode,
      promptPrimary: '請聆聽法文發音，選出對應的議題單字',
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

export function createInitialFrenchArticleReview(
  date: string,
  topic: string,
  titleFr: string
): FrenchArticleReviewProgress {
  return {
    date,
    topic,
    titleFr,
    vocabPracticeRuns: 0,
    bestVocabAccuracy: 0,
    stage: 0,
    intervalDays: 0,
    dueAt: 0,
    lastPracticedAt: null,
  };
}

export function computeNextFrenchArticleReview(
  prev: FrenchArticleReviewProgress | undefined | null,
  meta: { date: string; topic: string; titleFr: string },
  outcome: 'pass' | 'again',
  extras?: {
    vocabAccuracy?: number;
  },
  now = Date.now()
): FrenchArticleReviewProgress {
  const base =
    prev ?? createInitialFrenchArticleReview(meta.date, meta.topic, meta.titleFr);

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

  return {
    date: meta.date,
    topic: meta.topic || base.topic,
    titleFr: meta.titleFr || base.titleFr,
    vocabPracticeRuns:
      base.vocabPracticeRuns + (typeof extras?.vocabAccuracy === 'number' ? 1 : 0),
    bestVocabAccuracy:
      typeof extras?.vocabAccuracy === 'number'
        ? Math.max(base.bestVocabAccuracy, Math.round(extras.vocabAccuracy))
        : base.bestVocabAccuracy,
    stage: getStageFromInterval(nextInterval),
    intervalDays: nextInterval,
    dueAt: now + nextInterval * DAY_MS,
    lastPracticedAt: now,
  };
}

export function getFrenchArticleReviewStatus(
  entryDate: string,
  reviews: Record<string, FrenchArticleReviewProgress>,
  now = Date.now()
): {
  status: 'new' | 'due' | 'scheduled' | 'mastered';
  label: string;
  nextDays: number | null;
  progress: FrenchArticleReviewProgress | null;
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

export function getDueFrenchArticleEntries(
  entries: FrenchArticleIndexEntry[],
  reviews: Record<string, FrenchArticleReviewProgress>,
  now = Date.now()
): FrenchArticleIndexEntry[] {
  return entries
    .filter((entry) => {
      const p = reviews[entry.date];
      return Boolean(p && p.lastPracticedAt !== null && p.dueAt <= now);
    })
    .sort((a, b) => (reviews[a.date]?.dueAt ?? 0) - (reviews[b.date]?.dueAt ?? 0));
}
