import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type {
  GrammarSuggestion,
  ReorderParagraphItem,
  ReviewCategory,
} from "./grammarAssist";
import { overlapsProtectedLatex } from "./latex";

export interface TextToken {
  text: string;
  start: number;
  end: number;
  isWhitespace: boolean;
}

export interface DiffHunk {
  oldStart: number;
  oldEnd: number;
  newStart: number;
  newEnd: number;
  original: string;
  replacement: string;
}

export interface TrackableParagraph {
  index: number;
  nodeFrom: number;
  nodeTo: number;
  contentFrom: number;
  contentTo: number;
  parentKey: string;
  text: string;
  charPositions: number[];
  mapOffset: (offsetInText: number) => number;
  mapEndOffset: (endOffsetInText: number) => number;
}

export interface RevisedBlock {
  tagIndex: number | null;
  text: string;
}

export interface ComputeRevisionOptions {
  category?: ReviewCategory;
  reason?: string;
  presetLabel?: string;
  blockThreshold?: number;
  detectReorder?: boolean;
  isLatex?: boolean;
  allowBlankLineSeparators?: boolean;
  doc?: ProseMirrorNode;
}

const DEFAULT_BLOCK_THRESHOLD = 0.55;
const MAX_LCS_MATRIX_CELLS = 250_000;
const SIMILARITY_THRESHOLD = 0.42;
const MARKDOWN_BLOCK_RE =
  /^(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)|(?:\r?\n){2,}/m;
const PARAGRAPH_TAG_RE = /^\[P(\d+)\]\s*:?\s*/i;
const OUTER_FENCE_RE = /^\s*```(?:markdown|md|text)?\r?\n([\s\S]*?)\r?\n```\s*$/i;

let cachedSegmenter: Intl.Segmenter | null | undefined;

function getWordSegmenter(): Intl.Segmenter | null {
  if (cachedSegmenter !== undefined) return cachedSegmenter;
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    try {
      cachedSegmenter = new Intl.Segmenter("th", { granularity: "word" });
      return cachedSegmenter;
    } catch {
      cachedSegmenter = null;
      return null;
    }
  }
  cachedSegmenter = null;
  return null;
}

/**
 * Split text into word/punctuation/whitespace tokens with exact character
 * offsets. Uses `Intl.Segmenter("th", { granularity: "word" })` when available
 * so spaceless Thai text diffs cleanly by word.
 */
export function tokenizeWithOffsets(text: string): TextToken[] {
  if (!text) return [];

  const segmenter = getWordSegmenter();
  if (segmenter) {
    const tokens: TextToken[] = [];
    for (const seg of segmenter.segment(text)) {
      const start = seg.index;
      const end = start + seg.segment.length;
      if (end > start) {
        tokens.push({
          text: seg.segment,
          start,
          end,
          isWhitespace: /^\s+$/.test(seg.segment),
        });
      }
    }
    return tokens;
  }

  const tokens: TextToken[] = [];
  const regex = /\s+|[^\s\w]+|\w+/g;
  for (const match of text.matchAll(regex)) {
    const seg = match[0];
    const start = match.index ?? 0;
    const end = start + seg.length;
    tokens.push({
      text: seg,
      start,
      end,
      isWhitespace: /^\s+$/.test(seg),
    });
  }
  return tokens;
}

/**
 * Check whether a revised string introduces Markdown block structure that
 * requires replacing the node via ProseMirror's markdown parser.
 */
export function hasMarkdownBlockSyntax(text: string): boolean {
  return MARKDOWN_BLOCK_RE.test(text.trim());
}

/**
 * Strip matching leading/trailing whitespace from an edit hunk while keeping
 * whole words intact (never slicing inside a word token).
 */
