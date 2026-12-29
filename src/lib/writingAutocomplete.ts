import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { extractLatexHeadings } from "./latex";

export type WritingMode = "auto" | "academic" | "concise" | "creative";

export const WRITING_MODES: ReadonlyArray<{
  id: WritingMode;
  label: string;
  description: string;
}> = [
  { id: "auto", label: "Auto", description: "Adapts to the document's tone and domain" },
  { id: "academic", label: "Academic", description: "Formal scholarly prose without fabricated citations" },
  { id: "concise", label: "Concise", description: "Direct, filler-free phrasing" },
  { id: "creative", label: "Creative", description: "Narrative voice and imagery" },
];

export interface CompletionContext {
  headingTrail: string[];
  prefix: string;
  suffix: string;
}

export interface InlineCompletionParams {
  url: string;
  model: string;
  context: CompletionContext;
  writingMode: WritingMode;
  isLatex?: boolean;
  signal?: AbortSignal;
  onUpdate?: (text: string) => void;
}

export const MAX_PREFIX_CHARS = 1800;
export const MAX_SUFFIX_CHARS = 300;
export const MAX_HEADING_TRAIL = 6;
export const MIN_AUTO_PREFIX_NON_WS = 3;
export const MAX_COMPLETION_CHARS = 220;
export const REQUEST_TIMEOUT_MS = 12000;

export function formatTriggerDelay(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const secs = (ms / 1000).toFixed(1).replace(/\.0$/, "");
  return `${secs}s`;
}

/**
 * Extract the active heading hierarchy trail, preceding prose prefix, and
 * short lookahead suffix around `pos` in a ProseMirror document.
 */
export function extractCompletionContext(
  doc: ProseMirrorNode,
  pos: number,
  isLatex = false,
): CompletionContext {
  const clampedPos = Math.max(0, Math.min(pos, doc.content.size));
  const headingStack: { level: number; text: string }[] = [];

  if (isLatex) {
    for (const h of extractLatexHeadings(doc)) {
      if (h.pos >= clampedPos) break;
      while (
        headingStack.length > 0 &&
        headingStack[headingStack.length - 1].level >= h.level
      ) {
        headingStack.pop();
      }
      headingStack.push({ level: h.level, text: h.text });
    }
  } else {
    doc.descendants((node, nodePos) => {
      if (nodePos >= clampedPos) return false;
      if (node.type.name === "heading") {
        const nodeEnd = nodePos + node.nodeSize;
        if (nodeEnd <= clampedPos) {
          const level = typeof node.attrs?.level === "number" ? node.attrs.level : 1;
          const text = node.textContent.trim();
          if (text) {
            while (
              headingStack.length > 0 &&
              headingStack[headingStack.length - 1].level >= level
            ) {
              headingStack.pop();
            }
            headingStack.push({ level, text });
          }
        }
        return false;
      }
      return true;
    });
  }

  const headingTrail = headingStack.slice(-MAX_HEADING_TRAIL).map((h) => h.text);

  const rawPrefix = doc.textBetween(0, clampedPos, "\n\n", "\n");
  const prefix =
    rawPrefix.length > MAX_PREFIX_CHARS
      ? rawPrefix.slice(rawPrefix.length - MAX_PREFIX_CHARS)
      : rawPrefix;

  const suffixEnd = Math.min(doc.content.size, clampedPos + MAX_SUFFIX_CHARS + 50);
  const rawSuffix = doc.textBetween(clampedPos, suffixEnd, "\n\n", "\n");
  const suffix =
    rawSuffix.length > MAX_SUFFIX_CHARS
      ? rawSuffix.slice(0, MAX_SUFFIX_CHARS)
      : rawSuffix;

  return { headingTrail, prefix, suffix };
}

const MODE_INSTRUCTIONS: Record<WritingMode, string> = {
  auto: "Seamlessly mirror the document's existing tone, register, and domain.",
  academic:
    "Use formal scholarly prose, precise domain terminology consistent with preceding sections, and smooth logical transitions. NEVER fabricate citations, author names, years, DOIs, table numbers, or quantitative statistics.",
  concise: "Keep the continuation tight, direct, and free of filler words.",
  creative: "Match the narrative voice, imagery, and rhythm with a natural continuation.",
};

