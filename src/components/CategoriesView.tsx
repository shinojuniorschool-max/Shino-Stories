import React from 'react';
import {
  BookHeart,
  Globe2,
  Calculator,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import type { Story, StoryCategory } from '../types/story';
import {
  STORY_CATEGORIES,
  countStoriesByCategory,
} from '../utils/accessRules';

interface CategoriesViewProps {
  stories: Story[];
  onChooseCategory: (category: StoryCategory) => void;
}

const CATEGORY_META: Record<
  StoryCategory,
  {
    description: string;
    accentBg: string;
    accentText: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  'Gibis da Luísa': {
    description:
      'Aventuras divertidas de amizade, família, imaginação e descobertas do dia a dia.',
    accentBg: 'bg-[#FC2E5E]/15 dark:bg-[#FC2E5E]/25',
    accentText: 'text-[#FC2E5E]',
    icon: Sparkles,
  },
  Inglês: {
    description:
      'Primeiras palavras e expressões em inglês aprendidas brincando no método Shino School.',
    accentBg: 'bg-[#005EB2]/15 dark:bg-[#005EB2]/35',
    accentText: 'text-[#005EB2] dark:text-[#66B6FF]',
    icon: Globe2,
  },
  Bíblicas: {
    description:
      'Histórias cheias de amor, coragem, bondade e valores para toda a família ler junta.',
    accentBg: 'bg-[#FBD705]/25 dark:bg-[#FBD705]/20',
    accentText: 'text-[#9A7B00] dark:text-[#FBD705]',
    icon: BookHeart,
  },
  Matemática: {
    description:
      'Desafios lúdicos com números, formas e raciocínio lógico para crianças de 5 a 10 anos.',
    accentBg: 'bg-[#16A34A]/15 dark:bg-[#16A34A]/25',
    accentText: 'text-[#15803D] dark:text-[#4ADE80]',
    icon: Calculator,
  },
};

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  stories,
  onChooseCategory,
}) => {
  const counts = countStoriesByCategory(stories);

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#022359] dark:text-[#E7F1F9]">
          Categorias
        </h1>
        <p className="mt-1 text-sm text-[#022359]/75 dark:text-[#E7F1F9]/80">
          Escolha um tema educativo para explorar os gibis da Shino School.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {STORY_CATEGORIES.map((category) => {
          const meta = CATEGORY_META[category];
          const Icon = meta.icon;
          const count = counts[category] ?? 0;

          return (
            <button
              key={category}
              type="button"
              onClick={() => onChooseCategory(category)}
              className="group text-left rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/50 p-5 flex items-center gap-4 shadow-sm hover:shadow-md hover:border-[#005EB2] dark:hover:border-[#FBD705] active:scale-[0.99] transition-all"
            >
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${meta.accentBg} ${meta.accentText}`}
              >
                <Icon className="w-7 h-7" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9] truncate">
                    {category}
                  </h2>
                  <ChevronRight className="w-5 h-5 text-[#022359]/45 dark:text-[#E7F1F9]/50 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </div>
                <p className="mt-1 text-xs sm:text-sm text-[#022359]/75 dark:text-[#E7F1F9]/75 leading-snug">
                  {meta.description}
                </p>
                <p className="mt-2 text-xs font-extrabold text-[#005EB2] dark:text-[#FBD705] tabular-nums">
                  {count} {count === 1 ? 'história disponível' : 'histórias disponíveis'}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
