import test from 'node:test';
import assert from 'node:assert/strict';
import { lockBodyScroll, type ScrollLockTarget } from './bodyScrollLock';

test('lockBodyScroll sets overflow hidden and restores previous value on unlock', () => {
  const fakeBody: ScrollLockTarget = { style: { overflow: '' } };

  const unlock = lockBodyScroll(fakeBody);
  assert.equal(fakeBody.style.overflow, 'hidden');

  unlock();
  assert.equal(fakeBody.style.overflow, '');
});

test('lockBodyScroll preserves custom prior overflow and supports nested overlays', () => {
  const fakeBody: ScrollLockTarget = { style: { overflow: 'auto' } };

  const unlockReader = lockBodyScroll(fakeBody);
  assert.equal(fakeBody.style.overflow, 'hidden');

  const unlockVideo = lockBodyScroll(fakeBody);
  assert.equal(fakeBody.style.overflow, 'hidden');

  // Closing the top overlay (video) must keep body locked while reader is still open
  unlockVideo();
  assert.equal(fakeBody.style.overflow, 'hidden');

  // Double-unlock must be a safe no-op
  unlockVideo();
  assert.equal(fakeBody.style.overflow, 'hidden');

  // Closing the last overlay restores the exact original overflow value
  unlockReader();
  assert.equal(fakeBody.style.overflow, 'auto');
});

test('lockBodyScroll safely no-ops when target is null or undefined', () => {
  const unlockNull = lockBodyScroll(null);
  const unlockUndef = lockBodyScroll(undefined);
  assert.doesNotThrow(() => {
    unlockNull();
    unlockUndef();
  });
});
