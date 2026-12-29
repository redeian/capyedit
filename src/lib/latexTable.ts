import { readBracedArg, stripLatexComment } from "./latex";

export type TableAlign = "left" | "center" | "right";

export interface ParsedTableCell {
  text: string;
  colSpan: number;
  rowSpan: number;
  align?: TableAlign;
}

export interface ParsedTableRow {
  cells: ParsedTableCell[];
  ruleBelow?: boolean;
}

export interface ParsedLatexTable {
  alignments: TableAlign[];
  headers: ParsedTableRow[];
  rows: ParsedTableRow[];
  hasBooktabs: boolean;
}

const TABULAR_ENVS = new Set(["tabular", "tabular*", "tabularx", "longtable"]);

/**
 * Parse `\newcolumntype{<letter>}{<definition>}` declarations from a LaTeX
 * preamble so custom `tabularx`/array column types (e.g. `Y`, `Z`) map to the
 * intended horizontal alignment.
 */
export function parseNewColumnTypes(tex: string): ReadonlyMap<string, TableAlign> {
  const map = new Map<string, TableAlign>();
  if (!tex) return map;

  const uncommented = tex
    .split(/\r?\n/)
    .map((l) => stripLatexComment(l))
    .join("\n");

  const re = /\\newcolumntype\s*/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(uncommented)) !== null) {
    let cursor = match.index + match[0].length;
    const nameArg = readBracedArg(uncommented, cursor);
    if (!nameArg) continue;
    const name = nameArg.content.trim();
    if (name.length !== 1) continue;
    cursor = nameArg.endIndex;
    while (cursor < uncommented.length && /\s/.test(uncommented[cursor])) cursor += 1;
    // Skip optional [nargs]
    if (uncommented[cursor] === "[") {
      const closeBracket = uncommented.indexOf("]", cursor + 1);
      if (closeBracket === -1) continue;
      cursor = closeBracket + 1;
      while (cursor < uncommented.length && /\s/.test(uncommented[cursor])) cursor += 1;
    }
    const defArg = readBracedArg(uncommented, cursor);
    if (!defArg) continue;
    const def = defArg.content;
    if (/\\centering\b/.test(def)) {
      map.set(name, "center");
    } else if (/\\(?:raggedleft|RaggedLeft)\b/.test(def)) {
      map.set(name, "right");
    } else {
      map.set(name, "left");
    }
  }

  return map;
}

/**
 * Parse a LaTeX tabular column specification (e.g. `l|c|r`, `*{3}{c}`, `p{2cm}`).
 */
export function parseColumnSpec(
  spec: string,
  customColumnTypes?: ReadonlyMap<string, TableAlign>,
): TableAlign[] {
  const alignments: TableAlign[] = [];
  let i = 0;

  while (i < spec.length) {
    const ch = spec[i];
    if (ch === "|" || /\s/.test(ch)) {
      i += 1;
      continue;
    }
    if ((ch === "@" || ch === "!" || ch === ">" || ch === "<") && spec[i + 1] === "{") {
      const arg = readBracedArg(spec, i + 1);
      i = arg ? arg.endIndex : i + 1;
      continue;
    }
    if (ch === "*") {
      const countArg = readBracedArg(spec, i + 1);
      if (countArg) {
        const repeatArg = readBracedArg(spec, countArg.endIndex);
        if (repeatArg) {
          const count = Number.parseInt(countArg.content.trim(), 10);
          if (Number.isFinite(count) && count > 0) {
            const sub = parseColumnSpec(repeatArg.content, customColumnTypes);
            for (let r = 0; r < count; r += 1) {
              alignments.push(...sub);
            }
          }
          i = repeatArg.endIndex;
          continue;
        }
      }
    }
    const customAlign = customColumnTypes?.get(ch);
    if (customAlign) {
      alignments.push(customAlign);
      i += 1;
      continue;
    }
    if (ch === "c") {
      alignments.push("center");
      i += 1;
    } else if (ch === "r" || ch === "S") {
      alignments.push("right");
      i += 1;
    } else if (ch === "l" || ch === "X") {
      alignments.push("left");
      i += 1;
    } else if ((ch === "p" || ch === "m" || ch === "b") && spec[i + 1] === "{") {
      const arg = readBracedArg(spec, i + 1);
      alignments.push("left");
      i = arg ? arg.endIndex : i + 1;
    } else if (/[A-Z]/.test(ch)) {
      // Fallback for unrecognized custom \newcolumntype letters (e.g. Y, Z, C, R)
      if (ch === "C" || ch === "Y") alignments.push("center");
      else if (ch === "R") alignments.push("right");
      else alignments.push("left");
      i += 1;
    } else {
      i += 1;
    }
  }

  return alignments;
}

