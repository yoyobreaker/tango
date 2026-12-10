import type { CardStatus, ReviewRating, SRSData, StrictStage, VocabCard } from '../types/vocab';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const STRICT_LADDER_DAYS = [1, 3, 7] as const;
export const MASTERED_RETURN_FIRST_DAYS = 14;
export const MASTERED_RETURN_CYCLE_DAYS = 21;

export function isAtOrAfterEightAM(date = new Date()): boolean {
  return date.getHours() >= 8;
}

export function snapTimestampToMorningEightAM(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 0, 0, 0).getTime();
}

export function normalizeCardDueAtToMorningEightAM(card: VocabCard): VocabCard {
  if (card.srs.intervalDays <= 0 || !Number.isFinite(card.srs.dueAt) || card.srs.dueAt <= 0) {
    return card;
  }
  const snapped = snapTimestampToMorningEightAM(card.srs.dueAt);
  if (snapped === card.srs.dueAt) return card;
  return {
    ...card,
    srs: { ...card.srs, dueAt: snapped },
  };
}

export function normalizeCardsDueAtToMorningEightAM(cards: VocabCard[]): VocabCard[] {
  let changed = false;
  const next = cards.map((card) => {
    const normalized = normalizeCardDueAtToMorningEightAM(card);
    if (normalized !== card) changed = true;
    return normalized;
  });
  return changed ? next : cards;
}

export function getMorningEightAMMs(daysOffset: number, now = Date.now()): number {
  const base = new Date(now);
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + daysOffset,
    8,
    0,
    0,
    0
  ).getTime();
}

function getCurrentRung(srs: SRSData): number {
  if (srs.repetitions <= 0) return 0;
  if (srs.intervalDays <= 1) return 1;
  if (srs.intervalDays <= 3) return 2;
  if (srs.intervalDays <= 7) return 3;
  if (srs.intervalDays <= 14) return 4;
  return 5;
}

export function getCardStatus(card: VocabCard): CardStatus {
  if (card.srs.repetitions === 0 && card.srs.lastReviewedAt === null) {
    return 'new';
  }
  if (card.srs.intervalDays >= 7) {
    return 'mastered';
  }
  return 'learning';
}

export function getCardStrictStage(card: VocabCard): StrictStage {
  const rung = getCurrentRung(card.srs);
  return (rung >= 4 ? 4 : rung) as StrictStage;
}

export function getStageLabel(srs: SRSData): string {
  const rung = getCurrentRung(srs);
  if (rung === 0) {
    return srs.lastReviewedAt === null ? '未背' : '待重考';
  }
  if (rung === 1) return '1天階';
  if (rung === 2) return '3天階';
  if (rung === 3) return '7天階 · 熟記';
  if (rung === 4) return '熟記回訪 · 14天';
  return '熟記回訪 · 21天';
}

export function isCardDue(card: VocabCard, now = Date.now()): boolean {
  return card.srs.dueAt <= now;
}

export function isMasteredRecallDue(card: VocabCard, now = Date.now()): boolean {
  return getCardStatus(card) === 'mastered' && isCardDue(card, now);
}

