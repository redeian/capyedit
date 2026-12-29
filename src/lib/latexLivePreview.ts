import type { EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  cleanLatexDisplayText,
  findUnescapedCommentIndex,
  readBracedArg,
} from "./latex";
import {
  buildCitationIndex,
  formatReferenceEntry,
  type BibEntry,
  type CitationIndex,
} from "./latexCitations";
import type { ResolvedLatexImage } from "./latexImages";
import {
  parseLatexTabular,
  parseNewColumnTypes,
  renderLatexTableHtml,
} from "./latexTable";
import { highlightLatexLine } from "./syntaxHighlight";

export type KatexRenderFn = (tex: string, displayMode: boolean) => string | null;

const MAX_LIVE_LINES = 5000;
const MAX_KATEX_CACHE = 400;
const EMPTY_BIB: ReadonlyMap<string, BibEntry> = new Map();

const DISPLAY_MATH_ENVS = new Set([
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
]);

const TABULAR_ENVS = new Set(["tabular", "tabular*", "tabularx", "longtable"]);
const TABLE_FLOAT_ENVS = new Set(["table", "table*"]);
const FIGURE_FLOAT_ENVS = new Set(["figure", "figure*"]);

const TEXT_SYMBOL_MACROS: Record<string, string> = {
  textasciitilde: "~",
  textasciicircum: "^",
  textbackslash: "\\",
  textbar: "|",
  textless: "<",
  textgreater: ">",
  ldots: "…",
  dots: "…",
  times: "×",
  pm: "±",
  cdot: "·",
  rightarrow: "→",
  to: "→",
  leftarrow: "←",
  quad: "&ensp;",
  qquad: "&emsp;",
  par: " ",
};

const ZERO_ARG_DECL_MACROS = new Set([
  "thaifont",
  "bfseries",
  "itshape",
  "scshape",
  "rmfamily",
  "sffamily",
  "ttfamily",
  "mdseries",
  "upshape",
  "normalfont",
  "selectfont",
  "tiny",
  "scriptsize",
  "footnotesize",
  "small",
  "normalsize",
  "large",
  "Large",
  "LARGE",
  "huge",
  "Huge",
  "centering",
  "raggedright",
  "raggedleft",
  "noindent",
  "sloppy",
  "arraybackslash",
  "RaggedRight",
  "RaggedLeft",
]);

const BRACED_TEXT_MACROS = new Set(["textsc", "textrm", "textsf", "text"]);

const LIST_ENV_RE = /^\s*\\(?:begin|end)\{(?:itemize|enumerate|description)\}/;
const BIB_CMD_RE = /^\s*\\(?:bibliography|printbibliography)\b/;
const META_LINE_RE =
  /^\s*(?:\\(?:begin|end)\{(?:figure|table|table\*|figure\*|center|abstract|keywords)\}|\\(?:includegraphics|label|centering|raggedright|raggedleft|noindent|hline|cline|toprule|midrule|bottomrule|cmidrule|vspace|hspace|smallskip|medskip|bigskip|newpage|clearpage|maketitle|tableofcontents|bibliographystyle|addbibresource|input|include|appendix)\b)/;

const SECTION_RE =
  /^(\s*\\(part|chapter|section|subsection|subsubsection|paragraph)\*?(?:\[[^\]]*\])?\s*)/;

const TITLE_RE = /^(\s*\\title(?:\[[^\]]*\])?\s*)/;
const CAPTION_RE = /^(\s*\\caption(?:\[[^\]]*\])?\s*)/;
const ITEM_RE = /^(\s*\\item(?:\[([^\]]*)\])?\s*)/;

const INLINE_FORMAT_CMDS: Record<string, string> = {
  textbf: "latex-live-bold",
  textit: "latex-live-italic",
  emph: "latex-live-italic",
  underline: "latex-live-underline",
  texttt: "latex-live-code",
};

const INLINE_REF_CMDS = new Set([
  "cite",
  "citep",
  "citet",
  "citeauthor",
  "citeyear",
  "citealt",
  "citealp",
  "parencite",
  "textcite",
  "autocite",
  "ref",
  "eqref",
  "pageref",
  "autoref",
  "cref",
  "Cref",
  "nameref",
]);

const HEADING_CLASS_MAP: Record<string, string> = {
  part: "latex-live-h1",
  chapter: "latex-live-h1",
  section: "latex-live-h1",
  subsection: "latex-live-h2",
  subsubsection: "latex-live-h3",
  paragraph: "latex-live-h4",
};

let katexLoaderPromise: Promise<KatexRenderFn | null> | null = null;
let loadedKatexRender: KatexRenderFn | null = null;
const katexCache = new Map<string, string>();

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Synchronously return the cached KaTeX render helper once loaded.
 */
export function getLoadedKatexRender(): KatexRenderFn | null {
  return loadedKatexRender;
}

/**
 * Lazily load KaTeX and its stylesheet once, caching rendered HTML outputs.
 */
export function ensureKatexLoaded(): Promise<KatexRenderFn | null> {
  if (loadedKatexRender) return Promise.resolve(loadedKatexRender);
  if (katexLoaderPromise) return katexLoaderPromise;

  katexLoaderPromise = (async () => {
    try {
      const [katexMod] = await Promise.all([
        import("katex"),
        import("katex/dist/katex.min.css").catch(() => undefined),
      ]);
      const renderToString =
        katexMod.default?.renderToString ?? katexMod.renderToString;
      if (typeof renderToString !== "function") return null;

      const renderFn: KatexRenderFn = (tex, displayMode) => {
        const trimmed = tex.trim();
        if (!trimmed) return null;
        const key = `${displayMode ? "D" : "I"}::${trimmed}`;
        const cached = katexCache.get(key);
        if (cached !== undefined) return cached;

        try {
          const html = renderToString(trimmed, {
            displayMode,
            throwOnError: false,
            strict: "ignore",
          });
          if (katexCache.size >= MAX_KATEX_CACHE) {
            const firstKey = katexCache.keys().next().value;
            if (firstKey !== undefined) katexCache.delete(firstKey);
          }
          katexCache.set(key, html);
          return html;
        } catch {
          return null;
        }
      };

      loadedKatexRender = renderFn;
      return renderFn;
    } catch {
      katexLoaderPromise = null;
      return null;
    }
  })();

  return katexLoaderPromise;
}