function trimHunkBoundaries(
  original: string,
  replacement: string,
  oldStart: number,
  oldEnd: number,
  newStart: number,
  newEnd: number,
): DiffHunk | null {
  let oStart = oldStart;
  let oEnd = oldEnd;
  let nStart = newStart;
  let nEnd = newEnd;

  let prefix = 0;
  const maxPrefix = Math.min(oEnd - oStart, nEnd - nStart);
  while (
    prefix < maxPrefix &&
    /\s/.test(original[oStart + prefix]) &&
    original[oStart + prefix] === replacement[nStart + prefix]
  ) {
    prefix += 1;
  }
  oStart += prefix;
  nStart += prefix;

  let suffix = 0;
  const maxSuffix = Math.min(oEnd - oStart, nEnd - nStart);
  while (
    suffix < maxSuffix &&
    /\s/.test(original[oEnd - 1 - suffix]) &&
    original[oEnd - 1 - suffix] === replacement[nEnd - 1 - suffix]
  ) {
    suffix += 1;
  }
  oEnd -= suffix;
  nEnd -= suffix;

  const origSlice = original.slice(oStart, oEnd);
  const replSlice = replacement.slice(nStart, nEnd);
  if (origSlice === replSlice) return null;

  return {
    oldStart: oStart,
    oldEnd: oEnd,
    newStart: nStart,
    newEnd: nEnd,
    original: origSlice,
    replacement: replSlice,
  };
}

/**
 * Compute word-level diff hunks between `original` and `replacement`.
 * Falls back to a single full-span hunk if the token matrix would exceed
 * `MAX_LCS_MATRIX_CELLS`.
 */
