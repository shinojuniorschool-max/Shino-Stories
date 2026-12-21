import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGE_TURN_SOUND_STORAGE_KEY,
  computePaperEnvelopeGain,
  getPageTurnAcousticProfile,
  loadPageTurnSoundPreference,
  playPageTurnSound,
  savePageTurnSoundPreference,
  unlockPageTurnAudio,
  type StorageLike,
} from './pageTurnSound';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
  };
}

test('page-turn sound preference defaults to enabled and persists mute/unmute accurately', () => {
  const storage = createMemoryStorage();
  assert.equal(loadPageTurnSoundPreference(storage), true);

  savePageTurnSoundPreference(false, storage);
  assert.equal(storage.getItem(PAGE_TURN_SOUND_STORAGE_KEY), 'false');
  assert.equal(loadPageTurnSoundPreference(storage), false);

  savePageTurnSoundPreference(true, storage);
  assert.equal(storage.getItem(PAGE_TURN_SOUND_STORAGE_KEY), 'true');
  assert.equal(loadPageTurnSoundPreference(storage), true);

  // Unexpected or missing storage values gracefully default to true
  const corrupt = createMemoryStorage({
    [PAGE_TURN_SOUND_STORAGE_KEY]: 'unexpected',
  });
  assert.equal(loadPageTurnSoundPreference(corrupt), true);
  assert.equal(loadPageTurnSoundPreference(null), true);
});

test('acoustic profile stays short (~0.23-0.25s) and gentle for both directions', () => {
  const next = getPageTurnAcousticProfile('next');
  const prev = getPageTurnAcousticProfile('prev');

  assert.ok(next.durationSec >= 0.2 && next.durationSec <= 0.3);
  assert.ok(prev.durationSec >= 0.2 && prev.durationSec <= 0.3);
  assert.ok(next.peakGain > 0 && next.peakGain <= 0.2);
  assert.ok(prev.peakGain > 0 && prev.peakGain <= 0.2);
  assert.notEqual(next.startFreqHz, prev.startFreqHz);
});

test('paper envelope starts at 0, peaks softly in the middle, and settles cleanly to 0', () => {
  assert.equal(computePaperEnvelopeGain(0), 0);
  assert.ok(computePaperEnvelopeGain(0.25) > 0.7);
  assert.equal(computePaperEnvelopeGain(1), 0);
  assert.equal(computePaperEnvelopeGain(-0.5), 0);
  assert.equal(computePaperEnvelopeGain(1.5), 0);
});

test('playPageTurnSound and unlockPageTurnAudio safely no-op outside browser AudioContext', () => {
  assert.doesNotThrow(() => {
    unlockPageTurnAudio();
    playPageTurnSound('next');
    playPageTurnSound('prev');
  });
});
