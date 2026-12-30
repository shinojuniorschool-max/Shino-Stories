import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Loader2, LogIn, Moon, Sun, UserCheck } from 'lucide-react';
import type {
  AgeRangeFilter,
  AppTab,
  CategoryFilter,
  CategoryItem,
  PassSettings,
  PassState,
  Story,
  StoryCategory,
  StudentAccess,
  StudentSession,
} from './types/story';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import {
  storageService,
  type StudentLoginResult,
  type UpdatePassSettingsInput,
  type UpdateStoryInput,
  type UploadStoryInput,
  type UploadVideoStoryInput,
} from './services/storageService';
import {
  canReadStory,
  createFreeModePass,
  isAdminUrlActive,
  renameCategoryOnStories,
} from './utils/accessRules';
import { DEFAULT_PASS_SETTINGS } from './utils/passSettings';
import {
  computeRenewedExpiresAtIso,
  isStudentPassValid,
} from './utils/studentPass';
import {
  DEFAULT_FOREGROUND_REFRESH_COOLDOWN_MS,
  shouldTriggerForegroundRefresh,
} from './utils/freshCatalog';
import {
  hasPdfMedia,
  hasVideoMedia,
  resolveStoryOpenMode,
} from './utils/youtubeHelpers';
import { BrandLogo } from './components/BrandLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { BottomNav, type PublicTab } from './components/BottomNav';
import { ShelfView } from './components/ShelfView';
import { CategoriesView } from './components/CategoriesView';
import { PassView } from './components/PassView';
import { AdminView } from './components/AdminView';
import { LockedStoryModal } from './components/LockedStoryModal';
import { AccountModal } from './components/AccountModal';
import { StoryFormatModal } from './components/StoryFormatModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
const StoryReader = lazy(() =>
  import('./components/StoryReader').then((m) => ({ default: m.StoryReader }))
);

