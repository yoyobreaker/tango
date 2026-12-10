import type { Language, MorningQuizPack, VocabCard } from '../types/vocab';
import { formatFrenchDisplayWord } from './speech';
import { getLocalDateKey } from './storage';

export function getTodayEightAMMs(date = new Date()): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    8,
    0,
    0,
    0
  ).getTime();
}

export function isAtOrAfterEightAM(date = new Date()): boolean {
  return date.getHours() >= 8;
}

export function buildMorningQuizPack(
  cards: VocabCard[],
  newCardIds: string[],
  date = new Date(),
  enabledLanguages?: Language[]
): MorningQuizPack {
  const packDate = getLocalDateKey(date);
  const eightAMMs = getTodayEightAMMs(date);
  const newIdSet = new Set(newCardIds);
  const enabledSet = enabledLanguages ? new Set(enabledLanguages) : null;

  const dueCards = cards
    .filter(
      (c) =>
        (!enabledSet || enabledSet.has(c.language)) &&
        (c.srs.dueAt <= eightAMMs || newIdSet.has(c.id))
    )
    .sort((a, b) => {
      const aNew = newIdSet.has(a.id) ? 0 : 1;
      const bNew = newIdSet.has(b.id) ? 0 : 1;
      if (aNew !== bNew) return aNew - bNew;
      return a.srs.dueAt - b.srs.dueAt;
    });

  const seen = new Set<string>();
  const cardIds: string[] = [];
  const finalNewIds: string[] = [];
  const reviewCardIds: string[] = [];

  for (const card of dueCards) {
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    cardIds.push(card.id);
    if (newIdSet.has(card.id)) {
      finalNewIds.push(card.id);
    } else {
      reviewCardIds.push(card.id);
    }
  }

  return {
    packDate,
    packedAt: date.getTime(),
    cardIds,
    newCardIds: finalNewIds,
    reviewCardIds,
    completedIds: [],
  };
}

export interface QuizPackStats {
  total: number;
  completed: number;
  remaining: number;
  reviewCount: number;
  newCount: number;
  byLang: Record<Language, { total: number; remaining: number }>;
}

export function getQuizPackStats(
  pack: MorningQuizPack | null,
  cards: VocabCard[]
): QuizPackStats {
  const empty: QuizPackStats = {
    total: 0,
    completed: 0,
    remaining: 0,
    reviewCount: 0,
    newCount: 0,
    byLang: {
      fr: { total: 0, remaining: 0 },
      ja: { total: 0, remaining: 0 },
      en: { total: 0, remaining: 0 },
    },
  };
  if (!pack) return empty;

  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const completedSet = new Set(pack.completedIds);

  let total = 0;
  let completed = 0;
  const byLang: Record<Language, { total: number; remaining: number }> = {
    fr: { total: 0, remaining: 0 },
    ja: { total: 0, remaining: 0 },
    en: { total: 0, remaining: 0 },
  };

  for (const id of pack.cardIds) {
    const card = cardMap.get(id);
    if (!card) continue;
    total += 1;
    byLang[card.language].total += 1;
    if (completedSet.has(id)) {
      completed += 1;
    } else {
      byLang[card.language].remaining += 1;
    }
  }

  return {
    total,
    completed,
    remaining: Math.max(0, total - completed),
    reviewCount: pack.reviewCardIds.filter((id) => cardMap.has(id)).length,
    newCount: pack.newCardIds.filter((id) => cardMap.has(id)).length,
    byLang,
  };
}

function displayTarget(card: VocabCard): string {
  return card.language === 'fr' ? formatFrenchDisplayWord(card) : card.word;
}

export function formatQuizPackMarkdown(
  pack: MorningQuizPack,
  cards: VocabCard[]
): string {
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const packedCards = pack.cardIds
    .map((id) => cardMap.get(id))
    .filter((c): c is VocabCard => Boolean(c));

  const newSet = new Set(pack.newCardIds);
  const langs: Array<{ code: Language; title: string }> = [
    { code: 'fr', title: '法文 Français (A1–A2)' },
    { code: 'ja', title: '日文 日本語 (B2)' },
    { code: 'en', title: '英文 English (進階)' },
  ];

  const lines: string[] = [
    `# 每日 08:00 三語小考卷 (${pack.packDate})`,
    '',
    `- 打包題數：共 ${packedCards.length} 題（複習 ${pack.reviewCardIds.length} 題 + 新字 ${pack.newCardIds.length} 題）`,
    `- 打包時間：${new Date(pack.packedAt).toLocaleString('zh-TW', { hour12: false })}`,
    '',
    '---',
    '',
    '## 一、測驗題目（先遮住下方解答測驗）',
    '',
  ];

  for (const { code, title } of langs) {
    const group = packedCards.filter((c) => c.language === code);
    if (group.length === 0) continue;
    lines.push(`### ${title}`);
    group.forEach((card, idx) => {
      const tag = newSet.has(card.id) ? '[新字]' : '[複習]';
      const hint =
        card.language === 'en' && card.phonetic
          ? ` ${card.phonetic}`
          : card.language === 'fr' && card.gender && card.gender !== 'none'
            ? ` (${card.gender}.)`
            : '';
      lines.push(`${idx + 1}. ${tag} **${displayTarget(card)}**${hint} — ____________`);
    });
    lines.push('');
  }

  lines.push('---', '', '## 二、完整解答與例句', '');

  for (const { code, title } of langs) {
    const group = packedCards.filter((c) => c.language === code);
    if (group.length === 0) continue;
    lines.push(`### ${title}`);
    group.forEach((card, idx) => {
      const extra =
        card.language === 'ja' && card.reading
          ? `（${card.reading}）`
          : card.language === 'en' && card.phonetic
            ? ` ${card.phonetic}`
            : card.language === 'fr' && card.gender && card.gender !== 'none'
              ? `（${card.gender === 'm' ? '陽性 m.' : '陰性 f.'}）`
              : '';
      lines.push(
        `${idx + 1}. **${displayTarget(card)}**${extra} [${card.pos}]：**${card.meaningZh}**`
      );
      if (card.example) {
        lines.push(`   - 例句：${card.example}`);
        if (card.exampleZh) {
          lines.push(`   - 翻譯：${card.exampleZh}`);
        }
      }
    });
    lines.push('');
  }

  return lines.join('\n');
}

export function exportQuizPackJSON(
  pack: MorningQuizPack,
  cards: VocabCard[]
): string {
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const items = pack.cardIds
    .map((id) => cardMap.get(id))
    .filter((c): c is VocabCard => Boolean(c));

  return JSON.stringify(
    {
      packDate: pack.packDate,
      packedAt: new Date(pack.packedAt).toISOString(),
      total: items.length,
      reviewCount: pack.reviewCardIds.length,
      newCount: pack.newCardIds.length,
      cards: items,
    },
    null,
    2
  );
}
