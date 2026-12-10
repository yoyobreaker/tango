import type { FrenchArticleReviewProgress } from '../types/frenchArticle';
import type { NewsReviewProgress } from '../types/news';
import type {
  DailyLog,
  Language,
  PersistedState,
  RecentAnswerRecord,
  VocabCard,
} from '../types/vocab';
import { sanitizeEnabledLanguages } from './storage';

export interface CloudSyncFetchResult {
  exists: boolean;
  state: PersistedState | null;
  revision: number;
  updatedAt: string | null;
}

export interface CloudSyncPushResult {
  ok: boolean;
  conflict?: boolean;
  revision: number;
  updatedAt: string;
  state?: PersistedState;
}

const SYNC_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'TrilingoSync',
};

export function stripEphemeralForCloud(state: PersistedState): PersistedState {
  return {
    ...state,
    wordBankPool: [],
    wordBankSyncedAt: null,
  };
}

function cardScore(c: VocabCard): number {
  return (c.updatedAt || 0) * 100 + (c.srs?.repetitions || 0);
}

export function mergePersistedStates(
  local: PersistedState,
  remote: PersistedState
): PersistedState {
  // 1. Cards: key by language:word, prefer higher updatedAt / SRS progress
  const cardMap = new Map<string, VocabCard>();
  for (const card of [...(remote.cards ?? []), ...(local.cards ?? [])]) {
    if (!card || !card.word || !card.language) continue;
    const key = `${card.language}:${card.word.trim().toLowerCase()}`;
    const existing = cardMap.get(key);
    if (!existing || cardScore(card) >= cardScore(existing)) {
      cardMap.set(key, card);
    }
  }
  const mergedCards = [...cardMap.values()].sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  );

  // 2. Daily Logs: max per language per date
  const mergedLogs: DailyLog = {};
  const logDates = new Set([
    ...Object.keys(remote.dailyLogs ?? {}),
    ...Object.keys(local.dailyLogs ?? {}),
  ]);
  for (const dateKey of logDates) {
    const r = remote.dailyLogs?.[dateKey];
    const l = local.dailyLogs?.[dateKey];
    const en = Math.max(r?.en ?? 0, l?.en ?? 0);
    const ja = Math.max(r?.ja ?? 0, l?.ja ?? 0);
    const fr = Math.max(r?.fr ?? 0, l?.fr ?? 0);
    const total = Math.max(r?.total ?? 0, l?.total ?? 0, en + ja + fr);
    mergedLogs[dateKey] = { total, en, ja, fr };
  }

  // 3. News Reviews: keep fresher schedule, max counters, union mastered sentences
  const mergedNewsReviews: Record<string, NewsReviewProgress> = {};
  const newsDates = new Set([
    ...Object.keys(remote.newsReviews ?? {}),
    ...Object.keys(local.newsReviews ?? {}),
  ]);
  for (const d of newsDates) {
    const r = remote.newsReviews?.[d];
    const l = local.newsReviews?.[d];
    if (r && !l) {
      mergedNewsReviews[d] = r;
    } else if (l && !r) {
      mergedNewsReviews[d] = l;
    } else if (r && l) {
      const localNewer = (l.lastPracticedAt ?? 0) >= (r.lastPracticedAt ?? 0);
      const scheduleOwner = localNewer ? l : r;
      mergedNewsReviews[d] = {
        date: d,
        titlePlain: scheduleOwner.titlePlain || r.titlePlain || l.titlePlain,
        category: scheduleOwner.category ?? r.category ?? l.category,
        shadowingPasses: Math.max(r.shadowingPasses ?? 0, l.shadowingPasses ?? 0),
        vocabPracticeRuns: Math.max(r.vocabPracticeRuns ?? 0, l.vocabPracticeRuns ?? 0),
        bestVocabAccuracy: Math.max(r.bestVocabAccuracy ?? 0, l.bestVocabAccuracy ?? 0),
        masteredSentences: Array.from(
          new Set([...(r.masteredSentences ?? []), ...(l.masteredSentences ?? [])])
        ).sort((a, b) => a - b),
        stage: scheduleOwner.stage,
        intervalDays: scheduleOwner.intervalDays,
        dueAt: scheduleOwner.dueAt,
        lastPracticedAt: scheduleOwner.lastPracticedAt,
      };
    }
  }

  // 3b. French Article Reviews: keep fresher schedule, max counters
  const mergedFrenchArticleReviews: Record<string, FrenchArticleReviewProgress> = {};
  const frDates = new Set([
    ...Object.keys(remote.frenchArticleReviews ?? {}),
    ...Object.keys(local.frenchArticleReviews ?? {}),
  ]);
  for (const d of frDates) {
    const r = remote.frenchArticleReviews?.[d];
    const l = local.frenchArticleReviews?.[d];
    if (r && !l) {
      mergedFrenchArticleReviews[d] = r;
    } else if (l && !r) {
      mergedFrenchArticleReviews[d] = l;
    } else if (r && l) {
      const localNewer = (l.lastPracticedAt ?? 0) >= (r.lastPracticedAt ?? 0);
      const scheduleOwner = localNewer ? l : r;
      mergedFrenchArticleReviews[d] = {
        date: d,
        topic: scheduleOwner.topic || r.topic || l.topic,
        titleFr: scheduleOwner.titleFr || r.titleFr || l.titleFr,
        vocabPracticeRuns: Math.max(r.vocabPracticeRuns ?? 0, l.vocabPracticeRuns ?? 0),
        bestVocabAccuracy: Math.max(r.bestVocabAccuracy ?? 0, l.bestVocabAccuracy ?? 0),
        stage: scheduleOwner.stage,
        intervalDays: scheduleOwner.intervalDays,
        dueAt: scheduleOwner.dueAt,
        lastPracticedAt: scheduleOwner.lastPracticedAt,
      };
    }
  }

  // 4. Daily Drop: union deliveredIds & latest date
  const deliveredIds = Array.from(
    new Set([
      ...(remote.dailyDrop?.deliveredIds ?? []),
      ...(local.dailyDrop?.deliveredIds ?? []),
    ])
  );
  const lastDropDate =
    [remote.dailyDrop?.lastDropDate, local.dailyDrop?.lastDropDate]
      .filter((d): d is string => Boolean(d))
      .sort()
      .pop() ?? null;

  // 5. Recent Outcomes: merge & deduplicate by timestamp, keep latest 20
  const langs: Language[] = ['en', 'ja', 'fr'];
  const mergedOutcomes: Record<Language, RecentAnswerRecord[]> = {
    en: [],
    ja: [],
    fr: [],
  };
  for (const lang of langs) {
    const map = new Map<number, RecentAnswerRecord>();
    for (const rec of [
      ...(remote.recentOutcomes?.[lang] ?? []),
      ...(local.recentOutcomes?.[lang] ?? []),
    ]) {
      if (rec && typeof rec.at === 'number') {
        map.set(rec.at, rec);
      }
    }
    mergedOutcomes[lang] = [...map.values()]
      .sort((a, b) => a.at - b.at)
      .slice(-20);
  }

  // 6. Settings: keep local device-specific layout/voices while syncing study prefs
  const safeEnabled = sanitizeEnabledLanguages(
    local.settings.enabledLanguages ?? remote.settings?.enabledLanguages
  );
  const candidateActive =
    local.settings.activeLanguage ?? remote.settings?.activeLanguage ?? safeEnabled[0];
  const safeActive = safeEnabled.includes(candidateActive)
    ? candidateActive
    : safeEnabled[0];

  return {
    version: Math.max(local.version || 5, remote.version || 5),
    cards: mergedCards,
    settings: {
      ...(remote.settings ?? {}),
      ...local.settings,
      enabledLanguages: safeEnabled,
      activeLanguage: safeActive,
      deviceProfileOverride: local.settings.deviceProfileOverride ?? 'auto',
      preferredVoices: local.settings.preferredVoices,
    },
    dailyLogs: mergedLogs,
    dailyDrop: {
      lastDropDate,
      deliveredIds,
    },
    morningQuizPack: (() => {
      const l = local.morningQuizPack ?? null;
      const r = remote.morningQuizPack ?? null;
      if (!l) return r;
      if (!r) return l;
      if (l.packDate === r.packDate) {
        return {
          packDate: l.packDate,
          packedAt: Math.max(l.packedAt, r.packedAt),
          cardIds: [...new Set([...l.cardIds, ...r.cardIds])],
          newCardIds: [...new Set([...l.newCardIds, ...r.newCardIds])],
          reviewCardIds: [...new Set([...l.reviewCardIds, ...r.reviewCardIds])],
          completedIds: [...new Set([...l.completedIds, ...r.completedIds])],
        };
      }
      return l.packDate > r.packDate ? l : r;
    })(),
    wordBankPool: local.wordBankPool,
    wordBankSyncedAt: local.wordBankSyncedAt,
    recentOutcomes: mergedOutcomes,
    newsReviews: mergedNewsReviews,
    frenchArticleReviews: mergedFrenchArticleReviews,
  };
}

