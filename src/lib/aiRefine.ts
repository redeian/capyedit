import type { TrackableParagraph } from "./revisionDiff";
import type { WritingMode } from "./writingAutocomplete";

export type RefinePresetId = "polish" | "concise" | "academic" | "restructure";

export interface RefinePreset {
  id: RefinePresetId;
  label: string;
  description: string;
  instruction: string;
  allowReorder: boolean;
}

export const REFINE_PRESETS: ReadonlyArray<RefinePreset> = [
  {
    id: "polish",
    label: "Polish",
    description: "Clarity & natural flow",
    instruction:
      "Improve clarity, word choice, grammar, and natural flow while preserving the original meaning and tone.",
    allowReorder: false,
  },
  {
    id: "concise",
    label: "Concise",
    description: "Cut redundancy",
    instruction:
      "Make the prose tighter and more concise. Remove filler words and redundancy while keeping every key fact.",
    allowReorder: false,
  },
  {
    id: "academic",
    label: "Academic",
    description: "Formal scholarly tone",
    instruction:
      "Elevate the text to formal scholarly academic prose with precise terminology, objective tone, and smooth transitions.",
    allowReorder: false,
  },
  {
    id: "restructure",
    label: "Restructure",
    description: "Flow & reorder",
    instruction:
      "Improve paragraph flow, strengthen transitions, and reorder paragraphs into a clearer logical sequence when beneficial.",
    allowReorder: true,
  },
];

export const REFINE_TIMEOUT_MS = 45_000;
export const DEFAULT_MAX_CHUNK_PARAGRAPHS = 6;
export const DEFAULT_MAX_CHUNK_CHARS = 2500;

export interface FetchAiRefinementParams {
  url: string;
  model: string;
  paragraphs: TrackableParagraph[];
  instruction: string;
  writingMode?: WritingMode;
  allowReorder?: boolean;
  isLatex?: boolean;
  signal?: AbortSignal;
}

const MODE_GUIDANCE: Record<WritingMode, string> = {
  auto: "Stay consistent with the author's natural tone.",
  academic: "Maintain formal scholarly prose suitable for research papers.",
  concise: "Favor brief, crisp phrasing without unnecessary words.",
  creative: "Preserve expressive voice, imagery, and rhythm.",
};

/**
 * Group extracted paragraphs into bounded chunks while keeping contiguous
 * same-parent paragraphs together so reorder detection works within each chunk.
 */
export function chunkParagraphs(
  paragraphs: TrackableParagraph[],
  maxParagraphs = DEFAULT_MAX_CHUNK_PARAGRAPHS,
  maxChars = DEFAULT_MAX_CHUNK_CHARS,
): TrackableParagraph[][] {
  if (paragraphs.length === 0) return [];

  const chunks: TrackableParagraph[][] = [];
  let current: TrackableParagraph[] = [];
  let currentChars = 0;

  for (const para of paragraphs) {
    const paraLen = para.text.length;
    const prev = current[current.length - 1];
    const parentChanged = prev && prev.parentKey !== para.parentKey;
    const exceedsCount = current.length >= maxParagraphs;
    const exceedsChars = current.length > 0 && currentChars + paraLen > maxChars;

    if (current.length > 0 && (parentChanged || exceedsCount || exceedsChars)) {
      chunks.push(current);
      current = [];
      currentChars = 0;
    }

    current.push(para);
    currentChars += paraLen;
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Build tagged `[P1]`, `[P2]`, ... system/user messages for broad AI refinement.
 */
export function buildRefineMessages(params: {
  paragraphs: TrackableParagraph[];
  instruction: string;
  writingMode?: WritingMode;
  allowReorder?: boolean;
  isLatex?: boolean;
}): { system: string; user: string } {
  const {
    paragraphs,
    instruction,
    writingMode = "auto",
    allowReorder = false,
    isLatex = false,
  } = params;

  const systemParts = [
    "You are an expert editor revising a document for track-changes review.",
    "The user provides paragraphs labeled [P1], [P2], [P3], etc.",
    "Return ONLY the revised paragraphs using those exact [Pn] labels at the start of each paragraph, separated by a blank line.",
    allowReorder
      ? "You MAY reorder the [Pn] paragraphs into a clearer logical sequence — keep each paragraph's original [Pn] tag attached to its revised content so moves can be tracked."
      : "Keep the [Pn] paragraphs in their original order unless the user's instruction explicitly asks to reorder them.",
    "Preserve the original language (keep Thai in Thai, English in English).",
    "NEVER fabricate facts, and preserve technical terms, proper nouns, citations, DOIs, URLs, and numbers.",
    MODE_GUIDANCE[writingMode],
  ];
  if (isLatex) {
    systemParts.push(
      "The input paragraphs are LaTeX (.tex) source: preserve ALL \\cite{}, \\ref{}, \\eqref{}, \\label{}, \\textbf{}, \\emph{}, math ($...$, \\(...\\)), escapes (\\%, \\&, \\_), and line breaks. NEVER convert LaTeX commands into Markdown (**bold**, # heading).",
    );
  }
  systemParts.push(
    "Do NOT include commentary, headings, markdown code fences, or preamble before/after the paragraphs.",
  );

  const taggedInput = paragraphs
    .map((p, idx) => `[P${idx + 1}] ${p.text.trim()}`)
    .join("\n\n");

  const user = [
    `Revision goal: ${instruction.trim() || REFINE_PRESETS[0].instruction}`,
    "",
    "Paragraphs:",
    taggedInput,
  ].join("\n");

  return {
    system: systemParts.join(" "),
    user,
  };
}

/**
 * Call local Ollama `/api/chat` to refine a chunk of tagged paragraphs.
 */
export async function fetchAiRefinement(
  params: FetchAiRefinementParams,
): Promise<string> {
  const apiUrl = params.url.trim().replace(/\/+$/, "");
  if (!apiUrl || !params.model || params.paragraphs.length === 0) return "";

  const { system, user } = buildRefineMessages({
    paragraphs: params.paragraphs,
    instruction: params.instruction,
    writingMode: params.writingMode ?? "auto",
    allowReorder: params.allowReorder ?? false,
    isLatex: params.isLatex ?? false,
  });

  const totalChars = params.paragraphs.reduce(
    (sum, p) => sum + p.text.length,
    0,
  );
  const numPredict = Math.min(2048, Math.max(512, totalChars * 2));

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REFINE_TIMEOUT_MS);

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
        stream: false,
        think: false,
        keep_alive: "10m",
        options: {
          temperature: 0.25,
          num_predict: numPredict,
        },
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`Ollama refine error: ${resp.status} ${errText}`);
    }

    const data = await resp.json().catch(() => null);
    const content = data?.message?.content ?? data?.response ?? "";
    return typeof content === "string" ? content : "";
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
