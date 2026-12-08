import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Eye,
  EyeOff,
  FolderOpen,
  Layers,
  Lock,
  RotateCcw,
  Shuffle,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { Language, VocabCard } from '../types/vocab';
import {
  getTodayCardBadge,
  partitionFlashcardsByToday,
  type TodayCardBadge,
} from '../utils/flashcardDeck';
import { formatFrenchDisplayWord, stopSpeech } from '../utils/speech';
import { Flashcard } from './Flashcard';

interface StudyViewProps {
  activeLanguage: Language;
  languageCards: VocabCard[];
  dueCount: number;
  todayReviewed: number;
  showJaFurigana: boolean;
  autoSpeak: boolean;
  isDesktopLayout: boolean;
  isAnyModalOpen: boolean;
  speakingTarget: 'word' | 'example' | null;
  remainingForActiveLang: number;
  dailyNewPerLang: number;
  onSpeakWord: (card: VocabCard) => void;
  onSpeakExample: (card: VocabCard) => void;
  onToggleFurigana: () => void;
  onClaimLanguageWords: () => void;
  onOpenQuiz: () => void;
  onOpenLockScreen: () => void;
}

type DeckScope =
  | 'today'
  | { type: 'non-today-all' }
  | { type: 'non-today-date'; dateKey: string };

const BADGE_CLS: Record<TodayCardBadge['tone'], string> = {
  new: 'bg-sky-500/14 text-sky-700 dark:bg-sky-500/22 dark:text-sky-300',
  due: 'bg-amber-500/14 text-amber-700 dark:bg-amber-500/22 dark:text-amber-300',
  done: 'bg-emerald-500/14 text-emerald-700 dark:bg-emerald-500/22 dark:text-emerald-300',
  today: 'bg-[#007AFF]/12 text-[#0066CC] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]',
};

