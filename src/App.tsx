import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, BookOpen, Newspaper } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { BottomNav } from './components/BottomNav';
import { CardFormModal } from './components/CardFormModal';
import { DesktopSidebar } from './components/DesktopSidebar';
import { FrenchArticleView } from './components/FrenchArticleView';
import { HeaderBar } from './components/HeaderBar';
import { ImportExportModal } from './components/ImportExportModal';
import { JapaneseNewsView } from './components/JapaneseNewsView';
import { LockScreenModal } from './components/LockScreenModal';
import { SettingsStatsView } from './components/SettingsStatsView';
import { StudyView } from './components/StudyView';
import { LibraryView } from './components/LibraryView';
import { QuizView } from './components/QuizView';
import { useCloudSync } from './hooks/useCloudSync';
import { useDeviceProfile } from './hooks/useDeviceProfile';
import { useLockScreenSession } from './hooks/useLockScreenSession';
import { DEFAULT_REMOTE_WORD_BANK_URL } from './data/dailyWordBank';
import { createInitialSRS } from './data/seedData';
import type { FrenchArticleVocabItem, FrenchTopicArticle } from './types/frenchArticle';
import type { NewsVocabularyItem } from './types/news';
import {
  fetchFrenchArticle,
  fetchFrenchArticleIndex,
  frenchArticleVocabToCard,
} from './utils/frenchArticles';
import { computeNextFrenchArticleReview } from './utils/frenchArticlePractice';
import { computeNextNewsReview, createInitialNewsReview } from './utils/newsPractice';
import type {
  AppSettings,
  AppTab,
  Language,
  PersistedState,
  VocabCard,
} from './types/vocab';
import { getRemainingBankCounts, pullDailyWords } from './utils/dailyDrop';
import {
  applyQuizResult,
  getMorningEightAMMs,
  isAtOrAfterEightAM,
  isCardDue,
} from './utils/srs';
import { getCardSpeechText, speakText, stopSpeech } from './utils/speech';
import {
  appendRecentOutcome,
  clearPersistedState,
  getInitialState,
  getLocalDateKey,
  incrementDailyLog,
  loadPersistedState,
  sanitizeEnabledLanguages,
  savePersistedState,
} from './utils/storage';
import {
  fetchExternalWordBank,
  mergeWordBankPools,
  parseExternalWordBankText,
} from './utils/wordBankSource';

function getEightAMGateKey(date = new Date()): string {
  return `${getLocalDateKey(date)}-${isAtOrAfterEightAM(date) ? 'after' : 'before'}`;
}

interface ArticleDeepLink {
  lang: 'ja' | 'fr';
  date: string | null;
}

function parseInitialArticleDeepLink(): ArticleDeepLink | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const lang = params.get('lang');
  const mode = params.get('mode');
  const rawDate = params.get('date');
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;

  if (lang === 'ja' && mode === 'news') {
    return { lang: 'ja', date };
  }
  if (lang === 'fr' && mode === 'articles') {
    return { lang: 'fr', date };
  }
  return null;
}

