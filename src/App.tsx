import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type {
  AppTab,
  CategoryFilter,
  PassState,
  Story,
  StoryCategory,
  StudentAccess,
} from './types/story';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { storageRepository } from './services/storageRepository';
import {
  canReadStory,
  createActivatedPass,
  createFreeModePass,
  isAdminUrlActive,
} from './utils/accessRules';
import { BrandLogo } from './components/BrandLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { BottomNav, type PublicTab } from './components/BottomNav';
import { ShelfView } from './components/ShelfView';
import { CategoriesView } from './components/CategoriesView';
import { PassView } from './components/PassView';
import { AdminView } from './components/AdminView';
import { LockedStoryModal } from './components/LockedStoryModal';
import { StoryReader } from './components/StoryReader';

function ShinoStoryAppShell() {
  const { isDark, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    typeof window !== 'undefined' &&
    isAdminUrlActive(window.location.search, window.location.hash)
      ? 'admin'
      : 'estante'
  );
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>('Todas');

  const [stories, setStories] = useState<Story[]>([]);
  const [loadingStories, setLoadingStories] = useState(true);
  const [passState, setPassState] = useState<PassState>(() =>
    storageRepository.loadPassState()
  );
  const [students, setStudents] = useState<StudentAccess[]>(() =>
    storageRepository.loadStudents()
  );

  const [readingStory, setReadingStory] = useState<Story | null>(null);
  const [lockedModalStory, setLockedModalStory] = useState<Story | null>(null);

  useEffect(() => {
    let active = true;
    storageRepository.loadStories().then((loaded) => {
      if (active) {
        setStories(loaded);
        setLoadingStories(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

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
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  };

  const handleSelectPublicTab = (tab: PublicTab) => {
    clearAdminUrlIfPresent();
    setActiveTab(tab);
  };

  const handleOpenStory = (story: Story) => {
    if (canReadStory(story, passState)) {
      setReadingStory(story);
    } else {
      setLockedModalStory(story);
    }
  };

  const handleActivatePass = () => {
    const activated = createActivatedPass();
    setPassState(activated);
    storageRepository.savePassState(activated);
  };

  const handleResetToFreeMode = () => {
    const freePass = createFreeModePass();
    setPassState(freePass);
    storageRepository.savePassState(freePass);
  };

  const handleChooseCategoryFromTab = (category: StoryCategory) => {
    setSelectedCategory(category);
    setActiveTab('estante');
  };

  const handleAddPdfStory = async (story: Story, pdfBuffer: ArrayBuffer) => {
    await storageRepository.savePdfStory(story, pdfBuffer);
    setStories((prev) => [story, ...prev]);
  };

  const handleToggleStoryAccess = async (storyId: string) => {
    const target = stories.find((s) => s.id === storyId);
    if (!target) return;
    const updated: Story = {
      ...target,
      accessType: target.accessType === 'gratis' ? 'exclusivo' : 'gratis',
    };
    await storageRepository.updateStory(updated);
    setStories((prev) => prev.map((s) => (s.id === storyId ? updated : s)));
  };

  const handleDeleteStory = async (storyId: string) => {
    await storageRepository.deleteStory(storyId);
    setStories((prev) => prev.filter((s) => s.id !== storyId));
  };

  const handleAddStudent = (email: string, acessoAte: string) => {
    const newRecord: StudentAccess = {
      id: `student-${Date.now()}`,
      email,
      acesso_ate: acessoAte,
      ativo: true,
      createdAt: new Date().toISOString(),
    };
    setStudents((prev) => {
      const next = [newRecord, ...prev];
      storageRepository.saveStudents(next);
      return next;
    });
  };

  const handleToggleStudentActive = (studentId: string) => {
    setStudents((prev) => {
      const next = prev.map((st) =>
        st.id === studentId ? { ...st, ativo: !st.ativo } : st
      );
      storageRepository.saveStudents(next);
      return next;
    });
  };

  const handleDeleteStudent = (studentId: string) => {
    setStudents((prev) => {
      const next = prev.filter((st) => st.id !== studentId);
      storageRepository.saveStudents(next);
      return next;
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#E7F1F9] dark:bg-[#022359] text-[#022359] dark:text-[#E7F1F9] transition-colors duration-200">
      {/* Compact Sticky Mobile-First Top App Bar (<= 58px height) */}
      <header className="sticky top-0 z-30 h-[58px] bg-white/95 dark:bg-[#011536]/95 backdrop-blur-md border-b border-[#C4DCF2] dark:border-[#005EB2]/50">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              handleSelectPublicTab('estante');
              setSelectedCategory('Todas');
            }}
            aria-label="Shino Stories — voltar para o início da Estante"
            className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBD705] rounded-xl"
          >
            <BrandLogo />
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            {/* Prominent Easy-to-Tap Sun/Moon Dark & Light Mode Button */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isDark
                  ? 'Mudar para Modo Claro (Light)'
                  : 'Mudar para Modo Escuro (Dark)'
              }
              title={isDark ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
              className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/60 text-[#022359] dark:text-[#FBD705] inline-flex items-center justify-center gap-1.5 font-bold text-xs hover:border-[#005EB2] dark:hover:border-[#FBD705] active:scale-95 transition-all"
            >
              {isDark ? (
                <>
                  <Sun className="w-5 h-5" />
                  <span className="hidden sm:inline">Claro</span>
                </>
              ) : (
                <>
                  <Moon className="w-5 h-5 text-[#005EB2]" />
                  <span className="hidden sm:inline text-[#022359]">Escuro</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24">
        {loadingStories ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pt-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="aspect-[3/4] rounded-2xl bg-white/60 dark:bg-[#011536]/80 animate-pulse border border-[#C4DCF2] dark:border-[#005EB2]/30"
              />
            ))}
          </div>
        ) : (
          <>
            {activeTab === 'estante' && (
              <ShelfView
                stories={stories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                passState={passState}
                onOpenStory={handleOpenStory}
                onOpenPassTab={() => setActiveTab('passe')}
              />
            )}

            {activeTab === 'categorias' && (
              <CategoriesView
                stories={stories}
                onChooseCategory={handleChooseCategoryFromTab}
              />
            )}

            {activeTab === 'passe' && (
              <PassView
                passState={passState}
                onActivatePass={handleActivatePass}
                onResetToFreeMode={handleResetToFreeMode}
                onGoToShelf={() => setActiveTab('estante')}
              />
            )}

            {activeTab === 'admin' && (
              <AdminView
                stories={stories}
                students={students}
                onAddPdfStory={handleAddPdfStory}
                onToggleStoryAccess={handleToggleStoryAccess}
                onDeleteStory={handleDeleteStory}
                onPreviewStory={(story) => setReadingStory(story)}
                onAddStudent={handleAddStudent}
                onToggleStudentActive={handleToggleStudentActive}
                onDeleteStudent={handleDeleteStudent}
                onExitAdmin={() => handleSelectPublicTab('estante')}
              />
            )}
          </>
        )}
      </main>

      {/* 3-Tab Bottom Navigation Bar (Estante, Categorias, Passe Pix) */}
      <BottomNav activeTab={activeTab} onSelectTab={handleSelectPublicTab} />

      {/* Locked Exclusive Story Modal */}
      <LockedStoryModal
        story={lockedModalStory}
        onClose={() => setLockedModalStory(null)}
        onGoToPass={() => {
          setLockedModalStory(null);
          setActiveTab('passe');
        }}
      />

      {/* Fullscreen-Capable Storybook & PDF Reader */}
      {readingStory && (
        <StoryReader
          story={readingStory}
          onClose={() => setReadingStory(null)}
        />
      )}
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
