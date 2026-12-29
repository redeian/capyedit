import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import latex from "highlight.js/lib/languages/latex";
import { common, createLowlight } from "lowlight";

/**
 * Shared lowlight instance (37 common languages + markdown + latex) used by
 * WYSIWYG `CodeBlock`, Markdown Source mode, and LaTeX Source mode.
 */
export const sharedLowlight = createLowlight(common);
sharedLowlight.register("latex", latex);
sharedLowlight.registerAlias({ latex: ["tex"] });

const LATEX_SECTION_LINE_RE =
  /^\s*\\(?:part|chapter|section|subsection|subsubsection|paragraph)\*?(?:\[[^\]]*\])?\{/;

const MAX_HIGHLIGHT_LINES = 5000;
const FENCE_OPEN_RE = /^\s*(`{3,}|~{3,})\s*([A-Za-z0-9_+#.-]*)/;

interface RawLine {
  pos: number;
  nodeSize: number;
  textStart: number;
  text: string;
}

interface HastCursor {
  lineIdx: number;
  col: number;
}

type HastNode = ReturnType<typeof sharedLowlight.highlight>["children"][number];

function collectHastDecorations(
  nodes: readonly HastNode[],
  lineStarts: readonly number[],
  activeClasses: readonly string[],
  cursor: HastCursor,
  decorations: Decoration[],
): void {
  for (const node of nodes) {
    if (cursor.lineIdx >= lineStarts.length) return;

    if (node.type === "text") {
      const segments = node.value.split("\n");
      for (let i = 0; i < segments.length; i++) {
        if (i > 0) {
          cursor.lineIdx += 1;
          cursor.col = 0;
        }
        if (cursor.lineIdx >= lineStarts.length) return;

        const seg = segments[i];
        if (seg.length > 0 && activeClasses.length > 0) {
          const from = lineStarts[cursor.lineIdx] + cursor.col;
          decorations.push(
            Decoration.inline(from, from + seg.length, {
              class: activeClasses.join(" "),
            }),
          );
        }
        cursor.col += seg.length;
      }
    } else if (node.type === "element") {
      const rawClassName = node.properties?.className;
      const nodeClasses = Array.isArray(rawClassName)
        ? rawClassName.filter((c): c is string => typeof c === "string" && c.length > 0)
        : [];
      const nextClasses =
        nodeClasses.length > 0 ? [...activeClasses, ...nodeClasses] : activeClasses;
      collectHastDecorations(
        node.children as readonly HastNode[],
        lineStarts,
        nextClasses,
        cursor,
        decorations,
      );
    }
  }
}

function highlightFencedBlock(
  lang: string,
  blockLines: readonly RawLine[],
  decorations: Decoration[],
): void {
  if (blockLines.length === 0 || !lang || !sharedLowlight.registered(lang)) return;
  const code = blockLines.map((l) => l.text).join("\n");
  if (!code.trim()) return;

  try {
    const tree = sharedLowlight.highlight(lang, code);
    const lineStarts = blockLines.map((l) => l.textStart);
    collectHastDecorations(tree.children, lineStarts, [], { lineIdx: 0, col: 0 }, decorations);
  } catch {
    // Keep plain monospace text if highlighting fails for an unusual snippet.
  }
}

function isClosingFence(text: string, fenceChar: string, minLen: number): boolean {
  const trimmed = text.trim();
  if (trimmed.length < minLen) return false;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] !== fenceChar) return false;
  }
  return true;
}

/**
 * Build ProseMirror inline & node decorations for `RawProseMirrorEditor`
 * (one paragraph per line): highlights both Markdown syntax and fenced code
 * blocks in their declared language.
 */
export function buildRawMarkdownDecorations(doc: ProseMirrorNode): DecorationSet {
  const lines: RawLine[] = [];
  doc.forEach((node, offset) => {
    if (lines.length >= MAX_HIGHLIGHT_LINES) return;
    if (node.isTextblock) {
      lines.push({
        pos: offset,
        nodeSize: node.nodeSize,
        textStart: offset + 1,
        text: node.textContent,
      });
    }
  });

  const decorations: Decoration[] = [];
  let openFence: {
    char: string;
    minLen: number;
    lang: string;
    blockLines: RawLine[];
  } | null = null;

  for (const line of lines) {
    if (openFence === null) {
      const match = FENCE_OPEN_RE.exec(line.text);
      if (match) {
        const fence = match[1];
        const fenceChar = fence[0];
        const restAfterFence = line.text.slice((match.index ?? 0) + fence.length);
        // Backtick info strings cannot contain backticks (CommonMark inline code rule).
        const isInlineBackticks = fenceChar === "`" && restAfterFence.includes("`");
        if (!isInlineBackticks) {
          decorations.push(
            Decoration.node(line.pos, line.pos + line.nodeSize, {
              class: "raw-md-code-line",
            }),
          );
          if (line.text.length > 0) {
            decorations.push(
              Decoration.inline(line.textStart, line.textStart + line.text.length, {
                class: "hljs-meta",
              }),
            );
          }
          openFence = {
            char: fenceChar,
            minLen: fence.length,
            lang: (match[2] || "").toLowerCase(),
            blockLines: [],
          };
          continue;
        }
      }

      if (line.text.length > 0) {
        try {
          const tree = sharedLowlight.highlight("markdown", line.text);
          collectHastDecorations(
            tree.children,
            [line.textStart],
            [],
            { lineIdx: 0, col: 0 },
            decorations,
          );
        } catch {
          // Leave line unstyled on unexpected parser failure.
        }
      }
    } else {
      decorations.push(
        Decoration.node(line.pos, line.pos + line.nodeSize, {
          class: "raw-md-code-line",
        }),
      );

      if (isClosingFence(line.text, openFence.char, openFence.minLen)) {
        highlightFencedBlock(openFence.lang, openFence.blockLines, decorations);
        if (line.text.length > 0) {
          decorations.push(
            Decoration.inline(line.textStart, line.textStart + line.text.length, {
              class: "hljs-meta",
            }),
          );
        }
        openFence = null;
      } else {
        openFence.blockLines.push(line);
      }
    }
  }

  // Also highlight an unclosed fenced block while the user is still typing it.
  if (openFence !== null) {
    highlightFencedBlock(openFence.lang, openFence.blockLines, decorations);
  }

  return DecorationSet.create(doc, decorations);
}

/**
 * Emit lowlight `latex` syntax-highlighting decorations for a single line.
 */
export function highlightLatexLine(
  text: string,
  textStart: number,
  decorations: Decoration[],
): void {
  if (!text) return;
  try {
    const tree = sharedLowlight.highlight("latex", text);
    collectHastDecorations(
      tree.children,
      [textStart],
      [],
      { lineIdx: 0, col: 0 },
      decorations,
    );
  } catch {
    // Leave line unstyled on unexpected parser failure.
  }
}

/**
 * Build ProseMirror inline & node decorations for LaTeX (`.tex`) manuscripts
 * inside `RawProseMirrorEditor`. Reuses `.hljs-*` tokens across all themes.
 */
export function buildRawLatexDecorations(doc: ProseMirrorNode): DecorationSet {
  const decorations: Decoration[] = [];
  let lineCount = 0;

  doc.forEach((node, offset) => {
    if (lineCount >= MAX_HIGHLIGHT_LINES) return;
    if (!node.isTextblock) return;
    lineCount += 1;

    const text = node.textContent;
    if (!text) return;

    const textStart = offset + 1;
    if (LATEX_SECTION_LINE_RE.test(text)) {
      decorations.push(
        Decoration.inline(textStart, textStart + text.length, {
          class: "hljs-section",
        }),
      );
      return;
    }

    highlightLatexLine(text, textStart, decorations);
  });

  return DecorationSet.create(doc, decorations);
}
