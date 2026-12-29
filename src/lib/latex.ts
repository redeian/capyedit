import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { ExtractedSentence } from "./grammarAssist";
import type { TrackableParagraph } from "./revisionDiff";

export interface LatexHeadingItem {
  level: number;
  text: string;
  pos: number;
}

export interface ProtectedLatexRange {
  start: number;
  end: number;
  kind: "math" | "command" | "escape";
}

const NON_PROSE_ENVS = new Set([
  "equation",
  "equation*",
  "align",
  "align*",
  "gather",
  "gather*",
  "multline",
  "multline*",
  "eqnarray",
  "eqnarray*",
  "math",
  "displaymath",
  "verbatim",
  "verbatim*",
  "lstlisting",
  "minted",
  "tikzpicture",
  "pgfpicture",
  "tabular",
  "tabular*",
  "tabularx",
  "longtable",
  "array",
  "matrix",
  "bmatrix",
  "pmatrix",
  "vmatrix",
  "cases",
  "filecontents",
  "thebibliography",
]);

const VERBATIM_ENVS = new Set(["verbatim", "verbatim*", "lstlisting", "minted"]);

const SECTION_CMD_RE =
  /^\s*\\(part|chapter|section|subsection|subsubsection|paragraph)\*?(?:\[[^\]]*\])?/;

const RAW_HEADING_RANKS: Record<string, number> = {
  part: 0,
  chapter: 1,
  section: 2,
  subsection: 3,
  subsubsection: 4,
  paragraph: 5,
};

const STRUCTURAL_LINE_RE =
  /^\s*\\(?:documentclass|usepackage|RequirePackage|newcommand|renewcommand|providecommand|newenvironment|renewenvironment|DeclareMathOperator|newcolumntype|graphicspath|captionsetup|titleformat|titlespacing|fancyhf|fancyhead|fancyfoot|raggedbottom|setmainfont|newfontfamily|setlength|resizebox|scalebox|adjustbox|tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge|begingroup|endgroup|sloppy|title|author|date|maketitle|tableofcontents|listoffigures|listoftables|bibliography|bibliographystyle|addbibresource|printbibliography|input|include|includeonly|includegraphics|label|centering|raggedright|raggedleft|noindent|par|newpage|clearpage|cleardoublepage|pagebreak|vspace|hspace|smallskip|medskip|bigskip|hline|cline|toprule|midrule|bottomrule|cmidrule|caption|setup|hypersetup|geometry|pagestyle|thispagestyle|appendix|begin|end)\b/;

const BEGIN_ENV_RE = /\\begin\{([^}]+)\}/g;
const END_ENV_RE = /\\end\{([^}]+)\}/g;

const PROTECTED_CMD_RE =
  /\\(?:cite|citep|citet|citeauthor|citeyear|citealt|citealp|nocite|parencite|textcite|autocite|ref|eqref|pageref|autoref|cref|Cref|nameref|label|url|href|includegraphics|input|include|bibliography|bibliographystyle)\*?(?:\s*\[[^\]]*\])*/g;

const MACRO_WORD_RE = /\\[A-Za-z@]+\*?/g;

const LATEX_ABBR_RE =
  /(?:^|[\s(])(?:e\.g|i\.e|et al|al|Dr|Mr|Mrs|Ms|Prof|Fig|Figs|Tab|Eq|Eqs|Sec|Ch|Vol|No|vs|etc|approx|cf|viz)\.\s*$/i;

/**
 * Find the index of the first unescaped `%` comment marker in a LaTeX line.
 * Returns `-1` when no unescaped `%` is present.
 */
export function findUnescapedCommentIndex(line: string): number {
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === "%") {
      let backslashes = 0;
      for (let j = i - 1; j >= 0 && line[j] === "\\"; j -= 1) {
        backslashes += 1;
      }
      if (backslashes % 2 === 0) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * Strip an unescaped trailing `% ...` LaTeX comment while preserving `\%`.
 */
export function stripLatexComment(line: string): string {
  const idx = findUnescapedCommentIndex(line);
  return idx === -1 ? line : line.slice(0, idx);
}

/**
 * Read balanced `{...}` arguments starting at `openBraceIndex`.
 */
export function readBracedArg(
  text: string,
  openBraceIndex: number,
): { content: string; endIndex: number } | null {
  if (openBraceIndex < 0 || text[openBraceIndex] !== "{") return null;
  let depth = 0;
  for (let i = openBraceIndex; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return {
          content: text.slice(openBraceIndex + 1, i),
          endIndex: i + 1,
        };
      }
    }
  }
  return null;
}

