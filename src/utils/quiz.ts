import type { ExternalWordItem, Language, VocabCard } from '../types/vocab';
import { formatFrenchDisplayWord } from './speech';
import {
  getCardStatus,
  getCardStrictStage,
  isCardDue,
  isMasteredRecallDue,
} from './srs';

export type QuizMode = 'word-to-zh' | 'zh-to-word' | 'listen';
export type QuizScope = 'strict-due' | 'mixed-recall';

export interface QuizOption {
  id: string;
  primary: string;
  secondary?: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  card: VocabCard;
  wasDue: boolean;
  isMasteredRecall: boolean;
  options: QuizOption[];
}

export interface StageBreakdown {
  stage0: number;
  stage1: number;
  stage2: number;
  stage3: number;
  stage4: number;
  dueTotal: number;
  masteredRecallDue: number;
  masteredTotal: number;
}

export function getStageBreakdown(cards: VocabCard[], now = Date.now()): StageBreakdown {
  const breakdown: StageBreakdown = {
    stage0: 0,
    stage1: 0,
    stage2: 0,
    stage3: 0,
    stage4: 0,
    dueTotal: 0,
    masteredRecallDue: 0,
    masteredTotal: 0,
  };

  for (const card of cards) {
    const stage = getCardStrictStage(card);
    if (stage === 0) breakdown.stage0 += 1;
    else if (stage === 1) breakdown.stage1 += 1;
    else if (stage === 2) breakdown.stage2 += 1;
    else if (stage === 3) breakdown.stage3 += 1;
    else breakdown.stage4 += 1;

    if (isCardDue(card, now)) {
      breakdown.dueTotal += 1;
    }
    if (getCardStatus(card) === 'mastered') {
      breakdown.masteredTotal += 1;
      if (isCardDue(card, now)) {
        breakdown.masteredRecallDue += 1;
      }
    }
  }

  return breakdown;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sortDuePriority(a: VocabCard, b: VocabCard, now: number): number {
  const aMasteredDue = isMasteredRecallDue(a, now) ? 0 : 1;
  const bMasteredDue = isMasteredRecallDue(b, now) ? 0 : 1;
  if (aMasteredDue !== bMasteredDue) return aMasteredDue - bMasteredDue;

  const aReviewed = a.srs.lastReviewedAt !== null ? 0 : 1;
  const bReviewed = b.srs.lastReviewedAt !== null ? 0 : 1;
  if (aReviewed !== bReviewed) return aReviewed - bReviewed;

  if (aReviewed === 0 && a.srs.intervalDays !== b.srs.intervalDays) {
    return a.srs.intervalDays - b.srs.intervalDays;
  }

  if (a.srs.dueAt !== b.srs.dueAt) {
    return a.srs.dueAt - b.srs.dueAt;
  }

  return a.createdAt - b.createdAt;
}

interface ChoiceCandidate {
  id: string;
  word: string;
  meaningZh: string;
  pos: string;
  article?: string;
  reading?: string;
  phonetic?: string;
}

function formatOption(candidate: ChoiceCandidate, language: Language, mode: QuizMode, isCorrect: boolean): QuizOption {
  if (mode === 'word-to-zh') {
    return {
      id: candidate.id,
      primary: candidate.meaningZh,
      secondary: candidate.pos || undefined,
      isCorrect,
    };
  }

  const primary =
    language === 'fr'
      ? formatFrenchDisplayWord({ article: candidate.article, word: candidate.word })
      : candidate.word;
  const secondary =
    language === 'ja'
      ? candidate.reading || undefined
      : language === 'en'
        ? candidate.phonetic || undefined
        : undefined;

  return {
    id: candidate.id,
    primary,
    secondary,
    isCorrect,
  };
}

function buildOptionsForCard(
  target: VocabCard,
  languageCards: VocabCard[],
  language: Language,
  mode: QuizMode,
  pool: ExternalWordItem[]
): QuizOption[] {
  const targetWordKey = target.word.trim().toLowerCase();
  const targetZhKey = target.meaningZh.trim().toLowerCase();

  const seenWords = new Set<string>([targetWordKey]);
  const seenMeanings = new Set<string>([targetZhKey]);
  const distractors: ChoiceCandidate[] = [];

  const cardPool = shuffleArray(languageCards);
  for (const cand of cardPool) {
    if (distractors.length >= 3) break;
    const wk = cand.word.trim().toLowerCase();
    const zk = cand.meaningZh.trim().toLowerCase();
    if (seenWords.has(wk) || seenMeanings.has(zk)) continue;
    seenWords.add(wk);
    seenMeanings.add(zk);
    distractors.push(cand);
  }

  if (distractors.length < 3) {
    const bankPool = shuffleArray(pool.filter((item) => item.language === language));
    for (const item of bankPool) {
      if (distractors.length >= 3) break;
      const wk = item.word.trim().toLowerCase();
      const zk = item.meaningZh.trim().toLowerCase();
      if (seenWords.has(wk) || seenMeanings.has(zk)) continue;
      seenWords.add(wk);
      seenMeanings.add(zk);
      distractors.push(item);
    }
  }

  const options = [
    formatOption(target, language, mode, true),
    ...distractors.slice(0, 3).map((d) => formatOption(d, language, mode, false)),
  ];

  return shuffleArray(options);
}

export function buildQuizQuestions(
  languageCards: VocabCard[],
  language: Language,
  mode: QuizMode,
  scope: QuizScope,
  maxQuestions = 10,
  now = Date.now(),
  forcedCards?: VocabCard[],
  pool: ExternalWordItem[] = []
): QuizQuestion[] {
  if (languageCards.length === 0) return [];

  let selected: VocabCard[] = [];

  if (forcedCards && forcedCards.length > 0) {
    selected = forcedCards.slice(0, maxQuestions);
  } else if (scope === 'strict-due') {
    selected = languageCards
      .filter((c) => isCardDue(c, now))
      .sort((a, b) => sortDuePriority(a, b, now))
      .slice(0, maxQuestions);
  } else {
    const pickedIds = new Set<string>();
    const dueSorted = languageCards
      .filter((c) => isCardDue(c, now))
      .sort((a, b) => sortDuePriority(a, b, now));

    for (const c of dueSorted) {
      if (selected.length >= maxQuestions) break;
      selected.push(c);
      pickedIds.add(c.id);
    }

    // Actively bring back mastered cards for periodic recall spot-checks
    const masteredSpotLimit = Math.min(3, Math.ceil(maxQuestions * 0.3));
    const masteredCandidates = languageCards
      .filter((c) => getCardStatus(c) === 'mastered' && !pickedIds.has(c.id))
      .sort((a, b) => (a.srs.lastReviewedAt ?? 0) - (b.srs.lastReviewedAt ?? 0));

    let spotCount = 0;
    for (const c of masteredCandidates) {
      if (selected.length >= maxQuestions || spotCount >= masteredSpotLimit) break;
      selected.push(c);
      pickedIds.add(c.id);
      spotCount += 1;
    }

    if (selected.length < maxQuestions) {
      const rest = languageCards
        .filter((c) => !pickedIds.has(c.id))
        .sort((a, b) => a.srs.dueAt - b.srs.dueAt);
      for (const c of rest) {
        if (selected.length >= maxQuestions) break;
        selected.push(c);
        pickedIds.add(c.id);
      }
    }
  }

  return selected.map((card) => {
    const wasDue = isCardDue(card, now);
    const isMasteredRecall = getCardStatus(card) === 'mastered';
    return {
      card,
      wasDue,
      isMasteredRecall,
      options: buildOptionsForCard(card, languageCards, language, mode, pool),
    };
  });
}
