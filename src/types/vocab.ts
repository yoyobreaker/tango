import type { FrenchArticleReviewProgress } from './frenchArticle';
import type { NewsReviewProgress } from './news';

export type Language = 'en' | 'ja' | 'fr';

export type FrenchGender = 'm' | 'f' | 'none';

export type CardStatus = 'new' | 'learning' | 'mastered';

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AppTab = 'study' | 'quiz' | 'library' | 'settings';

export type DeviceLayoutTier = 'compact' | 'mini' | 'standard' | 'large' | 'desktop';

export type DeviceProfileOverride = 'auto' | DeviceLayoutTier;

export type TopHardwareType = 'classic' | 'notch' | 'dynamic-island' | 'none';

export type StrictStage = 0 | 1 | 2 | 3 | 4;

export type DifficultyLevel = 1 | 2 | 3;

export type AdaptiveMode = 'consolidate' | 'balanced' | 'expand';

export interface RecentAnswerRecord {
  score: number; // 1 = correct/good/easy, 0.5 = hard, 0 = wrong/again
  difficulty: DifficultyLevel;
  topic: string;
  at: number;
}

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
  difficulty?: DifficultyLevel;
  topic?: string;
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
  difficulty?: DifficultyLevel;
  topic?: string;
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
  deviceProfileOverride: DeviceProfileOverride;
  enabledLanguages: Language[];
  frenchDailyFromArticle: boolean;
}

export interface DailyDropState {
  lastDropDate: string | null;
  deliveredIds: string[];
}

export interface MorningQuizPack {
  packDate: string;
  packedAt: number;
  cardIds: string[];
  newCardIds: string[];
  reviewCardIds: string[];
  completedIds: string[];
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
  morningQuizPack: MorningQuizPack | null;
  wordBankPool: ExternalWordItem[];
  wordBankSyncedAt: number | null;
  recentOutcomes: Record<Language, RecentAnswerRecord[]>;
  newsReviews: Record<string, NewsReviewProgress>;
  frenchArticleReviews: Record<string, FrenchArticleReviewProgress>;
}

export type LockScreenTab = 'audio' | 'widget' | 'wallpaper';
