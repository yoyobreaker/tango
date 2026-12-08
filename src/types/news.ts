export interface NewsVocabularyItem {
  word: string;
  reading: string;
  pos: string;
  meaning_zh: string;
  context_sentence: string;
}

export interface NewsGrammarItem {
  pattern: string;
  connection: string;
  meaning_zh: string;
  example_from_text: string;
  explanation_zh: string;
}

export interface JapaneseNewsArticle {
  title: string;
  url: string;
  date: string;
  category?: string;
  published_at?: string;
  char_count?: number;
  jlpt_level?: string;
  content_jp: string;
  content_zh: string;
  vocabulary: NewsVocabularyItem[];
  grammar: NewsGrammarItem[];
}

export interface JapaneseNewsIndexEntry {
  date: string;
  title: string;
  title_plain: string;
  url: string;
  category?: string;
  char_count?: number;
  jlpt_level?: string;
  file: string;
}

export interface JapaneseNewsIndex {
  updatedAt: string;
  articles: JapaneseNewsIndexEntry[];
}
