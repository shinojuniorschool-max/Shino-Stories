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
  Volume2,
  VolumeX,
  Pause,
  Play,
  Square,
  Globe,
  Gauge,
  RefreshCw,
} from 'lucide-react';
import type { Story } from '../types/story';
import { useTheme } from '../context/ThemeContext';
import {
  closePdfDocument,
  extractPdfPageText,
  openPdfDocumentFromUrl,
  PDF_LOAD_TIMEOUT_MS,
  renderPdfPageToImageUrl,
} from '../services/pdfService';
import { clampPageNumber, isSafeMediaUrl } from '../utils/accessRules';
import {
  getDefaultSpeechLangForCategory,
  selectBestVoice,
  splitTextIntoSpeechChunks,
  type SpeechLang,
  type SpeechRate,
} from '../utils/speechHelpers';
import {
  loadPageTurnSoundPreference,
  playPageTurnSound,
  savePageTurnSoundPreference,
  unlockPageTurnAudio,
} from '../utils/pageTurnSound';
import {
  computeAudioProgressPercent,
  formatAudioTime,
  isValidAudioUrl,
} from '../utils/audioHelpers';
import {
  detectHorizontalSwipe,
  getAdjacentPagesToPreload,
  isRenderCancelledError,
  isSwipeLocked,
  isViewportZoomed,
  PDF_PAGE_JPEG_QUALITY,
  shouldIgnoreSwipeTarget,
} from '../utils/pdfRenderConfig';
import { hasVideoMedia } from '../utils/youtubeHelpers';
import { VideoPlayerModal } from './VideoPlayerModal';

interface StoryReaderProps {
  story: Story;
  onClose: () => void;
}

type SpeechStatus = 'idle' | 'extracting' | 'playing' | 'paused';

const ILLUSTRATED_PAGE_NOTICE =
  'Esta página é ilustrada e não possui texto automático para narração';

