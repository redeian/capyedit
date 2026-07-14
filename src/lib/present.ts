export interface Slide {
  index: number;
  markdown: string;
}

/**
 * Parse markdown content into slides.
 *
 * Splits by `---` separators (a line containing only `---`, optionally
 * with whitespace). Falls back to splitting by H1/H2 headings if no
 * `---` is found. Empty slides are filtered out.
 */
export function parseSlides(content: string): Slide[] {
  if (!content.trim()) return [];

  // Try splitting by --- first
  const separatorRegex = /^---\s*$/m;
  if (separatorRegex.test(content)) {
    const parts = content.split(separatorRegex);
    const slides: Slide[] = [];
    let index = 0;
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) {
        slides.push({ index, markdown: trimmed });
        index++;
      }
    }
    return slides;
  }

  // Fallback: split by H1 or H2 headings
  const headingRegex = /^(#{1,2})\s+/m;
  if (headingRegex.test(content)) {
    const parts = content.split(/(?=^#{1,2}\s+)/m);
    const slides: Slide[] = [];
    let index = 0;
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) {
        slides.push({ index, markdown: trimmed });
        index++;
      }
    }
    return slides.length > 0 ? slides : [{ index: 0, markdown: content.trim() }];
  }

  // No separators, no headings — single slide
  return [{ index: 0, markdown: content.trim() }];
}
