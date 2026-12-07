export type Language = 'en' | 'ja' | 'fr';

export type FrenchGender = 'm' | 'f' | 'none';

export type CardStatus = 'new' | 'learning' | 'mastered';

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AppTab = 'study' | 'quiz' | 'library' | 'settings';

export type StrictStage = 0 | 1 | 2 | 3 | 4;

export interface SRSData {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: number;
  lastReviewedAt: number | null;
  lapses: number;
}

export interface VocabCard {
  id: string;
  language: Language;
  word: string;
  meaningZh: string;
  pos: string;
  example: string;
  exampleZh: string;
  // French-specific fields
  article?: string;
  gender?: FrenchGender;
  // Japanese-specific fields
  reading?: string;
  furigana?: string;
  // English-specific fields
  phonetic?: string;
  srs: SRSData;
  createdAt: number;
  updatedAt: number;
}

export interface ExternalWordItem {
  id: string;
  language: Language;
  word: string;
  meaningZh: string;
  pos: string;
  example: string;
  exampleZh: string;
  article?: string;
  gender?: FrenchGender;
  reading?: string;
  furigana?: string;
  phonetic?: string;
}

export interface AppSettings {
  theme: ThemeMode;
  showJaFurigana: boolean;
  speechRate: number;
  autoSpeak: boolean;
  activeLanguage: Language;
  preferredVoices: Record<Language, string>;
  preferOnlineAudio: boolean;
  autoDailyDrop: boolean;
  dailyNewPerLang: 3 | 5 | 8;
  wordBankUrl: string;
  wordBankName: string;
}

export interface DailyDropState {
  lastDropDate: string | null;
  deliveredIds: string[];
}

export interface DailyLanguageLog {
  total: number;
  en: number;
  ja: number;
  fr: number;
}

export type DailyLog = Record<string, DailyLanguageLog>;

export interface PersistedState {
  version: number;
  cards: VocabCard[];
  settings: AppSettings;
  dailyLogs: DailyLog;
  dailyDrop: DailyDropState;
  wordBankPool: ExternalWordItem[];
  wordBankSyncedAt: number | null;
}

export type LockScreenTab = 'audio' | 'widget' | 'wallpaper';