function shuffleIdsArray(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function StudyView({
  activeLanguage,
  languageCards,
  dueCount,
  todayReviewed,
  showJaFurigana,
  autoSpeak,
  isDesktopLayout,
  isAnyModalOpen,
  speakingTarget,
  remainingForActiveLang,
  dailyNewPerLang,
  onSpeakWord,
  onSpeakExample,
  onToggleFurigana,
  onClaimLanguageWords,
  onOpenQuiz,
  onOpenLockScreen,
}: StudyViewProps) {
  const [deckScope, setDeckScope] = useState<DeckScope>('today');
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [expandedDateKey, setExpandedDateKey] = useState<string | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffledIds, setShuffledIds] = useState<string[] | null>(null);

  useEffect(() => {
    stopSpeech();
    setDeckScope('today');
    setIsArchiveOpen(false);
    setExpandedDateKey(null);
    setCardIndex(0);
    setIsFlipped(false);
    setShuffledIds(null);
  }, [activeLanguage]);

  const { todayCards, nonTodayCards, nonTodayGroups } = useMemo(
    () => partitionFlashcardsByToday(languageCards),
    [languageCards]
  );

  const baseDeck = useMemo(() => {
    if (deckScope === 'today') return todayCards;
    if (deckScope.type === 'non-today-all') return nonTodayCards;
    const matched = nonTodayGroups.find((g) => g.dateKey === deckScope.dateKey);
    return matched ? matched.cards : [];
  }, [deckScope, todayCards, nonTodayCards, nonTodayGroups]);

  const activeDeck = useMemo(() => {
    if (!shuffledIds || shuffledIds.length === 0) return baseDeck;
    const byId = new Map(baseDeck.map((c) => [c.id, c]));
    const ordered: VocabCard[] = [];
    for (const id of shuffledIds) {
      const card = byId.get(id);
      if (card) {
        ordered.push(card);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) {
      ordered.push(remaining);
    }
    return ordered;
  }, [baseDeck, shuffledIds]);

  const safeIndex =
    activeDeck.length > 0
      ? ((cardIndex % activeDeck.length) + activeDeck.length) % activeDeck.length
      : 0;
  const currentCard = activeDeck[safeIndex] ?? null;

  // Auto-speak when changing cards in free flashcard mode
  useEffect(() => {
    if (!autoSpeak || !currentCard || isArchiveOpen) return;
    onSpeakWord(currentCard);
  }, [autoSpeak, currentCard?.id, isArchiveOpen, onSpeakWord]);

  const goPrevCard = useCallback(() => {
    if (activeDeck.length <= 1) return;
    stopSpeech();
    setIsFlipped(false);
    setCardIndex((prev) => (prev - 1 + activeDeck.length) % activeDeck.length);
  }, [activeDeck.length]);

  const goNextCard = useCallback(() => {
    if (activeDeck.length <= 1) return;
    stopSpeech();
    setIsFlipped(false);
    setCardIndex((prev) => (prev + 1) % activeDeck.length);
  }, [activeDeck.length]);

  const handleToggleFlip = useCallback(() => {
    setIsFlipped((f) => !f);
  }, []);

  const handleToggleShuffle = useCallback(() => {
    stopSpeech();
    setIsFlipped(false);
    setCardIndex(0);
    setShuffledIds((prev) =>
      prev ? null : shuffleIdsArray(baseDeck.map((c) => c.id))
    );
  }, [baseDeck]);

  const handleReturnToday = useCallback(() => {
    stopSpeech();
    setDeckScope('today');
    setIsArchiveOpen(false);
    setCardIndex(0);
    setIsFlipped(false);
    setShuffledIds(null);
  }, []);

  const handleOpenNonTodayAll = useCallback(() => {
    stopSpeech();
    setDeckScope({ type: 'non-today-all' });
    setIsArchiveOpen(false);
    setCardIndex(0);
    setIsFlipped(false);
    setShuffledIds(null);
  }, []);

  const handleOpenNonTodayDate = useCallback((dateKey: string, initialIdx = 0) => {
    stopSpeech();
    setDeckScope({ type: 'non-today-date', dateKey });
    setIsArchiveOpen(false);
    setCardIndex(initialIdx);
    setIsFlipped(false);
    setShuffledIds(null);
  }, []);

  // Desktop / Mac keyboard shortcuts for free flashcard browsing
  useEffect(() => {
    if (!isDesktopLayout || isAnyModalOpen || isArchiveOpen || !currentCard) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrevCard();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNextCard();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        onSpeakWord(currentCard);
      } else if (e.key.toLowerCase() === 'e' && currentCard.example) {
        e.preventDefault();
        onSpeakExample(currentCard);
      } else if (e.key.toLowerCase() === 'f' && activeLanguage === 'ja') {
        e.preventDefault();
        onToggleFurigana();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isDesktopLayout,
    isAnyModalOpen,
    isArchiveOpen,
    currentCard,
    activeLanguage,
    goPrevCard,
    goNextCard,
    onSpeakWord,
    onSpeakExample,
    onToggleFurigana,
  ]);

  const todayBadge =
    currentCard && deckScope === 'today' ? getTodayCardBadge(currentCard) : null;

  return (
    <section className="flex-1 min-h-0 w-full max-w-[680px] mx-auto flex flex-col px-[var(--app-px)] pt-1.5 pb-2 lg:py-4 overflow-hidden">
      {/* Top Scope & Action Bar */}
      <div className="shrink-0 flex items-center justify-between gap-2 min-h-[34px]">
        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
          {deckScope === 'today' ? (
            <>
              <span className="px-2.5 py-1 rounded-xl bg-[#007AFF]/12 dark:bg-[#0A84FF]/22 text-[#0066CC] dark:text-[#64D2FF] text-[12px] font-bold inline-flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                <span>今日字卡 {todayCards.length} 張</span>
              </span>
              {currentCard && (
                <span className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
                  第 {safeIndex + 1}/{activeDeck.length} 張
                </span>
              )}
              {todayBadge && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${BADGE_CLS[todayBadge.tone]}`}
                >
                  {todayBadge.label}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[12px] font-bold inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  非當天字卡 ·{' '}
                  {deckScope.type === 'non-today-date' ? deckScope.dateKey : '全部'}
                </span>
              </span>
              {currentCard && (
                <span className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
                  第 {safeIndex + 1}/{activeDeck.length} 張
                </span>
              )}
              <button
                type="button"
                onClick={handleReturnToday}
                className="px-2 py-0.5 rounded-lg bg-black/6 dark:bg-white/12 text-[11.5px] font-semibold text-[#1C1C1E] dark:text-white inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>返回今日</span>
              </button>
            </>
          )}
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onOpenQuiz();
            }}
            className="h-[30px] px-2.5 rounded-xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#64D2FF] text-[11.5px] font-bold inline-flex items-center gap-1"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>{dueCount > 0 ? `去小考 (${dueCount})` : '去小考'}</span>
          </button>

          <button
            type="button"
            disabled={nonTodayCards.length === 0}
            onClick={() => {
              stopSpeech();
              setIsArchiveOpen((open) => !open);
            }}
            className={`h-[30px] px-2.5 rounded-xl text-[11.5px] font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-40 ${
              isArchiveOpen
                ? 'bg-[#FF9500] text-white'
                : 'bg-black/6 dark:bg-white/12 text-[#1C1C1E] dark:text-white'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>非當天 ({nonTodayCards.length})</span>
          </button>
        </div>
      </div>

      {/* Non-Today Explicit Archive Panel */}
      {isArchiveOpen ? (
        <div className="flex-1 min-h-0 flex flex-col pt-2.5 gap-2.5 overflow-hidden">
          <div className="shrink-0 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/5 dark:border-white/10 p-3.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#1C1C1E] dark:text-white">
                非當天字卡（需手動開啟）
              </h2>
              <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                預設僅顯示今天的新字與待考／已考字卡；想回顧其他日期可在此點開，翻看不會改動 1-3-7 小考排程。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsArchiveOpen(false)}
              className="shrink-0 px-3 py-1.5 rounded-xl bg-black/6 dark:bg-white/12 text-[12px] font-semibold text-[#1C1C1E] dark:text-white"
            >
              返回今日字卡
            </button>
          </div>

          {nonTodayCards.length > 0 && (
            <button
              type="button"
              onClick={handleOpenNonTodayAll}
              className="shrink-0 w-full min-h-[44px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[14.5px] flex items-center justify-center gap-2 active:opacity-90"
            >
              <FolderOpen className="w-4 h-4" />
              <span>翻閱全部非當天字卡（{nonTodayCards.length} 張）</span>
            </button>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pb-2">
            {nonTodayGroups.map((group) => {
              const isExpanded = expandedDateKey === group.dateKey;
              return (
                <div
                  key={group.dateKey}
                  className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/5 dark:border-white/10 overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDateKey(isExpanded ? null : group.dateKey)
                      }
                      className="flex-1 min-w-0 flex items-center gap-2 text-left"
                    >
                      <Calendar className="w-4 h-4 text-[#FF9500] shrink-0" />
                      <span className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
                        {group.dateKey}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                        {group.cards.length} 張
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenNonTodayDate(group.dateKey, 0)}
                      className="shrink-0 px-3 py-1.5 rounded-xl bg-[#007AFF]/12 dark:bg-[#0A84FF]/22 text-[#0066CC] dark:text-[#64D2FF] text-[12px] font-bold"
                    >
                      翻這天
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-black/6 dark:border-white/8 divide-y divide-black/5 dark:divide-white/6">
                      {group.cards.map((card, idx) => (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => handleOpenNonTodayDate(group.dateKey, idx)}
                          className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-black/3 dark:hover:bg-white/5"
                        >
                          <span className="text-[13.5px] font-bold text-[#1C1C1E] dark:text-white truncate">
                            {card.language === 'fr'
                              ? formatFrenchDisplayWord(card)
                              : card.word}
                          </span>
                          <span className="text-[12px] text-zinc-500 dark:text-zinc-400 truncate max-w-[50%]">
                            {card.meaningZh}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : !currentCard ? (
        /* Empty Today State */
        <div className="flex-1 min-h-0 flex flex-col justify-between py-3 overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-4">
            <div className="w-16 h-16 rounded-full bg-[#007AFF]/12 text-[#007AFF] dark:text-[#64D2FF] flex items-center justify-center mb-3">
              <Layers className="w-8 h-8" />
            </div>
            <h2 className="text-[20px] font-bold text-[#1C1C1E] dark:text-white mb-1.5">
              {languageCards.length === 0 ? '目前沒有字卡' : '目前沒有當天字卡'}
            </h2>
            <p className="text-[13.5px] text-zinc-500 dark:text-zinc-400 max-w-[300px] leading-relaxed">
              {languageCards.length === 0
                ? '可抽發每日新單字或至「單字庫」新增詞彙，之後隨時都能在這裡自由翻卡。'
                : `今日已完成 ${todayReviewed} 題複習；非當天單字已收合保護，需要翻閱可點擊下方按鈕特別打開。`}
            </p>
          </div>

          <div className="shrink-0 flex flex-col gap-2 pt-2">
            {remainingForActiveLang > 0 && (
              <button
                type="button"
                onClick={onClaimLanguageWords}
                className="w-full min-h-[48px] rounded-2xl bg-[#34C759] dark:bg-[#30D158] text-white font-semibold text-[15px] flex items-center justify-center gap-2 active:opacity-90"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  從外部字庫隨機抽發今日新字 {Math.min(dailyNewPerLang, remainingForActiveLang)} 字
                </span>
              </button>
            )}

            {nonTodayCards.length > 0 && (
              <button
                type="button"
                onClick={() => setIsArchiveOpen(true)}
                className="w-full min-h-[48px] rounded-2xl bg-[#FF9500]/15 dark:bg-[#FF9F0A]/22 text-[#C93400] dark:text-[#FFB340] border border-[#FF9500]/25 font-semibold text-[15px] flex items-center justify-center gap-2 active:opacity-90"
              >
                <FolderOpen className="w-4 h-4" />
                <span>特別點開非當天字卡（{nonTodayCards.length} 張）</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenQuiz}
                className="min-h-[46px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[14.5px] flex items-center justify-center gap-1.5"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>前往每日小考</span>
              </button>
              <button
                type="button"
                onClick={onOpenLockScreen}
                className="min-h-[46px] rounded-2xl bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white font-semibold text-[14.5px] border border-black/8 dark:border-white/10 flex items-center justify-center gap-1.5"
              >
                <Lock className="w-4 h-4 text-[#007AFF] dark:text-[#64D2FF]" />
                <span>鎖定螢幕工具</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Active Free-Flip Flashcard Viewer */
        <>
          <div className="flex-1 min-h-0 py-1.5 flex items-center">
            <Flashcard
              card={currentCard}
              isFlipped={isFlipped}
              showJaFurigana={showJaFurigana}
              speakingTarget={speakingTarget}
              onFlip={handleToggleFlip}
              onSpeakExample={() => onSpeakExample(currentCard)}
            />
          </div>

          <div className="shrink-0 flex flex-col gap-2 pt-1">
            {/* Utility Action Row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSpeakWord(currentCard)}
                className={`flex-1 min-h-[var(--action-btn-h)] rounded-2xl font-semibold text-[15px] flex items-center justify-center gap-2 border transition-colors ${
                  speakingTarget === 'word'
                    ? 'bg-[#007AFF] text-white border-transparent'
                    : 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white border-black/8 dark:border-white/10 active:bg-zinc-100 dark:active:bg-zinc-800'
                }`}
              >
                <Volume2 className="w-5 h-5" />
                <span>單字發音</span>
              </button>

              {activeLanguage === 'ja' && !isFlipped && (
                <button
                  type="button"
                  onClick={onToggleFurigana}
                  className="min-h-[var(--action-btn-h)] px-3.5 rounded-2xl font-semibold text-[13.5px] flex items-center justify-center gap-1.5 bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10 active:bg-zinc-100 dark:active:bg-zinc-800"
                >
                  {showJaFurigana ? (
                    <>
                      <EyeOff className="w-4 h-4 text-zinc-500" />
                      <span>隱藏假名</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4 text-[#007AFF]" />
                      <span>顯示假名</span>
                    </>
                  )}
                </button>
              )}

              {isFlipped && currentCard.example && (
                <button
                  type="button"
                  onClick={() => onSpeakExample(currentCard)}
                  className={`flex-1 min-h-[var(--action-btn-h)] rounded-2xl font-semibold text-[15px] flex items-center justify-center gap-2 border transition-colors ${
                    speakingTarget === 'example'
                      ? 'bg-[#007AFF] text-white border-transparent'
                      : 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white border-black/8 dark:border-white/10 active:bg-zinc-100 dark:active:bg-zinc-800'
                  }`}
                >
                  <Volume2 className="w-5 h-5" />
                  <span>例句發音</span>
                </button>
              )}

              {activeDeck.length > 1 && (
                <button
                  type="button"
                  onClick={handleToggleShuffle}
                  aria-label={shuffledIds ? '恢復原本順序' : '隨機洗牌順序'}
                  title={shuffledIds ? '恢復原本順序' : '隨機洗牌順序'}
                  className={`min-h-[var(--action-btn-h)] px-3.5 rounded-2xl font-semibold text-[13px] flex items-center justify-center gap-1 border transition-colors ${
                    shuffledIds
                      ? 'bg-[#007AFF]/14 text-[#007AFF] border-[#007AFF]/25 dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]'
                      : 'bg-white dark:bg-[#1C1C1E] text-zinc-600 dark:text-zinc-300 border-black/8 dark:border-white/10'
                  }`}
                >
                  {shuffledIds ? (
                    <RotateCcw className="w-4 h-4" />
                  ) : (
                    <Shuffle className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {shuffledIds ? '恢復順序' : '隨機'}
                  </span>
                </button>
              )}
            </div>

            {/* Free Flip & Prev / Next Navigation Row (does not alter 1-3-7 SRS) */}
            <div className="grid grid-cols-[1fr_2fr_1fr] gap-2">
              <button
                type="button"
                disabled={activeDeck.length <= 1}
                onClick={goPrevCard}
                className="min-h-[var(--rating-btn-h)] rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/8 dark:border-white/10 text-[#1C1C1E] dark:text-white font-semibold text-[14.5px] flex items-center justify-center gap-1 disabled:opacity-40 active:bg-zinc-100 dark:active:bg-zinc-800"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>上一張</span>
              </button>

              <button
                type="button"
                onClick={handleToggleFlip}
                className="min-h-[var(--rating-btn-h)] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[16px] shadow-sm active:opacity-90 transition-opacity flex items-center justify-center gap-2"
              >
                <span>{isFlipped ? '翻回正面' : '顯示答案'}</span>
                <kbd className="hidden lg:inline-block text-[11px] px-1.5 py-0.5 rounded bg-white/20 font-mono">
                  Space
                </kbd>
              </button>

              <button
                type="button"
                disabled={activeDeck.length <= 1}
                onClick={goNextCard}
                className="min-h-[var(--rating-btn-h)] rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/8 dark:border-white/10 text-[#1C1C1E] dark:text-white font-semibold text-[14.5px] flex items-center justify-center gap-1 disabled:opacity-40 active:bg-zinc-100 dark:active:bg-zinc-800"
              >
                <span>下一張</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
