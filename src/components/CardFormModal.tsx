import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createInitialSRS } from '../data/seedData';
import type { FrenchGender, Language, VocabCard } from '../types/vocab';

interface CardFormModalProps {
  defaultLanguage: Language;
  editingCard: VocabCard | null;
  onClose: () => void;
  onSave: (card: VocabCard) => void;
}

export function CardFormModal({
  defaultLanguage,
  editingCard,
  onClose,
  onSave,
}: CardFormModalProps) {
  const [language, setLanguage] = useState<Language>(editingCard?.language ?? defaultLanguage);
  const [word, setWord] = useState(editingCard?.word ?? '');
  const [meaningZh, setMeaningZh] = useState(editingCard?.meaningZh ?? '');
  const [pos, setPos] = useState(editingCard?.pos ?? '');
  const [article, setArticle] = useState(editingCard?.article ?? (defaultLanguage === 'fr' ? 'le' : ''));
  const [gender, setGender] = useState<FrenchGender>(editingCard?.gender ?? 'm');
  const [reading, setReading] = useState(editingCard?.reading ?? '');
  const [furigana, setFurigana] = useState(editingCard?.furigana ?? '');
  const [phonetic, setPhonetic] = useState(editingCard?.phonetic ?? '');
  const [example, setExample] = useState(editingCard?.example ?? '');
  const [exampleZh, setExampleZh] = useState(editingCard?.exampleZh ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanWord = word.trim();
    const cleanMeaning = meaningZh.trim();
    if (!cleanWord || !cleanMeaning) {
      setError('請填寫單字與中文意思。');
      return;
    }

    const now = Date.now();
    const saved: VocabCard = {
      id: editingCard?.id ?? `${language}-${now}-${Math.random().toString(36).slice(2, 7)}`,
      language,
      word: cleanWord,
      meaningZh: cleanMeaning,
      pos: pos.trim(),
      example: example.trim(),
      exampleZh: exampleZh.trim(),
      article: language === 'fr' && article.trim() ? article.trim() : undefined,
      gender: language === 'fr' ? gender : undefined,
      reading: language === 'ja' && reading.trim() ? reading.trim() : undefined,
      furigana: language === 'ja' && furigana.trim() ? furigana.trim() : undefined,
      phonetic: language === 'en' && phonetic.trim() ? phonetic.trim() : undefined,
      srs: editingCard?.srs ?? createInitialSRS(0),
      createdAt: editingCard?.createdAt ?? now,
      updatedAt: now,
    };

    onSave(saved);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingCard ? '編輯單字' : '新增單字'}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
    >
      <div className="w-full max-w-[430px] max-h-[92dvh] bg-[#F2F2F7] dark:bg-[#1C1C1E] rounded-t-[26px] sm:rounded-[26px] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-4 py-3 flex items-center justify-between border-b border-black/8 dark:border-white/10 bg-white dark:bg-[#242426]">
          <h3 className="text-[17px] font-bold text-[#1C1C1E] dark:text-white">
            {editingCard ? '編輯單字' : '新增單字'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="w-8 h-8 rounded-full bg-black/6 dark:bg-white/10 flex items-center justify-center text-zinc-600 dark:text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {error && (
            <div className="px-3 py-2 rounded-xl bg-[#FF3B30]/12 text-[#D70015] dark:text-[#FF6961] text-[13px] font-medium">
              {error}
            </div>
          )}

          {/* Language Selector */}
          <div>
            <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              語言
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['fr', 'ja', 'en'] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`h-[38px] rounded-xl text-[13px] font-bold transition-colors ${
                    language === lang
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-white dark:bg-[#2C2C2E] text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {lang === 'fr' ? 'FR 法文' : lang === 'ja' ? 'JA 日文' : 'EN 英文'}
                </button>
              ))}
            </div>
          </div>

          {/* French Fields */}
          {language === 'fr' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  冠詞 (le / la / l&apos;)
                </label>
                <input
                  type="text"
                  value={article}
                  onChange={(e) => setArticle(e.target.value)}
                  placeholder="le / la / l'"
                  className="w-full h-[40px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[14px] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  陰陽性
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'm' as const, label: '陽 m.' },
                    { id: 'f' as const, label: '陰 f.' },
                    { id: 'none' as const, label: '無' },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGender(g.id)}
                      className={`h-[40px] rounded-xl text-[12px] font-bold ${
                        gender === g.id
                          ? g.id === 'm'
                            ? 'bg-[#007AFF] text-white'
                            : g.id === 'f'
                              ? 'bg-[#FF2D55] text-white'
                              : 'bg-zinc-600 text-white'
                          : 'bg-white dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Word & POS */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                單字 *
              </label>
              <input
                type="text"
                value={word}
                onChange={(e) => setWord(e.target.value)}
                placeholder={language === 'ja' ? '例：図書館' : language === 'fr' ? '例：soleil' : '例：average'}
                className="w-full h-[42px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[15px] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                詞性
              </label>
              <input
                type="text"
                value={pos}
                onChange={(e) => setPos(e.target.value)}
                placeholder={language === 'fr' ? 'n.m.' : language === 'ja' ? '名詞' : 'adj.'}
                className="w-full h-[42px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[14px] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
              />
            </div>
          </div>

          {/* Japanese Fields */}
          {language === 'ja' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  假名讀音
                </label>
                <input
                  type="text"
                  value={reading}
                  onChange={(e) => setReading(e.target.value)}
                  placeholder="例：としょかん"
                  className="w-full h-[40px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[14px] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  振假名標記 (選填)
                </label>
                <input
                  type="text"
                  value={furigana}
                  onChange={(e) => setFurigana(e.target.value)}
                  placeholder="図[と]書[しょ]館[かん]"
                  className="w-full h-[40px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[14px] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
                />
              </div>
            </div>
          )}

          {/* English Fields */}
          {language === 'en' && (
            <div>
              <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                KK / IPA 音標
              </label>
              <input
                type="text"
                value={phonetic}
                onChange={(e) => setPhonetic(e.target.value)}
                placeholder="例：/ˈæv.ər.ɪdʒ/"
                className="w-full h-[40px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[14px] font-mono text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
              />
            </div>
          )}

          {/* Chinese Meaning */}
          <div>
            <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              中文意思 *
            </label>
            <input
              type="text"
              value={meaningZh}
              onChange={(e) => setMeaningZh(e.target.value)}
              placeholder="請輸入中文解釋"
              className="w-full h-[42px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[15px] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
            />
          </div>

          {/* Example */}
          <div>
            <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              簡短例句
            </label>
            <input
              type="text"
              value={example}
              onChange={(e) => setExample(e.target.value)}
              placeholder="輸入原文例句"
              className="w-full h-[40px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[14px] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
              例句中文翻譯
            </label>
            <input
              type="text"
              value={exampleZh}
              onChange={(e) => setExampleZh(e.target.value)}
              placeholder="輸入例句中文翻譯"
              className="w-full h-[40px] px-3 rounded-xl bg-white dark:bg-[#2C2C2E] text-[14px] text-[#1C1C1E] dark:text-white border border-black/8 dark:border-white/10"
            />
          </div>

          <div className="pt-2 pb-1 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-2xl bg-white dark:bg-[#2C2C2E] text-zinc-700 dark:text-zinc-200 font-semibold text-[15px]"
            >
              取消
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[48px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[15px]"
            >
              儲存單字
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
