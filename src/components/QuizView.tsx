import {
  BookMarked,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  Newspaper,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  ExternalWordItem,
  Language,
  MorningQuizPack,
  RecentAnswerRecord,
  SRSData,
  VocabCard,
} from '../types/vocab';
import { computeAdaptiveProfile } from '../utils/dailyDrop';
import type { QuizPackStats } from '../utils/quizPack';
import { getLocalDateKey } from '../utils/storage';
import {
  buildQuizQuestions,
  getStageBreakdown,
  type QuizMode,
  type QuizOption,
  type QuizQuestion,
  type QuizScope,
} from '../utils/quiz';
import { formatFrenchDisplayWord, stopSpeech } from '../utils/speech';
import { getStageLabel } from '../utils/srs';

interface QuizAnswerOutcome {
  nextSrs: SRSData;
  scheduleChanged: boolean;
  summaryZh: string;
}

interface QuizViewProps {
  activeLanguage: Language;
  languageCards: VocabCard[];
  wordBankPool: ExternalWordItem[];
  recentOutcomes: RecentAnswerRecord[];
  todayReviewed: number;
  showJaFurigana: boolean;
  isDesktopLayout: boolean;
  isAnyModalOpen: boolean;
  speakingTarget: 'word' | 'example' | null;
  remainingForActiveLang: number;
  dailyNewPerLang: number;
  morningQuizPack: MorningQuizPack | null;
  quizPackStats: QuizPackStats;
  onRepackQuizNow: () => void;
  onSpeakWord: (card: VocabCard) => void;
  onSubmitAnswer: (cardId: string, isCorrect: boolean, wasDue: boolean) => QuizAnswerOutcome;
  onClaimLanguageWords: () => void;
  onOpenFlashcards: () => void;
  onOpenJaNews?: () => void;
  onOpenFrArticles?: () => void;
}

interface QuizResultItem {
  card: VocabCard;
  isCorrect: boolean;
  wasDue: boolean;
  isMasteredRecall: boolean;
  nextSrs: SRSData;
  summaryZh: string;
}

const MODE_OPTIONS: Array<{ id: QuizMode; label: string }> = [
  { id: 'word-to-zh', label: '看字選義' },
  { id: 'zh-to-word', label: '看義選字' },
  { id: 'listen', label: '聽音辨字' },
];

