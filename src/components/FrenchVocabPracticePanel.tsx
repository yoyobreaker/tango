import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  FrenchArticleReviewProgress,
  FrenchArticleVocabItem,
  FrenchTopicArticle,
  FrenchVocabOption,
  FrenchVocabQuestion,
  FrenchVocabQuizMode,
} from '../types/frenchArticle';
import { buildFrenchVocabQuiz } from '../utils/frenchArticlePractice';
import { formatFrenchDisplayWord, stopSpeech } from '../utils/speech';

interface FrenchVocabPracticePanelProps {
  article: FrenchTopicArticle;
  existingFrWords: Set<string>;
  reviewProgress: FrenchArticleReviewProgress | null;
  speakingArticleId: string | null;
  onSpeakText: (text: string, targetId: string) => void;
  onAddVocabToDeck: (item: FrenchArticleVocabItem, article: FrenchTopicArticle) => void;
  onBatchAddVocabToDeck: (items: FrenchArticleVocabItem[], article: FrenchTopicArticle) => void;
  onCompleteVocabReview: (outcome: 'pass' | 'again', accuracy: number) => void;
}

type PracticeTab = 'quiz' | 'flashcard';

const QUIZ_MODE_OPTIONS: Array<{ id: FrenchVocabQuizMode; label: string }> = [
  { id: 'cloze', label: '原句挖空' },
  { id: 'word-to-zh', label: '看字選義' },
  { id: 'listen', label: '聽音辨字' },
];

function GenderedFrenchWord({
  item,
  className = '',
}: {
  item: Pick<FrenchArticleVocabItem, 'article' | 'gender' | 'word'>;
  className?: string;
}) {
  const article = (item.article ?? '').trim();
  if (!article) {
    return <span className={className}>{item.word}</span>;
  }
  const joinSpace = article.endsWith("'") || article.endsWith('’') ? '' : ' ';
  const articleColor =
    item.gender === 'm'
      ? 'text-[#007AFF] dark:text-[#64D2FF]'
      : item.gender === 'f'
        ? 'text-[#FF2D55] dark:text-[#FF6482]'
        : 'text-zinc-500 dark:text-zinc-400';

  return (
    <span className={className}>
      <span className={articleColor}>{article}</span>
      {joinSpace}
      <span>{item.word}</span>
    </span>
  );
}

