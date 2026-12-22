import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fallbackStructuredClone,
  generateFallbackUUID,
  installLegacyPolyfills,
  safeStorageGetItem,
  safeStorageRemoveItem,
  safeStorageSetItem,
} from './polyfills';
import { shouldUseExternalModuleWorker } from '../services/pdfService';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

test('installLegacyPolyfills installs globalThis, Promise.withResolvers, Object.hasOwn, Array.prototype.at, structuredClone, and crypto.randomUUID', async () => {
  class LegacyPromise<T> extends Promise<T> {}
  const LegacyObject = function LegacyObject() {} as unknown as typeof Object & {
    hasOwn?: (obj: object, prop: PropertyKey) => boolean;
  };
  class LegacyArray<T> extends Array<T> {}
  // Explicitly strip modern APIs from our mock legacy environment
  (LegacyPromise as unknown as Record<string, unknown>).withResolvers = undefined;
  (LegacyObject as unknown as Record<string, unknown>).hasOwn = undefined;
  (LegacyArray.prototype as unknown as Record<string, unknown>).at = undefined;

  const mockGlobal: Record<string, unknown> = {
    Promise: LegacyPromise,
    Object: LegacyObject,
    Array: LegacyArray,
    crypto: {},
  };

  installLegacyPolyfills(mockGlobal);

  // 1. globalThis
  assert.equal(mockGlobal.globalThis, mockGlobal);

  // 2. Promise.withResolvers
  const withResolvers = (
    mockGlobal.Promise as typeof Promise & {
      withResolvers: <T>() => {
        promise: Promise<T>;
        resolve: (v: T) => void;
        reject: (e?: unknown) => void;
      };
    }
  ).withResolvers;
  assert.equal(typeof withResolvers, 'function');
  const deferred = withResolvers<string>();
  deferred.resolve('shino-ok');
  assert.equal(await deferred.promise, 'shino-ok');

  // 3. Object.hasOwn
  assert.equal(typeof LegacyObject.hasOwn, 'function');
  const proto = { inherited: true };
  const child = Object.create(proto) as { own?: number };
  child.own = 42;
  assert.equal(LegacyObject.hasOwn!(child, 'own'), true);
  assert.equal(LegacyObject.hasOwn!(child, 'inherited'), false);

  // 4. Array.prototype.at
  const arr = new LegacyArray('a', 'b', 'c');
  assert.equal(typeof arr.at, 'function');
  assert.equal(arr.at(0), 'a');
  assert.equal(arr.at(-1), 'c');
  assert.equal(arr.at(-2), 'b');
  assert.equal(arr.at(99), undefined);
  assert.equal(arr.at(-99), undefined);

  // 5. structuredClone
  const cloneFn = mockGlobal.structuredClone as <T>(v: T) => T;
  assert.equal(typeof cloneFn, 'function');
  const nested = { title: 'Gibi', pages: [1, 2, 3], meta: { free: true } };
  const cloned = cloneFn(nested);
  assert.deepEqual(cloned, nested);
  assert.notEqual(cloned, nested);
  assert.notEqual(cloned.meta, nested.meta);

  // 6. crypto.randomUUID
  const cryptoObj = mockGlobal.crypto as { randomUUID: () => string };
  assert.equal(typeof cryptoObj.randomUUID, 'function');
  const id1 = cryptoObj.randomUUID();
  const id2 = cryptoObj.randomUUID();
  assert.match(id1, UUID_V4_REGEX);
  assert.match(id2, UUID_V4_REGEX);
  assert.notEqual(id1, id2);
});

test('generateFallbackUUID works both with and without getRandomValues', () => {
  const withoutCrypto = generateFallbackUUID(undefined);
  assert.match(withoutCrypto, UUID_V4_REGEX);

  const deterministicRng = <T extends ArrayBufferView>(arr: T): T => {
    const view = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    for (let i = 0; i < view.length; i++) view[i] = i + 1;
    return arr;
  };
  const withCrypto = generateFallbackUUID(deterministicRng);
  assert.match(withCrypto, UUID_V4_REGEX);
});

test('fallbackStructuredClone handles primitives, null, undefined, Date, and Uint8Array safely', () => {
  assert.equal(fallbackStructuredClone(null), null);
  assert.equal(fallbackStructuredClone(undefined), undefined);
  assert.equal(fallbackStructuredClone('abc'), 'abc');

  const now = new Date('2026-12-22T10:00:00.000Z');
  const clonedDate = fallbackStructuredClone(now);
  assert.equal(clonedDate.getTime(), now.getTime());
  assert.notEqual(clonedDate, now);

  const bytes = new Uint8Array([10, 20, 30]);
  const clonedBytes = fallbackStructuredClone(bytes);
  assert.deepEqual(Array.from(clonedBytes), [10, 20, 30]);
  assert.notEqual(clonedBytes, bytes);
});

test('safe storage helpers never throw when window/localStorage/sessionStorage are absent', () => {
  assert.equal(safeStorageGetItem('missing-key', 'local'), null);
  assert.equal(safeStorageSetItem('k', 'v', 'local'), false);
  assert.equal(safeStorageRemoveItem('k', 'local'), false);
  assert.equal(safeStorageGetItem('missing-key', 'session'), null);
  assert.equal(safeStorageSetItem('k', 'v', 'session'), false);
  assert.equal(safeStorageRemoveItem('k', 'session'), false);
});

test('shouldUseExternalModuleWorker returns false for legacy iPadOS 13–16 Safari and Android Chrome 80', () => {
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const originalWorker = (globalThis as Record<string, unknown>).Worker;

  try {
    (globalThis as Record<string, unknown>).window = {};
    (globalThis as Record<string, unknown>).Worker = function MockWorker() {};

    const ipadSafari13 =
      'Mozilla/5.0 (iPad; CPU OS 13_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.2 Mobile/15E148 Safari/604.1';
    const ipadSafari16 =
      'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
    const androidChrome80 =
      'Mozilla/5.0 (Linux; Android 9; SM-T510) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/80.0.3987.149 Safari/537.36';
    const modernChrome130 =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
    const modernSafari18 =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

    assert.equal(shouldUseExternalModuleWorker(ipadSafari13), false);
    assert.equal(shouldUseExternalModuleWorker(ipadSafari16), false);
    assert.equal(shouldUseExternalModuleWorker(androidChrome80), false);
    assert.equal(shouldUseExternalModuleWorker(modernChrome130), true);
    assert.equal(shouldUseExternalModuleWorker(modernSafari18), true);
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
    if (originalWorker === undefined) {
      delete (globalThis as Record<string, unknown>).Worker;
    } else {
      (globalThis as Record<string, unknown>).Worker = originalWorker;
    }
  }
});
