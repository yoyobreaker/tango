import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Language, VocabCard } from '../types/vocab';
import {
  createSilentLoopWavUrl,
  getCardPrimaryLine,
  getCardSecondaryLine,
  renderCardArtworkDataUrl,
} from '../utils/lockScreenTools';
import { getCardSpeechText, speakText, stopSpeech } from '../utils/speech';

export type AutoAdvanceSeconds = 0 | 5 | 8 | 12;

interface UseLockScreenSessionArgs {
  cards: VocabCard[];
  isDark: boolean;
  speechRate: number;
  preferredVoices: Record<Language, string>;
  preferOnlineAudio: boolean;
}

export function useLockScreenSession({
  cards,
  isDark,
  speechRate,
  preferredVoices,
  preferOnlineAudio,
}: UseLockScreenSessionArgs) {
  const [isActive, setIsActive] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [autoAdvanceSec, setAutoAdvanceSec] = useState<AutoAdvanceSeconds>(8);
  const [autoSpeakOnLock, setAutoSpeakOnLock] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wavUrlRef = useRef<string | null>(null);

  const safeCards = useMemo(() => (cards.length > 0 ? cards : []), [cards]);
  const safeIndex = safeCards.length > 0 ? currentIndex % safeCards.length : 0;
  const currentCard = safeCards[safeIndex] ?? null;

  useEffect(() => {
    const url = createSilentLoopWavUrl();
    wavUrlRef.current = url;
    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'auto';
    audio.setAttribute('playsinline', 'true');
    audioRef.current = audio;

    return () => {
      audio.pause();
      audioRef.current = null;
      if (wavUrlRef.current) {
        URL.revokeObjectURL(wavUrlRef.current);
        wavUrlRef.current = null;
      }
    };
  }, []);

  const nextCard = useCallback(() => {
    if (safeCards.length === 0) return;
    setCurrentIndex((prev) => (prev + 1) % safeCards.length);
  }, [safeCards.length]);

  const prevCard = useCallback(() => {
    if (safeCards.length === 0) return;
    setCurrentIndex((prev) => (prev - 1 + safeCards.length) % safeCards.length);
  }, [safeCards.length]);

  const start = useCallback(async () => {
    setErrorMsg(null);
    if (!audioRef.current || safeCards.length === 0) return;
    try {
      await audioRef.current.play();
      setIsActive(true);
    } catch {
      // Headless or strict autoplay environments may still allow visual preview state
      setIsActive(true);
      setErrorMsg('若 iOS 鎖定螢幕未顯示播放卡片，請確認裝置未靜音且從 PWA 主畫面點擊啟動。');
    }
  }, [safeCards.length]);

  const stop = useCallback(() => {
    audioRef.current?.pause();
    stopSpeech();
    setIsActive(false);
  }, []);

  // Update iOS MediaSession metadata & handlers whenever active card changes
  useEffect(() => {
    if (!isActive || !currentCard) return;

    if (autoSpeakOnLock) {
      speakText(getCardSpeechText(currentCard), currentCard.language, {
        rate: speechRate,
        preferredVoiceName: preferredVoices[currentCard.language],
        preferOnlineAudio,
      });
    }

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      const artworkUrl = renderCardArtworkDataUrl(currentCard, isDark);
      try {
        ms.metadata = new MediaMetadata({
          title: getCardPrimaryLine(currentCard),
          artist: getCardSecondaryLine(currentCard),
          album: `三語單字 · ${currentCard.language.toUpperCase()} (${safeIndex + 1}/${safeCards.length})`,
          artwork: [
            { src: artworkUrl, sizes: '512x512', type: 'image/png' },
          ],
        });
        ms.playbackState = 'playing';
        ms.setActionHandler('play', () => {
          void start();
        });
        ms.setActionHandler('pause', () => {
          stop();
        });
        ms.setActionHandler('nexttrack', () => {
          nextCard();
        });
        ms.setActionHandler('previoustrack', () => {
          prevCard();
        });
      } catch {
        // Ignore unsupported MediaSession fields
      }
    }
  }, [
    isActive,
    currentCard,
    isDark,
    autoSpeakOnLock,
    speechRate,
    preferredVoices,
    preferOnlineAudio,
    safeIndex,
    safeCards.length,
    start,
    stop,
    nextCard,
    prevCard,
  ]);

  // Auto-advance timer when active
  useEffect(() => {
    if (!isActive || autoAdvanceSec === 0 || safeCards.length <= 1) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % safeCards.length);
    }, autoAdvanceSec * 1000);
    return () => window.clearInterval(timer);
  }, [isActive, autoAdvanceSec, safeCards.length]);

  return {
    isActive,
    currentCard,
    currentIndex: safeIndex,
    totalCount: safeCards.length,
    autoAdvanceSec,
    setAutoAdvanceSec,
    autoSpeakOnLock,
    setAutoSpeakOnLock,
    errorMsg,
    start,
    stop,
    nextCard,
    prevCard,
  };
}
