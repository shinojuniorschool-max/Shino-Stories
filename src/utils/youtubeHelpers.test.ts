import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  extractYouTubeVideoId,
  hasBothMedia,
  hasPdfMedia,
  hasVideoMedia,
  isVideoOnlyStory,
  isVideoStory,
  isYouTubeThumbnailUrl,
  normalizeMediaType,
  resolveStoryMediaType,
  resolveStoryOpenMode,
  validateCoverImageFile,
} from './youtubeHelpers';

test('extractYouTubeVideoId parses watch, youtu.be, shorts, embed, live, and nocookie URLs accurately', () => {
  const id = 'dQw4w9WgXcQ';

  assert.equal(
    extractYouTubeVideoId(`https://www.youtube.com/watch?v=${id}`),
    id
  );
  assert.equal(
    extractYouTubeVideoId(
      `https://m.youtube.com/watch?feature=share&v=${id}&t=42s`
    ),
    id
  );
  assert.equal(
    extractYouTubeVideoId(`https://youtu.be/${id}?si=abc123XYZ`),
    id
  );
  assert.equal(
    extractYouTubeVideoId(`https://www.youtube.com/shorts/${id}?feature=share`),
    id
  );
  assert.equal(
    extractYouTubeVideoId(`https://www.youtube.com/embed/${id}?rel=0`),
    id
  );
  assert.equal(
    extractYouTubeVideoId(`https://www.youtube-nocookie.com/embed/${id}`),
    id
  );
  assert.equal(
    extractYouTubeVideoId(`https://www.youtube.com/live/${id}?si=xyz`),
    id
  );
  assert.equal(extractYouTubeVideoId(`youtu.be/${id}`), id);
  assert.equal(extractYouTubeVideoId(id), id);
});