export function diffTokens(original: string, replacement: string): DiffHunk[] {
  if (original === replacement) return [];
  if (!original) {
    return [
      {
        oldStart: 0,
        oldEnd: 0,
        newStart: 0,
        newEnd: replacement.length,
        original: "",
        replacement,
      },
    ];
  }
  if (!replacement) {
    return [
      {
        oldStart: 0,
        oldEnd: original.length,
        newStart: 0,
        newEnd: 0,
        original,
        replacement: "",
      },
    ];
  }

  const oldTokens = tokenizeWithOffsets(original);
  const newTokens = tokenizeWithOffsets(replacement);

  // Strip shared prefix and suffix tokens to keep LCS matrix small and fast.
  let prefixCount = 0;
  const minLen = Math.min(oldTokens.length, newTokens.length);
  while (
    prefixCount < minLen &&
    oldTokens[prefixCount].text === newTokens[prefixCount].text
  ) {
    prefixCount += 1;
  }

  let suffixCount = 0;
  while (
    suffixCount < minLen - prefixCount &&
    oldTokens[oldTokens.length - 1 - suffixCount].text ===
      newTokens[newTokens.length - 1 - suffixCount].text
  ) {
    suffixCount += 1;
  }

  const a = oldTokens.slice(prefixCount, oldTokens.length - suffixCount);
  const b = newTokens.slice(prefixCount, newTokens.length - suffixCount);

  if (a.length === 0 && b.length === 0) return [];

  const oldMidStart =
    a.length > 0
      ? a[0].start
      : prefixCount > 0
        ? oldTokens[prefixCount - 1].end
        : 0;
  const oldMidEnd = a.length > 0 ? a[a.length - 1].end : oldMidStart;
  const newMidStart =
    b.length > 0
      ? b[0].start
      : prefixCount > 0
        ? newTokens[prefixCount - 1].end
        : 0;
  const newMidEnd = b.length > 0 ? b[b.length - 1].end : newMidStart;

  if (a.length === 0 || b.length === 0 || a.length * b.length > MAX_LCS_MATRIX_CELLS) {
    const single = trimHunkBoundaries(
      original,
      replacement,
      oldMidStart,
      oldMidEnd,
      newMidStart,
      newMidEnd,
    );
    return single ? [single] : [];
  }

  const m = a.length;
  const n = b.length;
  const cols = n + 1;
  // Compact flat Uint32Array DP table for LCS lengths
  const dp = new Uint32Array((m + 1) * cols);

  for (let i = m - 1; i >= 0; i -= 1) {
    const rowOffset = i * cols;
    const nextRowOffset = (i + 1) * cols;
    const aText = a[i].text;
    for (let j = n - 1; j >= 0; j -= 1) {
      if (aText === b[j].text) {
        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
      } else {
        const down = dp[nextRowOffset + j];
        const right = dp[rowOffset + j + 1];
        dp[rowOffset + j] = down >= right ? down : right;
      }
    }
  }

  const rawHunks: Array<{
    aStartIdx: number;
    aEndIdx: number;
    bStartIdx: number;
    bEndIdx: number;
  }> = [];

  let i = 0;
  let j = 0;
  let curAStart = -1;
  let curBStart = -1;

  while (i < m || j < n) {
    if (i < m && j < n && a[i].text === b[j].text) {
      if (curAStart !== -1) {
        rawHunks.push({
          aStartIdx: curAStart,
          aEndIdx: i,
          bStartIdx: curBStart,
          bEndIdx: j,
        });
        curAStart = -1;
        curBStart = -1;
      }
      i += 1;
      j += 1;
    } else {
      if (curAStart === -1) {
        curAStart = i;
        curBStart = j;
      }
      if (i < m && (j >= n || dp[(i + 1) * cols + j] >= dp[i * cols + j + 1])) {
        i += 1;
      } else {
        j += 1;
      }
    }
  }

  if (curAStart !== -1) {
    rawHunks.push({
      aStartIdx: curAStart,
      aEndIdx: m,
      bStartIdx: curBStart,
      bEndIdx: n,
    });
  }

  const coalesced = coalesceRawHunks(a, rawHunks);
  const hunks: DiffHunk[] = [];

  for (const h of coalesced) {
    const oStart =
      h.aStartIdx < h.aEndIdx
        ? a[h.aStartIdx].start
        : h.aStartIdx > 0
          ? a[h.aStartIdx - 1].end
          : oldMidStart;
    const oEnd = h.aStartIdx < h.aEndIdx ? a[h.aEndIdx - 1].end : oStart;

    const nStart =
      h.bStartIdx < h.bEndIdx
        ? b[h.bStartIdx].start
        : h.bStartIdx > 0
          ? b[h.bStartIdx - 1].end
          : newMidStart;
    const nEnd = h.bStartIdx < h.bEndIdx ? b[h.bEndIdx - 1].end : nStart;

    const trimmed = trimHunkBoundaries(original, replacement, oStart, oEnd, nStart, nEnd);
    if (trimmed) {
      hunks.push(trimmed);
    }
  }

  return hunks;
}

function coalesceRawHunks(
  a: TextToken[],
  rawHunks: Array<{
    aStartIdx: number;
    aEndIdx: number;
    bStartIdx: number;
    bEndIdx: number;
  }>,
) {
  if (rawHunks.length <= 1) return rawHunks;

  const merged: typeof rawHunks = [{ ...rawHunks[0] }];
  for (let k = 1; k < rawHunks.length; k += 1) {
    const prev = merged[merged.length - 1];
    const next = rawHunks[k];
    const gapTokens = a.slice(prev.aEndIdx, next.aStartIdx);
    const bridgeLength = gapTokens.reduce((sum, t) => sum + t.text.length, 0);
    const nonWsWords = gapTokens.filter((t) => !t.isWhitespace).length;

    if (
      gapTokens.length === 0 ||
      nonWsWords === 0 ||
      (nonWsWords <= 2 && bridgeLength <= 16)
    ) {
      prev.aEndIdx = next.aEndIdx;
      prev.bEndIdx = next.bEndIdx;
    } else {
      merged.push({ ...next });
    }
  }

  return merged;
}

/**
 * Coalesce already-materialized `DiffHunk`s separated by whitespace or up to
 * two short words (<= 16 chars total bridge).
 */
