export type SpeechLang = 'pt-BR' | 'en-US';
export type SpeechRate = 0.85 | 1.0;

export interface PdfTextLikeItem {
  str?: string;
  hasEOL?: boolean;
}

export interface SpeechVoiceLike {
  lang: string;
  name: string;
  localService?: boolean;
}

/**
 * Picks the default narration language from the story category.
 * Uses English (en-US) for "Inglês" / "English" categories and Brazilian Portuguese (pt-BR) otherwise.
 */
export function getDefaultSpeechLangForCategory(category: string): SpeechLang {
  const normalized = category
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (normalized.includes('ingles') || normalized.includes('english')) {
    return 'en-US';
  }
  return 'pt-BR';
}

/**
 * Cleans raw pdf.js `getTextContent().items` into natural readable prose for SpeechSynthesis.
 * Returns an empty string when the page has no meaningful selectable text (image-only PDF).
 */
export function cleanExtractedPdfText(
  items: readonly PdfTextLikeItem[]
): string {
  if (!Array.isArray(items) || items.length === 0) return '';

  const rawParts: string[] = [];
  for (const item of items) {
    if (typeof item?.str !== 'string') continue;
    const text = item.str;
    if (text.length > 0) {
      rawParts.push(text);
    }
    if (item.hasEOL) {
      rawParts.push('\n');
    } else if (text.length > 0 && !text.endsWith(' ')) {
      rawParts.push(' ');
    }
  }

  let joined = rawParts.join('');

  // Rejoin hyphenated line breaks (e.g., "his-\ntória" -> "história")
  joined = joined.replace(/([A-Za-zÀ-ÿ])-\s*\n\s*([A-Za-zÀ-ÿ])/g, '$1$2');
  // Normalize multiple newlines into pauses and collapse excess spaces
  joined = joined
    .replace(/\r/g, '\n')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Require at least 2 letter/number characters so stray OCR punctuation doesn't count as readable prose
  const alnumMatches = joined.match(/[A-Za-zÀ-ÿ0-9]/g);
  if (!alnumMatches || alnumMatches.length < 2) {
    return '';
  }

  return joined;
}

/**
 * Selects the best available SpeechSynthesisVoice for the desired language (pt-BR or en-US).
 */
export function selectBestVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  targetLang: SpeechLang
): T | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  const targetLower = targetLang.toLowerCase();
  const baseLang = targetLower.split('-')[0];

  const exactMatches = voices.filter(
    (v) => v.lang.toLowerCase().replace('_', '-') === targetLower
  );
  if (exactMatches.length > 0) {
    const preferred =
      exactMatches.find((v) =>
        /google|luciana|maria|francisca|thalita|samantha|natural|neural/i.test(
          v.name
        )
      ) ?? exactMatches[0];
    return preferred;
  }

  const prefixMatches = voices.filter((v) =>
    v.lang.toLowerCase().replace('_', '-').startsWith(`${baseLang}-`) ||
    v.lang.toLowerCase() === baseLang
  );
  if (prefixMatches.length > 0) {
    return prefixMatches[0];
  }

  return null;
}

/**
 * Splits long text into sentence-aware chunks so Chrome/Safari SpeechSynthesis never cuts off mid-page.
 */
export function splitTextIntoSpeechChunks(
  text: string,
  maxChunkLength: number = 220
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLength) return [clean];

  const sentences = clean.match(/[^.!?]+[.!?]*\s*/g) ?? [clean];
  const chunks: string[] = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (current && current.length + 1 + sentence.length > maxChunkLength) {
      chunks.push(current.trim());
      current = '';
    }

    if (sentence.length > maxChunkLength) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      // Split overly long sentence on word boundaries
      const words = sentence.split(/\s+/);
      let part = '';
      for (const word of words) {
        if (part && part.length + 1 + word.length > maxChunkLength) {
          chunks.push(part.trim());
          part = word;
        } else {
          part = part ? `${part} ${word}` : word;
        }
      }
      if (part) chunks.push(part.trim());
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}
