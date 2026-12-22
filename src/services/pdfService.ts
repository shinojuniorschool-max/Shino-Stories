import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { cleanExtractedPdfText } from '../utils/speechHelpers';
import {
  computeSafePdfRenderDimensions,
  PDF_LOAD_TIMEOUT_MS,
  PDF_WORKER_FALLBACK_TIMEOUT_MS,
  withTimeout,
} from '../utils/pdfRenderConfig';

export type { PDFDocumentProxy, RenderTask };
export { PDF_LOAD_TIMEOUT_MS };

type PdfJsModule = typeof import('pdfjs-dist/legacy/build/pdf.mjs');

interface GlobalWithPdfWorker {
  pdfjsWorker?: {
    WorkerMessageHandler?: unknown;
  };
}

let cachedPdfJsPromise: Promise<PdfJsModule> | null = null;
let workerFallbackActivated = false;

/**
 * Detects whether the current browser reliably supports ES Module Web Workers
 * with modern JS features required by the external pdf.worker.min.mjs file.
 * Older Safari/iPadOS (13–16) and older Android Chrome/WebView (< 119) can fail
 * inside external module workers because main-thread polyfills do not run in workers;
 * for those devices we seamlessly use the Vite-transpiled legacy fake-worker fallback.
 */
export function shouldUseExternalModuleWorker(userAgent?: string): boolean {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return false;
  }

  // Only allow un-polyfilled external module worker when Promise.withResolvers is native
  // or browser is a recent Chrome/Safari engine that supports module workers + ES2022 cleanly.
  const ua = (
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();

  // Detect iOS / iPadOS Safari & WebKit (< 17.4 lacks native Promise.withResolvers inside workers)
  const isAppleWebKit =
    (/iphone|ipad|ipod/.test(ua) ||
      (/macintosh/.test(ua) &&
        typeof navigator !== 'undefined' &&
        navigator.maxTouchPoints > 1)) ||
    (/safari/.test(ua) && !/chrome|crios|android/.test(ua));

  if (isAppleWebKit) {
    const versionMatch = ua.match(/version\/(\d+)(?:\.(\d+))?/);
    const osMatch = ua.match(/os (\d+)_(\d+)/);
    const major = versionMatch
      ? Number(versionMatch[1])
      : osMatch
      ? Number(osMatch[1])
      : 0;
    const minor = versionMatch
      ? Number(versionMatch[2] || 0)
      : osMatch
      ? Number(osMatch[2] || 0)
      : 0;
    if (major < 17 || (major === 17 && minor < 4)) {
      return false;
    }
  }

  // Older Android Chrome / WebView (< 119 lacks Promise.withResolvers in worker scope)
  const chromeMatch = ua.match(/(?:chrome|crios)\/(\d+)/);
  if (chromeMatch) {
    const chromeMajor = Number(chromeMatch[1]);
    if (chromeMajor > 0 && chromeMajor < 119) {
      return false;
    }
  }

  return true;
}

/**
 * Loads the Vite-transpiled legacy PDF.js worker module onto globalThis.pdfjsWorker
 * so PDF.js runs cleanly in main-thread fallback mode on Safari 13–16 / Android WebView 80+.
 */
async function activateMainThreadWorkerFallback(
  pdfjsLib: PdfJsModule
): Promise<void> {
  if (workerFallbackActivated) return;
  const workerMod = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  const g = globalThis as unknown as GlobalWithPdfWorker;
  g.pdfjsWorker = {
    WorkerMessageHandler: workerMod.WorkerMessageHandler,
  };
  // Keep a valid string so PDFWorker.workerSrc getter never throws
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs-legacy-main-thread';
  }
  workerFallbackActivated = true;
}

/**
 * Lazily loads pdfjs-dist (legacy build) ONLY when a user opens a comic or uploads a PDF.
 * Never runs on initial page load so the home screen stays fast and resilient on older tablets.
 */
async function loadPdfJs(): Promise<PdfJsModule> {
  if (!cachedPdfJsPromise) {
    cachedPdfJsPromise = (async () => {
      const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');

      if (shouldUseExternalModuleWorker()) {
        try {
          const workerUrlMod = await import(
            'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
          );
          pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
        } catch {
          await activateMainThreadWorkerFallback(pdfjsLib);
        }
      } else {
        await activateMainThreadWorkerFallback(pdfjsLib);
      }

      return pdfjsLib;
    })().catch((err) => {
      // Clear cache on failure so the user can retry cleanly
      cachedPdfJsPromise = null;
      throw err;
    });
  }
  return cachedPdfJsPromise;
}

/**
 * Opens a PDF document from Uint8Array data, automatically retrying with the
 * main-thread legacy worker fallback if an external Web Worker fails or hangs on Safari/WebKit.
 */