function hideRange(
  decos: Decoration[],
  from: number,
  to: number,
): void {
  if (to > from) {
    decos.push(Decoration.inline(from, to, { class: "latex-syntax-hidden" }));
  }
}

function createBulletWidget(customLabel?: string): HTMLElement {
  const span = document.createElement("span");
  span.className = "latex-live-bullet";
  span.setAttribute("contenteditable", "false");
  span.textContent = customLabel ? `${customLabel} ` : "• ";
  return span;
}

function createInlineMathWidget(
  html: string,
  jumpPos: number,
): HTMLElement {
  const span = document.createElement("span");
  span.className = "latex-live-math-inline";
  span.setAttribute("contenteditable", "false");
  span.setAttribute("data-testid", "latex-katex-inline");
  span.setAttribute("data-latex-jump-pos", String(jumpPos));
  span.innerHTML = html;
  return span;
}

function createBlockMathWidget(
  html: string,
  jumpPos: number,
): HTMLElement {
  const div = document.createElement("div");
  div.className = "latex-live-math-block";
  div.setAttribute("contenteditable", "false");
  div.setAttribute("data-testid", "latex-katex-block");
  div.setAttribute("data-latex-jump-pos", String(jumpPos));
  div.innerHTML = html;
  return div;
}

function createCiteChipWidget(
  label: string,
  tooltip: string,
  resolved: boolean,
  jumpPos: number,
): HTMLElement {
  const span = document.createElement("span");
  span.className = resolved
    ? "latex-live-cite latex-live-cite-resolved"
    : "latex-live-cite latex-live-cite-missing";
  span.setAttribute("contenteditable", "false");
  span.setAttribute("data-testid", "latex-live-cite-chip");
  span.setAttribute("data-latex-jump-pos", String(jumpPos));
  span.setAttribute("title", tooltip);
  span.textContent = label;
  return span;
}

function createTableWidget(html: string, jumpPos: number): HTMLElement {
  const div = document.createElement("div");
  div.className = "latex-live-table-card";
  div.setAttribute("contenteditable", "false");
  div.setAttribute("data-testid", "latex-live-table");
  div.setAttribute("data-latex-jump-pos", String(jumpPos));
  div.setAttribute("title", "Click to edit LaTeX table");
  div.innerHTML = html;
  return div;
}

function createFigureWidget(html: string, jumpPos: number): HTMLElement {
  const figure = document.createElement("figure");
  figure.className = "latex-live-figure-card";
  figure.setAttribute("contenteditable", "false");
  figure.setAttribute("data-testid", "latex-live-figure");
  figure.setAttribute("data-latex-jump-pos", String(jumpPos));
  figure.setAttribute("title", "Click to edit LaTeX figure");
  figure.innerHTML = html;
  return figure;
}

function extractFirstCaption(block: string): { caption: string; index: number } | null {
  const re = /\\caption\*?(?:\[[^\]]*\])?\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const lineStart = block.lastIndexOf("\n", m.index - 1) + 1;
    const prefix = block.slice(lineStart, m.index);
    if (findUnescapedCommentIndex(prefix) !== -1) continue;
    const arg = readBracedArg(block, m.index + m[0].length);
    if (arg) {
      return { caption: arg.content, index: m.index };
    }
  }
  return null;
}

function extractIncludeGraphicsFromBlock(block: string): string[] {
  const paths: string[] = [];
  const re = /\\includegraphics\*?(?:\[[^\]]*\])?\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const lineStart = block.lastIndexOf("\n", m.index - 1) + 1;
    const prefix = block.slice(lineStart, m.index);
    if (findUnescapedCommentIndex(prefix) !== -1) continue;
    const arg = readBracedArg(block, m.index + m[0].length);
    if (arg) {
      const p = arg.content.trim();
      if (p) paths.push(p);
    }
  }
  return paths;
}

function buildFigureInnerHtml(
  paths: readonly string[],
  caption: string | null,
  figureNum: number | null,
  images: ReadonlyMap<string, ResolvedLatexImage> | undefined,
  renderInline: (raw: string) => string,
): { html: string; mediaKey: string } {
  const mediaParts: string[] = [];
  const keyParts: string[] = [];
  const altFallback = caption ? cleanLatexDisplayText(caption) : "Figure";

  for (const rawPath of paths) {
    const resolved = images?.get(rawPath);
    keyParts.push(resolved ? `${rawPath}=${resolved.kind}:${resolved.url}` : `${rawPath}=none`);
    if (resolved?.kind === "image") {
      mediaParts.push(
        `<img src="${escapeHtml(resolved.url)}" alt="${escapeHtml(altFallback || rawPath)}" class="latex-live-figure-img" />`,
      );
    } else if (resolved?.kind === "pdf") {
      mediaParts.push(
        `<iframe src="${escapeHtml(resolved.url)}#toolbar=0&navpanes=0&scrollbar=0" title="${escapeHtml(altFallback || rawPath)}" class="latex-live-figure-pdf"></iframe>`,
      );
    } else {
      mediaParts.push(
        `<div class="latex-live-figure-placeholder">Figure: ${escapeHtml(rawPath)}</div>`,
      );
    }
  }

  const captionHtml =
    caption !== null
      ? `<figcaption class="latex-live-float-caption"><strong>${
          figureNum !== null ? `Figure ${figureNum}:` : "Figure:"
        }</strong> ${renderInline(caption)}</figcaption>`
      : "";

  const html =
    mediaParts.length > 0
      ? `<div class="latex-live-figure-media">${mediaParts.join("")}</div>${captionHtml}`
      : captionHtml;

  return { html, mediaKey: keyParts.join("|") };
}

