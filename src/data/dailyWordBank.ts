import type { ExternalWordItem, Language } from '../types/vocab';

export type DailyBankItem = ExternalWordItem;

export const LANGUAGE_LEVEL_LABELS: Record<Language, string> = {
  fr: 'A1–A2 生活常用',
  ja: 'B2 生活進階',
  en: 'B1–B2 生活・數學',
};

export const DEFAULT_REMOTE_WORD_BANK_URL =
  'https://raw.githubusercontent.com/yoyobreaker/tango/main/public/wordbanks/trilingo-highfreq-v1.json';

export const LOCAL_FALLBACK_WORD_BANK_URL = './wordbanks/trilingo-highfreq-v1.json';
