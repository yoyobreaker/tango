import { BookOpen, ClipboardCheck, Layers, Settings } from 'lucide-react';
import type { AppTab } from '../types/vocab';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: Array<{ id: AppTab; label: string; Icon: typeof Layers }> = [
  { id: 'study', label: '背單字', Icon: Layers },
  { id: 'quiz', label: '小考區', Icon: ClipboardCheck },
  { id: 'library', label: '單字庫', Icon: BookOpen },
  { id: 'settings', label: '設定', Icon: Settings },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="主導覽列"
      className="shrink-0 bg-white/90 dark:bg-[#1C1C1E]/92 backdrop-blur-md border-t border-black/10 dark:border-white/10 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="h-[var(--nav-h)] grid grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-[#007AFF] dark:text-[#0A84FF]'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.8} />
              <span className="text-[11px] font-semibold leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