export function coalesceDiffHunks(
  original: string,
  replacement: string,
  hunks: DiffHunk[],
): DiffHunk[] {
  if (hunks.length <= 1) return hunks;

  const merged: DiffHunk[] = [{ ...hunks[0] }];
  for (let k = 1; k < hunks.length; k += 1) {
    const prev = merged[merged.length - 1];
    const next = hunks[k];
    const bridge = original.slice(prev.oldEnd, next.oldStart);
    const bridgeTokens = tokenizeWithOffsets(bridge);
    const nonWsWords = bridgeTokens.filter((t) => !t.isWhitespace).length;

    if (
      bridge.length === 0 ||
      nonWsWords === 0 ||
      (nonWsWords <= 2 && bridge.length <= 16)
    ) {
      const combined = trimHunkBoundaries(
        original,
        replacement,
        prev.oldStart,
        next.oldEnd,
        prev.newStart,
        next.newEnd,
      );
      if (combined) {
        merged[merged.length - 1] = combined;
      }
    } else {
      merged.push({ ...next });
    }
  }

  return merged;
}

/**
 * Build a character-position map for a single paragraph or slice so character
 * offsets map accurately across inline marks (bold, italic, link, etc.).
 */
function buildNodeCharMap(
  node: ProseMirrorNode,
  contentStart: number,
  clipFrom?: number,
  clipTo?: number,
): {
  text: string;
  charPositions: number[];
  firstPos: number;
  lastPos: number;
} {
  let text = "";
  const charPositions: number[] = [];

  node.forEach((child, childOffset) => {
    if (child.isText && child.text) {
      for (let i = 0; i < child.text.length; i += 1) {
        const docPos = contentStart + childOffset + i;
        if (clipFrom !== undefined && docPos < clipFrom) continue;
        if (clipTo !== undefined && docPos >= clipTo) continue;
        charPositions.push(docPos);
        text += child.text[i];
      }
    } else {
      const docPos = contentStart + childOffset;
      if (clipFrom !== undefined && docPos < clipFrom) return;
      if (clipTo !== undefined && docPos >= clipTo) return;
      charPositions.push(docPos);
      text += "\n";
    }
  });

  const firstPos = charPositions.length > 0 ? charPositions[0] : (clipFrom ?? contentStart);
  const lastPos =
    charPositions.length > 0
      ? charPositions[charPositions.length - 1] + 1
      : (clipTo ?? contentStart);

  return { text, charPositions, firstPos, lastPos };
}

function makeOffsetMappers(
  charPositions: number[],
  fallbackStart: number,
  fallbackEnd: number,
) {
  return {
    mapOffset: (offsetInText: number) => {
      if (charPositions.length === 0) return fallbackStart;
      if (offsetInText <= 0) return charPositions[0];
      if (offsetInText >= charPositions.length) {
        return charPositions[charPositions.length - 1] + 1;
      }
      return charPositions[offsetInText];
    },
    mapEndOffset: (endOffsetInText: number) => {
      if (charPositions.length === 0) return fallbackEnd;
      if (endOffsetInText <= 0) return charPositions[0];
      if (endOffsetInText >= charPositions.length) {
        return charPositions[charPositions.length - 1] + 1;
      }
      return charPositions[endOffsetInText - 1] + 1;
    },
  };
}

/**
 * Extract all non-empty prose paragraphs (skipping codeBlock, mermaidBlock,
 * and table subtrees) intersecting an optional selection range.
 */
