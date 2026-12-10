import type { FrenchGender } from './vocab';

export interface FrenchArticleVocabItem {
  word: string;
  article?: string;
  gender: FrenchGender;
  pos: string;
  phonetic?: string;
  meaning_zh: string;
  context_sentence: string;
  context_sentence_zh: string;
  surface_forms?: string[];
}

export interface FrenchArticleGrammarItem {
  pattern: string;
  structure: string;
  meaning_zh: string;
  example_from_text: string;
  explanation_zh: string;
}

export interface FrenchTopicArticle {
  date: string;
  topic: string;
  topic_fr: string;
  cefr_level: string;
  title_fr: string;
  title_zh: string;
  word_count: number;
  content_fr: string;
  content_zh: string;
  discussion_question_fr?: string;
  discussion_question_zh?: string;
  vocabulary: FrenchArticleVocabItem[];
  grammar: FrenchArticleGrammarItem[];
}

export interface FrenchArticleIndexEntry {
  date: string;
  topic: string;
  topic_fr: string;
  title_fr: string;
  title_zh: string;
  cefr_level: string;
  word_count: number;
  vocab_count: number;
  file: string;
}

export interface FrenchArticleIndex {
  updatedAt: string;
  articles: FrenchArticleIndexEntry[];
}

export interface FrenchArticleReviewProgress {
  date: string;
  topic: string;
  titleFr: string;
  vocabPracticeRuns: number;
  bestVocabAccuracy: number;
  stage: 0 | 1 | 2 | 3 | 4;
  intervalDays: number;
  dueAt: number;
  lastPracticedAt: number | null;
}

export type FrenchVocabQuizMode = 'cloze' | 'word-to-zh' | 'listen';

export interface FrenchVocabOption {
  id: string;
  label: string;
  subLabel?: string;
  isCorrect: boolean;
}

export interface FrenchVocabQuestion {
  item: FrenchArticleVocabItem;
  mode: FrenchVocabQuizMode;
  promptPrimary: string;
  promptSecondary?: string;
  options: FrenchVocabOption[];
}
