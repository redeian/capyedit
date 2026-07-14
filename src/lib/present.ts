import { markdownToHtml } from "./markdown";

export interface Slide {
  index: number;
  markdown: string;
  html: string;
}

/**
 * Parse markdown content into an array of slides.
 * Splits by `---` separators first, falling back to heading-based split.
 */
export function parseSlides(content: string): Slide[] {
  if (!content || !content.trim()) {
    return [
      {
        index: 0,
        markdown: "",
        html: '<p class="present-empty-message">No content to present</p>',
      },
    ];
  }

  // Try splitting by --- separators
  if (/^---\s*$/m.test(content)) {
    const separatorSlides = splitBySeparators(content);
    if (separatorSlides.length > 0) {
      return separatorSlides.map((md, i) => ({
        index: i,
        markdown: md,
        html: markdownToHtml(md),
      }));
    }
  }

  // Fallback: split by headings
  const headingSlides = splitByHeadings(content);
  return headingSlides.map((md, i) => ({
    index: i,
    markdown: md,
    html: markdownToHtml(md),
  }));
}

/**
 * Split content by lines matching /^---\s*$/m.
 * Empty segments (from --- at start, or consecutive ---) are filtered out.
 */
function splitBySeparators(content: string): string[] {
  return content
    .split(/^---\s*$/m)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/**
 * Split content by H1/H2 headings.
 * Content before the first heading becomes slide 0.
 * If no headings found, returns a single slide with all content.
 */
function splitByHeadings(content: string): string[] {
  const lines = content.split("\n");
  const slides: string[] = [];
  let current = "";

  for (const line of lines) {
    if (/^#{1,2}\s/.test(line)) {
      // Start a new slide on H1 or H2
      if (current.trim()) {
        slides.push(current.trim());
      }
      current = line + "\n";
    } else {
      current += line + "\n";
    }
  }

  if (current.trim()) {
    slides.push(current.trim());
  }

  return slides.length > 0 ? slides : [content.trim()];
}