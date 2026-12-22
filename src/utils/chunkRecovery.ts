/**
 * Pure, testable recovery helpers to eliminate "reload on first open" errors
 * caused by stale Vite chunks after fresh deployments on Vercel.
 */

export const CHUNK_RELOAD_STORAGE_KEY = 'shino_stories_chunk_reload_v1';
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const CHUNK_ERROR_PATTERNS = [
  'failed to fetch dynamically imported module',
  'loading chunk',
  'chunkloaderror',
  'importing a module script failed',
  'error loading dynamically imported module',
  'unable to preload css',
];

/**
 * Returns true if an error originates from a stale JS/CSS chunk or dynamic import
 * after a new deployment replaced hashed asset filenames.
 */
export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const parts: string[] = [];

  if (error instanceof Error) {
    if (error.name) parts.push(error.name);
    if (error.message) parts.push(error.message);
  } else if (typeof error === 'string') {
    parts.push(error);
  } else if (typeof error === 'object') {
    const record = error as { name?: unknown; message?: unknown };
    if (typeof record.name === 'string') parts.push(record.name);
    if (typeof record.message === 'string') parts.push(record.message);
  }

  const combined = parts.join(' ').toLowerCase();
  if (!combined) return false;

  return CHUNK_ERROR_PATTERNS.some((pattern) => combined.includes(pattern));
}

function getSafeSessionStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore SecurityError in private mode / restricted WebViews
  }
  return null;
}

/**
 * Triggers a single automatic page reload protected by sessionStorage so
 * stale chunk errors self-heal once without ever entering a reload loop.
 * Returns true if a reload was initiated, false if already attempted recently.
 */
export function trySingleAutoReload(
  storage: StorageLike | null = getSafeSessionStorage(),
  reloadFn: () => void = () => {
    if (typeof window !== 'undefined' && window.location) {
      window.location.reload();
    }
  },
  nowMs: number = Date.now()
): boolean {
  if (!storage) {
    // Without sessionStorage we cannot guard against loops, so avoid infinite reload
    return false;
  }

  try {
    const previousRaw = storage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    if (previousRaw) {
      const previousTs = Number(previousRaw);
      if (
        !Number.isFinite(previousTs) ||
        nowMs - previousTs < CHUNK_RELOAD_COOLDOWN_MS
      ) {
        return false;
      }
    }
    storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(nowMs));
  } catch {
    return false;
  }

  try {
    reloadFn();
    return true;
  } catch {
    return false;
  }
}

/**
 * Clears the sessionStorage reload guard once the app has booted cleanly,
 * so a future deployment later in the same tab session can also self-heal once.
 */
export function clearChunkReloadGuard(
  storage: StorageLike | null = getSafeSessionStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Installs Vite's `vite:preloadError` listener and requests fresh Service Worker
 * updates on boot so users never get stuck on cached assets after a Vercel deploy.
 */
export function installDeployRecoveryListeners(): void {
  if (typeof window === 'undefined') return;

  try {
    window.addEventListener('vite:preloadError', (event) => {
      if (trySingleAutoReload()) {
        event.preventDefault();
      }
    });
  } catch {
    // Ignore listener errors on older WebViews
  }

  // After a stable boot, clear the one-shot reload flag for future deploys
  try {
    window.setTimeout(() => {
      clearChunkReloadGuard();
    }, 6000);
  } catch {
    // Ignore timer errors
  }

  // Proactively check for updated Service Worker registrations (safe no-op if unsupported)
  try {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      navigator.serviceWorker
    ) {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          for (const reg of registrations) {
            reg.update().catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }
  } catch {
    // Ignore SW errors in restricted browsers / iframes
  }
}