export function extractTrackableParagraphs(
  doc: ProseMirrorNode,
  selectionRange?: { from: number; to: number } | null,
): TrackableParagraph[] {
  const paragraphs: TrackableParagraph[] = [];
  const hasSelection = Boolean(
    selectionRange && selectionRange.from < selectionRange.to,
  );

  doc.descendants((node, pos) => {
    const name = node.type.name;
    if (name === "codeBlock" || name === "mermaidBlock" || name === "table") {
      return false;
    }

    if (name === "paragraph") {
      const nodeFrom = pos;
      const nodeTo = pos + node.nodeSize;
      const contentFrom = pos + 1;
      const contentTo = nodeTo - 1;

      if (
        hasSelection &&
        selectionRange &&
        (contentTo < selectionRange.from || contentFrom > selectionRange.to)
      ) {
        return false;
      }

      const { text, charPositions } = buildNodeCharMap(node, contentFrom);
      if (text.trim().length === 0) return false;

      const $pos = doc.resolve(pos);
      const parentKey = `${$pos.depth}:${$pos.depth > 0 ? $pos.start($pos.depth) : 0}`;
      const mappers = makeOffsetMappers(charPositions, contentFrom, contentTo);

      paragraphs.push({
        index: paragraphs.length,
        nodeFrom,
        nodeTo,
        contentFrom,
        contentTo,
        parentKey,
        text,
        charPositions,
        ...mappers,
      });

      return false;
    }

    return true;
  });

  return paragraphs;
}

/**
 * Parse model output into tagged `[Pn]` blocks or blank-line-delimited plain
 * Markdown blocks while keeping multi-line lists and blockquotes intact.
 */
export function parseRevisedBlocks(raw: string): RevisedBlock[] {
  if (!raw || !raw.trim()) return [];

  let cleaned = raw.trim();
  const fenceMatch = cleaned.match(OUTER_FENCE_RE);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  const lines = cleaned.split(/\r?\n/);
  const hasExplicitTags = lines.some((line) => PARAGRAPH_TAG_RE.test(line.trim()));

  if (hasExplicitTags) {
    const blocks: RevisedBlock[] = [];
    let currentTag: number | null = null;
    let currentLines: string[] = [];

    const flush = () => {
      const text = currentLines.join("\n").trim();
      if (text) {
        blocks.push({ tagIndex: currentTag, text });
      }
      currentLines = [];
      currentTag = null;
    };

    for (const line of lines) {
      const trimmed = line.trim();
      const tagMatch = trimmed.match(PARAGRAPH_TAG_RE);
      if (tagMatch) {
        flush();
        currentTag = Number.parseInt(tagMatch[1], 10);
        const remainder = trimmed.slice(tagMatch[0].length);
        if (remainder) {
          currentLines.push(remainder);
        }
      } else if (trimmed.length === 0) {
        if (currentLines.length > 0 && currentTag !== null) {
          // Allow blank line only if next content belongs to another tag or paragraph.
          currentLines.push("");
        } else {
          flush();
        }
      } else {
        currentLines.push(line);
      }
    }
    flush();

    // Trim trailing blank lines accidentally collected inside tagged blocks
    return blocks
      .map((b) => ({
        tagIndex: b.tagIndex,
        text: b.text.replace(/\n{3,}/g, "\n\n").trim(),
      }))
      .filter((b) => b.text.length > 0);
  }

  return cleaned
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((text) => ({ tagIndex: null, text }));
}

function normalizedTokenSet(text: string): Set<string> {
  const tokens = tokenizeWithOffsets(text.toLowerCase());
  const set = new Set<string>();
  for (const t of tokens) {
    if (!t.isWhitespace) set.add(t.text);
  }
  return set;
}

function diceSimilarity(a: string, b: string): number {
  const trimmedA = a.trim().toLowerCase();
  const trimmedB = b.trim().toLowerCase();
  if (!trimmedA || !trimmedB) return 0;
  if (trimmedA === trimmedB) return 1;

  const setA = normalizedTokenSet(trimmedA);
  const setB = normalizedTokenSet(trimmedB);
  if (setA.size === 0 || setB.size === 0) return 0;

  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap += 1;
  }
  return (2 * overlap) / (setA.size + setB.size);
}

