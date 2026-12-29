import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { overlapsProtectedLatex } from "./latex";
import type { WritingMode } from "./writingAutocomplete";

export type ReviewCategory = "grammar" | "style" | "rewrite" | "reorder";

export type RevisionKind = "inline" | "block" | "reorder";

export type ReviewDisplayMode = "track" | "clean";

export interface ReorderParagraphItem {
  originalIndex: number;
  newIndex: number;
  from: number;
  to: number;
  preview: string;
}

export const REVIEW_CATEGORIES: ReadonlyArray<{
  id: ReviewCategory;
  label: string;
  dotClass: string;
  badgeClass: string;
}> = [
  {
    id: "grammar",
    label: "Grammar",
    dotClass: "bg-amber-500",
    badgeClass: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  {
    id: "style",
    label: "Style",
    dotClass: "bg-emerald-500",
    badgeClass: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  {
    id: "rewrite",
    label: "Rewrite",
    dotClass: "bg-violet-500",
    badgeClass: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  },
  {
    id: "reorder",
    label: "Reorder",
    dotClass: "bg-sky-500",
    badgeClass: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
];

export interface GrammarEdit {
  category?: ReviewCategory;
  original: string;
  replacement: string;
  reason: string;
}

export interface GrammarSuggestion {
  id: string;
  from: number;
  to: number;
  category: ReviewCategory;
  original: string;
  replacement: string;
  reason: string;
  sentenceText: string;
  kind?: RevisionKind;
  reorderItems?: ReorderParagraphItem[];
  isMarkdownBlock?: boolean;
  presetLabel?: string;
}

export type ReviewSuggestion = GrammarSuggestion;

export interface ExtractedSentence {
  sentence: string;
  from: number;
  to: number;
  isComplete: boolean;
  mapOffset: (offsetInSentence: number) => number;
  mapEndOffset: (endOffsetInSentence: number) => number;
}

export interface FetchGrammarParams {
  url: string;
  model: string;
  sentence: string;
  writingMode?: WritingMode;
  isLatex?: boolean;
  signal?: AbortSignal;
}

export const GRAMMAR_COMPLETE_DELAY_MS = 500;
export const GRAMMAR_PAUSE_DELAY_MS = 1100;
export const GRAMMAR_TIMEOUT_MS = 12000;
export const MAX_GRAMMAR_CACHE = 100;
export const MAX_ON_DEMAND_PARAGRAPHS = 30;
export const MAX_ON_DEMAND_SENTENCES = 60;

export function makeIgnoreKey(original: string, replacement: string): string {
  return `${original.trim().toLowerCase()}→${replacement.trim().toLowerCase()}`;
}

/**
 * Extract the most recently finished sentence (or active clause on pause) around
 * `pos`, keeping an exact character-to-ProseMirror-position map across inline marks.
 */
export function extractRecentSentence(
  doc: ProseMirrorNode,
  pos: number,
): ExtractedSentence | null {
  const clampedPos = Math.max(0, Math.min(pos, doc.content.size));
  const $from = doc.resolve(clampedPos);

  if ($from.parent.type.name !== "paragraph") return null;

  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (name === "codeBlock" || name === "mermaidBlock") {
      return null;
    }
  }

  let targetNode = $from.parent;
  let targetContentStart = $from.start($from.depth);
  let cursorOffsetInNode = $from.parentOffset;
  let fromPreviousParagraph = false;

  // If the user just pressed Enter onto an empty paragraph, inspect the
  // immediately preceding paragraph so the finished sentence still gets checked.
  if (targetNode.textContent.trim().length === 0 && $from.depth >= 1) {
    const parentContainer = $from.node($from.depth - 1);
    const indexInParent = $from.index($from.depth - 1);
    if (indexInParent > 0) {
      const prevNode = parentContainer.child(indexInParent - 1);
      if (
        prevNode.type.name === "paragraph" &&
        prevNode.textContent.trim().length > 0
      ) {
        targetNode = prevNode;
        targetContentStart = $from.before($from.depth) - prevNode.nodeSize + 1;
        cursorOffsetInNode = prevNode.content.size;
        fromPreviousParagraph = true;
      }
    }
  }

  let paraText = "";
  const charPositions: number[] = [];
  let cursorTextIdx = -1;

  targetNode.forEach((child, childOffset) => {
    if (cursorTextIdx === -1 && cursorOffsetInNode <= childOffset) {
      cursorTextIdx = paraText.length;
    }

    if (child.isText && child.text) {
      if (
        cursorTextIdx === -1 &&
        cursorOffsetInNode <= childOffset + child.text.length
      ) {
        cursorTextIdx =
          paraText.length + Math.max(0, cursorOffsetInNode - childOffset);
      }
      for (let i = 0; i < child.text.length; i++) {
        charPositions.push(targetContentStart + childOffset + i);
        paraText += child.text[i];
      }
    } else {
      charPositions.push(targetContentStart + childOffset);
      paraText += "\n";
    }
  });

  if (cursorTextIdx === -1) {
    cursorTextIdx = paraText.length;
  }

  const textUpToCursor = paraText.slice(0, cursorTextIdx);
  const trimmedUpToCursor = textUpToCursor.replace(/\s+$/, "");
  const trimmedEndLen = trimmedUpToCursor.length;
  if (trimmedEndLen === 0) return null;

  const isComplete = fromPreviousParagraph || /[.!?]$/.test(trimmedUpToCursor);

  let sentStart = 0;
  const boundaryRegex = /[.!?]+(?:\s+|$)/g;
  for (const match of trimmedUpToCursor.matchAll(boundaryRegex)) {
    const matchEnd = (match.index ?? 0) + match[0].length;
    if (matchEnd < trimmedEndLen) {
      sentStart = matchEnd;
    }
  }

  while (sentStart < trimmedEndLen && /\s/.test(paraText[sentStart])) {
    sentStart += 1;
  }

  const sentEnd = trimmedEndLen;
  if (sentStart >= sentEnd) return null;

  const sentence = paraText.slice(sentStart, sentEnd);
  const words = sentence.trim().split(/\s+/).filter(Boolean).length;
  const nonWs = sentence.replace(/\s/g, "").length;

  if (isComplete) {
    if (words < 2 || nonWs < 6) return null;
  } else {
    if (words < 3 || nonWs < 12) return null;
  }

  return {
    sentence,
    from: charPositions[sentStart],
    to: charPositions[sentEnd - 1] + 1,
    isComplete,
    mapOffset: (offsetInSentence: number) =>
      charPositions[sentStart + offsetInSentence],
    mapEndOffset: (endOffsetInSentence: number) =>
      charPositions[sentStart + endOffsetInSentence - 1] + 1,
  };
}

/**
 * Extract all prose paragraph blocks (or those intersecting `selectionRange`)
 * for on-demand grammar & spelling review, skipping headings and code blocks.
 */
export function extractParagraphBlocks(
  doc: ProseMirrorNode,
  selectionRange?: { from: number; to: number } | null,
): ExtractedSentence[] {
  const blocks: ExtractedSentence[] = [];
  const hasSelection = Boolean(
    selectionRange && selectionRange.from < selectionRange.to,
  );

  doc.descendants((node, pos) => {
    if (blocks.length >= MAX_ON_DEMAND_PARAGRAPHS) return false;

    const name = node.type.name;
    if (name === "codeBlock" || name === "mermaidBlock" || name === "heading") {
      return false;
    }

    if (name === "paragraph") {
      const contentStart = pos + 1;
      const contentEnd = pos + node.nodeSize - 1;

      if (
        hasSelection &&
        selectionRange &&
        (contentEnd < selectionRange.from || contentStart > selectionRange.to)
      ) {
        return false;
      }

      let paraText = "";
      const charPositions: number[] = [];

      node.forEach((child, childOffset) => {
        if (child.isText && child.text) {
          for (let i = 0; i < child.text.length; i++) {
            charPositions.push(contentStart + childOffset + i);
            paraText += child.text[i];
          }
        } else {
          charPositions.push(contentStart + childOffset);
          paraText += "\n";
        }
      });

      let start = 0;
      let end = paraText.length;
      while (start < end && /\s/.test(paraText[start])) start += 1;
      while (end > start && /\s/.test(paraText[end - 1])) end -= 1;

      if (start < end) {
        const text = paraText.slice(start, end);
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        const nonWs = text.replace(/\s/g, "").length;
        if (words >= 2 && nonWs >= 6) {
          blocks.push({
            sentence: text,
            from: charPositions[start],
            to: charPositions[end - 1] + 1,
            isComplete: true,
            mapOffset: (offsetInSentence: number) =>
              charPositions[start + offsetInSentence],
            mapEndOffset: (endOffsetInSentence: number) =>
              charPositions[start + endOffsetInSentence - 1] + 1,
          });
        }
      }

      return false;
    }

    return true;
  });

  return blocks;
}

const ABBREVIATION_TAIL_RE =
  /(?:^|[\s(])(?:e\.g|i\.e|et al|al|Dr|Mr|Mrs|Ms|Prof|Fig|Figs|Eq|Eqs|Sec|Ch|Vol|No|vs|etc|approx|cf|viz)\.\s*$/i;

/**
 * Split prose paragraphs into individual sentences with exact ProseMirror
 * document offset mappers, skipping headings and code blocks.
 */
export function extractDocumentSentences(
  doc: ProseMirrorNode,
  selectionRange?: { from: number; to: number } | null,
): ExtractedSentence[] {
  const paragraphs = extractParagraphBlocks(doc, selectionRange);
  const sentences: ExtractedSentence[] = [];
  const hasSelection = Boolean(
    selectionRange && selectionRange.from < selectionRange.to,
  );

  for (const para of paragraphs) {
    if (sentences.length >= MAX_ON_DEMAND_SENTENCES) break;

    const text = para.sentence;
    const boundaryRe = /[.!?]+(?:\s+|$)/g;
    let sliceStart = 0;

    const pushSlice = (rawStart: number, rawEnd: number) => {
      if (sentences.length >= MAX_ON_DEMAND_SENTENCES) return;
      let s = rawStart;
      let e = rawEnd;
      while (s < e && /\s/.test(text[s])) s += 1;
      while (e > s && /\s/.test(text[e - 1])) e -= 1;
      if (s >= e) return;

      const sliceText = text.slice(s, e);
      const words = sliceText.trim().split(/\s+/).filter(Boolean).length;
      const nonWs = sliceText.replace(/\s/g, "").length;
      if (words < 2 || nonWs < 6) return;

      const from = para.mapOffset(s);
      const to = para.mapEndOffset(e);

      if (
        hasSelection &&
        selectionRange &&
        (to < selectionRange.from || from > selectionRange.to)
      ) {
        return;
      }

      sentences.push({
        sentence: sliceText,
        from,
        to,
        isComplete: true,
        mapOffset: (offsetInSentence: number) => para.mapOffset(s + offsetInSentence),
        mapEndOffset: (endOffsetInSentence: number) =>
          para.mapEndOffset(s + endOffsetInSentence),
      });
    };

    for (const match of text.matchAll(boundaryRe)) {
      const idx = match.index ?? 0;
      const matchEnd = idx + match[0].length;
      const upToDot = text.slice(sliceStart, idx + 1);
      if (match[0].startsWith(".") && ABBREVIATION_TAIL_RE.test(upToDot)) {
        continue;
      }
      pushSlice(sliceStart, matchEnd);
      sliceStart = matchEnd;
    }

    if (sliceStart < text.length) {
      pushSlice(sliceStart, text.length);
    }
  }

  return sentences;
}

const MODE_STYLE_GUIDANCE: Record<WritingMode, string> = {
  auto: "Match the author's natural tone while improving clarity and flow.",
  academic:
    "Target formal scholarly prose suitable for research papers: objective tone, precise academic vocabulary, clear transitions, and zero colloquialisms.",
  concise:
    "Prioritize brevity: cut redundant filler words and tighten verbose phrases.",
  creative:
    "Preserve expressive narrative voice while sharpening imagery, rhythm, and word choice.",
};

/**
 * Build system and user messages instructing Ollama to return categorized JSON
 * edits across grammar and style.
 */
export function buildGrammarMessages(
  sentence: string,
  writingMode: WritingMode = "auto",
  isLatex = false,
): {
  system: string;
  user: string;
} {
  const systemParts = [
    "You are a Grammarly-style writing reviewer for prose and research papers.",
    'Inspect the given sentence and return ONLY a JSON object with this exact shape: {"edits":[{"category":"grammar"|"style","original":"exact wrong substring","replacement":"improved substring","reason":"concise 3-8 word explanation"}]}.',
    'Categories: "grammar" (fix grammar, spelling, subject-verb agreement, verb tense, articles, prepositions, and punctuation errors), "style" (make the sentence sound smooth and natural like a fluent native speaker while staying consistent with the document type and tone).',
    MODE_STYLE_GUIDANCE[writingMode],
    "NEVER alter technical/domain terms, proper nouns, variable names, citations, DOIs, or numbers, and NEVER fabricate facts.",
  ];
  if (isLatex) {
    systemParts.push(
      "The text is LaTeX (.tex) prose: preserve ALL LaTeX commands (\\cite{}, \\ref{}, \\eqref{}, \\label{}, \\textbf{}, \\emph{}, etc.), inline math ($...$, \\(...\\)), and escapes (\\%, \\&, \\_). NEVER output Markdown syntax.",
    );
  }
  systemParts.push(
    "Keep each original verbatim from the text and focused (1-8 words).",
    'If the text is already clear, natural, and correct, return {"edits":[]}.',
  );
  const system = systemParts.join(" ");

  return {
    system,
    user: `Text:\n${sentence}`,
  };
}

function normalizeCategory(raw: unknown): ReviewCategory {
  if (typeof raw !== "string") return "grammar";
  const norm = raw.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (
    norm === "reorder" ||
    norm === "move" ||
    norm === "moved" ||
    norm === "order"
  ) {
    return "reorder";
  }
  if (
    norm === "rewrite" ||
    norm === "restructure" ||
    norm === "reorganize"
  ) {
    return "rewrite";
  }
  if (
    norm === "style" ||
    norm === "tone" ||
    norm === "natural" ||
    norm === "clarity" ||
    norm === "word-choice" ||
    norm === "vocabulary" ||
    norm === "word" ||
    norm === "phrasing" ||
    norm === "phrase" ||
    norm === "phrases"
  ) {
    return "style";
  }
  return "grammar";
}

/**
 * Defensively parse JSON grammar & style edits returned by the model.
 */
export function parseGrammarResponse(raw: string): GrammarEdit[] {
  if (!raw) return [];

  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^\s*```(?:json)?\r?\n?/i, "").replace(/\r?\n?```\s*$/, "").trim();

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        parsed = JSON.parse(objMatch[0]);
      } catch {
        parsed = null;
      }
    }
  }

  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { edits?: unknown }).edits)
      ? (parsed as { edits: unknown[] }).edits
      : [];

  const edits: GrammarEdit[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const original = typeof rec.original === "string" ? rec.original : "";
    const replacement = typeof rec.replacement === "string" ? rec.replacement : "";
    if (!original || !replacement) continue;
    if (original === replacement || original.trim() === replacement.trim()) continue;
    if (original.length > 120) continue;

    const category = normalizeCategory(rec.category);
    const rawReason = typeof rec.reason === "string" ? rec.reason.trim() : "";
    const reason = rawReason ? rawReason.slice(0, 80) : "Suggested improvement";

    edits.push({ category, original, replacement, reason });
  }

  return edits;
}

function isWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[A-Za-z0-9]/.test(ch));
}

/**
 * Map model edits onto exact non-overlapping ProseMirror document positions,
 * skipping ignored edits and partial-word false matches.
 */
export function resolveGrammarEdits(
  extracted: ExtractedSentence,
  edits: GrammarEdit[],
  ignoredKeys?: ReadonlySet<string>,
  isLatex = false,
): GrammarSuggestion[] {
  const claimed: { start: number; end: number }[] = [];
  const results: GrammarSuggestion[] = [];
  const { sentence } = extracted;

  for (const edit of edits) {
    if (ignoredKeys?.has(makeIgnoreKey(edit.original, edit.replacement))) {
      continue;
    }

    let searchFrom = 0;
    while (searchFrom <= sentence.length - edit.original.length) {
      const idx = sentence.indexOf(edit.original, searchFrom);
      if (idx === -1) break;

      const end = idx + edit.original.length;
      const overlaps = claimed.some((r) => idx < r.end && end > r.start);
      const badStartBoundary =
        isWordChar(edit.original[0]) && isWordChar(sentence[idx - 1]);
      const badEndBoundary =
        isWordChar(edit.original[edit.original.length - 1]) &&
        isWordChar(sentence[end]);
      const breaksLatex =
        isLatex && overlapsProtectedLatex(sentence, idx, end, edit.replacement);

      if (!overlaps && !badStartBoundary && !badEndBoundary && !breaksLatex) {
        claimed.push({ start: idx, end });
        const from = extracted.mapOffset(idx);
        const to = extracted.mapEndOffset(end);
        results.push({
          id: `${from}:${to}:${edit.original}:${edit.replacement}`,
          from,
          to,
          category: edit.category ?? "grammar",
          original: edit.original,
          replacement: edit.replacement,
          reason: edit.reason,
          sentenceText: sentence,
        });
        break;
      }

      searchFrom = idx + 1;
    }
  }

  return results.sort((a, b) => a.from - b.from);
}

