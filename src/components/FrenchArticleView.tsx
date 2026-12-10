import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Eye,
  EyeOff,
  Languages,
  MessageCircle,
  Plus,
  RefreshCw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type {
  FrenchArticleIndexEntry,
  FrenchArticleReviewProgress,
  FrenchArticleVocabItem,
  FrenchTopicArticle,
} from '../types/frenchArticle';
import { fetchFrenchArticle, fetchFrenchArticleIndex } from '../utils/frenchArticles';
import {
  getDueFrenchArticleEntries,
  getFrenchArticleReviewStatus,
  segmentParagraphWithVocab,
} from '../utils/frenchArticlePractice';
import { splitParagraphs } from '../utils/rubyParser';
import { formatFrenchDisplayWord } from '../utils/speech';
import { FrenchVocabPracticePanel } from './FrenchVocabPracticePanel';

interface FrenchArticleViewProps {
  initialDate?: string | null;
  existingFrWords: Set<string>;
  articleReviews: Record<string, FrenchArticleReviewProgress>;
  frenchDailyFromArticle: boolean;
  onToggleFrenchDailyFromArticle: () => void;
  onAddVocabToDeck: (item: FrenchArticleVocabItem, article: FrenchTopicArticle) => void;
  onBatchAddVocabToDeck: (items: FrenchArticleVocabItem[], article: FrenchTopicArticle) => void;
  onRecordArticleReview: (
    date: string,
    topic: string,
    titleFr: string,
    outcome: 'pass' | 'again',
    extras: { vocabAccuracy?: number }
  ) => void;
  onSpeakText: (text: string, targetId: string) => void;
  onStopSpeak: () => void;
  speakingArticleId: string | null;
}