function computeChangeRatio(
  original: string,
  replacement: string,
  hunks: DiffHunk[],
): number {
  const denom = Math.max(original.length, replacement.length, 1);
  const changed = hunks.reduce(
    (sum, h) => sum + Math.max(h.original.length, h.replacement.length),
    0,
  );
  return changed / denom;
}

function areContiguousSiblings(
  paragraphs: TrackableParagraph[],
  allowBlankLineSeparators = false,
  doc?: ProseMirrorNode,
): boolean {
  if (paragraphs.length < 2) return false;
  const parentKey = paragraphs[0].parentKey;
  for (let i = 1; i < paragraphs.length; i += 1) {
    const prev = paragraphs[i - 1];
    const curr = paragraphs[i];
    if (curr.parentKey !== parentKey) return false;
    if (!allowBlankLineSeparators && curr.nodeFrom !== prev.nodeTo) {
      return false;
    }
    if (allowBlankLineSeparators) {
      if (curr.nodeFrom < prev.nodeTo) return false;
      if (curr.nodeFrom > prev.nodeTo) {
        if (!doc) return false;
        const gapText = doc.textBetween(prev.nodeTo, curr.nodeFrom, "");
        if (gapText.trim().length > 0) return false;
      }
    }
  }
  return true;
}

function formatOrderSummary(indices: number[]): string {
  return indices.map((idx) => `P${idx + 1}`).join(" → ");
}

function emitParagraphDiffSuggestions(
  origText: string,
  revText: string,
  contentFrom: number,
  contentTo: number,
  nodeFrom: number,
  nodeTo: number,
  mappers: { mapOffset: (i: number) => number; mapEndOffset: (i: number) => number },
  options: ComputeRevisionOptions,
): GrammarSuggestion[] {
  if (origText.trim() === revText.trim()) return [];

  const threshold = options.blockThreshold ?? DEFAULT_BLOCK_THRESHOLD;
  const presetLabel = options.presetLabel;
  const isLatex = options.isLatex ?? false;
  const isMd = !isLatex && hasMarkdownBlockSyntax(revText);
  const hunks = coalesceDiffHunks(origText, revText, diffTokens(origText, revText));
  const changeRatio = computeChangeRatio(origText, revText, hunks);

  if (isMd || changeRatio >= threshold || hunks.length === 0) {
    const from = isMd ? nodeFrom : contentFrom;
    const to = isMd ? nodeTo : contentTo;
    return [
      {
        id: `block:${from}:${to}:${origText.length}:${revText.length}`,
        from,
        to,
        category: "rewrite",
        kind: "block",
        original: origText,
        replacement: revText,
        reason:
          options.reason ??
          (isMd
            ? "Restructured paragraph with Markdown formatting"
            : "Rewritten paragraph for improved clarity and flow"),
        sentenceText: origText,
        isMarkdownBlock: isMd,
        presetLabel,
      },
    ];
  }

  const inlineCategory: ReviewCategory =
    options.category && options.category !== "reorder"
      ? options.category
      : "style";

  const results: GrammarSuggestion[] = [];
  for (const h of hunks) {
    if (
      isLatex &&
      overlapsProtectedLatex(origText, h.oldStart, h.oldEnd, h.replacement)
    ) {
      continue;
    }

    const from =
      h.original.length === 0
        ? h.oldStart >= origText.length
          ? contentTo
          : mappers.mapOffset(h.oldStart)
        : mappers.mapOffset(h.oldStart);
    const to =
      h.original.length === 0
        ? from
        : mappers.mapEndOffset(h.oldEnd);

    const kindReason =
      options.reason ??
      (h.original === ""
        ? "Insert suggested text"
        : h.replacement === ""
          ? "Remove redundant text"
          : "Refined phrasing");

    results.push({
      id: `inline:${from}:${to}:${h.original}:${h.replacement}`,
      from,
      to,
      category: inlineCategory,
      kind: "inline",
      original: h.original,
      replacement: h.replacement,
      reason: kindReason,
      sentenceText: origText,
      presetLabel,
    });
  }

  return results;
}

