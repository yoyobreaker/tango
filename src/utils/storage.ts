import { DEFAULT_REMOTE_WORD_BANK_URL } from '../data/dailyWordBank';
import { createSeedCards } from '../data/seedData';
import type {
  AppSettings,
  DailyLog,
  Language,
  PersistedState,
  RecentAnswerRecord,
} from '../types/vocab';

const STORAGE_KEY = 'trilingo_se3_state_v1';
const CURRENT_STATE_VERSION = 5;
const LEGACY_EN_SEED_IDS = new Set([
  'en-resilient',
  'en-ephemeral',
  'en-articulate',
  'en-momentum',
  'en-nuance',
]);
const LEGACY_MATH_SEED_IDS = new Set(['en-average', 'en-equation']);
const LEGACY_MATH_TOPICS = new Set([
  '數學核心',
  '代數與函數',
  '幾何與空間',
  '機率與統計',
]);

const CANONICAL_LANGUAGES: Language[] = ['en', 'ja', 'fr'];

export function sanitizeEnabledLanguages(raw: unknown): Language[] {
  if (!Array.isArray(raw)) return [...CANONICAL_LANGUAGES];
  const valid = new Set(
    raw.filter(
      (item): item is Language => item === 'en' || item === 'ja' || item === 'fr'
    )
  );
  const ordered = CANONICAL_LANGUAGES.filter((l) => valid.has(l));
  return ordered.length > 0 ? ordered : [...CANONICAL_LANGUAGES];
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  showJaFurigana: true,
  speechRate: 1.0,
  autoSpeak: false,
  activeLanguage: 'fr',
  preferredVoices: { en: '', ja: '', fr: '' },
  preferOnlineAudio: true,
  autoDailyDrop: true,
  dailyNewPerLang: 3,
  wordBankUrl: DEFAULT_REMOTE_WORD_BANK_URL,
  wordBankName: 'GitHub 外部高頻單字庫',
  deviceProfileOverride: 'auto',
  enabledLanguages: [...CANONICAL_LANGUAGES],
  frenchDailyFromArticle: true,
};

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getInitialState(): PersistedState {
  return {
    version: CURRENT_STATE_VERSION,
    cards: createSeedCards(),
    settings: { ...DEFAULT_SETTINGS },
    dailyLogs: {},
    dailyDrop: {
      lastDropDate: null,
      deliveredIds: [],
    },
    morningQuizPack: null,
    wordBankPool: [],
    wordBankSyncedAt: null,
    recentOutcomes: { en: [], ja: [], fr: [] },
    newsReviews: {},
    frenchArticleReviews: {},
  };
}

export function appendRecentOutcome(
  outcomes: Record<Language, RecentAnswerRecord[]>,
  language: Language,
  record: RecentAnswerRecord
): Record<Language, RecentAnswerRecord[]> {
  const existing = Array.isArray(outcomes[language]) ? outcomes[language] : [];
  return {
    ...outcomes,
    [language]: [...existing, record].slice(-20),
  };
}

function migrateToCurrentVersion(state: PersistedState, fromVersion: number): PersistedState {
  let nextCards = state.cards;
  let nextDeliveredIds = state.dailyDrop.deliveredIds;

  if (fromVersion < 2) {
    const isLegacyEnBankCard = (id: string) => id.startsWith('bank-en-');
    nextCards = nextCards.filter(
      (card) => !LEGACY_EN_SEED_IDS.has(card.id) && !isLegacyEnBankCard(card.id)
    );
    nextDeliveredIds = nextDeliveredIds.filter((id) => !isLegacyEnBankCard(id));

    const existingEnWords = new Set(
      nextCards
        .filter((c) => c.language === 'en')
        .map((c) => c.word.trim().toLowerCase())
    );
    const newEnSeeds = createSeedCards().filter(
      (c) => c.language === 'en' && !existingEnWords.has(c.word.trim().toLowerCase())
    );
    if (newEnSeeds.length > 0) {
      nextCards = [...nextCards, ...newEnSeeds];
    }
  }

  if (fromVersion < 5) {
    const isUnreviewedMathEn = (c: PersistedState['cards'][number]) =>
      c.language === 'en' &&
      c.srs.repetitions === 0 &&
      c.srs.lastReviewedAt === null &&
      (LEGACY_MATH_SEED_IDS.has(c.id) || (c.topic ? LEGACY_MATH_TOPICS.has(c.topic) : false));

    const removedIds = new Set(
      nextCards.filter(isUnreviewedMathEn).map((c) => c.id)
    );
    if (removedIds.size > 0) {
      nextCards = nextCards.filter((c) => !removedIds.has(c.id));
      nextDeliveredIds = nextDeliveredIds.filter((id) => !removedIds.has(id));
    }

    const remainingEn = nextCards.filter((c) => c.language === 'en');
    if (remainingEn.length < 3) {
      const existingEnWords = new Set(
        remainingEn.map((c) => c.word.trim().toLowerCase())
      );
      const freshEnSeeds = createSeedCards().filter(
        (c) => c.language === 'en' && !existingEnWords.has(c.word.trim().toLowerCase())
      );
      if (freshEnSeeds.length > 0) {
        nextCards = [...nextCards, ...freshEnSeeds];
      }
    }
  }

  const safeEnabled = sanitizeEnabledLanguages(state.settings.enabledLanguages);
  const safeActiveLanguage = safeEnabled.includes(state.settings.activeLanguage)
    ? state.settings.activeLanguage
    : safeEnabled[0];

  return {
    ...state,
    version: CURRENT_STATE_VERSION,
    cards: nextCards,
    settings: {
      ...DEFAULT_SETTINGS,
      ...state.settings,
      activeLanguage: safeActiveLanguage,
      enabledLanguages: safeEnabled,
      frenchDailyFromArticle:
        typeof state.settings.frenchDailyFromArticle === 'boolean'
          ? state.settings.frenchDailyFromArticle
          : DEFAULT_SETTINGS.frenchDailyFromArticle,
      wordBankUrl: state.settings.wordBankUrl?.trim() || DEFAULT_REMOTE_WORD_BANK_URL,
      wordBankName: state.settings.wordBankName?.trim() || DEFAULT_SETTINGS.wordBankName,
      deviceProfileOverride:
        state.settings.deviceProfileOverride === 'compact' ||
        state.settings.deviceProfileOverride === 'mini' ||
        state.settings.deviceProfileOverride === 'standard' ||
        state.settings.deviceProfileOverride === 'large' ||
        state.settings.deviceProfileOverride === 'desktop'
          ? state.settings.deviceProfileOverride
          : 'auto',
    },
    dailyDrop: {
      ...state.dailyDrop,
      deliveredIds: nextDeliveredIds,
    },
    morningQuizPack: state.morningQuizPack ?? null,
    wordBankPool: Array.isArray(state.wordBankPool) ? state.wordBankPool : [],
    wordBankSyncedAt: typeof state.wordBankSyncedAt === 'number' ? state.wordBankSyncedAt : null,
    recentOutcomes: {
      en: Array.isArray(state.recentOutcomes?.en) ? state.recentOutcomes.en : [],
      ja: Array.isArray(state.recentOutcomes?.ja) ? state.recentOutcomes.ja : [],
      fr: Array.isArray(state.recentOutcomes?.fr) ? state.recentOutcomes.fr : [],
    },
    newsReviews:
      state.newsReviews && typeof state.newsReviews === 'object' ? state.newsReviews : {},
    frenchArticleReviews:
      state.frenchArticleReviews && typeof state.frenchArticleReviews === 'object'
        ? state.frenchArticleReviews
        : {},
  };
}