type ArticleSubTab = 'read' | 'vocab';

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[1]}/${parts[2]}`;
}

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

export function FrenchArticleView({
  initialDate,
  existingFrWords,
  articleReviews,
  frenchDailyFromArticle,
  onToggleFrenchDailyFromArticle,
  onAddVocabToDeck,
  onBatchAddVocabToDeck,
  onRecordArticleReview,
  onSpeakText,
  onStopSpeak,
  speakingArticleId,
}: FrenchArticleViewProps) {
  const [entries, setEntries] = useState<FrenchArticleIndexEntry[]>([]);
  const [preferredSource, setPreferredSource] = useState<'remote' | 'local'>('remote');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<ArticleSubTab>('read');
  const [article, setArticle] = useState<FrenchTopicArticle | null>(null);
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [loadingArticle, setLoadingArticle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const [showDiscussionZh, setShowDiscussionZh] = useState(false);
  const [highlightVocab, setHighlightVocab] = useState(true);
  const [selectedVocabIdx, setSelectedVocabIdx] = useState<number | null>(null);

  const dueEntries = useMemo(
    () => getDueFrenchArticleEntries(entries, articleReviews),
    [entries, articleReviews]
  );

  const currentReviewStatus = useMemo(
    () => (selectedDate ? getFrenchArticleReviewStatus(selectedDate, articleReviews) : null),
    [selectedDate, articleReviews]
  );

  const loadIndex = useCallback(async (keepDate?: string) => {
    setLoadingIndex(true);
    setError(null);
    try {
      const { index, source } = await fetchFrenchArticleIndex();
      setPreferredSource(source);
      setEntries(index.articles);
      const preferredDate = keepDate ?? initialDate ?? undefined;
      const nextDate =
        preferredDate && index.articles.some((a) => a.date === preferredDate)
          ? preferredDate
          : index.articles[0]?.date ?? '';
      setSelectedDate(nextDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法取得每日法文議題清單');
    } finally {
      setLoadingIndex(false);
    }
  }, [initialDate]);

  useEffect(() => {
    void loadIndex();
  }, [loadIndex]);

  useEffect(() => {
    if (!selectedDate) return;
    let cancelled = false;
    setLoadingArticle(true);
    setError(null);
    setShowTranslation(false);
    setShowDiscussionZh(false);
    setSelectedVocabIdx(null);
    onStopSpeak();

    const entry = entries.find((e) => e.date === selectedDate);
    const targetFile = entry?.file ?? `${selectedDate}.json`;

    fetchFrenchArticle(targetFile, preferredSource)
      .then((loaded) => {
        if (!cancelled) {
          setArticle(loaded);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setArticle(null);
          setError(err instanceof Error ? err.message : '載入文章失敗');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingArticle(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDate, entries, preferredSource, onStopSpeak]);

  const handleSelectDate = (date: string) => {
    if (date === selectedDate) return;
    setSelectedDate(date);
  };

  if (loadingIndex && entries.length === 0) {
    return (
      <section className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 text-center">
        <RefreshCw className="w-7 h-7 text-[#FF2D55] animate-spin mb-2.5" />
        <p className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">
          正在載入每日法文議題精讀…
        </p>
      </section>
    );
  }

  if (error && !article) {
    return (
      <section className="flex-1 min-h-0 flex flex-col items-center justify-center px-5 text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#FF3B30]/12 text-[#FF3B30] flex items-center justify-center">
          <BookMarked className="w-6 h-6" />
        </div>
        <div>
          <p className="text-[16px] font-bold text-[#1C1C1E] dark:text-white mb-1">
            暫時無法載入每日法文議題
          </p>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{error}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadIndex(selectedDate)}
          className="min-h-[42px] px-5 rounded-xl bg-[#FF2D55] dark:bg-[#FF375F] text-white text-[14px] font-semibold flex items-center gap-1.5"
        >
          <RefreshCw className="w-4 h-4" />
          <span>重新載入</span>
        </button>
      </section>
    );
  }

  const paragraphsFr = article ? splitParagraphs(article.content_fr) : [];
  const paragraphsZh = article ? splitParagraphs(article.content_zh) : [];
  const isSpeakingFull = speakingArticleId === 'fr-art-full';
  const selectedVocabItem =
    article && selectedVocabIdx !== null ? article.vocabulary[selectedVocabIdx] ?? null : null;

  return (
    <section className="flex-1 min-h-0 overflow-y-auto px-[var(--app-px)] pt-1 lg:pt-4 pb-6">
      <div className="max-w-[1160px] mx-auto space-y-3">
        {/* Archive Date Bar */}
        <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-2.5 shadow-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-zinc-600 dark:text-zinc-300">
              <Calendar className="w-3.5 h-3.5 text-[#FF2D55] dark:text-[#FF6482]" />
              <span>每日法文議題存檔（共 {entries.length} 篇）</span>
            </div>
            <div className="flex items-center gap-1.5">
              {entries.length > 1 && (
                <select
                  aria-label="選擇法文議題日期"
                  value={selectedDate}
                  onChange={(e) => handleSelectDate(e.target.value)}
                  className="h-7 px-2 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[12px] font-semibold text-[#1C1C1E] dark:text-white border border-black/6 dark:border-white/10 outline-none max-w-[190px]"
                >
                  {entries.map((entry) => (
                    <option key={entry.date} value={entry.date}>
                      {entry.date} · {entry.topic}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => void loadIndex(selectedDate)}
                title="重新整理最新法文議題"
                aria-label="重新整理最新法文議題"
                className="w-7 h-7 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] flex items-center justify-center text-zinc-600 dark:text-zinc-300 active:opacity-75"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingIndex || loadingArticle ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {entries.map((entry, idx) => {
              const active = entry.date === selectedDate;
              const revStatus = getFrenchArticleReviewStatus(entry.date, articleReviews);
              return (
                <button
                  key={entry.date}
                  type="button"
                  onClick={() => handleSelectDate(entry.date)}
                  className={`shrink-0 h-8 px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#FF2D55] dark:bg-[#FF375F] text-white'
                      : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {revStatus.status === 'due' && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        active ? 'bg-amber-200' : 'bg-[#FF9500]'
                      }`}
                    />
                  )}
                  {(revStatus.status === 'scheduled' || revStatus.status === 'mastered') && (
                    <Check
                      className={`w-3 h-3 ${active ? 'text-emerald-200' : 'text-[#34C759]'}`}
                    />
                  )}
                  <span>{formatShortDate(entry.date)}</span>
                  <span className="opacity-85 max-w-[90px] truncate">{entry.topic}</span>
                  {idx === 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158]'
                      }`}
                    >
                      最新
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Due Article Review Banner */}
          {dueEntries.length > 0 && (
            <div className="rounded-xl bg-[#FF9500]/12 dark:bg-[#FF9F0A]/18 border border-[#FF9500]/25 px-2.5 py-2 space-y-1.5">
              <div className="text-[11.5px] font-bold text-[#C93400] dark:text-[#FFB340]">
                今日法文議題複習待辦（{dueEntries.length} 篇到期）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {dueEntries.map((de) => (
                  <button
                    key={de.date}
                    type="button"
                    onClick={() => {
                      onStopSpeak();
                      setSelectedDate(de.date);
                      setActiveSubTab('vocab');
                    }}
                    className="h-7 px-2.5 rounded-lg bg-[#FF9500] text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <ClipboardCheck className="w-3 h-3" />
                    <span>
                      複習 {formatShortDate(de.date)} · {de.topic}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 2-Segment Sub-Tab Switcher (No Shadowing) */}
        <div
          role="tablist"
          aria-label="每日法文議題學習模式"
          className="grid grid-cols-2 p-0.5 rounded-xl bg-black/7 dark:bg-white/12"
        >
          {(
            [
              { id: 'read', label: '精讀摘字', Icon: BookOpen },
              { id: 'vocab', label: '單字練習', Icon: ClipboardCheck },
            ] as Array<{ id: ArticleSubTab; label: string; Icon: typeof BookOpen }>
          ).map(({ id, label, Icon }) => {
            const active = activeSubTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onStopSpeak();
                  setActiveSubTab(id);
                }}
                className={`h-[34px] rounded-[10px] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  active
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {loadingArticle && (
          <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-6 flex items-center justify-center gap-2 text-[13px] text-zinc-500">
            <RefreshCw className="w-4 h-4 animate-spin text-[#FF2D55]" />
            <span>載入法文議題文章中…</span>
          </div>
        )}

        {!loadingArticle && article && activeSubTab === 'vocab' && (
          <div className="max-w-[820px] mx-auto">
            <FrenchVocabPracticePanel
              article={article}
              existingFrWords={existingFrWords}
              reviewProgress={currentReviewStatus?.progress ?? null}
              speakingArticleId={speakingArticleId}
              onSpeakText={onSpeakText}
              onAddVocabToDeck={onAddVocabToDeck}
              onBatchAddVocabToDeck={onBatchAddVocabToDeck}
              onCompleteVocabReview={(outcome, accuracy) =>
                onRecordArticleReview(
                  article.date,
                  article.topic,
                  article.title_fr,
                  outcome,
                  { vocabAccuracy: accuracy }
                )
              }
            />
          </div>
        )}

        {!loadingArticle && article && activeSubTab === 'read' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.95fr)] lg:items-start gap-3 lg:gap-4">
              {/* Left Column: Headline + Article Body */}
              <div className="space-y-3">
                {/* 1. Headline Card */}
                <article className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className="px-2 py-0.5 rounded-full bg-[#FF2D55]/12 text-[#D7003A] dark:bg-[#FF375F]/22 dark:text-[#FF6482]">
                      議題 · {article.topic}
                    </span>
                    {article.topic_fr && (
                      <span className="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300">
                        {article.topic_fr}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-[#5856D6]/12 text-[#5856D6] dark:bg-[#5E5CE6]/22 dark:text-[#9D9BFF]">
                      {article.cefr_level || 'A1–A2'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300">
                      {article.word_count} 詞 · {article.date}
                    </span>
                    {currentReviewStatus && currentReviewStatus.status !== 'new' && (
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          currentReviewStatus.status === 'due'
                            ? 'bg-[#FF9500]/16 text-[#C93400] dark:text-[#FFB340]'
                            : 'bg-[#34C759]/14 text-[#248A3D] dark:text-[#30D158]'
                        }`}
                      >
                        {currentReviewStatus.label}
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-[19px] font-bold text-[#1C1C1E] dark:text-white leading-snug">
                      {article.title_fr}
                    </h2>
                    <p className="text-[13.5px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {article.title_zh}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        isSpeakingFull
                          ? onStopSpeak()
                          : onSpeakText(article.content_fr, 'fr-art-full')
                      }
                      className={`flex-1 min-h-[38px] px-3 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        isSpeakingFull
                          ? 'bg-[#FF3B30] text-white'
                          : 'bg-[#FF2D55]/12 text-[#D7003A] dark:bg-[#FF375F]/22 dark:text-[#FF6482]'
                      }`}
                    >
                      {isSpeakingFull ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>停止朗讀</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4" />
                          <span>朗讀全文</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setHighlightVocab((v) => !v)}
                      className={`min-h-[38px] px-3 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                        highlightVocab
                          ? 'bg-[#007AFF]/12 text-[#0066CC] border-[#007AFF]/20 dark:bg-[#0A84FF]/22 dark:text-[#64D2FF] dark:border-[#0A84FF]/30'
                          : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300 border-transparent'
                      }`}
                    >
                      {highlightVocab ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>重點詞標記：開</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>重點詞標記：關</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>

                {/* 2. Article Body + Inline Quick-Extract + Discussion + Collapsible Translation */}
                <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#FF2D55] dark:text-[#FF6482]" />
                      <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
                        法文短文精讀
                      </h3>
                    </div>
                    {highlightVocab && (
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                        點擊畫線單字可即時摘字
                      </span>
                    )}
                  </div>

                  <div className="space-y-3 text-[15.5px] sm:text-[16px] text-[#1C1C1E] dark:text-zinc-100 leading-[1.85]">
                    {paragraphsFr.map((para, pIdx) => {
                      if (!highlightVocab) {
                        return <p key={pIdx}>{para}</p>;
                      }
                      const segments = segmentParagraphWithVocab(para, article.vocabulary);
                      return (
                        <p key={pIdx}>
                          {segments.map((seg, sIdx) => {
                            if (seg.type === 'text') {
                              return <span key={sIdx}>{seg.text}</span>;
                            }
                            const vocabItem = article.vocabulary[seg.vocabIndex];
                            const inDeck = vocabItem
                              ? existingFrWords.has(vocabItem.word.trim().toLowerCase())
                              : false;
                            const isSelected = selectedVocabIdx === seg.vocabIndex;
                            return (
                              <button
                                key={sIdx}
                                type="button"
                                onClick={() => setSelectedVocabIdx(seg.vocabIndex)}
                                className={`inline px-1 py-0.2 rounded-md font-semibold underline decoration-dotted underline-offset-4 transition-colors ${
                                  isSelected
                                    ? 'bg-[#FF2D55] text-white decoration-transparent'
                                    : inDeck
                                      ? 'bg-[#34C759]/14 text-[#1E7E34] dark:bg-[#30D158]/20 dark:text-[#30D158] decoration-[#34C759]/60'
                                      : 'bg-[#FF2D55]/10 text-[#C9184A] dark:bg-[#FF375F]/20 dark:text-[#FF85A1] decoration-[#FF2D55]/55'
                                }`}
                              >
                                {seg.text}
                              </button>
                            );
                          })}
                        </p>
                      );
                    })}
                  </div>

                  {/* Inline Quick-Extract Card when a highlighted word is tapped */}
                  {selectedVocabItem && selectedVocabIdx !== null && (
                    <div className="rounded-xl bg-[#FF2D55]/6 dark:bg-[#FF375F]/12 border border-[#FF2D55]/25 p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <GenderedFrenchWord
                              item={selectedVocabItem}
                              className="text-[16px] font-bold text-[#1C1C1E] dark:text-white"
                            />
                            {selectedVocabItem.phonetic && (
                              <span className="text-[12px] text-zinc-500 dark:text-zinc-400">
                                {selectedVocabItem.phonetic}
                              </span>
                            )}
                            <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md bg-black/6 dark:bg-white/12 text-zinc-600 dark:text-zinc-300">
                              {selectedVocabItem.pos}
                            </span>
                          </div>
                          <p className="text-[13.5px] font-semibold text-[#1C1C1E] dark:text-zinc-100 mt-0.5">
                            {selectedVocabItem.meaning_zh}
                          </p>
                        </div>

                        <div className="shrink-0 flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`發音 ${selectedVocabItem.word}`}
                            onClick={() =>
                              onSpeakText(
                                formatFrenchDisplayWord(selectedVocabItem),
                                `fr-quick-${selectedVocabIdx}`
                              )
                            }
                            className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                              speakingArticleId === `fr-quick-${selectedVocabIdx}`
                                ? 'bg-[#FF2D55] text-white'
                                : 'bg-white dark:bg-[#1C1C1E] text-zinc-600 dark:text-zinc-300 border border-black/8 dark:border-white/10'
                            }`}
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>

                          {existingFrWords.has(selectedVocabItem.word.trim().toLowerCase()) ? (
                            <span className="h-8 px-2.5 rounded-lg bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158] text-[11.5px] font-semibold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" />
                              <span>已在字庫</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAddVocabToDeck(selectedVocabItem, article)}
                              className="h-8 px-2.5 rounded-lg bg-[#007AFF] dark:bg-[#0A84FF] text-white text-[11.5px] font-semibold flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>加入字庫</span>
                            </button>
                          )}

                          <button
                            type="button"
                            aria-label="關閉快選單字卡"
                            onClick={() => setSelectedVocabIdx(null)}
                            className="w-7 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-600"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Optional Discussion Question */}
                  {article.discussion_question_fr && (
                    <div className="rounded-xl bg-[#F8F8FA] dark:bg-[#2C2C2E]/70 border border-black/6 dark:border-white/8 p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold text-[#5856D6] dark:text-[#9D9BFF] flex items-center gap-1">
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>今日議題思考</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {article.discussion_question_zh && (
                            <button
                              type="button"
                              onClick={() => setShowDiscussionZh((v) => !v)}
                              className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400"
                            >
                              {showDiscussionZh ? '隱藏中文' : '看中文問題'}
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="朗讀議題思考問題"
                            onClick={() =>
                              onSpeakText(article.discussion_question_fr!, 'fr-art-question')
                            }
                            className={`w-7 h-7 rounded-md flex items-center justify-center ${
                              speakingArticleId === 'fr-art-question'
                                ? 'bg-[#FF2D55] text-white'
                                : 'text-zinc-500 hover:text-[#FF2D55]'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[13.5px] font-semibold text-[#1C1C1E] dark:text-white leading-relaxed">
                        {article.discussion_question_fr}
                      </p>
                      {showDiscussionZh && article.discussion_question_zh && (
                        <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                          {article.discussion_question_zh}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Collapsible Chinese Translation */}
                  <div className="pt-1 border-t border-black/6 dark:border-white/10">
                    <button
                      type="button"
                      aria-expanded={showTranslation}
                      onClick={() => setShowTranslation((v) => !v)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white text-[13px] font-semibold flex items-center justify-between active:opacity-80"
                    >
                      <span className="flex items-center gap-1.5">
                        <Languages className="w-4 h-4 text-[#34C759] dark:text-[#30D158]" />
                        <span>
                          {showTranslation
                            ? '隱藏中文翻譯'
                            : '顯示中文翻譯（建議先讀法文再對照）'}
                        </span>
                      </span>
                      {showTranslation ? (
                        <ChevronUp className="w-4 h-4 text-zinc-500" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-500" />
                      )}
                    </button>

                    {showTranslation && (
                      <div className="mt-2.5 rounded-xl bg-[#F8F8FA] dark:bg-black/35 border border-black/6 dark:border-white/8 p-3 space-y-2.5 text-[13.5px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                        {paragraphsZh.map((para, idx) => (
                          <p key={idx}>{para}</p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Extracted Vocabulary + Grammar */}
              <div className="space-y-3">
                {/* 3. Extracted Vocabulary List */}
                <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
                        本文摘取單字表
                      </h3>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FF2D55]/12 text-[#D7003A] dark:bg-[#FF375F]/22 dark:text-[#FF6482]">
                        {article.vocabulary.length} 詞
                      </span>
                    </div>
                    {(() => {
                      const unsynced = article.vocabulary.filter(
                        (v) => !existingFrWords.has(v.word.trim().toLowerCase())
                      );
                      return unsynced.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => onBatchAddVocabToDeck(unsynced, article)}
                          className="h-7 px-2.5 rounded-lg bg-[#34C759] dark:bg-[#30D158] text-white text-[11px] font-bold flex items-center gap-1 active:opacity-85"
                        >
                          <Plus className="w-3 h-3" />
                          <span>全部加入 ({unsynced.length})</span>
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#34C759] dark:text-[#30D158]">
                          已全數加入 ✓
                        </span>
                      );
                    })()}
                  </div>

                  {/* Quick Toggle for Daily Auto-Import */}
                  <label className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F8FA] dark:bg-[#2C2C2E]/70 border border-black/5 dark:border-white/8 px-3 py-2 cursor-pointer">
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold text-[#1C1C1E] dark:text-white">
                        法文每日新字由議題文章自動匯入
                      </div>
                      <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400">
                        開啟時，每日 08:00 與抽字優先從最新議題文章摘取
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={frenchDailyFromArticle}
                      onChange={onToggleFrenchDailyFromArticle}
                      className="w-4 h-4 accent-[#FF2D55] shrink-0"
                    />
                  </label>

                  <div className="space-y-2.5">
                    {article.vocabulary.map((item, idx) => {
                      const normalized = item.word.trim().toLowerCase();
                      const isAdded = existingFrWords.has(normalized);
                      const isHighlightedCard = selectedVocabIdx === idx;
                      const speakWordId = `fr-vocab-${idx}`;
                      const speakExId = `fr-vocab-ex-${idx}`;
                      const isSpeakingWord = speakingArticleId === speakWordId;
                      const isSpeakingEx = speakingArticleId === speakExId;

                      return (
                        <div
                          key={`${item.word}-${idx}`}
                          className={`rounded-xl border p-3 space-y-1.5 transition-colors ${
                            isHighlightedCard
                              ? 'bg-[#FF2D55]/8 dark:bg-[#FF375F]/15 border-[#FF2D55]/45'
                              : 'bg-[#F8F8FA] dark:bg-[#2C2C2E]/70 border-black/6 dark:border-white/8'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-1.5">
                                <GenderedFrenchWord
                                  item={item}
                                  className="text-[16px] font-bold text-[#1C1C1E] dark:text-white"
                                />
                                {item.phonetic && (
                                  <span className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                                    {item.phonetic}
                                  </span>
                                )}
                                <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md bg-black/6 dark:bg-white/12 text-zinc-600 dark:text-zinc-300">
                                  {item.pos}
                                </span>
                              </div>
                              <p className="text-[13.5px] font-medium text-[#1C1C1E] dark:text-zinc-100 mt-0.5">
                                {item.meaning_zh}
                              </p>
                            </div>

                            <div className="shrink-0 flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`發音 ${item.word}`}
                                onClick={() =>
                                  onSpeakText(formatFrenchDisplayWord(item), speakWordId)
                                }
                                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                                  isSpeakingWord
                                    ? 'bg-[#FF2D55] text-white'
                                    : 'bg-white dark:bg-[#1C1C1E] text-zinc-600 dark:text-zinc-300 border border-black/8 dark:border-white/10'
                                }`}
                              >
                                <Volume2 className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => onAddVocabToDeck(item, article)}
                                disabled={isAdded}
                                className={`h-8 px-2.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1 transition-colors ${
                                  isAdded
                                    ? 'bg-[#34C759]/15 text-[#248A3D] dark:bg-[#30D158]/20 dark:text-[#30D158] cursor-default'
                                    : 'bg-[#007AFF] dark:bg-[#0A84FF] text-white active:opacity-85'
                                }`}
                              >
                                {isAdded ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>已在字庫</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>加入字庫</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {item.context_sentence && (
                            <div className="rounded-lg bg-white/80 dark:bg-black/30 px-2.5 py-2 flex items-start justify-between gap-2 border border-black/5 dark:border-white/6">
                              <div className="text-[12.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed space-y-0.5">
                                <p>
                                  <span className="font-semibold text-zinc-400 dark:text-zinc-500 mr-1">
                                    例
                                  </span>
                                  {item.context_sentence}
                                </p>
                                {item.context_sentence_zh && (
                                  <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                                    {item.context_sentence_zh}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                aria-label="朗讀原文例句"
                                onClick={() => onSpeakText(item.context_sentence, speakExId)}
                                className={`shrink-0 w-7 h-7 rounded-md flex items-center justify-center ${
                                  isSpeakingEx
                                    ? 'bg-[#FF2D55] text-white'
                                    : 'text-zinc-500 hover:text-[#FF2D55]'
                                }`}
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Practical Expressions & Grammar */}
                <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
                      實用表達與基礎文法
                    </h3>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#AF52DE]/14 text-[#8944AB] dark:bg-[#BF5AF2]/22 dark:text-[#DA8FFF]">
                      {article.grammar.length} 句型
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {article.grammar.map((g, idx) => {
                      const speakGramId = `fr-grammar-${idx}`;
                      const isSpeakingGram = speakingArticleId === speakGramId;
                      return (
                        <div
                          key={`${g.pattern}-${idx}`}
                          className="rounded-xl bg-[#F8F8FA] dark:bg-[#2C2C2E]/70 border border-black/6 dark:border-white/8 p-3 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#5856D6] dark:bg-[#5E5CE6] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-[15px] font-bold text-[#1C1C1E] dark:text-white">
                              {g.pattern}
                            </span>
                          </div>

                          <div className="space-y-1 text-[12.5px]">
                            <p className="text-zinc-600 dark:text-zinc-300">
                              <span className="inline-block font-semibold text-[#5856D6] dark:text-[#9D9BFF] mr-1.5">
                                結構
                              </span>
                              <span className="font-mono text-[12px] bg-black/5 dark:bg-white/10 px-1.5 py-0.5 rounded">
                                {g.structure}
                              </span>
                            </p>
                            <p className="text-[#1C1C1E] dark:text-zinc-100 font-medium">
                              <span className="inline-block font-semibold text-[#34C759] dark:text-[#30D158] mr-1.5">
                                語意
                              </span>
                              {g.meaning_zh}
                            </p>
                          </div>

                          {g.example_from_text && (
                            <div className="rounded-lg bg-white/85 dark:bg-black/30 px-2.5 py-2 flex items-start justify-between gap-2 border border-black/5 dark:border-white/6">
                              <p className="text-[12.5px] text-[#1C1C1E] dark:text-zinc-200 leading-relaxed">
                                <span className="font-semibold text-[#FF2D55] dark:text-[#FF6482] mr-1">
                                  原文例句：
                                </span>
                                {g.example_from_text}
                              </p>
                              <button
                                type="button"
                                aria-label="朗讀文法例句"
                                onClick={() => onSpeakText(g.example_from_text, speakGramId)}
                                className={`shrink-0 w-7 h-7 rounded-md flex items-center justify-center ${
                                  isSpeakingGram
                                    ? 'bg-[#FF2D55] text-white'
                                    : 'text-zinc-500 hover:text-[#FF2D55]'
                                }`}
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <p className="text-[12.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                            <span className="font-semibold text-zinc-500 dark:text-zinc-400 mr-1">
                              解析：
                            </span>
                            {g.explanation_zh}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Practice CTA Banner */}
            <div className="rounded-2xl bg-gradient-to-br from-[#FF2D55]/10 to-[#5856D6]/10 dark:from-[#FF375F]/18 dark:to-[#5E5CE6]/18 border border-[#FF2D55]/20 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-[13.5px] font-bold text-[#1C1C1E] dark:text-white">
                讀完今天的法文議題了？馬上去測驗摘取的單字！
              </div>
              <button
                type="button"
                onClick={() => {
                  onStopSpeak();
                  setActiveSubTab('vocab');
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#FF2D55] dark:bg-[#FF375F] text-white text-[13px] font-bold flex items-center justify-center gap-1.5 shrink-0"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>開始議題單字練習</span>
              </button>
            </div>

            <p className="text-center text-[11px] text-zinc-400 dark:text-zinc-500 pt-1">
              每日台灣時間 08:00 自動產出 A1–A2 法文議題短文並摘取實用單字
            </p>
          </>
        )}
      </div>
    </section>
  );
}
