/**
 * Fresh catalog & no-cache helpers for iOS/iPadOS Safari PWA reliability.
 * Ensures Supabase REST queries bypass both Workbox and WebKit HTTP disk caches,
 * and throttles automatic foreground refreshes cleanly.
 */

export const SUPABASE_API_NOCACHE_PATTERN =
  /^https:\/\/[^/]+\.supabase\.co\/(rest|auth|realtime|functions)\/.*/i;

export const DEFAULT_FOREGROUND_REFRESH_COOLDOWN_MS = 3000;

/**
 * Checks whether a URL targets a Supabase API endpoint (PostgREST, Auth, Realtime, Functions)
 * that must never be served from cache.
 */
export function isSupabaseApiUrl(url: string): boolean {
  return SUPABASE_API_NOCACHE_PATTERN.test(url.trim());
}

/**
 * Wraps the global fetch function to enforce `cache: 'no-store'` on every request,
 * preventing iOS/iPadOS Safari standalone PWAs from serving stale Supabase REST JSON.
 */
export function createNoCacheFetch(
  baseFetch: typeof fetch = globalThis.fetch
): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const nextInit: RequestInit = {
      ...init,
      cache: 'no-store',
    };
    return baseFetch(input, nextInit);
  };
}

/**
 * Determines whether an automatic foreground refresh (visibilitychange / focus / pageshow)
 * should run now, avoiding duplicate burst fetches while always refreshing after returning
 * to the app on iPad/iPhone PWA.
 */
export function shouldTriggerForegroundRefresh(
  lastRefreshAtMs: number,
  nowMs: number,
  minIntervalMs: number = DEFAULT_FOREGROUND_REFRESH_COOLDOWN_MS,
  isDocumentHidden: boolean = false
): boolean {
  if (isDocumentHidden) return false;
  if (!Number.isFinite(lastRefreshAtMs) || lastRefreshAtMs <= 0) return true;
  return nowMs - lastRefreshAtMs >= Math.max(0, minIntervalMs);
}
