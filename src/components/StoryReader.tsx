import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Moon,
  Sun,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { Story } from '../types/story';
import { useTheme } from '../context/ThemeContext';
import { storageRepository } from '../services/storageRepository';
import {
  closePdfDocument,
  openPdfDocument,
  renderPdfPageToCanvas,
} from '../services/pdfService';
import { clampPageNumber } from '../utils/accessRules';
import { DemoPageCanvas } from './DemoPageCanvas';

interface StoryReaderProps {
  story: Story;
  onClose: () => void;
}

export const StoryReader: React.FC<StoryReaderProps> = ({ story, onClose }) => {
  const { isDark, toggleTheme } = useTheme();
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, story.pageCount));
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev'>('next');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFullscreenControls, setShowFullscreenControls] = useState(false);

  // PDF state
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(story.sourceType === 'pdf');
  const [renderingPage, setRenderingPage] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  // Touch swipe tracking
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(
    null
  );
  const hideControlsTimerRef = useRef<number | null>(null);

  // Load real PDF from IndexedDB if sourceType === 'pdf'
  useEffect(() => {
    if (story.sourceType !== 'pdf') {
      setTotalPages(story.demoPages?.length || Math.max(1, story.pageCount));
      setLoadingPdf(false);
      return;
    }

    let cancelled = false;
    let openedDoc: PDFDocumentProxy | null = null;

    async function load() {
      setLoadingPdf(true);
      setPdfError(null);
      try {
        const buffer = await storageRepository.getPdfBuffer(story.id);
        if (!buffer) {
          throw new Error(
            'Arquivo PDF não encontrado no armazenamento local do navegador.'
          );
        }
        openedDoc = await openPdfDocument(buffer);
        if (cancelled) {
          await closePdfDocument(openedDoc);
          return;
        }
        setPdfDoc(openedDoc);
        setTotalPages(openedDoc.numPages);
      } catch (err) {
        if (!cancelled) {
          setPdfError(
            err instanceof Error
              ? err.message
              : 'Não foi possível abrir este PDF.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingPdf(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignore cancel error
        }
      }
      if (openedDoc) {
        closePdfDocument(openedDoc).catch(() => undefined);
      }
    };
  }, [story.id, story.sourceType, story.demoPages, story.pageCount]);

  // Render active PDF page onto high-DPI canvas whenever page, viewport, or fullscreen changes
  const renderCurrentPdfPage = useCallback(async () => {
    if (story.sourceType !== 'pdf' || !pdfDoc || !canvasRef.current || !stageRef.current) {
      return;
    }

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // Ignore previous cancel
      }
    }

    setRenderingPage(true);
    try {
      const rect = stageRef.current.getBoundingClientRect();
      const pad = isFullscreen ? 12 : 24;
      const maxWidth = Math.max(260, rect.width - pad);
      const maxHeight = Math.max(320, rect.height - pad);
      const task = await renderPdfPageToCanvas(
        pdfDoc,
        currentPage,
        canvasRef.current,
        maxWidth,
        maxHeight
      );
      renderTaskRef.current = task;
    } catch (err) {
      // Ignore expected RenderingCancelledException during fast page flips
      if (
        err instanceof Error &&
        err.name !== 'RenderingCancelledException' &&
        !err.message.toLowerCase().includes('cancel')
      ) {
        setPdfError('Erro ao renderizar esta página do PDF.');
      }
    } finally {
      setRenderingPage(false);
    }
  }, [story.sourceType, pdfDoc, currentPage, isFullscreen]);

  useEffect(() => {
    renderCurrentPdfPage();
  }, [renderCurrentPdfPage]);

  useEffect(() => {
    if (story.sourceType !== 'pdf') return;
    const handleResize = () => {
      renderCurrentPdfPage();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [story.sourceType, renderCurrentPdfPage]);

  const goToPage = useCallback(
    (target: number) => {
      const next = clampPageNumber(target, totalPages);
      if (next === currentPage) return;
      setTurnDirection(next > currentPage ? 'next' : 'prev');
      setCurrentPage(next);
    },
    [currentPage, totalPages]
  );

  const goNext = useCallback(() => {
    goToPage(currentPage + 1);
  }, [currentPage, goToPage]);

  const goPrev = useCallback(() => {
    goToPage(currentPage - 1);
  }, [currentPage, goToPage]);

  const enterFullscreen = async () => {
    setIsFullscreen(true);
    setShowFullscreenControls(false);
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // CSS fullscreen fallback works seamlessly inside iframes & iOS Safari
    }
  };

  const exitFullscreen = async () => {
    setIsFullscreen(false);
    setShowFullscreenControls(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  };

  // Sync browser Escape fullscreen exit
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false);
        setShowFullscreenControls(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [isFullscreen]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Escape') {
        if (isFullscreen) {
          exitFullscreen();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev, isFullscreen, onClose]);

  // Auto-hide fullscreen floating exit button after 4 seconds
  const revealFullscreenControls = () => {
    setShowFullscreenControls((prev) => {
      const next = !prev;
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
      if (next) {
        hideControlsTimerRef.current = window.setTimeout(() => {
          setShowFullscreenControls(false);
        }, 4500);
      }
      return next;
    });
  };

  useEffect(() => {
    return () => {
      if (hideControlsTimerRef.current) {
        window.clearTimeout(hideControlsTimerRef.current);
      }
    };
  }, []);

  // Touch swipe handlers (horizontal swipe left -> next, swipe right -> prev)
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Horizontal swipe gesture
    if (absX > 42 && absX > absY * 1.15) {
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  // Stage tap handler: left edge = prev, right edge = next, center = toggle fullscreen exit button
  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const relativeX = (e.clientX - rect.left) / rect.width;

    if (relativeX < 0.22) {
      goPrev();
    } else if (relativeX > 0.78) {
      goNext();
    } else if (isFullscreen) {
      revealFullscreenControls();
    }
  };

  const activeDemoPage =
    story.sourceType === 'demo' && story.demoPages
      ? story.demoPages[currentPage - 1] ?? story.demoPages[0]
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Leitor da história ${story.title}`}
      data-testid="story-reader"
      data-fullscreen={isFullscreen ? 'true' : 'false'}
      className="fixed inset-0 z-50 flex flex-col bg-[#E7F1F9] dark:bg-[#011536] text-[#022359] dark:text-[#E7F1F9] transition-colors"
    >
      {/* Minimal Top Bar (hidden in Fullscreen mode) */}
      {!isFullscreen && (
        <header className="shrink-0 h-14 px-3 sm:px-5 bg-white dark:bg-[#011536] border-b border-[#C4DCF2] dark:border-[#005EB2]/45 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar leitor"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#022359] dark:text-[#E7F1F9] hover:bg-[#E7F1F9] dark:hover:bg-[#022359] transition-colors shrink-0"
          >
            <X className="w-6 h-6" />
          </button>

          <div className="min-w-0 text-center flex-1">
            <h2 className="font-display font-bold text-sm sm:text-base truncate text-[#022359] dark:text-[#E7F1F9]">
              {story.title}
            </h2>
            <p
              data-testid="reader-page-counter"
              className="text-xs font-bold tabular-nums text-[#005EB2] dark:text-[#FBD705]"
            >
              Página {currentPage} de {totalPages}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              isDark
                ? 'Alternar leitor para Modo Claro'
                : 'Alternar leitor para Modo Escuro'
            }
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-[#E7F1F9] dark:bg-[#022359] text-[#022359] dark:text-[#FBD705] border border-[#C4DCF2] dark:border-[#005EB2]/50 hover:scale-105 active:scale-95 transition-all shrink-0"
          >
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </header>
      )}

      {/* Main Reading Stage (Touch Swipe + Side Tap Zones + Center Fullscreen Tap) */}
      <div
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={handleStageClick}
        data-testid="reader-stage"
        className={`relative flex-1 overflow-y-auto overflow-x-hidden flex items-center justify-center ${
          isFullscreen ? 'p-2 sm:p-4' : 'p-3 sm:p-5'
        } cursor-pointer select-none`}
      >
        {/* Subtle Desktop Side Arrows when not in Fullscreen */}
        {!isFullscreen && currentPage > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Ir para página anterior"
            className="hidden md:flex absolute left-4 z-20 w-12 h-12 rounded-full bg-white/90 dark:bg-[#022359]/90 border border-[#C4DCF2] dark:border-[#005EB2] text-[#022359] dark:text-[#FBD705] items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-all"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {!isFullscreen && currentPage < totalPages && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Ir para próxima página"
            className="hidden md:flex absolute right-4 z-20 w-12 h-12 rounded-full bg-white/90 dark:bg-[#022359]/90 border border-[#C4DCF2] dark:border-[#005EB2] text-[#022359] dark:text-[#FBD705] items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-all"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {/* Page Content with Smooth Page Turn Animation */}
        <div
          key={`${story.id}-page-${currentPage}`}
          className={`w-full flex items-center justify-center ${
            turnDirection === 'next' ? 'animate-page-next' : 'animate-page-prev'
          }`}
        >
          {story.sourceType === 'pdf' ? (
            <div className="relative flex items-center justify-center">
              {loadingPdf ? (
                <div className="flex flex-col items-center gap-3 p-8 text-center">
                  <Loader2 className="w-9 h-9 animate-spin text-[#005EB2] dark:text-[#FBD705]" />
                  <p className="font-display font-bold text-base">
                    Abrindo seu livrinho...
                  </p>
                </div>
              ) : pdfError ? (
                <div className="max-w-sm rounded-2xl bg-white dark:bg-[#022359] border border-[#FC2E5E] p-6 text-center space-y-2">
                  <AlertCircle className="w-8 h-8 mx-auto text-[#FC2E5E]" />
                  <p className="font-display font-bold text-base">
                    Ops! Não foi possível abrir este PDF
                  </p>
                  <p className="text-xs text-[#022359]/75 dark:text-[#E7F1F9]/75">
                    {pdfError}
                  </p>
                </div>
              ) : (
                <div className="relative rounded-2xl overflow-hidden shadow-2xl border border-[#C4DCF2] dark:border-[#005EB2]/50 bg-white">
                  <canvas
                    ref={canvasRef}
                    data-testid="pdf-page-canvas"
                    onContextMenu={(e) => e.preventDefault()}
                    className="block max-w-full max-h-full"
                  />
                  {renderingPage && (
                    <div className="absolute inset-0 bg-[#011536]/20 flex items-center justify-center">
                      <Loader2 className="w-7 h-7 animate-spin text-[#FBD705]" />
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeDemoPage ? (
            <DemoPageCanvas
              storyTitle={story.title}
              page={activeDemoPage}
              totalPages={totalPages}
              fullscreen={isFullscreen}
            />
          ) : null}
        </div>

        {/* Floating Discreet Fullscreen Exit Control (appears on center tap) */}
        {isFullscreen && showFullscreenControls && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#011536]/92 dark:bg-[#022359]/95 border border-[#FBD705]/70 text-white shadow-2xl backdrop-blur-md">
            <span className="text-xs font-bold tabular-nums px-2 text-[#FBD705]">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleTheme();
              }}
              aria-label="Alternar tema na tela cheia"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center bg-white/10 hover:bg-white/20 text-[#FBD705] transition-colors"
            >
              {isDark ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                exitFullscreen();
              }}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#FBD705] hover:bg-[#ffe135] text-[#022359] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Minimize2 className="w-4 h-4" />
              Sair da Tela Cheia
            </button>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar (hidden in Fullscreen mode) */}
      {!isFullscreen && (
        <footer className="shrink-0 bg-white dark:bg-[#011536] border-t border-[#C4DCF2] dark:border-[#005EB2]/45 px-3 sm:px-5 pt-2.5 pb-safe">
          <div className="max-w-2xl mx-auto space-y-2.5 pb-1">
            {/* Progress Dots */}
            <div
              className="flex items-center justify-center gap-1.5 flex-wrap"
              role="tablist"
              aria-label="Progresso das páginas"
            >
              {totalPages <= 14 ? (
                Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (pageNum) => {
                    const active = pageNum === currentPage;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => goToPage(pageNum)}
                        aria-label={`Ir para página ${pageNum}`}
                        aria-current={active ? 'page' : undefined}
                        className={`h-2.5 rounded-full transition-all ${
                          active
                            ? 'w-7 bg-[#005EB2] dark:bg-[#FBD705]'
                            : 'w-2.5 bg-[#C4DCF2] dark:bg-[#005EB2]/55 hover:bg-[#005EB2]/60'
                        }`}
                      />
                    );
                  }
                )
              ) : (
                <div className="w-full max-w-xs h-2 rounded-full bg-[#E7F1F9] dark:bg-[#022359] overflow-hidden">
                  <div
                    className="h-full bg-[#005EB2] dark:bg-[#FBD705] transition-all duration-200"
                    style={{ width: `${(currentPage / totalPages) * 100}%` }}
                  />
                </div>
              )}
            </div>

            {/* Action Buttons: Anterior | TELA CHEIA | Próxima */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={goPrev}
                disabled={currentPage <= 1}
                className="min-h-[44px] px-3.5 sm:px-4 rounded-xl border border-[#C4DCF2] dark:border-[#005EB2]/60 bg-[#E7F1F9] dark:bg-[#022359] text-[#022359] dark:text-[#E7F1F9] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed hover:border-[#005EB2] transition-colors whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>

              <button
                type="button"
                onClick={enterFullscreen}
                className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#022359] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
              >
                <Maximize2 className="w-4 h-4" />
                TELA CHEIA
              </button>

              <button
                type="button"
                onClick={goNext}
                disabled={currentPage >= totalPages}
                className="min-h-[44px] px-3.5 sm:px-4 rounded-xl bg-[#005EB2] hover:bg-[#004c91] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                Próxima
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <p className="text-center text-[11px] font-semibold text-[#022359]/60 dark:text-[#E7F1F9]/60">
              Deslize o dedo para os lados ou toque nas laterais para virar a página
            </p>
          </div>
        </footer>
      )}
    </div>
  );
};
