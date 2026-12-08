import { Lock, Moon, Sun } from 'lucide-react';
import type { Language } from '../types/vocab';

interface HeaderBarProps {
  activeLanguage: Language;
  dueCounts: Record<Language, number>;
  isDark: boolean;
  isLockModeActive: boolean;
  onSelectLanguage: (lang: Language) => void;
  onToggleTheme: () => void;
  onOpenLockScreen: () => void;
}

const LANG_ITEMS: Array<{ code: Language; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'ja', label: 'JA' },
  { code: 'fr', label: 'FR' },
];

export function HeaderBar({
  activeLanguage,
  dueCounts,
  isDark,
  isLockModeActive,
  onSelectLanguage,
  onToggleTheme,
  onOpenLockScreen,
}: HeaderBarProps) {
  return (
    <header className="shrink-0 bg-[#F2F2F7]/90 dark:bg-black/90 backdrop-blur-md border-b border-black/8 dark:border-white/10 pt-[calc(env(safe-area-inset-top)+var(--header-top-extra,0px))]">
      <div className="h-[var(--header-h)] px-[var(--app-px)] flex items-center justify-between gap-2">
        {/* iOS Segmented Control: EN / JA / FR */}
        <div
          role="tablist"
          aria-label="學習語言切換"
          className="flex-1 max-w-[238px] grid grid-cols-3 p-0.5 rounded-xl bg-black/7 dark:bg-white/12"
        >
          {LANG_ITEMS.map(({ code, label }) => {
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
                <span>{label}</span>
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

        {/* Right actions: Lock Screen Tool & Light/Dark Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenLockScreen}
            aria-label="鎖定螢幕工具"
            title="鎖定螢幕工具"
            className={`relative h-[36px] px-2.5 rounded-xl flex items-center gap-1 text-[12px] font-semibold transition-colors ${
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
            className="w-[36px] h-[36px] rounded-xl flex items-center justify-center bg-black/6 dark:bg-white/12 text-[#1C1C1E] dark:text-white"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