/**
 * Build system and user messages instructing Ollama to produce a concise
 * inline prose continuation at `<CURSOR>`.
 */
export function buildCompletionMessages(
  context: CompletionContext,
  writingMode: WritingMode,
  isLatex = false,
): { system: string; user: string } {
  const systemParts = [
    "You are an inline writing autocomplete engine (like code IntelliSense, but for prose).",
    "Output ONLY the exact text to insert immediately at <CURSOR> — one short phrase or sentence continuation (roughly 5-20 words).",
    "Never wrap the output in quotation marks or code fences, never repeat words that immediately precede <CURSOR>, and never add explanations, preambles, markdown headings, or bullet markers.",
    "Match the exact language (e.g., English, Thai, etc.), voice, and vocabulary of the preceding text.",
    MODE_INSTRUCTIONS[writingMode],
  ];
  if (isLatex) {
    systemParts.push(
      "The document is a LaTeX (.tex) manuscript. Write valid LaTeX prose, keep math delimiters and commands intact, never fabricate \\cite{} keys, and never output Markdown syntax.",
    );
  }
  const system = systemParts.join(" ");

  const parts: string[] = [];
  if (context.headingTrail.length > 0) {
    parts.push(`Section outline: ${context.headingTrail.join(" > ")}`);
  }

  const trimmedSuffix = context.suffix.trim();
  if (trimmedSuffix) {
    parts.push(`${context.prefix}<CURSOR>${trimmedSuffix}`);
  } else {
    parts.push(`${context.prefix}<CURSOR>`);
  }

  return {
    system,
    user: parts.join("\n\n"),
  };
}

/**
 * Strip accidental wrappers, collapse newlines, trim trailing-word overlaps
 * with `prefix`, and normalize leading spacing relative to `prefix`.
 */
