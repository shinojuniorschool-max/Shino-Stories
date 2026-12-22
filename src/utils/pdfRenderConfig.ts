/**
 * Pure, testable PDF rendering scale & timeout helpers for fast, memory-safe
 * rendering on iPadOS / iOS Safari and Android tablets.
 */

export const PDF_LOAD_TIMEOUT_MS = 20_000;
export const PDF_WORKER_FALLBACK_TIMEOUT_MS = 8_000;
export const MOBILE_MAX_CANVAS_PIXELS = 2_200_000; // ~8.8 MB RGBA — well under Safari iOS memory cap
export const MAX_PDF_CANVAS_WIDTH = 1400; // Prevents blank-canvas OOM on older iPads/Safari
export const MAX_PDF_DPR = 1.5;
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
 * Computes memory-safe PDF canvas dimensions:
 * - Respects devicePixelRatio with a hard ceiling of 1.5x (1.25x on Safari/iPad, 1.45x on Android mobile/tablet).
 * - Caps rendered canvas width to at most 1400px (and caps total pixel area on mobile/iPad/Safari)
 *   to prevent blank-canvas Safari OOM on older iPads while preserving exact page aspect ratio.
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

  // Respect devicePixelRatio capped at 1.5 globally (1.25 on Safari/iPad, 1.45 on Android mobile/tablet)
  const maxDpr = isSafari ? 1.25 : isMobileOrIpad ? 1.45 : MAX_PDF_DPR;
  let effectiveDpr = Math.min(rawDpr, maxDpr);

  let renderScale = fitScale * effectiveDpr;

  // Hard cap: rendered canvas width must never exceed 1400px
  if (safeBaseW * renderScale > MAX_PDF_CANVAS_WIDTH) {
    renderScale = MAX_PDF_CANVAS_WIDTH / safeBaseW;
    effectiveDpr = renderScale / fitScale;
  }

  // Enforce a hard pixel budget on mobile/iPad/Safari to guarantee zero Safari OOM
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
