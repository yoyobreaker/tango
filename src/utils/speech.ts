import type { Language, VocabCard } from '../types/vocab';

const LANG_CODE_MAP: Record<Language, string> = {
  fr: 'fr-FR',
  ja: 'ja-JP',
  en: 'en-US',
};

const NOVELTY_VOICE_BLACKLIST = [
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'wobble',
  'eddy',
  'flo',
  'fred',
  'good news',
  'grandma',
  'grandpa',
  'jacques',
  'jester',
  'junior',
  'kathy',
  'organ',
  'superstar',
  'ralph',
  'reed',
  'rocko',
  'sandy',
  'shelley',
  'trinoids',
  'whisper',
  'zarvox',
];

const PREFERRED_VOICE_BONUS: Record<Language, Array<[string, number]>> = {
  en: [
    ['google us english', 70],
    ['ava', 68],
    ['zoe', 66],
    ['allison', 64],
    ['samantha', 62],
    ['nicky', 58],
    ['aaron', 56],
    ['alex', 54],
    ['susan', 50],
  ],
  fr: [
    ['google français', 70],
    ['audrey', 68],
    ['amélie', 66],
    ['amelie', 66],
    ['aurélie', 64],
    ['aurelie', 64],
    ['marie', 60],
    ['thomas', 58],
  ],
  ja: [
    ['google 日本語', 70],
    ['nanami', 68],
    ['o-ren', 64],
    ['kyoko', 62],
    ['hattori', 58],
    ['haruka', 56],
  ],
};

let sharedAudioElement: HTMLAudioElement | null = null;
let activeRequestId = 0;

function getFreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  return window.speechSynthesis.getVoices();
}

export function subscribeVoicesChanged(cb: () => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return () => {};
  }
  const handler = () => cb();
  window.speechSynthesis.addEventListener?.('voiceschanged', handler);
  return () => {
    window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
  };
}

function isBlacklistedVoice(voiceName: string): boolean {
  const lower = voiceName.toLowerCase();
  const baseName = lower.split('(')[0].trim();
  return NOVELTY_VOICE_BLACKLIST.some(
    (bad) => baseName === bad || lower.startsWith(`${bad} `) || lower.includes(`(${bad})`)
  );
}

function matchesLanguagePrefix(voice: SpeechSynthesisVoice, language: Language): boolean {
  const prefix = LANG_CODE_MAP[language].split('-')[0].toLowerCase();
  const vLang = voice.lang.toLowerCase().replace('_', '-');
  return vLang === prefix || vLang.startsWith(`${prefix}-`);
}

export function scoreVoice(voice: SpeechSynthesisVoice, language: Language): number {
  const targetLang = LANG_CODE_MAP[language].toLowerCase();
  const prefix = targetLang.split('-')[0];
  const vLang = voice.lang.toLowerCase().replace('_', '-');

  let score = 0;
  if (vLang === targetLang) {
    score += 100;
  } else if (vLang.startsWith(`${prefix}-`) || vLang === prefix) {
    score += 50;
  } else {
    return -1000;
  }

  const lowerName = voice.name.toLowerCase();
  if (lowerName.includes('premium')) score += 90;
  if (lowerName.includes('enhanced')) score += 80;
  if (lowerName.includes('siri')) score += 75;
  if (lowerName.includes('neural') || lowerName.includes('natural')) score += 75;
  if (lowerName.includes('google')) score += 70;

  for (const [token, bonus] of PREFERRED_VOICE_BONUS[language]) {
    if (lowerName.includes(token)) {
      score += bonus;
      break;
    }
  }

  if (isBlacklistedVoice(voice.name)) {
    score -= 500;
  }

  return score;
}

export function getVoicesForLanguage(language: Language): SpeechSynthesisVoice[] {
  const voices = getFreshVoices();
  if (voices.length === 0) return [];

  const matching = voices.filter((v) => matchesLanguagePrefix(v, language));
  const sorted = [...matching].sort((a, b) => scoreVoice(b, language) - scoreVoice(a, language));
  const nonNovelty = sorted.filter((v) => !isBlacklistedVoice(v.name));
  return nonNovelty.length > 0 ? nonNovelty : sorted;
}

export function getResolvedVoice(
  language: Language,
  preferredVoiceName?: string
): SpeechSynthesisVoice | null {
  const voices = getFreshVoices();
  if (voices.length === 0) return null;

  if (preferredVoiceName) {
    // Strictly ensure preferred voice matches the target language (never bind zh voice to fr/ja/en)
    const chosen = voices.find(
      (v) => v.name === preferredVoiceName && matchesLanguagePrefix(v, language)
    );
    if (chosen) return chosen;
  }

  const ranked = getVoicesForLanguage(language);
  return ranked[0] ?? null;
}

export function formatFrenchDisplayWord(card: Pick<VocabCard, 'article' | 'word'>): string {
  const article = (card.article ?? '').trim();
  if (!article) return card.word;
  if (article.endsWith("'") || article.endsWith('’')) {
    return `${article}${card.word}`;
  }
  return `${article} ${card.word}`;
}

export function getCardSpeechText(card: VocabCard): string {
  if (card.language === 'fr') {
    return formatFrenchDisplayWord(card);
  }
  if (card.language === 'ja') {
    return card.reading?.trim() || card.word;
  }
  return card.word;
}

export interface SpeakOptions {
  rate?: number;
  preferredVoiceName?: string;
  preferOnlineAudio?: boolean;
  onStart?: () => void;
  onEnd?: (durationMs?: number) => void;
  onError?: () => void;
}