/**
 * Align revised blocks (tagged `[Pn]` or plain) against extracted document
 * paragraphs, emitting `inline`, `block`, and `reorder` Track Changes items.
 */
export function computeRevisionsFromParagraphs(
  originals: TrackableParagraph[],
  rawRevised: string,
  options: ComputeRevisionOptions = {},
): GrammarSuggestion[] {
  if (originals.length === 0) return [];
  const revisedBlocks = parseRevisedBlocks(rawRevised);
  if (revisedBlocks.length === 0) return [];

  const allowReorder = options.detectReorder !== false;

  // Step 1: match via explicit [Pn] tag first.
  const matchedOrigIndex: Array<number | null> = revisedBlocks.map(() => null);
  const usedOrig = new Set<number>();

  for (let r = 0; r < revisedBlocks.length; r += 1) {
    const tag = revisedBlocks[r].tagIndex;
    if (tag !== null && tag >= 1 && tag <= originals.length) {
      const idx = tag - 1;
      if (!usedOrig.has(idx)) {
        matchedOrigIndex[r] = idx;
        usedOrig.add(idx);
      }
    }
  }

  // Step 2: similarity-based fallback for untagged blocks.
  for (let r = 0; r < revisedBlocks.length; r += 1) {
    if (matchedOrigIndex[r] !== null) continue;
    let bestIdx = -1;
    let bestScore = SIMILARITY_THRESHOLD;

    for (let o = 0; o < originals.length; o += 1) {
      if (usedOrig.has(o)) continue;
      const score = diceSimilarity(originals[o].text, revisedBlocks[r].text);
      if (score >= bestScore) {
        bestScore = score;
        bestIdx = o;
      }
    }

    if (bestIdx >= 0) {
      matchedOrigIndex[r] = bestIdx;
      usedOrig.add(bestIdx);
    }
  }

  const allMatched =
    revisedBlocks.length === originals.length &&
    matchedOrigIndex.every((idx) => idx !== null);

  // Structural fallback: paragraphs were merged/split or transformed into a list/heading.
  if (!allMatched) {
    // If single original paragraph and single revised block, diff it normally.
    if (originals.length === 1 && revisedBlocks.length === 1) {
      const orig = originals[0];
      return emitParagraphDiffSuggestions(
        orig.text,
        revisedBlocks[0].text,
        orig.contentFrom,
        orig.contentTo,
        orig.nodeFrom,
        orig.nodeTo,
        orig,
        options,
      );
    }

    // If every block shares the same text modulo whitespace, nothing changed.
    const origCombined = originals.map((o) => o.text).join("\n\n");
    const revCombined = revisedBlocks.map((b) => b.text).join("\n\n");
    if (origCombined.trim() === revCombined.trim()) return [];

    const first = originals[0];
    const last = originals[originals.length - 1];
    return [
      {
        id: `block:${first.nodeFrom}:${last.nodeTo}:${origCombined.length}:${revCombined.length}`,
        from: first.nodeFrom,
        to: last.nodeTo,
        category: "rewrite",
        kind: "block",
        original: origCombined,
        replacement: revCombined,
        reason:
          options.reason ??
          "Restructured section layout and paragraphs",
        sentenceText: origCombined,
        isMarkdownBlock: true,
        presetLabel: options.presetLabel,
      },
    ];
  }

  const orderedOrigIndices = matchedOrigIndex as number[];
  const suggestions: GrammarSuggestion[] = [];

  // Step 3: detect paragraph reordering over contiguous same-parent blocks.
  const isPermuted = orderedOrigIndices.some((origIdx, newIdx) => origIdx !== newIdx);
  if (
    allowReorder &&
    isPermuted &&
    areContiguousSiblings(
      originals,
      options.allowBlankLineSeparators ?? options.isLatex ?? false,
      options.doc,
    )
  ) {
    const spanFrom = originals[0].nodeFrom;
    const spanTo = originals[originals.length - 1].nodeTo;
    const reorderItems: ReorderParagraphItem[] = orderedOrigIndices.map(
      (origIdx, newIdx) => {
        const orig = originals[origIdx];
        return {
          originalIndex: origIdx,
          newIndex: newIdx,
          from: orig.nodeFrom,
          to: orig.nodeTo,
          preview: orig.text.trim().slice(0, 72),
        };
      },
    );

    suggestions.push({
      id: `reorder:${spanFrom}:${spanTo}:${orderedOrigIndices.join(",")}`,
      from: spanFrom,
      to: spanTo,
      category: "reorder",
      kind: "reorder",
      original: formatOrderSummary(originals.map((_, idx) => idx)),
      replacement: formatOrderSummary(orderedOrigIndices),
      reason: "Reorder paragraphs for better flow",
      sentenceText: reorderItems
        .map((item) => `P${item.originalIndex + 1}: ${item.preview}`)
        .join("\n"),
      reorderItems,
      presetLabel: options.presetLabel,
    });
  }

  // Step 4: emit per-paragraph inline or block diffs anchored to original positions.
  for (let r = 0; r < revisedBlocks.length; r += 1) {
    const orig = originals[orderedOrigIndices[r]];
    const rev = revisedBlocks[r];
    suggestions.push(
      ...emitParagraphDiffSuggestions(
        orig.text,
        rev.text,
        orig.contentFrom,
        orig.contentTo,
        orig.nodeFrom,
        orig.nodeTo,
        orig,
        options,
      ),
    );
  }

  return suggestions.sort((a, b) => {
    if (a.from !== b.from) return a.from - b.from;
    // Place reorder card before inner inline edits on the same starting offset.
    if (a.kind === "reorder" && b.kind !== "reorder") return -1;
    if (b.kind === "reorder" && a.kind !== "reorder") return 1;
    return a.to - b.to;
  });
}

