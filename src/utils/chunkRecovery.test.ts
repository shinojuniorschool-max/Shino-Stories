import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  clearChunkReloadGuard,
  isChunkLoadError,
  trySingleAutoReload,
  type StorageLike,
} from './chunkRecovery';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('isChunkLoadError identifies dynamic import and chunk loading failures accurately', () => {
  assert.equal(
    isChunkLoadError(
      new TypeError(
        'Failed to fetch dynamically imported module: https://app.vercel.app/assets/StoryReader-abc.js'
      )
    ),
    true
  );
  assert.equal(
    isChunkLoadError(new Error('Loading chunk 42 failed.')),
    true
  );
  assert.equal(
    isChunkLoadError(new Error('Importing a module script failed.')),
    true
  );
  assert.equal(isChunkLoadError({ name: 'ChunkLoadError', message: '' }), true);
  assert.equal(isChunkLoadError(new Error('Cannot read properties of null')), false);
  assert.equal(isChunkLoadError(null), false);
});

test('trySingleAutoReload reloads once and prevents infinite reload loops within cooldown', () => {
  const storage = createMemoryStorage();
  let reloadCount = 0;
  const fakeReload = () => {
    reloadCount += 1;
  };

  const t0 = 1_000_000;
  assert.equal(trySingleAutoReload(storage, fakeReload, t0), true);
  assert.equal(reloadCount, 1);
  assert.equal(storage.getItem(CHUNK_RELOAD_STORAGE_KEY), String(t0));

  // Immediate second failure must NOT reload again
  assert.equal(trySingleAutoReload(storage, fakeReload, t0 + 2000), false);
  assert.equal(reloadCount, 1);

  // After cooldown expires (or after clearChunkReloadGuard), a future deploy can reload once
  assert.equal(
    trySingleAutoReload(storage, fakeReload, t0 + CHUNK_RELOAD_COOLDOWN_MS + 1),
    true
  );
  assert.equal(reloadCount, 2);

  clearChunkReloadGuard(storage);
  assert.equal(storage.getItem(CHUNK_RELOAD_STORAGE_KEY), null);
  assert.equal(trySingleAutoReload(storage, fakeReload, t0 + CHUNK_RELOAD_COOLDOWN_MS + 500), true);
  assert.equal(reloadCount, 3);

  // Without storage, refuses to reload to guarantee no infinite loop
  assert.equal(trySingleAutoReload(null, fakeReload, t0), false);
});