export function sanitizeCompletion(raw: string, prefix: string): string {
  if (!raw) return "";

  let text = raw;

  // Strip echoed cursor marker first so trailing fences match cleanly
  text = text.replace(/<CURSOR>/g, "");
  // Strip accidental markdown code fences
  text = text.replace(/^\s*```[\w-]*\r?\n?/, "").replace(/\r?\n?```\s*$/, "");
  // Collapse newlines into single spaces and trim trailing whitespace/newlines
  text = text.replace(/\r?\n+/g, " ").replace(/\s+$/, "");

  if (!text.trim()) return "";

  // Strip outer matching quotes unless prefix ends with an unclosed quote
  const trimmedForQuote = text.trim();
  const hasLeadingQuote =
    (trimmedForQuote.startsWith('"') && trimmedForQuote.endsWith('"')) ||
    (trimmedForQuote.startsWith("“") && trimmedForQuote.endsWith("”"));
  if (hasLeadingQuote && trimmedForQuote.length >= 2) {
    const quoteCount = (prefix.match(/["“”]/g) || []).length;
    if (quoteCount % 2 === 0) {
      text = text.replace(/^\s*["“]/, "").replace(/["”]\s*$/, "");
    }
  }

  if (!text.trim()) return "";

  // Trim overlap if the model repeated the trailing 1-6 words of prefix
  const prefixTail = prefix.trimEnd();
  if (prefixTail) {
    const words = prefixTail.split(/\s+/).filter(Boolean);
    const maxWords = Math.min(6, words.length);
    const candidateTrimmed = text.replace(/^\s+/, "");
    const candidateLower = candidateTrimmed.toLowerCase();

    for (let count = maxWords; count >= 1; count--) {
      const tail = words.slice(-count).join(" ");
      if (tail.length > 40 || tail.length < 2) continue;
      const tailLower = tail.toLowerCase();
      if (candidateLower.startsWith(tailLower)) {
        const after = candidateTrimmed.slice(tail.length);
        // Ensure match ends on a boundary (end, whitespace, or punctuation)
        if (after === "" || /^[\s.,;:!?)}\]"']/.test(after)) {
          text = after;
          break;
        }
      }
    }
  }

  if (!text.trim()) return "";

  // Collapse multiple leading spaces to one
  text = text.replace(/^ {2,}/, " ");

  // Normalize leading whitespace relative to the character before cursor
  const lastPrefixChar = prefix.slice(-1);
  if (
    prefix.length === 0 ||
    /\s/.test(lastPrefixChar) ||
    /[([{"'“‘—–/-]/.test(lastPrefixChar)
  ) {
    text = text.replace(/^\s+/, "");
  } else if (
    /[.,;:!?)\]}]/.test(lastPrefixChar) &&
    /^[\p{L}\p{N}("'“‘]/u.test(text)
  ) {
    text = ` ${text}`;
  }

  if (!text.trim()) return "";

  // Defensive length cap
  if (text.length > MAX_COMPLETION_CHARS) {
    const sliced = text.slice(0, MAX_COMPLETION_CHARS);
    const lastSpace = sliced.lastIndexOf(" ");
    text = lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced;
  }

  return text;
}

/**
 * Split leading whitespace plus the next word/segment from `text`.
 * Uses `Intl.Segmenter` when available so Latin and Thai/CJK scripts behave cleanly.
 */
export function takeNextWord(text: string): { chunk: string; rest: string } {
  if (!text) return { chunk: "", rest: "" };

  const wsMatch = text.match(/^\s+/);
  const ws = wsMatch ? wsMatch[0] : "";
  const afterWs = text.slice(ws.length);
  if (!afterWs) return { chunk: ws, rest: "" };

  let seg = "";
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    try {
      const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
      for (const part of segmenter.segment(afterWs)) {
        if (part.segment) {
          seg = part.segment;
          break;
        }
      }
    } catch {
      seg = "";
    }
  }

  if (!seg) {
    const m = afterWs.match(/^\S+/);
    seg = m ? m[0] : afterWs;
  }

  const consumed = ws.length + seg.length;
  return {
    chunk: text.slice(0, consumed),
    rest: text.slice(consumed),
  };
}

/**
 * Stream an inline prose completion from local Ollama `/api/chat`.
 * Independent of `useOllama().generate` so it never triggers chat UI state or web search.
 */
export async function fetchInlineCompletion(
  params: InlineCompletionParams,
): Promise<string> {
  const apiUrl = params.url.trim().replace(/\/+$/, "");
  if (!apiUrl || !params.model) return "";

  const { system, user } = buildCompletionMessages(
    params.context,
    params.writingMode,
    params.isLatex ?? false,
  );

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const onCallerAbort = () => controller.abort();
  if (params.signal) {
    if (params.signal.aborted) {
      clearTimeout(timeoutId);
      return "";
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
        stream: true,
        think: false,
        keep_alive: "10m",
        options: {
          num_predict: 45,
          temperature: 0.35,
          stop: ["\n\n"],
        },
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`Ollama autocomplete error: ${resp.status} ${errText}`);
    }

    let rawText = "";
    let lastEmitted = "";

    const emitIfChanged = () => {
      const cleaned = sanitizeCompletion(rawText, params.context.prefix);
      if (cleaned !== lastEmitted) {
        lastEmitted = cleaned;
        params.onUpdate?.(cleaned);
      }
      return cleaned;
    };

    const reader = resp.body?.getReader();
    if (!reader) {
      const data = await resp.json().catch(() => null);
      rawText = data?.message?.content ?? data?.response ?? "";
      return emitIfChanged();
    }

    const decoder = new TextDecoder();
    let buffer = "";

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const json = JSON.parse(trimmed);
          const token = json.message?.content ?? json.response ?? "";
          if (token) {
            rawText += token;
            emitIfChanged();
          }
          if (json.error) {
            throw new Error(json.error);
          }
        } catch (err) {
          if (err instanceof Error && err.message.includes("Ollama")) {
            throw err;
          }
        }
      }
    }

    if (buffer.trim()) {
      try {
        const json = JSON.parse(buffer.trim());
        const token = json.message?.content ?? json.response ?? "";
        if (token) {
          rawText += token;
        }
      } catch {
        // Ignore incomplete trailing JSON fragment
      }
    }

    return emitIfChanged();
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return "";
    }
    if (err instanceof Error && err.name === "AbortError") {
      return "";
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    params.signal?.removeEventListener("abort", onCallerAbort);
  }
}