async function getPdfDocumentWithFallback(
  buffer: ArrayBuffer
): Promise<{
  pdf: PDFDocumentProxy;
  destroyTask: () => Promise<void>;
}> {
  const pdfjsLib = await loadPdfJs();

  const tryOpen = async (workerTimeoutMs?: number) => {
    const dataCopy = new Uint8Array(buffer.slice(0));
    const loadingTask = pdfjsLib.getDocument({
      data: dataCopy,
      useWorkerFetch: false,
    });

    const openPromise = loadingTask.promise;
    const pdf = workerTimeoutMs
      ? await withTimeout(
          openPromise,
          workerTimeoutMs,
          'PDF worker initialization timed out.'
        ).catch(async (err) => {
          try {
            await loadingTask.destroy();
          } catch {
            // Ignore cleanup errors on timed-out worker task
          }
          throw err;
        })
      : await openPromise;

    return {
      pdf,
      destroyTask: async () => {
        try {
          await loadingTask.destroy();
        } catch {
          // Ignore already destroyed task
        }
      },
    };
  };

  try {
    // If external Web Worker is active, give it a strict timeout so Safari never hangs silently
    return await tryOpen(
      workerFallbackActivated ? undefined : PDF_WORKER_FALLBACK_TIMEOUT_MS
    );
  } catch (firstErr) {
    if (!workerFallbackActivated) {
      try {
        await activateMainThreadWorkerFallback(pdfjsLib);
        return await tryOpen();
      } catch {
        // Re-throw the original error if fallback also fails (e.g. corrupt PDF)
      }
    }
    throw firstErr;
  }
}

export interface ParsedPdfSummary {
  pageCount: number;
  coverDataUrl: string;
  coverBlob: Blob;
}

export async function closePdfDocument(
  pdf: PDFDocumentProxy | null | undefined
): Promise<void> {
  if (!pdf) return;
  try {
    const maybeDestroyable = pdf as unknown as {
      destroy?: () => Promise<void>;
      cleanup?: () => Promise<void>;
    };
    if (typeof maybeDestroyable.destroy === 'function') {
      await maybeDestroyable.destroy();
    } else if (typeof maybeDestroyable.cleanup === 'function') {
      await maybeDestroyable.cleanup();
    }
  } catch {
    // Ignore cleanup errors on already closed document
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1] ?? '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  coverDataUrl: string,
  quality = 0.88
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      try {
        resolve(dataUrlToBlob(coverDataUrl));
      } catch {
        reject(new Error('Não foi possível gerar a imagem da capa (JPEG).'));
      }
      return;
    }

    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          try {
            resolve(dataUrlToBlob(coverDataUrl));
          } catch {
            reject(
              new Error('Não foi possível gerar a imagem da capa (JPEG).')
            );
          }
        }
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Loads a PDF ArrayBuffer, counts its pages, and renders Page 1 into a JPEG Blob + Data URL
 * to serve as the automatic book cover in Supabase Storage ("comics" bucket).
 */
export async function extractPdfMetadataAndCover(
  buffer: ArrayBuffer
): Promise<ParsedPdfSummary> {
  const { pdf, destroyTask } = await getPdfDocumentWithFallback(buffer);

  try {
    const pageCount = pdf.numPages;
    const firstPage = await pdf.getPage(1);
    const unscaledViewport = firstPage.getViewport({ scale: 1 });
    const targetWidth = 480;
    const scale = targetWidth / unscaledViewport.width;
    const viewport = firstPage.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error(
        'Não foi possível inicializar o canvas para extrair a capa.'
      );
    }

    await firstPage.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    const coverDataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const coverBlob = await canvasToJpegBlob(canvas, coverDataUrl, 0.88);
    return { pageCount, coverDataUrl, coverBlob };
  } finally {
    await closePdfDocument(pdf);
    await destroyTask();
  }
}

export async function openPdfDocument(
  buffer: ArrayBuffer
): Promise<PDFDocumentProxy> {
  const { pdf } = await getPdfDocumentWithFallback(buffer);
  return pdf;
}

/**
 * Downloads a PDF from a validated http(s) URL (such as Supabase Storage public URL)
 * and opens it with lazy-loaded PDF.js, enforcing a 20s timeout so Safari/iPad never hangs.
 */
