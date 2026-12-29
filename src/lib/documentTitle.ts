import { SUPPORTED_TEXT_EXTENSIONS } from "./fileFormat";
import { extractLatexTitle } from "./latex";
import { stripMdExtension } from "./workspaceFs";

export const DEFAULT_MAX_TITLE_LENGTH = 50;

const UNTITLED_STEM_RE = /^untitled(?:\s+(?:\d+|\(\d+\)))?$/i;
const ATX_HEADING_RE = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/;
const SETEXT_UNDERLINE_RE = /^\s{0,3}(?:={2,}|-{2,})\s*$/;
const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})/;
const HR_RE = /^\s{0,3}(?:[-*_]\s*){3,}$/;
const HTML_COMMENT_RE = /^\s*<!--.*-->\s*$/;
const TABLE_SEP_RE = /^\s*\|?[\s:-]+\|[\s|:-]*$/;
const PURE_IMAGE_RE = /^\s*(?:!\[[^\]]*\]\([^)]*\)|<img\b[^>]*>)\s*$/i;
const BARE_URL_RE = /^https?:\/\/\S+$/i;
const FORBIDDEN_FILENAME_CHARS_RE = /[/\\:*?"<>|]+/g;
const TRAILING_DANGLING_RE = /[\s,.;:\-–—/|]+$/;
const HAS_ALNUM_RE = /[\p{L}\p{N}]/u;

function normalizeLines(markdown: string): string[] {
  return markdown.replace(/\r\n?/g, "\n").split("\n");
}

function getScanStartIndex(lines: string[]): number {
  if (lines.length === 0 || !/^---\s*$/.test(lines[0])) {
    return 0;
  }
  for (let i = 1; i < lines.length; i += 1) {
    if (/^(?:---|\.\.\.)\s*$/.test(lines[i])) {
      return i + 1;
    }
  }
  return 0;
}

function updateFenceState(
  line: string,
  activeFence: { char: string; length: number } | null,
): { activeFence: { char: string; length: number } | null; isFenceLine: boolean } {
  const match = FENCE_RE.exec(line);
  if (!match) {
    return { activeFence, isFenceLine: false };
  }
  const token = match[1];
  const char = token[0];
  const length = token.length;
  if (!activeFence) {
    return { activeFence: { char, length }, isFenceLine: true };
  }
  if (activeFence.char === char && length >= activeFence.length && /^\s*$/.test(line.slice(match[0].length))) {
    return { activeFence: null, isFenceLine: true };
  }
  return { activeFence, isFenceLine: false };
}

function cleanInlineMarkdown(raw: string): string {
  let text = raw
    // Remove inline images
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    // Replace Markdown links and reference links with their visible text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
    // Unwrap inline code
    .replace(/`([^`]+)`/g, "$1")
    // Unwrap bold / strikethrough
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    // Unwrap single asterisk emphasis
    .replace(/\*([^*\n]+)\*/g, "$1")
    // Unwrap single underscore emphasis conservatively (preserve snake_case)
    .replace(/(^|[\s([{"'.,!?;:])_([^_\n]+)_($|[\s)\]}"'.,!?;:])/g, "$1$2$3")
    // Strip inline HTML tags
    .replace(/<\/?[a-zA-Z][^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      out += input[i];
    }
  }
  return out;
}

function sanitizeTitleCandidate(raw: string): string | null {
  const cleaned = stripControlChars(raw)
    .replace(FORBIDDEN_FILENAME_CHARS_RE, " ")
    .replace(/\.{2,}/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");

  if (!cleaned || !HAS_ALNUM_RE.test(cleaned)) {
    return null;
  }
  if (isUntitledFileName(cleaned)) {
    return null;
  }
  return cleaned;
}

function truncateTitle(text: string, maxLength: number): string | null {
  if (maxLength <= 0) return null;
  const chars = Array.from(text);
  let result = text;

  if (chars.length > maxLength) {
    const slice = chars.slice(0, maxLength).join("");
    const nextChar = chars[maxLength];
    if (!/\s/.test(nextChar)) {
      const lastSpace = slice.lastIndexOf(" ");
      if (lastSpace >= Math.floor(maxLength * 0.5)) {
        result = slice.slice(0, lastSpace);
      } else {
        result = slice;
      }
    } else {
      result = slice;
    }
  }

  result = result.replace(TRAILING_DANGLING_RE, "").trim();
  if (!result || !HAS_ALNUM_RE.test(result) || isUntitledFileName(result)) {
    return null;
  }
  return result;
}

function isSkippableFallbackLine(trimmed: string): boolean {
  if (!trimmed) return true;
  if (HR_RE.test(trimmed)) return true;
  if (HTML_COMMENT_RE.test(trimmed)) return true;
  if (TABLE_SEP_RE.test(trimmed)) return true;
  if (PURE_IMAGE_RE.test(trimmed)) return true;
  if (BARE_URL_RE.test(trimmed)) return true;
  if (/^---\s*$/.test(trimmed)) return true;
  return false;
}

function stripLeadingBlockPrefixes(line: string): string {
  return line
    .replace(/^\s*(?:>\s*)+/, "")
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, "")
    .replace(/^\s*[-*+]\s+/, "")
    .replace(/^\s*\d+[.)]\s+/, "")
    .trim();
}

interface TitleLineMatch {
  lineIndex: number;
  rawText: string;
}

function findFirstHeading(lines: string[], startIndex: number): TitleLineMatch | null {
  let activeFence: { char: string; length: number } | null = null;

  for (let i = startIndex; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = updateFenceState(line, activeFence);
    activeFence = fence.activeFence;
    if (fence.isFenceLine || activeFence) continue;

    const atxMatch = ATX_HEADING_RE.exec(line);
    if (atxMatch) {
      return { lineIndex: i, rawText: atxMatch[1] };
    }

    const trimmed = line.trim();
    if (
      trimmed &&
      !isSkippableFallbackLine(trimmed) &&
      i + 1 < lines.length &&
      SETEXT_UNDERLINE_RE.test(lines[i + 1])
    ) {
      return { lineIndex: i + 1, rawText: trimmed };
    }
  }

  return null;
}

function findFirstMeaningfulLine(lines: string[], startIndex: number): TitleLineMatch | null {
  let activeFence: { char: string; length: number } | null = null;

  for (let i = startIndex; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = updateFenceState(line, activeFence);
    activeFence = fence.activeFence;
    if (fence.isFenceLine || activeFence) continue;

    const trimmed = line.trim();
    if (isSkippableFallbackLine(trimmed)) continue;

    const stripped = stripLeadingBlockPrefixes(trimmed);
    if (!stripped || isSkippableFallbackLine(stripped)) continue;

    return { lineIndex: i, rawText: stripped };
  }

  return null;
}

function extractValidTitleFromRaw(rawText: string, maxLength: number): string | null {
  const cleaned = cleanInlineMarkdown(rawText);
  const sanitized = sanitizeTitleCandidate(cleaned);
  if (!sanitized) return null;
  return truncateTitle(sanitized, maxLength);
}

/** Return true if `fileName` represents an untouched Untitled filename (e.g. `Untitled`, `Untitled.md`, `Untitled 2.md`, `Untitled (2).md`). */
export function isUntitledFileName(fileName: string): boolean {
  const stem = stripMdExtension(fileName.trim()).trim();
  return UNTITLED_STEM_RE.test(stem);
}

/**
 * Extract a clean, filesystem-safe document title from Markdown content.
 * Prefers the first Markdown heading (ATX or Setext) outside code fences/frontmatter,
 * falling back to the first meaningful text line.
 */
export function extractDocumentTitle(
  markdown: string,
  maxLength = DEFAULT_MAX_TITLE_LENGTH,
): string | null {
  if (!markdown.trim()) return null;
  if (/\\(?:title\s*(?:\[[^\]]*\])?\s*\{|documentclass\b)/.test(markdown)) {
    const latexTitle = extractLatexTitle(markdown);
    if (latexTitle) {
      const sanitized = extractValidTitleFromRaw(latexTitle, maxLength);
      if (sanitized) return sanitized;
    }
  }
  const lines = normalizeLines(markdown);
  const startIndex = getScanStartIndex(lines);

  let activeFence: { char: string; length: number } | null = null;
  for (let i = startIndex; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = updateFenceState(line, activeFence);
    activeFence = fence.activeFence;
    if (fence.isFenceLine || activeFence) continue;

    const atxMatch = ATX_HEADING_RE.exec(line);
    if (atxMatch) {
      const title = extractValidTitleFromRaw(atxMatch[1], maxLength);
      if (title) return title;
    }

    const trimmed = line.trim();
    if (
      trimmed &&
      !isSkippableFallbackLine(trimmed) &&
      i + 1 < lines.length &&
      SETEXT_UNDERLINE_RE.test(lines[i + 1])
    ) {
      const title = extractValidTitleFromRaw(trimmed, maxLength);
      if (title) return title;
    }
  }

  activeFence = null;
  for (let i = startIndex; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = updateFenceState(line, activeFence);
    activeFence = fence.activeFence;
    if (fence.isFenceLine || activeFence) continue;
    if (ATX_HEADING_RE.test(line) || SETEXT_UNDERLINE_RE.test(line)) continue;

    const trimmed = line.trim();
    if (isSkippableFallbackLine(trimmed)) continue;
    if (trimmed && i + 1 < lines.length && SETEXT_UNDERLINE_RE.test(lines[i + 1])) continue;

    const stripped = stripLeadingBlockPrefixes(trimmed);
    if (!stripped || isSkippableFallbackLine(stripped)) continue;

    const title = extractValidTitleFromRaw(stripped, maxLength);
    if (title) return title;
  }

  return null;
}

/**
 * Return true once the user has moved past the document's title line and added
 * content below it (ignoring trailing blank lines added by TipTap's TrailingNode),
 * so auto-rename doesn't fire mid-typing on line 1.
 */
export function hasSettledTitleLine(markdown: string): boolean {
  if (!markdown.trim()) return false;
  const lines = normalizeLines(markdown);
  const startIndex = getScanStartIndex(lines);

  const heading = findFirstHeading(lines, startIndex);
  const match = heading ?? findFirstMeaningfulLine(lines, startIndex);
  if (!match) return false;

  return lines.slice(match.lineIndex + 1).some((line) => line.trim().length > 0);
}

/**
 * Compute the suggested filename for Save / Save As dialogs.
 * Pre-fills Untitled documents from `extractDocumentTitle` while preserving the extension.
 */
export function suggestSaveFileName(
  currentName: string,
  content: string,
  maxLength = DEFAULT_MAX_TITLE_LENGTH,
): string {
  const trimmedName = currentName.trim() || "Untitled";
  const matchedExt = SUPPORTED_TEXT_EXTENSIONS.find((ext) =>
    trimmedName.toLowerCase().endsWith(`.${ext}`),
  );
  const ext = matchedExt ? `.${matchedExt}` : ".md";

  if (isUntitledFileName(trimmedName)) {
    const title = extractDocumentTitle(content, maxLength);
    if (title) {
      return `${title}${ext}`;
    }
  }

  return matchedExt ? trimmedName : `${trimmedName}.md`;
}
