import type { MediaType, Story } from '../types/story';

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export const MAX_COVER_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

/**
 * Normalizes DB media_type values so null/empty/'pdf' always resolve to 'pdf'
 * and only explicit 'video' resolves to 'video'.
 */
export function normalizeMediaType(value: string | null | undefined): MediaType {
  return value?.trim().toLowerCase() === 'video' ? 'video' : 'pdf';
}

/**
 * Returns true when the story is a YouTube video story.
 */
export function isVideoStory(
  story: Pick<Story, 'mediaType'> | null | undefined
): boolean {
  return story?.mediaType === 'video';
}

/**
 * Extracts a validated 11-character YouTube video ID from any standard YouTube link:
 * - https://www.youtube.com/watch?v=ID
 * - https://m.youtube.com/watch?v=ID&t=12s
 * - https://youtu.be/ID?si=...
 * - https://www.youtube.com/shorts/ID
 * - https://www.youtube.com/embed/ID
 * - https://www.youtube-nocookie.com/embed/ID
 * - https://www.youtube.com/live/ID
 * - or a raw 11-character video ID
 *
 * Strictly validates both hostname and ID format so unsafe or non-YouTube URLs are rejected.
 */
export function extractYouTubeVideoId(
  input: string | null | undefined
): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Support pasting a bare 11-character YouTube video ID
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  let candidateUrl = trimmed;
  if (!/^https?:\/\//i.test(candidateUrl)) {
    // Allow schemeless YouTube links like "youtu.be/abc..." or "youtube.com/watch?v=..."
    if (/^(www\.|m\.|music\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(candidateUrl)) {
      candidateUrl = `https://${candidateUrl}`;
    } else {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidateUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  const pathSegments = parsed.pathname.split('/').filter(Boolean);
  let rawId: string | null = null;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    rawId = pathSegments[0] ?? null;
  } else {
    const first = pathSegments[0]?.toLowerCase() ?? '';
    if (first === 'watch' || pathSegments.length === 0) {
      rawId = parsed.searchParams.get('v');
    } else if (
      first === 'embed' ||
      first === 'shorts' ||
      first === 'live' ||
      first === 'v'
    ) {
      rawId = pathSegments[1] ?? null;
    } else {
      rawId = parsed.searchParams.get('v');
    }
  }

  if (!rawId) return null;
  const cleanId = rawId.trim();
  return YOUTUBE_VIDEO_ID_PATTERN.test(cleanId) ? cleanId : null;
}

/**
 * Builds the privacy-enhanced YouTube embed URL for the fullscreen student player.
 */
export function buildYouTubeEmbedUrl(
  videoUrlOrId: string | null | undefined
): string | null {
  const videoId = extractYouTubeVideoId(videoUrlOrId);
  if (!videoId) return null;
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`;
}

/**
 * Builds the default YouTube HQ thumbnail URL used when no custom cover image is uploaded.
 */
export function buildYouTubeThumbnailUrl(
  videoUrlOrId: string | null | undefined
): string | null {
  const videoId = extractYouTubeVideoId(videoUrlOrId);
  if (!videoId) return null;
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

/**
 * Checks whether a cover URL is an auto-generated YouTube thumbnail.
 */
export function isYouTubeThumbnailUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /^https?:\/\/(img\.youtube\.com|i\.ytimg\.com)\/vi\/[A-Za-z0-9_-]{11}\//i.test(
    url.trim()
  );
}

/**
 * Validates an optional uploaded cover image file for video stories.
 */
export function validateCoverImageFile(
  file: Pick<File, 'name' | 'type' | 'size'>
): string | null {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = /\.(jpe?g|png|webp|gif)$/i.test(lowerName);
  const hasAllowedType = file.type
    ? ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())
    : false;

  if (!hasAllowedType && !hasAllowedExt) {
    return 'Selecione uma imagem de capa válida (.jpg, .png, .webp ou .gif).';
  }
  if (file.size > MAX_COVER_IMAGE_SIZE_BYTES) {
    return 'A imagem de capa ultrapassa o limite máximo de 10 MB.';
  }
  return null;
}
