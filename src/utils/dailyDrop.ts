import { createInitialSRS } from '../data/seedData';
import type {
  AdaptiveMode,
  DifficultyLevel,
  ExternalWordItem,
  Language,
  RecentAnswerRecord,
  VocabCard,
} from '../types/vocab';

const LANGUAGES: Language[] = ['fr', 'ja', 'en'];

export interface AdaptiveProfile {
  mode: AdaptiveMode;
  labelZh: string;
  descriptionZh: string;
  sampleCount: number;
  recentAccuracy: number; // 0..1
  difficultyWeights: Record<DifficultyLevel, number>;
}

function makeWordKey(language: Language, word: string): string {
  return `${language}:${word.trim().toLowerCase()}`;
}

export function computeAdaptiveProfile(outcomes: RecentAnswerRecord[] = []): AdaptiveProfile {
  const window = outcomes.slice(-20);
  const sampleCount = window.length;
  const recentAccuracy =
    sampleCount > 0
      ? window.reduce((sum, item) => sum + item.score, 0) / sampleCount
      : 0.75;

  if (sampleCount >= 5 && recentAccuracy >= 0.8) {
    return {
      mode: 'expand',
      labelZh: '廣度拓展',
      descriptionZh: '近期表現穩定，優先跨主題拓展進階廣度字',
      sampleCount,
      recentAccuracy,
      difficultyWeights: { 1: 0.15, 2: 0.4, 3: 0.45 },
    };
  }

  if (sampleCount >= 5 && recentAccuracy < 0.6) {
    return {
      mode: 'consolidate',
      labelZh: '基礎鞏固',
      descriptionZh: '近期答錯偏多，自動調降難度並補強核心高頻字',
      sampleCount,
      recentAccuracy,
      difficultyWeights: { 1: 0.65, 2: 0.3, 3: 0.05 },
    };
  }

  return {
    mode: 'balanced',
    labelZh: '均衡擴充',
    descriptionZh: '穩步累積高頻詞彙並分散不同生活主題',
    sampleCount,
    recentAccuracy,
    difficultyWeights: { 1: 0.3, 2: 0.45, 3: 0.25 },
  };
}

export function getTopicCoverageStats(
  cards: VocabCard[],
  pool: ExternalWordItem[],
  language: Language
): { coveredTopics: number; totalTopics: number } {
  const poolTopics = new Set<string>();
  for (const item of pool) {
    if (item.language === language && item.topic?.trim()) {
      poolTopics.add(item.topic.trim());
    }
  }
  if (poolTopics.size === 0) {
    return { coveredTopics: 0, totalTopics: 0 };
  }
  const covered = new Set<string>();
  for (const card of cards) {
    if (card.language === language && card.topic?.trim() && poolTopics.has(card.topic.trim())) {
      covered.add(card.topic.trim());
    }
  }
  return { coveredTopics: covered.size, totalTopics: poolTopics.size };
}

export function getBankTotalsByLang(pool: ExternalWordItem[]): Record<Language, number> {
  const totals: Record<Language, number> = { en: 0, ja: 0, fr: 0 };
  for (const item of pool) {
    totals[item.language] += 1;
  }
  return totals;
}

export function getRemainingBankItems(
  cards: VocabCard[],
  deliveredIds: string[],
  pool: ExternalWordItem[]
): ExternalWordItem[] {
  const deliveredSet = new Set(deliveredIds);
  const existingKeys = new Set(cards.map((c) => makeWordKey(c.language, c.word)));

  return pool.filter(
    (item) =>
      !deliveredSet.has(item.id) &&
      !existingKeys.has(makeWordKey(item.language, item.word))
  );
}

export function getRemainingBankCounts(
  cards: VocabCard[],
  deliveredIds: string[],
  pool: ExternalWordItem[],
  enabledLanguages: Language[] = LANGUAGES
): Record<Language | 'total', number> {
  const remaining = getRemainingBankItems(cards, deliveredIds, pool);
  const enabledSet = new Set(enabledLanguages.length > 0 ? enabledLanguages : LANGUAGES);
  const counts: Record<Language | 'total', number> = { en: 0, ja: 0, fr: 0, total: 0 };
  for (const item of remaining) {
    counts[item.language] += 1;
    if (enabledSet.has(item.language)) {
      counts.total += 1;
    }
  }
  return counts;
}

