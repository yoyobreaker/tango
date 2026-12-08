import { BookOpen, ClipboardCheck, Layers, Settings } from 'lucide-react';
import type { AppTab } from '../types/vocab';

interface BottomNavProps {
  activeTab: AppTab;
  dueCount?: number;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: Array<{ id: AppTab; label: string; Icon: typeof Layers }> = [
  { id: 'quiz', label: '每日小考', Icon: ClipboardCheck },
  { id: 'study', label: '翻字卡', Icon: Layers },
  { id: 'library', label: '單字庫', Icon: BookOpen },
  { id: 'settings', label: '設定', Icon: Settings },
];

export function BottomNav({ activeTab, dueCount = 0, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="主導覽列"
      className="shrink-0 bg-white/90 dark:bg-[#1C1C1E]/92 backdrop-blur-md border-t border-black/10 dark:border-white/10 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="h-[var(--nav-h)] grid grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          const showDueBadge = id === 'quiz' && dueCount > 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-[#007AFF] dark:text-[#0A84FF]'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.8} />
                {showDueBadge && (
                  <span className="absolute -top-1 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF3B30] text-white text-[9.5px] font-bold flex items-center justify-center leading-none">
                    {dueCount > 99 ? '99+' : dueCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
