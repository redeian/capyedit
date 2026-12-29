import {
  cleanLatexDisplayText,
  readBracedArg,
  stripLatexComment,
} from "./latex";

export interface BibEntry {
  key: string;
  entryType: string;
  title?: string;
  author?: string;
  shortAuthor?: string;
  year?: string;
  venue?: string;
  raw?: string;
}

export interface FormattedCitation {
  label: string;
  tooltip: string;
  resolved: boolean;
  missingKeys: string[];
  numbers: number[];
}

export interface CitationIndex {
  numberByKey: Map<string, number>;
  orderedKeys: string[];
  entries: ReadonlyMap<string, BibEntry>;
  formatCite: (cmd: string, rawKeys: string) => FormattedCitation;
}

const CITE_SCAN_RE =
  /\\(cite|citep|citet|citeauthor|citeyear|citealt|citealp|parencite|textcite|autocite)\*?(?:\s*\[[^\]]*\])*\s*/g;

const BIB_FILE_RE = /\\bibliography\s*\{([^}]+)\}/g;
const ADD_BIB_RES_RE = /\\addbibresource(?:\[[^\]]*\])?\s*\{([^}]+)\}/g;

/**
 * Format a BibTeX `author` string into a short citation label:
 * - "Smith, John" -> "Smith"
 * - "Smith, John and Doe, Jane" -> "Smith & Doe"
 * - "Smith, John and Doe, Jane and Lee, Kai" -> "Smith et al."
 */
export function formatShortAuthor(rawAuthor: string | undefined): string | undefined {
  if (!rawAuthor) return undefined;
  const cleaned = cleanLatexDisplayText(rawAuthor);
  if (!cleaned) return undefined;

  const authors = cleaned
    .split(/\s+and\s+/i)
    .map((a) => a.trim())
    .filter(Boolean);
  if (authors.length === 0) return undefined;

  const surname = (full: string) => {
    if (full.includes(",")) return full.split(",")[0].trim();
    const parts = full.split(/\s+/).filter(Boolean);
    return parts[parts.length - 1] ?? full;
  };

  if (authors.length === 1) return surname(authors[0]);
  if (authors.length === 2) return `${surname(authors[0])} & ${surname(authors[1])}`;
  return `${surname(authors[0])} et al.`;
}

function readBibFieldValue(
  text: string,
  startIdx: number,
): { value: string; endIndex: number } | null {
  let i = startIdx;
  while (i < text.length && /\s/.test(text[i])) i += 1;
  if (i >= text.length) return null;

  if (text[i] === "{") {
    const braced = readBracedArg(text, i);
    if (!braced) return null;
    return { value: braced.content, endIndex: braced.endIndex };
  }

  if (text[i] === '"') {
    let j = i + 1;
    let depth = 0;
    while (j < text.length) {
      if (text[j] === "\\") {
        j += 2;
        continue;
      }
      if (text[j] === "{") depth += 1;
      else if (text[j] === "}") depth = Math.max(0, depth - 1);
      else if (text[j] === '"' && depth === 0) {
        return { value: text.slice(i + 1, j), endIndex: j + 1 };
      }
      j += 1;
    }
    return null;
  }

  // Bare token (e.g. year = 2024 or month = jan)
  let j = i;
  while (j < text.length && text[j] !== "," && text[j] !== "}" && text[j] !== "\n") {
    j += 1;
  }
  return { value: text.slice(i, j).trim(), endIndex: j };
}

/**
 * Parse a `.bib` file into a map keyed by citation key.
 * Handles nested braces, multi-line fields, and trailing commas.
 */