function splitTopLevelRows(body: string): string[] {
  const rows: string[] = [];
  let braceDepth = 0;
  let inMath = false;
  let start = 0;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "\\") {
      if (body[i + 1] === "\\" && braceDepth === 0 && !inMath) {
        rows.push(body.slice(start, i));
        let next = i + 2;
        // Skip optional vertical spacing arg like \\[2pt]
        while (next < body.length && /\s/.test(body[next])) next += 1;
        if (body[next] === "[") {
          const closeBracket = body.indexOf("]", next + 1);
          if (closeBracket !== -1) next = closeBracket + 1;
        }
        start = next;
        i = next - 1;
        continue;
      }
      i += 1;
      continue;
    }
    if (ch === "$") {
      inMath = !inMath;
      continue;
    }
    if (inMath) continue;
    if (ch === "{") braceDepth += 1;
    else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
  }

  if (start < body.length) {
    rows.push(body.slice(start));
  }
  return rows;
}

function splitTopLevelCells(row: string): string[] {
  const cells: string[] = [];
  let braceDepth = 0;
  let inMath = false;
  let start = 0;

  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "$") {
      inMath = !inMath;
      continue;
    }
    if (inMath) continue;
    if (ch === "{") braceDepth += 1;
    else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === "&" && braceDepth === 0) {
      cells.push(row.slice(start, i));
      start = i + 1;
    }
  }

  cells.push(row.slice(start));
  return cells;
}

function parseCell(raw: string): ParsedTableCell {
  let text = raw.trim();
  let colSpan = 1;
  let rowSpan = 1;
  let align: TableAlign | undefined;

  const mcMatch = /^\\multicolumn\s*/.exec(text);
  if (mcMatch) {
    const spanArg = readBracedArg(text, mcMatch[0].length);
    if (spanArg) {
      const alignArg = readBracedArg(text, spanArg.endIndex);
      if (alignArg) {
        const contentArg = readBracedArg(text, alignArg.endIndex);
        if (contentArg) {
          const parsedSpan = Number.parseInt(spanArg.content.trim(), 10);
          if (Number.isFinite(parsedSpan) && parsedSpan > 0) colSpan = parsedSpan;
          const parsedAlign = parseColumnSpec(alignArg.content);
          align = parsedAlign[0];
          text = contentArg.content.trim();
        }
      }
    }
  }

  const mrMatch = /^\\multirow(?:\[[^\]]*\])?\s*/.exec(text);
  if (mrMatch) {
    const spanArg = readBracedArg(text, mrMatch[0].length);
    if (spanArg) {
      const widthArg = readBracedArg(text, spanArg.endIndex);
      if (widthArg) {
        const contentArg = readBracedArg(text, widthArg.endIndex);
        if (contentArg) {
          const parsedSpan = Number.parseInt(spanArg.content.trim(), 10);
          if (Number.isFinite(parsedSpan) && parsedSpan > 0) rowSpan = parsedSpan;
          text = contentArg.content.trim();
        }
      }
    }
  }

  return { text, colSpan, rowSpan, align };
}

function stripLeadingRules(segment: string): {
  cleaned: string;
  sawMidOrHline: boolean;
  sawBooktabs: boolean;
} {
  let cleaned = segment;
  let sawMidOrHline = false;
  let sawBooktabs = false;

  const rulePattern =
    /^\s*(?:\\toprule|\\midrule|\\bottomrule|\\hline|\\cline\{[^}]*\}|\\cmidrule(?:\([^)]*\))?\{[^}]*\})\s*/;

  for (;;) {
    const m = rulePattern.exec(cleaned);
    if (!m) break;
    if (/\\(?:toprule|midrule|bottomrule|cmidrule)/.test(m[0])) {
      sawBooktabs = true;
    }
    if (/\\(?:midrule|hline)/.test(m[0])) {
      sawMidOrHline = true;
    }
    cleaned = cleaned.slice(m[0].length);
  }

  return { cleaned, sawMidOrHline, sawBooktabs };
}

function stripTrailingRules(segment: string): {
  cleaned: string;
  sawRule: boolean;
  sawBooktabs: boolean;
} {
  let cleaned = segment;
  let sawRule = false;
  let sawBooktabs = false;

  const rulePattern =
    /\s*(?:\\toprule|\\midrule|\\bottomrule|\\hline|\\cline\{[^}]*\}|\\cmidrule(?:\([^)]*\))?\{[^}]*\})\s*$/;

  for (;;) {
    const m = rulePattern.exec(cleaned);
    if (!m) break;
    sawRule = true;
    if (/\\(?:toprule|midrule|bottomrule|cmidrule)/.test(m[0])) {
      sawBooktabs = true;
    }
    cleaned = cleaned.slice(0, m.index);
  }

  return { cleaned, sawRule, sawBooktabs };
}

/**
 * Parse a LaTeX `tabular` / `tabular*` / `tabularx` / `longtable` environment
 * into a structured table model ready for HTML rendering.
 */
