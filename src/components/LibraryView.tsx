import { Edit3, FileUp, Plus, Search, Trash2, Volume2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CardStatus, Language, VocabCard } from '../types/vocab';
import { getCardStatus } from '../utils/srs';
import { formatFrenchDisplayWord } from '../utils/speech';

interface LibraryViewProps {
  activeLanguage: Language;
  cards: VocabCard[];
  onSpeakCard: (card: VocabCard) => void;
  onAddCard: () => void;
  onEditCard: (card: VocabCard) => void;
  onDeleteCard: (id: string) => void;
  onOpenImportExport: () => void;
}

type StatusFilter = 'all' | CardStatus;

const FILTER_LABELS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'new', label: '未背' },
  { id: 'learning', label: '學習中' },
  { id: 'mastered', label: '已熟記' },
];

const STATUS_PILL: Record<CardStatus, { text: string; cls: string }> = {
  new: {
    text: '未背',
    cls: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300',
  },
  learning: {
    text: '學習中',
    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  mastered: {
    text: '已熟記',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
};

export function LibraryView({
  activeLanguage,
  cards,
  onSpeakCard,
  onAddCard,
  onEditCard,
  onDeleteCard,
  onOpenImportExport,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');

  const languageCards = useMemo(
    () => cards.filter((c) => c.language === activeLanguage),
    [cards, activeLanguage]
  );

  const counts = useMemo(() => {
    const map: Record<StatusFilter, number> = {
      all: languageCards.length,
      new: 0,
      learning: 0,
      mastered: 0,
    };
    for (const c of languageCards) {
      map[getCardStatus(c)] += 1;
    }
    return map;
  }, [languageCards]);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return languageCards.filter((card) => {
      if (filter !== 'all' && getCardStatus(card) !== filter) return false;
      if (!q) return true;
      const haystack = [
        card.word,
        card.article ?? '',
        card.reading ?? '',
        card.phonetic ?? '',
        card.meaningZh,
        card.example,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [languageCards, filter, query]);

  return (
    <section className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Top Controls */}
      <div className="shrink-0 px-[var(--app-px)] pt-2.5 pb-2 border-b border-black/6 dark:border-white/8 bg-[#F2F2F7] dark:bg-black">
        <div className="max-w-[1160px] mx-auto flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋單字或中文..."
              aria-label="搜尋單字"
              className="w-full h-[38px] pl-9 pr-8 rounded-xl bg-white dark:bg-[#1C1C1E] text-[14px] text-[#1C1C1E] dark:text-white placeholder:text-zinc-400 border border-black/6 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清除搜尋"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenImportExport}
            aria-label="匯入與匯出"
            title="匯入 / 匯出 JSON 或 CSV"
            className="h-[38px] px-2.5 rounded-xl bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10 text-[12.5px] font-semibold flex items-center gap-1 shrink-0"
          >
            <FileUp className="w-4 h-4 text-[#007AFF]" />
            <span>匯入</span>
          </button>

          <button
            type="button"
            onClick={onAddCard}
            aria-label="新增單字"
            className="h-[38px] px-3 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-[13px] font-semibold flex items-center gap-1 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>新增</span>
          </button>
        </div>

        {/* Status Filter Pills */}
        <div className="grid grid-cols-4 gap-1.5">
          {FILTER_LABELS.map(({ id, label }) => {
            const active = filter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`h-[30px] rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
                    : 'bg-white dark:bg-[#1C1C1E] text-zinc-600 dark:text-zinc-300 border border-black/6 dark:border-white/8'
                }`}
              >
                <span>{label}</span>
                <span className={`text-[10.5px] ${active ? 'opacity-90' : 'text-zinc-400'}`}>
                  {counts[id]}
                </span>
              </button>
            );
          })}
        </div>
        </div>
      </div>

      {/* Scrollable Word List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-[var(--app-px)] py-2.5">
        <div className="max-w-[1160px] mx-auto">
          {filteredCards.length === 0 ? (
            <div className="py-12 text-center text-[14px] text-zinc-500 dark:text-zinc-400">
              沒有符合條件的單字，點擊右上角「新增」或「匯入」建立單字庫。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {filteredCards.map((card) => {
            const status = getCardStatus(card);
            const pill = STATUS_PILL[status];
            const frArticleCls =
              card.gender === 'm'
                ? 'text-[#007AFF] dark:text-[#64D2FF]'
                : card.gender === 'f'
                  ? 'text-[#FF2D55] dark:text-[#FF6482]'
                  : 'text-zinc-500';

            return (
              <article
                key={card.id}
                className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/5 dark:border-white/10 p-3 flex items-center justify-between gap-2.5 shadow-2xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    {card.language === 'fr' ? (
                      <span className="text-[17px] font-bold">
                        {card.article && (
                          <span className={frArticleCls}>
                            {formatFrenchDisplayWord({ article: card.article, word: '' })}
                          </span>
                        )}
                        <span className="text-[#1C1C1E] dark:text-white">{card.word}</span>
                      </span>
                    ) : (
                      <span className="text-[17px] font-bold text-[#1C1C1E] dark:text-white">
                        {card.word}
                      </span>
                    )}

                    {card.language === 'ja' && card.reading && (
                      <span className="text-[12.5px] font-medium text-[#007AFF] dark:text-[#64D2FF]">
                        {card.reading}
                      </span>
                    )}
                    {card.language === 'en' && card.phonetic && (
                      <span className="text-[12px] font-mono text-zinc-500 dark:text-zinc-400">
                        {card.phonetic}
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold ${pill.cls}`}>
                      {pill.text}
                    </span>
                    {card.srs.intervalDays > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#64D2FF]">
                        {card.srs.intervalDays}天
                      </span>
                    )}
                    {card.topic && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10.5px] font-medium bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300">
                        {card.topic}
                        {card.difficulty ? `·L${card.difficulty}` : ''}
                      </span>
                    )}
                    {card.pos && (
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                        {card.pos}
                      </span>
                    )}
                    <span className="text-[13.5px] text-zinc-700 dark:text-zinc-200 truncate">
                      {card.meaningZh}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSpeakCard(card)}
                    aria-label={`發音 ${card.word}`}
                    className="w-9 h-9 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#007AFF] dark:text-[#64D2FF] flex items-center justify-center"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditCard(card)}
                    aria-label={`編輯 ${card.word}`}
                    className="w-9 h-9 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300 flex items-center justify-center"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCard(card.id)}
                    aria-label={`刪除 ${card.word}`}
                    className="w-9 h-9 rounded-xl bg-[#FF3B30]/10 text-[#FF3B30] dark:bg-[#FF453A]/18 dark:text-[#FF6961] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