export function parseBibtex(bibText: string): Map<string, BibEntry> {
  const entries = new Map<string, BibEntry>();
  if (!bibText || !bibText.trim()) return entries;

  const entryHeaderRe = /@([A-Za-z]+)\s*([{(])/g;
  let match: RegExpExecArray | null;

  while ((match = entryHeaderRe.exec(bibText)) !== null) {
    const entryType = match[1].toLowerCase();
    if (entryType === "comment" || entryType === "preamble" || entryType === "string") {
      continue;
    }

    const openIdx = match.index + match[0].length - 1;
    const isBrace = bibText[openIdx] === "{";
    const closeChar = isBrace ? "}" : ")";

    // Find matching closing delimiter
    let depth = 0;
    let endIdx = -1;
    for (let i = openIdx; i < bibText.length; i += 1) {
      const ch = bibText[i];
      if (ch === "\\") {
        i += 1;
        continue;
      }
      if (ch === (isBrace ? "{" : "(")) depth += 1;
      else if (ch === closeChar) {
        depth -= 1;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx === -1) continue;

    const body = bibText.slice(openIdx + 1, endIdx);
    const commaIdx = body.indexOf(",");
    if (commaIdx === -1) continue;

    const key = body.slice(0, commaIdx).trim();
    if (!key) continue;

    const fields: Record<string, string> = {};
    let cursor = commaIdx + 1;
    while (cursor < body.length) {
      while (cursor < body.length && /[\s,]/.test(body[cursor])) cursor += 1;
      if (cursor >= body.length) break;

      const nameMatch = /^([A-Za-z0-9_-]+)\s*=\s*/.exec(body.slice(cursor));
      if (!nameMatch) {
        // Skip malformed segment to next comma
        const nextComma = body.indexOf(",", cursor);
        if (nextComma === -1) break;
        cursor = nextComma + 1;
        continue;
      }

      const fieldName = nameMatch[1].toLowerCase();
      cursor += nameMatch[0].length;
      const parsedVal = readBibFieldValue(body, cursor);
      if (!parsedVal) break;

      fields[fieldName] = cleanLatexDisplayText(parsedVal.value);
      cursor = parsedVal.endIndex;
    }

    const author = fields.author;
    entries.set(key, {
      key,
      entryType,
      title: fields.title,
      author,
      shortAuthor: formatShortAuthor(author),
      year: fields.year || fields.date?.match(/\d{4}/)?.[0],
      venue:
        fields.booktitle ||
        fields.journal ||
        fields.publisher ||
        fields.howpublished,
    });

    entryHeaderRe.lastIndex = endIdx + 1;
  }

  return entries;
}

/**
 * Parse inline `\bibitem[opt]{key} ...` entries inside `\begin{thebibliography}`.
 */
export function parseInlineBibitems(texSource: string): Map<string, BibEntry> {
  const entries = new Map<string, BibEntry>();
  if (!texSource) return entries;

  const uncommented = texSource
    .split(/\r?\n/)
    .map((l) => stripLatexComment(l))
    .join("\n");

  const startMatch = /\\begin\{thebibliography\}(?:\{[^{}]*\})?/.exec(uncommented);
  if (!startMatch) return entries;

  const bodyStart = startMatch.index + startMatch[0].length;
  const endIdx = uncommented.indexOf("\\end{thebibliography}", bodyStart);
  const body =
    endIdx === -1 ? uncommented.slice(bodyStart) : uncommented.slice(bodyStart, endIdx);

  const bibItemRe = /\\bibitem(?:\[[^\]]*\])?\s*/g;
  const hits: Array<{ key: string; textStart: number; cmdStart: number }> = [];
  let m: RegExpExecArray | null;

  while ((m = bibItemRe.exec(body)) !== null) {
    const arg = readBracedArg(body, m.index + m[0].length);
    if (!arg) continue;
    const key = arg.content.trim();
    if (!key) continue;
    hits.push({ key, textStart: arg.endIndex, cmdStart: m.index });
    bibItemRe.lastIndex = arg.endIndex;
  }

  for (let i = 0; i < hits.length; i += 1) {
    const hit = hits[i];
    const nextStart = i + 1 < hits.length ? hits[i + 1].cmdStart : body.length;
    const rawText = cleanLatexDisplayText(body.slice(hit.textStart, nextStart));
    const yearMatch = rawText.match(/\b(19|20)\d{2}\b/);
    entries.set(hit.key, {
      key: hit.key,
      entryType: "bibitem",
      year: yearMatch?.[0],
      raw: rawText,
    });
  }

  return entries;
}

/**
 * Extract deduplicated `.bib` filenames referenced by `\bibliography{}` and
 * `\addbibresource{}` outside comments.
 */
export function extractBibFilenames(texSource: string): string[] {
  if (!texSource) return [];
  const uncommented = texSource
    .split(/\r?\n/)
    .map((l) => stripLatexComment(l))
    .join("\n");

  const files: string[] = [];
  const seen = new Set<string>();

  const pushName = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const normalized = trimmed.toLowerCase().endsWith(".bib")
      ? trimmed
      : `${trimmed}.bib`;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      files.push(normalized);
    }
  };

  for (const m of uncommented.matchAll(BIB_FILE_RE)) {
    for (const part of m[1].split(",")) {
      pushName(part);
    }
  }
  for (const m of uncommented.matchAll(ADD_BIB_RES_RE)) {
    pushName(m[1]);
  }

  return files;
}

