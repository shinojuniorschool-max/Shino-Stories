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
  Play,
} from 'lucide-react';
import type {
  AgeRangeFilter,
  CategoryFilter,
  CategoryItem,
  PassState,
  Story,
  StudentSession,
} from '../types/story';
import {
  AGE_RANGE_FILTERS,
  canReadStory,
  filterStories,
  hasFullLibraryAccess,
  selectFeaturedStory,
} from '../utils/accessRules';
import { formatExpiresAtBR, isStudentPassValid } from '../utils/studentPass';
import {
  hasBothMedia,
  hasVideoMedia,
  isVideoOnlyStory,
} from '../utils/youtubeHelpers';
import {
  LAUNCHES_CATEGORY_FILTER,
  filterLaunchStories,
  isStoryLaunch,
  selectFeaturedStoryWithLaunches,
} from '../utils/launchHelpers';
import { StoryCoverArt } from './StoryCoverArt';

interface ShelfViewProps {
  stories: Story[];
  categories: CategoryItem[];
  selectedCategory: CategoryFilter;
  onSelectCategory: (cat: CategoryFilter) => void;
  selectedAgeRange: AgeRangeFilter;
  onSelectAgeRange: (age: AgeRangeFilter) => void;
  passState: PassState;
  studentSession: StudentSession | null;
  loadError: string | null;
  isRefreshingCatalog?: boolean;
  onRetryLoad: () => void;
  onRefreshCatalog?: () => void;
  onOpenStory: (story: Story) => void;
  onOpenPassTab: () => void;
  onOpenLogin: () => void;
}