export function App() {
  const [initialDeepLink] = useState<ArticleDeepLink | null>(() => parseInitialArticleDeepLink());
  const [state, setState] = useState<PersistedState>(() => {
    const loaded = loadPersistedState();
    if (!initialDeepLink) return loaded;
    const enabled = sanitizeEnabledLanguages(loaded.settings.enabledLanguages);
    const nextEnabled = enabled.includes(initialDeepLink.lang)
      ? enabled
      : sanitizeEnabledLanguages([...enabled, initialDeepLink.lang]);
    return {
      ...loaded,
      settings: {
        ...loaded.settings,
        enabledLanguages: nextEnabled,
        activeLanguage: initialDeepLink.lang,
      },
    };
  });
  const [eightAMGate, setEightAMGate] = useState(() => getEightAMGateKey());
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    initialDeepLink ? 'study' : 'quiz'
  );
  const [speakingTarget, setSpeakingTarget] = useState<'word' | 'example' | null>(null);
  const [jaStudyMode, setJaStudyMode] = useState<'cards' | 'news'>(() =>
    initialDeepLink?.lang === 'ja' ? 'news' : 'cards'
  );
  const [frStudyMode, setFrStudyMode] = useState<'cards' | 'articles'>(() =>
    initialDeepLink?.lang === 'fr' ? 'articles' : 'cards'
  );
  const [initialArticleDate] = useState<string | null>(() => initialDeepLink?.date ?? null);
  const [speakingNewsId, setSpeakingNewsId] = useState<string | null>(null);
  const [speakingFrArticleId, setSpeakingFrArticleId] = useState<string | null>(null);
  const [latestFrenchArticle, setLatestFrenchArticle] = useState<FrenchTopicArticle | null>(null);
  const [frenchArticleLoaded, setFrenchArticleLoaded] = useState(false);
  const latestFrenchArticleRef = useRef<FrenchTopicArticle | null>(null);
  const frenchArticleLoadedRef = useRef(false);

  const [editingCard, setEditingCard] = useState<VocabCard | null>(null);
  const [isCardFormOpen, setIsCardFormOpen] = useState(false);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [dropToast, setDropToast] = useState<string | null>(null);
  const [isSyncingWordBank, setIsSyncingWordBank] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const lastToastedDropRef = useRef<string | null>(null);

  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  // Listen to OS dark mode changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Clean article deep-link query params once consumed on mount
  useEffect(() => {
    if (initialDeepLink && typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [initialDeepLink]);

  const isDark =
    state.settings.theme === 'dark' ||
    (state.settings.theme === 'system' && systemPrefersDark);

  const deviceProfile = useDeviceProfile(state.settings.deviceProfileOverride);

  // Sync html.dark & theme-color meta for iOS Safari status bar
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    const meta = document.getElementById('theme-color-meta');
    if (meta) {
      meta.setAttribute('content', isDark ? '#000000' : '#F2F2F7');
    }
  }, [isDark]);

  // Persist to localStorage whenever state updates
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  const enabledLanguages = useMemo(
    () => sanitizeEnabledLanguages(state.settings.enabledLanguages),
    [state.settings.enabledLanguages]
  );

  const remainingBankCounts = useMemo(
    () =>
      getRemainingBankCounts(
        state.cards,
        state.dailyDrop.deliveredIds,
        state.wordBankPool,
        enabledLanguages
      ),
    [state.cards, state.dailyDrop.deliveredIds, state.wordBankPool, enabledLanguages]
  );

  // Automatic 08:00 AM daily new word delivery (directly into today's due queue)
  const runDailyEightAMDrop = useCallback(() => {
    const nowDate = new Date();
    const todayKey = getLocalDateKey(nowDate);

    setState((prev) => {
      const prevEnabled = sanitizeEnabledLanguages(prev.settings.enabledLanguages);
      if (!isAtOrAfterEightAM(nowDate)) return prev;
      if (!prev.settings.autoDailyDrop || prev.dailyDrop.lastDropDate === todayKey) {
        return prev;
      }
      if (
        prev.settings.frenchDailyFromArticle &&
        prevEnabled.includes('fr') &&
        !frenchArticleLoadedRef.current
      ) {
        return prev;
      }

      const activeFrArticle =
        prev.settings.frenchDailyFromArticle && prevEnabled.includes('fr')
          ? latestFrenchArticleRef.current
          : null;

      if (prev.wordBankPool.length === 0 && !activeFrArticle) {
        return prev;
      }

      const poolLanguages = activeFrArticle
        ? prevEnabled.filter((l) => l !== 'fr')
        : prevEnabled;

      let combinedCards: VocabCard[] = [];
      let combinedIds: string[] = [];

      if (poolLanguages.length > 0 && prev.wordBankPool.length > 0) {
        const drop = pullDailyWords(
          prev.cards,
          prev.dailyDrop.deliveredIds,
          prev.wordBankPool,
          prev.settings.dailyNewPerLang,
          'all',
          nowDate.getTime(),
          prev.recentOutcomes,
          poolLanguages
        );
        combinedCards = [...drop.addedCards];
        combinedIds = [...drop.addedIds];
      }

      if (activeFrArticle) {
        const existingFrSet = new Set(
          prev.cards
            .filter((c) => c.language === 'fr')
            .map((c) => c.word.trim().toLowerCase())
        );
        const frArticleCards = activeFrArticle.vocabulary
          .filter((v) => v.word.trim() && !existingFrSet.has(v.word.trim().toLowerCase()))
          .slice(0, prev.settings.dailyNewPerLang)
          .map((item, idx) =>
            frenchArticleVocabToCard(item, activeFrArticle, nowDate.getTime(), idx)
          );

        if (frArticleCards.length > 0) {
          combinedCards = [...combinedCards, ...frArticleCards];
          combinedIds = [...combinedIds, ...frArticleCards.map((c) => c.id)];
        } else if (prev.wordBankPool.length > 0) {
          const frFallback = pullDailyWords(
            [...prev.cards, ...combinedCards],
            [...prev.dailyDrop.deliveredIds, ...combinedIds],
            prev.wordBankPool,
            prev.settings.dailyNewPerLang,
            'fr',
            nowDate.getTime(),
            prev.recentOutcomes,
            prevEnabled
          );
          combinedCards = [...combinedCards, ...frFallback.addedCards];
          combinedIds = [...combinedIds, ...frFallback.addedIds];
        }
      }

      const todayEightAM = getMorningEightAMMs(0, nowDate.getTime());
      const dueAlignedCards = combinedCards.map((card) => ({
        ...card,
        srs: { ...card.srs, dueAt: todayEightAM },
      }));

      if (dueAlignedCards.length > 0 && lastToastedDropRef.current !== `drop-${todayKey}`) {
        lastToastedDropRef.current = `drop-${todayKey}`;
        setDropToast(`今日新字已加入待考（+${dueAlignedCards.length}）`);
      }

      return {
        ...prev,
        cards: dueAlignedCards.length > 0 ? [...prev.cards, ...dueAlignedCards] : prev.cards,
        dailyDrop: {
          lastDropDate: todayKey,
          deliveredIds:
            combinedIds.length > 0
              ? [...prev.dailyDrop.deliveredIds, ...combinedIds]
              : prev.dailyDrop.deliveredIds,
        },
      };
    });
  }, []);

  const handleSyncWordBank = useCallback(
    async (urlOverride?: string, opts?: { silent?: boolean }) => {
      const targetUrl = (urlOverride ?? state.settings.wordBankUrl).trim();
      if (!targetUrl) {
        setSyncError('請輸入有效的單字庫網址。');
        return;
      }
      setIsSyncingWordBank(true);
      setSyncError(null);
      try {
        const result = await fetchExternalWordBank(targetUrl);
        const now = Date.now();
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            wordBankUrl: targetUrl,
            wordBankName: result.name,
          },
          wordBankPool: result.items,
          wordBankSyncedAt: now,
        }));
        if (!opts?.silent) {
          setDropToast(
            `已同步「${result.name}」共 ${result.items.length} 字${result.usedFallback ? '（本地備援）' : ''}`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '同步失敗';
        setSyncError(msg);
        if (!opts?.silent) {
          setDropToast(msg);
        }
      } finally {
        setIsSyncingWordBank(false);
      }
    },
    [state.settings.wordBankUrl]
  );

  const handleImportWordBankPool = useCallback(
    (text: string, filename: string, mode: 'replace' | 'merge') => {
      const baseName = filename.replace(/\.[^.]+$/, '') || '自訂外部單字庫';
      const parsed = parseExternalWordBankText(text, baseName);
      if (parsed.items.length === 0) {
        const msg = parsed.errors[0] || '檔案中沒有有效的單字資料。';
        setSyncError(msg);
        setDropToast(msg);
        return;
      }
      setSyncError(null);
      const now = Date.now();
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          wordBankName: mode === 'replace' ? parsed.name : `${prev.settings.wordBankName} + ${parsed.name}`,
        },
        wordBankPool: mergeWordBankPools(prev.wordBankPool, parsed.items, mode),
        wordBankSyncedAt: now,
      }));
      setDropToast(
        `已${mode === 'replace' ? '載入' : '追加'}「${parsed.name}」${parsed.items.length} 字到隨機抽發池`
      );
    },
    []
  );

  const handleResetDeliveredHistory = useCallback(() => {
    setState((prev) => ({
      ...prev,
      dailyDrop: {
        lastDropDate: null,
        deliveredIds: [],
      },
    }));
    setDropToast('已重置抽發紀錄，抽發池中尚未加入的單字可再次隨機抽發。');
  }, []);

  // Auto-fetch or upgrade default external pool on mount
  useEffect(() => {
    const url = state.settings.wordBankUrl.trim();
    const needsInitial = state.wordBankPool.length === 0 && Boolean(url);
    const hasLegacyMathPool = state.wordBankPool.some(
      (w) =>
        w.language === 'en' &&
        (w.topic === '數學核心' ||
          w.topic === '代數與函數' ||
          w.topic === '幾何與空間' ||
          w.topic === '機率與統計')
    );
    const needsUpgradeTo900 =
      url === DEFAULT_REMOTE_WORD_BANK_URL &&
      (state.wordBankPool.length < 900 || !state.wordBankPool[0]?.topic || hasLegacyMathPool);

    if (needsInitial || needsUpgradeTo900) {
      void handleSyncWordBank(url, { silent: true });
    }
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch latest French topic article on mount for daily article word extraction
  useEffect(() => {
    let cancelled = false;
    fetchFrenchArticleIndex()
      .then(async ({ index, source }) => {
        const first = index.articles[0];
        if (!first) return null;
        return fetchFrenchArticle(first.file, source);
      })
      .then((loaded) => {
        if (!cancelled && loaded) {
          latestFrenchArticleRef.current = loaded;
          setLatestFrenchArticle(loaded);
        }
      })
      .catch(() => {
        // Fallback smoothly to wordBankPool if article fetch fails
      })
      .finally(() => {
        if (!cancelled) {
          frenchArticleLoadedRef.current = true;
          setFrenchArticleLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const waitingForFrArticle =
      state.settings.frenchDailyFromArticle &&
      enabledLanguages.includes('fr') &&
      !frenchArticleLoaded;
    if ((state.wordBankPool.length > 0 || latestFrenchArticle) && !waitingForFrArticle) {
      runDailyEightAMDrop();
    }
  }, [
    state.wordBankPool.length,
    state.settings.frenchDailyFromArticle,
    enabledLanguages,
    frenchArticleLoaded,
    latestFrenchArticle,
    runDailyEightAMDrop,
  ]);

  useEffect(() => {
    const syncGateAndDrop = () => {
      setEightAMGate(getEightAMGateKey());
      runDailyEightAMDrop();
    };
    syncGateAndDrop();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncGateAndDrop();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(syncGateAndDrop, 30_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [runDailyEightAMDrop]);

  useEffect(() => {
    if (!dropToast) return;
    const timer = window.setTimeout(() => setDropToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [dropToast]);

  const handleClaimBonusWords = useCallback((target: Language | 'all') => {
    const todayKey = getLocalDateKey();
    setState((prev) => {
      const prevEnabled = sanitizeEnabledLanguages(prev.settings.enabledLanguages);
      const canUseFrArticle =
        prev.settings.frenchDailyFromArticle &&
        Boolean(latestFrenchArticleRef.current) &&
        (target === 'fr' || (target === 'all' && prevEnabled.includes('fr')));

      if (prev.wordBankPool.length === 0 && !canUseFrArticle) {
        setDropToast('尚未載入外部單字庫，請先在「設定」同步網址或匯入字庫。');
        return prev;
      }

      const now = Date.now();
      let combinedCards: VocabCard[] = [];
      let combinedIds: string[] = [];
      const countsByLang: Record<Language, number> = { en: 0, ja: 0, fr: 0 };

      if (canUseFrArticle && latestFrenchArticleRef.current) {
        const article = latestFrenchArticleRef.current;
        const existingFrSet = new Set(
          prev.cards
            .filter((c) => c.language === 'fr')
            .map((c) => c.word.trim().toLowerCase())
        );
        const frPicked = article.vocabulary
          .filter((v) => v.word.trim() && !existingFrSet.has(v.word.trim().toLowerCase()))
          .slice(0, prev.settings.dailyNewPerLang)
          .map((item, idx) => frenchArticleVocabToCard(item, article, now, idx));
        if (frPicked.length > 0) {
          combinedCards = [...frPicked];
          combinedIds = frPicked.map((c) => c.id);
          countsByLang.fr = frPicked.length;
        }
      }

      const needPoolFallbackForFr = target === 'fr' && countsByLang.fr === 0;
      if (prev.wordBankPool.length > 0) {
        if (target === 'all') {
          const poolLangs =
            canUseFrArticle && countsByLang.fr > 0
              ? prevEnabled.filter((l) => l !== 'fr')
              : prevEnabled;
          if (poolLangs.length > 0) {
            const drop = pullDailyWords(
              [...prev.cards, ...combinedCards],
              [...prev.dailyDrop.deliveredIds, ...combinedIds],
              prev.wordBankPool,
              prev.settings.dailyNewPerLang,
              'all',
              now,
              prev.recentOutcomes,
              poolLangs
            );
            combinedCards = [...combinedCards, ...drop.addedCards];
            combinedIds = [...combinedIds, ...drop.addedIds];
            countsByLang.en += drop.countsByLang.en;
            countsByLang.ja += drop.countsByLang.ja;
            countsByLang.fr += drop.countsByLang.fr;
          }
        } else if (target !== 'fr' || needPoolFallbackForFr) {
          const drop = pullDailyWords(
            [...prev.cards, ...combinedCards],
            [...prev.dailyDrop.deliveredIds, ...combinedIds],
            prev.wordBankPool,
            prev.settings.dailyNewPerLang,
            target,
            now,
            prev.recentOutcomes,
            prevEnabled
          );
          combinedCards = [...combinedCards, ...drop.addedCards];
          combinedIds = [...combinedIds, ...drop.addedIds];
          countsByLang[target] += drop.countsByLang[target];
        }
      }

      if (combinedCards.length === 0) {
        setDropToast('目前抽發池與今日議題單字皆已全數收錄，可在「設定」更換字庫或追加匯入！');
        return prev;
      }
      if (target === 'all') {
        const summary = prevEnabled
          .map((l) => `${l.toUpperCase()} +${countsByLang[l]}`)
          .join(' · ');
        setDropToast(`已匯入新單字：${summary}`);
      } else {
        setDropToast(
          countsByLang.fr > 0 && canUseFrArticle && !needPoolFallbackForFr
            ? `已從今日法文議題匯入 +${countsByLang.fr} 個新單字`
            : `已隨機抽發 ${target.toUpperCase()} +${countsByLang[target]} 個新單字`
        );
      }
      return {
        ...prev,
        cards: [...prev.cards, ...combinedCards],
        dailyDrop: {
          lastDropDate: prev.dailyDrop.lastDropDate ?? todayKey,
          deliveredIds: [...prev.dailyDrop.deliveredIds, ...combinedIds],
        },
      };
    });
  }, []);

  const activeLanguage = state.settings.activeLanguage;

  const dueCounts = useMemo(() => {
    const now = eightAMGate ? Date.now() : Date.now();
    const counts: Record<Language, number> = { en: 0, ja: 0, fr: 0 };
    for (const c of state.cards) {
      if (isCardDue(c, now)) {
        counts[c.language] += 1;
      }
    }
    return counts;
  }, [state.cards, eightAMGate]);

  const languageCards = useMemo(
    () => state.cards.filter((c) => c.language === activeLanguage),
    [state.cards, activeLanguage]
  );

  const dueQueue = useMemo(() => {
    const now = eightAMGate ? Date.now() : Date.now();
    return languageCards
      .filter((c) => isCardDue(c, now))
      .sort((a, b) => a.srs.dueAt - b.srs.dueAt);
  }, [languageCards, eightAMGate]);

  // Lock screen audio / MediaSession queue (prioritize due cards across active language or enabled languages)
  const lockPool = useMemo(() => {
    const langDue = dueQueue;
    if (langDue.length > 0) return langDue;
    if (languageCards.length > 0) return languageCards;
    return state.cards.filter((c) => enabledLanguages.includes(c.language));
  }, [dueQueue, languageCards, state.cards, enabledLanguages]);

  const lockSession = useLockScreenSession({
    cards: lockPool,
    isDark,
    speechRate: state.settings.speechRate,
    preferredVoices: state.settings.preferredVoices,
    preferOnlineAudio: state.settings.preferOnlineAudio,
  });

  const handleSelectLanguage = useCallback((lang: Language) => {
    stopSpeech();
    setSpeakingTarget(null);
    setSpeakingNewsId(null);
    setSpeakingFrArticleId(null);
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, activeLanguage: lang },
    }));
  }, []);

  const handleToggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, theme: isDark ? 'light' : 'dark' },
    }));
  }, [isDark]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleToggleLanguageEnabled = useCallback((lang: Language) => {
    const langLabel: Record<Language, string> = {
      en: 'EN 英文',
      ja: 'JA 日文',
      fr: 'FR 法文',
    };
    let rejected = false;
    let enabledAfter = false;

    setState((prev) => {
      const current = sanitizeEnabledLanguages(prev.settings.enabledLanguages);
      const isEnabled = current.includes(lang);

      if (isEnabled) {
        if (current.length <= 1) {
          rejected = true;
          return prev;
        }
        const nextEnabled = sanitizeEnabledLanguages(current.filter((l) => l !== lang));
        const nextActive = nextEnabled.includes(prev.settings.activeLanguage)
          ? prev.settings.activeLanguage
          : nextEnabled[0];
        if (nextActive !== prev.settings.activeLanguage) {
          stopSpeech();
          setSpeakingTarget(null);
          setSpeakingNewsId(null);
          setSpeakingFrArticleId(null);
        }
        enabledAfter = false;
        return {
          ...prev,
          settings: {
            ...prev.settings,
            enabledLanguages: nextEnabled,
            activeLanguage: nextActive,
          },
        };
      }

      const nextEnabled = sanitizeEnabledLanguages([...current, lang]);
      enabledAfter = true;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          enabledLanguages: nextEnabled,
        },
      };
    });

    if (rejected) {
      setDropToast('至少需保留 1 種學習語言');
    } else {
      setDropToast(
        enabledAfter
          ? `已開啟 ${langLabel[lang]}`
          : `已隱藏 ${langLabel[lang]}（原有單字與進度仍完整保留）`
      );
    }
  }, []);

  const handleQuizAnswer = useCallback(
    (cardId: string, isCorrect: boolean, wasDue: boolean) => {
      const now = Date.now();
      const target = state.cards.find((c) => c.id === cardId);
      const outcome = applyQuizResult(
        target?.srs ?? {
          repetitions: 0,
          intervalDays: 0,
          easeFactor: 2.5,
          dueAt: 0,
          lastReviewedAt: null,
          lapses: 0,
        },
        isCorrect,
        wasDue,
        now
      );

      setState((prev) => {
        const card = prev.cards.find((c) => c.id === cardId);
        const cardLang = card?.language ?? activeLanguage;
        const updatedCards = prev.cards.map((c) =>
          c.id === cardId
            ? {
                ...c,
                srs: applyQuizResult(c.srs, isCorrect, wasDue, now).nextSrs,
                updatedAt: now,
              }
            : c
        );
        return {
          ...prev,
          cards: updatedCards,
          dailyLogs: incrementDailyLog(prev.dailyLogs, cardLang),
          recentOutcomes: appendRecentOutcome(prev.recentOutcomes, cardLang, {
            score: isCorrect ? 1 : 0,
            difficulty: card?.difficulty ?? 2,
            topic: card?.topic ?? '綜合',
            at: now,
          }),
        };
      });

      return outcome;
    },
    [state.cards, activeLanguage]
  );

  const handleSpeakWord = useCallback(
    (card: VocabCard) => {
      speakText(getCardSpeechText(card), card.language, {
        rate: state.settings.speechRate,
        preferredVoiceName: state.settings.preferredVoices[card.language],
        preferOnlineAudio: state.settings.preferOnlineAudio,
        onStart: () => setSpeakingTarget('word'),
        onEnd: () => setSpeakingTarget(null),
        onError: () => setSpeakingTarget(null),
      });
    },
    [state.settings.speechRate, state.settings.preferredVoices, state.settings.preferOnlineAudio]
  );

  const handleSpeakExample = useCallback(
    (card: VocabCard) => {
      if (!card.example) return;
      speakText(card.example, card.language, {
        rate: state.settings.speechRate,
        preferredVoiceName: state.settings.preferredVoices[card.language],
        preferOnlineAudio: state.settings.preferOnlineAudio,
        onStart: () => setSpeakingTarget('example'),
        onEnd: () => setSpeakingTarget(null),
        onError: () => setSpeakingTarget(null),
      });
    },
    [state.settings.speechRate, state.settings.preferredVoices, state.settings.preferOnlineAudio]
  );

  const handleSaveCard = useCallback((saved: VocabCard) => {
    setState((prev) => {
      const exists = prev.cards.some((c) => c.id === saved.id);
      const nextCards = exists
        ? prev.cards.map((c) => (c.id === saved.id ? saved : c))
        : [saved, ...prev.cards];
      const currentEnabled = sanitizeEnabledLanguages(prev.settings.enabledLanguages);
      const nextEnabled = currentEnabled.includes(saved.language)
        ? currentEnabled
        : sanitizeEnabledLanguages([...currentEnabled, saved.language]);
      return {
        ...prev,
        cards: nextCards,
        settings: {
          ...prev.settings,
          enabledLanguages: nextEnabled,
          activeLanguage: saved.language,
        },
      };
    });
    setIsCardFormOpen(false);
    setEditingCard(null);
  }, []);

  const handleDeleteCard = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== id),
    }));
  }, []);

  const handleImportCards = useCallback((incoming: VocabCard[], mode: 'merge' | 'replace') => {
    setState((prev) => {
      if (mode === 'replace') {
        return { ...prev, cards: incoming };
      }
      const existingMap = new Map(
        prev.cards.map((c) => [`${c.language}:${c.word.toLowerCase()}`, c])
      );
      for (const card of incoming) {
        existingMap.set(`${card.language}:${card.word.toLowerCase()}`, card);
      }
      return { ...prev, cards: [...existingMap.values()] };
    });
  }, []);

  const existingJaWords = useMemo(() => {
    const set = new Set<string>();
    for (const c of state.cards) {
      if (c.language === 'ja') {
        set.add(c.word.trim().toLowerCase());
      }
    }
    return set;
  }, [state.cards]);

  const handleAddNewsVocabToDeck = useCallback(
    (item: NewsVocabularyItem, articleDate: string) => {
      const normalized = item.word.trim().toLowerCase();
      const alreadyExists = state.cards.some(
        (c) => c.language === 'ja' && c.word.trim().toLowerCase() === normalized
      );
      if (alreadyExists) {
        setDropToast(`「${item.word}」已在你的日文單字庫中`);
        return;
      }

      const now = Date.now();
      const newCard: VocabCard = {
        id: `ja-news-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        language: 'ja',
        word: item.word.trim(),
        reading: item.reading.trim(),
        furigana: item.word.trim(),
        pos: item.pos.trim(),
        meaningZh: item.meaning_zh.trim(),
        example: item.context_sentence.trim(),
        exampleZh: `朝日新聞 ${articleDate} 精讀例句`,
        topic: '朝日新聞',
        difficulty: 2,
        srs: createInitialSRS(now),
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        cards: [newCard, ...prev.cards],
      }));
      setDropToast(`已將「${item.word}」加入日文單字庫！`);
    },
    [state.cards]
  );

  const handleStopNewsSpeak = useCallback(() => {
    stopSpeech();
    setSpeakingNewsId(null);
  }, []);

  const handleBatchAddNewsVocabToDeck = useCallback(
    (items: NewsVocabularyItem[], articleDate: string) => {
      if (items.length === 0) return;
      const now = Date.now();
      let addedCount = 0;

      setState((prev) => {
        const existingSet = new Set(
          prev.cards
            .filter((c) => c.language === 'ja')
            .map((c) => c.word.trim().toLowerCase())
        );
        const newCards: VocabCard[] = [];
        items.forEach((item, idx) => {
          const norm = item.word.trim().toLowerCase();
          if (!norm || existingSet.has(norm)) return;
          existingSet.add(norm);
          newCards.push({
            id: `ja-news-${now.toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            language: 'ja',
            word: item.word.trim(),
            reading: item.reading.trim(),
            furigana: item.word.trim(),
            pos: item.pos.trim(),
            meaningZh: item.meaning_zh.trim(),
            example: item.context_sentence.trim(),
            exampleZh: `朝日新聞 ${articleDate} 精讀例句`,
            topic: '朝日新聞',
            difficulty: 2,
            srs: createInitialSRS(now),
            createdAt: now,
            updatedAt: now,
          });
        });

        addedCount = newCards.length;
        if (newCards.length === 0) return prev;
        return {
          ...prev,
          cards: [...newCards, ...prev.cards],
        };
      });

      if (addedCount > 0) {
        setDropToast(`已將 ${addedCount} 個朝日新聞單字加入每日 1-3-7 字庫！`);
      } else {
        setDropToast('本篇新聞單字都已在你的日文單字庫中囉！');
      }
    },
    []
  );

  const handleToggleMasteredSentence = useCallback(
    (
      date: string,
      titlePlain: string,
      category: string | undefined,
      sentenceIndex: number
    ) => {
      setState((prev) => {
        const current =
          prev.newsReviews[date] ??
          createInitialNewsReview(date, titlePlain, category);
        const exists = current.masteredSentences.includes(sentenceIndex);
        const nextSentences = exists
          ? current.masteredSentences.filter((i) => i !== sentenceIndex)
          : [...current.masteredSentences, sentenceIndex].sort((a, b) => a - b);

        return {
          ...prev,
          newsReviews: {
            ...prev.newsReviews,
            [date]: {
              ...current,
              titlePlain: titlePlain || current.titlePlain,
              category: category ?? current.category,
              masteredSentences: nextSentences,
            },
          },
        };
      });
    },
    []
  );

  const handleRecordNewsReview = useCallback(
    (
      date: string,
      titlePlain: string,
      category: string | undefined,
      outcome: 'pass' | 'again',
      extras: {
        shadowingCompleted?: boolean;
        vocabAccuracy?: number;
        masteredSentences?: number[];
      }
    ) => {
      const now = Date.now();
      let nextIntervalDays = 1;
      setState((prev) => {
        const updated = computeNextNewsReview(
          prev.newsReviews[date],
          { date, titlePlain, category },
          outcome,
          extras,
          now
        );
        nextIntervalDays = updated.intervalDays;
        return {
          ...prev,
          dailyLogs: incrementDailyLog(prev.dailyLogs, 'ja'),
          newsReviews: {
            ...prev.newsReviews,
            [date]: updated,
          },
        };
      });
      setDropToast(
        outcome === 'pass'
          ? `已完成 ${date} 新聞複習！排程推進至 ${nextIntervalDays} 天後回訪`
          : `已標記 ${date} 新聞明天繼續加強複習！`
      );
    },
    []
  );

  const handleSpeakNewsText = useCallback(
    (text: string, targetId: string) => {
      if (speakingNewsId === targetId) {
        stopSpeech();
        setSpeakingNewsId(null);
        return;
      }
      speakText(text, 'ja', {
        rate: state.settings.speechRate,
        preferredVoiceName: state.settings.preferredVoices.ja,
        preferOnlineAudio: state.settings.preferOnlineAudio,
        onStart: () => setSpeakingNewsId(targetId),
        onEnd: () => setSpeakingNewsId(null),
        onError: () => setSpeakingNewsId(null),
      });
    },
    [
      speakingNewsId,
      state.settings.speechRate,
      state.settings.preferredVoices.ja,
      state.settings.preferOnlineAudio,
    ]
  );

  const existingFrWords = useMemo(() => {
    const set = new Set<string>();
    for (const c of state.cards) {
      if (c.language === 'fr') {
        set.add(c.word.trim().toLowerCase());
      }
    }
    return set;
  }, [state.cards]);

  const handleAddFrArticleVocabToDeck = useCallback(
    (item: FrenchArticleVocabItem, article: FrenchTopicArticle) => {
      const normalized = item.word.trim().toLowerCase();
      const alreadyExists = state.cards.some(
        (c) => c.language === 'fr' && c.word.trim().toLowerCase() === normalized
      );
      if (alreadyExists) {
        setDropToast(`「${item.word}」已在你的法文單字庫中`);
        return;
      }

      const now = Date.now();
      const newCard = frenchArticleVocabToCard(item, article, now, 0);
      setState((prev) => ({
        ...prev,
        cards: [newCard, ...prev.cards],
      }));
      setDropToast(`已將「${item.word}」加入法文單字庫！`);
    },
    [state.cards]
  );

  const handleBatchAddFrArticleVocabToDeck = useCallback(
    (items: FrenchArticleVocabItem[], article: FrenchTopicArticle) => {
      if (items.length === 0) return;
      const now = Date.now();
      let addedCount = 0;

      setState((prev) => {
        const existingSet = new Set(
          prev.cards
            .filter((c) => c.language === 'fr')
            .map((c) => c.word.trim().toLowerCase())
        );
        const newCards: VocabCard[] = [];
        items.forEach((item, idx) => {
          const norm = item.word.trim().toLowerCase();
          if (!norm || existingSet.has(norm)) return;
          existingSet.add(norm);
          newCards.push(frenchArticleVocabToCard(item, article, now, idx));
        });

        addedCount = newCards.length;
        if (newCards.length === 0) return prev;
        return {
          ...prev,
          cards: [...newCards, ...prev.cards],
        };
      });

      if (addedCount > 0) {
        setDropToast(`已將 ${addedCount} 個法文議題單字加入每日 1-3-7 字庫！`);
      } else {
        setDropToast('本篇法文議題單字都已在你的法文單字庫中囉！');
      }
    },
    []
  );

  const handleRecordFrArticleReview = useCallback(
    (
      date: string,
      topic: string,
      titleFr: string,
      outcome: 'pass' | 'again',
      extras: { vocabAccuracy?: number }
    ) => {
      const now = Date.now();
      let nextIntervalDays = 1;
      setState((prev) => {
        const updated = computeNextFrenchArticleReview(
          prev.frenchArticleReviews[date],
          { date, topic, titleFr },
          outcome,
          extras,
          now
        );
        nextIntervalDays = updated.intervalDays;
        return {
          ...prev,
          dailyLogs: incrementDailyLog(prev.dailyLogs, 'fr'),
          frenchArticleReviews: {
            ...prev.frenchArticleReviews,
            [date]: updated,
          },
        };
      });
      setDropToast(
        outcome === 'pass'
          ? `已完成 ${date} 法文議題複習！排程推進至 ${nextIntervalDays} 天後回訪`
          : `已標記 ${date} 法文議題明天繼續加強複習！`
      );
    },
    []
  );

  const handleStopFrArticleSpeak = useCallback(() => {
    stopSpeech();
    setSpeakingFrArticleId(null);
  }, []);

  const handleSpeakFrArticleText = useCallback(
    (text: string, targetId: string) => {
      if (speakingFrArticleId === targetId) {
        stopSpeech();
        setSpeakingFrArticleId(null);
        return;
      }
      speakText(text, 'fr', {
        rate: state.settings.speechRate,
        preferredVoiceName: state.settings.preferredVoices.fr,
        preferOnlineAudio: state.settings.preferOnlineAudio,
        onStart: () => setSpeakingFrArticleId(targetId),
        onEnd: () => setSpeakingFrArticleId(null),
        onError: () => setSpeakingFrArticleId(null),
      });
    },
    [
      speakingFrArticleId,
      state.settings.speechRate,
      state.settings.preferredVoices.fr,
      state.settings.preferOnlineAudio,
    ]
  );

  const handleResetDemo = useCallback(() => {
    stopSpeech();
    setState(getInitialState());
  }, []);

  const todayReviewed = state.dailyLogs[getLocalDateKey()]?.total ?? 0;

  const handleApplyMergedState = useCallback((merged: PersistedState) => {
    setState((prev) => ({
      ...merged,
      wordBankPool:
        merged.wordBankPool.length > 0 ? merged.wordBankPool : prev.wordBankPool,
      wordBankSyncedAt:
        merged.wordBankSyncedAt ?? prev.wordBankSyncedAt,
    }));
  }, []);

  const handleClearLocalData = useCallback(() => {
    stopSpeech();
    setSpeakingTarget(null);
    setSpeakingNewsId(null);
    setSpeakingFrArticleId(null);
    clearPersistedState();
    setState(getInitialState());
  }, []);

  const cloudSync = useCloudSync({
    state,
    onApplyMergedState: handleApplyMergedState,
    onClearLocalData: handleClearLocalData,
    onNotify: setDropToast,
  });

  useEffect(() => {
    if (cloudSync.shouldOpenAuthModal) {
      setIsAuthModalOpen(true);
      cloudSync.clearShouldOpenAuthModal();
    }
  }, [cloudSync.shouldOpenAuthModal, cloudSync]);

  const isAnyModalOpen =
    isCardFormOpen || isImportExportOpen || isLockModalOpen || isAuthModalOpen;

  const shellClassName = deviceProfile.isDesktopLayout
    ? 'relative h-[100dvh] w-full overflow-hidden flex flex-row bg-[#F2F2F7] dark:bg-[#0B0B0D] text-[#1C1C1E] dark:text-[#F2F2F7]'
    : `relative h-[100dvh] ${deviceProfile.isIPhone ? 'w-full' : 'w-full max-w-[var(--desktop-shell-w)]'} mx-auto overflow-hidden flex flex-col bg-[#F2F2F7] dark:bg-black text-[#1C1C1E] dark:text-[#F2F2F7] shadow-2xl`;

  const toastPositionClass = deviceProfile.isDesktopLayout
    ? 'top-4 right-5 left-auto max-w-[380px]'
    : 'top-[calc(var(--header-h)+env(safe-area-inset-top)+var(--header-top-extra,0px)+8px)] inset-x-3';

  return (
    <div className={shellClassName}>
      {dropToast && (
        <div
          role="status"
          onClick={() => setDropToast(null)}
          className={`absolute ${toastPositionClass} z-40 rounded-2xl bg-[#1C1C1E]/92 dark:bg-white/95 text-white dark:text-[#1C1C1E] px-3.5 py-2.5 text-[12.5px] font-semibold shadow-lg backdrop-blur-md text-center cursor-pointer`}
        >
          {dropToast}
        </div>
      )}

      {deviceProfile.isDesktopLayout ? (
        <DesktopSidebar
          activeTab={activeTab}
          jaStudyMode={jaStudyMode}
          frStudyMode={frStudyMode}
          activeLanguage={activeLanguage}
          enabledLanguages={enabledLanguages}
          dueCounts={dueCounts}
          isDark={isDark}
          isLockModeActive={lockSession.isActive}
          user={cloudSync.user}
          syncStatus={cloudSync.syncStatus}
          viewportLabel={`${deviceProfile.shortLabel} · ${deviceProfile.viewportWidth}×${deviceProfile.viewportHeight}`}
          onSelectLanguage={handleSelectLanguage}
          onToggleLanguageEnabled={handleToggleLanguageEnabled}
          onSelectNav={(tab, opts) => {
            stopSpeech();
            setSpeakingTarget(null);
            setSpeakingNewsId(null);
            setSpeakingFrArticleId(null);
            if (opts?.language && opts.language !== activeLanguage) {
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, activeLanguage: opts.language! },
              }));
            }
            if (opts?.jaMode) {
              setJaStudyMode(opts.jaMode);
            }
            if (opts?.frMode) {
              setFrStudyMode(opts.frMode);
            }
            setActiveTab(tab);
          }}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onSyncNow={() => void cloudSync.syncNow()}
          onToggleTheme={handleToggleTheme}
          onOpenLockScreen={() => setIsLockModalOpen(true)}
        />
      ) : (
        <HeaderBar
          activeLanguage={activeLanguage}
          enabledLanguages={enabledLanguages}
          dueCounts={dueCounts}
          isDark={isDark}
          isLockModeActive={lockSession.isActive}
          isLoggedIn={Boolean(cloudSync.user)}
          syncStatus={cloudSync.syncStatus}
          onSelectLanguage={handleSelectLanguage}
          onToggleLanguageEnabled={handleToggleLanguageEnabled}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onToggleTheme={handleToggleTheme}
          onOpenLockScreen={() => setIsLockModalOpen(true)}
        />
      )}

      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {!deviceProfile.isDesktopLayout && activeTab === 'study' && activeLanguage === 'ja' && (
          <div className="shrink-0 px-4 pt-2 pb-1">
            <div
              role="tablist"
              aria-label="日文學習模式"
              className="grid grid-cols-2 p-0.5 rounded-xl bg-black/7 dark:bg-white/12"
            >
              <button
                type="button"
                role="tab"
                aria-selected={jaStudyMode === 'cards'}
                onClick={() => {
                  handleStopNewsSpeak();
                  setJaStudyMode('cards');
                }}
                className={`h-[34px] rounded-[10px] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  jaStudyMode === 'cards'
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>今日翻字卡</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={jaStudyMode === 'news'}
                onClick={() => {
                  stopSpeech();
                  setSpeakingTarget(null);
                  setJaStudyMode('news');
                }}
                className={`h-[34px] rounded-[10px] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  jaStudyMode === 'news'
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Newspaper className="w-3.5 h-3.5" />
                <span>每日朝日新聞</span>
              </button>
            </div>
          </div>
        )}

        {!deviceProfile.isDesktopLayout && activeTab === 'study' && activeLanguage === 'fr' && (
          <div className="shrink-0 px-4 pt-2 pb-1">
            <div
              role="tablist"
              aria-label="法文學習模式"
              className="grid grid-cols-2 p-0.5 rounded-xl bg-black/7 dark:bg-white/12"
            >
              <button
                type="button"
                role="tab"
                aria-selected={frStudyMode === 'cards'}
                onClick={() => {
                  handleStopFrArticleSpeak();
                  setFrStudyMode('cards');
                }}
                className={`h-[34px] rounded-[10px] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  frStudyMode === 'cards'
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>今日翻字卡</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={frStudyMode === 'articles'}
                onClick={() => {
                  stopSpeech();
                  setSpeakingTarget(null);
                  setFrStudyMode('articles');
                }}
                className={`h-[34px] rounded-[10px] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  frStudyMode === 'articles'
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <BookMarked className="w-3.5 h-3.5" />
                <span>每日法文議題</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'study' && activeLanguage === 'fr' && frStudyMode === 'articles' && (
          <FrenchArticleView
            initialDate={initialArticleDate}
            existingFrWords={existingFrWords}
            articleReviews={state.frenchArticleReviews}
            frenchDailyFromArticle={state.settings.frenchDailyFromArticle}
            onToggleFrenchDailyFromArticle={() =>
              handleUpdateSettings({
                frenchDailyFromArticle: !state.settings.frenchDailyFromArticle,
              })
            }
            onAddVocabToDeck={handleAddFrArticleVocabToDeck}
            onBatchAddVocabToDeck={handleBatchAddFrArticleVocabToDeck}
            onRecordArticleReview={handleRecordFrArticleReview}
            onSpeakText={handleSpeakFrArticleText}
            onStopSpeak={handleStopFrArticleSpeak}
            speakingArticleId={speakingFrArticleId}
          />
        )}

        {activeTab === 'study' && activeLanguage === 'ja' && jaStudyMode === 'news' && (
          <JapaneseNewsView
            initialDate={initialArticleDate}
            showJaFurigana={state.settings.showJaFurigana}
            onToggleFurigana={() =>
              handleUpdateSettings({ showJaFurigana: !state.settings.showJaFurigana })
            }
            existingJaWords={existingJaWords}
            newsReviews={state.newsReviews}
            preferredVoiceName={state.settings.preferredVoices.ja}
            preferOnlineAudio={state.settings.preferOnlineAudio}
            onAddVocabToDeck={handleAddNewsVocabToDeck}
            onBatchAddVocabToDeck={handleBatchAddNewsVocabToDeck}
            onToggleMasteredSentence={handleToggleMasteredSentence}
            onRecordNewsReview={handleRecordNewsReview}
            onSpeakText={handleSpeakNewsText}
            onStopSpeak={handleStopNewsSpeak}
            speakingNewsId={speakingNewsId}
          />
        )}

        {activeTab === 'study' &&
          !(activeLanguage === 'ja' && jaStudyMode === 'news') &&
          !(activeLanguage === 'fr' && frStudyMode === 'articles') && (
          <StudyView
            activeLanguage={activeLanguage}
            languageCards={languageCards}
            dueCount={dueQueue.length}
            todayReviewed={todayReviewed}
            showJaFurigana={state.settings.showJaFurigana}
            autoSpeak={state.settings.autoSpeak}
            isDesktopLayout={deviceProfile.isDesktopLayout}
            isAnyModalOpen={isAnyModalOpen}
            speakingTarget={speakingTarget}
            remainingForActiveLang={remainingBankCounts[activeLanguage]}
            dailyNewPerLang={state.settings.dailyNewPerLang}
            onSpeakWord={handleSpeakWord}
            onSpeakExample={handleSpeakExample}
            onToggleFurigana={() =>
              handleUpdateSettings({ showJaFurigana: !state.settings.showJaFurigana })
            }
            onClaimLanguageWords={() => handleClaimBonusWords(activeLanguage)}
            onOpenQuiz={() => {
              stopSpeech();
              setSpeakingTarget(null);
              setActiveTab('quiz');
            }}
            onOpenLockScreen={() => setIsLockModalOpen(true)}
          />
        )}

        {activeTab === 'quiz' && (
          <QuizView
            activeLanguage={activeLanguage}
            languageCards={languageCards}
            wordBankPool={state.wordBankPool}
            todayReviewed={todayReviewed}
            showJaFurigana={state.settings.showJaFurigana}
            isDesktopLayout={deviceProfile.isDesktopLayout}
            isAnyModalOpen={isAnyModalOpen}
            speakingTarget={speakingTarget}
            remainingForActiveLang={remainingBankCounts[activeLanguage]}
            dailyNewPerLang={state.settings.dailyNewPerLang}
            onSpeakWord={handleSpeakWord}
            onSubmitAnswer={handleQuizAnswer}
            onClaimLanguageWords={() => handleClaimBonusWords(activeLanguage)}
            onOpenFlashcards={() => {
              stopSpeech();
              setSpeakingTarget(null);
              setJaStudyMode('cards');
              setFrStudyMode('cards');
              setActiveTab('study');
            }}
            onOpenJaNews={
              !deviceProfile.isDesktopLayout
                ? () => {
                    stopSpeech();
                    setSpeakingTarget(null);
                    setJaStudyMode('news');
                    setActiveTab('study');
                  }
                : undefined
            }
            onOpenFrArticles={
              !deviceProfile.isDesktopLayout
                ? () => {
                    stopSpeech();
                    setSpeakingTarget(null);
                    setFrStudyMode('articles');
                    setActiveTab('study');
                  }
                : undefined
            }
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            activeLanguage={activeLanguage}
            cards={state.cards}
            onSpeakCard={handleSpeakWord}
            onAddCard={() => {
              setEditingCard(null);
              setIsCardFormOpen(true);
            }}
            onEditCard={(card) => {
              setEditingCard(card);
              setIsCardFormOpen(true);
            }}
            onDeleteCard={handleDeleteCard}
            onOpenImportExport={() => setIsImportExportOpen(true)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsStatsView
            cards={state.cards}
            settings={state.settings}
            dailyLogs={state.dailyLogs}
            isLockModeActive={lockSession.isActive}
            wordBankPool={state.wordBankPool}
            wordBankSyncedAt={state.wordBankSyncedAt}
            isSyncingWordBank={isSyncingWordBank}
            syncError={syncError}
            recentOutcomes={state.recentOutcomes}
            remainingBankCounts={remainingBankCounts}
            lastDropDate={state.dailyDrop.lastDropDate}
            deviceProfile={deviceProfile}
            authUser={cloudSync.user}
            cloudSyncStatus={cloudSync.syncStatus}
            lastCloudSyncedAt={cloudSync.lastSyncedAt}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
            onCloudSyncNow={() => void cloudSync.syncNow()}
            onUpdateSettings={handleUpdateSettings}
            onToggleLanguageEnabled={handleToggleLanguageEnabled}
            onSyncWordBank={(url) => void handleSyncWordBank(url)}
            onImportWordBankPool={handleImportWordBankPool}
            onResetDeliveredHistory={handleResetDeliveredHistory}
            onClaimAllWords={() => handleClaimBonusWords('all')}
            onOpenLockScreen={() => setIsLockModalOpen(true)}
            onResetDemo={handleResetDemo}
          />
        )}
      </main>

      {!deviceProfile.isDesktopLayout && (
        <BottomNav
          activeTab={activeTab}
          dueCount={dueQueue.length}
          onSelectTab={(tab) => {
            stopSpeech();
            setSpeakingTarget(null);
            setSpeakingNewsId(null);
            setSpeakingFrArticleId(null);
            setActiveTab(tab);
          }}
        />
      )}

      {isCardFormOpen && (
        <CardFormModal
          defaultLanguage={activeLanguage}
          editingCard={editingCard}
          onClose={() => {
            setIsCardFormOpen(false);
            setEditingCard(null);
          }}
          onSave={handleSaveCard}
        />
      )}

      {isImportExportOpen && (
        <ImportExportModal
          cards={state.cards}
          onClose={() => setIsImportExportOpen(false)}
          onImportCards={handleImportCards}
        />
      )}

      {isLockModalOpen && (
        <LockScreenModal
          cards={state.cards}
          isDark={isDark}
          deviceProfile={deviceProfile}
          lockSession={lockSession}
          onClose={() => setIsLockModalOpen(false)}
        />
      )}

      {isAuthModalOpen && (
        <AuthModal
          user={cloudSync.user}
          identitySettings={cloudSync.identitySettings}
          identityConfigured={cloudSync.identityConfigured}
          syncStatus={cloudSync.syncStatus}
          syncError={cloudSync.syncError}
          lastSyncedAt={cloudSync.lastSyncedAt}
          pendingInviteToken={cloudSync.pendingInviteToken}
          needsRecoveryReset={cloudSync.needsRecoveryReset}
          onSignIn={cloudSync.signIn}
          onSignUp={cloudSync.signUp}
          onSignInWithOAuth={cloudSync.signInWithOAuth}
          onSendPasswordReset={cloudSync.sendPasswordReset}
          onCompleteInvite={cloudSync.completeInvite}
          onCompletePasswordRecovery={cloudSync.completePasswordRecovery}
          onSignOut={cloudSync.signOut}
          onSyncNow={cloudSync.syncNow}
          onClose={() => setIsAuthModalOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