/**
 * Query local Ollama `/api/chat` for categorized grammar and style edits.
 */
export async function fetchGrammarFixes(
  params: FetchGrammarParams,
): Promise<GrammarEdit[]> {
  const apiUrl = params.url.trim().replace(/\/+$/, "");
  if (!apiUrl || !params.model || !params.sentence.trim()) return [];

  const { system, user } = buildGrammarMessages(
    params.sentence,
    params.writingMode ?? "auto",
    params.isLatex ?? false,
  );

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GRAMMAR_TIMEOUT_MS);

  const onCallerAbort = () => controller.abort();
  if (params.signal) {
    if (params.signal.aborted) {
      clearTimeout(timeoutId);
      return [];
    }
    params.signal.addEventListener("abort", onCallerAbort, { once: true });
  }

  try {
    const resp = await fetch(`${apiUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: params.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        stream: false,
        think: false,
        format: "json",
        keep_alive: "10m",
        options: {
          temperature: 0.1,
          num_predict: 260,
        },
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`Ollama grammar error: ${resp.status} ${errText}`);
    }

    const data = await resp.json().catch(() => null);
    const content = data?.message?.content ?? data?.response ?? "";
    return parseGrammarResponse(typeof content === "string" ? content : "");
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return [];
    }
    if (err instanceof Error && err.name === "AbortError") {
      return [];
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    params.signal?.removeEventListener("abort", onCallerAbort);
  }
}
