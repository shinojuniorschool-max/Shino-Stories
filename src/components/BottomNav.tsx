import React from 'react';
import { BookOpen, Grid2X2, QrCode } from 'lucide-react';
import type { AppTab } from '../types/story';

export type PublicTab = Exclude<AppTab, 'admin'>;

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: PublicTab) => void;
}

const NAV_ITEMS: {
  id: PublicTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'estante', label: 'Estante', icon: BookOpen },
  { id: 'categorias', label: 'Categorias', icon: Grid2X2 },
  { id: 'passe', label: 'Passe Pix', icon: QrCode },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#011536]/95 backdrop-blur-md border-t border-[#C4DCF2] dark:border-[#005EB2]/50 pb-safe"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-3 h-[60px] px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl mx-1 my-1 transition-colors duration-150 whitespace-nowrap ${
                active
                  ? 'text-[#005EB2] dark:text-[#FBD705] bg-[#E7F1F9] dark:bg-[#022359]'
                  : 'text-[#022359]/65 dark:text-[#E7F1F9]/65 hover:text-[#022359] dark:hover:text-[#E7F1F9]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 w-6 h-0.5 rounded-full bg-[#005EB2] dark:bg-[#FBD705]"
                />
              )}
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-extrabold tracking-tight leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
