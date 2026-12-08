import type { ReactNode } from 'react';
import { Volume2 } from 'lucide-react';
import type { VocabCard } from '../types/vocab';
import { getCardStatus, isMasteredRecallDue } from '../utils/srs';
import { formatFrenchDisplayWord } from '../utils/speech';

interface FlashcardProps {
  card: VocabCard;
  isFlipped: boolean;
  showJaFurigana: boolean;
  speakingTarget: 'word' | 'example' | null;
  onFlip: () => void;
  onSpeakExample: () => void;
}

const STATUS_BADGE = {
  new: {
    label: '未背',
    cls: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300',
  },
  learning: {
    label: '學習中',
    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  mastered: {
    label: '已熟記',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
};

function renderJapaneseWithFurigana(card: VocabCard, showFurigana: boolean): ReactNode {
  if (!showFurigana) {
    return <span>{card.word}</span>;
  }

  if (card.furigana && card.furigana.includes('[')) {
    const parts: ReactNode[] = [];
    const regex = /([^\[\]\s]+)\[([^\]]+)\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let idx = 0;

    while ((match = regex.exec(card.furigana)) !== null) {
      if (match.index > lastIndex) {
        parts.push(
          <span key={`t-${idx++}`}>{card.furigana.slice(lastIndex, match.index)}</span>
        );
      }
      parts.push(
        <ruby key={`r-${idx++}`}>
          {match[1]}
          <rt>{match[2]}</rt>
        </ruby>
      );
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < card.furigana.length) {
      parts.push(<span key={`e-${idx++}`}>{card.furigana.slice(lastIndex)}</span>);
    }
    return <span className="inline-flex flex-wrap items-baseline justify-center">{parts}</span>;
  }

  if (card.reading && card.reading !== card.word) {
    return (
      <ruby>
        {card.word}
        <rt>{card.reading}</rt>
      </ruby>
    );
  }

  return <span>{card.word}</span>;
}

function FrenchHeadline({
  card,
  compact = false,
}: {
  card: VocabCard;
  compact?: boolean;
}) {
  const article = (card.article ?? '').trim();
  const isMasc = card.gender === 'm';
  const isFem = card.gender === 'f';

  const articleColor = isMasc
    ? 'text-[#007AFF] dark:text-[#64D2FF]'
    : isFem
      ? 'text-[#FF2D55] dark:text-[#FF6482]'
      : 'text-zinc-500 dark:text-zinc-400';

  const needsSpace = article && !article.endsWith("'") && !article.endsWith('’');

  return (
    <span
      className={`font-bold tracking-tight ${
        compact ? 'text-[22px] leading-tight' : 'text-[length:var(--word-fr-size)] leading-tight'
      }`}
    >
      {article && (
        <span className={`${articleColor} font-extrabold`}>
          {article}
          {needsSpace ? ' ' : ''}
        </span>
      )}
      <span className="text-[#1C1C1E] dark:text-white">{card.word}</span>
    </span>
  );
}

export function Flashcard({
  card,
  isFlipped,
  showJaFurigana,
  speakingTarget,
  onFlip,
  onSpeakExample,
}: FlashcardProps) {
  const status = getCardStatus(card);
  const recallDue = isMasteredRecallDue(card);
  const statusInfo = recallDue
    ? {
        label: '熟記回訪',
        cls: 'bg-emerald-500/18 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300',
      }
    : status === 'learning' && card.srs.intervalDays > 0
      ? {
          label: `學習中 · ${card.srs.intervalDays}天階`,
          cls: STATUS_BADGE.learning.cls,
        }
      : STATUS_BADGE[status];

  const langBadge =
    card.language === 'fr'
      ? { text: 'FR 法文', cls: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300' }
      : card.language === 'ja'
        ? { text: 'JA 日本語', cls: 'bg-orange-50 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300' }
        : { text: 'EN English', cls: 'bg-sky-50 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300' };

  const frGenderBadge =
    card.language === 'fr' && card.gender && card.gender !== 'none'
      ? card.gender === 'm'
        ? {
            label: '陽性 m.',
            cls: 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/25 dark:text-[#64D2FF]',
          }
        : {
            label: '陰性 f.',
            cls: 'bg-[#FF2D55]/12 text-[#FF2D55] dark:bg-[#FF375F]/25 dark:text-[#FF6482]',
          }
      : null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={isFlipped ? '單字背面，點擊可翻回正面' : '單字正面，點擊翻面顯示答案'}
      onClick={onFlip}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onFlip();
        }
      }}
      className="w-full h-full rounded-[var(--card-radius)] bg-white dark:bg-[#1C1C1E] shadow-[0_4px_20px_rgba(0,0,0,0.06)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.4)] border border-black/5 dark:border-white/10 p-[var(--card-pad)] flex flex-col justify-between overflow-hidden cursor-pointer select-none transition-transform active:scale-[0.995]"
    >
      {/* Card Top Badges */}
      <div className="shrink-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${langBadge.cls}`}>
            {langBadge.text}
          </span>
          {frGenderBadge && (
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${frGenderBadge.cls}`}>
              {frGenderBadge.label}
            </span>
          )}
          {card.topic && (
            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300">
              {card.topic}
              {card.difficulty ? ` · L${card.difficulty}` : ''}
            </span>
          )}
        </div>
        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusInfo.cls}`}>
          {statusInfo.label}
        </span>
      </div>

      {/* Card Body */}
      {!isFlipped ? (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-2 gap-2.5">
          {card.language === 'fr' && <FrenchHeadline card={card} />}

          {card.language === 'ja' && (
            <div className="text-[length:var(--word-ja-size)] font-bold leading-snug text-[#1C1C1E] dark:text-white tracking-wide">
              {renderJapaneseWithFurigana(card, showJaFurigana)}
            </div>
          )}

          {card.language === 'en' && (
            <>
              <div className="text-[length:var(--word-en-size)] font-bold leading-tight text-[#1C1C1E] dark:text-white break-words">
                {card.word}
              </div>
              {card.phonetic && (
                <div className="text-[16px] font-mono text-zinc-500 dark:text-zinc-400">
                  {card.phonetic}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col justify-center gap-2.5 py-1 overflow-y-auto">
          {/* Compact word recap + POS */}
          <div className="flex items-baseline justify-between gap-2 border-b border-black/6 dark:border-white/8 pb-2">
            <div className="min-w-0">
              {card.language === 'fr' && <FrenchHeadline card={card} compact />}
              {card.language === 'ja' && (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-[22px] font-bold text-[#1C1C1E] dark:text-white">
                    {card.word}
                  </span>
                  {card.reading && (
                    <span className="text-[16px] font-semibold text-[#007AFF] dark:text-[#64D2FF]">
                      {card.reading}
                    </span>
                  )}
                </div>
              )}
              {card.language === 'en' && (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-[22px] font-bold text-[#1C1C1E] dark:text-white">
                    {card.word}
                  </span>
                  {card.phonetic && (
                    <span className="text-[13px] font-mono text-zinc-500 dark:text-zinc-400">
                      {card.phonetic}
                    </span>
                  )}
                </div>
              )}
            </div>
            {card.pos && (
              <span className="shrink-0 text-[12px] font-semibold px-2 py-0.5 rounded-lg bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300">
                {card.pos}
              </span>
            )}
          </div>

          {/* Meaning */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-0.5">
              中文意思
            </div>
            <div className="text-[length:var(--meaning-size)] font-bold leading-snug text-[#1C1C1E] dark:text-white">
              {card.meaningZh}
            </div>
          </div>

          {/* Example Sentence */}
          {card.example && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="rounded-2xl bg-[#F2F2F7] dark:bg-[#2C2C2E] p-3 flex flex-col gap-1"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[14px] leading-snug font-medium text-[#1C1C1E] dark:text-zinc-100">
                  {card.example}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSpeakExample();
                  }}
                  aria-label="播放例句發音"
                  className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    speakingTarget === 'example'
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-white dark:bg-[#3A3A3C] text-[#007AFF] dark:text-[#64D2FF] shadow-xs'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
              {card.exampleZh && (
                <p className="text-[12.5px] leading-snug text-zinc-600 dark:text-zinc-300">
                  {card.exampleZh}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Card Footer Hint */}
      <div className="shrink-0 text-center text-[11.5px] text-zinc-400 dark:text-zinc-500 pt-1">
        {isFlipped
          ? `點擊卡片可翻回正面 · ${card.language === 'fr' ? formatFrenchDisplayWord(card) : card.word}`
          : '點擊卡片翻面查看讀音與例句'}
      </div>
    </div>
  );
}
