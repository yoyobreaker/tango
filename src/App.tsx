import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { CardFormModal } from './components/CardFormModal';
import { HeaderBar } from './components/HeaderBar';
import { ImportExportModal } from './components/ImportExportModal';
import { LockScreenModal } from './components/LockScreenModal';
import { SettingsStatsView } from './components/SettingsStatsView';
import { StudyView } from './components/StudyView';
import { LibraryView } from './components/LibraryView';
import { QuizView } from './components/QuizView';
import { useLockScreenSession } from './hooks/useLockScreenSession';
import type {
  AppSettings,
  AppTab,
  Language,
  PersistedState,
  ReviewRating,
  VocabCard,
} from './types/vocab';
import { getRemainingBankCounts, pullDailyWords } from './utils/dailyDrop';
import { applyQuizResult, computeNextSRS, isCardDue } from './utils/srs';
import { getCardSpeechText, speakText, stopSpeech } from './utils/speech';
import {
  getInitialState,
  getLocalDateKey,
  incrementDailyLog,
  loadPersistedState,
  savePersistedState,
} from './utils/storage';

export function App() {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [activeTab, setActiveTab] = useState<AppTab>('study');
  const [isFlipped, setIsFlipped] = useState(false);
  const [isPracticeMode, setIsPracticeMode] = useState(false);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [speakingTarget, setSpeakingTarget] = useState<'word' | 'example' | null>(null);

  const [editingCard, setEditingCard] = useState<VocabCard | null>(null);
  const [isCardFormOpen, setIsCardFormOpen] = useState(false);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [dropToast, setDropToast] = useState<string | null>(null);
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

  const isDark =
    state.settings.theme === 'dark' ||
    (state.settings.theme === 'system' && systemPrefersDark);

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

  const remainingBankCounts = useMemo(
    () => getRemainingBankCounts(state.cards, state.dailyDrop.deliveredIds),
    [state.cards, state.dailyDrop.deliveredIds]
  );

  // Automatic daily word delivery (on open & across midnight)
  const runAutoDailyDrop = useCallback(() => {
    const todayKey = getLocalDateKey();
    setState((prev) => {
      if (!prev.settings.autoDailyDrop || prev.dailyDrop.lastDropDate === todayKey) {
        return prev;
      }
      const { addedCards, addedIds, countsByLang } = pullDailyWords(
        prev.cards,
        prev.dailyDrop.deliveredIds,
        prev.settings.dailyNewPerLang,
        'all'
      );
      if (addedCards.length === 0) {
        return {
          ...prev,
          dailyDrop: {
            ...prev.dailyDrop,
            lastDropDate: todayKey,
          },
        };
      }
      if (lastToastedDropRef.current !== todayKey) {
        lastToastedDropRef.current = todayKey;
        setDropToast(
          `今日新單字已送達：FR +${countsByLang.fr} · JA +${countsByLang.ja} · EN +${countsByLang.en}`
        );
      }
      return {
        ...prev,
        cards: [...prev.cards, ...addedCards],
        dailyDrop: {
          lastDropDate: todayKey,
          deliveredIds: [...prev.dailyDrop.deliveredIds, ...addedIds],
        },
      };
    });
  }, []);

  useEffect(() => {
    runAutoDailyDrop();
    const timer = window.setInterval(runAutoDailyDrop, 60_000);
    return () => window.clearInterval(timer);
  }, [runAutoDailyDrop]);

  useEffect(() => {
    if (!dropToast) return;
    const timer = window.setTimeout(() => setDropToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [dropToast]);

  const handleClaimBonusWords = useCallback((target: Language | 'all') => {
    const todayKey = getLocalDateKey();
    setState((prev) => {
      const { addedCards, addedIds, countsByLang } = pullDailyWords(
        prev.cards,
        prev.dailyDrop.deliveredIds,
        prev.settings.dailyNewPerLang,
        target
      );
      if (addedCards.length === 0) {
        setDropToast('內建生活單字庫已全數領取完畢！');
        return prev;
      }
      if (target === 'all') {
        setDropToast(
          `已加領新單字：FR +${countsByLang.fr} · JA +${countsByLang.ja} · EN +${countsByLang.en}`
        );
      } else {
        setDropToast(`已補充 ${target.toUpperCase()} +${countsByLang[target]} 個生活新單字`);
      }
      return {
        ...prev,
        cards: [...prev.cards, ...addedCards],
        dailyDrop: {
          lastDropDate: prev.dailyDrop.lastDropDate ?? todayKey,
          deliveredIds: [...prev.dailyDrop.deliveredIds, ...addedIds],
        },
      };
    });
  }, []);

  const activeLanguage = state.settings.activeLanguage;

  const dueCounts = useMemo(() => {
    const now = Date.now();
    const counts: Record<Language, number> = { en: 0, ja: 0, fr: 0 };
    for (const c of state.cards) {
      if (isCardDue(c, now)) {
        counts[c.language] += 1;
      }
    }
    return counts;
  }, [state.cards]);

  const languageCards = useMemo(
    () => state.cards.filter((c) => c.language === activeLanguage),
    [state.cards, activeLanguage]
  );

  const dueQueue = useMemo(() => {
    const now = Date.now();
    return languageCards
      .filter((c) => isCardDue(c, now))
      .sort((a, b) => a.srs.dueAt - b.srs.dueAt);
  }, [languageCards]);

  const currentCard: VocabCard | null = useMemo(() => {
    if (dueQueue.length > 0 && !isPracticeMode) {
      return dueQueue[0];
    }
    if (isPracticeMode && languageCards.length > 0) {
      return languageCards[practiceIndex % languageCards.length];
    }
    return null;
  }, [dueQueue, isPracticeMode, languageCards, practiceIndex]);

  // Lock screen audio / MediaSession queue (prioritize due cards across active language or all cards)
  const lockPool = useMemo(() => {
    const langDue = dueQueue;
    if (langDue.length > 0) return langDue;
    if (languageCards.length > 0) return languageCards;
    return state.cards;
  }, [dueQueue, languageCards, state.cards]);

  const lockSession = useLockScreenSession({
    cards: lockPool,
    isDark,
    speechRate: state.settings.speechRate,
    preferredVoices: state.settings.preferredVoices,
    preferOnlineAudio: state.settings.preferOnlineAudio,
  });

  // Auto-speak when card changes in StudyView if enabled
  useEffect(() => {
    if (activeTab !== 'study' || !currentCard || !state.settings.autoSpeak) return;
    speakText(getCardSpeechText(currentCard), currentCard.language, {
      rate: state.settings.speechRate,
      preferredVoiceName: state.settings.preferredVoices[currentCard.language],
      preferOnlineAudio: state.settings.preferOnlineAudio,
      onStart: () => setSpeakingTarget('word'),
      onEnd: () => setSpeakingTarget(null),
      onError: () => setSpeakingTarget(null),
    });
  }, [
    activeTab,
    currentCard?.id,
    state.settings.autoSpeak,
    state.settings.speechRate,
    state.settings.preferredVoices,
    state.settings.preferOnlineAudio,
  ]);

  const handleSelectLanguage = useCallback((lang: Language) => {
    stopSpeech();
    setSpeakingTarget(null);
    setIsFlipped(false);
    setIsPracticeMode(false);
    setPracticeIndex(0);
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

  const handleRateCard = useCallback(
    (rating: ReviewRating) => {
      if (!currentCard) return;
      stopSpeech();
      setSpeakingTarget(null);
      setIsFlipped(false);

      const now = Date.now();
      setState((prev) => {
        const updatedCards = prev.cards.map((c) => {
          if (c.id !== currentCard.id) return c;
          const nextSrs = computeNextSRS(c.srs, rating, now);
          // If 'again' in due mode, push slightly ahead in queue order via updatedAt tiebreaker
          return {
            ...c,
            srs: rating === 'again' ? { ...nextSrs, dueAt: now + 1 } : nextSrs,
            updatedAt: now,
          };
        });
        return {
          ...prev,
          cards: updatedCards,
          dailyLogs: incrementDailyLog(prev.dailyLogs, currentCard.language),
        };
      });

      if (isPracticeMode) {
        setPracticeIndex((prev) => prev + 1);
      }
    },
    [currentCard, isPracticeMode]
  );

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
        const cardLang = prev.cards.find((c) => c.id === cardId)?.language ?? activeLanguage;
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
      return {
        ...prev,
        cards: nextCards,
        settings: { ...prev.settings, activeLanguage: saved.language },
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

  const handleResetDemo = useCallback(() => {
    stopSpeech();
    setIsFlipped(false);
    setIsPracticeMode(false);
    setPracticeIndex(0);
    setState(getInitialState());
  }, []);

  const todayReviewed = state.dailyLogs[getLocalDateKey()]?.total ?? 0;

  return (
    <div className="relative h-[100dvh] w-full max-w-[430px] mx-auto overflow-hidden flex flex-col bg-[#F2F2F7] dark:bg-black text-[#1C1C1E] dark:text-[#F2F2F7] shadow-2xl">
      {dropToast && (
        <div
          role="status"
          onClick={() => setDropToast(null)}
          className="absolute top-[56px] inset-x-3 z-40 rounded-2xl bg-[#1C1C1E]/92 dark:bg-white/95 text-white dark:text-[#1C1C1E] px-3.5 py-2.5 text-[12.5px] font-semibold shadow-lg backdrop-blur-md text-center cursor-pointer"
        >
          {dropToast}
        </div>
      )}
      <HeaderBar
        activeLanguage={activeLanguage}
        dueCounts={dueCounts}
        isDark={isDark}
        isLockModeActive={lockSession.isActive}
        onSelectLanguage={handleSelectLanguage}
        onToggleTheme={handleToggleTheme}
        onOpenLockScreen={() => setIsLockModalOpen(true)}
      />

      <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {activeTab === 'study' && (
          <StudyView
            activeLanguage={activeLanguage}
            currentCard={currentCard}
            dueCount={dueQueue.length}
            totalLanguageCards={languageCards.length}
            todayReviewed={todayReviewed}
            isPracticeMode={isPracticeMode}
            isFlipped={isFlipped}
            showJaFurigana={state.settings.showJaFurigana}
            speakingTarget={speakingTarget}
            onFlip={() => setIsFlipped((f) => !f)}
            onRate={handleRateCard}
            onSpeakWord={() => currentCard && handleSpeakWord(currentCard)}
            onSpeakExample={() => currentCard && handleSpeakExample(currentCard)}
            onToggleFurigana={() =>
              handleUpdateSettings({ showJaFurigana: !state.settings.showJaFurigana })
            }
            onStartPracticeAll={() => {
              setIsPracticeMode(true);
              setPracticeIndex(0);
              setIsFlipped(false);
            }}
            onOpenLockScreen={() => setIsLockModalOpen(true)}
            remainingForActiveLang={remainingBankCounts[activeLanguage]}
            dailyNewPerLang={state.settings.dailyNewPerLang}
            onClaimLanguageWords={() => handleClaimBonusWords(activeLanguage)}
          />
        )}

        {activeTab === 'quiz' && (
          <QuizView
            activeLanguage={activeLanguage}
            languageCards={languageCards}
            showJaFurigana={state.settings.showJaFurigana}
            speakingTarget={speakingTarget}
            remainingForActiveLang={remainingBankCounts[activeLanguage]}
            dailyNewPerLang={state.settings.dailyNewPerLang}
            onSpeakWord={handleSpeakWord}
            onSubmitAnswer={handleQuizAnswer}
            onClaimLanguageWords={() => handleClaimBonusWords(activeLanguage)}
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
            remainingBankCounts={remainingBankCounts}
            lastDropDate={state.dailyDrop.lastDropDate}
            onUpdateSettings={handleUpdateSettings}
            onClaimAllWords={() => handleClaimBonusWords('all')}
            onOpenLockScreen={() => setIsLockModalOpen(true)}
            onResetDemo={handleResetDemo}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          stopSpeech();
          setSpeakingTarget(null);
          setActiveTab(tab);
        }}
      />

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
          lockSession={lockSession}
          onClose={() => setIsLockModalOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