function buildLabelMap(lines: readonly RawLineEntry[]): Map<string, string> {
  const labels = new Map<string, string>();
  let sec = 0;
  let sub = 0;
  let subsub = 0;
  let tableNum = 0;
  let figNum = 0;
  let eqNum = 0;
  let currentTarget = "";

  const recordLabels = (text: string, target: string) => {
    if (!target) return;
    const re = /\\label\{([^}]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      labels.set(m[1].trim(), target);
    }
  };

  let inDoc = !lines.some((l) => l.text.includes("\\begin{document}"));
  for (const line of lines) {
    const t = line.text;
    if (!inDoc) {
      if (t.includes("\\begin{document}")) inDoc = true;
      continue;
    }
    if (findUnescapedCommentIndex(t) === 0) continue;

    if (/^\s*\\section\*?(?:\[[^\]]*\])?\s*\{/.test(t)) {
      if (!/^\s*\\section\*/.test(t)) {
        sec += 1;
        sub = 0;
        subsub = 0;
        currentTarget = `${sec}`;
      }
      recordLabels(t, currentTarget);
    } else if (/^\s*\\subsection\*?(?:\[[^\]]*\])?\s*\{/.test(t)) {
      if (!/^\s*\\subsection\*/.test(t)) {
        sub += 1;
        subsub = 0;
        currentTarget = `${sec}.${sub}`;
      }
      recordLabels(t, currentTarget);
    } else if (/^\s*\\subsubsection\*?(?:\[[^\]]*\])?\s*\{/.test(t)) {
      if (!/^\s*\\subsubsection\*/.test(t)) {
        subsub += 1;
        currentTarget = `${sec}.${sub}.${subsub}`;
      }
      recordLabels(t, currentTarget);
    } else if (/^\s*\\begin\{table\*?\}/.test(t)) {
      tableNum += 1;
      currentTarget = `${tableNum}`;
      recordLabels(t, currentTarget);
    } else if (/^\s*\\begin\{figure\*?\}/.test(t)) {
      figNum += 1;
      currentTarget = `${figNum}`;
      recordLabels(t, currentTarget);
    } else if (/^\s*\\begin\{equation\}/.test(t)) {
      eqNum += 1;
      currentTarget = `${eqNum}`;
      recordLabels(t, currentTarget);
    } else {
      recordLabels(t, currentTarget);
    }
  }

  return labels;
}

function createRefsWidget(index: CitationIndex): HTMLElement {
  const div = document.createElement("div");
  div.className = "latex-live-refs-widget";
  div.setAttribute("contenteditable", "false");
  div.setAttribute("data-testid", "latex-live-refs");

  const heading = document.createElement("div");
  heading.className = "latex-live-refs-title";
  heading.textContent = `References (${index.orderedKeys.length})`;
  div.appendChild(heading);

  const list = document.createElement("div");
  list.className = "latex-live-refs-list";
  index.orderedKeys.forEach((key, idx) => {
    const entry = index.entries.get(key);
    const row = document.createElement("div");
    row.className = entry
      ? "latex-live-refs-row"
      : "latex-live-refs-row latex-live-refs-missing";
    row.textContent = entry
      ? formatReferenceEntry(entry, idx + 1)
      : `[${idx + 1}] Unresolved: ${key}`;
    list.appendChild(row);
  });
  div.appendChild(list);
  return div;
}

/**
 * Safely render inline LaTeX snippets (used inside table cells and previews)
 * with HTML escaping, basic formatting, citations, and optional KaTeX math.
 */
