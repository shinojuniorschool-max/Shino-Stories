import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { cleanExtractedPdfText } from '../utils/speechHelpers';

// Configure local bundled worker for offline/iframe reliability
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedPdfSummary {
  pageCount: number;
  coverDataUrl: string;
  coverBlob: Blob;
}

export async function closePdfDocument(
  pdf: pdfjsLib.PDFDocumentProxy | null | undefined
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

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Não foi possível gerar a imagem da capa (JPEG).'));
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
  const dataCopy = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
  const pdf = await loadingTask.promise;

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
      throw new Error('Não foi possível inicializar o canvas para extrair a capa.');
    }

    await firstPage.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    const coverDataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const coverBlob = await canvasToJpegBlob(canvas, 0.88);
    return { pageCount, coverDataUrl, coverBlob };
  } finally {
    await closePdfDocument(pdf);
    try {
      await loadingTask.destroy();
    } catch {
      // Ignore already destroyed task
    }
  }
}

export async function openPdfDocument(
  buffer: ArrayBuffer
): Promise<pdfjsLib.PDFDocumentProxy> {
  const dataCopy = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
  return loadingTask.promise;
}

/**
 * Downloads a PDF from a validated http(s) URL (such as Supabase Storage public URL)
 * and opens it with PDF.js without exposing a direct download UI.
 */
export async function openPdfDocumentFromUrl(
  url: string
): Promise<pdfjsLib.PDFDocumentProxy> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('URL de PDF inválida.');
  }
  const response = await fetch(parsed.toString(), { mode: 'cors' });
  if (!response.ok) {
    throw new Error(
      `Não foi possível carregar o PDF (código ${response.status}).`
    );
  }
  const buffer = await response.arrayBuffer();
  return openPdfDocument(buffer);
}

/**
 * Renders a single PDF page sharply into the provided HTMLCanvasElement,
 * fitting inside maxWidth x maxHeight while honoring devicePixelRatio.
 */
export async function renderPdfPageToCanvas(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  maxWidth: number,
  maxHeight: number
): Promise<pdfjsLib.RenderTask> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });

  const fitScale = Math.min(
    Math.max(240, maxWidth) / baseViewport.width,
    Math.max(300, maxHeight) / baseViewport.height
  );

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const renderViewport = page.getViewport({ scale: fitScale * dpr });
  const cssWidth = Math.round(baseViewport.width * fitScale);
  const cssHeight = Math.round(baseViewport.height * fitScale);

  canvas.width = Math.round(renderViewport.width);
  canvas.height = Math.round(renderViewport.height);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;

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

  await renderTask.promise;
  return renderTask;
}

/**
 * Extracts readable text from a PDF page via pdf.js `getTextContent()` for Web Speech API narration.
 * Returns an empty string if the page is image-only (no selectable text).
 */
export async function extractPdfPageText(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNumber: number
): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  const textContent = await page.getTextContent();
  return cleanExtractedPdfText(
    textContent.items as readonly { str?: string; hasEOL?: boolean }[]
  );
}
