import React from 'react';
import {
  BookHeart,
  BookOpen,
  Globe2,
  Calculator,
  Sparkles,
  ChevronRight,
  Star,
  Palette,
  Compass,
  Music,
} from 'lucide-react';
import type { CategoryItem, Story, StoryCategory } from '../types/story';
import { countStoriesByCategory } from '../utils/accessRules';

interface CategoriesViewProps {
  stories: Story[];
  categories: CategoryItem[];
  onChooseCategory: (category: StoryCategory) => void;
}

interface CategoryVisualStyle {
  defaultDescription: string;
  accentBg: string;
  accentText: string;
  icon: React.FC<{ className?: string }>;
}

const DEFAULT_CATEGORY_STYLES: Record<string, CategoryVisualStyle> = {
  'Gibis da Luísa': {
    defaultDescription:
      'Aventuras divertidas de amizade, família, imaginação e descobertas do dia a dia.',
    accentBg: 'bg-[#FC2E5E]/15 dark:bg-[#FC2E5E]/25',
    accentText: 'text-[#FC2E5E]',
    icon: Sparkles,
  },
  Inglês: {
    defaultDescription:
      'Primeiras palavras e expressões em inglês aprendidas brincando no método Shino School.',
    accentBg: 'bg-[#005EB2]/15 dark:bg-[#005EB2]/35',
    accentText: 'text-[#005EB2] dark:text-[#66B6FF]',
    icon: Globe2,
  },
  Bíblicas: {
    defaultDescription:
      'Histórias cheias de amor, coragem, bondade e valores para toda a família ler junta.',
    accentBg: 'bg-[#FBD705]/25 dark:bg-[#FBD705]/20',
    accentText: 'text-[#9A7B00] dark:text-[#FBD705]',
    icon: BookHeart,
  },
  Matemática: {
    defaultDescription:
      'Desafios lúdicos com números, formas e raciocínio lógico para crianças de 5 a 10 anos.',
    accentBg: 'bg-[#16A34A]/15 dark:bg-[#16A34A]/25',
    accentText: 'text-[#15803D] dark:text-[#4ADE80]',
    icon: Calculator,
  },
};

const CUSTOM_CATEGORY_PALETTE: CategoryVisualStyle[] = [
  {
    defaultDescription:
      'Histórias e gibis educativos selecionados pela equipe Shino School.',
    accentBg: 'bg-[#005EB2]/15 dark:bg-[#005EB2]/35',
    accentText: 'text-[#005EB2] dark:text-[#66B6FF]',
    icon: BookOpen,
  },
  {
    defaultDescription:
      'Histórias e gibis educativos selecionados pela equipe Shino School.',
    accentBg: 'bg-[#FBD705]/25 dark:bg-[#FBD705]/20',
    accentText: 'text-[#9A7B00] dark:text-[#FBD705]',
    icon: Star,
  },
  {
    defaultDescription:
      'Histórias e gibis educativos selecionados pela equipe Shino School.',
    accentBg: 'bg-[#FC2E5E]/15 dark:bg-[#FC2E5E]/25',
    accentText: 'text-[#FC2E5E]',
    icon: Palette,
  },
  {
    defaultDescription:
      'Histórias e gibis educativos selecionados pela equipe Shino School.',
    accentBg: 'bg-[#16A34A]/15 dark:bg-[#16A34A]/25',
    accentText: 'text-[#15803D] dark:text-[#4ADE80]',
    icon: Compass,
  },
  {
    defaultDescription:
      'Histórias e gibis educativos selecionados pela equipe Shino School.',
    accentBg: 'bg-[#C50606]/12 dark:bg-[#FC2E5E]/25',
    accentText: 'text-[#C50606] dark:text-[#FC2E5E]',
    icon: Music,
  },
];

function getVisualStyle(name: string, index: number): CategoryVisualStyle {
  return (
    DEFAULT_CATEGORY_STYLES[name] ??
    CUSTOM_CATEGORY_PALETTE[index % CUSTOM_CATEGORY_PALETTE.length]
  );
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  stories,
  categories,
  onChooseCategory,
}) => {
  const counts = countStoriesByCategory(
    stories,
    categories.map((cat) => cat.name)
  );

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#022359] dark:text-[#F1F5F9]">
          Categorias
        </h1>
        <p className="mt-1 text-sm text-[#022359]/75 dark:text-[#94A3B8]">
          Escolha um tema educativo para explorar os gibis da Shino School.
        </p>
      </div>

      {categories.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-8 text-center">
          <BookOpen className="w-10 h-10 mx-auto text-[#005EB2] dark:text-[#FBD705] opacity-80" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#022359] dark:text-[#F1F5F9]">
            Nenhuma categoria cadastrada
          </h2>
          <p className="mt-1 text-sm text-[#022359]/75 dark:text-[#94A3B8]">
            Adicione novas categorias pelo Painel Admin para organizar os gibis.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {categories.map((category, index) => {
            const style = getVisualStyle(category.name, index);
            const Icon = style.icon;
            const count = counts[category.name] ?? 0;

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => onChooseCategory(category.name)}
                className="group text-left rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-5 flex items-center gap-4 shadow-sm hover:shadow-lg hover:border-[#005EB2] dark:hover:border-[#3B598A] active:scale-[0.99] transition-all"
              >
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${style.accentBg} ${style.accentText}`}
                >
                  <Icon className="w-7 h-7" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#F1F5F9] truncate">
                      {category.name}
                    </h2>
                    <ChevronRight className="w-5 h-5 text-[#022359]/45 dark:text-[#94A3B8] group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-[#022359]/75 dark:text-[#94A3B8] leading-snug">
                    {category.description || style.defaultDescription}
                  </p>
                  <p className="mt-2 text-xs font-extrabold text-[#005EB2] dark:text-[#FBD705] tabular-nums">
                    {count}{' '}
                    {count === 1
                      ? 'história disponível'
                      : 'histórias disponíveis'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