export function loadPersistedState(): PersistedState {
  if (typeof window === 'undefined') {
    return getInitialState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return getInitialState();
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || !Array.isArray(parsed.cards)) {
      return getInitialState();
    }
    const parsedVersion = typeof parsed.version === 'number' ? parsed.version : 1;
    const rawSettings = (parsed.settings ?? {}) as Partial<AppSettings>;
    const safeEnabled = sanitizeEnabledLanguages(rawSettings.enabledLanguages);
    const mergedActive = rawSettings.activeLanguage ?? DEFAULT_SETTINGS.activeLanguage;
    const safeActiveLanguage = safeEnabled.includes(mergedActive)
      ? mergedActive
      : safeEnabled[0];
    const hydrated: PersistedState = {
      version: parsedVersion,
      cards: parsed.cards,
      settings: {
        ...DEFAULT_SETTINGS,
        ...rawSettings,
        activeLanguage: safeActiveLanguage,
        enabledLanguages: safeEnabled,
        frenchDailyFromArticle:
          typeof rawSettings.frenchDailyFromArticle === 'boolean'
            ? rawSettings.frenchDailyFromArticle
            : DEFAULT_SETTINGS.frenchDailyFromArticle,
        preferredVoices: {
          ...DEFAULT_SETTINGS.preferredVoices,
          ...(parsed.settings?.preferredVoices ?? {}),
        },
      },
      dailyLogs: parsed.dailyLogs ?? {},
      dailyDrop: {
        lastDropDate: parsed.dailyDrop?.lastDropDate ?? null,
        deliveredIds: Array.isArray(parsed.dailyDrop?.deliveredIds)
          ? parsed.dailyDrop.deliveredIds
          : [],
      },
      morningQuizPack: parsed.morningQuizPack ?? null,
      wordBankPool: Array.isArray(parsed.wordBankPool) ? parsed.wordBankPool : [],
      wordBankSyncedAt: typeof parsed.wordBankSyncedAt === 'number' ? parsed.wordBankSyncedAt : null,
      recentOutcomes: {
        en: Array.isArray(parsed.recentOutcomes?.en) ? parsed.recentOutcomes.en : [],
        ja: Array.isArray(parsed.recentOutcomes?.ja) ? parsed.recentOutcomes.ja : [],
        fr: Array.isArray(parsed.recentOutcomes?.fr) ? parsed.recentOutcomes.fr : [],
      },
      newsReviews:
        parsed.newsReviews && typeof parsed.newsReviews === 'object'
          ? parsed.newsReviews
          : {},
      frenchArticleReviews:
        parsed.frenchArticleReviews && typeof parsed.frenchArticleReviews === 'object'
          ? parsed.frenchArticleReviews
          : {},
    };
    return parsedVersion < CURRENT_STATE_VERSION
      ? migrateToCurrentVersion(hydrated, parsedVersion)
      : hydrated;
  } catch {
    return getInitialState();
  }
}

export function savePersistedState(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function clearPersistedState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore errors gracefully
  }
}

export function incrementDailyLog(
  logs: DailyLog,
  language: Language,
  date = new Date()
): DailyLog {
  const key = getLocalDateKey(date);
  const current = logs[key] ?? { total: 0, en: 0, ja: 0, fr: 0 };
  return {
    ...logs,
    [key]: {
      ...current,
      total: current.total + 1,
      [language]: current[language] + 1,
    },
  };
}

export function calculateStreakDays(logs: DailyLog, today = new Date()): number {
  let streak = 0;
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const todayKey = getLocalDateKey(cursor);
  if ((logs[todayKey]?.total ?? 0) === 0) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = getLocalDateKey(cursor);
    if ((logs[key]?.total ?? 0) > 0) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}