test('extractYouTubeVideoId rejects non-YouTube domains, invalid IDs, and unsafe schemes', () => {
  assert.equal(extractYouTubeVideoId(''), null);
  assert.equal(extractYouTubeVideoId(null), null);
  assert.equal(extractYouTubeVideoId('https://vimeo.com/123456789'), null);
  assert.equal(extractYouTubeVideoId('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);
  assert.equal(extractYouTubeVideoId('https://youtu.be/short'), null);
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=bad id!'), null);
});

test('buildYouTubeEmbedUrl and buildYouTubeThumbnailUrl produce exact privacy-enhanced URLs', () => {
  const url = 'https://youtu.be/AbCdEf123_-?si=sharetoken';
  assert.equal(
    buildYouTubeEmbedUrl(url),
    'https://www.youtube-nocookie.com/embed/AbCdEf123_-?rel=0&modestbranding=1&playsinline=1'
  );
  assert.equal(
    buildYouTubeThumbnailUrl(url),
    'https://img.youtube.com/vi/AbCdEf123_-/hqdefault.jpg'
  );
  assert.equal(
    isYouTubeThumbnailUrl('https://img.youtube.com/vi/AbCdEf123_-/hqdefault.jpg'),
    true
  );
  assert.equal(
    isYouTubeThumbnailUrl('https://abc.supabase.co/storage/v1/object/public/comics/covers/a.jpg'),
    false
  );
  assert.equal(buildYouTubeEmbedUrl('https://example.com/nope'), null);
  assert.equal(buildYouTubeThumbnailUrl('https://example.com/nope'), null);
});

test('normalizeMediaType defaults null/empty/pdf safely to pdf and isVideoStory ignores media_type', () => {
  assert.equal(normalizeMediaType(undefined), 'pdf');
  assert.equal(normalizeMediaType(null), 'pdf');
  assert.equal(normalizeMediaType(''), 'pdf');
  assert.equal(normalizeMediaType('pdf'), 'pdf');
  assert.equal(normalizeMediaType('video'), 'video');
  assert.equal(normalizeMediaType(' VIDEO '), 'video');

  // Must check URLs directly, NEVER media_type alone
  assert.equal(
    isVideoStory({ mediaType: 'video', pdfUrl: '', videoUrl: 'https://youtu.be/dQw4w9WgXcQ' }),
    true
  );
  assert.equal(isVideoStory({ mediaType: 'video', pdfUrl: '', videoUrl: '' }), false);
  assert.equal(
    isVideoStory({
      mediaType: 'video',
      pdfUrl: 'https://abc.supabase.co/storage/v1/object/public/comics/pdfs/a.pdf',
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
    }),
    false
  );
  assert.equal(isVideoStory({ pdfUrl: '' }), false);
  assert.equal(isVideoStory(null), false);
});

test('dual-media helpers decide strictly from pdfUrl/pdf_url and videoUrl/video_url (ignoring media_type)', () => {
  const pdfOnly = {
    mediaType: 'video' as const, // intentionally mismatched to prove media_type is ignored
    pdfUrl: 'https://abc.supabase.co/storage/v1/object/public/comics/pdfs/a.pdf',
    videoUrl: null,
  };
  const videoOnly = {
    mediaType: 'pdf' as const, // intentionally mismatched to prove media_type is ignored
    pdfUrl: '   ',
    videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
  };
  const bothMediaEvenWithVideoMediaType = {
    mediaType: 'video' as const, // DB row might still say media_type = 'video'
    pdfUrl: 'https://abc.supabase.co/storage/v1/object/public/comics/pdfs/a.pdf',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  };
  const snakeCaseBoth = {
    media_type: 'video',
    pdf_url: 'https://abc.supabase.co/storage/v1/object/public/comics/pdfs/b.pdf',
    video_url: 'https://youtu.be/dQw4w9WgXcQ',
  };

  assert.equal(hasPdfMedia(pdfOnly), true);
  assert.equal(hasVideoMedia(pdfOnly), false);
  assert.equal(hasBothMedia(pdfOnly), false);
  assert.equal(isVideoOnlyStory(pdfOnly), false);
  assert.equal(resolveStoryOpenMode(pdfOnly), 'pdf');

  assert.equal(hasPdfMedia(videoOnly), false);
  assert.equal(hasVideoMedia(videoOnly), true);
  assert.equal(hasBothMedia(videoOnly), false);
  assert.equal(isVideoOnlyStory(videoOnly), true);
  assert.equal(resolveStoryOpenMode(videoOnly), 'video');

  assert.equal(hasPdfMedia(bothMediaEvenWithVideoMediaType), true);
  assert.equal(hasVideoMedia(bothMediaEvenWithVideoMediaType), true);
  assert.equal(hasBothMedia(bothMediaEvenWithVideoMediaType), true);
  assert.equal(isVideoOnlyStory(bothMediaEvenWithVideoMediaType), false);
  assert.equal(resolveStoryOpenMode(bothMediaEvenWithVideoMediaType), 'choose');

  assert.equal(hasPdfMedia(snakeCaseBoth), true);
  assert.equal(hasVideoMedia(snakeCaseBoth), true);
  assert.equal(resolveStoryOpenMode(snakeCaseBoth), 'choose');

  assert.equal(resolveStoryMediaType(true, false), 'pdf');
  assert.equal(resolveStoryMediaType(true, true), 'pdf');
  assert.equal(resolveStoryMediaType(false, true), 'video');
});

test('validateCoverImageFile allows valid image formats up to 10 MB and rejects invalid files', () => {
  assert.equal(
    validateCoverImageFile({ name: 'capa.jpg', type: 'image/jpeg', size: 1024 * 500 }),
    null
  );
  assert.equal(
    validateCoverImageFile({ name: 'capa.png', type: 'image/png', size: 1024 * 800 }),
    null
  );
  assert.equal(
    validateCoverImageFile({ name: 'capa.webp', type: '', size: 1024 * 200 }),
    null
  );
  assert.notEqual(
    validateCoverImageFile({ name: 'arquivo.pdf', type: 'application/pdf', size: 1024 }),
    null
  );
  assert.notEqual(
    validateCoverImageFile({
      name: 'gigante.png',
      type: 'image/png',
      size: 12 * 1024 * 1024,
    }),
    null
  );
});