/**
 * Format a tooltip string for a single resolved bibliography entry.
 */
export function formatReferenceEntry(entry: BibEntry, index?: number): string {
  const prefix = index !== undefined ? `[${index}] ` : "";
  if (entry.raw) return `${prefix}${entry.raw}`;

  const parts: string[] = [];
  if (entry.author) parts.push(entry.author);
  if (entry.year) parts.push(`(${entry.year})`);
  const head = parts.join(" ");

  const tailParts: string[] = [];
  if (entry.title) tailParts.push(entry.title);
  if (entry.venue) tailParts.push(entry.venue);

  if (head && tailParts.length > 0) {
    return `${prefix}${head}. ${tailParts.join(". ")}.`;
  }
  return `${prefix}${head || tailParts.join(". ") || entry.key}`;
}

/**
 * Build a 1-based IEEE citation index from a LaTeX source document and a
 * bibliography entry map.
 */
export function buildCitationIndex(
  texSource: string,
  bibMap: ReadonlyMap<string, BibEntry>,
): CitationIndex {
  const numberByKey = new Map<string, number>();
  const orderedKeys: string[] = [];

  const uncommented = texSource
    .split(/\r?\n/)
    .map((l) => stripLatexComment(l))
    .join("\n");

  const beginIdx = uncommented.search(/\\begin\{document\}/);
  const bodyStart = beginIdx !== -1 ? beginIdx : 0;
  const endIdx = uncommented.search(/\\end\{document\}|\\begin\{thebibliography\}/);
  const body =
    endIdx > bodyStart
      ? uncommented.slice(bodyStart, endIdx)
      : uncommented.slice(bodyStart);

  for (const m of body.matchAll(CITE_SCAN_RE)) {
    const start = (m.index ?? 0) + m[0].length;
    const arg = readBracedArg(body, start);
    if (!arg) continue;
    for (const rawKey of arg.content.split(",")) {
      const key = rawKey.trim();
      if (!key) continue;
      if (!numberByKey.has(key)) {
        orderedKeys.push(key);
        numberByKey.set(key, orderedKeys.length);
      }
    }
  }

  const formatCite = (cmd: string, rawKeys: string): FormattedCitation => {
    const keys = rawKeys
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);
    if (keys.length === 0) {
      return {
        label: "[?]",
        tooltip: "Empty citation",
        resolved: false,
        missingKeys: [],
        numbers: [],
      };
    }

    const missingKeys: string[] = [];
    const numbers: number[] = [];
    const tooltipLines: string[] = [];
    const parts: string[] = [];

    for (const key of keys) {
      const entry = bibMap.get(key);
      const num = numberByKey.get(key);
      if (entry && num !== undefined) {
        numbers.push(num);
        parts.push(String(num));
        tooltipLines.push(formatReferenceEntry(entry, num));
      } else {
        missingKeys.push(key);
        parts.push(key);
        tooltipLines.push(`Unresolved citation: ${key}`);
      }
    }

    const resolved = missingKeys.length === 0;
    let label = `[${parts.join(", ")}]`;

    if (
      resolved &&
      keys.length === 1 &&
      (cmd === "citet" || cmd === "textcite")
    ) {
      const entry = bibMap.get(keys[0]);
      if (entry?.shortAuthor) {
        label = `${entry.shortAuthor} [${numbers[0]}]`;
      }
    }

    return {
      label,
      tooltip: tooltipLines.join("\n"),
      resolved,
      missingKeys,
      numbers,
    };
  };

  return {
    numberByKey,
    orderedKeys,
    entries: bibMap,
    formatCite,
  };
}