/**
 * Diff an externally generated rewrite (from `AIEditToolbar` or `AIChatSidebar`)
 * against the active ProseMirror selection (or full document when empty).
 */
export function computeRevisionsFromSelectionRewrite(
  doc: ProseMirrorNode,
  selectionRange: { from: number; to: number } | null,
  rewrittenText: string,
  options: ComputeRevisionOptions = {},
): GrammarSuggestion[] {
  const cleanedRewrite = rewrittenText
    .trim()
    .replace(OUTER_FENCE_RE, "$1")
    .trim();
  if (!cleanedRewrite) return [];

  if (selectionRange && selectionRange.from < selectionRange.to) {
    const from = Math.max(0, Math.min(selectionRange.from, doc.content.size));
    const to = Math.max(from, Math.min(selectionRange.to, doc.content.size));
    const $from = doc.resolve(from);
    const $to = doc.resolve(to);

    if (
      $from.sameParent($to) &&
      $from.parent.type.name === "paragraph" &&
      (options.isLatex || !hasMarkdownBlockSyntax(cleanedRewrite))
    ) {
      const contentStart = $from.start($from.depth);
      const { text, charPositions } = buildNodeCharMap(
        $from.parent,
        contentStart,
        from,
        to,
      );
      if (text.length === 0) return [];
      const mappers = makeOffsetMappers(charPositions, from, to);

      return emitParagraphDiffSuggestions(
        text,
        cleanedRewrite,
        from,
        to,
        $from.before($from.depth),
        $from.after($from.depth),
        mappers,
        { category: "style", ...options },
      );
    }

    const paragraphs = extractTrackableParagraphs(doc, { from, to });
    return computeRevisionsFromParagraphs(paragraphs, cleanedRewrite, {
      ...options,
      doc,
    });
  }

  const paragraphs = extractTrackableParagraphs(doc, null);
  return computeRevisionsFromParagraphs(paragraphs, cleanedRewrite, {
    ...options,
    doc,
  });
}