function ShinoStoryAppShell() {
  const { isDark, toggleTheme } = useTheme();
  const isSupabaseReady = storageService.isConfigured();

  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    typeof window !== 'undefined' &&
    isAdminUrlActive(window.location.search, window.location.hash)
      ? 'admin'
      : 'estante'
  );
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>('Todas');
  const [selectedAgeRange, setSelectedAgeRange] =
    useState<AgeRangeFilter>('Todas idades');

  const [stories, setStories] = useState<Story[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [students, setStudents] = useState<StudentAccess[]>([]);
  const [passSettings, setPassSettings] = useState<PassSettings>(
    DEFAULT_PASS_SETTINGS
  );
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [isRefreshingCatalog, setIsRefreshingCatalog] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const lastRefreshAtRef = useRef<number>(0);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const [passState] = useState<PassState>(() => createFreeModePass());
  const [studentSession, setStudentSession] = useState<StudentSession | null>(
    () => storageService.loadStudentSession()
  );

  const [chooserStory, setChooserStory] = useState<Story | null>(null);
  const [activeViewer, setActiveViewer] = useState<{
    story: Story;
    mode: 'pdf' | 'video';
  } | null>(null);
  const [lockedModalStory, setLockedModalStory] = useState<Story | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const loadLibraryData = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (inFlightRefreshRef.current) {
        return inFlightRefreshRef.current;
      }

      const task = (async () => {
        if (silent) {
          setIsRefreshingCatalog(true);
        } else {
          setLoadingLibrary(true);
        }
        setLoadError(null);
        try {
          const [loadedStories, loadedCategories, loadedStudents, loadedSettings] =
            await Promise.all([
              storageService.loadStories(),
              storageService.loadCategories(),
              storageService.loadStudents(),
              storageService.loadSettings(),
            ]);
          setStories(loadedStories);
          setCategories(loadedCategories);
          setStudents(loadedStudents);
          setPassSettings(loadedSettings);
          lastRefreshAtRef.current = Date.now();
        } catch (err) {
          if (!silent) {
            setLoadError(
              err instanceof Error
                ? err.message
                : 'Erro ao conectar com a biblioteca Shino Stories.'
            );
          }
        } finally {
          if (silent) {
            setIsRefreshingCatalog(false);
          } else {
            setLoadingLibrary(false);
          }
          inFlightRefreshRef.current = null;
        }
      })();

      inFlightRefreshRef.current = task;
      return task;
    },
    []
  );

  const handleManualCatalogRefresh = useCallback(() => {
    void loadLibraryData({ silent: true });
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.update())
        .catch(() => undefined);
    }
  }, [loadLibraryData]);

  useEffect(() => {
    void loadLibraryData({ silent: false });
  }, [loadLibraryData]);

  // Automatically reload fresh stories & categories from Supabase whenever the app returns
  // to the foreground on iPad/iPhone PWA (visibilitychange / focus / bfcache pageshow)
  useEffect(() => {
    const refreshOnResume = () => {
      const hidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden';
      if (
        !shouldTriggerForegroundRefresh(
          lastRefreshAtRef.current,
          Date.now(),
          DEFAULT_FOREGROUND_REFRESH_COOLDOWN_MS,
          hidden
        )
      ) {
        return;
      }
      void loadLibraryData({ silent: true });
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker
          .getRegistration()
          .then((reg) => reg?.update())
          .catch(() => undefined);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshOnResume();
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        refreshOnResume();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', refreshOnResume);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', refreshOnResume);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [loadLibraryData]);

  // Silently re-verify saved student email session against Supabase "students" table
  useEffect(() => {
    const current = storageService.loadStudentSession();
    if (!current || !isSupabaseReady) return;
    let active = true;
    storageService.verifyStudentSession(current).then((refreshed) => {
      if (active) {
        setStudentSession(refreshed);
      }
    });
    return () => {
      active = false;
    };
  }, [isSupabaseReady]);

  // Listen for secret #admin or ?admin=1 URL changes
  useEffect(() => {
    const syncAdminRoute = () => {
      if (isAdminUrlActive(window.location.search, window.location.hash)) {
        setActiveTab('admin');
      } else {
        setActiveTab((prev) => (prev === 'admin' ? 'estante' : prev));
      }
    };

    window.addEventListener('hashchange', syncAdminRoute);
    window.addEventListener('popstate', syncAdminRoute);
    return () => {
      window.removeEventListener('hashchange', syncAdminRoute);
      window.removeEventListener('popstate', syncAdminRoute);
    };
  }, []);

  const clearAdminUrlIfPresent = () => {
    if (
      typeof window === 'undefined' ||
      !isAdminUrlActive(window.location.search, window.location.hash)
    ) {
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('admin');
    if (url.hash.toLowerCase() === '#admin') {
      url.hash = '';
    }
    window.history.replaceState(
      null,
      '',
      `${url.pathname}${url.search}${url.hash}`
    );
  };

  const handleSelectPublicTab = (tab: PublicTab) => {
    clearAdminUrlIfPresent();
    setActiveTab(tab);
  };

  const openStoryByFormat = useCallback((story: Story) => {
    const openMode = resolveStoryOpenMode(story);
    if (openMode === 'choose') {
      setActiveViewer(null);
      setChooserStory(story);
    } else {
      setChooserStory(null);
      setActiveViewer({ story, mode: openMode });
    }
  }, []);

  const handleOpenStory = (story: Story) => {
    if (canReadStory(story, passState, new Date(), studentSession)) {
      openStoryByFormat(story);
    } else {
      setLockedModalStory(story);
    }
  };

  const handleLoginByEmail = async (
    email: string
  ): Promise<StudentLoginResult> => {
    const result = await storageService.loginStudentByEmail(email);
    if (result.status === 'ok') {
      setStudentSession(result.session);
    }
    return result;
  };

  const handleLogoutStudent = () => {
    storageService.clearStudentSession();
    setStudentSession(null);
  };

  const handleChooseCategoryFromTab = (category: StoryCategory) => {
    setSelectedCategory(category);
    setActiveTab('estante');
  };

  // Admin: Stories CRUD (Supabase "stories" + Storage bucket "comics")
  const handleUploadPdfStory = async (input: UploadStoryInput) => {
    const created = await storageService.uploadPdfStory(input);
    setStories((prev) => [...prev, created]);
  };

  const handleUploadVideoStory = async (input: UploadVideoStoryInput) => {
    const created = await storageService.uploadVideoStory(input);
    setStories((prev) => [...prev, created]);
  };

  const handleUpdateStory = async (story: Story, input: UpdateStoryInput) => {
    const updated = await storageService.updateStory(story, input);
    setStories((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setChooserStory((prev) => (prev && prev.id === updated.id ? updated : prev));
    setActiveViewer((prev) => {
      if (!prev || prev.story.id !== updated.id) return prev;
      if (prev.mode === 'video' && !hasVideoMedia(updated) && hasPdfMedia(updated)) {
        return { story: updated, mode: 'pdf' };
      }
      if (prev.mode === 'pdf' && !hasPdfMedia(updated) && hasVideoMedia(updated)) {
        return { story: updated, mode: 'video' };
      }
      return { ...prev, story: updated };
    });
  };

  const handleToggleStoryAccess = async (storyId: string) => {
    const target = stories.find((s) => s.id === storyId);
    if (!target) return;
    const updated = await storageService.updateStoryAccess(
      storyId,
      !target.isFree
    );
    setStories((prev) => prev.map((s) => (s.id === storyId ? updated : s)));
  };

  const handleDeleteStory = async (story: Story) => {
    await storageService.deleteStory(story);
    setStories((prev) => prev.filter((s) => s.id !== story.id));
  };

  // Admin: Categories CRUD (Supabase "categories")
  const handleAddCategory = async (name: string) => {
    const created = await storageService.addCategory(name);
    setCategories((prev) => [...prev, created]);
  };

  const handleRenameCategory = async (categoryId: string, newName: string) => {
    const result = await storageService.renameCategory(categoryId, newName);
    if (!result) return;
    const { updatedCategory, oldName } = result;
    setCategories((prev) =>
      prev.map((cat) => (cat.id === categoryId ? updatedCategory : cat))
    );
    setStories((prev) =>
      renameCategoryOnStories(prev, oldName, updatedCategory.name)
    );
    setSelectedCategory((prev) =>
      prev === oldName ? updatedCategory.name : prev
    );
  };

  const handleDeleteCategory = async (categoryId: string) => {
    const target = categories.find((c) => c.id === categoryId);
    await storageService.deleteCategory(categoryId);
    setCategories((prev) => prev.filter((c) => c.id !== categoryId));
    if (target) {
      setSelectedCategory((prev) => (prev === target.name ? 'Todas' : prev));
    }
  };

  // Admin: Students CRUD (Supabase "students")
  const syncStudentSessionFromRecord = (updated: StudentAccess) => {
    if (
      !studentSession ||
      studentSession.email.toLowerCase() !== updated.email.toLowerCase()
    ) {
      return;
    }
    const nextSession: StudentSession = {
      ...studentSession,
      name: updated.name,
      hasPass: updated.hasPass,
      expiresAt: updated.expiresAt,
    };
    if (!isStudentPassValid(nextSession)) {
      handleLogoutStudent();
    } else {
      storageService.saveStudentSession(nextSession);
      setStudentSession(nextSession);
    }
  };

  const handleAddStudent = async (
    email: string,
    name: string,
    hasPass: boolean,
    expiresAt: string | null
  ) => {
    const created = await storageService.addStudent(
      email,
      name,
      hasPass,
      expiresAt
    );
    setStudents((prev) => [created, ...prev]);
  };

  const handleToggleStudentPass = async (studentId: string) => {
    const target = students.find((st) => st.id === studentId);
    if (!target) return;
    const updated = await storageService.updateStudentPass(
      studentId,
      !target.hasPass
    );
    setStudents((prev) =>
      prev.map((st) => (st.id === studentId ? updated : st))
    );
    syncStudentSessionFromRecord(updated);
  };

  const handleUpdateStudentExpiresAt = async (
    studentId: string,
    expiresAt: string | null
  ) => {
    const updated = await storageService.updateStudentExpiresAt(
      studentId,
      expiresAt
    );
    setStudents((prev) =>
      prev.map((st) => (st.id === studentId ? updated : st))
    );
    syncStudentSessionFromRecord(updated);
  };

  const handleRenewStudent = async (student: StudentAccess) => {
    const newExpiresAt = computeRenewedExpiresAtIso(
      student.expiresAt,
      passSettings.durationMonths
    );
    const updated = await storageService.renewStudentPass(
      student.id,
      newExpiresAt
    );
    setStudents((prev) =>
      prev.map((st) => (st.id === student.id ? updated : st))
    );
    syncStudentSessionFromRecord(updated);
  };

  const handleDeleteStudent = async (studentId: string) => {
    const target = students.find((st) => st.id === studentId);
    await storageService.deleteStudent(studentId);
    setStudents((prev) => prev.filter((st) => st.id !== studentId));
    if (
      target &&
      studentSession &&
      studentSession.email.toLowerCase() === target.email.toLowerCase()
    ) {
      handleLogoutStudent();
    }
  };

  // Admin: Pass Settings CRUD (Supabase "settings" row id = 1)
  const handleSavePassSettings = async (input: UpdatePassSettingsInput) => {
    const saved = await storageService.saveSettings(input);
    setPassSettings(saved);
  };

  return (
    <div className="min-h-screen-safe w-full max-w-full overflow-x-hidden box-border flex flex-col bg-[#E7F1F9] dark:bg-[linear-gradient(180deg,#0B1A33_0%,#08142B_340px,#08142B_100%)] text-[#022359] dark:text-[#F1F5F9] transition-colors duration-200">
      {/* Compact Sticky Mobile-First Top App Bar with iOS/iPadOS Safe-Area Top Margin */}
      <header
        data-testid="app-header"
        className="sticky top-0 z-30 pt-safe w-full max-w-full overflow-x-hidden bg-white/95 dark:bg-[#071124]/90 backdrop-blur-md border-b border-[#C4DCF2] dark:border-white/[0.08]"
      >
        <div className="w-full max-w-6xl mx-auto h-[58px] px-2.5 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-3 box-border">
          <button
            type="button"
            onClick={() => {
              handleSelectPublicTab('estante');
              setSelectedCategory('Todas');
              setSelectedAgeRange('Todas idades');
            }}
            aria-label="Shino Stories — voltar para o início da Estante"
            className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBD705] rounded-xl min-w-0 shrink"
          >
            <BrandLogo />
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />

            {/* Top Bar Login / My Account Button (compact on mobile <640px, full label on desktop) */}
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              aria-label={
                studentSession
                  ? `Minha Conta (${studentSession.name || studentSession.email})`
                  : 'Entrar com e-mail de aluno'
              }
              title={studentSession ? 'Minha Conta' : 'Entrar'}
              className={`min-h-[38px] min-w-[38px] sm:min-h-[42px] px-2 sm:px-3.5 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap active:scale-95 transition-all shrink-0 ${
                studentSession
                  ? 'bg-[#FBD705] text-[#08142B] shadow-xs hover:bg-[#ffe135]'
                  : 'bg-[#005EB2] dark:bg-[#1D6FD6] text-white hover:bg-[#004c91] dark:hover:bg-[#257BE6] shadow-xs'
              }`}
            >
              {studentSession ? (
                <>
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span className="hidden min-[360px]:inline sm:hidden">
                    Conta
                  </span>
                  <span className="hidden sm:inline">Minha Conta</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span className="hidden min-[360px]:inline">Entrar</span>
                </>
              )}
            </button>

            {/* Prominent Easy-to-Tap Sun/Moon Dark & Light Mode Button */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isDark
                  ? 'Mudar para Modo Claro (Light)'
                  : 'Mudar para Modo Escuro (Dark)'
              }
              title={
                isDark ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'
              }
              className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] px-2 sm:px-3 rounded-xl bg-[#E7F1F9] dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] text-[#022359] dark:text-[#FBD705] inline-flex items-center justify-center gap-1.5 font-bold text-xs hover:border-[#005EB2] dark:hover:border-[#3B598A] active:scale-95 transition-all shrink-0"
            >
              {isDark ? (
                <>
                  <Sun className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="hidden md:inline">Claro</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 sm:w-5 sm:h-5 text-[#005EB2]" />
                  <span className="hidden md:inline text-[#022359]">
                    Escuro
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto overflow-x-hidden box-border px-3 sm:px-6 pt-5 pb-24">
        {loadingLibrary ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pt-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="aspect-[3/4] rounded-2xl bg-white/60 dark:bg-[#112240] animate-pulse border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)]"
              />
            ))}
          </div>
        ) : (
          <>
            {activeTab === 'estante' && (
              <ShelfView
                stories={stories}
                categories={categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                selectedAgeRange={selectedAgeRange}
                onSelectAgeRange={setSelectedAgeRange}
                passState={passState}
                studentSession={studentSession}
                loadError={loadError}
                isRefreshingCatalog={isRefreshingCatalog}
                onRetryLoad={() => {
                  void loadLibraryData({ silent: false });
                }}
                onRefreshCatalog={handleManualCatalogRefresh}
                onOpenStory={handleOpenStory}
                onOpenPassTab={() => setActiveTab('passe')}
                onOpenLogin={() => setAccountModalOpen(true)}
              />
            )}

            {activeTab === 'categorias' && (
              <CategoriesView
                stories={stories}
                categories={categories}
                isRefreshingCatalog={isRefreshingCatalog}
                onRefreshCatalog={handleManualCatalogRefresh}
                onChooseCategory={handleChooseCategoryFromTab}
              />
            )}

            {activeTab === 'passe' && (
              <PassView
                studentSession={studentSession}
                passSettings={passSettings}
                onOpenLogin={() => setAccountModalOpen(true)}
                onGoToShelf={() => setActiveTab('estante')}
              />
            )}

            {activeTab === 'admin' && (
              <AdminView
                isSupabaseReady={isSupabaseReady}
                stories={stories}
                categories={categories}
                students={students}
                passSettings={passSettings}
                onUploadPdfStory={handleUploadPdfStory}
                onUploadVideoStory={handleUploadVideoStory}
                onUpdateStory={handleUpdateStory}
                onToggleStoryAccess={handleToggleStoryAccess}
                onDeleteStory={handleDeleteStory}
                onPreviewStory={openStoryByFormat}
                onAddCategory={handleAddCategory}
                onRenameCategory={handleRenameCategory}
                onDeleteCategory={handleDeleteCategory}
                onAddStudent={handleAddStudent}
                onToggleStudentPass={handleToggleStudentPass}
                onUpdateStudentExpiresAt={handleUpdateStudentExpiresAt}
                onRenewStudent={handleRenewStudent}
                onDeleteStudent={handleDeleteStudent}
                onSavePassSettings={handleSavePassSettings}
                onExitAdmin={() => handleSelectPublicTab('estante')}
              />
            )}
          </>
        )}
      </main>

      {/* 3-Tab Bottom Navigation Bar (Estante, Categorias, Passe Pix) */}
      <BottomNav activeTab={activeTab} onSelectTab={handleSelectPublicTab} />

      {/* Student Email Login / My Account Modal */}
      <AccountModal
        isOpen={accountModalOpen}
        studentSession={studentSession}
        onClose={() => setAccountModalOpen(false)}
        onLoginByEmail={handleLoginByEmail}
        onLogout={handleLogoutStudent}
        onGoToPass={() => {
          handleSelectPublicTab('passe');
        }}
      />

      {/* Locked Exclusive Story Modal (Email Login or Passe Pix) */}
      <LockedStoryModal
        story={lockedModalStory}
        passSettings={passSettings}
        onClose={() => setLockedModalStory(null)}
        onOpenLogin={() => {
          setLockedModalStory(null);
          setAccountModalOpen(true);
        }}
        onGoToPass={() => {
          setLockedModalStory(null);
          handleSelectPublicTab('passe');
        }}
      />

      {/* Format Chooser Modal when a story has BOTH PDF and YouTube Video */}
      <StoryFormatModal
        story={chooserStory}
        onClose={() => setChooserStory(null)}
        onChoosePdf={(selectedStory) => {
          setChooserStory(null);
          setActiveViewer({ story: selectedStory, mode: 'pdf' });
        }}
        onChooseVideo={(selectedStory) => {
          setChooserStory(null);
          setActiveViewer({ story: selectedStory, mode: 'video' });
        }}
      />

      {/* Fullscreen Video Player (YouTube Unlisted) or PDF Storybook Reader with 1-tap cross-switching */}
      {activeViewer &&
        (activeViewer.mode === 'video' ? (
          <VideoPlayerModal
            story={activeViewer.story}
            onClose={() => setActiveViewer(null)}
            onSwitchToPdf={
              hasPdfMedia(activeViewer.story)
                ? () =>
                    setActiveViewer({ story: activeViewer.story, mode: 'pdf' })
                : undefined
            }
          />
        ) : (
          <Suspense
            fallback={
              <div className="fixed inset-0 z-50 pt-safe pb-safe min-h-screen-safe flex flex-col items-center justify-center gap-3 bg-[#E7F1F9] dark:bg-[#08142B] text-[#022359] dark:text-[#F1F5F9]">
                <Loader2 className="w-9 h-9 animate-spin text-[#1D6FD6] dark:text-[#FBD705]" />
                <p className="font-display font-bold text-base">
                  Abrindo leitor de gibi...
                </p>
              </div>
            }
          >
            <StoryReader
              story={activeViewer.story}
              onClose={() => setActiveViewer(null)}
              onSwitchToVideo={
                hasVideoMedia(activeViewer.story)
                  ? () =>
                      setActiveViewer({
                        story: activeViewer.story,
                        mode: 'video',
                      })
                  : undefined
              }
            />
          </Suspense>
        ))}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ShinoStoryAppShell />
    </ThemeProvider>
  );
}
