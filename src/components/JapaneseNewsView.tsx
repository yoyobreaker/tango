import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  Eye,
  EyeOff,
  Headphones,
  Languages,
  Newspaper,
  Plus,
  RefreshCw,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  JapaneseNewsArticle,
  JapaneseNewsIndexEntry,
  NewsReviewProgress,
  NewsVocabularyItem,
} from '../types/news';
import { fetchNewsArticle, fetchNewsIndex } from '../utils/japaneseNews';
import { getDueNewsEntries, getNewsReviewStatus } from '../utils/newsPractice';
import { parseRubySegments, splitParagraphs, stripRubyMarkup } from '../utils/rubyParser';
import { NewsShadowingPanel } from './NewsShadowingPanel';
import { NewsVocabPracticePanel } from './NewsVocabPracticePanel';

interface JapaneseNewsViewProps {
  initialDate?: string | null;
  showJaFurigana: boolean;
  onToggleFurigana: () => void;
  existingJaWords: Set<string>;
  newsReviews: Record<string, NewsReviewProgress>;
  preferredVoiceName: string;
  preferOnlineAudio: boolean;
  onAddVocabToDeck: (item: NewsVocabularyItem, articleDate: string) => void;
  onBatchAddVocabToDeck: (items: NewsVocabularyItem[], articleDate: string) => void;
  onToggleMasteredSentence: (
    date: string,
    titlePlain: string,
    category: string | undefined,
    sentenceIndex: number
  ) => void;
  onRecordNewsReview: (
    date: string,
    titlePlain: string,
    category: string | undefined,
    outcome: 'pass' | 'again',
    extras: {
      shadowingCompleted?: boolean;
      vocabAccuracy?: number;
      masteredSentences?: number[];
    }
  ) => void;
  onSpeakText: (text: string, targetId: string) => void;
  onStopSpeak: () => void;
  speakingNewsId: string | null;
}

type NewsSubTab = 'read' | 'shadowing' | 'vocab';