export function computeNextSRS(
  srs: SRSData,
  rating: ReviewRating,
  now = Date.now()
): SRSData {
  const rung = getCurrentRung(srs);
  let { repetitions, intervalDays, easeFactor, lapses } = srs;

  switch (rating) {
    case 'again': {
      repetitions = 0;
      intervalDays = 0;
      easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
      lapses += 1;
      return {
        repetitions,
        intervalDays,
        easeFactor,
        dueAt: now,
        lastReviewedAt: now,
        lapses,
      };
    }
    case 'hard': {
      if (rung <= 1) {
        repetitions = 1;
        intervalDays = 1;
      } else if (rung === 2) {
        repetitions = 1;
        intervalDays = 1;
      } else if (rung === 3) {
        repetitions = 2;
        intervalDays = 3;
      } else {
        repetitions = 3;
        intervalDays = 7;
      }
      easeFactor = Math.max(1.3, Number((easeFactor - 0.15).toFixed(2)));
      return {
        repetitions,
        intervalDays,
        easeFactor,
        dueAt: getMorningEightAMMs(intervalDays, now),
        lastReviewedAt: now,
        lapses,
      };
    }
    case 'good': {
      if (rung === 0) {
        repetitions = 1;
        intervalDays = 1;
      } else if (rung === 1) {
        repetitions = 2;
        intervalDays = 3;
      } else if (rung === 2) {
        repetitions = 3;
        intervalDays = 7;
      } else if (rung === 3) {
        repetitions = 4;
        intervalDays = MASTERED_RETURN_FIRST_DAYS;
      } else {
        repetitions = srs.repetitions + 1;
        intervalDays = MASTERED_RETURN_CYCLE_DAYS;
      }
      return {
        repetitions,
        intervalDays,
        easeFactor,
        dueAt: getMorningEightAMMs(intervalDays, now),
        lastReviewedAt: now,
        lapses,
      };
    }
    case 'easy': {
      if (rung === 0) {
        repetitions = 2;
        intervalDays = 3;
      } else if (rung === 1) {
        repetitions = 3;
        intervalDays = 7;
      } else if (rung === 2) {
        repetitions = 4;
        intervalDays = MASTERED_RETURN_FIRST_DAYS;
      } else {
        repetitions = srs.repetitions + 1;
        intervalDays = MASTERED_RETURN_CYCLE_DAYS;
      }
      easeFactor = Math.min(3.0, Number((easeFactor + 0.15).toFixed(2)));
      return {
        repetitions,
        intervalDays,
        easeFactor,
        dueAt: getMorningEightAMMs(intervalDays, now),
        lastReviewedAt: now,
        lapses,
      };
    }
  }
}

export function applyQuizResult(
  srs: SRSData,
  isCorrect: boolean,
  wasDue: boolean,
  now = Date.now()
): { nextSrs: SRSData; scheduleChanged: boolean; summaryZh: string } {
  if (!isCorrect) {
    const failed = computeNextSRS(srs, 'again', now);
    return {
      nextSrs: { ...failed, dueAt: now + 1 },
      scheduleChanged: true,
      summaryZh: '答錯 → 退回起點，重新走 1-3-7',
    };
  }

  if (!wasDue) {
    return {
      nextSrs: { ...srs, lastReviewedAt: now },
      scheduleChanged: false,
      summaryZh: `提前複習答對 · 維持原排程（${srs.intervalDays} 天階）`,
    };
  }

  const nextSrs = computeNextSRS(srs, 'good', now);
  let summaryZh = '熟記回訪通過 → 21 天後定期再回來';
  if (nextSrs.intervalDays === 1) {
    summaryZh = '答對 → 進入第 1 階（1 天後小考）';
  } else if (nextSrs.intervalDays === 3) {
    summaryZh = '答對 → 晉升第 2 階（3 天後小考）';
  } else if (nextSrs.intervalDays === 7) {
    summaryZh = '答對 → 晉升第 3 階（7 天後小考 · 已熟記）';
  } else if (nextSrs.intervalDays === 14) {
    summaryZh = '熟記回訪通過 → 14 天後再回來';
  }

  return {
    nextSrs,
    scheduleChanged: true,
    summaryZh,
  };
}

export function previewIntervals(srs: SRSData): Record<ReviewRating, string> {
  const format = (days: number) => (days === 0 ? '重來' : `${days}天`);
  const now = Date.now();
  return {
    again: format(computeNextSRS(srs, 'again', now).intervalDays),
    hard: format(computeNextSRS(srs, 'hard', now).intervalDays),
    good: format(computeNextSRS(srs, 'good', now).intervalDays),
    easy: format(computeNextSRS(srs, 'easy', now).intervalDays),
  };
}
