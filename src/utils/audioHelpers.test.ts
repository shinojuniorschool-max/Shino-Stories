import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAudioStoragePath,
  computeAudioProgressPercent,
  formatAudioTime,
  isValidAudioUrl,
  MAX_AUDIO_SIZE_BYTES,
  validateMp3File,
} from './audioHelpers';

test('validateMp3File accepts valid MP3 files and rejects invalid formats or oversized files', () => {
  assert.equal(
    validateMp3File({
      name: 'historia-luisa.mp3',
      type: 'audio/mpeg',
      size: 1024 * 1024,
    }),
    null
  );

  // Some older Safari/Android pickers leave file.type empty for .mp3
  assert.equal(
    validateMp3File({
      name: 'narracao.MP3',
      type: '',
      size: 512000,
    }),
    null
  );

  assert.ok(
    validateMp3File({
      name: 'video.mp4',
      type: 'video/mp4',
      size: 1000,
    })
  );

  assert.ok(
    validateMp3File({
      name: 'vazio.mp3',
      type: 'audio/mpeg',
      size: 0,
    })
  );

  assert.ok(
    validateMp3File({
      name: 'gigante.mp3',
      type: 'audio/mpeg',
      size: MAX_AUDIO_SIZE_BYTES + 1,
    })
  );
});

test('isValidAudioUrl allows only valid http(s) URLs', () => {
  assert.equal(
    isValidAudioUrl(
      'https://abc.supabase.co/storage/v1/object/public/comics/audios/gibi.mp3'
    ),
    true
  );
  assert.equal(isValidAudioUrl(''), false);
  assert.equal(isValidAudioUrl(null), false);
  assert.equal(isValidAudioUrl(undefined), false);
  assert.equal(isValidAudioUrl('javascript:alert(1)'), false);
});

test('buildAudioStoragePath stores files under audios/ with safe slug', () => {
  assert.equal(
    buildAudioStoragePath('As Aventuras da Luísa!', '12345'),
    'audios/as-aventuras-da-luisa-12345.mp3'
  );
});

test('formatAudioTime and computeAudioProgressPercent handle valid and edge values', () => {
  assert.equal(formatAudioTime(0), '0:00');
  assert.equal(formatAudioTime(5), '0:05');
  assert.equal(formatAudioTime(65.9), '1:05');
  assert.equal(formatAudioTime(Number.NaN), '0:00');
  assert.equal(formatAudioTime(-10), '0:00');

  assert.equal(computeAudioProgressPercent(0, 100), 0);
  assert.equal(computeAudioProgressPercent(30, 120), 25);
  assert.equal(computeAudioProgressPercent(150, 120), 100);
  assert.equal(computeAudioProgressPercent(10, 0), 0);
  assert.equal(computeAudioProgressPercent(10, Number.NaN), 0);
});
