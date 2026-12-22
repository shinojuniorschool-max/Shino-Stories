/**
 * Pure, testable PDF rendering scale & timeout helpers for fast, memory-safe
 * rendering on iPadOS / iOS Safari and Android tablets.
 */

export const PDF_LOAD_TIMEOUT_MS = 20_000;
export const PDF_WORKER_FALLBACK_TIMEOUT_MS = 8_000;
export const MOBILE_MAX_CANVAS_PIXELS = 2_200_000; // ~8.8 MB RGBA — well under Safari iOS memory cap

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
 * - On mobile / iPad / Safari: caps DPR scale to 1.25–1.5x AND caps total pixel count
 *   to prevent iOS Safari canvas crashes or sluggish page turns.
 * - On desktop: keeps crisp rendering capped cleanly at 1.75x.
 */
export function computeSafePdfRenderDimensions(
  input: PdfRenderScaleInput
): PdfRenderDimensions {
  const safeBaseW = Math.max(1, input.baseWidth);
  const safeBaseH = Math.max(1, input.baseHeight);
  const fitScale = Math.min(
    Math.max(240, input.maxWidth) / safeBaseW,
    Math.max(300, input.maxHeight) / safeBaseH
  );

  const cssWidth = Math.max(1, Math.round(safeBaseW * fitScale));
  const cssHeight = Math.max(1, Math.round(safeBaseH * fitScale));

  const rawDpr =
    Number.isFinite(input.devicePixelRatio) && input.devicePixelRatio > 0
      ? input.devicePixelRatio
      : 1;

  const isMobileOrIpad = isMobileOrIpadDevice(input);
  const isSafari = isAppleSafariEngine(input);

  // Cap DPR tightly on Safari/iPad (1.25x) and Android mobile/tablets (1.45x)
  const maxDpr = isSafari ? 1.25 : isMobileOrIpad ? 1.45 : 1.75;
  let effectiveDpr = Math.min(rawDpr, maxDpr);

  // Enforce a hard pixel budget on mobile/iPad/Safari to guarantee zero Safari OOM
  if (isMobileOrIpad || isSafari) {
    const projectedPixels = cssWidth * effectiveDpr * (cssHeight * effectiveDpr);
    if (projectedPixels > MOBILE_MAX_CANVAS_PIXELS) {
      const shrink = Math.sqrt(MOBILE_MAX_CANVAS_PIXELS / projectedPixels);
      effectiveDpr = Math.max(1, effectiveDpr * shrink);
    }
  }

  const renderScale = fitScale * effectiveDpr;
  const canvasWidth = Math.max(1, Math.round(safeBaseW * renderScale));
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