export async function openPdfDocumentFromUrl(
  url: string,
  timeoutMs: number = PDF_LOAD_TIMEOUT_MS
): Promise<PDFDocumentProxy> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('URL de PDF inválida.');
  }

  let controller: AbortController | null = null;
  let fetchAbortTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      fetchAbortTimer = setTimeout(() => {
        try {
          controller?.abort();
        } catch {
          // Ignore abort errors
        }
      }, timeoutMs);
    }
  } catch {
    controller = null;
  }

  const loadFlow = async (): Promise<PDFDocumentProxy> => {
    const response = await fetch(parsed.toString(), {
      mode: 'cors',
      signal: controller?.signal,
    });
    if (!response.ok) {
      throw new Error(
        `Não foi possível carregar o PDF (código ${response.status}).`
      );
    }
    const buffer = await response.arrayBuffer();
    return openPdfDocument(buffer);
  };

  try {
    return await withTimeout(
      loadFlow(),
      timeoutMs,
      'O carregamento do gibi demorou mais de 20 segundos. Verifique sua conexão e toque em "Tentar novamente".'
    );
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'O carregamento do gibi demorou mais de 20 segundos. Verifique sua conexão e toque em "Tentar novamente".'
      );
    }
    throw err;
  } finally {
    if (fetchAbortTimer !== null) {
      clearTimeout(fetchAbortTimer);
    }
  }
}

/**
 * Renders a single PDF page sharply into an offscreen HTMLCanvasElement
 * (capped at 1200px width, 1.8x scale, 1.75 DPR), exports a lightweight JPEG (0.85)
 * data URL for instant 0ms in-memory caching, and immediately frees canvas memory.
 */
export interface RenderedPdfPageImage {
  dataUrl: string;
  width: number;
  height: number;
}

export async function renderPdfPageToImageUrl(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  maxWidth: number,
  maxHeight: number,
  options?: {
    onTaskCreated?: (task: RenderTask) => void;
    jpegQuality?: number;
  }
): Promise<RenderedPdfPageImage> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });

  const dims = computeSafePdfRenderDimensions({
    baseWidth: baseViewport.width,
    baseHeight: baseViewport.height,
    maxWidth,
    maxHeight,
    devicePixelRatio:
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1024,
    userAgent:
      typeof navigator !== 'undefined' ? navigator.userAgent || '' : '',
    maxTouchPoints:
      typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
  });

  const renderViewport = page.getViewport({ scale: dims.renderScale });
  const width = Math.max(1, Math.round(renderViewport.width));
  const height = Math.max(1, Math.round(renderViewport.height));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    throw new Error('Canvas indisponível para renderizar o gibi.');
  }

  // Paint crisp white page background before JPEG export (JPEG has no alpha channel)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const renderTask = page.render({
    canvasContext: ctx,
    viewport: renderViewport,
    canvas,
  });

  // Expose RenderTask BEFORE awaiting so fast page flips can cancel it mid-render
  options?.onTaskCreated?.(renderTask);

  try {
    await renderTask.promise;
    const dataUrl = canvas.toDataURL(
      'image/jpeg',
      options?.jpegQuality ?? 0.85
    );
    return { dataUrl, width, height };
  } finally {
    // Release offscreen canvas backing buffer immediately to prevent mobile/iPad RAM accumulation
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Renders a single PDF page sharply into the provided HTMLCanvasElement,
 * capping render width (1200px), scale (1.8x), and DPR (1.75) for speed & safety.
 */
export async function renderPdfPageToCanvas(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  maxWidth: number,
  maxHeight: number,
  onTaskCreated?: (task: RenderTask) => void
): Promise<RenderTask> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });

  const dims = computeSafePdfRenderDimensions({
    baseWidth: baseViewport.width,
    baseHeight: baseViewport.height,
    maxWidth,
    maxHeight,
    devicePixelRatio:
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1024,
    userAgent:
      typeof navigator !== 'undefined' ? navigator.userAgent || '' : '',
    maxTouchPoints:
      typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
  });

  const renderViewport = page.getViewport({ scale: dims.renderScale });

  canvas.width = Math.max(1, Math.round(renderViewport.width));
  canvas.height = Math.max(1, Math.round(renderViewport.height));
  canvas.style.removeProperty('width');
  canvas.style.removeProperty('height');

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas indisponível para renderizar o gibi.');
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const renderTask = page.render({
    canvasContext: ctx,
    viewport: renderViewport,
    canvas,
  });

  onTaskCreated?.(renderTask);

  await renderTask.promise;
  return renderTask;
}

/**
 * Extracts readable text from a PDF page via pdf.js `getTextContent()` for Web Speech API narration.
 * Returns an empty string if the page is image-only (no selectable text).
 */
export async function extractPdfPageText(
  pdf: PDFDocumentProxy,
  pageNumber: number
): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  const textContent = await page.getTextContent();
  return cleanExtractedPdfText(
    textContent.items as readonly { str?: string; hasEOL?: boolean }[]
  );
}
