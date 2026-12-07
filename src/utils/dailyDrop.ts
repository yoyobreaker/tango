import { DAILY_WORD_BANK, type DailyBankItem } from '../data/dailyWordBank';
import { createInitialSRS } from '../data/seedData';
import type { Language, VocabCard } from '../types/vocab';

const LANGUAGES: Language[] = ['fr', 'ja', 'en'];

function makeWordKey(language: Language, word: string): string {
  return `${language}:${word.trim().toLowerCase()}`;
}

export function getBankTotalsByLang(): Record<Language, number> {
  const totals: Record<Language, number> = { en: 0, ja: 0, fr: 0 };
  for (const item of DAILY_WORD_BANK) {
    totals[item.language] += 1;
  }
  return totals;
}

export function getRemainingBankItems(
  cards: VocabCard[],
  deliveredIds: string[]
): DailyBankItem[] {
  const deliveredSet = new Set(deliveredIds);
  const existingKeys = new Set(cards.map((c) => makeWordKey(c.language, c.word)));

  return DAILY_WORD_BANK.filter(
    (item) => !deliveredSet.has(item.id) && !existingKeys.has(makeWordKey(item.language, item.word))
  );
}

export function getRemainingBankCounts(
  cards: VocabCard[],
  deliveredIds: string[]
): Record<Language | 'total', number> {
  const remaining = getRemainingBankItems(cards, deliveredIds);
  const counts: Record<Language | 'total', number> = { en: 0, ja: 0, fr: 0, total: 0 };
  for (const item of remaining) {
    counts[item.language] += 1;
    counts.total += 1;
  }
  return counts;
}

export function pullDailyWords(
  cards: VocabCard[],
  deliveredIds: string[],
  countPerLang: number,
  targetLanguage: Language | 'all' = 'all',
  now = Date.now()
): {
  addedCards: VocabCard[];
  addedIds: string[];
  countsByLang: Record<Language, number>;
} {
  const remaining = getRemainingBankItems(cards, deliveredIds);
  const targetLangs = targetLanguage === 'all' ? LANGUAGES : [targetLanguage];

  const addedCards: VocabCard[] = [];
  const addedIds: string[] = [];
  const countsByLang: Record<Language, number> = { en: 0, ja: 0, fr: 0 };

  let offset = 0;
  for (const lang of targetLangs) {
    const picks = remaining.filter((item) => item.language === lang).slice(0, countPerLang);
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
        srs: createInitialSRS(0),
        createdAt: now + offset,
        updatedAt: now + offset,
      });
      offset += 1;
    }
  }

  return { addedCards, addedIds, countsByLang };
}