function pickWeightedBreadthBatch(
  langPool: ExternalWordItem[],
  count: number,
  existingLangCards: VocabCard[],
  profile: AdaptiveProfile
): ExternalWordItem[] {
  const candidates = [...langPool];
  const picks: ExternalWordItem[] = [];
  const topicCounts = new Map<string, number>();

  for (const card of existingLangCards) {
    const t = card.topic?.trim() || '綜合';
    topicCounts.set(t, (topicCounts.get(t) ?? 0) + 1);
  }

  const pickedTopicsInBatch = new Set<string>();
  const targetCount = Math.min(Math.max(0, count), candidates.length);

  for (let step = 0; step < targetCount; step++) {
    const weights = candidates.map((item) => {
      const diff: DifficultyLevel = item.difficulty ?? 2;
      const topic = item.topic?.trim() || '綜合';
      const diffWeight = profile.difficultyWeights[diff];
      const cov = topicCounts.get(topic) ?? 0;

      const breadthBoost =
        profile.mode === 'expand'
          ? 1 / (1 + cov * 0.8)
          : profile.mode === 'balanced'
            ? 1 / (1 + cov * 0.35)
            : 1.0;

      const batchPenalty = pickedTopicsInBatch.has(topic)
        ? profile.mode === 'expand'
          ? 0.25
          : profile.mode === 'balanced'
            ? 0.4
            : 0.6
        : 1.0;

      return Math.max(0.01, diffWeight * breadthBoost * batchPenalty);
    });

    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let r = Math.random() * totalWeight;
    let chosenIdx = candidates.length - 1;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }

    const [chosen] = candidates.splice(chosenIdx, 1);
    picks.push(chosen);
    const chosenTopic = chosen.topic?.trim() || '綜合';
    pickedTopicsInBatch.add(chosenTopic);
    topicCounts.set(chosenTopic, (topicCounts.get(chosenTopic) ?? 0) + 1);
  }

  return picks;
}

export function pullDailyWords(
  cards: VocabCard[],
  deliveredIds: string[],
  pool: ExternalWordItem[],
  countPerLang: number,
  targetLanguage: Language | 'all' = 'all',
  now = Date.now(),
  recentOutcomes?: Record<Language, RecentAnswerRecord[]>,
  enabledLanguages: Language[] = LANGUAGES
): {
  addedCards: VocabCard[];
  addedIds: string[];
  countsByLang: Record<Language, number>;
} {
  const remaining = getRemainingBankItems(cards, deliveredIds, pool);
  const activePool = enabledLanguages.length > 0 ? enabledLanguages : LANGUAGES;
  const targetLangs = targetLanguage === 'all' ? activePool : [targetLanguage];

  const addedCards: VocabCard[] = [];
  const addedIds: string[] = [];
  const countsByLang: Record<Language, number> = { en: 0, ja: 0, fr: 0 };

  let offset = 0;
  for (const lang of targetLangs) {
    const langPool = remaining.filter((item) => item.language === lang);
    const existingLangCards = cards.filter((c) => c.language === lang);
    const profile = computeAdaptiveProfile(recentOutcomes?.[lang] ?? []);
    const picks = pickWeightedBreadthBatch(langPool, countPerLang, existingLangCards, profile);

    for (const item of picks) {
      addedIds.push(item.id);
      countsByLang[lang] += 1;
      addedCards.push({
        id: item.id,
        language: item.language,
        word: item.word,
        meaningZh: item.meaningZh,
        pos: item.pos,
        example: item.example,
        exampleZh: item.exampleZh,
        article: item.article,
        gender: item.gender,
        reading: item.reading,
        furigana: item.furigana,
        phonetic: item.phonetic,
        difficulty: item.difficulty,
        topic: item.topic,
        srs: createInitialSRS(0),
        createdAt: now + offset,
        updatedAt: now + offset,
      });
      offset += 1;
    }
  }

  return { addedCards, addedIds, countsByLang };
}
