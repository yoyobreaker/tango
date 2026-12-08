import { CheckCircle2, Eye, EyeOff, Lock, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import type { Language, ReviewRating, VocabCard } from '../types/vocab';
import { previewIntervals } from '../utils/srs';
import { Flashcard } from './Flashcard';

interface StudyViewProps {
  activeLanguage: Language;
  currentCard: VocabCard | null;
  dueCount: number;
  totalLanguageCards: number;
  todayReviewed: number;
  isPracticeMode: boolean;
  isFlipped: boolean;
  showJaFurigana: boolean;
  speakingTarget: 'word' | 'example' | null;
  remainingForActiveLang: number;
  dailyNewPerLang: number;
  onFlip: () => void;
  onRate: (rating: ReviewRating) => void;
  onSpeakWord: () => void;
  onSpeakExample: () => void;
  onToggleFurigana: () => void;
  onStartPracticeAll: () => void;
  onClaimLanguageWords: () => void;
  onOpenLockScreen: () => void;
}

const RATING_STYLES: Array<{
  rating: ReviewRating;
  label: string;
  cls: string;
}> = [
  {
    rating: 'again',
    label: '忘記',
    cls: 'bg-[#FF3B30]/12 text-[#D70015] dark:bg-[#FF453A]/20 dark:text-[#FF6961] active:bg-[#FF3B30]/22',
  },
  {
    rating: 'hard',
    label: '模糊',
    cls: 'bg-[#FF9500]/14 text-[#C93400] dark:bg-[#FF9F0A]/22 dark:text-[#FFB340] active:bg-[#FF9500]/24',
  },
  {
    rating: 'good',
    label: '記得',
    cls: 'bg-[#007AFF]/12 text-[#0066CC] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF] active:bg-[#007AFF]/22',
  },
  {
    rating: 'easy',
    label: '簡單',
    cls: 'bg-[#34C759]/14 text-[#248A3D] dark:bg-[#30D158]/22 dark:text-[#30D158] active:bg-[#34C759]/24',
  },
];

export function StudyView({
  activeLanguage,
  currentCard,
  dueCount,
  totalLanguageCards,
  todayReviewed,
  isPracticeMode,
  isFlipped,
  showJaFurigana,
  speakingTarget,
  remainingForActiveLang,
  dailyNewPerLang,
  onFlip,
  onRate,
  onSpeakWord,
  onSpeakExample,
  onToggleFurigana,
  onStartPracticeAll,
  onClaimLanguageWords,
  onOpenLockScreen,
}: StudyViewProps) {
  const completedCount = Math.max(0, totalLanguageCards - dueCount);
  const progressPct =
    totalLanguageCards > 0 ? Math.round((completedCount / totalLanguageCards) * 100) : 100;

  if (!currentCard) {
    return (
      <section className="flex-1 min-h-0 w-full max-w-[680px] mx-auto flex flex-col justify-between px-[var(--app-px)] py-3 overflow-hidden">
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-4">
          <div className="w-16 h-16 rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center mb-3">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="text-[22px] font-bold text-[#1C1C1E] dark:text-white mb-1.5">
            {totalLanguageCards === 0 ? '目前沒有單字' : '今日複習已完成！'}
          </h2>
          <p className="text-[14px] text-zinc-500 dark:text-zinc-400 max-w-[270px] leading-relaxed">
            {totalLanguageCards === 0
              ? '請切換到「單字庫」新增或匯入單字開始背誦。'
              : `今天已完成 ${todayReviewed} 次複習，間隔重複演算法已為你排好下次複習時間。`}
          </p>
        </div>

        {/* Thumb-friendly bottom buttons */}
        <div className="shrink-0 flex flex-col gap-2 pt-2">
          {remainingForActiveLang > 0 && (
            <button
              type="button"
              onClick={onClaimLanguageWords}
              className="w-full min-h-[48px] rounded-2xl bg-[#34C759] dark:bg-[#30D158] text-white font-semibold text-[15.5px] flex items-center justify-center gap-2 active:opacity-90"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                從外部字庫隨機抽發 {Math.min(dailyNewPerLang, remainingForActiveLang)} 字（可抽 {remainingForActiveLang}）
              </span>
            </button>
          )}
          {totalLanguageCards > 0 && (
            <button
              type="button"
              onClick={onStartPracticeAll}
              className="w-full min-h-[48px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[15.5px] flex items-center justify-center gap-2 active:opacity-90"
            >
              <RotateCcw className="w-4 h-4" />
              <span>自由複習全部 ({totalLanguageCards})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenLockScreen}
            className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white font-semibold text-[15px] border border-black/8 dark:border-white/10 flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4 text-[#007AFF] dark:text-[#64D2FF]" />
            <span>開啟常駐鎖定螢幕工具</span>
          </button>
        </div>
      </section>
    );
  }

  const intervals = previewIntervals(currentCard.srs);

  return (
    <section className="flex-1 min-h-0 w-full max-w-[680px] mx-auto flex flex-col px-[var(--app-px)] pt-1.5 pb-2 lg:py-4 overflow-hidden">
      {/* Slim Status Strip */}
      <div className="shrink-0 flex items-center gap-2.5 h-6">
        <div className="flex-1 h-1.5 rounded-full bg-black/8 dark:bg-white/12 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#007AFF] dark:bg-[#0A84FF] transition-all duration-300"
            style={{ width: `${isPracticeMode ? 100 : progressPct}%` }}
          />
        </div>
        <div className="shrink-0 text-[12px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
          {isPracticeMode ? (
            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 font-semibold text-[11px]">
              自由練習
            </span>
          ) : (
            <span>待複習 {dueCount}</span>
          )}
          <span>·</span>
          <span>今日 {todayReviewed}</span>
        </div>
      </div>

      {/* Flashcard Area */}
      <div className="flex-1 min-h-0 py-1.5 flex items-center">
        <Flashcard
          card={currentCard}
          isFlipped={isFlipped}
          showJaFurigana={showJaFurigana}
          speakingTarget={speakingTarget}
          onFlip={onFlip}
          onSpeakExample={onSpeakExample}
        />
      </div>

      {/* Thumb Zone: All buttons >= 48px height in bottom half */}
      <div className="shrink-0 flex flex-col gap-2 pt-1">
        {/* Utility Action Row (>=48px) */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSpeakWord}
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
              className="min-h-[var(--action-btn-h)] px-4 rounded-2xl font-semibold text-[14px] flex items-center justify-center gap-1.5 bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10 active:bg-zinc-100 dark:active:bg-zinc-800"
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
              onClick={onSpeakExample}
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
        </div>

        {/* Primary Action / SRS Feedback Row (>=52px) */}
        {!isFlipped ? (
          <button
            type="button"
            onClick={onFlip}
            className="w-full min-h-[var(--rating-btn-h)] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[17px] shadow-sm active:opacity-90 transition-opacity flex items-center justify-center gap-2"
          >
            <span>顯示答案</span>
            <kbd className="hidden lg:inline-block text-[11px] px-1.5 py-0.5 rounded bg-white/20 font-mono">
              Space
            </kbd>
          </button>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {RATING_STYLES.map(({ rating, label, cls }, idx) => (
              <button
                key={rating}
                type="button"
                onClick={() => onRate(rating)}
                className={`min-h-[var(--rating-btn-h)] rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors ${cls}`}
              >
                <span className="text-[15px] font-bold leading-tight">
                  {label}
                  <kbd className="hidden lg:inline-block ml-1 text-[10px] opacity-60 font-mono">
                    {idx + 1}
                  </kbd>
                </span>
                <span className="text-[11px] font-semibold opacity-85 leading-tight">
                  {intervals[rating]}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
