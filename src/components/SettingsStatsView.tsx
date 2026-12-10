import { CalendarPlus, Check, Clock, CloudOff, Download, FileUp, Flame, Languages, Link2, Lock, RefreshCw, RotateCcw, ShieldCheck, Smartphone, UserCheck, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@netlify/identity';
import {
  DEFAULT_REMOTE_WORD_BANK_URL,
  LANGUAGE_LEVEL_LABELS,
} from '../data/dailyWordBank';
import type { CloudSyncStatus } from '../hooks/useCloudSync';
import type {
  AppSettings,
  DailyLog,
  DeviceProfileOverride,
  ExternalWordItem,
  Language,
  MorningQuizPack,
  RecentAnswerRecord,
  ThemeMode,
  VocabCard,
} from '../types/vocab';
import { downloadTextFile } from '../utils/importExport';
import {
  exportQuizPackJSON,
  formatQuizPackMarkdown,
  type QuizPackStats,
} from '../utils/quizPack';
import {
  TIER_LABELS,
  TOP_HARDWARE_LABELS,
  type DeviceProfile,
} from '../utils/deviceProfile';
import {
  computeAdaptiveProfile,
  getBankTotalsByLang,
  getTopicCoverageStats,
} from '../utils/dailyDrop';
import {
  getResolvedVoice,
  getVoicesForLanguage,
  speakText,
  subscribeVoicesChanged,
} from '../utils/speech';
import { getCardStatus, isCardDue } from '../utils/srs';
import { calculateStreakDays, getLocalDateKey } from '../utils/storage';

interface SettingsStatsViewProps {
  cards: VocabCard[];
  settings: AppSettings;
  dailyLogs: DailyLog;
  isLockModeActive: boolean;
  wordBankPool: ExternalWordItem[];
  wordBankSyncedAt: number | null;
  isSyncingWordBank: boolean;
  syncError: string | null;
  recentOutcomes: Record<Language, RecentAnswerRecord[]>;
  remainingBankCounts: Record<Language | 'total', number>;
  lastDropDate: string | null;
  morningQuizPack: MorningQuizPack | null;
  quizPackStats: QuizPackStats;
  onRepackQuizNow: () => void;
  deviceProfile: DeviceProfile;
  authUser: User | null;
  cloudSyncStatus: CloudSyncStatus;
  lastCloudSyncedAt: string | null;
  onOpenAuthModal: () => void;
  onCloudSyncNow: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToggleLanguageEnabled: (lang: Language) => void;
  onSyncWordBank: (url?: string) => void;
  onImportWordBankPool: (text: string, filename: string, mode: 'replace' | 'merge') => void;
  onResetDeliveredHistory: () => void;
  onClaimAllWords: () => void;
  onOpenLockScreen: () => void;
  onResetDemo: () => void;
}

const LANG_META: Array<{ code: Language; name: string; color: string }> = [
  { code: 'fr', name: '法文 Français', color: 'bg-[#FF2D55]' },
  { code: 'ja', name: '日文 日本語', color: 'bg-[#FF9500]' },
  { code: 'en', name: '英文 English', color: 'bg-[#007AFF]' },
];

const VOICE_SAMPLES: Array<{ code: Language; label: string; sample: string }> = [
  { code: 'en', label: 'EN', sample: 'unwind' },
  { code: 'ja', label: 'JA', sample: 'しゅうかん' },
  { code: 'fr', label: 'FR', sample: 'le soleil' },
];

export function SettingsStatsView({
  cards,
  settings,
  dailyLogs,
  isLockModeActive,
  wordBankPool,
  wordBankSyncedAt,
  isSyncingWordBank,
  syncError,
  recentOutcomes,
  remainingBankCounts,
  lastDropDate,
  morningQuizPack,
  quizPackStats,
  onRepackQuizNow,
  deviceProfile,
  authUser,
  cloudSyncStatus,
  lastCloudSyncedAt,
  onOpenAuthModal,
  onCloudSyncNow,
  onUpdateSettings,
  onToggleLanguageEnabled,
  onSyncWordBank,
  onImportWordBankPool,
  onResetDeliveredHistory,
  onClaimAllWords,
  onOpenLockScreen,
  onResetDemo,
}: SettingsStatsViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [wordBankUrlInput, setWordBankUrlInput] = useState(settings.wordBankUrl);
  const [importPoolMode, setImportPoolMode] = useState<'replace' | 'merge'>('replace');
  const poolFileInputRef = useRef<HTMLInputElement | null>(null);
  const [, setVoiceTick] = useState(0);

  useEffect(() => {
    setWordBankUrlInput(settings.wordBankUrl);
  }, [settings.wordBankUrl]);

  useEffect(() => subscribeVoicesChanged(() => setVoiceTick((t) => t + 1)), []);

  const enabledLanguages =
    settings.enabledLanguages && settings.enabledLanguages.length > 0
      ? settings.enabledLanguages
      : (['en', 'ja', 'fr'] as Language[]);
  const visibleLangMeta = LANG_META.filter((m) => enabledLanguages.includes(m.code));
  const visibleVoiceSamples = VOICE_SAMPLES.filter((v) => enabledLanguages.includes(v.code));
  const isJaEnabled = enabledLanguages.includes('ja');
  const todayKey = getLocalDateKey();
  const todayCount = dailyLogs[todayKey]?.total ?? 0;
  const streak = calculateStreakDays(dailyLogs);
  const bankTotals = useMemo(() => getBankTotalsByLang(wordBankPool), [wordBankPool]);
  const droppedToday = lastDropDate === todayKey;
  const syncedTimeLabel = wordBankSyncedAt
    ? new Date(wordBankSyncedAt).toLocaleString('zh-TW', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '尚未同步';

  return (
    <section className="flex-1 min-h-0 overflow-y-auto px-[var(--app-px)] py-3 lg:py-5">
      <div className="max-w-[1160px] mx-auto grid grid-cols-1 lg:grid-cols-2 lg:items-start gap-3.5 lg:gap-4">
      {/* Cloud Account & Cross-Device Sync Card */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3.5 border border-black/5 dark:border-white/10 space-y-2.5 lg:col-span-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {authUser ? (
              <UserCheck className="w-4 h-4 text-[#34C759] shrink-0" />
            ) : (
              <CloudOff className="w-4 h-4 text-[#007AFF] shrink-0" />
            )}
            <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white truncate">
              帳號登入與跨裝置雲端同步
            </h3>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
              authUser
                ? 'bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158]'
                : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            {authUser
              ? cloudSyncStatus === 'synced'
                ? '已同步'
                : cloudSyncStatus === 'syncing'
                  ? '同步中…'
                  : '已登入'
              : '未登入（僅本機）'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3 py-2.5 text-[12px]">
          <div className="min-w-0 space-y-0.5">
            <div className="font-semibold text-[#1C1C1E] dark:text-white truncate">
              {authUser
                ? `${authUser.name ? `${authUser.name} · ` : ''}${authUser.email ?? '已認證帳號'}`
                : '登入同一個帳號，即可在 Mac 與 iPhone 之間自動合併同步單字進度與新聞複習'}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34C759] shrink-0" />
              <span>
                {authUser && lastCloudSyncedAt
                  ? `最近雲端同步：${new Date(lastCloudSyncedAt).toLocaleString('zh-TW')}`
                  : 'HTTPS + JWT + CSRF 防護，支援公用電腦安全登出'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {authUser && (
              <button
                type="button"
                onClick={onCloudSyncNow}
                className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#1C1C1E] text-[#007AFF] dark:text-[#64D2FF] font-semibold text-[12px] border border-black/8 dark:border-white/10"
              >
                立即同步
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="h-8 px-3 rounded-lg bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[12px]"
            >
              {authUser ? '管理帳號 / 登出' : '登入 / 註冊'}
            </button>
          </div>
        </div>
      </div>

      {/* Featured Lock Screen Companion Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0A84FF] to-[#5856D6] p-4 text-white shadow-md">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white/85">
              <Lock className="w-3.5 h-3.5" />
              <span>iOS 鎖定螢幕常駐方案</span>
              {isLockModeActive && (
                <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                  播放中
                </span>
              )}
            </div>
            <h2 className="text-[18px] font-bold mt-1">鎖屏背單字工具組</h2>
            <p className="text-[12.5px] text-white/85 mt-1 leading-snug">
              結合「鎖屏播放卡片」、「iOS Scriptable 鎖屏小工具」與「{deviceProfile.physicalWidth}×{deviceProfile.physicalHeight} 單字桌布（已適配 {deviceProfile.shortLabel}）」，鎖定畫面也能即時背單字。
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenLockScreen}
          className="mt-3 w-full min-h-[48px] rounded-xl bg-white text-[#0A84FF] font-bold text-[15px] shadow-xs active:opacity-90"
        >
          開啟鎖屏工具與設定
        </button>
      </div>

      {/* Detected iPhone Model & Adaptive Layout Card */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3.5 border border-black/5 dark:border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Smartphone className="w-4 h-4 text-[#007AFF] shrink-0" />
            <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white truncate">
              裝置與 iPhone 型號適配
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]">
            {deviceProfile.isOverridden ? '手動覆寫' : '自動偵測'} · {TIER_LABELS[deviceProfile.activeTier].title}
          </span>
        </div>

        <div className="rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3 py-2 text-[12px] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#1C1C1E] dark:text-white truncate">
              {deviceProfile.modelName}
            </span>
            <span className="text-zinc-500 dark:text-zinc-400 shrink-0 font-mono text-[11px]">
              {deviceProfile.logicalWidth}×{deviceProfile.logicalHeight} @{deviceProfile.dpr}x
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>{TOP_HARDWARE_LABELS[deviceProfile.topHardware]}</span>
            <span>
              桌布 {deviceProfile.physicalWidth}×{deviceProfile.physicalHeight}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
            介面尺寸模式（桌面可預覽各機型排版）
          </div>
          <div className="grid grid-cols-6 gap-1">
            {(
              [
                { id: 'auto', label: '自動' },
                { id: 'desktop', label: 'Mac' },
                { id: 'compact', label: 'SE' },
                { id: 'mini', label: 'Mini' },
                { id: 'standard', label: '標準' },
                { id: 'large', label: 'Max' },
              ] as Array<{ id: DeviceProfileOverride; label: string }>
            ).map((opt) => {
              const active = settings.deviceProfileOverride === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ deviceProfileOverride: opt.id })}
                  className={`h-[34px] rounded-xl text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Enabled Languages Selector */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3.5 border border-black/5 dark:border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Languages className="w-4 h-4 text-[#007AFF]" />
            <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">
              啟用學習語言
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]">
            已開啟 {enabledLanguages.length}/3 種
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { code: 'en', title: 'EN 英文' },
              { code: 'ja', title: 'JA 日文' },
              { code: 'fr', title: 'FR 法文' },
            ] as Array<{ code: Language; title: string }>
          ).map(({ code, title }) => {
            const enabled = enabledLanguages.includes(code);
            const isOnlyOne = enabled && enabledLanguages.length <= 1;
            return (
              <button
                key={code}
                type="button"
                disabled={isOnlyOne}
                onClick={() => onToggleLanguageEnabled(code)}
                className={`h-[38px] px-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                  enabled
                    ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white border-transparent'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-500 dark:text-zinc-400 border-transparent'
                } ${isOnlyOne ? 'opacity-90 cursor-default' : ''}`}
              >
                {enabled && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
                <span>{title}</span>
              </button>
            );
          })}
        </div>

        <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          關閉語言後只會隱藏頂部切換與每日派發，原本的單字、複習進度與新聞紀錄都會完整保留。
        </p>
      </div>

      {/* Study Statistics */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3.5 border border-black/5 dark:border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">學習統計</h3>
          <div className="flex items-center gap-3 text-[12.5px] font-semibold">
            <span className="text-[#007AFF] dark:text-[#64D2FF]">今日 {todayCount} 題</span>
            <span className="flex items-center gap-1 text-[#FF9500]">
              <Flame className="w-3.5 h-3.5" />
              連續 {streak} 天
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          {visibleLangMeta.map(({ code, name, color }) => {
            const langCards = cards.filter((c) => c.language === code);
            const mastered = langCards.filter((c) => getCardStatus(c) === 'mastered').length;
            const learning = langCards.filter((c) => getCardStatus(c) === 'learning').length;
            const due = langCards.filter((c) => isCardDue(c)).length;
            const total = langCards.length;
            const pct = total > 0 ? Math.round(((mastered + learning * 0.4) / total) * 100) : 0;

            return (
              <div key={code} className="space-y-1">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-[#1C1C1E] dark:text-zinc-200">{name}</span>
                  <span className="text-zinc-500 dark:text-zinc-400">
                    熟記 {mastered}/{total} · 待複習 {due}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-black/6 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${color} transition-all duration-300`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Morning 08:00 AM Quiz Pack */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3.5 border border-black/5 dark:border-white/10 space-y-3">
        {(() => {
          const isPackedToday = morningQuizPack?.packDate === todayKey;
          const packPct =
            quizPackStats.total > 0
              ? Math.round((quizPackStats.completed / quizPackStats.total) * 100)
              : 0;
          const packedTimeLabel = morningQuizPack
            ? new Date(morningQuizPack.packedAt).toLocaleTimeString('zh-TW', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              })
            : null;

          return (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Clock className="w-4 h-4 text-[#007AFF] dark:text-[#64D2FF] shrink-0" />
                  <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white truncate">
                    08:00 小考自動打包
                  </h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                    isPackedToday
                      ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {isPackedToday ? `已打包 (${packedTimeLabel})` : '將於 08:00 打包'}
                </span>
              </div>

              {morningQuizPack ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#1C1C1E] dark:text-white">
                      今日小考包進度：{quizPackStats.completed} / {quizPackStats.total} 題
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      複習 {quizPackStats.reviewCount} + 新字 {quizPackStats.newCount}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/6 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#007AFF] dark:bg-[#0A84FF] transition-all duration-300"
                      style={{ width: `${packPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {visibleLangMeta.map(({ code }) => (
                      <div
                        key={code}
                        className="rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] px-2.5 py-1.5 text-center"
                      >
                        <div className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                          {code.toUpperCase()} 待考
                        </div>
                        <div className="text-[14px] font-extrabold text-[#1C1C1E] dark:text-white">
                          {quizPackStats.byLang[code].remaining} / {quizPackStats.byLang[code].total}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  每天早上 <strong>08:00</strong> 自動把所有到期複習單字與今日新字立即打包成小考卷，複習間隔也會對齊隔天 08:00。
                </p>
              )}

              <button
                type="button"
                onClick={onRepackQuizNow}
                className="w-full min-h-[46px] rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[14px] active:opacity-90"
              >
                立即打包目前待考單字
              </button>

              {morningQuizPack && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `trilingo-0800-quiz-${morningQuizPack.packDate}.md`,
                        formatQuizPackMarkdown(morningQuizPack, cards),
                        'text/markdown;charset=utf-8'
                      )
                    }
                    className="min-h-[42px] rounded-xl bg-black/5 dark:bg-white/8 text-[#1C1C1E] dark:text-white font-semibold text-[12.5px] flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-[#007AFF]" />
                    <span>下載小考卷 (.md)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `trilingo-0800-pack-${morningQuizPack.packDate}.json`,
                        exportQuizPackJSON(morningQuizPack, cards),
                        'application/json;charset=utf-8'
                      )
                    }
                    className="min-h-[42px] rounded-xl bg-black/5 dark:bg-white/8 text-[#1C1C1E] dark:text-white font-semibold text-[12.5px] flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-[#34C759]" />
                    <span>下載考包 (.json)</span>
                  </button>
                </div>
              )}
            </>
          );
        })()}
      </div>

      {/* External Word Bank Random Dispatch */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3.5 border border-black/5 dark:border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <CalendarPlus className="w-4 h-4 text-[#34C759] shrink-0" />
            <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white truncate">
              外部單字庫隨機發配
            </h3>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
              droppedToday
                ? 'bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158]'
                : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            {droppedToday ? '今日已派發' : '等待派發'}
          </span>
        </div>

        <div className="rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3 py-2 text-[12px] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#1C1C1E] dark:text-white truncate">
              來源：{settings.wordBankName}
            </span>
            <span className="text-zinc-500 dark:text-zinc-400 shrink-0">
              {wordBankPool.length} 字 · {syncedTimeLabel}
            </span>
          </div>
          {syncError && (
            <div className="text-[11.5px] font-medium text-[#FF3B30] dark:text-[#FF6961]">
              {syncError}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          {visibleLangMeta.map(({ code, name }) => {
            const profile = computeAdaptiveProfile(recentOutcomes[code]);
            const topicStats = getTopicCoverageStats(cards, wordBankPool, code);
            const modeBadgeCls =
              profile.mode === 'expand'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : profile.mode === 'consolidate'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-[#007AFF]/12 text-[#007AFF] dark:text-[#64D2FF]';

            return (
              <div
                key={code}
                className="text-[12px] px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-[#1C1C1E] dark:text-white truncate">
                      {name.split(' ')[0]}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-[#3A3A3C] text-[10.5px] font-medium text-zinc-600 dark:text-zinc-300">
                      {LANGUAGE_LEVEL_LABELS[code]}
                    </span>
                  </div>
                  <span className="text-zinc-500 dark:text-zinc-400 font-medium shrink-0">
                    可抽 {remainingBankCounts[code]}/{bankTotals[code]}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className={`px-1.5 py-0.5 rounded-md font-semibold ${modeBadgeCls}`}>
                    {profile.labelZh}
                    {profile.sampleCount > 0 ? ` · 近${profile.sampleCount}題 ${Math.round(profile.recentAccuracy * 100)}%` : ''}
                  </span>
                  {topicStats.totalTopics > 0 && (
                    <span className="text-zinc-500 dark:text-zinc-400">
                      已涉獵 {topicStats.coveredTopics}/{topicStats.totalTopics} 主題
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* External URL Source */}
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
              <Link2 className="w-3.5 h-3.5" />
              <span>外部字庫網址 (JSON / CSV)</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setWordBankUrlInput(DEFAULT_REMOTE_WORD_BANK_URL);
                onSyncWordBank(DEFAULT_REMOTE_WORD_BANK_URL);
              }}
              className="text-[#007AFF] dark:text-[#64D2FF] font-semibold"
            >
              恢復預設 GitHub 字庫
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="url"
              value={wordBankUrlInput}
              onChange={(e) => setWordBankUrlInput(e.target.value)}
              placeholder="https://.../wordbank.json"
              className="flex-1 min-w-0 h-[38px] px-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[12.5px] text-[#1C1C1E] dark:text-white border border-black/6 dark:border-white/10"
            />
            <button
              type="button"
              disabled={isSyncingWordBank}
              onClick={() => onSyncWordBank(wordBankUrlInput)}
              className="shrink-0 h-[38px] px-3 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] disabled:opacity-50 text-white text-[12px] font-semibold flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingWordBank ? 'animate-spin' : ''}`} />
              <span>{isSyncingWordBank ? '同步中' : '同步'}</span>
            </button>
          </div>
        </div>

        {/* Local File Import into Random Pool */}
        <div className="flex items-center gap-2">
          <input
            ref={poolFileInputRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                onImportWordBankPool(String(reader.result ?? ''), file.name, importPoolMode);
              };
              reader.readAsText(file);
              e.target.value = '';
            }}
          />
          <div className="grid grid-cols-2 p-0.5 rounded-xl bg-black/5 dark:bg-white/8 shrink-0">
            <button
              type="button"
              onClick={() => setImportPoolMode('replace')}
              className={`h-[32px] px-2.5 rounded-[9px] text-[11.5px] font-semibold ${
                importPoolMode === 'replace'
                  ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              取代字庫池
            </button>
            <button
              type="button"
              onClick={() => setImportPoolMode('merge')}
              className={`h-[32px] px-2.5 rounded-[9px] text-[11.5px] font-semibold ${
                importPoolMode === 'merge'
                  ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              追加進字庫池
            </button>
          </div>
          <button
            type="button"
            onClick={() => poolFileInputRef.current?.click()}
            className="flex-1 h-[36px] px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 border border-black/6 dark:border-white/10"
          >
            <FileUp className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#64D2FF]" />
            <span>匯入 JSON / CSV 字庫</span>
          </button>
        </div>

        <label className="flex items-center justify-between gap-3 py-0.5 cursor-pointer">
          <div>
            <div className="text-[13.5px] font-semibold text-[#1C1C1E] dark:text-white">
              每日開啟 App 自動隨機發配新單字
            </div>
            <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
              每天從外部字庫池隨機抽取並排入 1-3-7 待複習佇列
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoDailyDrop}
            onChange={(e) => onUpdateSettings({ autoDailyDrop: e.target.checked })}
            className="w-5 h-5 accent-[#007AFF]"
          />
        </label>

        {enabledLanguages.includes('fr') && (
          <label className="flex items-center justify-between gap-3 py-0.5 cursor-pointer">
            <div>
              <div className="text-[13.5px] font-semibold text-[#1C1C1E] dark:text-white">
                法文每日新字改由「議題文章」自動匯入
              </div>
              <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                開啟後，每日 08:00 與抽字會優先從最新法文議題文章摘取單字，也可隨時在文章頁自由挑選或一鍵全部加入
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.frenchDailyFromArticle}
              onChange={(e) =>
                onUpdateSettings({ frenchDailyFromArticle: e.target.checked })
              }
              className="w-5 h-5 accent-[#FF2D55]"
            />
          </label>
        )}

        <div>
          <div className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
            每日每語隨機抽發量
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {([3, 5, 8] as const).map((quota) => (
              <button
                key={quota}
                type="button"
                onClick={() => onUpdateSettings({ dailyNewPerLang: quota })}
                className={`h-[34px] rounded-xl text-[12px] font-semibold ${
                  settings.dailyNewPerLang === quota
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-black/5 dark:bg-white/8 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                每語 {quota} 字/天
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={remainingBankCounts.total === 0}
          onClick={onClaimAllWords}
          className="w-full min-h-[48px] rounded-2xl bg-[#34C759] dark:bg-[#30D158] disabled:opacity-45 text-white font-semibold text-[14.5px] active:opacity-90"
        >
          {wordBankPool.length === 0
            ? '請先同步或匯入外部單字庫'
            : remainingBankCounts.total === 0
              ? '目前抽發池已全數抽發完畢'
              : `立即隨機抽發一組（已啟用語言各 +${settings.dailyNewPerLang}）`}
        </button>

        {wordBankPool.length > 0 && remainingBankCounts.total === 0 && (
          <button
            type="button"
            onClick={onResetDeliveredHistory}
            className="w-full min-h-[40px] rounded-xl bg-black/5 dark:bg-white/8 text-zinc-700 dark:text-zinc-200 font-semibold text-[12.5px]"
          >
            重置抽發紀錄（讓未在單字庫中的詞重新參與隨機抽發）
          </button>
        )}
      </div>

      {/* Preferences */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3.5 border border-black/5 dark:border-white/10 space-y-3.5">
        <h3 className="text-[14px] font-bold text-[#1C1C1E] dark:text-white">個人化設定</h3>

        {/* Theme */}
        <div>
          <div className="text-[12.5px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
            外觀模式
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-0.5 rounded-xl bg-black/5 dark:bg-white/8">
            {(
              [
                { id: 'light', label: '淺色' },
                { id: 'dark', label: '深色' },
                { id: 'system', label: '跟隨系統' },
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ theme: opt.id })}
                className={`h-[34px] rounded-[10px] text-[12.5px] font-semibold ${
                  settings.theme === opt.id
                    ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Toggle Rows */}
        {isJaEnabled && (
          <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
            <div>
              <div className="text-[14px] font-semibold text-[#1C1C1E] dark:text-white">
                日文正面預設顯示假名
              </div>
              <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                關閉時只顯示漢字，適合進階測驗
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showJaFurigana}
              onChange={(e) => onUpdateSettings({ showJaFurigana: e.target.checked })}
              className="w-5 h-5 accent-[#007AFF]"
            />
          </label>
        )}

        <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
          <div>
            <div className="text-[14px] font-semibold text-[#1C1C1E] dark:text-white">
              切換卡片時自動朗讀
            </div>
            <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
              自動依語言切換 fr-FR / ja-JP / en-US
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoSpeak}
            onChange={(e) => onUpdateSettings({ autoSpeak: e.target.checked })}
            className="w-5 h-5 accent-[#007AFF]"
          />
        </label>

        {/* Speech Speed */}
        <div>
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
            <Volume2 className="w-3.5 h-3.5" />
            <span>語音朗讀速度</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { rate: 0.75, label: '0.75x 慢速' },
              { rate: 1.0, label: '1.0x 標準' },
              { rate: 1.15, label: '1.15x 稍快' },
            ].map((item) => (
              <button
                key={item.rate}
                type="button"
                onClick={() => onUpdateSettings({ speechRate: item.rate })}
                className={`h-[34px] rounded-xl text-[12px] font-semibold ${
                  settings.speechRate === item.rate
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-black/5 dark:bg-white/8 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Online Trilingual Native Audio Toggle */}
        <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
          <div>
            <div className="text-[14px] font-semibold text-[#1C1C1E] dark:text-white">
              三語優先使用雲端原生語音 (FR / JA / EN)
            </div>
            <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
              連網時各語系分別使用純正法／日／美語原聲，離線自動切換本地語音
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.preferOnlineAudio}
            onChange={(e) => onUpdateSettings({ preferOnlineAudio: e.target.checked })}
            className="w-5 h-5 accent-[#007AFF]"
          />
        </label>

        {/* Per-language Voice Picker */}
        <div className="space-y-2 pt-1 border-t border-black/6 dark:border-white/8">
          <div className="text-[12.5px] font-semibold text-zinc-500 dark:text-zinc-400">
            離線／本地發音人選擇（指定後優先使用該裝置聲音）
          </div>
          {visibleVoiceSamples.map(({ code, label, sample }) => {
            const voices = getVoicesForLanguage(code);
            const autoVoice = getResolvedVoice(code);
            const selectedName = settings.preferredVoices[code] ?? '';

            return (
              <div key={code} className="flex items-center gap-2">
                <span className="w-8 shrink-0 text-[12px] font-bold text-center py-1 rounded-lg bg-black/5 dark:bg-white/10 text-[#1C1C1E] dark:text-white">
                  {label}
                </span>
                <select
                  aria-label={`${label} 發音人`}
                  value={selectedName}
                  onChange={(e) =>
                    onUpdateSettings({
                      preferredVoices: {
                        ...settings.preferredVoices,
                        [code]: e.target.value,
                      },
                    })
                  }
                  className="flex-1 min-w-0 h-[38px] px-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[12.5px] text-[#1C1C1E] dark:text-white border border-black/6 dark:border-white/10 truncate"
                >
                  <option value="">
                    {autoVoice ? `自動最佳 (${autoVoice.name})` : '自動最佳 (系統預設)'}
                  </option>
                  {voices.map((v) => (
                    <option key={`${v.name}-${v.lang}`} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    speakText(sample, code, {
                      rate: settings.speechRate,
                      preferredVoiceName: selectedName,
                      preferOnlineAudio: settings.preferOnlineAudio,
                    })
                  }
                  className="shrink-0 min-h-[38px] px-3 rounded-xl bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF] text-[12px] font-semibold"
                >
                  試聽
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* iOS PWA Install Guide */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3.5 border border-black/5 dark:border-white/10 space-y-2">
        <div className="flex items-center gap-1.5 text-[14px] font-bold text-[#1C1C1E] dark:text-white">
          <Smartphone className="w-4 h-4 text-[#007AFF]" />
          <span>iPhone SE 3 加入主畫面（全螢幕離線）</span>
        </div>
        <ol className="text-[12.5px] text-zinc-600 dark:text-zinc-300 space-y-1 list-decimal list-inside leading-relaxed">
          <li>用 iPhone 的 <strong>Safari</strong> 開啟本網址。</li>
          <li>點擊底部工具列中間的「<strong>分享</strong>」按鈕（方框向上箭頭）。</li>
          <li>選擇「<strong>加入主畫面</strong>」，之後從桌面啟動即享全螢幕離線 App 體驗。</li>
        </ol>
      </div>

      {/* Reset Demo */}
      <div className="pb-2 lg:col-span-2">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#1C1C1E] text-[#FF3B30] dark:text-[#FF6961] font-semibold text-[14px] border border-black/6 dark:border-white/10 flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            <span>重置預設 15 筆三語範例資料與進度</span>
          </button>
        ) : (
          <div className="rounded-2xl bg-[#FF3B30]/10 p-3 space-y-2">
            <div className="text-[13px] font-semibold text-[#D70015] dark:text-[#FF6961] text-center">
              確定要清除目前單字與學習紀錄並還原預設 15 筆資料嗎？
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] rounded-xl bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white font-semibold text-[13.5px]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetDemo();
                  setConfirmReset(false);
                }}
                className="min-h-[44px] rounded-xl bg-[#FF3B30] text-white font-semibold text-[13.5px]"
              >
                確定重置
              </button>
            </div>
          </div>
        )}
      </div>
      </div>
    </section>
  );
}