export function renderInlineLatexToHtml(
  raw: string,
  katexRender: KatexRenderFn | null,
  citationIndex?: CitationIndex,
  labelResolver?: (key: string, cmd: string) => string | null,
): string {
  if (!raw) return "";
  let out = "";
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];

    // Inline math $...$
    if (ch === "$" && raw[i + 1] !== "$") {
      let j = i + 1;
      let found = -1;
      while (j < raw.length) {
        if (raw[j] === "\\") {
          j += 2;
          continue;
        }
        if (raw[j] === "$") {
          found = j;
          break;
        }
        j += 1;
      }
      if (found > i + 1) {
        const expr = raw.slice(i + 1, found);
        const rendered = katexRender ? katexRender(expr, false) : null;
        if (rendered) {
          out += `<span class="latex-math-inline">${rendered}</span>`;
        } else {
          out += `<code class="latex-inline-math-fallback">${escapeHtml(expr)}</code>`;
        }
        i = found + 1;
        continue;
      }
    }

    if (ch === "\\") {
      // Inline math \( ... \)
      if (raw[i + 1] === "(") {
        const close = raw.indexOf("\\)", i + 2);
        if (close !== -1) {
          const expr = raw.slice(i + 2, close);
          const rendered = katexRender ? katexRender(expr, false) : null;
          out += rendered
            ? `<span class="latex-math-inline">${rendered}</span>`
            : `<code class="latex-inline-math-fallback">${escapeHtml(expr)}</code>`;
          i = close + 2;
          continue;
        }
      }

      if (raw[i + 1] && "%&#_${}".includes(raw[i + 1])) {
        out += escapeHtml(raw[i + 1]);
        i += 2;
        continue;
      }

      if (raw[i + 1] === "\\") {
        out += "<br/>";
        i += 2;
        continue;
      }

      const cmdMatch = /^\\([A-Za-z]+)\*?(?:\[[^\]]*\])?\s*/.exec(raw.slice(i));
      if (cmdMatch) {
        const cmdName = cmdMatch[1];
        const afterCmd = i + cmdMatch[0].length;
        const braceArg = readBracedArg(raw, afterCmd);

        if (cmdName === "href" && braceArg) {
          const textArg = readBracedArg(raw, braceArg.endIndex);
          if (textArg) {
            const url = braceArg.content.trim();
            const safeUrl = /^(?:https?:|mailto:|#)/i.test(url) ? url : "#";
            const inner = renderInlineLatexToHtml(
              textArg.content,
              katexRender,
              citationIndex,
              labelResolver,
            );
            out += `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
            i = textArg.endIndex;
            continue;
          }
        }

        if (cmdName === "url" && braceArg) {
          const url = braceArg.content.trim();
          const safeUrl = /^(?:https?:|mailto:)/i.test(url) ? url : "#";
          out += `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="latex-live-code">${escapeHtml(url)}</a>`;
          i = braceArg.endIndex;
          continue;
        }

        if (braceArg) {
          if (cmdName === "textbf") {
            out += `<strong>${renderInlineLatexToHtml(braceArg.content, katexRender, citationIndex, labelResolver)}</strong>`;
            i = braceArg.endIndex;
            continue;
          }
          if (cmdName === "textit" || cmdName === "emph") {
            out += `<em>${renderInlineLatexToHtml(braceArg.content, katexRender, citationIndex, labelResolver)}</em>`;
            i = braceArg.endIndex;
            continue;
          }
          if (cmdName === "underline") {
            out += `<u>${renderInlineLatexToHtml(braceArg.content, katexRender, citationIndex, labelResolver)}</u>`;
            i = braceArg.endIndex;
            continue;
          }
          if (cmdName === "texttt") {
            out += `<code class="latex-live-code">${escapeHtml(braceArg.content)}</code>`;
            i = braceArg.endIndex;
            continue;
          }
          if (BRACED_TEXT_MACROS.has(cmdName)) {
            out += renderInlineLatexToHtml(
              braceArg.content,
              katexRender,
              citationIndex,
              labelResolver,
            );
            i = braceArg.endIndex;
            continue;
          }
          if (INLINE_REF_CMDS.has(cmdName)) {
            if (cmdName.includes("cite")) {
              if (citationIndex && citationIndex.entries.size > 0) {
                const formatted = citationIndex.formatCite(cmdName, braceArg.content);
                const cls = formatted.resolved
                  ? "latex-live-cite latex-live-cite-resolved"
                  : "latex-live-cite latex-live-cite-missing";
                out += `<span class="${cls}" title="${escapeHtml(formatted.tooltip)}">${escapeHtml(formatted.label)}</span>`;
              } else {
                out += `<span class="latex-live-cite">${escapeHtml(braceArg.content.trim())}</span>`;
              }
            } else {
              const resolved = labelResolver?.(braceArg.content.trim(), cmdName);
              out += `<span class="latex-live-ref">${escapeHtml(resolved ?? braceArg.content.trim())}</span>`;
            }
            i = braceArg.endIndex;
            continue;
          }
          if (cmdName === "footnote") {
            out += `<sup class="latex-footnote" title="${escapeHtml(cleanLatexDisplayText(braceArg.content))}">†</sup>`;
            i = braceArg.endIndex;
            continue;
          }
        }

        // Text symbol macros (e.g. \textasciitilde{}, \ldots, \times)
        const symbol = TEXT_SYMBOL_MACROS[cmdName];
        if (symbol !== undefined) {
          out += symbol;
          i = afterCmd;
          // Consume empty brace pair `{}` commonly appended after text macros
          if (raw.startsWith("{}", i)) {
            i += 2;
          }
          continue;
        }

        // Zero-arg font / size / layout declarations (e.g. \thaifont, \bfseries, \scriptsize)
        if (ZERO_ARG_DECL_MACROS.has(cmdName)) {
          i = afterCmd;
          continue;
        }
      }
    }

    if (ch === "~") {
      out += "&nbsp;";
      i += 1;
      continue;
    }

    // Smart typography: --- -> —, -- -> –, `` / ''
    if (raw.startsWith("---", i)) {
      out += "—";
      i += 3;
      continue;
    }
    if (raw.startsWith("--", i)) {
      out += "–";
      i += 2;
      continue;
    }
    if (raw.startsWith("``", i)) {
      out += "“";
      i += 2;
      continue;
    }
    if (raw.startsWith("''", i)) {
      out += "”";
      i += 2;
      continue;
    }

    if (ch === "{" || ch === "}") {
      i += 1;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }

  return out;
}

/**
 * Decorate inline formatting commands, citation/ref chips, and inline math on
 * a single unfocused LaTeX prose line without mutating underlying `.tex` text.
 */
function decorateInlineLatex(
  text: string,
  textStart: number,
  katexRender: KatexRenderFn | null,
  citationIndex: CitationIndex,
  decos: Decoration[],
  rangeStart = 0,
  rangeEnd = text.length,
): void {
  const hasBib = citationIndex.entries.size > 0;
  let i = rangeStart;
  while (i < rangeEnd) {
    const ch = text[i];

    // Inline math: $...$
    if (ch === "$" && text[i + 1] !== "$") {
      let j = i + 1;
      let found = -1;
      while (j < rangeEnd) {
        if (text[j] === "\\") {
          j += 2;
          continue;
        }
        if (text[j] === "$") {
          found = j;
          break;
        }
        j += 1;
      }
      if (found > i + 1) {
        const expr = text.slice(i + 1, found);
        const rendered = katexRender ? katexRender(expr, false) : null;
        if (rendered) {
          hideRange(decos, textStart + i, textStart + found + 1);
          decos.push(
            Decoration.widget(
              textStart + found + 1,
              () => createInlineMathWidget(rendered, textStart + i + 1),
              { side: 1, key: `im:${textStart + i}:${expr.length}` },
            ),
          );
          i = found + 1;
          continue;
        }
      }
    }

    if (ch === "\\") {
      // Inline math: \( ... \)
      if (text[i + 1] === "(") {
        const close = text.indexOf("\\)", i + 2);
        if (close !== -1 && close < rangeEnd) {
          const expr = text.slice(i + 2, close);
          const rendered = katexRender ? katexRender(expr, false) : null;
          if (rendered) {
            hideRange(decos, textStart + i, textStart + close + 2);
            decos.push(
              Decoration.widget(
                textStart + close + 2,
                () => createInlineMathWidget(rendered, textStart + i + 2),
                { side: 1, key: `imp:${textStart + i}:${expr.length}` },
              ),
            );
            i = close + 2;
            continue;
          }
        }
      }

      // Escaped percent / ampersand / underscore / dollar
      if (text[i + 1] && "%&#_${}".includes(text[i + 1])) {
        hideRange(decos, textStart + i, textStart + i + 1);
        i += 2;
        continue;
      }

      const cmdMatch = /^\\([A-Za-z]+)\*?(?:\[[^\]]*\])?/.exec(text.slice(i, rangeEnd));
      if (cmdMatch) {
        const cmdName = cmdMatch[1];
        const afterCmd = i + cmdMatch[0].length;
        const braceArg = readBracedArg(text, afterCmd);

        if (braceArg && braceArg.endIndex <= rangeEnd) {
          const formatClass = INLINE_FORMAT_CMDS[cmdName];
          if (formatClass) {
            hideRange(decos, textStart + i, textStart + afterCmd + 1);
            decos.push(
              Decoration.inline(
                textStart + afterCmd + 1,
                textStart + braceArg.endIndex - 1,
                { class: formatClass },
              ),
            );
            hideRange(decos, textStart + braceArg.endIndex - 1, textStart + braceArg.endIndex);
            decorateInlineLatex(
              text,
              textStart,
              katexRender,
              citationIndex,
              decos,
              afterCmd + 1,
              braceArg.endIndex - 1,
            );
            i = braceArg.endIndex;
            continue;
          }

          if (INLINE_REF_CMDS.has(cmdName)) {
            const isCite = cmdName.includes("cite");
            if (isCite && hasBib) {
              const formatted = citationIndex.formatCite(cmdName, braceArg.content);
              hideRange(decos, textStart + i, textStart + braceArg.endIndex);
              decos.push(
                Decoration.widget(
                  textStart + braceArg.endIndex,
                  () =>
                    createCiteChipWidget(
                      formatted.label,
                      formatted.tooltip,
                      formatted.resolved,
                      textStart + afterCmd + 1,
                    ),
                  {
                    side: 1,
                    key: `cite:${textStart + i}:${formatted.label}:${formatted.resolved ? 1 : 0}`,
                  },
                ),
              );
              i = braceArg.endIndex;
              continue;
            }

            hideRange(decos, textStart + i, textStart + afterCmd + 1);
            decos.push(
              Decoration.inline(
                textStart + afterCmd + 1,
                textStart + braceArg.endIndex - 1,
                { class: isCite ? "latex-live-cite" : "latex-live-ref" },
              ),
            );
            hideRange(decos, textStart + braceArg.endIndex - 1, textStart + braceArg.endIndex);
            i = braceArg.endIndex;
            continue;
          }
        }
      }
    }

    i += 1;
  }
}

interface RawLineEntry {
  pos: number;
  end: number;
  textStart: number;
  text: string;
}

/**
 * Build cursor-aware Obsidian/Typora-style live preview decorations for `.tex`
 * files in `RawProseMirrorEditor`. Lines intersecting the selection always show
 * raw highlighted LaTeX so editing never fights hidden syntax.
 */
export function buildLatexLiveDecorations(
  state: EditorState,
  katexRender: KatexRenderFn | null,
  bibEntries?: ReadonlyMap<string, BibEntry>,
  images?: ReadonlyMap<string, ResolvedLatexImage>,
): DecorationSet {
  const lines: RawLineEntry[] = [];
  state.doc.forEach((node, pos) => {
    if (lines.length >= MAX_LIVE_LINES) return;
    if (!node.isTextblock) return;
    lines.push({
      pos,
      end: pos + node.nodeSize,
      textStart: pos + 1,
      text: node.textContent,
    });
  });

  if (lines.length === 0) return DecorationSet.empty;

  const fullText = lines.map((l) => l.text).join("\n");
  const citationIndex = buildCitationIndex(fullText, bibEntries ?? EMPTY_BIB);
  const customColumnTypes = parseNewColumnTypes(fullText);
  const labelMap = buildLabelMap(lines);
  const labelResolver = (key: string, cmd: string): string | null => {
    const num = labelMap.get(key);
    if (!num) return null;
    if (cmd === "eqref") return `(${num})`;
    return num;
  };
  const renderInline = (raw: string) =>
    renderInlineLatexToHtml(raw, katexRender, citationIndex, labelResolver);

  const selFrom = state.selection.from;
  const selTo = state.selection.to;
  const isLineActive = (l: RawLineEntry) => selFrom <= l.end && selTo >= l.pos;

  const hasBeginDoc = lines.some((l) => /\\begin\{document\}/.test(l.text));
  let inDocument = !hasBeginDoc;
  let tableCounter = 0;
  let figureCounter = 0;
  const decos: Decoration[] = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    const text = line.text;
    const active = isLineActive(line);

    if (!inDocument) {
      if (active) {
        highlightLatexLine(text, line.textStart, decos);
      } else {
        decos.push(
          Decoration.node(line.pos, line.end, { class: "latex-live-preamble" }),
        );
      }
      if (/\\begin\{document\}/.test(text)) {
        inDocument = true;
      }
      continue;
    }

    if (/\\end\{document\}/.test(text)) {
      if (active) {
        highlightLatexLine(text, line.textStart, decos);
      } else {
        decos.push(
          Decoration.node(line.pos, line.end, { class: "latex-live-preamble" }),
        );
      }
      continue;
    }

    // Check LaTeX figure / table float environments
    const envOpenMatch = /^\s*\\begin\{(tabular\*?|tabularx|longtable|table\*?|figure\*?|[A-Za-z*]+)\}/.exec(text);

    if (envOpenMatch && TABLE_FLOAT_ENVS.has(envOpenMatch[1])) {
      const envName = envOpenMatch[1];
      let endIdx = idx;
      if (!text.includes(`\\end{${envName}}`)) {
        for (let k = idx + 1; k < lines.length; k += 1) {
          endIdx = k;
          if (lines[k].text.includes(`\\end{${envName}}`)) break;
        }
      }

      tableCounter += 1;
      const currentTableNum = tableCounter;
      const blockStartPos = lines[idx].pos;
      const blockEndPos = lines[endIdx].end;
      const blockActive = selFrom <= blockEndPos && selTo >= blockStartPos;
      const rawBlock = lines
        .slice(idx, endIdx + 1)
        .map((l) => l.text)
        .join("\n");
      const parsedTable = !blockActive
        ? parseLatexTabular(rawBlock, customColumnTypes)
        : null;

      if (parsedTable) {
        const capInfo = extractFirstCaption(rawBlock);
        const tabularIdx = rawBlock.search(/\\begin\{(?:tabular\*?|tabularx|longtable)\}/);
        const tableHtml = renderLatexTableHtml(parsedTable, renderInline);
        const captionHtml = capInfo
          ? `<div class="latex-live-float-caption"><strong>Table ${currentTableNum}:</strong> ${renderInline(capInfo.caption)}</div>`
          : "";
        const cardHtml =
          capInfo && tabularIdx !== -1 && capInfo.index > tabularIdx
            ? `${tableHtml}${captionHtml}`
            : `${captionHtml}${tableHtml}`;

        for (let k = idx; k <= endIdx; k += 1) {
          decos.push(
            Decoration.node(lines[k].pos, lines[k].end, {
              class: "latex-live-math-source-hidden",
            }),
          );
        }
        const jumpPos = lines[idx].textStart;
        decos.push(
          Decoration.widget(
            blockEndPos,
            () => createTableWidget(cardHtml, jumpPos),
            {
              side: 1,
              key: `tblf:${blockStartPos}:${currentTableNum}:${rawBlock.length}:${bibEntries?.size ?? 0}:${katexRender ? 1 : 0}`,
            },
          ),
        );
      } else {
        for (let k = idx; k <= endIdx; k += 1) {
          decos.push(
            Decoration.node(lines[k].pos, lines[k].end, {
              class: "latex-live-math-editing",
            }),
          );
          highlightLatexLine(lines[k].text, lines[k].textStart, decos);
        }
      }

      idx = endIdx;
      continue;
    }

    if (envOpenMatch && FIGURE_FLOAT_ENVS.has(envOpenMatch[1])) {
      const envName = envOpenMatch[1];
      let endIdx = idx;
      if (!text.includes(`\\end{${envName}}`)) {
        for (let k = idx + 1; k < lines.length; k += 1) {
          endIdx = k;
          if (lines[k].text.includes(`\\end{${envName}}`)) break;
        }
      }

      figureCounter += 1;
      const currentFigNum = figureCounter;
      const blockStartPos = lines[idx].pos;
      const blockEndPos = lines[endIdx].end;
      const blockActive = selFrom <= blockEndPos && selTo >= blockStartPos;
      const rawBlock = lines
        .slice(idx, endIdx + 1)
        .map((l) => l.text)
        .join("\n");
      const imgPaths = !blockActive ? extractIncludeGraphicsFromBlock(rawBlock) : [];
      const capInfo = !blockActive ? extractFirstCaption(rawBlock) : null;

      if (!blockActive && (imgPaths.length > 0 || capInfo !== null)) {
        const { html: figureHtml, mediaKey } = buildFigureInnerHtml(
          imgPaths,
          capInfo?.caption ?? null,
          currentFigNum,
          images,
          renderInline,
        );
        for (let k = idx; k <= endIdx; k += 1) {
          decos.push(
            Decoration.node(lines[k].pos, lines[k].end, {
              class: "latex-live-math-source-hidden",
            }),
          );
        }
        const jumpPos = lines[idx].textStart;
        decos.push(
          Decoration.widget(
            blockEndPos,
            () => createFigureWidget(figureHtml, jumpPos),
            {
              side: 1,
              key: `fig:${blockStartPos}:${currentFigNum}:${rawBlock.length}:${mediaKey}`,
            },
          ),
        );
      } else {
        for (let k = idx; k <= endIdx; k += 1) {
          decos.push(
            Decoration.node(lines[k].pos, lines[k].end, {
              class: "latex-live-math-editing",
            }),
          );
          highlightLatexLine(lines[k].text, lines[k].textStart, decos);
        }
      }

      idx = endIdx;
      continue;
    }

    // Check standalone LaTeX tabular environments (or \resizebox{...}{\begin{tabular}...})
    const resizeTabularMatch = !envOpenMatch
      ? /^\s*\\resizebox\*?\{[^}]*\}\{[^}]*\}\{\s*%?\s*$/.exec(text)
      : null;
    const nextLineTabularMatch =
      resizeTabularMatch && idx + 1 < lines.length
        ? /^\s*\\begin\{(tabular\*?|tabularx|longtable)\}/.exec(lines[idx + 1].text)
        : null;
    const inlineTabularMatch =
      !envOpenMatch && /^\s*\\resizebox\*?\{[^}]*\}\{[^}]*\}\{/.test(text)
        ? /\\begin\{(tabular\*?|tabularx|longtable)\}/.exec(text)
        : null;
    const standaloneTabularEnv =
      (envOpenMatch && TABULAR_ENVS.has(envOpenMatch[1]) ? envOpenMatch[1] : null) ??
      inlineTabularMatch?.[1] ??
      nextLineTabularMatch?.[1] ??
      null;

    if (standaloneTabularEnv) {
      const envName = standaloneTabularEnv;
      const startSearchIdx = nextLineTabularMatch ? idx + 1 : idx;
      let endIdx = startSearchIdx;
      if (!lines[startSearchIdx].text.includes(`\\end{${envName}}`)) {
        for (let k = startSearchIdx + 1; k < lines.length; k += 1) {
          endIdx = k;
          if (lines[k].text.includes(`\\end{${envName}}`)) break;
        }
      }

      const blockStartPos = lines[idx].pos;
      const blockEndPos = lines[endIdx].end;
      const blockActive = selFrom <= blockEndPos && selTo >= blockStartPos;
      const rawBlock = lines
        .slice(idx, endIdx + 1)
        .map((l) => l.text)
        .join("\n");
      const parsedTable = !blockActive
        ? parseLatexTabular(rawBlock, customColumnTypes)
        : null;

      if (parsedTable) {
        const tableHtml = renderLatexTableHtml(parsedTable, renderInline);
        for (let k = idx; k <= endIdx; k += 1) {
          decos.push(
            Decoration.node(lines[k].pos, lines[k].end, {
              class: "latex-live-math-source-hidden",
            }),
          );
        }
        const jumpPos = lines[idx].textStart;
        decos.push(
          Decoration.widget(
            blockEndPos,
            () => createTableWidget(tableHtml, jumpPos),
            {
              side: 1,
              key: `tbl:${blockStartPos}:${rawBlock.length}:${bibEntries?.size ?? 0}:${katexRender ? 1 : 0}`,
            },
          ),
        );
      } else {
        for (let k = idx; k <= endIdx; k += 1) {
          decos.push(
            Decoration.node(lines[k].pos, lines[k].end, {
              class: "latex-live-math-editing",
            }),
          );
          highlightLatexLine(lines[k].text, lines[k].textStart, decos);
        }
      }

      idx = endIdx;
      continue;
    }

    // Check multi-line or single-line Display Math blocks
    const isEnvMath =
      envOpenMatch !== null && DISPLAY_MATH_ENVS.has(envOpenMatch[1]);
    const isBracketMath = /^\s*\\\[/.test(text);
    const isDollarMath = /^\s*\$\$/.test(text);

    if (isEnvMath || isBracketMath || isDollarMath) {
      let endIdx = idx;
      const envName = isEnvMath ? envOpenMatch![1] : "";
      const isClosedOnSameLine = isEnvMath
        ? text.includes(`\\end{${envName}}`)
        : isBracketMath
          ? text.includes("\\]")
          : (text.match(/\$\$/g) || []).length >= 2;

      if (!isClosedOnSameLine) {
        for (let k = idx + 1; k < lines.length; k += 1) {
          endIdx = k;
          const kt = lines[k].text;
          if (
            (isEnvMath && kt.includes(`\\end{${envName}}`)) ||
            (isBracketMath && kt.includes("\\]")) ||
            (isDollarMath && kt.includes("$$"))
          ) {
            break;
          }
        }
      }

      const blockStartPos = lines[idx].pos;
      const blockEndPos = lines[endIdx].end;
      const blockActive = selFrom <= blockEndPos && selTo >= blockStartPos;

      const rawBlock = lines
        .slice(idx, endIdx + 1)
        .map((l) => l.text)
        .join("\n");
      const innerTex = isEnvMath
        ? rawBlock
            .replace(/^\s*\\begin\{[A-Za-z*]+\}/, "")
            .replace(/\\end\{[A-Za-z*]+\}\s*$/, "")
            .replace(/\\label\{[^}]*\}/g, "")
        : isBracketMath
          ? rawBlock.replace(/^\s*\\\[/, "").replace(/\\\]\s*$/, "")
          : rawBlock.replace(/^\s*\$\$/, "").replace(/\$\$\s*$/, "");

      const rendered = !blockActive && katexRender ? katexRender(innerTex, true) : null;
      if (rendered) {
        for (let k = idx; k <= endIdx; k += 1) {
          decos.push(
            Decoration.node(lines[k].pos, lines[k].end, {
              class: "latex-live-math-source-hidden",
            }),
          );
        }
        const jumpPos = lines[idx].textStart;
        decos.push(
          Decoration.widget(
            blockEndPos,
            () => createBlockMathWidget(rendered, jumpPos),
            { side: 1, key: `bm:${blockStartPos}:${innerTex.length}` },
          ),
        );
      } else {
        for (let k = idx; k <= endIdx; k += 1) {
          decos.push(
            Decoration.node(lines[k].pos, lines[k].end, {
              class: "latex-live-math-editing",
            }),
          );
          highlightLatexLine(lines[k].text, lines[k].textStart, decos);
        }
      }

      idx = endIdx;
      continue;
    }

    // Active line always displays raw highlighted LaTeX
    if (active) {
      highlightLatexLine(text, line.textStart, decos);
      continue;
    }

    if (!text.trim()) continue;

    // Pure comment line
    if (/^\s*%/.test(text)) {
      decos.push(
        Decoration.node(line.pos, line.end, { class: "latex-live-comment" }),
      );
      continue;
    }

    // \title{...}
    const titleMatch = TITLE_RE.exec(text);
    if (titleMatch) {
      const arg = readBracedArg(text, titleMatch[0].length);
      if (arg) {
        decos.push(
          Decoration.node(line.pos, line.end, { class: "latex-live-heading-node latex-live-title" }),
        );
        hideRange(decos, line.textStart, line.textStart + titleMatch[0].length + 1);
        hideRange(decos, line.textStart + arg.endIndex - 1, line.textStart + arg.endIndex);
        decorateInlineLatex(text, line.textStart, katexRender, citationIndex, decos, titleMatch[0].length + 1, arg.endIndex - 1);
        continue;
      }
    }

    // \section / \subsection / ...
    const sectionMatch = SECTION_RE.exec(text);
    if (sectionMatch) {
      const cmd = sectionMatch[2];
      const arg = readBracedArg(text, sectionMatch[0].length);
      if (arg) {
        const headingClass = HEADING_CLASS_MAP[cmd] ?? "latex-live-h2";
        decos.push(
          Decoration.node(line.pos, line.end, {
            class: `latex-live-heading-node ${headingClass}`,
          }),
        );
        hideRange(decos, line.textStart, line.textStart + sectionMatch[0].length + 1);
        hideRange(decos, line.textStart + arg.endIndex - 1, line.textStart + arg.endIndex);
        decorateInlineLatex(text, line.textStart, katexRender, citationIndex, decos, sectionMatch[0].length + 1, arg.endIndex - 1);
        continue;
      }
    }

    // \caption{...}
    const captionMatch = CAPTION_RE.exec(text);
    if (captionMatch) {
      const arg = readBracedArg(text, captionMatch[0].length);
      if (arg) {
        decos.push(
          Decoration.node(line.pos, line.end, { class: "latex-live-caption" }),
        );
        hideRange(decos, line.textStart, line.textStart + captionMatch[0].length + 1);
        hideRange(decos, line.textStart + arg.endIndex - 1, line.textStart + arg.endIndex);
        decorateInlineLatex(text, line.textStart, katexRender, citationIndex, decos, captionMatch[0].length + 1, arg.endIndex - 1);
        continue;
      }
    }

    // \bibliography{...} / \printbibliography -> muted line + compact References preview
    if (BIB_CMD_RE.test(text)) {
      decos.push(
        Decoration.node(line.pos, line.end, { class: "latex-live-meta" }),
      );
      if (citationIndex.orderedKeys.length > 0 && citationIndex.entries.size > 0) {
        decos.push(
          Decoration.widget(
            line.end,
            () => createRefsWidget(citationIndex),
            { side: 1, key: `refs:${line.pos}:${citationIndex.orderedKeys.length}:${citationIndex.entries.size}` },
          ),
        );
      }
      continue;
    }

    // List markers
    if (LIST_ENV_RE.test(text)) {
      decos.push(
        Decoration.node(line.pos, line.end, { class: "latex-live-env-marker" }),
      );
      continue;
    }

    // Standalone \includegraphics{...} outside a figure float
    if (/^\s*\\includegraphics\*?(?:\[[^\]]*\])?\s*\{/.test(text)) {
      const imgPaths = extractIncludeGraphicsFromBlock(text);
      if (imgPaths.length > 0) {
        const { html: figureHtml, mediaKey } = buildFigureInnerHtml(
          imgPaths,
          null,
          null,
          images,
          renderInline,
        );
        decos.push(
          Decoration.node(line.pos, line.end, {
            class: "latex-live-math-source-hidden",
          }),
        );
        const jumpPos = line.textStart;
        decos.push(
          Decoration.widget(
            line.end,
            () => createFigureWidget(figureHtml, jumpPos),
            { side: 1, key: `img:${line.pos}:${mediaKey}` },
          ),
        );
        continue;
      }
    }

    // Structural meta lines (figures, tables, labels, etc.)
    if (META_LINE_RE.test(text)) {
      decos.push(
        Decoration.node(line.pos, line.end, { class: "latex-live-meta" }),
      );
      continue;
    }

    const commentIdx = findUnescapedCommentIndex(text);
    const codeEnd = commentIdx === -1 ? text.length : commentIdx;

    // \item bullet
    const itemMatch = ITEM_RE.exec(text);
    let proseStart = 0;
    if (itemMatch) {
      hideRange(decos, line.textStart, line.textStart + itemMatch[0].length);
      const label = itemMatch[2];
      decos.push(
        Decoration.widget(
          line.textStart + itemMatch[0].length,
          () => createBulletWidget(label),
          { side: -1, key: `bul:${line.pos}:${label ?? ""}` },
        ),
      );
      proseStart = itemMatch[0].length;
    }

    decorateInlineLatex(text, line.textStart, katexRender, citationIndex, decos, proseStart, codeEnd);

    if (commentIdx !== -1) {
      decos.push(
        Decoration.inline(
          line.textStart + commentIdx,
          line.textStart + text.length,
          { class: "latex-live-comment" },
        ),
      );
    }
  }

  return DecorationSet.create(state.doc, decos);
}
