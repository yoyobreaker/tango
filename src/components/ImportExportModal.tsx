import { Download, FileText, Upload, X } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import type { VocabCard } from '../types/vocab';
import {
  downloadTextFile,
  exportCardsToCSV,
  exportCardsToJSON,
  getCSVTemplate,
  parseCSVImport,
  parseJSONImport,
} from '../utils/importExport';

interface ImportExportModalProps {
  cards: VocabCard[];
  onClose: () => void;
  onImportCards: (incoming: VocabCard[], mode: 'merge' | 'replace') => void;
}

export function ImportExportModal({
  cards,
  onClose,
  onImportCards,
}: ImportExportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawText, setRawText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setFeedback({ type: 'ok', text: `已載入檔案「${file.name}」，請點擊「開始匯入」。` });
  };

  const handleRunImport = () => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setFeedback({ type: 'err', text: '請先貼上 JSON / CSV 內容或選擇檔案。' });
      return;
    }

    const isJSON = trimmed.startsWith('{') || trimmed.startsWith('[');
    const result = isJSON ? parseJSONImport(trimmed) : parseCSVImport(trimmed);

    if (result.cards.length === 0) {
      setFeedback({
        type: 'err',
        text: result.errors[0] ?? '未解析到有效單字資料。',
      });
      return;
    }

    onImportCards(result.cards, importMode);
    const warnSuffix =
      result.errors.length > 0 ? `（略過 ${result.errors.length} 筆格式異常資料）` : '';
    setFeedback({
      type: 'ok',
      text: `成功匯入 ${result.cards.length} 個單字！${warnSuffix}`,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="批次匯入與匯出"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
    >
      <div className="w-full max-w-[430px] max-h-[92dvh] bg-[#F2F2F7] dark:bg-[#1C1C1E] rounded-t-[26px] sm:rounded-[26px] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-4 py-3 flex items-center justify-between border-b border-black/8 dark:border-white/10 bg-white dark:bg-[#242426]">
          <h3 className="text-[17px] font-bold text-[#1C1C1E] dark:text-white">
            匯入 / 匯出單字庫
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

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {feedback && (
            <div
              className={`px-3 py-2.5 rounded-xl text-[13px] font-medium ${
                feedback.type === 'ok'
                  ? 'bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158]'
                  : 'bg-[#FF3B30]/15 text-[#D70015] dark:text-[#FF6961]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Export Section */}
          <div className="rounded-2xl bg-white dark:bg-[#242426] p-3.5 space-y-2.5 border border-black/5 dark:border-white/8">
            <div className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
              匯出備份（共 {cards.length} 個單字）
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `trilingo-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    exportCardsToJSON(cards),
                    'application/json;charset=utf-8'
                  )
                }
                className="min-h-[48px] rounded-xl bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#64D2FF] font-semibold text-[13.5px] flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>匯出 JSON</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `trilingo-vocab-${new Date().toISOString().slice(0, 10)}.csv`,
                    exportCardsToCSV(cards),
                    'text/csv;charset=utf-8'
                  )
                }
                className="min-h-[48px] rounded-xl bg-[#34C759]/14 text-[#248A3D] dark:bg-[#30D158]/20 dark:text-[#30D158] font-semibold text-[13.5px] flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>匯出 CSV</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  'trilingo-csv-template.csv',
                  getCSVTemplate(),
                  'text/csv;charset=utf-8'
                )
              }
              className="w-full h-[36px] rounded-xl bg-black/5 dark:bg-white/8 text-[12.5px] font-medium text-zinc-600 dark:text-zinc-300 flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>下載 CSV 範例範本 (Excel / Google Sheets 可直接編輯)</span>
            </button>
          </div>

          {/* Import Section */}
          <div className="rounded-2xl bg-white dark:bg-[#242426] p-3.5 space-y-2.5 border border-black/5 dark:border-white/8">
            <div className="flex items-center justify-between">
              <div className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
                批次匯入 (JSON / CSV)
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 h-[34px] rounded-lg bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#64D2FF] text-[12.5px] font-semibold flex items-center gap-1"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>選擇檔案</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-0.5 rounded-xl bg-black/5 dark:bg-white/8">
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`h-[32px] rounded-lg text-[12px] font-semibold ${
                  importMode === 'merge'
                    ? 'bg-white dark:bg-[#3A3A3C] text-[#1C1C1E] dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                合併新增至現有單字庫
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`h-[32px] rounded-lg text-[12px] font-semibold ${
                  importMode === 'replace'
                    ? 'bg-white dark:bg-[#3A3A3C] text-[#FF3B30] dark:text-[#FF6961] shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                覆蓋整個單字庫
              </button>
            </div>

            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={5}
              placeholder="在此貼上 JSON 陣列或 CSV 文字（支援 language,word,meaningZh,pos,article,gender,reading,furigana,phonetic,example,exampleZh）"
              className="w-full p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#1C1C1E] text-[12px] font-mono text-[#1C1C1E] dark:text-zinc-100 border border-black/8 dark:border-white/10 focus:outline-none"
            />

            <button
              type="button"
              onClick={handleRunImport}
              className="w-full min-h-[48px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[15px]"
            >
              開始匯入單字
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
