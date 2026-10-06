/**
 * Smart Text Normalizer for Any Reader
 * Specifically crafted to eliminate awkward TTS pauses, broken line-wraps,
 * orphan page numbers, headers/footers, and hyphenated splits from PDFs & OCR.
 */

export class TextNormalizer {
  constructor(options = {}) {
    this.options = {
      fixLineBreaks: true,
      removePageNumbers: true,
      dehyphenate: true,
      cleanBulletPoints: true,
      expandAbbreviations: true,
      cleanUrls: true,
      ...options
    };
  }

  /**
   * Cleans raw extracted document text into fluid, natural-sounding speech text.
   * @param {string} rawText
   * @returns {string} cleanedText
   */
  cleanText(rawText) {
    if (!rawText || typeof rawText !== 'string') return '';

    let text = rawText;

    // 1. Normalize line endings
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // 2. Remove common OCR / PDF artifacts (control characters, null bytes, form feeds)
    text = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

    // 3. De-hyphenate words broken across lines (e.g., "informa-\ntion" -> "information")
    if (this.options.dehyphenate) {
      text = text.replace(/([a-zA-Z]{2,})-\s*\n\s*([a-zA-Z]{2,})/g, '$1$2');
      text = text.replace(/([a-zA-Z]{2,})—\s*\n\s*([a-zA-Z]{2,})/g, '$1$2');
    }

    // 4. Remove standalone page numbers and header/footer junk
    if (this.options.removePageNumbers) {
      // Lines like "Page 12", "Page 12 of 45", "- 12 -", "12 / 45", "[ 12 ]", standalone numbers
      text = text.replace(/^[ \t]*(?:Page|Pg\.?|p\.?)\s*\d+(?:\s*(?:of|\/|-)\s*\d+)?[ \t]*$/gim, '');
      text = text.replace(/^[ \t]*[-–—]?\s*\d+\s*[-–—]?[ \t]*$/gm, '');
      text = text.replace(/^[ \t]*\d+\s*(?:of|\/)\s*\d+[ \t]*$/gim, '');
    }

    // 5. Clean URLs to prevent TTS from spelling out https://...
    if (this.options.cleanUrls) {
      text = text.replace(/https?:\/\/(?:www\.)?([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})[^\s]*/gi, 'link to $1');
    }

    // 6. Clean bullet points & lists so TTS doesn't say "bullet, bullet"
    if (this.options.cleanBulletPoints) {
      text = text.replace(/^[ \t]*[•●▪◆►▶*√-]\s+/gm, '');
      text = text.replace(/[•●▪◆►▶√]/g, ', ');
    }

    // 7. Fix line breaks (PDF hard wrapping)
    if (this.options.fixLineBreaks) {
      // Split into paragraphs (double line break)
      const paragraphs = text.split(/\n{2,}/);
      const cleanedParagraphs = paragraphs.map(p => {
        const lines = p.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length === 0) return '';

        let paragraphText = '';
        for (let i = 0; i < lines.length; i++) {
          const current = lines[i];
          if (i === 0) {
            paragraphText = current;
            continue;
          }

          const prev = lines[i - 1];
          // Check if previous line ended with sentence-ending punctuation (. ! ? : ; " ”)
          const endsWithPunct = /[.!?:"”)]$/.test(prev);

          if (endsWithPunct) {
            // Keep as separate sentence or clause
            paragraphText += ' ' + current;
          } else {
            // Hard line wrap in the middle of a sentence - join smoothly
            paragraphText += ' ' + current;
          }
        }
        return paragraphText;
      });

      text = cleanedParagraphs.filter(Boolean).join('\n\n');
    }

    // 8. Expand spoken abbreviations for clearer TTS pronunciation
    if (this.options.expandAbbreviations) {
      const replacements = [
        [/\bw\/\b/gi, 'with'],
        [/\bw\/o\b/gi, 'without'],
        [/\bb\/c\b/gi, 'because'],
        [/\bapprox\./gi, 'approximately'],
        [/\bvs\.?\b/gi, 'versus'],
        [/\be\.?g\.?,?\b/gi, 'for example,'],
        [/\bi\.?e\.?,?\b/gi, 'that is,'],
        [/\betc\.?\b/gi, 'etcetera'],
        [/\bdept\.?\b/gi, 'department'],
        [/\bgov\.?\b/gi, 'government'],
        [/\bmin\.?\b(?=\s*\d+)/gi, 'minimum'],
        [/\bmax\.?\b(?=\s*\d+)/gi, 'maximum'],
        [/\b&\b/g, 'and'],
        [/\b(\d+)%/g, '$1 percent'],
        [/\$(\d+(?:\.\d{2})?)\b/g, '$1 dollars']
      ];

      for (const [regex, replacement] of replacements) {
        text = text.replace(regex, replacement);
      }
    }

    // 9. Normalize multiple spaces and repeated punctuation
    text = text.replace(/[ \t]+/g, ' ');
    text = text.replace(/\.{3,}/g, '...');
    text = text.replace(/([,;])\1+/g, '$1');
    text = text.trim();

    return text;
  }

  /**
   * Splits normalized text into high-quality sentence chunks for speech synthesis.
   * Protects titles (Mr., Dr., etc.) and numbers from being split.
   * @param {string} text
   * @returns {Array<{ id: number, text: string }>}
   */
  splitIntoSentences(text) {
    if (!text || typeof text !== 'string') return [];

    // Temporarily replace protected dots in common titles & acronyms
    const protectedMap = new Map();
    let counter = 0;

    const protect = (match) => {
      const placeholder = `__PROTECTED_${counter++}__`;
      protectedMap.set(placeholder, match);
      return placeholder;
    };

    // Protected patterns: titles, decimals, known acronyms
    let safeText = text.replace(/\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|Gen|Col|Capt|Lt|Sgt|St|vs)\./gi, protect);
    safeText = safeText.replace(/\b([A-Z]\.){2,}/g, protect); // U.S.A., U.K., etc.
    safeText = safeText.replace(/(\d+)\.(\d+)/g, protect);     // 3.14, 1.5, etc.

    // Split on sentence boundaries: (. ! ? or paragraph breaks) followed by whitespace or end of string
    const rawSentences = safeText.match(/[^.!?\n]+(?:[.!?]+|\n+|$)/g) || [safeText];

    const sentences = [];
    let id = 0;

    for (let raw of rawSentences) {
      // Restore protected tokens
      let sentence = raw;
      for (const [placeholder, original] of protectedMap.entries()) {
        sentence = sentence.replaceAll(placeholder, original);
      }

      sentence = sentence.trim();
      // Only keep sentences with actual alphanumeric content
      if (sentence && /[a-zA-Z0-9]/.test(sentence)) {
        sentences.push({
          id: id++,
          text: sentence
        });
      }
    }

    return sentences;
  }
}
