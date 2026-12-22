import { slugifyFilename } from './accessRules';

export const MAX_AUDIO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export interface FileLike {
  name: string;
  type?: string;
  size: number;
}

/**
 * Validates that an uploaded narration file is an MP3 within the allowed size limit.
 * Returns null if valid, or a friendly pt-BR error message.
 */
export function validateMp3File(file: FileLike): string | null {
  const lowerName = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  const isMp3Mime =
    mime === 'audio/mpeg' ||
    mime === 'audio/mp3' ||
    mime === 'audio/x-mpeg' ||
    mime === '';
  const isMp3Ext = lowerName.endsWith('.mp3');

  if (!isMp3Ext && mime !== 'audio/mpeg' && mime !== 'audio/mp3') {
    return 'Por favor, selecione um arquivo de áudio no formato .mp3.';
  }
  if (!isMp3Mime && !isMp3Ext) {
    return 'Por favor, selecione um arquivo de áudio no formato .mp3.';
  }
  if (file.size <= 0) {
    return 'O arquivo de áudio selecionado está vazio.';
  }
  if (file.size > MAX_AUDIO_SIZE_BYTES) {
    return 'O arquivo MP3 ultrapassa o limite máximo de 50 MB.';
  }
  return null;
}

/**
 * Checks whether a story has a valid http(s) narration audio URL.
 */
export function isValidAudioUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Builds the Supabase Storage object path inside bucket "comics" -> folder "audios/".
 */
export function buildAudioStoragePath(title: string, stamp: string): string {
  const slug = slugifyFilename(title);
  return `audios/${slug}-${stamp}.mp3`;
}

/**
 * Formats seconds into M:SS (e.g. 0:00, 1:05, 12:34), safely handling NaN/Infinity.
 */
export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const totalSeconds = Math.floor(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs < 10 ? `0${secs}` : `${secs}`}`;
}

/**
 * Computes normalized playback progress (0..100) for a progress bar.
 */
export function computeAudioProgressPercent(
  currentTime: number,
  duration: number
): number {
  if (
    !Number.isFinite(currentTime) ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    currentTime <= 0
  ) {
    return 0;
  }
  return Math.max(0, Math.min(100, (currentTime / duration) * 100));
}