export function FrenchVocabPracticePanel({
  article,
  existingFrWords,
  reviewProgress,
  speakingArticleId,
  onSpeakText,
  onAddVocabToDeck,
  onBatchAddVocabToDeck,
  onCompleteVocabReview,
}: FrenchVocabPracticePanelProps) {
  const [practiceTab, setPracticeTab] = useState<PracticeTab>('quiz');
  const [quizMode, setQuizMode] = useState<FrenchVocabQuizMode>('cloze');

  const [questions, setQuestions] = useState<FrenchVocabQuestion[]>(() =>
    buildFrenchVocabQuiz(article, 'cloze')
  );
  const [qIdx, setQIdx] = useState(0);
  const [selectedOptId, setSelectedOptId] = useState<string | null>(null);
  const [quizResults, setQuizResults] = useState<
    Array<{ item: FrenchArticleVocabItem; isCorrect: boolean }>
  >([]);
  const [quizFinished, setQuizFinished] = useState(false);

  const [flashQueue, setFlashQueue] = useState<FrenchArticleVocabItem[]>(article.vocabulary);
  const [flashFlipped, setFlashFlipped] = useState(false);
  const [flashMasteredCount, setFlashMasteredCount] = useState(0);

  const unsyncedItems = useMemo(
    () =>
      article.vocabulary.filter(
        (v) => !existingFrWords.has(v.word.trim().toLowerCase())
      ),
    [article.vocabulary, existingFrWords]
  );
  const syncedCount = article.vocabulary.length - unsyncedItems.length;

  const resetQuiz = useCallback(
    (nextMode: FrenchVocabQuizMode, customItems?: FrenchArticleVocabItem[]) => {
      stopSpeech();
      const sourceArticle = customItems
        ? { ...article, vocabulary: customItems }
        : article;
      setQuestions(
        buildFrenchVocabQuiz(sourceArticle, nextMode, customItems ? article.vocabulary : [])
      );
      setQIdx(0);
      setSelectedOptId(null);
      setQuizResults([]);
      setQuizFinished(false);
    },
    [article]
  );

  const resetFlashcards = useCallback(() => {
    stopSpeech();
    setFlashQueue([...article.vocabulary]);
    setFlashFlipped(false);
    setFlashMasteredCount(0);
  }, [article.vocabulary]);

  useEffect(() => {
    resetQuiz(quizMode);
    resetFlashcards();
  }, [article.date, quizMode, resetQuiz, resetFlashcards]);

  const currentQuestion = !quizFinished && qIdx < questions.length ? questions[qIdx] : null;

  useEffect(() => {
    if (
      practiceTab !== 'quiz' ||
      quizMode !== 'listen' ||
      !currentQuestion ||
      selectedOptId !== null
    ) {
      return;
    }
    onSpeakText(formatFrenchDisplayWord(currentQuestion.item), `frvp-listen-${qIdx}`);
  }, [practiceTab, quizMode, currentQuestion, qIdx, selectedOptId, onSpeakText]);

  const handleChooseOption = (opt: FrenchVocabOption) => {
    if (!currentQuestion || selectedOptId !== null) return;
    setSelectedOptId(opt.id);
    setQuizResults((prev) => [
      ...prev,
      { item: currentQuestion.item, isCorrect: opt.isCorrect },
    ]);
  };

  const handleNextQuestion = () => {
    stopSpeech();
    if (qIdx + 1 >= questions.length) {
      setQuizFinished(true);
    } else {
      setQIdx((i) => i + 1);
      setSelectedOptId(null);
    }
  };

  const currentFlashCard = flashQueue[0] ?? null;

  if (article.vocabulary.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-6 text-center text-[13px] text-zinc-500">
        本篇法文議題尚無摘取單字表。
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header Sync Card */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[12.5px] font-bold text-[#1C1C1E] dark:text-white">
            本篇議題單字 · 已收錄 {syncedCount}/{article.vocabulary.length} 詞
          </div>
          {reviewProgress && reviewProgress.vocabPracticeRuns > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#34C759]/14 text-[#248A3D] dark:text-[#30D158]">
              已練 {reviewProgress.vocabPracticeRuns} 次 · 最高 {reviewProgress.bestVocabAccuracy}%
            </span>
          )}
        </div>

        {unsyncedItems.length > 0 ? (
          <button
            type="button"
            onClick={() => onBatchAddVocabToDeck(unsyncedItems, article)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#34C759] dark:bg-[#30D158] text-white text-[13px] font-bold flex items-center justify-center gap-1.5 active:opacity-90"
          >
            <Sparkles className="w-4 h-4" />
            <span>一鍵將 {unsyncedItems.length} 個法文單字加入每日 1-3-7 字庫</span>
          </button>
        ) : (
          <div className="w-full min-h-[36px] px-3 rounded-xl bg-[#34C759]/12 text-[#248A3D] dark:bg-[#30D158]/18 dark:text-[#30D158] text-[12px] font-semibold flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>本篇單字已全數納入每日 1-3-7 字庫</span>
          </div>
        )}

        {/* Practice Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E]">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setPracticeTab('quiz');
            }}
            className={`h-8 rounded-[9px] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              practiceTab === 'quiz'
                ? 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>語境小考</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setPracticeTab('flashcard');
            }}
            className={`h-8 rounded-[9px] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              practiceTab === 'flashcard'
                ? 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>閃卡速練</span>
          </button>
        </div>
      </div>

      {/* Mode A: Contextual French Quiz */}
      {practiceTab === 'quiz' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-black/6 dark:bg-white/10">
            {QUIZ_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setQuizMode(opt.id);
                  resetQuiz(opt.id);
                }}
                className={`h-8 rounded-[9px] text-[12px] font-semibold transition-colors ${
                  quizMode === opt.id
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {!quizFinished && currentQuestion && (
            <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-3">
              <div className="flex items-center justify-between text-[12px] font-semibold">
                <span className="text-[#FF2D55] dark:text-[#FF6482]">
                  第 {qIdx + 1} / {questions.length} 題
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  已答對 {quizResults.filter((r) => r.isCorrect).length} 題
                </span>
              </div>

              <div className="rounded-xl bg-[#F8F8FA] dark:bg-[#2C2C2E]/75 p-3 space-y-2">
                {quizMode === 'word-to-zh' ? (
                  <p className="text-[22px] font-bold text-center text-[#1C1C1E] dark:text-white leading-relaxed">
                    <GenderedFrenchWord item={currentQuestion.item} />
                  </p>
                ) : (
                  <p className="text-[14.5px] font-bold text-[#1C1C1E] dark:text-white leading-relaxed">
                    {currentQuestion.promptPrimary}
                  </p>
                )}

                {currentQuestion.promptSecondary && (
                  <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400 text-center">
                    {quizMode === 'cloze'
                      ? `提示：${currentQuestion.promptSecondary}`
                      : currentQuestion.promptSecondary}
                  </p>
                )}

                <div className="flex justify-center pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSpeakText(
                        quizMode === 'listen' || quizMode === 'word-to-zh'
                          ? formatFrenchDisplayWord(currentQuestion.item)
                          : currentQuestion.item.context_sentence,
                        `frvp-q-${qIdx}`
                      )
                    }
                    className={`h-8 px-3 rounded-lg text-[12px] font-semibold flex items-center gap-1.5 ${
                      speakingArticleId === `frvp-q-${qIdx}` ||
                      speakingArticleId === `frvp-listen-${qIdx}`
                        ? 'bg-[#FF2D55] text-white'
                        : 'bg-white dark:bg-[#1C1C1E] text-[#FF2D55] dark:text-[#FF6482] border border-black/8 dark:border-white/10'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{quizMode === 'cloze' ? '朗讀原句' : '聆聽法語發音'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {currentQuestion.options.map((opt) => {
                  const answered = selectedOptId !== null;
                  const chosen = selectedOptId === opt.id;
                  let btnCls =
                    'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white border-transparent';

                  if (answered) {
                    if (opt.isCorrect) {
                      btnCls =
                        'bg-[#34C759]/16 text-[#1E7E34] dark:bg-[#30D158]/22 dark:text-[#30D158] border-[#34C759]/40';
                    } else if (chosen) {
                      btnCls =
                        'bg-[#FF3B30]/14 text-[#D70015] dark:bg-[#FF453A]/22 dark:text-[#FF6961] border-[#FF3B30]/40';
                    } else {
                      btnCls =
                        'bg-[#F2F2F7]/60 dark:bg-[#2C2C2E]/50 text-zinc-400 dark:text-zinc-500 border-transparent';
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answered}
                      onClick={() => handleChooseOption(opt)}
                      className={`w-full min-h-[46px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${btnCls}`}
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] font-bold leading-snug">{opt.label}</div>
                        {opt.subLabel && (quizMode !== 'listen' || answered) && (
                          <div className="text-[11.5px] opacity-80">{opt.subLabel}</div>
                        )}
                      </div>
                      {answered && opt.isCorrect && (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#34C759]" />
                      )}
                      {answered && chosen && !opt.isCorrect && (
                        <XCircle className="w-4 h-4 shrink-0 text-[#FF3B30]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedOptId !== null && (
                <div className="rounded-xl bg-black/4 dark:bg-white/6 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13px] font-bold text-[#1C1C1E] dark:text-white">
                      <GenderedFrenchWord item={currentQuestion.item} />
                      {currentQuestion.item.phonetic ? ` ${currentQuestion.item.phonetic}` : ''} ·{' '}
                      {currentQuestion.item.meaning_zh}
                    </div>
                    {!existingFrWords.has(
                      currentQuestion.item.word.trim().toLowerCase()
                    ) ? (
                      <button
                        type="button"
                        onClick={() => onAddVocabToDeck(currentQuestion.item, article)}
                        className="shrink-0 h-7 px-2 rounded-lg bg-[#007AFF] text-white text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>加字庫</span>
                      </button>
                    ) : (
                      <span className="shrink-0 text-[11px] font-semibold text-[#34C759] flex items-center gap-0.5">
                        <Check className="w-3 h-3" />
                        已在字庫
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-zinc-600 dark:text-zinc-300 leading-relaxed space-y-0.5">
                    <p>原文：{currentQuestion.item.context_sentence}</p>
                    {currentQuestion.item.context_sentence_zh && (
                      <p className="text-zinc-500 dark:text-zinc-400">
                        {currentQuestion.item.context_sentence_zh}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="w-full min-h-[44px] rounded-xl bg-[#FF2D55] dark:bg-[#FF375F] text-white font-bold text-[14px]"
                  >
                    {qIdx + 1 >= questions.length ? '查看小考成績' : '下一題'}
                  </button>
                </div>
              )}
            </div>
          )}

          {quizFinished && (
            <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-4 shadow-xs space-y-3">
              {(() => {
                const total = quizResults.length;
                const correct = quizResults.filter((r) => r.isCorrect).length;
                const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
                const wrongItems = quizResults.filter((r) => !r.isCorrect).map((r) => r.item);
                const unsyncedWrong = wrongItems.filter(
                  (w) => !existingFrWords.has(w.word.trim().toLowerCase())
                );

                return (
                  <>
                    <div className="text-center space-y-1">
                      <div className="text-[12px] font-semibold text-[#FF2D55] dark:text-[#FF6482]">
                        法文議題單字小考結算
                      </div>
                      <div className="text-[30px] font-extrabold text-[#1C1C1E] dark:text-white">
                        {correct} / {total}
                        <span className="text-[16px] text-zinc-500 ml-2">({accuracy}%)</span>
                      </div>
                    </div>

                    {wrongItems.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[12px] font-bold text-[#FF3B30] dark:text-[#FF6961]">
                          需要加強的單字（{wrongItems.length} 詞）：
                        </div>
                        {wrongItems.map((w, i) => (
                          <div
                            key={`${w.word}-${i}`}
                            className="rounded-xl bg-[#F8F8FA] dark:bg-[#2C2C2E] px-3 py-2 flex items-center justify-between gap-2 text-[12.5px]"
                          >
                            <div>
                              <GenderedFrenchWord
                                item={w}
                                className="font-bold text-[#1C1C1E] dark:text-white"
                              />{' '}
                              <span className="text-zinc-500 dark:text-zinc-300">
                                — {w.meaning_zh}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2 pt-1">
                      {unsyncedWrong.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onBatchAddVocabToDeck(unsyncedWrong, article)}
                          className="w-full min-h-[42px] rounded-xl bg-[#FF9500] text-white text-[13px] font-bold flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>一鍵將 {unsyncedWrong.length} 個錯字加入每日 1-3-7 字庫</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onCompleteVocabReview(accuracy >= 70 ? 'pass' : 'again', accuracy)
                        }
                        className="w-full min-h-[44px] rounded-xl bg-[#34C759] dark:bg-[#30D158] text-white text-[13.5px] font-bold flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {accuracy >= 70
                            ? '本篇練習完成，推進複習排程'
                            : '還不熟，明天再練一次'}
                        </span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        {wrongItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => resetQuiz(quizMode, wrongItems)}
                            className="min-h-[40px] rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white text-[12.5px] font-semibold flex items-center justify-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>錯題重練</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => resetQuiz(quizMode)}
                          className={`min-h-[40px] rounded-xl bg-[#FF2D55]/12 text-[#D7003A] dark:bg-[#FF375F]/22 dark:text-[#FF6482] text-[12.5px] font-semibold ${
                            wrongItems.length === 0 ? 'col-span-2' : ''
                          }`}
                        >
                          重新練習本篇全部單字
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Mode B: Flashcard Sprint */}
      {practiceTab === 'flashcard' && (
        <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-4 shadow-xs space-y-3">
          {currentFlashCard ? (
            <>
              <div className="flex items-center justify-between text-[12px] font-semibold text-zinc-500 dark:text-zinc-400">
                <span>
                  進度 {flashMasteredCount}/{article.vocabulary.length} · 剩餘{' '}
                  {flashQueue.length} 詞
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSpeakText(formatFrenchDisplayWord(currentFlashCard), 'frvp-flash-word')
                  }
                  className="h-7 px-2.5 rounded-lg bg-[#FF2D55]/12 text-[#D7003A] dark:bg-[#FF375F]/22 dark:text-[#FF6482] flex items-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>發音</span>
                </button>
              </div>

              <div
                role="button"
                tabIndex={0}
                onClick={() => setFlashFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setFlashFlipped((f) => !f);
                  }
                }}
                className="rounded-2xl bg-[#F8F8FA] dark:bg-[#2C2C2E] border border-black/6 dark:border-white/8 min-h-[168px] p-4 flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
              >
                <div className="text-[26px] font-bold text-[#1C1C1E] dark:text-white">
                  <GenderedFrenchWord item={currentFlashCard} />
                </div>
                <div className="text-[13.5px] font-medium text-zinc-500 dark:text-zinc-400">
                  {[currentFlashCard.phonetic, currentFlashCard.pos].filter(Boolean).join(' · ')}
                </div>

                {flashFlipped ? (
                  <div className="w-full pt-2 border-t border-black/8 dark:border-white/10 space-y-2">
                    <div className="text-[17px] font-bold text-[#1C1C1E] dark:text-white">
                      {currentFlashCard.meaning_zh}
                    </div>
                    {currentFlashCard.context_sentence && (
                      <div className="text-[12.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed text-left space-y-0.5">
                        <p>例：{currentFlashCard.context_sentence}</p>
                        {currentFlashCard.context_sentence_zh && (
                          <p className="text-zinc-500 dark:text-zinc-400">
                            {currentFlashCard.context_sentence_zh}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[12px] text-zinc-400">點擊卡片翻看中文與原文例句</div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFlashFlipped(false);
                    setFlashQueue((prev) =>
                      prev.length > 1 ? [...prev.slice(1), prev[0]] : prev
                    );
                  }}
                  className="min-h-[44px] rounded-xl bg-[#FF9500]/14 text-[#C93400] dark:bg-[#FF9F0A]/22 dark:text-[#FFB340] text-[13.5px] font-bold"
                >
                  還不熟（再練）
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlashFlipped(false);
                    setFlashMasteredCount((c) => c + 1);
                    setFlashQueue((prev) => prev.slice(1));
                  }}
                  className="min-h-[44px] rounded-xl bg-[#34C759] dark:bg-[#30D158] text-white text-[13.5px] font-bold"
                >
                  記住了 ✓
                </button>
              </div>
            </>
          ) : (
            <div className="py-4 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <div className="text-[16px] font-bold text-[#1C1C1E] dark:text-white">
                  本篇 {article.vocabulary.length} 個法文單字已速練完成！
                </div>
                <div className="text-[12.5px] text-zinc-500 dark:text-zinc-400 mt-1">
                  建議立即打卡推進 1-3-7 議題複習排程
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onCompleteVocabReview('pass', 100)}
                  className="w-full min-h-[44px] rounded-xl bg-[#34C759] dark:bg-[#30D158] text-white text-[13.5px] font-bold"
                >
                  本篇練習完成，推進複習排程
                </button>
                <button
                  type="button"
                  onClick={resetFlashcards}
                  className="w-full min-h-[40px] rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white text-[13px] font-semibold"
                >
                  再重頭刷一輪
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
