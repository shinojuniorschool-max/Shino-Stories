import React from 'react';
import {
  BookOpen,
  Crown,
  Lock,
  Sparkles,
  Camera,
  ChevronRight,
  LogIn,
  RefreshCw,
} from 'lucide-react';
import type {
  CategoryFilter,
  CategoryItem,
  PassState,
  Story,
  StudentSession,
} from '../types/story';
import {
  canReadStory,
  filterStoriesByCategory,
  formatDateBR,
  hasFullLibraryAccess,
  isPassCurrentlyActive,
} from '../utils/accessRules';
import { StoryCoverArt } from './StoryCoverArt';

interface ShelfViewProps {
  stories: Story[];
  categories: CategoryItem[];
  selectedCategory: CategoryFilter;
  onSelectCategory: (cat: CategoryFilter) => void;
  passState: PassState;
  studentSession: StudentSession | null;
  loadError: string | null;
  onRetryLoad: () => void;
  onOpenStory: (story: Story) => void;
  onOpenPassTab: () => void;
  onOpenLogin: () => void;
}

export const ShelfView: React.FC<ShelfViewProps> = ({
  stories,
  categories,
  selectedCategory,
  onSelectCategory,
  passState,
  studentSession,
  loadError,
  onRetryLoad,
  onOpenStory,
  onOpenPassTab,
  onOpenLogin,
}) => {
  const passActive = isPassCurrentlyActive(passState);
  const fullAccess = hasFullLibraryAccess(passState, studentSession);
  const categoryFilters: CategoryFilter[] = [
    'Todas',
    ...categories.map((cat) => cat.name),
  ];
  const filteredStories = filterStoriesByCategory(stories, selectedCategory);
  const featuredStory =
    stories.find((s) => s.accessType === 'gratis') ?? stories[0] ?? null;

  return (
    <div className="w-full max-w-full min-w-0 box-border space-y-5 pb-8">
      {/* Status Bar: Modo Gratuito, Conta do Aluno ou Passe Ativo • 6 Meses */}
      <section
        aria-label="Status do acesso"
        className={`w-full max-w-full box-border rounded-2xl px-3.5 sm:px-4 py-3 border flex flex-wrap items-center justify-between gap-3 transition-colors ${
          fullAccess
            ? 'bg-white dark:bg-[#011536] border-[#FBD705] shadow-sm'
            : 'bg-white dark:bg-[#011536] border-[#C4DCF2] dark:border-[#005EB2]/50'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              fullAccess
                ? 'bg-[#FBD705] text-[#022359]'
                : 'bg-[#E7F1F9] dark:bg-[#022359] text-[#005EB2] dark:text-[#FBD705]'
            }`}
          >
            {fullAccess ? (
              <Crown className="w-5 h-5" />
            ) : (
              <BookOpen className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm sm:text-base text-[#022359] dark:text-[#E7F1F9] leading-tight">
              {studentSession?.hasPass
                ? `Passe Ativo • ${studentSession.name || 'Aluno Shino School'}`
                : passActive
                ? 'Passe Ativo • 6 Meses'
                : 'Modo Gratuito'}
            </p>
            <p className="text-xs font-semibold text-[#022359]/70 dark:text-[#E7F1F9]/75 mt-0.5 tabular-nums truncate">
              {studentSession?.hasPass
                ? `${studentSession.email} • Todas as histórias liberadas`
                : passActive
                ? `Válido até ${formatDateBR(passState.expiresAt)} • Todas as histórias liberadas`
                : 'Histórias grátis liberadas • Entre com seu e-mail ou ative o Passe'}
            </p>
          </div>
        </div>

        {!fullAccess && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenLogin}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/60 text-[#005EB2] dark:text-[#FBD705] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap hover:border-[#005EB2] dark:hover:border-[#FBD705] transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Entrar
            </button>
            <button
              type="button"
              onClick={onOpenPassTab}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#022359] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap transition-all shadow-xs"
            >
              Liberar Passe
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      {/* Featured Top Banner (only when at least 1 story exists in Supabase) */}
      {featuredStory && (
        <section
          aria-label="História em destaque"
          className="relative w-full max-w-full box-border overflow-hidden rounded-3xl bg-gradient-to-br from-[#005EB2] via-[#022359] to-[#011536] border border-[#005EB2]/60 text-white shadow-lg"
        >
          <div className="p-4 sm:p-5 lg:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 min-w-0">
            <div className="space-y-2.5 max-w-xl min-w-0 w-full">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FBD705]">
                <Sparkles className="w-4 h-4 shrink-0" />
                {featuredStory.accessType === 'gratis'
                  ? 'Nova História • Grátis'
                  : 'Destaque da Estante'}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-white [text-wrap:balance] break-words">
                {featuredStory.title}
              </h1>
              <p className="text-sm sm:text-base text-[#E7F1F9]/90 leading-relaxed">
                Abra agora este gibi educativo da Shino School e leia deslizando
                as páginas como um livrinho de verdade!
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenStory(featuredStory)}
                  className="min-h-[46px] px-5 sm:px-6 py-2.5 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#022359] font-display font-bold text-sm sm:text-base inline-flex items-center gap-2 shadow-md transition-all whitespace-nowrap"
                >
                  <BookOpen className="w-5 h-5" />
                  {featuredStory.accessType === 'gratis'
                    ? 'Ler Agora Grátis'
                    : 'Abrir História'}
                </button>
                <span className="text-xs font-semibold text-[#E7F1F9]/80">
                  {featuredStory.category} · {featuredStory.ageRange} ·{' '}
                  {featuredStory.pageCount}{' '}
                  {featuredStory.pageCount === 1 ? 'página' : 'páginas'}
                </span>
              </div>
            </div>

            {/* Cover Thumbnail Preview */}
            <button
              type="button"
              onClick={() => onOpenStory(featuredStory)}
              aria-label={`Abrir história em destaque ${featuredStory.title}`}
              className="hidden sm:block w-32 lg:w-36 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-[#FBD705] shadow-xl shrink-0 hover:scale-[1.03] transition-transform"
            >
              <StoryCoverArt story={featuredStory} />
            </button>
          </div>
        </section>
      )}

      {/* Interactive Category Filter Row (horizontal scroll isolated inside this container) */}
      {categories.length > 0 && (
        <section
          aria-label="Filtrar histórias por categoria"
          className="w-full max-w-full min-w-0 box-border overflow-hidden"
        >
          <div className="flex items-center gap-2 w-full max-w-full overflow-x-auto overscroll-x-contain no-scrollbar pb-1">
            {categoryFilters.map((category) => {
              const isActive = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => onSelectCategory(category)}
                  aria-pressed={isActive}
                  className={`min-h-[42px] px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap shrink-0 transition-all border ${
                    isActive
                      ? 'bg-[#005EB2] dark:bg-[#FBD705] text-white dark:text-[#022359] border-[#005EB2] dark:border-[#FBD705] shadow-sm'
                      : 'bg-white dark:bg-[#011536] text-[#022359] dark:text-[#E7F1F9] border-[#C4DCF2] dark:border-[#005EB2]/50 hover:border-[#005EB2] dark:hover:border-[#FBD705]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Bookshelf Grid (3:4 Vertical Covers) */}
      <section
        aria-label="Estante de gibis e historinhas"
        className="w-full max-w-full min-w-0 box-border"
      >
        <div className="flex items-baseline justify-between gap-2 mb-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#022359] dark:text-[#E7F1F9]">
            {selectedCategory === 'Todas'
              ? 'Estante Shino Stories'
              : selectedCategory}
          </h2>
          <span className="text-xs sm:text-sm font-bold text-[#022359]/65 dark:text-[#E7F1F9]/70 tabular-nums">
            {filteredStories.length}{' '}
            {filteredStories.length === 1 ? 'história' : 'histórias'}
          </span>
        </div>

        {loadError ? (
          <div className="rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/45 p-8 text-center space-y-3">
            <BookOpen className="w-10 h-10 mx-auto text-[#FC2E5E]" />
            <h3 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
              Não foi possível carregar a estante agora
            </h3>
            <p className="text-sm text-[#022359]/75 dark:text-[#E7F1F9]/75 max-w-md mx-auto">
              {loadError}
            </p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#005EB2] text-white font-bold text-sm inline-flex items-center gap-2 hover:bg-[#004c91] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Tentar Novamente
            </button>
          </div>
        ) : stories.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/45 p-8 sm:p-10 text-center space-y-3">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#E7F1F9] dark:bg-[#022359] text-[#005EB2] dark:text-[#FBD705] flex items-center justify-center">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="font-display text-xl font-bold text-[#022359] dark:text-[#E7F1F9]">
              A Estante Shino Stories está sendo preparada!
            </h3>
            <p className="text-sm text-[#022359]/75 dark:text-[#E7F1F9]/80 max-w-md mx-auto leading-relaxed">
              Ainda não há gibis publicados nesta biblioteca. Assim que a equipe
              da Shino School enviar as primeiras historinhas, elas aparecerão
              automaticamente por aqui!
            </p>
          </div>
        ) : filteredStories.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/40 p-8 text-center">
            <BookOpen className="w-10 h-10 mx-auto text-[#005EB2] dark:text-[#FBD705] opacity-75" />
            <h3 className="mt-3 font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
              Novas histórias chegando nesta categoria!
            </h3>
            <p className="mt-1 text-sm text-[#022359]/75 dark:text-[#E7F1F9]/75 max-w-sm mx-auto">
              Em breve novas aventuras educativas em {selectedCategory} estarão
              por aqui! Explore todas as histórias disponíveis na estante.
            </p>
            <button
              type="button"
              onClick={() => onSelectCategory('Todas')}
              className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-[#005EB2] text-white font-bold text-sm hover:bg-[#004c91] transition-colors"
            >
              Ver Todas as Histórias
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5 w-full max-w-full box-border">
            {filteredStories.map((story) => {
              const unlocked = canReadStory(
                story,
                passState,
                new Date(),
                studentSession
              );
              const isFree = story.accessType === 'gratis';

              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => onOpenStory(story)}
                  aria-label={`${story.title} — ${
                    isFree
                      ? 'Grátis'
                      : unlocked
                      ? 'Liberado com Passe Ativo'
                      : 'Exclusivo bloqueado'
                  }`}
                  className="group text-left flex flex-col rounded-2xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/45 overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-0.5 active:scale-[0.99] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBD705]"
                >
                  {/* 3:4 Vertical Cover */}
                  <div className="relative w-full aspect-[3/4] overflow-hidden bg-[#011536]">
                    <StoryCoverArt
                      story={story}
                      className="group-hover:scale-[1.03] transition-transform duration-300"
                    />

                    {/* Visual Access Seal */}
                    <div className="absolute top-2.5 left-2.5 z-10">
                      {isFree ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] text-white text-[11px] font-extrabold tracking-wide shadow-md">
                          GRÁTIS
                        </span>
                      ) : unlocked ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FBD705] text-[#022359] text-[11px] font-extrabold tracking-wide shadow-md">
                          <Crown className="w-3 h-3" />
                          LIBERADO
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FC2E5E] text-white text-[11px] font-extrabold tracking-wide shadow-md">
                          <Lock className="w-3 h-3" />
                          EXCLUSIVO
                        </span>
                      )}
                    </div>

                    {/* Subtle locked overlay icon when locked */}
                    {!unlocked && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#011536]/25 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <div className="w-11 h-11 rounded-full bg-[#011536]/85 border-2 border-[#FBD705] text-[#FBD705] flex items-center justify-center shadow-lg">
                          <Lock className="w-5 h-5" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Clean Card Metadata */}
                  <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between">
                    <h3 className="font-display font-bold text-sm sm:text-base leading-snug text-[#022359] dark:text-[#E7F1F9] line-clamp-2">
                      {story.title}
                    </h3>
                    <p className="mt-1.5 text-[11px] sm:text-xs font-semibold text-[#022359]/65 dark:text-[#E7F1F9]/70 truncate">
                      {story.category} · {story.ageRange}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Discreet Future Custom Comic Banner */}
      <section
        aria-label="Novidade em breve"
        className="rounded-2xl bg-white/85 dark:bg-[#011536]/90 border border-dashed border-[#005EB2]/50 dark:border-[#FBD705]/45 px-4 py-3.5 flex items-center gap-3"
      >
        <div className="w-10 h-10 rounded-xl bg-[#FC2E5E]/15 text-[#FC2E5E] flex items-center justify-center shrink-0">
          <Camera className="w-5 h-5" />
        </div>
        <p className="text-xs sm:text-sm font-bold text-[#022359]/85 dark:text-[#E7F1F9]/90 leading-snug">
          Em breve: peça um gibi personalizado com a foto do seu filho!
        </p>
      </section>
    </div>
  );
};