export const StoryReader: React.FC<StoryReaderProps> = ({
  story,
  onClose,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, story.pageCount));
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev'>('next');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFullscreenControls, setShowFullscreenControls] = useState(false);
  const [isVideoOpen, setIsVideoOpen] = useState(false);

  // PDF state & instant cached page image state
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [currentPageImageUrl, setCurrentPageImageUrl] = useState<string | null>(
    null
  );
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [reloadAttempt, setReloadAttempt] = useState(0);

  // Read-aloud (Web Speech API) state
  const [speechLang, setSpeechLang] = useState<SpeechLang>(() =>
    getDefaultSpeechLangForCategory(story.category)
  );
  const [speechRate, setSpeechRate] = useState<SpeechRate>(0.85);
  const [speechStatus, setSpeechStatus] = useState<SpeechStatus>('idle');
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<
    SpeechSynthesisVoice[]
  >([]);

  // Optional MP3 Narration (<audio> HTML5 native for Safari/iPad & Android)
  const hasMp3Audio = isValidAudioUrl(story.audioUrl);
  const canSwitchToVideo = hasVideoMedia(story);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [mp3Status, setMp3Status] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle');
  const [mp3CurrentTime, setMp3CurrentTime] = useState(0);
  const [mp3Duration, setMp3Duration] = useState(0);
  const [mp3Error, setMp3Error] = useState<string | null>(null);

  // Subtle paper-flip sound effect preference (enabled by default, persisted in localStorage)
  const [pageTurnSoundEnabled, setPageTurnSoundEnabled] = useState<boolean>(() =>
    loadPageTurnSoundPreference()
  );

  const stageRef = useRef<HTMLDivElement | null>(null);

  // Single-download PDFDocumentProxy cache per storyId (never re-fetches on page turns)
  const pdfDocCacheRef = useRef<Map<string, PDFDocumentProxy>>(new Map());
  // In-memory rendered page cache (pageNumber -> JPEG 0.85 dataURL) for 0ms instant page flips
  const pageImageCacheRef = useRef<Map<number, string>>(new Map());
  // Active foreground & background RenderTasks so fast flips cancel stale work immediately
  const activeRenderTaskRef = useRef<RenderTask | null>(null);
  const preloadRenderTaskRef = useRef<RenderTask | null>(null);
  const renderRunIdRef = useRef(0);
  const preloadTimerRef = useRef<number | null>(null);

  // Track active narration run to ignore stale async callbacks on page flip/close
  const speechRunIdRef = useRef(0);
  const pageTextCacheRef = useRef<Map<number, string>>(new Map());

  // Touch + Pointer swipe tracking with ~300ms dedup lock (works reliably in Normal & Fullscreen)
  const touchSwipeRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    multiTouch: boolean;
  } | null>(null);
  const pointerSwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const lastSwipeAtRef = useRef<number>(0);
  const lastTouchEventAtRef = useRef<number>(0);
  const hideControlsTimerRef = useRef<number | null>(null);

  const resetSwipeTracking = useCallback(() => {
    touchSwipeRef.current = null;
    pointerSwipeRef.current = null;
  }, []);

  const isSpeechSupported = (() => {
    try {
      return (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        Boolean(window.speechSynthesis) &&
        typeof SpeechSynthesisUtterance !== 'undefined'
      );
    } catch {
      return false;
    }
  })();

  // Load available SpeechSynthesis voices (including async Chrome voiceschanged)
  useEffect(() => {
    if (!isSpeechSupported) return;
    let synth: SpeechSynthesis | null = null;
    try {
      synth = window.speechSynthesis;
    } catch {
      return;
    }
    if (!synth) return;

    const syncVoices = () => {
      try {
        const list = synth?.getVoices?.() ?? [];
        if (list.length > 0) {
          setAvailableVoices(list);
        }
      } catch {
        // Ignore voice enumeration errors on older WebViews
      }
    };
    syncVoices();
    try {
      synth.addEventListener?.('voiceschanged', syncVoices);
    } catch {
      // Older Safari/WebKit may not support EventTarget on speechSynthesis
    }
    return () => {
      try {
        synth?.removeEventListener?.('voiceschanged', syncVoices);
      } catch {
        // Ignore listener removal errors
      }
    };
  }, [isSpeechSupported]);

  // Reset default speech language if a different story is opened
  useEffect(() => {
    setSpeechLang(getDefaultSpeechLangForCategory(story.category));
    pageTextCacheRef.current.clear();
  }, [story.id, story.category]);

  const stopSpeech = useCallback((clearNotice = true) => {
    speechRunIdRef.current += 1;
    try {
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        window.speechSynthesis
      ) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore cancel errors
    }
    setSpeechStatus('idle');
    if (clearNotice) {
      setSpeechNotice(null);
    }
  }, []);

  const stopMp3Audio = useCallback((clearError = true) => {
    try {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
    } catch {
      // Ignore audio reset errors on older WebViews
    }
    setMp3Status('idle');
    setMp3CurrentTime(0);
    if (clearError) {
      setMp3Error(null);
    }
  }, []);

  const pauseMp3Audio = useCallback(() => {
    try {
      const audio = audioRef.current;
      if (audio && (!audio.paused || mp3Status === 'playing' || mp3Status === 'loading')) {
        audio.pause();
        setMp3Status((prev) =>
          prev === 'playing' || prev === 'loading' ? 'paused' : prev
        );
      }
    } catch {
      // Ignore audio pause errors on older WebViews
    }
  }, [mp3Status]);

  const handleToggleMp3PlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !hasMp3Audio) return;
    setMp3Error(null);

    try {
      if (!audio.paused && !audio.ended) {
        audio.pause();
        setMp3Status('paused');
        return;
      }
      setMp3Status('loading');
      // Call play() directly inside user gesture handler for iOS/iPadOS Safari compatibility
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setMp3Status('playing');
          })
          .catch(() => {
            setMp3Status('idle');
            setMp3Error(
              'Não foi possível iniciar o áudio MP3. Toque em "Ouvir" novamente.'
            );
          });
      } else {
        setMp3Status('playing');
      }
    } catch {
      setMp3Status('idle');
      setMp3Error('Não foi possível reproduzir o áudio neste dispositivo.');
    }
  }, [hasMp3Audio]);

  const handleSeekMp3 = useCallback((nextTime: number) => {
    try {
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(nextTime)) return;
      audio.currentTime = Math.max(0, nextTime);
      setMp3CurrentTime(audio.currentTime);
    } catch {
      // Ignore seek error before metadata loads
    }
  }, []);

  // Reset MP3 state and video overlay whenever switching stories
  useEffect(() => {
    stopMp3Audio(true);
    setMp3Duration(0);
    setIsVideoOpen(false);
  }, [story.id, story.audioUrl, stopMp3Audio]);

  // Always stop narration (both Web Speech & MP3) when closing/unmounting the reader
  useEffect(() => {
    return () => {
      stopSpeech(true);
      stopMp3Audio(true);
    };
  }, [stopSpeech, stopMp3Audio]);

  // Automatically interrupt Web Speech narration whenever the user flips pages
  // (MP3 narration continues seamlessly across pages so kids can turn pages while listening)
  useEffect(() => {
    stopSpeech(true);
  }, [currentPage, stopSpeech]);

  const startNarration = useCallback(
    async (overrideLang?: SpeechLang, overrideRate?: SpeechRate) => {
      const targetLang = overrideLang ?? speechLang;
      const targetRate = overrideRate ?? speechRate;

      if (!isSpeechSupported) {
        setSpeechNotice(
          'Seu navegador não oferece suporte à leitura em voz alta.'
        );
        return;
      }

      if (!pdfDoc) {
        return;
      }

      const runId = ++speechRunIdRef.current;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
      setSpeechNotice(null);
      setSpeechStatus('extracting');

      let pageText = pageTextCacheRef.current.get(currentPage);
      if (pageText === undefined) {
        try {
          pageText = await extractPdfPageText(pdfDoc, currentPage);
          pageTextCacheRef.current.set(currentPage, pageText);
        } catch {
          pageText = '';
        }
      }

      // Abort if user turned page, closed reader, or pressed Stop during extraction
      if (runId !== speechRunIdRef.current) return;

      if (!pageText) {
        setSpeechStatus('idle');
        setSpeechNotice(ILLUSTRATED_PAGE_NOTICE);
        return;
      }

      const chunks = splitTextIntoSpeechChunks(pageText, 220);
      if (chunks.length === 0) {
        setSpeechStatus('idle');
        setSpeechNotice(ILLUSTRATED_PAGE_NOTICE);
        return;
      }

      let synth: SpeechSynthesis | null = null;
      let chosenVoice: SpeechSynthesisVoice | null = null;
      try {
        synth = window.speechSynthesis;
        const voicesNow =
          availableVoices.length > 0
            ? availableVoices
            : synth.getVoices?.() ?? [];
        chosenVoice = selectBestVoice(voicesNow, targetLang);
      } catch {
        setSpeechStatus('idle');
        setSpeechNotice(
          'A leitura em voz alta não está disponível neste navegador.'
        );
        return;
      }

      if (!synth) {
        setSpeechStatus('idle');
        setSpeechNotice(
          'A leitura em voz alta não está disponível neste navegador.'
        );
        return;
      }

      setSpeechStatus('playing');

      const speakChunkAt = (index: number) => {
        if (runId !== speechRunIdRef.current) return;
        if (index >= chunks.length) {
          setSpeechStatus('idle');
          return;
        }

        try {
          const utterance = new SpeechSynthesisUtterance(chunks[index]);
          utterance.lang = targetLang;
          utterance.rate = targetRate;
          utterance.pitch = 1.03;
          if (chosenVoice) {
            utterance.voice = chosenVoice;
          }

          utterance.onend = () => {
            if (runId !== speechRunIdRef.current) return;
            speakChunkAt(index + 1);
          };

          utterance.onerror = (event) => {
            if (runId !== speechRunIdRef.current) return;
            const errCode = (event as SpeechSynthesisErrorEvent)?.error;
            if (errCode === 'canceled' || errCode === 'interrupted') {
              return;
            }
            setSpeechStatus('idle');
          };

          synth?.speak(utterance);
        } catch {
          setSpeechStatus('idle');
          setSpeechNotice(
            'Não foi possível iniciar a narração neste dispositivo.'
          );
        }
      };

      speakChunkAt(0);
    },
    [availableVoices, currentPage, isSpeechSupported, pdfDoc, speechLang, speechRate]
  );

  const handleTogglePlayPause = useCallback(() => {
    if (!isSpeechSupported) {
      setSpeechNotice(
        'Seu navegador não oferece suporte à leitura em voz alta.'
      );
      return;
    }

    if (speechStatus === 'idle') {
      void startNarration();
      return;
    }

    if (speechStatus === 'playing') {
      try {
        window.speechSynthesis.pause();
        setSpeechStatus('paused');
      } catch {
        stopSpeech(true);
      }
      return;
    }

    if (speechStatus === 'paused') {
      try {
        window.speechSynthesis.resume();
        setSpeechStatus('playing');
      } catch {
        void startNarration();
      }
    }
  }, [isSpeechSupported, speechStatus, startNarration, stopSpeech]);

  const handleToggleSpeechLang = useCallback(() => {
    const nextLang: SpeechLang = speechLang === 'pt-BR' ? 'en-US' : 'pt-BR';
    setSpeechLang(nextLang);
    if (speechStatus === 'playing' || speechStatus === 'paused') {
      void startNarration(nextLang, speechRate);
    }
  }, [speechLang, speechRate, speechStatus, startNarration]);

  const handleToggleSpeechRate = useCallback(() => {
    const nextRate: SpeechRate = speechRate === 0.85 ? 1.0 : 0.85;
    setSpeechRate(nextRate);
    if (speechStatus === 'playing' || speechStatus === 'paused') {
      void startNarration(speechLang, nextRate);
    }
  }, [speechLang, speechRate, speechStatus, startNarration]);

  const handleCloseReader = useCallback(() => {
    stopSpeech(true);
    stopMp3Audio(true);
    onClose();
  }, [onClose, stopSpeech, stopMp3Audio]);

  const handleSwitchToVideo = useCallback(() => {
    if (!canSwitchToVideo) return;
    stopSpeech(true);
    pauseMp3Audio();
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => undefined);
    }
    setIsVideoOpen(true);
  }, [canSwitchToVideo, pauseMp3Audio, stopSpeech]);

  const cancelAllRenderTasks = useCallback(() => {
    if (preloadTimerRef.current !== null) {
      window.clearTimeout(preloadTimerRef.current);
      preloadTimerRef.current = null;
    }
    if (activeRenderTaskRef.current) {
      try {
        activeRenderTaskRef.current.cancel();
      } catch {
        // Ignore cancel error on completed task
      }
      activeRenderTaskRef.current = null;
    }
    if (preloadRenderTaskRef.current) {
      try {
        preloadRenderTaskRef.current.cancel();
      } catch {
        // Ignore cancel error on completed task
      }
      preloadRenderTaskRef.current = null;
    }
  }, []);

  // Compute stable render bounding box so normal & fullscreen share the exact same 0ms cached pages
  const getStableRenderBounds = useCallback(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const stageW = stageRef.current?.clientWidth || vw;
    const stageH = stageRef.current?.clientHeight || vh;
    return {
      maxWidth: Math.max(240, Math.min(1200, Math.max(stageW, vw - 16))),
      maxHeight: Math.max(240, Math.max(stageH, vh - 32)),
    };
  }, []);

  // Download PDF ONCE per storyId (fetch -> ArrayBuffer -> getDocument({ data })) and cache pdfDoc in useRef
  useEffect(() => {
    let cancelled = false;
    const cacheKey = `${story.id}::${story.pdfUrl}`;

    cancelAllRenderTasks();
    pageImageCacheRef.current.clear();
    setCurrentPageImageUrl(null);
    setCurrentPage(1);

    async function load() {
      setLoadingPdf(true);
      setPdfError(null);

      // Reuse already-opened PDFDocumentProxy for this storyId unless user explicitly clicked Retry
      const cachedDoc =
        reloadAttempt === 0 ? pdfDocCacheRef.current.get(cacheKey) : undefined;
      if (cachedDoc) {
        setPdfDoc(cachedDoc);
        setTotalPages(cachedDoc.numPages);
        setLoadingPdf(false);
        return;
      }

      setPdfDoc(null);
      try {
        if (!isSafeMediaUrl(story.pdfUrl)) {
          throw new Error(
            'Link do arquivo PDF não encontrado para esta história.'
          );
        }
        const openedDoc = await openPdfDocumentFromUrl(
          story.pdfUrl,
          PDF_LOAD_TIMEOUT_MS
        );
        if (cancelled) {
          await closePdfDocument(openedDoc);
          return;
        }
        // Close any previous doc stored under the same key on retry
        const previousDoc = pdfDocCacheRef.current.get(cacheKey);
        if (previousDoc && previousDoc !== openedDoc) {
          closePdfDocument(previousDoc).catch(() => undefined);
        }
        pdfDocCacheRef.current.set(cacheKey, openedDoc);
        setPdfDoc(openedDoc);
        setTotalPages(openedDoc.numPages);
      } catch (err) {
        if (!cancelled) {
          setPdfError(
            err instanceof Error
              ? err.message
              : 'Não foi possível abrir este PDF. Toque em "Tentar novamente".'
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
      cancelAllRenderTasks();
    };
  }, [story.id, story.pdfUrl, reloadAttempt, cancelAllRenderTasks]);

  // Clean up all cached PDFDocumentProxy instances & rendered page images on reader close/unmount
  useEffect(() => {
    const docCache = pdfDocCacheRef.current;
    const imgCache = pageImageCacheRef.current;
    const textCache = pageTextCacheRef.current;
    return () => {
      renderRunIdRef.current += 1;
      cancelAllRenderTasks();
      imgCache.clear();
      textCache.clear();
      docCache.forEach((doc) => {
        closePdfDocument(doc).catch(() => undefined);
      });
      docCache.clear();
    };
  }, [cancelAllRenderTasks]);

  // Render current page (0ms instant when cached) and automatically pre-render next & previous pages in background
  useEffect(() => {
    if (!pdfDoc) return;

    const runId = ++renderRunIdRef.current;
    cancelAllRenderTasks();

    const scheduleAdjacentPreload = () => {
      const pagesToPreload = getAdjacentPagesToPreload(
        currentPage,
        totalPages,
        pageImageCacheRef.current
      );
      if (pagesToPreload.length === 0) return;

      preloadTimerRef.current = window.setTimeout(async () => {
        preloadTimerRef.current = null;
        for (const pageNum of pagesToPreload) {
          if (runId !== renderRunIdRef.current) return;
          if (pageImageCacheRef.current.has(pageNum)) continue;

          try {
            const { maxWidth, maxHeight } = getStableRenderBounds();
            const rendered = await renderPdfPageToImageUrl(
              pdfDoc,
              pageNum,
              maxWidth,
              maxHeight,
              {
                jpegQuality: PDF_PAGE_JPEG_QUALITY,
                onTaskCreated: (task) => {
                  if (runId !== renderRunIdRef.current) {
                    try {
                      task.cancel();
                    } catch {
                      // Ignore stale cancel
                    }
                    return;
                  }
                  preloadRenderTaskRef.current = task;
                },
              }
            );
            preloadRenderTaskRef.current = null;
            if (runId !== renderRunIdRef.current) return;
            pageImageCacheRef.current.set(pageNum, rendered.dataUrl);
          } catch (err) {
            preloadRenderTaskRef.current = null;
            if (isRenderCancelledError(err)) {
              return;
            }
            // Background preload failures stay silent so reading is never disrupted
          }
        }
      }, 35);
    };

    // Fast path: 0ms instant hit from in-memory page cache
    const cachedImage = pageImageCacheRef.current.get(currentPage);
    if (cachedImage) {
      setCurrentPageImageUrl(cachedImage);
      setRenderingPage(false);
      scheduleAdjacentPreload();
      return;
    }

    // Cache miss: render current page immediately, store in cache, then preload neighbors
    setRenderingPage(true);

    (async () => {
      try {
        const { maxWidth, maxHeight } = getStableRenderBounds();
        const rendered = await renderPdfPageToImageUrl(
          pdfDoc,
          currentPage,
          maxWidth,
          maxHeight,
          {
            jpegQuality: PDF_PAGE_JPEG_QUALITY,
            onTaskCreated: (task) => {
              if (runId !== renderRunIdRef.current) {
                try {
                  task.cancel();
                } catch {
                  // Ignore stale cancel
                }
                return;
              }
              activeRenderTaskRef.current = task;
            },
          }
        );
        activeRenderTaskRef.current = null;
        if (runId !== renderRunIdRef.current) return;

        pageImageCacheRef.current.set(currentPage, rendered.dataUrl);
        setCurrentPageImageUrl(rendered.dataUrl);
        setRenderingPage(false);
        scheduleAdjacentPreload();
      } catch (err) {
        activeRenderTaskRef.current = null;
        if (runId !== renderRunIdRef.current || isRenderCancelledError(err)) {
          return;
        }
        setRenderingPage(false);
        setPdfError('Erro ao renderizar esta página do PDF.');
      }
    })();

    return () => {
      cancelAllRenderTasks();
    };
  }, [
    pdfDoc,
    currentPage,
    totalPages,
    cancelAllRenderTasks,
    getStableRenderBounds,
  ]);

  const togglePageTurnSound = useCallback(() => {
    setPageTurnSoundEnabled((prev) => {
      const next = !prev;
      savePageTurnSoundPreference(next);
      if (next) {
        unlockPageTurnAudio();
        playPageTurnSound('next');
      }
      return next;
    });
  }, []);

  const goToPage = useCallback(
    (target: number) => {
      const next = clampPageNumber(target, totalPages);
      if (next === currentPage) return;
      const direction = next > currentPage ? 'next' : 'prev';
      stopSpeech(true);
      if (pageTurnSoundEnabled) {
        playPageTurnSound(direction);
      }
      setTurnDirection(direction);
      setCurrentPage(next);
    },
    [currentPage, pageTurnSoundEnabled, stopSpeech, totalPages]
  );

  const goNext = useCallback(() => {
    goToPage(currentPage + 1);
  }, [currentPage, goToPage]);

  const goPrev = useCallback(() => {
    goToPage(currentPage - 1);
  }, [currentPage, goToPage]);

  const enterFullscreen = async () => {
    resetSwipeTracking();
    setIsFullscreen(true);
    setShowFullscreenControls(false);
    try {
      if (
        document.documentElement.requestFullscreen &&
        !document.fullscreenElement
      ) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // CSS fullscreen fallback works seamlessly inside iframes & iOS Safari
    }
  };

  const exitFullscreen = async () => {
    resetSwipeTracking();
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
        resetSwipeTracking();
        setIsFullscreen(false);
        setShowFullscreenControls(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [isFullscreen, resetSwipeTracking]);

  // Reset swipe start positions whenever entering/exiting fullscreen or changing story/page
  useEffect(() => {
    resetSwipeTracking();
  }, [isFullscreen, story.id, currentPage, resetSwipeTracking]);

  // Keyboard navigation (disabled while embedded VideoPlayerModal is open)
  useEffect(() => {
    if (isVideoOpen) return;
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
          handleCloseReader();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev, isFullscreen, isVideoOpen, handleCloseReader]);

  // Auto-hide fullscreen floating exit button after 4.5 seconds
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

  const getViewportScale = () => {
    if (typeof window === 'undefined') return 1;
    return window.visualViewport?.scale ?? 1;
  };

  const commitSwipeIfValid = (dx: number, dy: number) => {
    if (isViewportZoomed(getViewportScale())) return;
    const swipe = detectHorizontalSwipe(dx, dy);
    if (!swipe) return;

    const now = Date.now();
    if (isSwipeLocked(lastSwipeAtRef.current, now)) return;
    lastSwipeAtRef.current = now;

    if (swipe === 'next') {
      goNext();
    } else if (swipe === 'prev') {
      goPrev();
    }
  };

  // Primary Touch swipe handlers (Android, iPhone, old & new iPad, tablets — Normal & Fullscreen)
  const handleTouchStart = (e: React.TouchEvent) => {
    lastTouchEventAtRef.current = Date.now();
    pointerSwipeRef.current = null;

    if (
      shouldIgnoreSwipeTarget(e.target) ||
      isViewportZoomed(getViewportScale())
    ) {
      touchSwipeRef.current = null;
      return;
    }

    if (e.touches.length !== 1) {
      touchSwipeRef.current = null;
      return;
    }

    const touch = e.touches[0];
    if (!touch) return;
    touchSwipeRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
      multiTouch: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    lastTouchEventAtRef.current = Date.now();
    const state = touchSwipeRef.current;
    if (!state) return;

    if (e.touches.length !== 1 || isViewportZoomed(getViewportScale())) {
      state.multiTouch = true;
      touchSwipeRef.current = null;
      return;
    }

    const touch = e.touches[0];
    if (!touch) return;
    state.lastX = touch.clientX;
    state.lastY = touch.clientY;
  };

  const handleTouchCancel = () => {
    touchSwipeRef.current = null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    lastTouchEventAtRef.current = Date.now();
    const start = touchSwipeRef.current;
    touchSwipeRef.current = null;
    if (!start || start.multiTouch) return;

    const touch = e.changedTouches[0];
    const endX = touch ? touch.clientX : start.lastX;
    const endY = touch ? touch.clientY : start.lastY;
    commitSwipeIfValid(endX - start.startX, endY - start.startY);
  };

  // Pointer fallback for stylus/touchscreen/hybrid tablets where Pointer Events fire without Touch Events
  const handlePointerDown = (e: React.PointerEvent) => {
    // Skip when native Touch Events are already handling this gesture
    if (
      e.pointerType === 'touch' &&
      Date.now() - lastTouchEventAtRef.current < 500
    ) {
      pointerSwipeRef.current = null;
      return;
    }
    if (!e.isPrimary || e.button !== 0) {
      pointerSwipeRef.current = null;
      return;
    }
    if (
      shouldIgnoreSwipeTarget(e.target) ||
      isViewportZoomed(getViewportScale())
    ) {
      pointerSwipeRef.current = null;
      return;
    }

    pointerSwipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const state = pointerSwipeRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    if (isViewportZoomed(getViewportScale())) {
      pointerSwipeRef.current = null;
      return;
    }
    state.lastX = e.clientX;
    state.lastY = e.clientY;
  };

  const handlePointerCancel = () => {
    pointerSwipeRef.current = null;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const state = pointerSwipeRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    pointerSwipeRef.current = null;

    if (
      e.pointerType === 'touch' &&
      Date.now() - lastTouchEventAtRef.current < 500
    ) {
      return;
    }

    commitSwipeIfValid(e.clientX - state.startX, e.clientY - state.startY);
  };

  // Stage tap handler: NEVER turns pages on tap/click anywhere; in fullscreen only toggles bottom toolbar
  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Do not treat the synthetic click right after a horizontal swipe as a center tap
    if (isSwipeLocked(lastSwipeAtRef.current, Date.now(), 350)) return;
    if (shouldIgnoreSwipeTarget(e.target)) return;
    if (isFullscreen) {
      revealFullscreenControls();
    }
  };

  const showStopButton =
    speechStatus === 'playing' ||
    speechStatus === 'paused' ||
    speechStatus === 'extracting' ||
    Boolean(speechNotice);

  const mp3ProgressPercent = computeAudioProgressPercent(
    mp3CurrentTime,
    mp3Duration
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Leitor da história ${story.title}`}
      data-testid="story-reader"
      data-fullscreen={isFullscreen ? 'true' : 'false'}
      data-current-page={currentPage}
      data-total-pages={totalPages}
      className="fixed inset-0 z-50 h-full w-full max-w-full overflow-hidden flex flex-col bg-[#E7F1F9] dark:bg-[#08142B] text-[#022359] dark:text-[#F1F5F9] transition-colors"
    >
      {/* Native HTML5 <audio> element for MP3 narration (works reliably on iOS/iPadOS Safari & Android) */}
      {hasMp3Audio && (
        <audio
          ref={audioRef}
          src={story.audioUrl ?? undefined}
          preload="metadata"
          playsInline
          data-testid="story-mp3-audio"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setMp3Duration(dur);
            }
          }}
          onDurationChange={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setMp3Duration(dur);
            }
          }}
          onTimeUpdate={(e) => {
            setMp3CurrentTime(e.currentTarget.currentTime || 0);
          }}
          onPlay={() => {
            setMp3Error(null);
            setMp3Status('playing');
          }}
          onPause={() => {
            setMp3Status((prev) => (prev === 'idle' ? 'idle' : 'paused'));
          }}
          onEnded={() => {
            setMp3Status('idle');
            setMp3CurrentTime(0);
          }}
          onError={() => {
            setMp3Status('idle');
            setMp3Error('Não foi possível carregar o áudio MP3 desta história.');
          }}
          className="hidden"
        />
      )}
      {/* Minimal Top Bar (hidden in Fullscreen mode) with iOS/iPadOS Safe-Area Top Margin */}
      {!isFullscreen && (
        <header
          data-testid="reader-header"
          className="shrink-0 pt-safe bg-white/95 dark:bg-[#071124]/95 backdrop-blur-md border-b border-[#C4DCF2] dark:border-white/[0.08] w-full max-w-full box-border"
        >
          <div className="h-14 px-2.5 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-2 w-full max-w-full box-border">
            <button
              type="button"
              onClick={handleCloseReader}
              aria-label="Fechar leitor"
              className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl flex items-center justify-center text-[#022359] dark:text-[#E2E8F0] hover:bg-[#E7F1F9] dark:hover:bg-[#112240] transition-colors shrink-0"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>

            <div className="min-w-0 text-center flex-1">
              <h2 className="font-display font-bold text-sm sm:text-base truncate text-[#022359] dark:text-[#F1F5F9]">
                {story.title}
              </h2>
              <p
                data-testid="reader-page-counter"
                className="text-xs font-bold tabular-nums text-[#005EB2] dark:text-[#94A3B8]"
              >
                Página {currentPage} de {totalPages}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">

              <button
                type="button"
                onClick={togglePageTurnSound}
                data-testid="reader-page-sound-toggle"
                aria-pressed={pageTurnSoundEnabled}
                aria-label={
                  pageTurnSoundEnabled
                    ? 'Desativar som de virar página'
                    : 'Ativar som de virar página'
                }
                title={
                  pageTurnSoundEnabled
                    ? 'Som de virar página ativado (clique para silenciar)'
                    : 'Som de virar página silenciado (clique para ativar)'
                }
                className={`min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl flex items-center justify-center border hover:scale-105 active:scale-95 transition-all shrink-0 ${
                  pageTurnSoundEnabled
                    ? 'bg-[#E7F1F9] dark:bg-[#112240] text-[#005EB2] dark:text-[#E2E8F0] border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] dark:hover:border-[#3B598A]'
                    : 'bg-[#E7F1F9]/60 dark:bg-[#112240]/60 text-[#022359]/45 dark:text-[#94A3B8]/55 border-[#C4DCF2]/70 dark:border-[rgba(148,163,184,0.12)]'
                }`}
              >
                {pageTurnSoundEnabled ? (
                  <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  isDark
                    ? 'Alternar leitor para Modo Claro'
                    : 'Alternar leitor para Modo Escuro'
                }
                className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl flex items-center justify-center bg-[#E7F1F9] dark:bg-[#112240] text-[#022359] dark:text-[#FBD705] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] dark:hover:border-[#3B598A] hover:scale-105 active:scale-95 transition-all shrink-0"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <Moon className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Friendly Read-Aloud / MP3 Audio Notice Banner */}
      {(mp3Error || speechNotice) && (
        <div
          role="status"
          aria-live="polite"
          data-testid="speech-notice"
          className="shrink-0 bg-[#FBD705] text-[#08142B] px-3 sm:px-5 py-2 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold shadow-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Volume2 className="w-4 h-4 shrink-0" />
            <span className="leading-snug">{mp3Error ?? speechNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (mp3Error) {
                setMp3Error(null);
              } else {
                stopSpeech(true);
              }
            }}
            aria-label="Fechar aviso de narração"
            className="min-h-[32px] px-2.5 rounded-lg bg-[#08142B]/12 hover:bg-[#08142B]/20 text-[#08142B] text-xs font-extrabold shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main Reading Stage (Reliable Horizontal Swipe >= 40px & |dx| > |dy|*1.2 in Normal & Fullscreen; NO tap-to-turn) */}
      <div
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchCancel={handleTouchCancel}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerCancel={handlePointerCancel}
        onPointerUp={handlePointerUp}
        onClick={handleStageClick}
        data-testid="reader-stage"
        className={`reader-swipe-stage relative flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center ${
          isFullscreen ? 'pt-safe pb-safe px-2 sm:px-4' : 'p-2.5 sm:p-5'
        } select-none`}
      >
        {/* Always-visible top-right controls in Fullscreen: optional "▶ Vídeo" next to "✕ Sair" (respecting iOS safe-area) */}
        {isFullscreen && (
          <div
            data-no-swipe="true"
            className="fixed top-safe-btn right-3 sm:right-4 z-40 flex items-center gap-2"
          >
            {canSwitchToVideo && (
              <button
                type="button"
                data-testid="fullscreen-top-switch-to-video"
                data-no-swipe="true"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSwitchToVideo();
                }}
                aria-label="Assistir ao vídeo desta história"
                title="Assistir ao vídeo no YouTube"
                className="min-h-[42px] px-3.5 py-2 rounded-full bg-[#FC2E5E] hover:bg-[#e11d48] active:scale-95 text-white border border-white/20 shadow-lg backdrop-blur-md inline-flex items-center gap-1.5 font-display font-bold text-xs sm:text-sm transition-all whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>Vídeo</span>
              </button>
            )}
            <button
              type="button"
              data-testid="fullscreen-exit-button"
              data-no-swipe="true"
              onClick={(e) => {
                e.stopPropagation();
                exitFullscreen();
              }}
              aria-label="Sair da tela cheia"
              title="Sair da tela cheia"
              className="min-h-[42px] px-3.5 py-2 rounded-full bg-[#071124]/85 hover:bg-[#071124] active:scale-95 text-white border border-white/20 shadow-lg backdrop-blur-md inline-flex items-center gap-1.5 font-display font-bold text-xs sm:text-sm transition-all whitespace-nowrap"
            >
              <X className="w-4 h-4 shrink-0 text-[#FBD705]" />
              <span>Sair</span>
            </button>
          </div>
        )}
        {/* Subtle Desktop Side Arrows when not in Fullscreen */}
        {!isFullscreen && currentPage > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Ir para página anterior"
            className="hidden md:flex absolute left-4 z-20 w-12 h-12 rounded-full bg-white/90 dark:bg-[#112240]/92 border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.2)] text-[#022359] dark:text-[#E2E8F0] items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-all"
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
            className="hidden md:flex absolute right-4 z-20 w-12 h-12 rounded-full bg-white/90 dark:bg-[#112240]/92 border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.2)] text-[#022359] dark:text-[#E2E8F0] items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-all"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {/* Page Content with Smooth Page Turn Animation */}
        <div
          key={`${story.id}-page-${currentPage}`}
          className={`relative w-full h-full min-h-0 flex items-center justify-center overflow-hidden ${
            turnDirection === 'next' ? 'animate-page-next' : 'animate-page-prev'
          }`}
        >
          {loadingPdf ? (
            <div className="flex flex-col items-center gap-3 p-8 text-center">
              <Loader2 className="w-9 h-9 animate-spin text-[#005EB2] dark:text-[#FBD705]" />
              <p className="font-display font-bold text-base">
                Abrindo seu livrinho...
              </p>
            </div>
          ) : pdfError ? (
            <div
              role="alert"
              data-testid="reader-pdf-error"
              className="max-w-sm rounded-2xl bg-white dark:bg-[#112240] border border-[#FC2E5E]/60 p-6 text-center space-y-3 shadow-xl"
            >
              <AlertCircle className="w-8 h-8 mx-auto text-[#FC2E5E]" />
              <p className="font-display font-bold text-base">
                Ops! Não foi possível abrir este PDF
              </p>
              <p className="text-xs text-[#022359]/75 dark:text-[#94A3B8] leading-relaxed">
                {pdfError}
              </p>
              <button
                type="button"
                data-testid="reader-retry-pdf"
                onClick={(e) => {
                  e.stopPropagation();
                  setReloadAttempt((prev) => prev + 1);
                }}
                className="mt-1 min-h-[42px] px-4 rounded-xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 shadow-sm transition-all"
              >
                <RefreshCw className="w-4 h-4" />
                Tentar novamente
              </button>
            </div>
          ) : (
            <div
              data-testid="reader-canvas-container"
              className="relative w-full h-full min-h-0 flex items-center justify-center overflow-hidden select-none"
            >
              {currentPageImageUrl && (
                <img
                  src={currentPageImageUrl}
                  alt={`Página ${currentPage} de ${totalPages} — ${story.title}`}
                  data-testid="pdf-page-canvas"
                  draggable={false}
                  decoding="async"
                  onContextMenu={(e) => e.preventDefault()}
                  className="pdf-page-canvas pointer-events-none select-none rounded-2xl shadow-2xl ring-1 ring-[#C4DCF2] dark:ring-white/10 bg-white"
                />
              )}
              {(renderingPage || !currentPageImageUrl) && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="rounded-full bg-[#08142B]/55 p-3 backdrop-blur-xs">
                    <Loader2 className="w-7 h-7 animate-spin text-[#FBD705]" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Floating Discreet Fullscreen Exit & Audio Control (appears on center tap) */}
        {isFullscreen && showFullscreenControls && (
          <div
            data-no-swipe="true"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 px-3 py-2 rounded-2xl bg-[#071124]/92 border border-[rgba(148,163,184,0.22)] text-white shadow-2xl backdrop-blur-md max-w-[95vw]"
          >
            {hasMp3Audio && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full flex items-center gap-2 px-1"
              >
                <span className="text-[10px] font-bold tabular-nums text-[#94A3B8] shrink-0">
                  {formatAudioTime(mp3CurrentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={mp3Duration > 0 ? mp3Duration : 100}
                  step={0.5}
                  value={mp3Duration > 0 ? mp3CurrentTime : 0}
                  disabled={mp3Duration <= 0}
                  onChange={(e) => handleSeekMp3(Number(e.target.value))}
                  aria-label="Progresso do áudio na tela cheia"
                  className="flex-1 min-w-[110px] h-1.5 accent-[#FBD705] cursor-pointer"
                />
                <span className="text-[10px] font-bold tabular-nums text-[#94A3B8] shrink-0">
                  {formatAudioTime(mp3Duration)}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                disabled={currentPage <= 1}
                aria-label="Página anterior na tela cheia"
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center bg-[#112240] hover:bg-[#1a325c] text-[#E2E8F0] border border-[rgba(148,163,184,0.16)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold tabular-nums px-1 text-[#E2E8F0] whitespace-nowrap">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                disabled={currentPage >= totalPages}
                aria-label="Próxima página na tela cheia"
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center bg-[#112240] hover:bg-[#1a325c] text-[#E2E8F0] border border-[rgba(148,163,184,0.16)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {!loadingPdf && !pdfError && (hasMp3Audio || isSpeechSupported) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hasMp3Audio) {
                      handleToggleMp3PlayPause();
                    } else {
                      handleTogglePlayPause();
                    }
                  }}
                  aria-label={
                    (hasMp3Audio ? mp3Status === 'playing' : speechStatus === 'playing')
                      ? 'Pausar narração'
                      : 'Ouvir história'
                  }
                  className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 bg-[#112240] hover:bg-[#1a325c] text-[#FBD705] border border-[rgba(148,163,184,0.16)] transition-colors text-xs font-display font-bold"
                >
                  {hasMp3Audio && mp3Status === 'loading' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    hasMp3Audio
                      ? mp3Status === 'playing'
                      : speechStatus === 'playing'
                  ) ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {(hasMp3Audio
                      ? mp3Status === 'playing'
                      : speechStatus === 'playing')
                      ? 'Pausar'
                      : 'Ouvir'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTheme();
                }}
                aria-label="Alternar tema na tela cheia"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center bg-[#112240] hover:bg-[#1a325c] text-[#FBD705] border border-[rgba(148,163,184,0.16)] transition-colors"
              >
                {isDark ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
              {canSwitchToVideo && (
                <button
                  type="button"
                  data-testid="fullscreen-switch-to-video"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSwitchToVideo();
                  }}
                  aria-label="Assistir ao vídeo desta história"
                  className="min-h-[40px] px-3 rounded-xl flex items-center justify-center gap-1.5 bg-[#FC2E5E] hover:bg-[#e11d48] text-white font-display font-bold text-xs whitespace-nowrap transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>Vídeo</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  exitFullscreen();
                }}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#FBD705] hover:bg-[#ffe135] text-[#08142B] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Minimize2 className="w-4 h-4" />
                Sair da Tela Cheia
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar (hidden in Fullscreen mode) */}
      {!isFullscreen && (
        <footer className="shrink-0 w-full max-w-full box-border bg-white/95 dark:bg-[#071124]/95 backdrop-blur-md border-t border-[#C4DCF2] dark:border-white/[0.08] px-3 sm:px-5 pt-2.5 pb-safe">
          <div className="max-w-2xl mx-auto space-y-2.5 pb-1">
            {/* Narration Controls Bar: Native MP3 Player when audio_url exists, or Speech fallback */}
            {!loadingPdf && !pdfError && hasMp3Audio && (
              <div
                aria-label="Player de narração em áudio MP3"
                data-testid="reader-mp3-bar"
                data-no-swipe="true"
                className="flex items-center gap-2.5 rounded-2xl bg-[#E7F1F9] dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={handleToggleMp3PlayPause}
                  data-testid="reader-listen-button"
                  aria-label={
                    mp3Status === 'playing'
                      ? 'Pausar áudio da narração'
                      : mp3Status === 'paused'
                      ? 'Continuar áudio da narração'
                      : 'Ouvir narração da história'
                  }
                  className={`min-h-[38px] px-3 sm:px-3.5 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-95 shrink-0 ${
                    mp3Status === 'playing'
                      ? 'bg-[#FC2E5E] text-white shadow-xs'
                      : 'bg-[#005EB2] dark:bg-[#1D6FD6] hover:bg-[#004c91] dark:hover:bg-[#257BE6] text-white shadow-xs'
                  }`}
                >
                  {mp3Status === 'loading' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>Carregando...</span>
                    </>
                  ) : mp3Status === 'playing' ? (
                    <>
                      <Pause className="w-4 h-4 shrink-0" />
                      <span>Pausar</span>
                    </>
                  ) : mp3Status === 'paused' ? (
                    <>
                      <Play className="w-4 h-4 shrink-0" />
                      <span>Continuar</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 shrink-0" />
                      <span>Ouvir</span>
                    </>
                  )}
                </button>

                {/* Discreet Interactive Progress Bar */}
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div className="relative flex items-center">
                    <div className="w-full h-1.5 rounded-full bg-[#C4DCF2] dark:bg-[#243B61] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#005EB2] dark:bg-[#FBD705] transition-all duration-150"
                        style={{ width: `${mp3ProgressPercent}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={mp3Duration > 0 ? mp3Duration : 100}
                      step={0.25}
                      value={mp3Duration > 0 ? mp3CurrentTime : 0}
                      disabled={mp3Duration <= 0}
                      onChange={(e) => handleSeekMp3(Number(e.target.value))}
                      aria-label="Avançar ou voltar na narração"
                      data-testid="reader-mp3-progress"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold tabular-nums text-[#022359]/65 dark:text-[#94A3B8]">
                    <span>{formatAudioTime(mp3CurrentTime)}</span>
                    <span>
                      {mp3Duration > 0
                        ? formatAudioTime(mp3Duration)
                        : 'Narração MP3'}
                    </span>
                  </div>
                </div>

                {(mp3Status === 'playing' ||
                  mp3Status === 'paused' ||
                  mp3CurrentTime > 0) && (
                  <button
                    type="button"
                    onClick={() => stopMp3Audio(true)}
                    data-testid="reader-stop-button"
                    aria-label="Parar áudio da narração"
                    className="min-h-[36px] min-w-[36px] px-2 rounded-xl bg-white dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] text-[#C50606] dark:text-[#FC2E5E] inline-flex items-center justify-center hover:border-[#FC2E5E] transition-colors shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                )}

                {canSwitchToVideo && (
                  <button
                    type="button"
                    onClick={handleSwitchToVideo}
                    data-testid="reader-switch-to-video"
                    aria-label="Assistir ao vídeo desta história"
                    title="Assistir ao vídeo no YouTube"
                    className="min-h-[38px] px-3 sm:px-3.5 rounded-xl bg-[#FC2E5E] hover:bg-[#e11d48] active:scale-95 text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-xs transition-all whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span className="sm:hidden">Vídeo</span>
                    <span className="hidden sm:inline">Assistir Vídeo</span>
                  </button>
                )}
              </div>
            )}

            {/* Fallback Read-Aloud ("Ouvir História") when story has no MP3 audio_url */}
            {!loadingPdf && !pdfError && !hasMp3Audio && (
              isSpeechSupported ? (
                <div
                  aria-label="Controles de leitura em voz alta"
                  data-no-swipe="true"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#E7F1F9] dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleTogglePlayPause}
                      disabled={speechStatus === 'extracting'}
                      data-testid="reader-listen-button"
                      aria-label={
                        speechStatus === 'playing'
                          ? 'Pausar narração'
                          : speechStatus === 'paused'
                          ? 'Continuar narração'
                          : 'Ouvir história em voz alta'
                      }
                      className={`min-h-[38px] px-3 sm:px-3.5 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-95 disabled:opacity-60 ${
                        speechStatus === 'playing'
                          ? 'bg-[#FC2E5E] text-white shadow-xs'
                          : 'bg-[#005EB2] dark:bg-[#1D6FD6] hover:bg-[#004c91] dark:hover:bg-[#257BE6] text-white shadow-xs'
                      }`}
                    >
                      {speechStatus === 'extracting' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>Lendo...</span>
                        </>
                      ) : speechStatus === 'playing' ? (
                        <>
                          <Pause className="w-4 h-4 shrink-0" />
                          <span>Pausar</span>
                        </>
                      ) : speechStatus === 'paused' ? (
                        <>
                          <Play className="w-4 h-4 shrink-0" />
                          <span>Continuar</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4 shrink-0" />
                          <span>Ouvir</span>
                        </>
                      )}
                    </button>

                    {showStopButton && (
                      <button
                        type="button"
                        onClick={() => stopSpeech(true)}
                        data-testid="reader-stop-button"
                        aria-label="Parar narração"
                        className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-white dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] text-[#C50606] dark:text-[#FC2E5E] font-bold text-xs inline-flex items-center gap-1 whitespace-nowrap hover:border-[#FC2E5E] transition-colors"
                      >
                        <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span>Parar</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleToggleSpeechRate}
                      data-testid="reader-speed-button"
                      aria-label={`Velocidade da narração: ${
                        speechRate === 0.85 ? '0.85x calma' : '1.0x normal'
                      }. Toque para alternar.`}
                      title="Alternar velocidade da narração (0.85x calma / 1.0x normal)"
                      className="min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] text-[#022359] dark:text-[#E2E8F0] text-xs font-extrabold tabular-nums inline-flex items-center gap-1 hover:border-[#005EB2] dark:hover:border-[#3B598A] transition-colors whitespace-nowrap"
                    >
                      <Gauge className="w-3.5 h-3.5 text-[#005EB2] dark:text-[#94A3B8] shrink-0" />
                      <span>{speechRate === 0.85 ? '0.85x' : '1.0x'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleSpeechLang}
                      data-testid="reader-lang-button"
                      aria-label={`Idioma da narração: ${
                        speechLang === 'pt-BR' ? 'Português' : 'Inglês'
                      }. Toque para alternar entre PT e EN.`}
                      title="Alternar idioma da narração (PT / EN)"
                      className="min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] text-[#022359] dark:text-[#E2E8F0] text-xs font-extrabold inline-flex items-center gap-1 hover:border-[#005EB2] dark:hover:border-[#3B598A] transition-colors whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#005EB2] dark:text-[#94A3B8] shrink-0" />
                      <span>{speechLang === 'pt-BR' ? 'PT' : 'EN'}</span>
                    </button>

                    {canSwitchToVideo && (
                      <button
                        type="button"
                        onClick={handleSwitchToVideo}
                        data-testid="reader-switch-to-video"
                        aria-label="Assistir ao vídeo desta história"
                        title="Assistir ao vídeo no YouTube"
                        className="min-h-[38px] px-3 sm:px-3.5 rounded-xl bg-[#FC2E5E] hover:bg-[#e11d48] active:scale-95 text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-xs transition-all whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span className="sm:hidden">Vídeo</span>
                        <span className="hidden sm:inline">Assistir Vídeo</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  data-testid="reader-narration-soon"
                  data-no-swipe="true"
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[#E7F1F9]/75 dark:bg-[#112240]/75 border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.14)] px-3 py-1.5 text-xs font-semibold text-[#022359]/65 dark:text-[#94A3B8]"
                >
                  <div className="flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>Narração em breve</span>
                  </div>
                  {canSwitchToVideo && (
                    <button
                      type="button"
                      onClick={handleSwitchToVideo}
                      data-testid="reader-switch-to-video"
                      aria-label="Assistir ao vídeo desta história"
                      title="Assistir ao vídeo no YouTube"
                      className="min-h-[36px] px-3 rounded-xl bg-[#FC2E5E] hover:bg-[#e11d48] active:scale-95 text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-xs transition-all whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>Assistir Vídeo</span>
                    </button>
                  )}
                </div>
              )
            )}

            {/* Quick Video CTA while PDF is loading or failed to load */}
            {(loadingPdf || pdfError) && canSwitchToVideo && (
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={handleSwitchToVideo}
                  data-testid="reader-switch-to-video"
                  aria-label="Assistir ao vídeo desta história"
                  className="min-h-[40px] px-4 rounded-xl bg-[#FC2E5E] hover:bg-[#e11d48] active:scale-95 text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-xs transition-all whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>Assistir Vídeo</span>
                </button>
              </div>
            )}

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
                            : 'w-2.5 bg-[#C4DCF2] dark:bg-[#243B61] hover:bg-[#005EB2]/60 dark:hover:bg-[#3B598A]'
                        }`}
                      />
                    );
                  }
                )
              ) : (
                <div className="w-full max-w-xs h-2 rounded-full bg-[#E7F1F9] dark:bg-[#112240] overflow-hidden">
                  <div
                    className="h-full bg-[#005EB2] dark:bg-[#FBD705] transition-all duration-200"
                    style={{ width: `${(currentPage / totalPages) * 100}%` }}
                  />
                </div>
              )}
            </div>

            {/* Action Buttons: Anterior | TELA CHEIA | Próxima */}
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={goPrev}
                disabled={currentPage <= 1}
                className="min-h-[44px] px-3 sm:px-4 rounded-xl border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] bg-[#E7F1F9] dark:bg-[#112240] text-[#022359] dark:text-[#E2E8F0] font-bold text-xs sm:text-sm inline-flex items-center gap-1 sm:gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed hover:border-[#005EB2] dark:hover:border-[#3B598A] transition-colors whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>Anterior</span>
              </button>

              <button
                type="button"
                onClick={enterFullscreen}
                className="min-h-[44px] px-3.5 sm:px-5 rounded-xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
              >
                <Maximize2 className="w-4 h-4 shrink-0" />
                <span>TELA CHEIA</span>
              </button>

              <button
                type="button"
                onClick={goNext}
                disabled={currentPage >= totalPages}
                className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#005EB2] dark:bg-[#1D6FD6] hover:bg-[#004c91] dark:hover:bg-[#257BE6] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1 sm:gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                <span>Próxima</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <p className="text-center text-[11px] font-semibold text-[#022359]/60 dark:text-[#94A3B8]">
              Deslize o dedo para os lados para virar a página
            </p>
          </div>
        </footer>
      )}

      {/* Embedded Fullscreen Video Player Overlay (preserves exact PDF page & paused audio when closing) */}
      {isVideoOpen && canSwitchToVideo && (
        <VideoPlayerModal
          story={story}
          returnToReader
          onClose={() => setIsVideoOpen(false)}
        />
      )}
    </div>
  );
};