/**
 * Unwrap common inline LaTeX styling commands for readable Outline & Title text.
 */
export function cleanLatexDisplayText(raw: string): string {
  let out = raw;
  // Iteratively unwrap formatting wrappers like \textbf{...}, \emph{...}, etc.
  for (let pass = 0; pass < 4; pass += 1) {
    const prev = out;
    out = out.replace(
      /\\(?:textbf|textit|emph|texttt|textrm|textsf|textsc|textup|text|underline|mbox)\{([^{}]*)\}/g,
      "$1",
    );
    if (out === prev) break;
  }
  return out
    .replace(/\\(?:linebreak|newline|\\)\b/g, " ")
    .replace(/\\([%&#_{}$])/g, "$1")
    .replace(/~/g, " ")
    .replace(/\{([^{}]*)\}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function docHasBeginDocument(doc: ProseMirrorNode): boolean {
  let found = false;
  doc.forEach((node) => {
    if (found || !node.isTextblock) return;
    const code = stripLatexComment(node.textContent);
    if (/\\begin\{document\}/.test(code)) {
      found = true;
    }
  });
  return found;
}

/**
 * Extract LaTeX sectioning commands into normalized hierarchical outline items
 * with exact ProseMirror line start offsets for click-to-scroll.
 */
export function extractLatexHeadings(doc: ProseMirrorNode): LatexHeadingItem[] {
  const hasDocEnv = docHasBeginDocument(doc);
  let inDocument = !hasDocEnv;
  let verbatimDepth = 0;
  let hasChapterOrPart = false;

  const rawItems: Array<{ rank: number; text: string; pos: number }> = [];

  doc.forEach((node, pos) => {
    if (!node.isTextblock) return;
    const rawLine = node.textContent;
    const code = stripLatexComment(rawLine);

    if (verbatimDepth > 0) {
      for (const m of code.matchAll(END_ENV_RE)) {
        if (VERBATIM_ENVS.has(m[1].trim())) {
          verbatimDepth = Math.max(0, verbatimDepth - 1);
        }
      }
      return;
    }

    if (!inDocument) {
      if (/\\begin\{document\}/.test(code)) {
        inDocument = true;
      }
      return;
    }

    if (/\\end\{document\}/.test(code)) {
      inDocument = false;
      return;
    }

    for (const m of code.matchAll(BEGIN_ENV_RE)) {
      if (VERBATIM_ENVS.has(m[1].trim())) {
        verbatimDepth += 1;
      }
    }
    if (verbatimDepth > 0) return;

    const match = SECTION_CMD_RE.exec(code);
    if (!match) return;

    const cmd = match[1];
    let idx = match[0].length;
    while (idx < code.length && /\s/.test(code[idx])) idx += 1;
    const arg = readBracedArg(code, idx);
    if (!arg) return;

    const cleaned = cleanLatexDisplayText(arg.content);
    if (!cleaned) return;

    const rank = RAW_HEADING_RANKS[cmd] ?? 2;
    if (rank <= 1) hasChapterOrPart = true;
    rawItems.push({ rank, text: cleaned, pos });
  });

  const baseRank = hasChapterOrPart ? 1 : 2;
  return rawItems.map((item) => ({
    level: Math.max(1, Math.min(6, item.rank - baseRank + 1)),
    text: item.text,
    pos: item.pos,
  }));
}

/**
 * Determine whether the cursor position in a LaTeX ProseMirror document is
 * inside the preamble, a `%` comment, a non-prose environment, or a command line.
 */
export function isLatexNonProseAtPos(doc: ProseMirrorNode, pos: number): boolean {
  const hasDocEnv = docHasBeginDocument(doc);
  let inDocument = !hasDocEnv;
  const envStack: string[] = [];
  let inBracketMath = false;
  let inDoubleDollar = false;
  let result = false;

  doc.forEach((node, offset) => {
    if (!node.isTextblock) return;
    const nodeEnd = offset + node.nodeSize;
    const lineText = node.textContent;
    const commentIdx = findUnescapedCommentIndex(lineText);
    const code = commentIdx === -1 ? lineText : lineText.slice(0, commentIdx);
    const isTarget = pos >= offset && pos <= nodeEnd;

    if (isTarget) {
      if (!inDocument) {
        result = true;
        return;
      }
      if (commentIdx !== -1 && pos - (offset + 1) > commentIdx) {
        result = true;
        return;
      }
      if (envStack.length > 0 || inBracketMath || inDoubleDollar) {
        result = true;
        return;
      }
      if (STRUCTURAL_LINE_RE.test(code) || SECTION_CMD_RE.test(code)) {
        result = true;
        return;
      }
    }

    if (!inDocument && /\\begin\{document\}/.test(code)) {
      inDocument = true;
    } else if (inDocument && /\\end\{document\}/.test(code)) {
      inDocument = false;
    }

    for (const m of code.matchAll(BEGIN_ENV_RE)) {
      if (NON_PROSE_ENVS.has(m[1].trim())) envStack.push(m[1].trim());
    }
    for (const m of code.matchAll(END_ENV_RE)) {
      const name = m[1].trim();
      const idx = envStack.lastIndexOf(name);
      if (idx !== -1) envStack.splice(idx, 1);
    }

    if (/\\\[/.test(code) && !/\\\]/.test(code)) inBracketMath = true;
    else if (/\\\]/.test(code)) inBracketMath = false;

    const ddCount = (code.match(/\$\$/g) || []).length;
    if (ddCount % 2 === 1) inDoubleDollar = !inDoubleDollar;
  });

  return result;
}

function makeLineBlock(
  lines: Array<{
    nodeFrom: number;
    nodeTo: number;
    contentFrom: number;
    contentTo: number;
    text: string;
  }>,
  index: number,
  parentKey: string,
): TrackableParagraph | null {
  if (lines.length === 0) return null;

  const charPositions: number[] = [];
  let joined = "";

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i > 0) {
      // Separator `\n` maps to the boundary between paragraphs in ProseMirror.
      charPositions.push(lines[i - 1].nodeTo);
      joined += "\n";
    }
    for (let c = 0; c < line.text.length; c += 1) {
      charPositions.push(line.contentFrom + c);
      joined += line.text[c];
    }
  }

  if (!joined.trim()) return null;

  const first = lines[0];
  const last = lines[lines.length - 1];
  const contentFrom = first.contentFrom;
  const contentTo = last.contentTo;

  return {
    index,
    nodeFrom: first.nodeFrom,
    nodeTo: last.nodeTo,
    contentFrom,
    contentTo,
    parentKey,
    text: joined,
    charPositions,
    mapOffset: (offsetInText: number) => {
      if (charPositions.length === 0) return contentFrom;
      if (offsetInText <= 0) return charPositions[0];
      if (offsetInText >= charPositions.length) {
        return charPositions[charPositions.length - 1] + 1;
      }
      return charPositions[offsetInText];
    },
    mapEndOffset: (endOffsetInText: number) => {
      if (charPositions.length === 0) return contentTo;
      if (endOffsetInText <= 0) return charPositions[0];
      if (endOffsetInText >= charPositions.length) {
        return charPositions[charPositions.length - 1] + 1;
      }
      return charPositions[endOffsetInText - 1] + 1;
    },
  };
}

/**
 * Extract contiguous prose paragraph blocks from a LaTeX `RawProseMirrorEditor`
 * document, skipping preamble, comments, equations, tables, figures, and
 * structural LaTeX commands.
 */
export function extractLatexParagraphBlocks(
  doc: ProseMirrorNode,
  selectionRange?: { from: number; to: number } | null,
): TrackableParagraph[] {
  const hasDocEnv = docHasBeginDocument(doc);
  let inDocument = !hasDocEnv;
  const envStack: string[] = [];
  let inBracketMath = false;
  let inDoubleDollar = false;
  let stopped = false;

  const hasSelection = Boolean(
    selectionRange && selectionRange.from < selectionRange.to,
  );
  const blocks: TrackableParagraph[] = [];
  let currentLines: Array<{
    nodeFrom: number;
    nodeTo: number;
    contentFrom: number;
    contentTo: number;
    text: string;
  }> = [];

  const flush = () => {
    if (currentLines.length === 0) return;
    const block = makeLineBlock(currentLines, blocks.length, "latex:0");
    currentLines = [];
    if (!block) return;

    if (
      hasSelection &&
      selectionRange &&
      (block.contentTo < selectionRange.from ||
        block.contentFrom > selectionRange.to)
    ) {
      return;
    }

    blocks.push(block);
  };

  doc.forEach((node, pos) => {
    if (stopped || !node.isTextblock) return;

    const nodeFrom = pos;
    const nodeTo = pos + node.nodeSize;
    const rawLine = node.textContent;
    const commentIdx = findUnescapedCommentIndex(rawLine);
    const code = commentIdx === -1 ? rawLine : rawLine.slice(0, commentIdx);
    const trimmedCode = code.trim();

    if (!inDocument) {
      if (/\\begin\{document\}/.test(code)) {
        inDocument = true;
      }
      return;
    }

    if (/\\end\{document\}/.test(code) || /\\bibliography\{/.test(code)) {
      flush();
      stopped = true;
      return;
    }

    // Check math/environment transitions before deciding whether this line is prose.
    const opensNonProseEnv = [...code.matchAll(BEGIN_ENV_RE)].filter((m) =>
      NON_PROSE_ENVS.has(m[1].trim()),
    );
    const closesNonProseEnv = [...code.matchAll(END_ENV_RE)].filter((m) =>
      NON_PROSE_ENVS.has(m[1].trim()),
    );

    if (opensNonProseEnv.length > 0) {
      flush();
      for (const m of opensNonProseEnv) {
        const name = m[1].trim();
        if (name === "thebibliography") {
          stopped = true;
          return;
        }
        envStack.push(name);
      }
      // Handle single-line \begin{equation}...\end{equation}
      for (const m of closesNonProseEnv) {
        const idx = envStack.lastIndexOf(m[1].trim());
        if (idx !== -1) envStack.splice(idx, 1);
      }
      return;
    }

    if (envStack.length > 0) {
      for (const m of closesNonProseEnv) {
        const idx = envStack.lastIndexOf(m[1].trim());
        if (idx !== -1) envStack.splice(idx, 1);
      }
      return;
    }

    if (/^\s*\\\[/.test(code)) {
      flush();
      if (!/\\\]/.test(code)) inBracketMath = true;
      return;
    }
    if (inBracketMath) {
      if (/\\\]/.test(code)) inBracketMath = false;
      return;
    }

    const ddCount = (code.match(/\$\$/g) || []).length;
    if (ddCount > 0) {
      flush();
      if (ddCount % 2 === 1) inDoubleDollar = !inDoubleDollar;
      return;
    }
    if (inDoubleDollar) {
      return;
    }

    // Blank line, pure comment line, or structural/sectioning command breaks the block.
    if (
      trimmedCode.length === 0 ||
      SECTION_CMD_RE.test(code) ||
      STRUCTURAL_LINE_RE.test(code)
    ) {
      flush();
      return;
    }

    // Inline comment ends this line cleanly before `%` and flushes the block
    // so comments are never touched or misaligned.
    if (commentIdx !== -1) {
      const beforeComment = rawLine.slice(0, commentIdx).replace(/\s+$/, "");
      if (beforeComment.trim().length > 0) {
        currentLines.push({
          nodeFrom,
          nodeTo,
          contentFrom: pos + 1,
          contentTo: pos + 1 + beforeComment.length,
          text: beforeComment,
        });
      }
      flush();
      return;
    }

    currentLines.push({
      nodeFrom,
      nodeTo,
      contentFrom: pos + 1,
      contentTo: pos + 1 + rawLine.length,
      text: rawLine,
    });
  });

  flush();
  return blocks;
}

/**
 * Split LaTeX prose blocks into individual sentences while avoiding splits
 * inside `{...}` braces, `$...$` inline math, or academic abbreviations.
 */
export function extractLatexSentences(
  doc: ProseMirrorNode,
  selectionRange?: { from: number; to: number } | null,
): ExtractedSentence[] {
  const blocks = extractLatexParagraphBlocks(doc, selectionRange);
  const sentences: ExtractedSentence[] = [];
  const hasSelection = Boolean(
    selectionRange && selectionRange.from < selectionRange.to,
  );

  for (const block of blocks) {
    const text = block.text;
    let braceDepth = 0;
    let inMath = false;
    let sliceStart = 0;

    const pushSlice = (rawStart: number, rawEnd: number) => {
      let s = rawStart;
      let e = rawEnd;
      while (s < e && /\s/.test(text[s])) s += 1;
      while (e > s && /\s/.test(text[e - 1])) e -= 1;
      if (s >= e) return;

      const sliceText = text.slice(s, e);
      const words = sliceText.trim().split(/\s+/).filter(Boolean).length;
      const nonWs = sliceText.replace(/\s/g, "").length;
      if (words < 2 || nonWs < 6) return;

      const from = block.mapOffset(s);
      const to = block.mapEndOffset(e);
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
        mapOffset: (offsetInSentence: number) =>
          block.mapOffset(s + offsetInSentence),
        mapEndOffset: (endOffsetInSentence: number) =>
          block.mapEndOffset(s + endOffsetInSentence),
      });
    };

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === "\\") {
        i += 1;
        continue;
      }
      if (ch === "$") {
        inMath = !inMath;
        continue;
      }
      if (inMath) continue;
      if (ch === "{") {
        braceDepth += 1;
        continue;
      }
      if (ch === "}") {
        braceDepth = Math.max(0, braceDepth - 1);
        continue;
      }
      if (braceDepth > 0) continue;

      if (ch === "." || ch === "!" || ch === "?") {
        let j = i + 1;
        while (j < text.length && (text[j] === "." || text[j] === "!" || text[j] === "?")) {
          j += 1;
        }
        const atEndOrWs = j >= text.length || /\s/.test(text[j]);
        if (!atEndOrWs) {
          i = j - 1;
          continue;
        }
        if (ch === ".") {
          const upToDot = text.slice(sliceStart, j);
          if (LATEX_ABBR_RE.test(upToDot)) {
            i = j - 1;
            continue;
          }
        }
        while (j < text.length && /\s/.test(text[j])) j += 1;
        pushSlice(sliceStart, j);
        sliceStart = j;
        i = j - 1;
      }
    }

    if (sliceStart < text.length) {
      pushSlice(sliceStart, text.length);
    }
  }

  return sentences;
}

