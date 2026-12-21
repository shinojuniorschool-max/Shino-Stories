import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanExtractedPdfText,
  getDefaultSpeechLangForCategory,
  selectBestVoice,
  splitTextIntoSpeechChunks,
} from './speechHelpers';

test('getDefaultSpeechLangForCategory selects en-US for English categories and pt-BR otherwise', () => {
  assert.equal(getDefaultSpeechLangForCategory('Inglês'), 'en-US');
  assert.equal(getDefaultSpeechLangForCategory('ingles kids'), 'en-US');
  assert.equal(getDefaultSpeechLangForCategory('English Stories'), 'en-US');
  assert.equal(getDefaultSpeechLangForCategory('Gibis da Luísa'), 'pt-BR');
  assert.equal(getDefaultSpeechLangForCategory('Bíblicas'), 'pt-BR');
  assert.equal(getDefaultSpeechLangForCategory('Matemática'), 'pt-BR');
});

test('cleanExtractedPdfText normalizes PDF text items and returns empty string for image-only pages', () => {
  const sample = cleanExtractedPdfText([
    { str: 'Era uma vez', hasEOL: false },
    { str: 'uma his-', hasEOL: true },
    { str: 'tória divertida!', hasEOL: true },
  ]);
  assert.equal(sample, 'Era uma vez uma história divertida!');

  // Image-only page or punctuation-only noise returns empty string
  assert.equal(cleanExtractedPdfText([]), '');
  assert.equal(cleanExtractedPdfText([{ str: '   ', hasEOL: true }]), '');
  assert.equal(cleanExtractedPdfText([{ str: '•', hasEOL: false }]), '');
});

test('selectBestVoice picks exact pt-BR or en-US voice and falls back cleanly', () => {
  const voices = [
    { lang: 'es-ES', name: 'Monica' },
    { lang: 'pt-PT', name: 'Joana' },
    { lang: 'pt-BR', name: 'Google português do Brasil' },
    { lang: 'en-GB', name: 'Daniel' },
    { lang: 'en-US', name: 'Samantha' },
  ];

  assert.equal(selectBestVoice(voices, 'pt-BR')?.name, 'Google português do Brasil');
  assert.equal(selectBestVoice(voices, 'en-US')?.name, 'Samantha');
  assert.equal(
    selectBestVoice([{ lang: 'pt-PT', name: 'Joana' }], 'pt-BR')?.name,
    'Joana'
  );
  assert.equal(selectBestVoice([{ lang: 'fr-FR', name: 'Thomas' }], 'pt-BR'), null);
});

test('splitTextIntoSpeechChunks splits long passages on sentence/word boundaries cleanly', () => {
  const shortText = 'Olá crianças! Vamos ler uma história.';
  assert.deepEqual(splitTextIntoSpeechChunks(shortText, 220), [shortText]);

  const longText =
    'A Luísa acordou cedo no sábado. Ela colocou sua mochila amarela e foi passear com sua família! No caminho eles viram muitos pássaros coloridos cantando nas árvores do parque. Depois todos desenharam no caderno de estrelas.';
  const chunks = splitTextIntoSpeechChunks(longText, 90);
  assert.ok(chunks.length >= 3);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 90, `Chunk exceeded max length: ${chunk.length}`);
  }
});