export async function fetchCloudState(): Promise<CloudSyncFetchResult> {
  const res = await fetch('/api/sync', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'X-Requested-With': 'TrilingoSync' },
  });
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    exists?: boolean;
    state?: PersistedState | null;
    revision?: number;
    updatedAt?: string | null;
  };
  if (!res.ok) {
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return {
    exists: Boolean(body.exists),
    state: body.state ?? null,
    revision: Number(body.revision) || 0,
    updatedAt: body.updatedAt ?? null,
  };
}

export async function pushCloudState(
  state: PersistedState,
  baseRevision: number | null,
  force = false
): Promise<CloudSyncPushResult> {
  const res = await fetch('/api/sync', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: SYNC_HEADERS,
    body: JSON.stringify({
      state: stripEphemeralForCloud(state),
      baseRevision,
      force,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    conflict?: boolean;
    revision?: number;
    updatedAt?: string;
    state?: PersistedState;
    error?: string;
  };

  if (res.status === 409 && body.conflict) {
    return {
      ok: false,
      conflict: true,
      revision: Number(body.revision) || 0,
      updatedAt: body.updatedAt ?? new Date().toISOString(),
      state: body.state,
    };
  }

  if (!res.ok) {
    throw new Error(body.error || `HTTP ${res.status}`);
  }

  return {
    ok: true,
    revision: Number(body.revision) || 1,
    updatedAt: body.updatedAt ?? new Date().toISOString(),
  };
}

export async function deleteCloudState(): Promise<void> {
  const res = await fetch('/api/sync', {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: SYNC_HEADERS,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${res.status}`);
  }
}