/**
 * Identify protected LaTeX character spans (inline math, citations/refs/labels,
 * macro control words, and escaped punctuation) that AI edits must not corrupt.
 */
export function getProtectedLatexRanges(text: string): ProtectedLatexRange[] {
  const ranges: ProtectedLatexRange[] = [];

  // 1. Inline math $...$
  let i = 0;
  while (i < text.length) {
    if (text[i] === "\\") {
      if (text[i + 1] === "(") {
        const close = text.indexOf("\\)", i + 2);
        if (close !== -1) {
          ranges.push({ start: i, end: close + 2, kind: "math" });
          i = close + 2;
          continue;
        }
      }
      i += 2;
      continue;
    }
    if (text[i] === "$") {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === "\\") {
          j += 2;
          continue;
        }
        if (text[j] === "$") {
          ranges.push({ start: i, end: j + 1, kind: "math" });
          i = j + 1;
          break;
        }
        j += 1;
      }
      if (j >= text.length) break;
      continue;
    }
    i += 1;
  }

  // 2. Protected commands + their braced arguments (\cite{...}, \ref{...}, \href{...}{...})
  for (const m of text.matchAll(PROTECTED_CMD_RE)) {
    const start = m.index ?? 0;
    let end = start + m[0].length;
    const isHref = /^\\href\b/.test(m[0]);
    const argCount = isHref ? 2 : 1;
    let cursor = end;
    for (let a = 0; a < argCount; a += 1) {
      while (cursor < text.length && /\s/.test(text[cursor])) cursor += 1;
      const arg = readBracedArg(text, cursor);
      if (!arg) break;
      end = arg.endIndex;
      cursor = end;
    }
    ranges.push({ start, end, kind: "command" });
  }

  // 3. Macro control word names (\textbf, \emph, etc.)
  for (const m of text.matchAll(MACRO_WORD_RE)) {
    const start = m.index ?? 0;
    ranges.push({ start, end: start + m[0].length, kind: "command" });
  }

  // 4. Escaped symbols (\%, \&, \_, \$, \#)
  for (const m of text.matchAll(/\\[%&#_${}]/g)) {
    const start = m.index ?? 0;
    ranges.push({ start, end: start + m[0].length, kind: "escape" });
  }

  return ranges;
}

/**
 * Returns `true` when replacing `[start, end)` with `replacement` would break
 * or drop a protected LaTeX citation/ref/math span or macro command.
 */
export function overlapsProtectedLatex(
  text: string,
  start: number,
  end: number,
  replacement: string,
): boolean {
  const protectedRanges = getProtectedLatexRanges(text);
  for (const r of protectedRanges) {
    if (start < r.end && end > r.start) {
      const protectedSlice = text.slice(r.start, r.end);
      // Allow edits that contain the full protected token verbatim in replacement.
      if (start <= r.start && end >= r.end && replacement.includes(protectedSlice)) {
        continue;
      }
      return true;
    }
  }
  return false;
}

/**
 * Count readable prose words in a LaTeX manuscript (ignoring preamble, comments,
 * math, non-prose environments, citations/refs/labels, and bare macro names).
 */
export function countLatexProseWords(source: string): number {
  if (!source || !source.trim()) return 0;

  let text = source;

  // Slice body between \begin{document} and \end{document} when present.
  const beginDoc = text.search(/\\begin\{document\}/);
  if (beginDoc !== -1) {
    const afterBegin = text.indexOf("}", beginDoc);
    text = afterBegin !== -1 ? text.slice(afterBegin + 1) : text.slice(beginDoc);
  }
  const endDoc = text.search(/\\end\{document\}|\\begin\{thebibliography\}|\\bibliography\{/);
  if (endDoc !== -1) {
    text = text.slice(0, endDoc);
  }

  // Strip unescaped % comments line by line.
  text = text
    .split(/\r?\n/)
    .map((line) => stripLatexComment(line))
    .join("\n");

  // Strip non-prose environments.
  for (const env of NON_PROSE_ENVS) {
    const escaped = env.replace(/\*/g, "\\*");
    const envRe = new RegExp(`\\\\begin\\{${escaped}\\}[\\s\\S]*?\\\\end\\{${escaped}\\}`, "g");
    text = text.replace(envRe, " ");
  }

  // Strip display and inline math.
  text = text
    .replace(/\\\[[\s\S]*?\\\]/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\\\([\s\S]*?\\\)/g, " ")
    .replace(/(?<!\\)\$(?:\\.|[^$\\])+\$/g, " ");

  // Strip citation/ref/label/url/include/begin/end commands and their args.
  text = text.replace(
    /\\(?:cite|citep|citet|citeauthor|citeyear|citealt|citealp|nocite|parencite|textcite|autocite|ref|eqref|pageref|autoref|cref|Cref|nameref|label|url|includegraphics|input|include|bibliography|bibliographystyle|begin|end|vspace|hspace|usepackage|documentclass)\*?(?:\[[^\]]*\])?(?:\{[^{}]*\})*/g,
    " ",
  );

  // Drop remaining macro command names first so \section{Intro} keeps "Intro",
  // then unwrap braces/escapes and drop punctuation-only tokens left by math.
  text = text
    .replace(/\\([%&#_{}$])/g, "$1")
    .replace(/\\[A-Za-z@]+\*?(?:\[[^\]]*\])?/g, " ")
    .replace(/[{}[\]~]/g, " ");

  return text
    .trim()
    .split(/\s+/)
    .filter((tok) => /[\p{L}\p{N}]/u.test(tok)).length;
}

/**
 * Extract the document title from a LaTeX `\title{...}` (or fallback `\section{...}`).
 */
export function extractLatexTitle(source: string): string | null {
  if (!source) return null;
  const uncommented = source
    .split(/\r?\n/)
    .map((line) => stripLatexComment(line))
    .join("\n");

  const titleMatch = /\\title(?:\[[^\]]*\])?\s*/.exec(uncommented);
  if (titleMatch) {
    const arg = readBracedArg(uncommented, titleMatch.index + titleMatch[0].length);
    if (arg) {
      const cleaned = cleanLatexDisplayText(arg.content);
      if (cleaned) return cleaned;
    }
  }

  const sectionMatch = /\\(?:chapter|section)\*?(?:\[[^\]]*\])?\s*/.exec(uncommented);
  if (sectionMatch) {
    const arg = readBracedArg(
      uncommented,
      sectionMatch.index + sectionMatch[0].length,
    );
    if (arg) {
      const cleaned = cleanLatexDisplayText(arg.content);
      if (cleaned) return cleaned;
    }
  }

  return null;
}
