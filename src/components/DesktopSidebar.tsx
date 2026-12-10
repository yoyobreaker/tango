import { useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Check,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Languages,
  Laptop,
  Layers,
  Lock,
  Moon,
  Newspaper,
  RefreshCw,
  Settings,
  Sun,
  UserCheck,
} from 'lucide-react';
import type { User } from '@netlify/identity';
import type { CloudSyncStatus } from '../hooks/useCloudSync';
import type { AppTab, Language } from '../types/vocab';

interface DesktopSidebarProps {
  activeTab: AppTab;
  jaStudyMode: 'cards' | 'news';
  frStudyMode: 'cards' | 'articles';
  activeLanguage: Language;
  enabledLanguages: Language[];
  dueCounts: Record<Language, number>;
  isDark: boolean;
  isLockModeActive: boolean;
  user: User | null;
  syncStatus: CloudSyncStatus;
  viewportLabel: string;
  onSelectLanguage: (lang: Language) => void;
  onToggleLanguageEnabled: (lang: Language) => void;
  onSelectNav: (
    tab: AppTab,
    opts?: { jaMode?: 'cards' | 'news'; frMode?: 'cards' | 'articles'; language?: Language }
  ) => void;
  onOpenAuthModal: () => void;
  onSyncNow: () => void;
  onToggleTheme: () => void;
  onOpenLockScreen: () => void;
}

const LANG_ITEMS: Array<{ code: Language; badge: string; title: string }> = [
  { code: 'en', badge: 'EN', title: '英文 B2–C1' },
  { code: 'ja', badge: 'JA', title: '日文 · 朝日新聞' },
  { code: 'fr', badge: 'FR', title: '法文 · 議題精讀' },
];

