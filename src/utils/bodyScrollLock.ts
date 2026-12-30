/**
 * Reference-counted body scroll lock for pure-CSS fullscreen overlays
 * (StoryReader & VideoPlayerModal).
 *
 * Keeps `overflow: hidden` on `document.body` while one or more fullscreen
 * overlays are active and restores the exact original inline overflow value
 * once the last overlay closes.
 */

export interface ScrollLockTarget {
  style: {
    overflow: string;
  };
}

interface LockState {
  count: number;
  previousOverflow: string;
}

const lockStates = new WeakMap<ScrollLockTarget, LockState>();

export function lockBodyScroll(
  target: ScrollLockTarget | null | undefined = typeof document !== 'undefined'
    ? document.body
    : null
): () => void {
  if (!target || !target.style) {
    return () => undefined;
  }

  let state = lockStates.get(target);
  if (!state) {
    state = {
      count: 0,
      previousOverflow: target.style.overflow ?? '',
    };
    lockStates.set(target, state);
  }

  if (state.count === 0) {
    state.previousOverflow = target.style.overflow ?? '';
    target.style.overflow = 'hidden';
  }
  state.count += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;

    const current = lockStates.get(target);
    if (!current || current.count <= 0) return;

    current.count -= 1;
    if (current.count === 0) {
      target.style.overflow = current.previousOverflow;
      lockStates.delete(target);
    }
  };
}
