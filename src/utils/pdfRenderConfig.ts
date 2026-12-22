/**
 * Pure, testable PDF rendering scale, preloading & timeout helpers for instant,
 * memory-safe rendering on high-DPI phones (e.g. S25 Ultra), iPads, and desktops.
 */

export const PDF_LOAD_TIMEOUT_MS = 20_000;
export const PDF_WORKER_FALLBACK_TIMEOUT_MS = 8_000;
export const MOBILE_MAX_CANVAS_PIXELS = 2_200_000; // ~8.8 MB RGBA — well under Safari iOS memory cap
export const MAX_PDF_CANVAS_WIDTH = 1200; // Ultra-sharp yet lightweight on S25 Ultra, iPad & mobile
export const MAX_PDF_RENDER_SCALE = 1.8;
export const MAX_PDF_DPR = 1.75;
export const PDF_PAGE_JPEG_QUALITY = 0.85;
export const MIN_SWIPE_DISTANCE_PX = 55;
export const MIN_SWIPE_HORIZONTAL_RATIO = 1.5;

export interface PdfDeviceInfo {
  viewportWidth: number;
  userAgent: string;
  maxTouchPoints?: number;
}

export interface PdfRenderScaleInput extends PdfDeviceInfo {
  baseWidth: number;
  baseHeight: number;
  maxWidth: number;
  maxHeight: number;
  devicePixelRatio: number;
}

export interface PdfRenderDimensions {
  fitScale: number;
  renderScale: number;
  cssWidth: number;
  cssHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  effectiveDpr: number;
}

/**
 * Detects an intentional horizontal page-turn swipe:
 * Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy) * 1.5
 */
export function detectHorizontalSwipe(
  dx: number,
  dy: number,
  minDistance: number = MIN_SWIPE_DISTANCE_PX
): 'next' | 'prev' | null {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < minDistance || absX <= absY * MIN_SWIPE_HORIZONTAL_RATIO) {
    return null;
  }
  return dx < 0 ? 'next' : 'prev';
}

/**
 * Detects mobile phones, iPads (including iPadOS desktop-class UA), and Safari/WebKit tablets.
 */
export function isMobileOrIpadDevice(info: PdfDeviceInfo): boolean {
  const ua = (info.userAgent || '').toLowerCase();
  const touchPoints = info.maxTouchPoints ?? 0;

  if (/iphone|ipad|ipod|android|mobile|tablet/.test(ua)) {
    return true;
  }
  // iPadOS 13+ reports "Macintosh" in UA with maxTouchPoints > 1
  if (/macintosh/.test(ua) && touchPoints > 1) {
    return true;
  }
  return info.viewportWidth <= 1024;
}

/**
 * Detects Apple iOS/iPadOS/Safari WebKit engines which have strict canvas memory limits.
 */
export function isAppleSafariEngine(info: PdfDeviceInfo): boolean {
  const ua = (info.userAgent || '').toLowerCase();
  const touchPoints = info.maxTouchPoints ?? 0;
  if (/iphone|ipad|ipod/.test(ua)) return true;
  if (/macintosh/.test(ua) && touchPoints > 1) return true;
  return /safari/.test(ua) && !/chrome|crios|android|edg/.test(ua);
}

/**
 * Computes sharp, lightweight PDF canvas dimensions:
 * - Respects real PDF page viewport aspect ratio without distortion.
 * - Caps devicePixelRatio at 1.75 (1.5 on Apple Safari/iPad for extra memory headroom).
 * - Caps pdf.js renderScale at 1.8.
 * - Caps rendered canvas width at 1200px (and caps pixel area on mobile/iPad/Safari).
 */
export function computeSafePdfRenderDimensions(
  input: PdfRenderScaleInput
): PdfRenderDimensions {
  const safeBaseW = Math.max(1, input.baseWidth);
  const safeBaseH = Math.max(1, input.baseHeight);
  const fitScale = Math.min(
    Math.max(120, input.maxWidth) / safeBaseW,
    Math.max(120, input.maxHeight) / safeBaseH
  );

  const cssWidth = Math.max(1, Math.round(safeBaseW * fitScale));
  const cssHeight = Math.max(1, Math.round(safeBaseH * fitScale));

  const rawDpr =
    Number.isFinite(input.devicePixelRatio) && input.devicePixelRatio > 0
      ? input.devicePixelRatio
      : 1;

  const isMobileOrIpad = isMobileOrIpadDevice(input);
  const isSafari = isAppleSafariEngine(input);

  // Cap DPR at 1.75 (1.5 on Safari/iPad) so high-DPI phones (e.g. S25 Ultra) stay fast & crisp
  const maxDpr = isSafari ? 1.5 : MAX_PDF_DPR;
  let effectiveDpr = Math.min(rawDpr, maxDpr);

  let renderScale = Math.min(fitScale * effectiveDpr, MAX_PDF_RENDER_SCALE);
  effectiveDpr = Math.min(effectiveDpr, renderScale / fitScale);

  // Hard cap: rendered canvas width must never exceed 1200px
  if (safeBaseW * renderScale > MAX_PDF_CANVAS_WIDTH) {
    renderScale = MAX_PDF_CANVAS_WIDTH / safeBaseW;
    effectiveDpr = renderScale / fitScale;
  }

  // Enforce a hard pixel budget on mobile/iPad/Safari to guarantee zero OOM
  if (isMobileOrIpad || isSafari) {
    const projectedPixels = safeBaseW * renderScale * (safeBaseH * renderScale);
    if (projectedPixels > MOBILE_MAX_CANVAS_PIXELS) {
      const shrink = Math.sqrt(MOBILE_MAX_CANVAS_PIXELS / projectedPixels);
      renderScale = renderScale * shrink;
      effectiveDpr = renderScale / fitScale;
    }
  }

  const canvasWidth = Math.min(
    MAX_PDF_CANVAS_WIDTH,
    Math.max(1, Math.round(safeBaseW * renderScale))
  );
  const canvasHeight = Math.max(1, Math.round(safeBaseH * renderScale));

  return {
    fitScale,
    renderScale,
    cssWidth,
    cssHeight,
    canvasWidth,
    canvasHeight,
    effectiveDpr,
  };
}

/**
 * Returns the ordered list of adjacent pages to pre-render in the background
 * after displaying `currentPage`: prioritizes `currentPage + 1`, then `currentPage - 1`,
 * skipping out-of-range pages and pages already present in the in-memory cache.
 */
export function getAdjacentPagesToPreload(
  currentPage: number,
  totalPages: number,
  cachedPages: ReadonlyMap<number, unknown> | ReadonlySet<number>
): number[] {
  if (totalPages <= 1) return [];
  const candidates = [currentPage + 1, currentPage - 1];
  const result: number[] = [];

  for (const page of candidates) {
    if (page < 1 || page > totalPages) continue;
    if (cachedPages.has(page)) continue;
    if (!result.includes(page)) {
      result.push(page);
    }
  }

  return result;
}

/**
 * Returns true if an error thrown by pdf.js is an expected cancellation error
 * triggered when the user flips pages quickly.
 */
export function isRenderCancelledError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { name?: unknown; message?: unknown };
  const name = typeof record.name === 'string' ? record.name : '';
  const message = typeof record.message === 'string' ? record.message : '';
  return (
    name === 'RenderingCancelledException' ||
    name === 'AbortException' ||
    message.toLowerCase().includes('cancel')
  );
}

/**
 * Races an async operation against a timeout, always clearing the timer when settled.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  }
}