export function DesktopSidebar({
  activeTab,
  jaStudyMode,
  frStudyMode,
  activeLanguage,
  enabledLanguages,
  dueCounts,
  isDark,
  isLockModeActive,
  user,
  syncStatus,
  viewportLabel,
  onSelectLanguage,
  onToggleLanguageEnabled,
  onSelectNav,
  onOpenAuthModal,
  onSyncNow,
  onToggleTheme,
  onOpenLockScreen,
}: DesktopSidebarProps) {
  const [showLangPicker, setShowLangPicker] = useState(false);

  const visibleLangs = LANG_ITEMS.filter((item) => enabledLanguages.includes(item.code));
  const isJaEnabled = enabledLanguages.includes('ja');
  const isFrEnabled = enabledLanguages.includes('fr');

  const activeDue = dueCounts[activeLanguage];

  const navItems: Array<{
    id: string;
    label: string;
    Icon: typeof Layers;
    active: boolean;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      id: 'quiz',
      label: '每日小考複習',
      Icon: ClipboardCheck,
      active: activeTab === 'quiz',
      badge: activeDue > 0 ? activeDue : undefined,
      onClick: () => onSelectNav('quiz'),
    },
    {
      id: 'study',
      label: '翻字卡（今日）',
      Icon: Layers,
      active:
        activeTab === 'study' &&
        !(activeLanguage === 'ja' && jaStudyMode === 'news') &&
        !(activeLanguage === 'fr' && frStudyMode === 'articles'),
      onClick: () => onSelectNav('study', { jaMode: 'cards', frMode: 'cards' }),
    },
    ...(isFrEnabled
      ? [
          {
            id: 'fr-articles',
            label: '每日法文議題 · 摘字',
            Icon: BookMarked,
            active:
              activeTab === 'study' && activeLanguage === 'fr' && frStudyMode === 'articles',
            onClick: () => onSelectNav('study', { language: 'fr', frMode: 'articles' }),
          },
        ]
      : []),
    ...(isJaEnabled
      ? [
          {
            id: 'news',
            label: '每日朝日新聞 · Shadowing',
            Icon: Newspaper,
            active: activeTab === 'study' && activeLanguage === 'ja' && jaStudyMode === 'news',
            onClick: () => onSelectNav('study', { language: 'ja', jaMode: 'news' }),
          },
        ]
      : []),
    {
      id: 'library',
      label: '單字庫管理',
      Icon: BookOpen,
      active: activeTab === 'library',
      onClick: () => onSelectNav('library'),
    },
    {
      id: 'settings',
      label: '系統與同步設定',
      Icon: Settings,
      active: activeTab === 'settings',
      onClick: () => onSelectNav('settings'),
    },
  ];

  return (
    <aside className="w-[256px] xl:w-[276px] shrink-0 h-full bg-white/85 dark:bg-[#161618]/92 backdrop-blur-xl border-r border-black/8 dark:border-white/10 flex flex-col justify-between p-4 select-none">
      <div className="space-y-4 overflow-y-auto min-h-0 pr-0.5">
        {/* Brand */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <div className="text-[16px] font-extrabold tracking-tight text-[#1C1C1E] dark:text-white">
              Trilingo
            </div>
            <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1 truncate">
              <Laptop className="w-3 h-3 shrink-0 text-[#007AFF]" />
              <span className="truncate">{viewportLabel}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? '切換為淺色模式' : '切換為深色模式'}
            className="w-8 h-8 rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center text-[#1C1C1E] dark:text-white hover:bg-black/10"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Account & Cloud Sync Box */}
        <div className="rounded-2xl bg-[#F2F2F7] dark:bg-[#242426] p-2.5 border border-black/5 dark:border-white/8 space-y-2">
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  user
                    ? 'bg-[#34C759]/16 text-[#248A3D] dark:text-[#30D158]'
                    : 'bg-[#007AFF]/14 text-[#007AFF] dark:text-[#64D2FF]'
                }`}
              >
                {user ? <UserCheck className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-bold text-[#1C1C1E] dark:text-white truncate">
                  {user ? user.name || user.email || '已登入會員' : '尚未登入帳號'}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {user
                    ? syncStatus === 'synced'
                      ? '雲端已即時同步'
                      : syncStatus === 'syncing'
                        ? '正在同步雲端…'
                        : syncStatus === 'offline'
                          ? '離線模式'
                          : '點擊管理同步與安全'
                    : '登入以跨手機與 Mac 同步'}
                </div>
              </div>
            </div>
          </button>

          {user && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncStatus === 'syncing'}
              className="w-full h-7 rounded-lg bg-white dark:bg-[#1C1C1E] text-[11.5px] font-semibold text-[#007AFF] dark:text-[#64D2FF] flex items-center justify-center gap-1 border border-black/5 dark:border-white/8"
            >
              <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span>立即同步紀錄</span>
            </button>
          )}
        </div>

        {/* Languages Section */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              學習語言 ({visibleLangs.length}/3)
            </span>
            <button
              type="button"
              onClick={() => setShowLangPicker((v) => !v)}
              className="text-[11px] font-semibold text-[#007AFF] dark:text-[#64D2FF] flex items-center gap-1"
            >
              <Languages className="w-3 h-3" />
              <span>{showLangPicker ? '完成' : '自選'}</span>
            </button>
          </div>

          {showLangPicker && (
            <div className="rounded-xl bg-[#F2F2F7] dark:bg-[#242426] p-1.5 space-y-1 border border-black/6 dark:border-white/10">
              {LANG_ITEMS.map((item) => {
                const enabled = enabledLanguages.includes(item.code);
                const isOnlyOne = enabled && enabledLanguages.length <= 1;
                return (
                  <button
                    key={item.code}
                    type="button"
                    disabled={isOnlyOne}
                    onClick={() => onToggleLanguageEnabled(item.code)}
                    className={`w-full px-2 py-1.5 rounded-lg text-[12px] font-semibold flex items-center justify-between ${
                      enabled
                        ? 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <span>{item.title}</span>
                    {enabled && <Check className="w-3.5 h-3.5 text-[#007AFF]" />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-1">
            {visibleLangs.map(({ code, badge, title }) => {
              const active = activeLanguage === code;
              const due = dueCounts[code];
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => onSelectLanguage(code)}
                  className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                    active
                      ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white shadow-xs'
                      : 'text-[#1C1C1E] dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/8'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-black/6 dark:bg-white/12 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {badge}
                    </span>
                    <span className="text-[13px] font-semibold truncate">{title}</span>
                  </div>
                  {due > 0 && (
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]'
                      }`}
                    >
                      {due}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Navigation */}
        <div className="space-y-1">
          <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            學習功能
          </div>
          {navItems.map(({ id, label, Icon, active, badge, onClick }) => (
            <button
              key={id}
              type="button"
              onClick={onClick}
              className={`w-full px-2.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-[13px] font-semibold transition-colors ${
                active
                  ? 'bg-[#007AFF]/12 text-[#0066CC] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/8'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {badge !== undefined && (
                <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-[#FF3B30] text-white text-[10.5px] font-bold leading-none">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Desktop Utilities & Shortcuts Legend */}
      <div className="shrink-0 pt-3 border-t border-black/8 dark:border-white/10 space-y-2.5">
        <button
          type="button"
          onClick={onOpenLockScreen}
          className={`w-full h-9 px-3 rounded-xl flex items-center justify-between text-[12px] font-semibold ${
            isLockModeActive
              ? 'bg-[#34C759]/16 text-[#248A3D] dark:text-[#30D158]'
              : 'bg-[#F2F2F7] dark:bg-[#242426] text-[#1C1C1E] dark:text-white'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>手機鎖屏工具</span>
          </span>
          {isLockModeActive && <Cloud className="w-3.5 h-3.5 animate-pulse" />}
        </button>

        <div className="text-[10.5px] text-zinc-400 dark:text-zinc-500 leading-relaxed px-0.5">
          快捷鍵：<kbd className="px-1 py-0.5 rounded bg-black/6 dark:bg-white/10">Space</kbd> 翻面/下一題 ·{' '}
          <kbd className="px-1 py-0.5 rounded bg-black/6 dark:bg-white/10">←→</kbd> 切卡 ·{' '}
          <kbd className="px-1 py-0.5 rounded bg-black/6 dark:bg-white/10">1–4</kbd> 作答 ·{' '}
          <kbd className="px-1 py-0.5 rounded bg-black/6 dark:bg-white/10">R</kbd> 發音
        </div>
      </div>
    </aside>
  );
}