function RubyText({
  text,
  showFurigana,
  className = '',
}: {
  text: string;
  showFurigana: boolean;
  className?: string;
}) {
  const segments = parseRubySegments(text);
  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <span key={idx}>{seg.text}</span>;
        }
        if (!showFurigana) {
          return <span key={idx}>{seg.base}</span>;
        }
        return (
          <ruby key={idx}>
            {seg.base}
            <rp>(</rp>
            <rt>{seg.rt}</rt>
            <rp>)</rp>
          </ruby>
        );
      })}
    </span>
  );
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[1]}/${parts[2]}`;
}

export function JapaneseNewsView({
  initialDate,
  showJaFurigana,
  onToggleFurigana,
  existingJaWords,
  newsReviews,
  preferredVoiceName,
  preferOnlineAudio,
  onAddVocabToDeck,
  onBatchAddVocabToDeck,
  onToggleMasteredSentence,
  onRecordNewsReview,
  onSpeakText,
  onStopSpeak,
  speakingNewsId,
}: JapaneseNewsViewProps) {
  const [entries, setEntries] = useState<JapaneseNewsIndexEntry[]>([]);
  const [preferredSource, setPreferredSource] = useState<'remote' | 'local'>('remote');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<NewsSubTab>('read');
  const [article, setArticle] = useState<JapaneseNewsArticle | null>(null);
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [loadingArticle, setLoadingArticle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);

  const dueEntries = useMemo(
    () => getDueNewsEntries(entries, newsReviews),
    [entries, newsReviews]
  );

  const currentReviewStatus = useMemo(
    () => (selectedDate ? getNewsReviewStatus(selectedDate, newsReviews) : null),
    [selectedDate, newsReviews]
  );

  const loadIndex = useCallback(async (keepDate?: string) => {
    setLoadingIndex(true);
    setError(null);
    try {
      const { index, source } = await fetchNewsIndex();
      setPreferredSource(source);
      setEntries(index.articles);
      const preferredDate = keepDate ?? initialDate ?? undefined;
      const nextDate =
        preferredDate && index.articles.some((a) => a.date === preferredDate)
          ? preferredDate
          : index.articles[0]?.date ?? '';
      setSelectedDate(nextDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法取得每日新聞清單');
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
    onStopSpeak();

    const entry = entries.find((e) => e.date === selectedDate);
    const targetFile = entry?.file ?? `${selectedDate}.json`;

    fetchNewsArticle(targetFile, preferredSource)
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
        <RefreshCw className="w-7 h-7 text-[#007AFF] animate-spin mb-2.5" />
        <p className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">
          正在載入每日朝日新聞精讀…
        </p>
      </section>
    );
  }

  if (error && !article) {
    return (
      <section className="flex-1 min-h-0 flex flex-col items-center justify-center px-5 text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#FF3B30]/12 text-[#FF3B30] flex items-center justify-center">
          <Newspaper className="w-6 h-6" />
        </div>
        <div>
          <p className="text-[16px] font-bold text-[#1C1C1E] dark:text-white mb-1">
            暫時無法載入朝日新聞
          </p>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{error}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadIndex(selectedDate)}
          className="min-h-[42px] px-5 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-[14px] font-semibold flex items-center gap-1.5"
        >
          <RefreshCw className="w-4 h-4" />
          <span>重新載入</span>
        </button>
      </section>
    );
  }

  const fullArticlePlainText = article ? stripRubyMarkup(article.content_jp) : '';
  const paragraphsJp = article ? splitParagraphs(article.content_jp) : [];
  const paragraphsZh = article ? splitParagraphs(article.content_zh) : [];
  const isSpeakingFull = speakingNewsId === 'news-full';

  return (
    <section className="flex-1 min-h-0 overflow-y-auto px-[var(--app-px)] pt-1 lg:pt-4 pb-6">
      <div className="max-w-[1160px] mx-auto space-y-3">
      {/* Archive Date Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-2.5 shadow-xs space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-zinc-600 dark:text-zinc-300">
            <Calendar className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#64D2FF]" />
            <span>每日新聞存檔（共 {entries.length} 篇）</span>
          </div>
          <div className="flex items-center gap-1.5">
            {entries.length > 1 && (
              <select
                aria-label="選擇歷史新聞日期"
                value={selectedDate}
                onChange={(e) => handleSelectDate(e.target.value)}
                className="h-7 px-2 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[12px] font-semibold text-[#1C1C1E] dark:text-white border border-black/6 dark:border-white/10 outline-none"
              >
                {entries.map((entry) => (
                  <option key={entry.date} value={entry.date}>
                    {entry.date} {entry.category ? `· ${entry.category}` : ''}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void loadIndex(selectedDate)}
              title="重新整理最新新聞"
              aria-label="重新整理最新新聞"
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
            const revStatus = getNewsReviewStatus(entry.date, newsReviews);
            return (
              <button
                key={entry.date}
                type="button"
                onClick={() => handleSelectDate(entry.date)}
                className={`shrink-0 h-8 px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {revStatus.status === 'due' && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? 'bg-amber-300' : 'bg-[#FF9500]'
                    }`}
                  />
                )}
                {(revStatus.status === 'scheduled' || revStatus.status === 'mastered') && (
                  <Check
                    className={`w-3 h-3 ${
                      active ? 'text-emerald-200' : 'text-[#34C759]'
                    }`}
                  />
                )}
                <span>{formatShortDate(entry.date)}</span>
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

        {/* Due News Review Banner */}
        {dueEntries.length > 0 && (
          <div className="rounded-xl bg-[#FF9500]/12 dark:bg-[#FF9F0A]/18 border border-[#FF9500]/25 px-2.5 py-2 space-y-1.5">
            <div className="text-[11.5px] font-bold text-[#C93400] dark:text-[#FFB340]">
              今日新聞複習待辦（{dueEntries.length} 篇到期）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {dueEntries.map((de) => (
                <button
                  key={de.date}
                  type="button"
                  onClick={() => {
                    onStopSpeak();
                    setSelectedDate(de.date);
                    setActiveSubTab('shadowing');
                  }}
                  className="h-7 px-2.5 rounded-lg bg-[#FF9500] text-white text-[11px] font-bold flex items-center gap-1"
                >
                  <Headphones className="w-3 h-3" />
                  <span>複習 {formatShortDate(de.date)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3-Segment Practice Switcher */}
      <div
        role="tablist"
        aria-label="每日新聞學習模式"
        className="grid grid-cols-3 p-0.5 rounded-xl bg-black/7 dark:bg-white/12"
      >
        {(
          [
            { id: 'read', label: '精讀筆記', Icon: BookOpen },
            { id: 'shadowing', label: 'Shadowing', Icon: Headphones },
            { id: 'vocab', label: '單字練習', Icon: ClipboardCheck },
          ] as Array<{ id: NewsSubTab; label: string; Icon: typeof BookOpen }>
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
              className={`h-[34px] rounded-[10px] text-[12px] font-semibold flex items-center justify-center gap-1 transition-all ${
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
          <RefreshCw className="w-4 h-4 animate-spin text-[#007AFF]" />
          <span>載入文章筆記中…</span>
        </div>
      )}

      {!loadingArticle && article && activeSubTab === 'shadowing' && (
        <div className="max-w-[820px] mx-auto">
          <NewsShadowingPanel
          article={article}
          reviewProgress={currentReviewStatus?.progress ?? null}
          preferredVoiceName={preferredVoiceName}
          preferOnlineAudio={preferOnlineAudio}
          onToggleMasteredSentence={(sentenceIndex) =>
            onToggleMasteredSentence(
              article.date,
              stripRubyMarkup(article.title),
              article.category,
              sentenceIndex
            )
          }
          onCompleteReview={(outcome, masteredSentences) =>
            onRecordNewsReview(
              article.date,
              stripRubyMarkup(article.title),
              article.category,
              outcome,
              { shadowingCompleted: true, masteredSentences }
            )
          }
        />
        </div>
      )}

      {!loadingArticle && article && activeSubTab === 'vocab' && (
        <div className="max-w-[820px] mx-auto">
          <NewsVocabPracticePanel
          article={article}
          existingJaWords={existingJaWords}
          showJaFurigana={showJaFurigana}
          reviewProgress={currentReviewStatus?.progress ?? null}
          speakingNewsId={speakingNewsId}
          onSpeakText={onSpeakText}
          onAddVocabToDeck={onAddVocabToDeck}
          onBatchAddVocabToDeck={onBatchAddVocabToDeck}
          onCompleteVocabReview={(outcome, accuracy) =>
            onRecordNewsReview(
              article.date,
              stripRubyMarkup(article.title),
              article.category,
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
            <div className="space-y-3">
          {/* 1. Headline Card */}
          <article className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {article.category && (
                <span className="px-2 py-0.5 rounded-full bg-[#007AFF]/12 text-[#0066CC] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]">
                  朝日新聞 · {article.category}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-[#5856D6]/12 text-[#5856D6] dark:bg-[#5E5CE6]/22 dark:text-[#9D9BFF]">
                {article.jlpt_level || 'N3–N2'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300">
                {article.date}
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

            <h2 className="text-[17px] font-bold text-[#1C1C1E] dark:text-white news-ruby leading-relaxed">
              <RubyText text={article.title} showFurigana={showJaFurigana} />
            </h2>

            <div className="flex items-center gap-2 pt-0.5">
              <a
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5 active:opacity-80"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#64D2FF]" />
                <span>朝日原文連結</span>
              </a>
              <button
                type="button"
                onClick={() =>
                  isSpeakingFull
                    ? onStopSpeak()
                    : onSpeakText(fullArticlePlainText, 'news-full')
                }
                className={`flex-1 min-h-[38px] px-3 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  isSpeakingFull
                    ? 'bg-[#FF3B30] text-white'
                    : 'bg-[#007AFF]/12 text-[#0066CC] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]'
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
            </div>
          </article>

          {/* 2. Article Body + Furigana Toggle + Collapsible Translation */}
          <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#007AFF] dark:text-[#64D2FF]" />
                <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
                  新聞內文精讀
                </h3>
              </div>

              <button
                type="button"
                onClick={onToggleFurigana}
                className={`h-8 px-2.5 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 border transition-colors ${
                  showJaFurigana
                    ? 'bg-[#007AFF]/12 text-[#0066CC] border-[#007AFF]/20 dark:bg-[#0A84FF]/22 dark:text-[#64D2FF] dark:border-[#0A84FF]/30'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300 border-transparent'
                }`}
              >
                {showJaFurigana ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>假名：開</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>假名：關</span>
                  </>
                )}
              </button>
            </div>

            <div className="space-y-3 text-[length:var(--news-body-size)] text-[#1C1C1E] dark:text-zinc-100 news-ruby">
              {paragraphsJp.map((para, idx) => (
                <p key={idx} className="leading-[2.15]">
                  <RubyText text={para} showFurigana={showJaFurigana} />
                </p>
              ))}
            </div>

            {/* Collapsible Chinese Translation (hidden by default) */}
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
                      : '顯示中文翻譯（建議先閱讀日文自我測驗）'}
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

          {/* 3. Key Vocabulary Cards */}
            </div>

            <div className="space-y-3">
          <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
                  重點生難字彙表
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FF9500]/14 text-[#C93400] dark:bg-[#FF9F0A]/22 dark:text-[#FFB340]">
                  {article.vocabulary.length} 詞
                </span>
              </div>
              {(() => {
                const unsynced = article.vocabulary.filter(
                  (v) => !existingJaWords.has(v.word.trim().toLowerCase())
                );
                return unsynced.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onBatchAddVocabToDeck(unsynced, article.date)}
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

            <div className="space-y-2.5">
              {article.vocabulary.map((item, idx) => {
                const normalized = item.word.trim().toLowerCase();
                const isAdded = existingJaWords.has(normalized);
                const speakWordId = `vocab-${idx}`;
                const speakExId = `vocab-ex-${idx}`;
                const isSpeakingWord = speakingNewsId === speakWordId;
                const isSpeakingEx = speakingNewsId === speakExId;

                return (
                  <div
                    key={`${item.word}-${idx}`}
                    className="rounded-xl bg-[#F8F8FA] dark:bg-[#2C2C2E]/70 border border-black/6 dark:border-white/8 p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="text-[16px] font-bold text-[#1C1C1E] dark:text-white">
                            {item.word}
                          </span>
                          <span className="text-[12.5px] font-medium text-[#007AFF] dark:text-[#64D2FF]">
                            {item.reading}
                          </span>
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
                          onClick={() => onSpeakText(item.reading || item.word, speakWordId)}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                            isSpeakingWord
                              ? 'bg-[#007AFF] text-white'
                              : 'bg-white dark:bg-[#1C1C1E] text-zinc-600 dark:text-zinc-300 border border-black/8 dark:border-white/10'
                          }`}
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onAddVocabToDeck(item, article.date)}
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
                        <p className="text-[12.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          <span className="font-semibold text-zinc-400 dark:text-zinc-500 mr-1">
                            例
                          </span>
                          {item.context_sentence}
                        </p>
                        <button
                          type="button"
                          aria-label="朗讀原文例句"
                          onClick={() => onSpeakText(item.context_sentence, speakExId)}
                          className={`shrink-0 w-7 h-7 rounded-md flex items-center justify-center ${
                            isSpeakingEx
                              ? 'bg-[#007AFF] text-white'
                              : 'text-zinc-500 hover:text-[#007AFF]'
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

          {/* 4. Core Grammar Patterns */}
          <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
                核心文法解析
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#AF52DE]/14 text-[#8944AB] dark:bg-[#BF5AF2]/22 dark:text-[#DA8FFF]">
                {article.grammar.length} 句型
              </span>
            </div>

            <div className="space-y-2.5">
              {article.grammar.map((g, idx) => {
                const speakGramId = `grammar-${idx}`;
                const isSpeakingGram = speakingNewsId === speakGramId;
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
                          接續
                        </span>
                        <span className="font-mono text-[12px] bg-black/5 dark:bg-white/10 px-1.5 py-0.5 rounded">
                          {g.connection}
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
                          <span className="font-semibold text-[#007AFF] dark:text-[#64D2FF] mr-1">
                            原文應用：
                          </span>
                          {g.example_from_text}
                        </p>
                        <button
                          type="button"
                          aria-label="朗讀文法例句"
                          onClick={() => onSpeakText(g.example_from_text, speakGramId)}
                          className={`shrink-0 w-7 h-7 rounded-md flex items-center justify-center ${
                            isSpeakingGram
                              ? 'bg-[#007AFF] text-white'
                              : 'text-zinc-500 hover:text-[#007AFF]'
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

          {/* Practice CTA Banner */}
            </div>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-[#007AFF]/10 to-[#5856D6]/10 dark:from-[#0A84FF]/18 dark:to-[#5E5CE6]/18 border border-[#007AFF]/20 p-3.5 space-y-2.5">
            <div className="text-[13.5px] font-bold text-[#1C1C1E] dark:text-white">
              讀完這篇朝日新聞了？馬上開始雙主軸強化！
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onStopSpeak();
                  setActiveSubTab('shadowing');
                }}
                className="min-h-[42px] rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-[12.5px] font-bold flex items-center justify-center gap-1.5"
              >
                <Headphones className="w-4 h-4" />
                <span>Shadowing 跟讀</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onStopSpeak();
                  setActiveSubTab('vocab');
                }}
                className="min-h-[42px] rounded-xl bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10 text-[12.5px] font-bold flex items-center justify-center gap-1.5"
              >
                <ClipboardCheck className="w-4 h-4 text-[#34C759]" />
                <span>新聞單字練習</span>
              </button>
            </div>
          </div>

          <p className="text-center text-[11px] text-zinc-400 dark:text-zinc-500 pt-1">
            每日台灣時間 08:00 自動抓取朝日新聞（N3–N2 · 約 300–600 字）並更新筆記
          </p>
        </>
      )}
      </div>
    </section>
  );
}