export const ShelfView: React.FC<ShelfViewProps> = ({
  stories,
  categories,
  selectedCategory,
  onSelectCategory,
  selectedAgeRange,
  onSelectAgeRange,
  passState,
  studentSession,
  loadError,
  isRefreshingCatalog = false,
  onRetryLoad,
  onRefreshCatalog,
  onOpenStory,
  onOpenPassTab,
  onOpenLogin,
}) => {
  const validStudentPass = isStudentPassValid(studentSession);
  const fullAccess = hasFullLibraryAccess(passState, studentSession);
  const validUntilBR = validStudentPass
    ? formatExpiresAtBR(studentSession?.expiresAt)
    : null;
  const now = new Date();
  const allLaunchStories = filterLaunchStories(stories, 'Todas idades', now);
  const hasLaunches = allLaunchStories.length > 0;
  const effectiveCategory: CategoryFilter =
    selectedCategory === LAUNCHES_CATEGORY_FILTER && !hasLaunches
      ? 'Todas'
      : selectedCategory;

  const categoryFilters: CategoryFilter[] = [
    'Todas',
    ...(hasLaunches ? [LAUNCHES_CATEGORY_FILTER] : []),
    ...categories.map((cat) => cat.name),
  ];

  const filteredStories =
    effectiveCategory === LAUNCHES_CATEGORY_FILTER
      ? filterLaunchStories(stories, selectedAgeRange, now)
      : filterStories(stories, {
          category: effectiveCategory,
          ageRange: selectedAgeRange,
        });

  const { story: featuredStory, isLaunchFeatured } =
    selectFeaturedStoryWithLaunches(stories, selectFeaturedStory, now);

  return (
    <div className="w-full max-w-full min-w-0 box-border space-y-5 pb-8">
      {/* Status Bar: Modo Gratuito ou Passe Ativo do Aluno */}
      <section
        aria-label="Status do acesso"
        className={`w-full max-w-full box-border rounded-2xl px-3.5 sm:px-4 py-3 border flex flex-wrap items-center justify-between gap-3 transition-colors ${
          fullAccess
            ? 'bg-white dark:bg-[#112240] border-[#FBD705]/70 dark:border-[#FBD705]/45 shadow-sm'
            : 'bg-white dark:bg-[#112240] border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              fullAccess
                ? 'bg-[#FBD705] text-[#08142B]'
                : 'bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#005EB2] dark:text-[#FBD705] dark:border dark:border-[rgba(148,163,184,0.14)]'
            }`}
          >
            {fullAccess ? (
              <Crown className="w-5 h-5" />
            ) : (
              <BookOpen className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm sm:text-base text-[#022359] dark:text-[#F1F5F9] leading-tight">
              {validStudentPass && studentSession
                ? `Passe Ativo • ${studentSession.name || 'Aluno Shino School'}`
                : 'Modo Gratuito'}
            </p>
            <p className="text-xs font-semibold text-[#022359]/70 dark:text-[#94A3B8] mt-0.5 tabular-nums truncate">
              {validStudentPass && studentSession
                ? validUntilBR
                  ? `Válido até ${validUntilBR} • Todas as histórias liberadas`
                  : `${studentSession.email} • Todas as histórias liberadas`
                : 'Histórias grátis liberadas • Entre com seu e-mail ou ative o Passe'}
            </p>
          </div>
        </div>

        {!fullAccess && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenLogin}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] text-[#005EB2] dark:text-[#E2E8F0] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap hover:border-[#005EB2] dark:hover:border-[#3B598A] dark:hover:text-white transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Entrar
            </button>
            <button
              type="button"
              onClick={onOpenPassTab}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap transition-all shadow-xs"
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
          className="relative w-full max-w-full box-border overflow-hidden rounded-3xl bg-gradient-to-br from-[#005EB2] via-[#0B2A5B] to-[#08142B] dark:from-[#162C52] dark:via-[#112240] dark:to-[#0B1A33] border border-[#005EB2]/40 dark:border-[rgba(148,163,184,0.16)] text-white shadow-lg"
        >
          <div className="p-4 sm:p-5 lg:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 min-w-0">
            <div className="space-y-2.5 max-w-xl min-w-0 w-full">
              {isLaunchFeatured ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="hero-launch-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FBD705] text-[#08142B] text-[11px] font-extrabold uppercase tracking-wider shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    LANÇAMENTO
                  </span>
                  {featuredStory.accessType === 'gratis' && (
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#FBD705]">
                      • Grátis
                    </span>
                  )}
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FBD705]">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  {featuredStory.accessType === 'gratis'
                    ? 'Nova História • Grátis'
                    : 'Destaque da Estante'}
                </div>
              )}
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-white [text-wrap:balance] break-words">
                {featuredStory.title}
              </h1>
              <p className="text-sm sm:text-base text-[#E2E8F0]/90 dark:text-[#94A3B8] leading-relaxed">
                {isVideoOnlyStory(featuredStory)
                  ? 'Assista agora a esta história em vídeo educativa da Shino School em tela cheia!'
                  : hasBothMedia(featuredStory)
                  ? 'Leia este gibi educativo deslizando as páginas ou assista ao vídeo da história da Shino School!'
                  : 'Abra agora este gibi educativo da Shino School e leia deslizando as páginas como um livrinho de verdade!'}
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenStory(featuredStory)}
                  className="min-h-[46px] px-5 sm:px-6 py-2.5 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-sm sm:text-base inline-flex items-center gap-2 shadow-md transition-all whitespace-nowrap"
                >
                  {isVideoOnlyStory(featuredStory) ? (
                    <>
                      <Play className="w-5 h-5 fill-current" />
                      {featuredStory.accessType === 'gratis'
                        ? 'Assistir Agora Grátis'
                        : 'Assistir Vídeo'}
                    </>
                  ) : (
                    <>
                      <BookOpen className="w-5 h-5" />
                      {featuredStory.accessType === 'gratis'
                        ? 'Ler Agora Grátis'
                        : 'Abrir História'}
                    </>
                  )}
                </button>
                <span className="text-xs font-semibold text-[#E2E8F0]/80 dark:text-[#94A3B8]">
                  {featuredStory.category} · {featuredStory.ageRange} ·{' '}
                  {isVideoOnlyStory(featuredStory)
                    ? 'Vídeo'
                    : `${featuredStory.pageCount} ${
                        featuredStory.pageCount === 1 ? 'página' : 'páginas'
                      }${hasBothMedia(featuredStory) ? ' · Vídeo' : ''}`}
                </span>
              </div>
            </div>

            {/* Cover Thumbnail Preview */}
            <button
              type="button"
              onClick={() => onOpenStory(featuredStory)}
              aria-label={`Abrir história em destaque ${featuredStory.title}`}
              className="hidden sm:block w-32 lg:w-36 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-[#FBD705]/90 shadow-xl shrink-0 hover:scale-[1.03] transition-transform"
            >
              <StoryCoverArt story={featuredStory} />
            </button>
          </div>
        </section>
      )}

      {/* Interactive Category & Age-Range Filters (multi-line wrap, 100% visible) */}
      <div className="w-full max-w-full min-w-0 box-border space-y-2.5">
        {(categories.length > 0 || hasLaunches) && (
          <section
            aria-label="Filtrar histórias por categoria"
            className="w-full max-w-full min-w-0 box-border"
          >
            <div
              data-testid="shelf-category-filters"
              role="group"
              aria-label="Categorias"
              className="flex flex-wrap gap-2 items-center w-full"
            >
              {categoryFilters.map((category) => {
                const isLaunchesPill = category === LAUNCHES_CATEGORY_FILTER;
                const isActive = effectiveCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    data-testid={
                      isLaunchesPill ? 'shelf-filter-launches' : undefined
                    }
                    onClick={() => onSelectCategory(category)}
                    aria-pressed={isActive}
                    className={`max-w-full min-h-[34px] sm:min-h-[40px] px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full text-xs sm:text-sm font-bold leading-tight transition-all border inline-flex items-center gap-1.5 ${
                      isLaunchesPill
                        ? isActive
                          ? 'bg-[#FBD705] text-[#08142B] border-[#D97706] shadow-sm'
                          : 'bg-[#FFFBEB] dark:bg-[#1A2942] text-[#92400E] dark:text-[#FBD705] border-[#FBD705]/70 dark:border-[#FBD705]/45 hover:border-[#D97706] dark:hover:border-[#FBD705]'
                        : isActive
                        ? 'bg-[#005EB2] dark:bg-[#0A66C2] text-white border-[#005EB2] dark:border-[#3888E0] shadow-sm'
                        : 'bg-white dark:bg-[#112240] text-[#022359] dark:text-[#E2E8F0] border-[#C4DCF2] dark:border-[#243B61] hover:border-[#005EB2] dark:hover:border-[#3B598A] dark:hover:text-white'
                    }`}
                  >
                    {isLaunchesPill && (
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {isLaunchesPill ? 'Lançamentos' : category}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Discreet Age-Range Filter Pills for Parents & Kids */}
        <section
          aria-label="Filtrar histórias por faixa etária"
          className="w-full max-w-full min-w-0 box-border"
        >
          <div
            data-testid="shelf-age-filters"
            role="group"
            aria-label="Faixa etária"
            className="flex flex-wrap gap-2 items-center w-full"
          >
            {AGE_RANGE_FILTERS.map((age) => {
              const isActive = selectedAgeRange === age;
              return (
                <button
                  key={age}
                  type="button"
                  onClick={() => onSelectAgeRange(age)}
                  aria-pressed={isActive}
                  data-testid={`shelf-age-filter-${age}`}
                  className={`max-w-full min-h-[32px] sm:min-h-[34px] px-3 py-1 rounded-full text-xs font-bold leading-tight border transition-all ${
                    isActive
                      ? 'bg-[#022359] dark:bg-[#FBD705] text-white dark:text-[#08142B] border-[#022359] dark:border-[#FBD705] shadow-xs'
                      : 'bg-white/85 dark:bg-[#112240]/85 text-[#022359]/80 dark:text-[#CBD5E1] border-[#C4DCF2] dark:border-[#243B61] hover:border-[#005EB2] dark:hover:border-[#FBD705]/70 dark:hover:text-white'
                  }`}
                >
                  {age}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bookshelf Grid (3:4 Vertical Covers) */}
      <section
        aria-label="Estante de gibis e historinhas"
        className="w-full max-w-full min-w-0 box-border"
      >
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#022359] dark:text-[#F1F5F9] truncate">
            {effectiveCategory === 'Todas'
              ? 'Estante Shino Stories'
              : effectiveCategory === LAUNCHES_CATEGORY_FILTER
              ? 'Lançamentos'
              : effectiveCategory}
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs sm:text-sm font-bold text-[#022359]/65 dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
              {filteredStories.length}{' '}
              {filteredStories.length === 1 ? 'história' : 'histórias'}
            </span>
            {onRefreshCatalog && (
              <button
                type="button"
                onClick={onRefreshCatalog}
                disabled={isRefreshingCatalog}
                data-testid="shelf-refresh-catalog"
                aria-label="Atualizar catálogo"
                title="Atualizar catálogo"
                className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white/90 dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] text-[#005EB2] dark:text-[#E2E8F0] hover:border-[#005EB2] dark:hover:border-[#FBD705]/70 dark:hover:text-[#FBD705] active:scale-95 disabled:opacity-65 text-xs font-bold inline-flex items-center gap-1.5 transition-all shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isRefreshingCatalog ? 'animate-spin' : ''
                  }`}
                />
                <span className="hidden min-[380px]:inline">
                  {isRefreshingCatalog ? 'Atualizando...' : 'Atualizar'}
                </span>
              </button>
            )}
          </div>
        </div>

        {loadError ? (
          <div className="rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-8 text-center space-y-3">
            <BookOpen className="w-10 h-10 mx-auto text-[#FC2E5E]" />
            <h3 className="font-display text-lg font-bold text-[#022359] dark:text-[#F1F5F9]">
              Não foi possível carregar a estante agora
            </h3>
            <p className="text-sm text-[#022359]/75 dark:text-[#94A3B8] max-w-md mx-auto">
              {loadError}
            </p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#005EB2] dark:bg-[#1D6FD6] text-white font-bold text-sm inline-flex items-center gap-2 hover:bg-[#004c91] dark:hover:bg-[#257BE6] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Tentar Novamente
            </button>
          </div>
        ) : stories.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-8 sm:p-10 text-center space-y-3">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] dark:border dark:border-[rgba(148,163,184,0.14)] text-[#005EB2] dark:text-[#FBD705] flex items-center justify-center">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="font-display text-xl font-bold text-[#022359] dark:text-[#F1F5F9]">
              A Estante Shino Stories está sendo preparada!
            </h3>
            <p className="text-sm text-[#022359]/75 dark:text-[#94A3B8] max-w-md mx-auto leading-relaxed">
              Ainda não há gibis publicados nesta biblioteca. Assim que a equipe
              da Shino School enviar as primeiras historinhas, elas aparecerão
              automaticamente por aqui!
            </p>
          </div>
        ) : filteredStories.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-8 text-center">
            <BookOpen className="w-10 h-10 mx-auto text-[#005EB2] dark:text-[#FBD705] opacity-80" />
            <h3 className="mt-3 font-display text-lg font-bold text-[#022359] dark:text-[#F1F5F9]">
              Novas histórias chegando por aqui!
            </h3>
            <p className="mt-1 text-sm text-[#022359]/75 dark:text-[#94A3B8] max-w-sm mx-auto">
              Em breve novas aventuras educativas
              {effectiveCategory !== 'Todas'
                ? ` em ${
                    effectiveCategory === LAUNCHES_CATEGORY_FILTER
                      ? 'Lançamentos'
                      : effectiveCategory
                  }`
                : ''}
              {selectedAgeRange !== 'Todas idades'
                ? ` para ${selectedAgeRange}`
                : ''}{' '}
              estarão por aqui! Explore todas as histórias disponíveis na
              estante.
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectCategory('Todas');
                onSelectAgeRange('Todas idades');
              }}
              className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-[#005EB2] dark:bg-[#1D6FD6] text-white font-bold text-sm hover:bg-[#004c91] dark:hover:bg-[#257BE6] transition-colors"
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
                now,
                studentSession
              );
              const isFree = story.accessType === 'gratis';
              const isLaunch = isStoryLaunch(story, now);
              const hasVideo = hasVideoMedia(story);
              const hasBoth = hasBothMedia(story);

              return (
                <button
                  key={story.id}
                  type="button"
                  data-testid={`story-card-${story.id}`}
                  onClick={() => onOpenStory(story)}
                  aria-label={`${story.title}${
                    isLaunch ? ' (Novo lançamento)' : ''
                  }${
                    hasBoth ? ' (Gibi e Vídeo)' : hasVideo ? ' (Vídeo)' : ''
                  } — ${
                    isFree
                      ? 'Grátis'
                      : unlocked
                      ? 'Liberado com Passe Ativo'
                      : 'Exclusivo bloqueado'
                  }`}
                  className="group text-left flex flex-col rounded-2xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] overflow-hidden shadow-sm hover:shadow-xl hover:border-[#005EB2]/60 dark:hover:border-[#3B598A] hover:-translate-y-0.5 active:scale-[0.99] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBD705]"
                >
                  {/* 3:4 Vertical Cover */}
                  <div className="relative w-full aspect-[3/4] overflow-hidden bg-[#0B1A33]">
                    <StoryCoverArt
                      story={story}
                      className="group-hover:scale-[1.03] transition-transform duration-300"
                    />

                    {/* Visual Access Seal (top-left) */}
                    <div className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 z-10">
                      {isFree ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#16A34A] text-white text-[10px] sm:text-[11px] font-extrabold tracking-wide shadow-md">
                          GRÁTIS
                        </span>
                      ) : unlocked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#FBD705] text-[#08142B] text-[10px] sm:text-[11px] font-extrabold tracking-wide shadow-md">
                          <Crown className="w-3 h-3" />
                          LIBERADO
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#FC2E5E] text-white text-[10px] sm:text-[11px] font-extrabold tracking-wide shadow-md">
                          <Lock className="w-3 h-3" />
                          EXCLUSIVO
                        </span>
                      )}
                    </div>

                    {/* Launch / New Badge (top-right so it never collides with top-left access seal) */}
                    {isLaunch && (
                      <div className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 z-10">
                        <span
                          data-testid="story-launch-badge"
                          className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#FBD705] text-[#08142B] text-[10px] sm:text-[11px] font-extrabold tracking-wide shadow-md border border-[#08142B]/15"
                        >
                          <Sparkles className="w-3 h-3 shrink-0" />
                          NOVO
                        </span>
                      </div>
                    )}

                    {/* Discreet Video Badge (bottom-left so it never overlaps access seal) */}
                    {hasVideo && (
                      <div className="absolute bottom-2.5 left-2.5 z-10">
                        <span
                          data-testid="story-video-badge"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#08142B]/85 backdrop-blur-xs border border-white/20 text-white text-[11px] font-extrabold tracking-wide shadow-md"
                        >
                          <Play className="w-3 h-3 fill-[#FBD705] text-[#FBD705]" />
                          Vídeo
                        </span>
                      </div>
                    )}

                    {/* Subtle locked overlay icon when locked */}
                    {!unlocked && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#08142B]/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <div className="w-11 h-11 rounded-full bg-[#071124]/90 border-2 border-[#FBD705] text-[#FBD705] flex items-center justify-center shadow-lg">
                          <Lock className="w-5 h-5" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Clean Card Metadata */}
                  <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between">
                    <h3 className="font-display font-bold text-sm sm:text-base leading-snug text-[#022359] dark:text-[#F1F5F9] line-clamp-2">
                      {story.title}
                    </h3>
                    <p className="mt-1.5 text-[11px] sm:text-xs font-semibold text-[#022359]/65 dark:text-[#94A3B8] truncate">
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
        className="rounded-2xl bg-white/85 dark:bg-[#112240]/85 border border-dashed border-[#005EB2]/45 dark:border-[#243B61] px-4 py-3.5 flex items-center gap-3"
      >
        <div className="w-10 h-10 rounded-xl bg-[#FC2E5E]/15 text-[#FC2E5E] flex items-center justify-center shrink-0">
          <Camera className="w-5 h-5" />
        </div>
        <p className="text-xs sm:text-sm font-bold text-[#022359]/85 dark:text-[#E2E8F0] leading-snug">
          Em breve: peça um gibi personalizado com a foto do seu filho!
        </p>
      </section>
    </div>
  );
};
