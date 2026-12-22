/**
 * Pure, testable polyfill installers and safe browser storage helpers
 * for broad compatibility with older tablets & mobile browsers
 * (iPadOS 13–16 Safari/Chrome, Android WebView / Chrome 80+).
 */

export interface PolyfillTarget {
  globalThis?: unknown;
  Promise?: typeof Promise & {
    withResolvers?: <T>() => {
      promise: Promise<T>;
      resolve: (value: T | PromiseLike<T>) => void;
      reject: (reason?: unknown) => void;
    };
  };
  Object?: typeof Object & {
    hasOwn?: (obj: object, prop: PropertyKey) => boolean;
  };
  Array?: typeof Array;
  structuredClone?: <T>(value: T) => T;
  crypto?: {
    randomUUID?: () => string;
    getRandomValues?: <T extends ArrayBufferView>(array: T) => T;
  };
}

/**
 * Resolves the global object even in environments where `globalThis` is missing.
 */
export function resolveGlobalObject(): Record<string, unknown> {
  if (typeof globalThis !== 'undefined') {
    return globalThis as unknown as Record<string, unknown>;
  }
  if (typeof self !== 'undefined') {
    return self as unknown as Record<string, unknown>;
  }
  if (typeof window !== 'undefined') {
    return window as unknown as Record<string, unknown>;
  }
  if (typeof global !== 'undefined') {
    return global as unknown as Record<string, unknown>;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    return Function('return this')() as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * Generates an RFC 4122 version 4 UUID string using `crypto.getRandomValues` when available,
 * falling back cleanly to `Math.random` + `Date.now` on older devices without Web Crypto.
 */
export function generateFallbackUUID(
  getRandomValues?: <T extends ArrayBufferView>(array: T) => T
): string {
  try {
    if (typeof getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      let hex = '';
      for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, '0');
      }
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
        12,
        16
      )}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
    }
  } catch {
    // Fall through to Date.now + Math.random implementation
  }

  let timestamp = Date.now();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (timestamp + Math.random() * 16) % 16 | 0;
    timestamp = Math.floor(timestamp / 16);
    const val = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return val.toString(16);
  });
}

/**
 * Simple JSON-based structuredClone fallback for environments lacking native structuredClone.
 */
export function fallbackStructuredClone<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T;
  }
  if (value instanceof Uint8Array) {
    return new Uint8Array(value) as unknown as T;
  }
  if (value instanceof ArrayBuffer) {
    return value.slice(0) as unknown as T;
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Installs missing modern JS APIs onto the given global target without overriding
 * existing native implementations. Every step is isolated in try/catch.
 */
export function installLegacyPolyfills(target?: Record<string, unknown>): void {
  const g = (target ?? resolveGlobalObject()) as Record<string, unknown> &
    PolyfillTarget;

  // 1. globalThis
  try {
    if (typeof g.globalThis === 'undefined') {
      g.globalThis = g;
    }
  } catch {
    // Ignore non-writable global
  }

  // 2. Promise.withResolvers (ES2024 — required by pdfjs-dist on iOS 13–16 / Chrome < 119)
  try {
    const PromiseCtor = g.Promise;
    if (PromiseCtor && typeof PromiseCtor.withResolvers !== 'function') {
      PromiseCtor.withResolvers = function withResolvers<T>() {
        let resolve!: (value: T | PromiseLike<T>) => void;
        let reject!: (reason?: unknown) => void;
        const promise = new PromiseCtor<T>((res, rej) => {
          resolve = res;
          reject = rej;
        });
        return { promise, resolve, reject };
      };
    }
  } catch {
    // Ignore read-only Promise
  }

  // 3. Object.hasOwn (ES2022 — missing in Safari < 15.4 / Chrome < 93)
  try {
    const ObjectCtor = g.Object;
    if (ObjectCtor && typeof ObjectCtor.hasOwn !== 'function') {
      ObjectCtor.hasOwn = function hasOwn(
        obj: object,
        prop: PropertyKey
      ): boolean {
        if (obj === null || obj === undefined) {
          throw new TypeError('Cannot convert undefined or null to object');
        }
        return Object.prototype.hasOwnProperty.call(Object(obj), prop);
      };
    }
  } catch {
    // Ignore read-only Object
  }

  // 4. Array.prototype.at (ES2022 — missing in Safari < 15.4 / Chrome < 92)
  try {
    const ArrayCtor = g.Array;
    if (
      ArrayCtor &&
      ArrayCtor.prototype &&
      typeof ArrayCtor.prototype.at !== 'function'
    ) {
      Object.defineProperty(ArrayCtor.prototype, 'at', {
        value: function at<T>(this: T[], index: number): T | undefined {
          const len = this.length >>> 0;
          let relativeIndex = Number(index);
          if (Number.isNaN(relativeIndex) || relativeIndex === 0) {
            relativeIndex = 0;
          } else {
            relativeIndex = Math.trunc(relativeIndex);
          }
          const k = relativeIndex >= 0 ? relativeIndex : len + relativeIndex;
          if (k < 0 || k >= len) return undefined;
          return this[k];
        },
        writable: true,
        enumerable: false,
        configurable: true,
      });
    }
  } catch {
    // Ignore read-only Array.prototype
  }

  // 5. structuredClone (missing in Safari < 15.4 / Chrome < 98)
  try {
    if (typeof g.structuredClone !== 'function') {
      g.structuredClone = fallbackStructuredClone;
    }
  } catch {
    // Ignore read-only global
  }

  // 6. crypto.randomUUID (missing in Safari < 15.4 / Chrome < 92 / insecure HTTP origins)
  try {
    if (!g.crypto) {
      g.crypto = {};
    }
    if (typeof g.crypto.randomUUID !== 'function') {
      const boundGetRandomValues =
        typeof g.crypto.getRandomValues === 'function'
          ? g.crypto.getRandomValues.bind(g.crypto)
          : undefined;
      g.crypto.randomUUID = () => generateFallbackUUID(boundGetRandomValues);
    }
  } catch {
    // Ignore read-only crypto object on restricted WebViews
  }
}

/**
 * Safe localStorage / sessionStorage helpers that protect against SecurityError
 * (Safari Private Mode, restricted Android WebViews, or sandboxed iframes).
 */
export function safeGetStorage(
  kind: 'local' | 'session' = 'local'
): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage =
      kind === 'session' ? window.sessionStorage : window.localStorage;
    return storage ?? null;
  } catch {
    return null;
  }
}

export function safeStorageGetItem(
  key: string,
  kind: 'local' | 'session' = 'local'
): string | null {
  try {
    const storage = safeGetStorage(kind);
    if (!storage) return null;
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSetItem(
  key: string,
  value: string,
  kind: 'local' | 'session' = 'local'
): boolean {
  try {
    const storage = safeGetStorage(kind);
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeStorageRemoveItem(
  key: string,
  kind: 'local' | 'session' = 'local'
): boolean {
  try {
    const storage = safeGetStorage(kind);
    if (!storage) return false;
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
