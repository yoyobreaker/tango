import { useEffect, useState } from 'react';
import { Check, Cloud, CloudOff, Languages, Lock, Moon, Sun, UserCheck } from 'lucide-react';
import type { CloudSyncStatus } from '../hooks/useCloudSync';
import type { Language } from '../types/vocab';

interface HeaderBarProps {
  activeLanguage: Language;
  enabledLanguages: Language[];
  dueCounts: Record<Language, number>;
  isDark: boolean;
  isLockModeActive: boolean;
  isLoggedIn: boolean;
  syncStatus: CloudSyncStatus;
  onSelectLanguage: (lang: Language) => void;
  onToggleLanguageEnabled: (lang: Language) => void;
  onOpenAuthModal: () => void;
  onToggleTheme: () => void;
  onOpenLockScreen: () => void;
}

const LANG_ITEMS: Array<{ code: Language; label: string; fullLabel: string; hint: string }> = [
  { code: 'en', label: 'EN', fullLabel: 'EN English', hint: '英文' },
  { code: 'ja', label: 'JA', fullLabel: 'JA 日本語', hint: '日文・含朝日新聞' },
  { code: 'fr', label: 'FR', fullLabel: 'FR Français', hint: '法文' },
];

export function HeaderBar({
  activeLanguage,
  enabledLanguages,
  dueCounts,
  isDark,
  isLockModeActive,
  isLoggedIn,
  syncStatus,
  onSelectLanguage,
  onToggleLanguageEnabled,
  onOpenAuthModal,
  onToggleTheme,
  onOpenLockScreen,
}: HeaderBarProps) {
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);

  useEffect(() => {
    if (!isLangMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLangMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLangMenuOpen]);

  const visibleItems = LANG_ITEMS.filter((item) =>
    enabledLanguages.includes(item.code)
  );
  const safeItems = visibleItems.length > 0 ? visibleItems : LANG_ITEMS;
  const gridColsCls =
    safeItems.length === 1
      ? 'grid-cols-1'
      : safeItems.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-3';

  return (
    <header className="relative z-30 shrink-0 bg-[#F2F2F7]/90 dark:bg-black/90 backdrop-blur-md border-b border-black/8 dark:border-white/10 pt-[calc(env(safe-area-inset-top)+var(--header-top-extra,0px))]">
      <div className="h-[var(--header-h)] px-[var(--app-px)] flex items-center justify-between gap-1.5">
        {/* Active Languages Segmented Control + Quick Picker */}
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <div
            role="tablist"
            aria-label="學習語言切換"
            className={`flex-1 max-w-[216px] grid ${gridColsCls} p-0.5 rounded-xl bg-black/7 dark:bg-white/12`}
          >
            {safeItems.map(({ code, label, fullLabel }) => {
              const active = activeLanguage === code;
              const due = dueCounts[code];
              return (
                <button
                  key={code}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectLanguage(code)}
                  className={`h-[34px] rounded-[10px] text-[13px] font-semibold flex items-center justify-center gap-1 transition-all ${
                    active
                      ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <span className="truncate">
                    {safeItems.length === 1 ? fullLabel : label}
                  </span>
                  {due > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold leading-4 ${
                        active
                          ? 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/25 dark:text-[#64D2FF]'
                          : 'bg-black/8 dark:bg-white/15 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {due}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsLangMenuOpen((v) => !v)}
            aria-expanded={isLangMenuOpen}
            aria-label="選擇要開啟的語言"
            title="選擇要開啟的語言"
            className={`shrink-0 w-[34px] h-[34px] rounded-xl flex items-center justify-center transition-colors ${
              isLangMenuOpen || safeItems.length < 3
                ? 'bg-[#007AFF]/14 text-[#007AFF] dark:bg-[#0A84FF]/24 dark:text-[#64D2FF]'
                : 'bg-black/6 dark:bg-white/12 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Languages className="w-4 h-4" />
          </button>
        </div>

        {/* Right actions: Cloud Sync / Account, Lock Screen Tool & Light/Dark Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenAuthModal}
            aria-label={isLoggedIn ? '帳號與雲端同步' : '登入雲端同步'}
            title={isLoggedIn ? '帳號與雲端同步' : '登入雲端同步'}
            className={`relative w-[34px] h-[34px] rounded-xl flex items-center justify-center transition-colors ${
              isLoggedIn
                ? syncStatus === 'synced'
                  ? 'bg-[#34C759]/16 text-[#248A3D] dark:text-[#30D158]'
                  : syncStatus === 'error'
                    ? 'bg-[#FF3B30]/16 text-[#FF3B30]'
                    : 'bg-[#007AFF]/14 text-[#007AFF] dark:text-[#64D2FF]'
                : 'bg-black/6 dark:bg-white/12 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {isLoggedIn ? (
              syncStatus === 'syncing' ? (
                <Cloud className="w-4 h-4 animate-pulse" />
              ) : (
                <UserCheck className="w-4 h-4" />
              )
            ) : (
              <CloudOff className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenLockScreen}
            aria-label="鎖定螢幕工具"
            title="鎖定螢幕工具"
            className={`relative h-[34px] px-2 rounded-xl flex items-center gap-1 text-[11.5px] font-semibold transition-colors ${
              isLockModeActive
                ? 'bg-[#34C759]/18 text-[#248A3D] dark:bg-[#30D158]/22 dark:text-[#30D158]'
                : 'bg-black/6 dark:bg-white/12 text-[#1C1C1E] dark:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>鎖屏</span>
            {isLockModeActive && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#34C759] animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? '切換為淺色模式' : '切換為深色模式'}
            title={isDark ? '切換為淺色模式' : '切換為深色模式'}
            className="w-[34px] h-[34px] rounded-xl flex items-center justify-center bg-black/6 dark:bg-white/12 text-[#1C1C1E] dark:text-white"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Quick Language Filter Popover */}
      {isLangMenuOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setIsLangMenuOpen(false)}
            className="fixed inset-0 z-30"
          />
          <div
            role="dialog"
            aria-label="選擇開啟的學習語言"
            className="absolute left-[var(--app-px)] top-full mt-1.5 z-40 w-[236px] rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/10 dark:border-white/15 shadow-xl p-2 space-y-1"
          >
            <div className="px-2 py-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
              <span>開啟的學習語言</span>
              <span>{enabledLanguages.length}/3</span>
            </div>

            {LANG_ITEMS.map(({ code, fullLabel, hint }) => {
              const enabled = enabledLanguages.includes(code);
              const isOnlyOne = enabled && enabledLanguages.length <= 1;
              return (
                <button
                  key={code}
                  type="button"
                  disabled={isOnlyOne}
                  onClick={() => onToggleLanguageEnabled(code)}
                  className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                    enabled
                      ? 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/18 text-[#1C1C1E] dark:text-white'
                      : 'bg-transparent text-zinc-500 dark:text-zinc-400 hover:bg-black/4 dark:hover:bg-white/6'
                  } ${isOnlyOne ? 'cursor-default' : ''}`}
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold leading-tight">{fullLabel}</div>
                    <div className="text-[11px] opacity-75">
                      {hint}
                      {isOnlyOne ? '（至少需保留 1 種）' : ''}
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                      enabled
                        ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
                        : 'border border-zinc-300 dark:border-zinc-600'
                    }`}
                  >
                    {enabled && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </header>
  );
}
