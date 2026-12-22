/**
 * Soft paper-flip ("virar página") sound synthesizer using Web Audio API.
 * - Synthesizes a gentle ~0.25s filtered white-noise paper rustle with zero external audio files.
 * - Lazily initializes and resumes AudioContext strictly on user interaction, respecting browser
 *   autoplay / silence restrictions without ever throwing.
 * - Persists mute/unmute preference in localStorage (enabled by default).
 */

export type PageTurnDirection = 'next' | 'prev';

export const PAGE_TURN_SOUND_STORAGE_KEY = 'shino_stories_page_turn_sound_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PageTurnAcousticProfile {
  durationSec: number;
  startFreqHz: number;
  peakFreqHz: number;
  endFreqHz: number;
  qFactor: number;
  peakGain: number;
  lowpassHz: number;
}

/**
 * Pure acoustic envelope & filter sweep parameters for forward vs. backward page flips.
 * Kept soft (peakGain ~0.16) and short (~0.24s) for comfortable child reading.
 */
export function getPageTurnAcousticProfile(
  direction: PageTurnDirection
): PageTurnAcousticProfile {
  if (direction === 'prev') {
    return {
      durationSec: 0.23,
      startFreqHz: 1750,
      peakFreqHz: 1150,
      endFreqHz: 720,
      qFactor: 1.15,
      peakGain: 0.145,
      lowpassHz: 3400,
    };
  }
  return {
    durationSec: 0.25,
    startFreqHz: 920,
    peakFreqHz: 2050,
    endFreqHz: 1050,
    qFactor: 1.1,
    peakGain: 0.16,
    lowpassHz: 3800,
  };
}

/**
 * Builds a smooth paper-rustle amplitude curve (0..1) over [0, 1] normalized time:
 * soft fade-in, natural paper crest around ~34%, subtle page-settle tail, smooth zero-ending.
 */
export function computePaperEnvelopeGain(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  // Smooth attack (0 -> 0.16)
  if (t < 0.16) {
    const u = t / 0.16;
    return u * u * (3 - 2 * u);
  }
  // Soft crest & primary rustle decay (0.16 -> 0.72)
  if (t < 0.72) {
    const u = (t - 0.16) / 0.56;
    const baseDecay = 1 - 0.62 * u;
    const gentleFlutter = 0.08 * Math.sin(u * Math.PI * 2);
    return Math.max(0, baseDecay + gentleFlutter);
  }
  // Gentle page-settle tail to exact 0 (0.72 -> 1.0)
  const u = (t - 0.72) / 0.28;
  const tail = 0.38 * (1 - u) * (1 - u);
  return Math.max(0, tail);
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Reads saved page-turn sound preference. Defaults to true (enabled) when unset or invalid.
 */
export function loadPageTurnSoundPreference(storage?: StorageLike | null): boolean {
  try {
    const target = resolveStorage(storage);
    if (!target) return true;
    const raw = target.getItem(PAGE_TURN_SOUND_STORAGE_KEY);
    if (raw === null) return true;
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'false' || normalized === '0' || normalized === 'off') {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

/**
 * Persists page-turn sound preference safely in localStorage.
 */
export function savePageTurnSoundPreference(
  enabled: boolean,
  storage?: StorageLike | null
): void {
  try {
    const target = resolveStorage(storage);
    if (!target) return;
    target.setItem(PAGE_TURN_SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

// Singleton AudioContext created lazily ONLY after explicit user interaction
let sharedAudioContext: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;

function getAudioContextConstructor(): (new () => AudioContext) | null {
  try {
    if (typeof window === 'undefined') return null;
    const win = window as Window & {
      AudioContext?: new () => AudioContext;
      webkitAudioContext?: new () => AudioContext;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  } catch {
    return null;
  }
}

function getOrCreateAudioContext(): AudioContext | null {
  try {
    if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
      return sharedAudioContext;
    }
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return null;

    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function getOrCreateNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const targetLength = Math.max(1, Math.ceil(ctx.sampleRate * durationSec));
  if (
    cachedNoiseBuffer &&
    cachedNoiseBuffer.sampleRate === ctx.sampleRate &&
    cachedNoiseBuffer.length >= targetLength
  ) {
    return cachedNoiseBuffer;
  }

  const buffer = ctx.createBuffer(1, targetLength, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Generate softly pink-tinted white noise shaped with our smooth paper envelope
  // so there are zero harsh clicks or high-frequency hiss.
  let prevSample = 0;
  for (let i = 0; i < targetLength; i++) {
    const white = Math.random() * 2 - 1;
    const softened = 0.65 * white + 0.35 * prevSample;
    prevSample = softened;
    const progress = i / targetLength;
    data[i] = softened * computePaperEnvelopeGain(progress);
  }

  cachedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Call inside a user click/touch handler to ensure AudioContext is unlocked for future flips.
 */
export function unlockPageTurnAudio(): void {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      const maybePromise = ctx.resume();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => undefined);
      }
    }
  } catch {
    // Never throw on restricted WebViews or older Safari
  }
}

/**
 * Plays a gentle ~0.25s synthesized paper-flip sound via Web Audio API.
 * Safe to invoke on any user gesture; silently no-ops if blocked or unsupported.
 */
export function playPageTurnSound(direction: PageTurnDirection = 'next'): void {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const triggerPlayback = () => {
      try {
        if (ctx.state !== 'running') return;

        const profile = getPageTurnAcousticProfile(direction);
        const now = ctx.currentTime;
        const duration = profile.durationSec;

        const source = ctx.createBufferSource();
        source.buffer = getOrCreateNoiseBuffer(ctx, 0.26);

        // Sweeping bandpass filter simulates air brushing across a turning comic page
        const bandpass = ctx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.Q.setValueAtTime(profile.qFactor, now);
        bandpass.frequency.setValueAtTime(profile.startFreqHz, now);
        bandpass.frequency.exponentialRampToValueAtTime(
          profile.peakFreqHz,
          now + duration * 0.42
        );
        bandpass.frequency.exponentialRampToValueAtTime(
          profile.endFreqHz,
          now + duration
        );

        // Gentle lowpass filter removes any brittle top-end static
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.setValueAtTime(profile.lowpassHz, now);

        // Soft master gain envelope
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(profile.peakGain, now + 0.032);
        gain.gain.exponentialRampToValueAtTime(
          profile.peakGain * 0.45,
          now + duration * 0.65
        );
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        source.connect(bandpass);
        bandpass.connect(lowpass);
        lowpass.connect(gain);
        gain.connect(ctx.destination);

        source.onended = () => {
          try {
            source.disconnect();
            bandpass.disconnect();
            lowpass.disconnect();
            gain.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        };

        source.start(now);
        source.stop(now + duration + 0.015);
      } catch {
        // Never interrupt page navigation if Web Audio fails or device is restricted
      }
    };

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      const maybePromise = ctx.resume();
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise
          .then(() => {
            triggerPlayback();
          })
          .catch(() => undefined);
      } else {
        triggerPlayback();
      }
      return;
    }

    triggerPlayback();
  } catch {
    // Safely no-op if Web Audio API is unavailable or restricted
  }
}