export function parseLatexTabular(
  rawTabular: string,
  customColumnTypes?: ReadonlyMap<string, TableAlign>,
): ParsedLatexTable | null {
  if (!rawTabular) return null;

  const uncommented = rawTabular
    .split(/\r?\n/)
    .map((l) => stripLatexComment(l))
    .join("\n");

  const openMatch = /\\begin\{(tabular\*?|tabularx|longtable)\}(?:\[[^\]]*\])?\s*/.exec(
    uncommented,
  );
  if (!openMatch || !TABULAR_ENVS.has(openMatch[1])) return null;

  const envName = openMatch[1];
  let cursor = openMatch.index + openMatch[0].length;

  // tabular* and tabularx take an extra {width} argument before {colSpec}
  if (envName === "tabular*" || envName === "tabularx") {
    const widthArg = readBracedArg(uncommented, cursor);
    if (!widthArg) return null;
    cursor = widthArg.endIndex;
    while (cursor < uncommented.length && /\s/.test(uncommented[cursor])) cursor += 1;
  }

  const colSpecArg = readBracedArg(uncommented, cursor);
  if (!colSpecArg) return null;

  const alignments = parseColumnSpec(colSpecArg.content, customColumnTypes);
  const bodyStart = colSpecArg.endIndex;
  const closeToken = `\\end{${envName}}`;
  const closeIdx = uncommented.lastIndexOf(closeToken);
  const body =
    closeIdx !== -1
      ? uncommented.slice(bodyStart, closeIdx)
      : uncommented.slice(bodyStart);

  const rawRows = splitTopLevelRows(body);
  let hasBooktabs = false;
  let headerBreakIdx = -1;
  const allRows: ParsedTableRow[] = [];

  for (const rawRow of rawRows) {
    const lead = stripLeadingRules(rawRow);
    if (lead.sawBooktabs) hasBooktabs = true;

    // A \midrule or internal \hline after at least one parsed row separates header from body.
    if (lead.sawMidOrHline && allRows.length > 0 && headerBreakIdx === -1) {
      headerBreakIdx = allRows.length;
    }

    const trail = stripTrailingRules(lead.cleaned);
    if (trail.sawBooktabs) hasBooktabs = true;

    const trimmedRow = trail.cleaned.trim();
    if (!trimmedRow) continue;

    // Skip longtable meta commands
    if (/^\\(?:endfirsthead|endhead|endfoot|endlastfoot)\b/.test(trimmedRow)) {
      continue;
    }

    const cells = splitTopLevelCells(trimmedRow).map(parseCell);
    if (cells.every((c) => c.text === "" && c.colSpan === 1 && c.rowSpan === 1)) {
      continue;
    }

    allRows.push({
      cells,
      ruleBelow: trail.sawRule,
    });
  }

  if (allRows.length === 0) return null;

  const headers = headerBreakIdx > 0 ? allRows.slice(0, headerBreakIdx) : [];
  const rows = headerBreakIdx > 0 ? allRows.slice(headerBreakIdx) : allRows;

  return {
    alignments,
    headers,
    rows,
    hasBooktabs,
  };
}

/**
 * Render a `ParsedLatexTable` to HTML using a caller-supplied `renderCell`
 * callback (which MUST HTML-escape untrusted cell text).
 */
export function renderLatexTableHtml(
  table: ParsedLatexTable,
  renderCell: (raw: string) => string,
): string {
  const renderRow = (row: ParsedTableRow, tag: "th" | "td"): string => {
    let colIdx = 0;
    const cellsHtml = row.cells
      .map((cell) => {
        const align = cell.align ?? table.alignments[colIdx] ?? "left";
        const attrs: string[] = [`style="text-align:${align}"`];
        if (cell.colSpan > 1) attrs.push(`colspan="${cell.colSpan}"`);
        if (cell.rowSpan > 1) attrs.push(`rowspan="${cell.rowSpan}"`);
        colIdx += cell.colSpan;
        return `<${tag} ${attrs.join(" ")}>${renderCell(cell.text)}</${tag}>`;
      })
      .join("");
    const cls = row.ruleBelow ? ' class="latex-table-rule-below"' : "";
    return `<tr${cls}>${cellsHtml}</tr>`;
  };

  const parts: string[] = [
    `<table class="latex-live-table${table.hasBooktabs ? " latex-live-table-booktabs" : ""}">`,
  ];

  if (table.headers.length > 0) {
    parts.push("<thead>");
    for (const row of table.headers) parts.push(renderRow(row, "th"));
    parts.push("</thead>");
  }

  if (table.rows.length > 0) {
    parts.push("<tbody>");
    for (const row of table.rows) parts.push(renderRow(row, "td"));
    parts.push("</tbody>");
  }

  parts.push("</table>");
  return parts.join("");
}