export function stopSpeech(): void {
  activeRequestId += 1;
  if (sharedAudioElement) {
    sharedAudioElement.onended = null;
    sharedAudioElement.onerror = null;
    sharedAudioElement.onplaying = null;
    sharedAudioElement.pause();
    sharedAudioElement.currentTime = 0;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
  }
}

export function buildOnlineTtsUrl(text: string, language: Language): string {
  const tl = LANG_CODE_MAP[language];
  return `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=${tl}&q=${encodeURIComponent(text)}`;
}

function waitForVoices(timeoutMs = 350): Promise<SpeechSynthesisVoice[]> {
  const current = getFreshVoices();
  if (current.length > 0 || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve(current);
  }

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
      window.clearTimeout(timer);
      resolve(getFreshVoices());
    };
    const timer = window.setTimeout(finish, timeoutMs);
    window.speechSynthesis.addEventListener?.('voiceschanged', finish);
  });
}

function playLocalSpeech(
  text: string,
  language: Language,
  options: SpeakOptions,
  requestId: number
): void {
  if (requestId !== activeRequestId) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return;
  }

  void waitForVoices(350).then(() => {
    if (requestId !== activeRequestId) return;
    try {
      const synth = window.speechSynthesis;
      const hadActiveSpeech = synth.speaking || synth.pending;
      if (hadActiveSpeech) {
        synth.cancel();
      }

      const startSpeak = () => {
        if (requestId !== activeRequestId) return;
        const utterance = new SpeechSynthesisUtterance(text);
        const langCode = LANG_CODE_MAP[language];
        utterance.lang = langCode;
        utterance.rate = options.rate ?? 1.0;

        const voice = getResolvedVoice(language, options.preferredVoiceName);
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang || langCode;
        }

        let settled = false;
        let speakStartedAt = Date.now();
        const finish = (cb?: () => void) => {
          if (settled) return;
          settled = true;
          cb?.();
        };

        utterance.onstart = () => {
          speakStartedAt = Date.now();
          options.onStart?.();
        };
        utterance.onend = () =>
          finish(() => options.onEnd?.(Math.max(0, Date.now() - speakStartedAt)));
        utterance.onerror = () => finish(options.onError ?? (() => options.onEnd?.()));

        speakStartedAt = Date.now();
        options.onStart?.();
        synth.speak(utterance);
      };

      if (hadActiveSpeech) {
        window.setTimeout(startSpeak, 30);
      } else {
        startSpeak();
      }
    } catch {
      options.onError?.();
    }
  });
}

function playOnlineTtsAudio(
  url: string,
  rate: number,
  onStart: () => void,
  onEnd: (durationMs?: number) => void,
  onFallback: () => void,
  requestId: number
): void {
  if (requestId !== activeRequestId) return;
  if (!sharedAudioElement) {
    sharedAudioElement = new Audio();
    sharedAudioElement.setAttribute('referrerpolicy', 'no-referrer');
  }
  const audio = sharedAudioElement;
  audio.pause();
  audio.src = url;
  audio.playbackRate = rate;

  let settled = false;
  let started = false;
  let stallTimer = 0;
  let playingStartedAt = 0;

  const cleanup = () => {
    window.clearTimeout(stallTimer);
    audio.onplaying = null;
    audio.onended = null;
    audio.onerror = null;
  };

  const triggerFallback = () => {
    if (settled) return;
    settled = true;
    cleanup();
    audio.pause();
    onFallback();
  };

  stallTimer = window.setTimeout(() => {
    if (!started && requestId === activeRequestId) {
      triggerFallback();
    }
  }, 3000);

  audio.onplaying = () => {
    if (requestId !== activeRequestId) return;
    started = true;
    playingStartedAt = Date.now();
    window.clearTimeout(stallTimer);
    onStart();
  };

  audio.onended = () => {
    if (settled) return;
    settled = true;
    const rawDur =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? Math.round((audio.duration / Math.max(0.5, rate)) * 1000)
        : playingStartedAt > 0
          ? Math.max(0, Date.now() - playingStartedAt)
          : undefined;
    cleanup();
    if (requestId === activeRequestId) {
      onEnd(rawDur);
    }
  };

  audio.onerror = () => {
    if (requestId === activeRequestId) {
      triggerFallback();
    }
  };

  onStart();
  audio.play().catch(() => {
    if (requestId === activeRequestId) {
      triggerFallback();
    }
  });
}

export function speakText(
  text: string,
  language: Language,
  options: SpeakOptions = {}
): void {
  const trimmed = text.trim();
  if (!trimmed) {
    options.onEnd?.();
    return;
  }

  stopSpeech();
  const requestId = activeRequestId;

  const shouldUseOnline =
    options.preferOnlineAudio === true &&
    !options.preferredVoiceName &&
    typeof navigator !== 'undefined' &&
    navigator.onLine !== false &&
    trimmed.length <= 180;

  if (!shouldUseOnline) {
    playLocalSpeech(trimmed, language, options, requestId);
    return;
  }

  const onlineUrl = buildOnlineTtsUrl(trimmed, language);
  playOnlineTtsAudio(
    onlineUrl,
    options.rate ?? 1.0,
    () => options.onStart?.(),
    (durationMs) => options.onEnd?.(durationMs),
    () => playLocalSpeech(trimmed, language, options, requestId),
    requestId
  );
}