function renderJapaneseText(card: VocabCard, showFurigana: boolean): ReactNode {
  if (!showFurigana) return <span>{card.word}</span>;
  if (card.furigana && card.furigana.includes('[')) {
    const parts: ReactNode[] = [];
    const regex = /([^\[\]\s]+)\[([^\]]+)\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let idx = 0;

    while ((match = regex.exec(card.furigana)) !== null) {
      if (match.index > lastIndex) {
        parts.push(<span key={`t-${idx++}`}>{card.furigana.slice(lastIndex, match.index)}</span>);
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

function renderFrenchWord(card: VocabCard): ReactNode {
  const article = (card.article ?? '').trim();
  const isMasc = card.gender === 'm';
  const isFem = card.gender === 'f';
  const articleCls = isMasc
    ? 'text-[#007AFF] dark:text-[#64D2FF]'
    : isFem
      ? 'text-[#FF2D55] dark:text-[#FF6482]'
      : 'text-zinc-500 dark:text-zinc-400';
  const needsSpace = article && !article.endsWith("'") && !article.endsWith('’');

  return (
    <span className="text-[30px] font-bold leading-tight tracking-tight">
      {article && (
        <span className={`${articleCls} font-extrabold`}>
          {article}
          {needsSpace ? ' ' : ''}
        </span>
      )}
      <span className="text-[#1C1C1E] dark:text-white">{card.word}</span>
    </span>
  );
}

export function QuizView({
  activeLanguage,
  languageCards,
  wordBankPool,
  recentOutcomes,
  todayReviewed,
  showJaFurigana,
  isDesktopLayout,
  isAnyModalOpen,
  speakingTarget,
  remainingForActiveLang,
  dailyNewPerLang,
  morningQuizPack,
  quizPackStats,
  onRepackQuizNow,
  onSpeakWord,
  onSubmitAnswer,
  onClaimLanguageWords,
  onOpenFlashcards,
  onOpenJaNews,
  onOpenFrArticles,
}: QuizViewProps) {
  const [mode, setMode] = useState<QuizMode>('word-to-zh');
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [currentOutcome, setCurrentOutcome] = useState<QuizAnswerOutcome | null>(null);
  const [results, setResults] = useState<QuizResultItem[]>([]);
  const [isFinished, setIsFinished] = useState(false);

  const breakdown = useMemo(() => getStageBreakdown(languageCards), [languageCards]);
  const newsCards = useMemo(
    () => languageCards.filter((c) => c.topic === '朝日新聞'),
    [languageCards]
  );
  const adaptiveProfile = useMemo(() => computeAdaptiveProfile(recentOutcomes), [recentOutcomes]);

  // Reset active session if user switches language
  useEffect(() => {
    stopSpeech();
    setQuestions(null);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setCurrentOutcome(null);
    setResults([]);
    setIsFinished(false);
  }, [activeLanguage]);

  const currentQuestion =
    questions && !isFinished && currentIndex < questions.length
      ? questions[currentIndex]
      : null;

  // Auto-play audio in listening mode when advancing questions
  useEffect(() => {
    if (!currentQuestion || mode !== 'listen' || selectedOptionId !== null) return;
    onSpeakWord(currentQuestion.card);
  }, [currentQuestion?.card.id, currentIndex, mode, selectedOptionId, onSpeakWord]);

  const startSession = (scope: QuizScope, forcedCards?: VocabCard[]) => {
    stopSpeech();
    const built = buildQuizQuestions(
      languageCards,
      activeLanguage,
      mode,
      scope,
      10,
      Date.now(),
      forcedCards,
      wordBankPool
    );
    if (built.length === 0) return;
    setQuestions(built);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setCurrentOutcome(null);
    setResults([]);
    setIsFinished(false);
  };

  const exitSession = () => {
    stopSpeech();
    setQuestions(null);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setCurrentOutcome(null);
    setResults([]);
    setIsFinished(false);
  };

  const handleSelectOption = useCallback(
    (option: QuizOption) => {
      if (!currentQuestion || selectedOptionId !== null) return;
      setSelectedOptionId(option.id);
      const outcome = onSubmitAnswer(
        currentQuestion.card.id,
        option.isCorrect,
        currentQuestion.wasDue
      );
      setCurrentOutcome(outcome);
      setResults((prev) => [
        ...prev,
        {
          card: currentQuestion.card,
          isCorrect: option.isCorrect,
          wasDue: currentQuestion.wasDue,
          isMasteredRecall: currentQuestion.isMasteredRecall,
          nextSrs: outcome.nextSrs,
          summaryZh: outcome.summaryZh,
        },
      ]);
    },
    [currentQuestion, selectedOptionId, onSubmitAnswer]
  );

  const handleNext = useCallback(() => {
    stopSpeech();
    if (!questions) return;
    if (currentIndex + 1 >= questions.length) {
      setIsFinished(true);
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setSelectedOptionId(null);
    setCurrentOutcome(null);
  }, [questions, currentIndex]);

  // Desktop / Mac keyboard shortcuts for QuizView
  useEffect(() => {
    if (!isDesktopLayout || isAnyModalOpen || !currentQuestion) return;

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

      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        onSpeakWord(currentQuestion.card);
        return;
      }

      if (selectedOptionId === null) {
        const idx = ['1', '2', '3', '4'].indexOf(e.key);
        if (idx !== -1 && currentQuestion.options[idx]) {
          e.preventDefault();
          handleSelectOption(currentQuestion.options[idx]);
        }
      } else if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isDesktopLayout,
    isAnyModalOpen,
    currentQuestion,
    selectedOptionId,
    handleSelectOption,
    handleNext,
    onSpeakWord,
  ]);

  // ========================
  // 1. Summary Screen
  // ========================
  if (questions && isFinished) {
    const correctCount = results.filter((r) => r.isCorrect).length;
    const totalCount = results.length;
    const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const wrongCards = results.filter((r) => !r.isCorrect).map((r) => r.card);
    const masteredCount = results.filter(
      (r) => r.isCorrect && r.nextSrs.intervalDays >= 7
    ).length;

    return (
      <section className="flex-1 min-h-0 w-full max-w-[680px] mx-auto flex flex-col px-[var(--app-px)] py-3 overflow-hidden">
        <div className="shrink-0 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/5 dark:border-white/10 p-4 text-center shadow-xs">
          <div className="text-[12px] font-semibold text-[#007AFF] dark:text-[#64D2FF]">
            小考結算 · {activeLanguage.toUpperCase()}
          </div>
          <div className="text-[32px] font-extrabold text-[#1C1C1E] dark:text-white mt-0.5">
            {correctCount} / {totalCount}
            <span className="text-[18px] font-bold text-zinc-500 dark:text-zinc-400 ml-2">
              ({accuracy}%)
            </span>
          </div>
          <div className="text-[12.5px] text-zinc-500 dark:text-zinc-400 mt-1">
            {wrongCards.length === 0
              ? `全對！已依 1-3-7 記憶曲線安排下次小考（含 ${masteredCount} 個熟記追蹤）`
              : `答對 ${correctCount} 題推進排程 · 答錯 ${wrongCards.length} 題退回重走 1-3-7`}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto py-2.5 space-y-2">
          {results.map((item, idx) => (
            <div
              key={`${item.card.id}-${idx}`}
              className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/5 dark:border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex items-center gap-2.5">
                {item.isCorrect ? (
                  <CheckCircle2 className="w-5 h-5 text-[#34C759] shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-[#FF3B30] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-[#1C1C1E] dark:text-white truncate">
                    {item.card.language === 'fr'
                      ? formatFrenchDisplayWord(item.card)
                      : item.card.word}
                  </div>
                  <div className="text-[12px] text-zinc-500 dark:text-zinc-400 truncate">
                    {item.card.meaningZh}
                  </div>
                </div>
              </div>
              <span
                className={`shrink-0 px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
                  item.isCorrect
                    ? 'bg-[#34C759]/14 text-[#248A3D] dark:text-[#30D158]'
                    : 'bg-[#FF3B30]/12 text-[#D70015] dark:text-[#FF6961]'
                }`}
              >
                {getStageLabel(item.nextSrs)}
              </span>
            </div>
          ))}
        </div>

        <div className="shrink-0 flex flex-col gap-2 pt-1">
          {breakdown.dueTotal > 0 && (
            <button
              type="button"
              onClick={() => startSession('strict-due')}
              className="w-full min-h-[48px] rounded-2xl bg-[#34C759] dark:bg-[#30D158] text-white font-semibold text-[15px] flex items-center justify-center gap-1.5 active:opacity-90"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>繼續下一輪今日小考（尚餘 {breakdown.dueTotal} 題）</span>
            </button>
          )}
          {wrongCards.length > 0 && (
            <button
              type="button"
              onClick={() => startSession('strict-due', wrongCards)}
              className="w-full min-h-[48px] rounded-2xl bg-[#FF9500] text-white font-semibold text-[15px] flex items-center justify-center gap-1.5 active:opacity-90"
            >
              <RotateCcw className="w-4 h-4" />
              <span>錯題立刻重考（{wrongCards.length} 題）</span>
            </button>
          )}
          <button
            type="button"
            onClick={exitSession}
            className="w-full min-h-[48px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[15px] active:opacity-90"
          >
            返回每日小考
          </button>
        </div>
      </section>
    );
  }

  // ========================
  // 2. Active Question Screen
  // ========================
  if (currentQuestion) {
    const q = currentQuestion;
    const isAnswered = selectedOptionId !== null;
    const stageText = q.isMasteredRecall ? '熟記回訪' : getStageLabel(q.card.srs);

    return (
      <section className="flex-1 min-h-0 w-full max-w-[680px] mx-auto flex flex-col px-[var(--app-px)] pt-1.5 pb-2 lg:py-4 overflow-hidden">
        {/* Progress & Stage Strip */}
        <div className="shrink-0 flex items-center justify-between gap-2 h-7">
          <div className="flex items-center gap-2">
            <span className="text-[12.5px] font-bold text-[#1C1C1E] dark:text-white">
              第 {currentIndex + 1}/{questions!.length} 題
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                q.isMasteredRecall
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]'
              }`}
            >
              {stageText}
            </span>
          </div>
          <button
            type="button"
            onClick={exitSession}
            className="px-2.5 py-1 rounded-lg text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 bg-black/5 dark:bg-white/10"
          >
            結束
          </button>
        </div>

        {/* Prompt Card */}
        <div className="shrink-0 mt-1.5 rounded-[22px] bg-white dark:bg-[#1C1C1E] border border-black/5 dark:border-white/10 p-4 shadow-xs flex flex-col items-center justify-center text-center min-h-[126px]">
          {mode === 'word-to-zh' && (
            <>
              {q.card.language === 'fr' && renderFrenchWord(q.card)}
              {q.card.language === 'ja' && (
                <div className="text-[30px] font-bold text-[#1C1C1E] dark:text-white leading-snug">
                  {renderJapaneseText(q.card, showJaFurigana)}
                </div>
              )}
              {q.card.language === 'en' && (
                <div>
                  <div className="text-[30px] font-bold text-[#1C1C1E] dark:text-white leading-tight">
                    {q.card.word}
                  </div>
                  {q.card.phonetic && (
                    <div className="text-[14px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {q.card.phonetic}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => onSpeakWord(q.card)}
                className={`mt-2.5 px-3.5 h-[32px] rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 ${
                  speakingTarget === 'word'
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#007AFF] dark:text-[#64D2FF]'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>發音提示</span>
              </button>
            </>
          )}

          {mode === 'zh-to-word' && (
            <div className="space-y-1.5">
              {q.card.pos && (
                <span className="inline-block px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-[11.5px] font-semibold text-zinc-500 dark:text-zinc-300">
                  {q.card.pos}
                </span>
              )}
              <div className="text-[22px] font-bold text-[#1C1C1E] dark:text-white leading-snug">
                {q.card.meaningZh}
              </div>
            </div>
          )}

          {mode === 'listen' && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onSpeakWord(q.card)}
                className={`px-5 min-h-[48px] rounded-2xl text-[15px] font-bold inline-flex items-center gap-2 transition-colors ${
                  speakingTarget === 'word'
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]'
                }`}
              >
                <Volume2 className="w-5 h-5" />
                <span>點擊重聽發音</span>
              </button>
              <div className="text-[12px] text-zinc-500 dark:text-zinc-400">
                聽發音並選出正確單字{isAnswered ? `：${q.card.meaningZh}` : ''}
              </div>
            </div>
          )}
        </div>

        {/* 4 Option Buttons */}
        <div className="flex-1 min-h-0 flex flex-col justify-center py-2 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {q.options.map((opt, idx) => {
            const isSelected = selectedOptionId === opt.id;
            let btnCls =
              'bg-white dark:bg-[#1C1C1E] border-black/8 dark:border-white/10 text-[#1C1C1E] dark:text-white';
            if (isAnswered) {
              if (opt.isCorrect) {
                btnCls =
                  'bg-[#34C759]/15 border-[#34C759] text-[#1D7A34] dark:text-[#30D158]';
              } else if (isSelected) {
                btnCls =
                  'bg-[#FF3B30]/14 border-[#FF3B30] text-[#D70015] dark:text-[#FF6961]';
              } else {
                btnCls =
                  'bg-white/60 dark:bg-[#1C1C1E]/60 border-black/5 dark:border-white/5 text-zinc-400 dark:text-zinc-500';
              }
            }

            return (
              <button
                key={opt.id}
                type="button"
                disabled={isAnswered}
                onClick={() => handleSelectOption(opt)}
                className={`w-full min-h-[48px] px-3.5 py-2 rounded-2xl border text-left flex items-center justify-between gap-2 transition-colors ${btnCls}`}
              >
                <span className="text-[15px] font-bold leading-snug flex items-center gap-2 min-w-0">
                  <kbd className="hidden lg:inline-flex w-5 h-5 items-center justify-center rounded-md bg-black/6 dark:bg-white/10 text-[11px] font-mono shrink-0">
                    {idx + 1}
                  </kbd>
                  <span className="truncate">{opt.primary}</span>
                </span>
                {opt.secondary && (
                  <span className="text-[12px] font-medium opacity-75 shrink-0">
                    {opt.secondary}
                  </span>
                )}
              </button>
            );
          })}
          </div>
        </div>

        {/* Answer Feedback & Next Button */}
        {isAnswered && currentOutcome && (
          <div className="shrink-0 space-y-2 pt-0.5">
            <div
              className={`rounded-xl px-3 py-2 text-[12.5px] font-semibold ${
                results[results.length - 1]?.isCorrect
                  ? 'bg-[#34C759]/14 text-[#1D7A34] dark:text-[#30D158]'
                  : 'bg-[#FF3B30]/12 text-[#D70015] dark:text-[#FF6961]'
              }`}
            >
              <div>{currentOutcome.summaryZh}</div>
              {q.card.example && (
                <div className="text-[11.5px] font-normal text-zinc-600 dark:text-zinc-300 mt-0.5 truncate">
                  {q.card.example}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleNext}
              className="w-full min-h-[48px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[15.5px] active:opacity-90 flex items-center justify-center gap-2"
            >
              <span>{currentIndex + 1 >= questions!.length ? '查看小考成績' : '下一題'}</span>
              <kbd className="hidden lg:inline-block text-[11px] px-1.5 py-0.5 rounded bg-white/20 font-mono">
                Enter
              </kbd>
            </button>
          </div>
        )}
      </section>
    );
  }

  // ========================
  // 3. Lobby Screen
  // ========================
  const stagePills = [
    { label: '新字/重來', count: breakdown.stage0, cls: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200' },
    { label: '1天階', count: breakdown.stage1, cls: 'bg-amber-500/14 text-amber-700 dark:text-amber-300' },
    { label: '3天階', count: breakdown.stage2, cls: 'bg-orange-500/14 text-orange-700 dark:text-orange-300' },
    { label: '7天熟記', count: breakdown.stage3, cls: 'bg-[#007AFF]/12 text-[#007AFF] dark:text-[#64D2FF]' },
    { label: '14–21天回訪', count: breakdown.stage4, cls: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300' },
  ];

  return (
    <section className="flex-1 min-h-0 w-full max-w-[680px] mx-auto flex flex-col justify-between px-[var(--app-px)] py-3 lg:py-4 overflow-y-auto gap-3">
      <div className="space-y-3">
        {/* 1-3-7 Ladder Dashboard */}
        <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/5 dark:border-white/10 p-3.5 space-y-2.5">
          {/* 今日每日複習狀態列 */}
          <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 bg-black/[0.03] dark:bg-white/[0.05]">
            <span
              className={`text-[12px] font-bold ${
                breakdown.dueTotal === 0
                  ? 'text-[#248A3D] dark:text-[#30D158]'
                  : 'text-[#007AFF] dark:text-[#64D2FF]'
              }`}
            >
              {breakdown.dueTotal === 0
                ? '今日複習已完成 ✓'
                : `今日待小考 ${breakdown.dueTotal} 題`}
            </span>
            <span className="text-[11.5px] font-semibold text-zinc-500 dark:text-zinc-400">
              今日已完成 {todayReviewed} 題
            </span>
          </div>

          {/* 08:00 AM Quiz Pack Status Strip */}
          {(() => {
            const todayKey = getLocalDateKey();
            const isPackedToday = morningQuizPack?.packDate === todayKey;
            const langPack = quizPackStats.byLang[activeLanguage];
            return (
              <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 bg-[#007AFF]/8 dark:bg-[#0A84FF]/14">
                <span className="text-[11.5px] font-semibold text-[#007AFF] dark:text-[#64D2FF] truncate">
                  {isPackedToday
                    ? `⏰ 08:00 考包：本語剩 ${langPack.remaining}/${langPack.total} · 全部剩 ${quizPackStats.remaining} 題`
                    : `將於 08:00 自動打包（目前預排 ${breakdown.dueTotal} 題）`}
                </span>
                <button
                  type="button"
                  onClick={onRepackQuizNow}
                  className="shrink-0 px-2 py-0.5 rounded-lg bg-white dark:bg-[#2C2C2E] text-[#007AFF] dark:text-[#64D2FF] text-[11px] font-bold shadow-2xs"
                >
                  {isPackedToday ? '重整考包' : '立即打包'}
                </button>
              </div>
            );
          })()}

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-[#007AFF] dark:text-[#64D2FF]" />
              <h2 className="text-[14.5px] font-bold text-[#1C1C1E] dark:text-white">
                每日複習小考 · 1-3-7 階梯
              </h2>
            </div>
            <span className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
              共 {languageCards.length} 字
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {stagePills.map((p) => (
              <div
                key={p.label}
                className={`rounded-xl py-2 px-1 text-center ${p.cls}`}
              >
                <div className="text-[16px] font-extrabold leading-tight">{p.count}</div>
                <div className="text-[10px] font-semibold mt-0.5 leading-tight">{p.label}</div>
              </div>
            ))}
          </div>

          <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
            嚴格依 <strong>1 → 3 → 7 天</strong> 推進；熟記後仍會於 <strong>14 天與每 21 天</strong> 自動回來回訪，答錯即退回重走 1-3-7。
          </p>

          <div className="rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[#1C1C1E] dark:text-white">
              抽發策略：{adaptiveProfile.labelZh}
              {adaptiveProfile.sampleCount > 0
                ? ` · 近 ${adaptiveProfile.sampleCount} 題 ${Math.round(adaptiveProfile.recentAccuracy * 100)}%`
                : ''}
            </span>
            <span className="text-zinc-500 dark:text-zinc-400 truncate">
              {adaptiveProfile.mode === 'expand'
                ? '優先跨主題拓展'
                : adaptiveProfile.mode === 'consolidate'
                  ? '補強基礎高頻'
                  : '均衡分散主題'}
            </span>
          </div>
        </div>

        {/* Mastered Recall Callout */}
        {breakdown.masteredRecallDue > 0 && (
          <div className="rounded-2xl bg-emerald-500/14 border border-emerald-500/25 px-3.5 py-2.5 text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
            有 {breakdown.masteredRecallDue} 個已熟記單字到回訪日，回來接受複習考驗囉！
          </div>
        )}

        {/* Quiz Mode Selector */}
        <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/5 dark:border-white/10 p-3.5 space-y-2">
          <div className="text-[12.5px] font-semibold text-zinc-500 dark:text-zinc-400">
            選擇小考題型
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-0.5 rounded-xl bg-black/5 dark:bg-white/8">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`h-[36px] rounded-[10px] text-[13px] font-semibold transition-colors ${
                  mode === opt.id
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Thumb-Zone Actions */}
      <div className="shrink-0 flex flex-col gap-2 pt-1">
        <button
          type="button"
          disabled={breakdown.dueTotal === 0}
          onClick={() => startSession('strict-due')}
          className="w-full min-h-[48px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] disabled:opacity-45 text-white font-semibold text-[15px] active:opacity-90"
        >
          {breakdown.dueTotal === 0
            ? '今日複習小考已完成（1-3-7 等待中）'
            : breakdown.dueTotal > 10
              ? `開始今日複習小考（本輪 10 / 共 ${breakdown.dueTotal} 題）`
              : `開始今日複習小考（到期 ${breakdown.dueTotal} 題）`}
        </button>

        {languageCards.length > 0 && (
          <button
            type="button"
            onClick={() => startSession('mixed-recall')}
            className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white font-semibold text-[14.5px] border border-black/8 dark:border-white/10 active:opacity-90"
          >
            綜合＋熟記回訪抽考（最多 {Math.min(10, languageCards.length)} 題）
          </button>
        )}

        {activeLanguage === 'ja' && newsCards.length > 0 && (
          <button
            type="button"
            onClick={() => startSession('mixed-recall', newsCards)}
            className="w-full min-h-[46px] rounded-2xl bg-[#FF9500]/14 dark:bg-[#FF9F0A]/22 text-[#C93400] dark:text-[#FFB340] font-semibold text-[14px] border border-[#FF9500]/25 active:opacity-90"
          >
            朝日新聞單字專考（已收錄 {newsCards.length} 詞）
          </button>
        )}

        {breakdown.dueTotal === 0 && remainingForActiveLang > 0 && (
          <button
            type="button"
            onClick={onClaimLanguageWords}
            className="w-full min-h-[48px] rounded-2xl bg-[#34C759] dark:bg-[#30D158] text-white font-semibold text-[14.5px] flex items-center justify-center gap-1.5 active:opacity-90"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              從外部字庫隨機抽發 {Math.min(dailyNewPerLang, remainingForActiveLang)} 字（可抽 {remainingForActiveLang}）
            </span>
          </button>
        )}

        <div
          className={`grid gap-2 ${
            (activeLanguage === 'ja' && onOpenJaNews) ||
            (activeLanguage === 'fr' && onOpenFrArticles)
              ? 'grid-cols-2'
              : 'grid-cols-1'
          }`}
        >
          <button
            type="button"
            onClick={onOpenFlashcards}
            className="min-h-[40px] rounded-xl bg-black/5 dark:bg-white/8 text-zinc-700 dark:text-zinc-200 font-semibold text-[13px] flex items-center justify-center gap-1.5 active:opacity-80"
          >
            <Layers className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#64D2FF]" />
            <span>隨時翻今日字卡</span>
          </button>
          {activeLanguage === 'ja' && onOpenJaNews && (
            <button
              type="button"
              onClick={onOpenJaNews}
              className="min-h-[40px] rounded-xl bg-black/5 dark:bg-white/8 text-zinc-700 dark:text-zinc-200 font-semibold text-[13px] flex items-center justify-center gap-1.5 active:opacity-80"
            >
              <Newspaper className="w-3.5 h-3.5 text-[#FF9500]" />
              <span>每日朝日新聞</span>
            </button>
          )}
          {activeLanguage === 'fr' && onOpenFrArticles && (
            <button
              type="button"
              onClick={onOpenFrArticles}
              className="min-h-[40px] rounded-xl bg-black/5 dark:bg-white/8 text-zinc-700 dark:text-zinc-200 font-semibold text-[13px] flex items-center justify-center gap-1.5 active:opacity-80"
            >
              <BookMarked className="w-3.5 h-3.5 text-[#FF2D55]" />
              <span>每日法文議題</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
