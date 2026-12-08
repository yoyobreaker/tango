import type { VocabCard } from '../types/vocab';
import { isCardDue } from './srs';
import { getLocalDateKey } from './storage';

export interface NonTodayDateGroup {
  dateKey: string;
  cards: VocabCard[];
}

export interface TodayCardBadge {
  label: string;
  tone: 'new' | 'due' | 'done' | 'today';
}

export function isTodayFlashcard(card: VocabCard, now = Date.now()): boolean {
  const todayKey = getLocalDateKey(new Date(now));
  if (getLocalDateKey(new Date(card.createdAt)) === todayKey) {
    return true;
  }
  if (isCardDue(card, now)) {
    return true;
  }
  if (
    card.srs.lastReviewedAt !== null &&
    getLocalDateKey(new Date(card.srs.lastReviewedAt)) === todayKey
  ) {
    return true;
  }
  return false;
}

export function getTodayCardBadge(card: VocabCard, now = Date.now()): TodayCardBadge {
  const todayKey = getLocalDateKey(new Date(now));
  const due = isCardDue(card, now);

  if (due && card.srs.lastReviewedAt === null) {
    return { label: '今日新字', tone: 'new' };
  }
  if (due) {
    return { label: '今日待考', tone: 'due' };
  }
  if (
    card.srs.lastReviewedAt !== null &&
    getLocalDateKey(new Date(card.srs.lastReviewedAt)) === todayKey
  ) {
    return { label: '今日已考', tone: 'done' };
  }
  return { label: '今日新增', tone: 'today' };
}

export function partitionFlashcardsByToday(
  cards: VocabCard[],
  now = Date.now()
): {
  todayCards: VocabCard[];
  nonTodayCards: VocabCard[];
  nonTodayGroups: NonTodayDateGroup[];
} {
  const todayCards: VocabCard[] = [];
  const nonTodayCards: VocabCard[] = [];

  for (const card of cards) {
    if (isTodayFlashcard(card, now)) {
      todayCards.push(card);
    } else {
      nonTodayCards.push(card);
    }
  }

  todayCards.sort((a, b) => {
    const aDue = isCardDue(a, now) ? 0 : 1;
    const bDue = isCardDue(b, now) ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    return b.createdAt - a.createdAt;
  });

  nonTodayCards.sort((a, b) => b.createdAt - a.createdAt);

  const groupMap = new Map<string, VocabCard[]>();
  for (const card of nonTodayCards) {
    const dateKey = getLocalDateKey(new Date(card.createdAt));
    const bucket = groupMap.get(dateKey);
    if (bucket) {
      bucket.push(card);
    } else {
      groupMap.set(dateKey, [card]);
    }
  }

  const nonTodayGroups: NonTodayDateGroup[] = [...groupMap.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dateKey, groupedCards]) => ({
      dateKey,
      cards: groupedCards,
    }));

  return {
    todayCards,
    nonTodayCards,
    nonTodayGroups,
  };
}
