import htmlToPdfmake from "html-to-pdfmake";
import { loadDefaultThaiParser } from "budoux";
import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import {
  Sarabun_Regular_B64,
  Sarabun_Bold_B64,
  NotoSansThai_Regular_B64,
  NotoSansThai_Bold_B64,
  NotoSerifThai_Regular_B64,
  NotoSerifThai_Bold_B64,
  NotoEmoji_Regular_B64,
} from "./fonts.data";
import {
  PDF_THEME_OPTIONS,
  DEFAULT_PDF_THEME,
  PDF_FONT_OPTIONS,
  DEFAULT_PDF_CUSTOM_SETTINGS,
  type PdfThemeId,
  type PdfCustomSettings,
  type PdfFontFamily,
} from "./pdfThemes";
import {
  getThemeStylesWithCustom,
  getThemeStyles,
  TABLE_PADDING,
  type ThemeStyles,
} from "./pdfThemeStyles";
import type { PdfTableStyle } from "./pdfThemes";

export {
  PDF_THEME_OPTIONS,
  DEFAULT_PDF_THEME,
  PDF_FONT_OPTIONS,
  DEFAULT_PDF_CUSTOM_SETTINGS,
  getThemeStyles,
  getThemeStylesWithCustom,
};
export type { PdfThemeId, PdfCustomSettings, PdfFontFamily, ThemeStyles };

// ─── Setup pdfmake with Thai-capable fonts ────────────────────────────────────

// Add default Roboto fonts from pdfmake's vfs_fonts.js
// pdfFonts is the VFS object directly (keys are font filenames)
pdfMake.addVirtualFileSystem(pdfFonts);

// Add our embedded Thai fonts and a monochrome emoji fallback.
pdfMake.addVirtualFileSystem({
  "Sarabun-Regular.ttf": Sarabun_Regular_B64,
  "Sarabun-Bold.ttf": Sarabun_Bold_B64,
  "NotoSansThai-Regular.ttf": NotoSansThai_Regular_B64,
  "NotoSansThai-Bold.ttf": NotoSansThai_Bold_B64,
  "NotoSerifThai-Regular.ttf": NotoSerifThai_Regular_B64,
  "NotoSerifThai-Bold.ttf": NotoSerifThai_Bold_B64,
  "NotoEmoji-Regular.ttf": NotoEmoji_Regular_B64,
});

/** Map a font-family id to pdfmake font keys. */
function fontKeys(family: PdfFontFamily): { normal: string; bold: string } {
  switch (family) {
    case "NotoSansThai":
      return { normal: "NotoSansThai-Regular.ttf", bold: "NotoSansThai-Bold.ttf" };
    case "NotoSerifThai":
      return { normal: "NotoSerifThai-Regular.ttf", bold: "NotoSerifThai-Bold.ttf" };
    case "Sarabun":
    default:
      return { normal: "Sarabun-Regular.ttf", bold: "Sarabun-Bold.ttf" };
  }
}

function buildFont(family: PdfFontFamily) {
  const { normal, bold } = fontKeys(family);
  return {
    normal,
    bold,
    italics: normal,
    bolditalics: bold,
  };
}

pdfMake.fonts = {
  Sarabun: buildFont("Sarabun"),
  NotoSansThai: buildFont("NotoSansThai"),
  NotoSerifThai: buildFont("NotoSerifThai"),
  NotoEmoji: {
    normal: "NotoEmoji-Regular.ttf",
    bold: "NotoEmoji-Regular.ttf",
    italics: "NotoEmoji-Regular.ttf",
    bolditalics: "NotoEmoji-Regular.ttf",
  },
};

export interface PdfExportOptions {
  title?: string;
  pageNumbers?: boolean;
  theme?: PdfThemeId;
  /** User-editable overrides applied on top of the preset theme. */
  custom?: PdfCustomSettings;
}

// ─── Emoji rendering ──────────────────────────────────────────────────────────

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;

/** Split a string into grapheme clusters so ZWJ emoji sequences stay together. */
function segmentGraphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(
      new (Intl as any).Segmenter("en", { granularity: "grapheme" }).segment(text),
    ).map((segment: any) => segment.segment);
  }
  // Fallback for test environments without Intl.Segmenter: keep consecutive
  // Extended_Pictographic codepoints together.
  return text.split(/(\p{Extended_Pictographic}+)/gu).filter(Boolean);
}

function isEmoji(segment: string): boolean {
  return EMOJI_REGEX.test(segment);
}

const INHERITED_TEXT_PROPS = [
  "bold",
  "italics",
  "fontSize",
  "color",
  "decoration",
  "decorationStyle",
  "decorationColor",
  "lineHeight",
];

function styleWithoutText(style: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = {};
  for (const key of INHERITED_TEXT_PROPS) {
    if (key in style) copy[key] = style[key];
  }
  return copy;
}

/** Replace emoji characters with NotoEmoji font segments. */
function splitText(text: string): string | any[] {
  const segments = segmentGraphemes(text);
  if (!segments.some(isEmoji)) return text;
  return segments.map((segment) =>
    isEmoji(segment) ? { text: segment, font: "NotoEmoji" } : segment,
  );
}

function splitStyledText(node: Record<string, unknown>): string | any[] {
  const text = node.text as string;
  const segments = segmentGraphemes(text);
  if (!segments.some(isEmoji)) return text;
  const inherited = styleWithoutText(node);
  return segments.map((segment) =>
    isEmoji(segment)
      ? { text: segment, font: "NotoEmoji", ...inherited }
      : { text: segment, ...inherited },
  );
}

/** Recursively switch emoji glyphs to the embedded emoji font. */
function processEmoji(node: unknown): unknown {
  if (typeof node === "string") return splitText(node);
  if (Array.isArray(node)) return node.map(processEmoji);
  if (!node || typeof node !== "object") return node;

  const obj = node as Record<string, unknown>;

  if (typeof obj.text === "string") {
    return { ...obj, text: splitStyledText(obj) };
  }
  if (Array.isArray(obj.text)) {
    return { ...obj, text: obj.text.map(processEmoji) };
  }
  if (Array.isArray(obj.stack)) {
    return { ...obj, stack: obj.stack.map(processEmoji) };
  }
  if (Array.isArray(obj.columns)) {
    return { ...obj, columns: obj.columns.map(processEmoji) };
  }
  if (Array.isArray(obj.ul)) {
    return { ...obj, ul: obj.ul.map(processEmoji) };
  }
  if (Array.isArray(obj.ol)) {
    return { ...obj, ol: obj.ol.map(processEmoji) };
  }
  if (obj.table && Array.isArray((obj.table as Record<string, unknown>).body)) {
    const table = obj.table as Record<string, unknown>;
    return {
      ...obj,
      table: {
        ...table,
        body: (table.body as unknown[][]).map((row) =>
          row.map((cell) => processEmoji(cell)),
        ),
      },
    };
  }
  return obj;
}

// ─── Thai line-break post-processing ──────────────────────────────────────────

const ZWSP = "\u200B";

/**
 * pdfmake's text renderer can show U+200B ZERO WIDTH SPACE as a small box when
 * the active font lacks a glyph for it. BudouX still needs ZWSP as a break
 * opportunity while we are working with HTML, so we strip it here and split the
 * string into a pdfmake text array. pdfmake can line-break between adjacent
 * inline text fragments, giving us Thai word wrapping without the rectangle.
 */
function splitThaiText(node: unknown): unknown {
  if (typeof node === "string") {
    if (!node.includes(ZWSP)) return node;
    const chunks = node.split(ZWSP).filter((chunk) => chunk.length > 0);
    if (chunks.length === 0) return "";
    if (chunks.length === 1) return chunks[0];
    return { text: chunks };
  }

  if (Array.isArray(node)) return node.map(splitThaiText);
  if (!node || typeof node !== "object") return node;

  const obj = node as Record<string, unknown>;

  if (typeof obj.text === "string") {
    if (!obj.text.includes(ZWSP)) return obj;
    const chunks = obj.text.split(ZWSP).filter((chunk) => chunk.length > 0);
    if (chunks.length === 0) return { ...obj, text: "" };
    if (chunks.length === 1) return { ...obj, text: chunks[0] };
    return { ...obj, text: chunks };
  }

  if (Array.isArray(obj.text)) {
    return { ...obj, text: obj.text.map(splitThaiText) };
  }
  if (Array.isArray(obj.stack)) {
    return { ...obj, stack: obj.stack.map(splitThaiText) };
  }
  if (Array.isArray(obj.columns)) {
    return { ...obj, columns: obj.columns.map(splitThaiText) };
  }
  if (Array.isArray(obj.ul)) {
    return { ...obj, ul: obj.ul.map(splitThaiText) };
  }
  if (Array.isArray(obj.ol)) {
    return { ...obj, ol: obj.ol.map(splitThaiText) };
  }
  if (obj.table && Array.isArray((obj.table as Record<string, unknown>).body)) {
    const table = obj.table as Record<string, unknown>;
    return {
      ...obj,
      table: {
        ...table,
        body: (table.body as unknown[][]).map((row) => row.map(splitThaiText)),
      },
    };
  }
  return obj;
}

// ─── Table layout ─────────────────────────────────────────────────────────────

/** Mix a hex colour towards white by the given ratio (0..1) to make a shade. */
function mixWhite(hex: string, ratio: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#f7f7f7";
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  const blend = (c: number) => Math.round(c + (255 - c) * ratio);
  return `#${[blend(r), blend(g), blend(b)]
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * Build the pdfmake table layout object for a theme. Border colour, weight and
 * the grid style (bordered / grid / striped / minimal / plain) are all derived
 * from the theme so tables match the rest of the document.
 */
function buildTableLayout(theme: ThemeStyles) {
  const weight = theme.tableBorderWeight;
  const color = theme.tableBorder;
  const style: PdfTableStyle = theme.tableStyle;
  const thFill =
    (theme.styles.th as Record<string, unknown> | undefined)?.fillColor ??
    null;

  const showVertical = style === "bordered" || style === "grid" || style === "striped";
  // A heavier emphasis weight for "grid" style.
  const lineWeight = style === "grid" ? Math.max(weight, 0.5) : weight;
  const zebraFill =
    style === "striped" ? mixWhite(String(thFill ?? "#f0f0f0"), 0.35) : null;

  return {
    hLineWidth: () =>
      style === "plain" ? 0 : lineWeight,
    vLineWidth: () => (showVertical ? lineWeight : 0),
    hLineColor: () => color,
    vLineColor: () => color,
    fillColor: (rowIndex: number) => {
      if (zebraFill && rowIndex > 0 && rowIndex % 2 === 1) return zebraFill;
      return null;
    },
    paddingLeft: () => TABLE_PADDING,
    paddingRight: () => TABLE_PADDING,
    paddingTop: () => TABLE_PADDING,
    paddingBottom: () => TABLE_PADDING,
  };
}

/**
 * pdfmake reads the table layout from each table node's own `layout` property
 * (the top-level docDefinition `layout` is ignored for tables). Walk the content
 * tree and attach the theme layout to every real table, leaving synthetic tables
 * created by `wrapBlockElements` (which already carry a custom layout) untouched.
 */
function applyTableLayout(node: unknown, layout: unknown): unknown {
  if (Array.isArray(node)) return node.map((n) => applyTableLayout(n, layout));
  if (!node || typeof node !== "object") return node;

  const obj = { ...(node as Record<string, unknown>) };

  if (obj.table && Array.isArray((obj.table as Record<string, unknown>).body)) {
    const table = obj.table as Record<string, unknown>;
    const nextTable = {
      ...table,
      body: (table.body as unknown[][]).map((row) =>
        row.map((cell) => applyTableLayout(cell, layout)),
      ),
    };
    if (!obj.layout) {
      return { ...obj, table: nextTable, layout };
    }
    return { ...obj, table: nextTable };
  }

  if (Array.isArray(obj.text)) {
    return { ...obj, text: obj.text.map((n) => applyTableLayout(n, layout)) };
  }
  if (Array.isArray(obj.stack)) {
    return { ...obj, stack: obj.stack.map((n) => applyTableLayout(n, layout)) };
  }
  if (Array.isArray(obj.columns)) {
    return { ...obj, columns: obj.columns.map((n) => applyTableLayout(n, layout)) };
  }
  if (Array.isArray(obj.ul)) {
    return { ...obj, ul: obj.ul.map((n) => applyTableLayout(n, layout)) };
  }
  if (Array.isArray(obj.ol)) {
    return { ...obj, ol: obj.ol.map((n) => applyTableLayout(n, layout)) };
  }

  return obj;
}

// ─── Expand tables to full width ───────────────────────────────────────────────
function expandTablesToFullWidth(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(expandTablesToFullWidth);
  if (!node || typeof node !== "object") return node;

  const obj = node as Record<string, unknown>;

  if (obj.table && Array.isArray((obj.table as Record<string, unknown>).body)) {
    const table = obj.table as Record<string, unknown>;
    const rows = table.body as unknown[][];
    const columnCount =
      rows.length > 0 && Array.isArray(rows[0]) ? rows[0].length : 0;
    return {
      ...obj,
      table: {
        ...table,
        widths: Array(columnCount).fill("*"),
      },
    };
  }

  if (Array.isArray(obj.text)) {
    return { ...obj, text: obj.text.map(expandTablesToFullWidth) };
  }
  if (Array.isArray(obj.stack)) {
    return { ...obj, stack: obj.stack.map(expandTablesToFullWidth) };
  }
  if (Array.isArray(obj.columns)) {
    return { ...obj, columns: obj.columns.map(expandTablesToFullWidth) };
  }
  if (Array.isArray(obj.ul)) {
    return { ...obj, ul: obj.ul.map(expandTablesToFullWidth) };
  }
  if (Array.isArray(obj.ol)) {
    return { ...obj, ol: obj.ol.map(expandTablesToFullWidth) };
  }

  return obj;
}

// ─── Block element styling ────────────────────────────────────────────────────

/**
 * pdfmake renders `<pre>` and `<blockquote>` as plain text/stack nodes, so
 * properties such as `fillColor` and `padding` are ignored. This wraps them in
 * single-cell tables (which pdfmake paints correctly) while preserving their
 * text content and theme colors.
 */
function wrapBlockElements(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(wrapBlockElements);
  if (!node || typeof node !== "object") return node;

  const obj = node as Record<string, unknown>;

  // <pre> block code
  if (
    obj.nodeName === "PRE" &&
    (typeof obj.text === "string" || Array.isArray(obj.text))
  ) {
    const {
      text,
      fillColor,
      margin,
      padding,
      nodeName: _nodeName,
      ...rest
    } = obj;
    const pad = Array.isArray(padding) ? (padding as number[]) : [5, 5, 5, 5];
    return {
      table: {
        body: [[{ text, fillColor, ...rest }]],
        widths: ["*"],
      },
      margin: margin ?? [0, 4, 0, 4],
      layout: {
        paddingLeft: () => pad[0] ?? 5,
        paddingRight: () => pad[1] ?? 5,
        paddingTop: () => pad[2] ?? 5,
        paddingBottom: () => pad[3] ?? 5,
        hLineWidth: () => 0,
        vLineWidth: () => 0,
      },
    };
  }

  // <blockquote>
  if (obj.nodeName === "BLOCKQUOTE" && Array.isArray(obj.stack)) {
    const stack = (obj.stack as unknown[]).map(wrapBlockElements);
    const first = stack[0] as Record<string, unknown> | undefined;
    const fillColor = first?.fillColor;
    const padding = first?.padding;
    const margin = first?.margin ?? [0, 4, 0, 4];
    const italics = first?.italics;
    const color = first?.color;

    const cleanedStack = stack.map((child) => {
      if (!child || typeof child !== "object") return child;
      const c = { ...(child as Record<string, unknown>) };
      delete c.fillColor;
      delete c.padding;
      if (italics !== undefined && c.italics === undefined) c.italics = italics;
      if (color !== undefined && c.color === undefined) c.color = color;
      return c;
    });

    const pad = Array.isArray(padding) ? (padding as number[]) : [8, 8, 8, 12];
    return {
      table: {
        body: [[{ stack: cleanedStack, fillColor }]],
        widths: ["*"],
      },
      margin,
      layout: {
        paddingLeft: () => pad[0] ?? 8,
        paddingRight: () => pad[1] ?? 8,
        paddingTop: () => pad[2] ?? 8,
        paddingBottom: () => pad[3] ?? 8,
        hLineWidth: () => 0,
        vLineWidth: (i: number) => (i === 0 ? 1 : 0),
        vLineColor: () => (color as string) ?? "#999999",
      },
    };
  }

  if (Array.isArray(obj.text)) {
    const wrapped = obj.text.map(wrapBlockElements);
    // html-to-pdfmake sometimes wraps a <pre> block in a <span> with a
    // single-item text array. pdfmake ignores table nodes inside a text array,
    // so lift the table out of the wrapper.
    if (
      wrapped.length === 1 &&
      wrapped[0] &&
      typeof wrapped[0] === "object" &&
      (wrapped[0] as Record<string, unknown>).table
    ) {
      return wrapped[0];
    }
    return { ...obj, text: wrapped };
  }
  if (Array.isArray(obj.stack)) {
    return { ...obj, stack: obj.stack.map(wrapBlockElements) };
  }
  if (Array.isArray(obj.columns)) {
    return { ...obj, columns: obj.columns.map(wrapBlockElements) };
  }
  if (Array.isArray(obj.ul)) {
    return { ...obj, ul: obj.ul.map(wrapBlockElements) };
  }
  if (Array.isArray(obj.ol)) {
    return { ...obj, ol: obj.ol.map(wrapBlockElements) };
  }
  if (obj.table && Array.isArray((obj.table as Record<string, unknown>).body)) {
    const table = obj.table as Record<string, unknown>;
    return {
      ...obj,
      table: {
        ...table,
        body: (table.body as unknown[][]).map((row) =>
          row.map(wrapBlockElements),
        ),
      },
    };
  }

  return obj;
}

// ─── Task-list / checkbox rendering ───────────────────────────────────────────

const TASK_SENTINEL = (i: number) => `%%CAPYEDIT_TASKLIST_${i}%%`;

/** Draw a checkbox as vector graphics. Returns a pdfmake `canvas` array. */
function checkboxCanvas(checked: boolean): any[] {
  const size = 9.5;
  const color = checked ? "#2383e2" : "#b3b3b3";
  const vectors: any[] = [
    {
      type: "rect",
      x: 0.5,
      y: 0.5,
      w: size,
      h: size,
      lineWidth: 1,
      lineColor: color,
    },
  ];
  if (checked) {
    vectors.push({
      type: "polyline",
      points: [
        { x: 2.4, y: 5.1 },
        { x: 4.3, y: 7.2 },
        { x: 8.1, y: 2.6 },
      ],
      lineWidth: 1.7,
      lineColor: color,
      lineCap: "round",
      lineJoin: "round",
    });
  }
  return vectors;
}

/** Convert an HTML fragment to a pdfmake content array. */
function convertHtml(html: string, themeStyles: Record<string, unknown>): any[] {
  const converted = htmlToPdfmake(html, {
    window,
    defaultStyles: themeStyles,
  });
  return Array.isArray(converted) ? converted : [converted];
}

/**
 * Walk a node list in document order, building a pdfmake content stack.
 * Nested task lists become checkbox rows (recursed), the checkbox <label>
 * is dropped, and the content <div> is dived into so nested task lists are
 * rendered as checkboxes instead of plain bullet lists.
 */
function processChildren(
  childNodes: ArrayLike<ChildNode>,
  stack: any[],
  themeStyles: Record<string, unknown>,
): void {
  for (const child of Array.from(childNodes)) {
    if (child.nodeType === 1) {
      const el = child as Element;
      if (el.tagName === "UL" && el.getAttribute("data-type") === "taskList") {
        stack.push(...buildTaskList(el, themeStyles));
      } else if (el.tagName === "DIV") {
        processChildren(el.childNodes, stack, themeStyles);
      } else if (el.tagName === "LABEL") {
        // The checkbox control itself — drawn separately, skip here.
      } else {
        stack.push(...convertHtml((el as HTMLElement).outerHTML, themeStyles));
      }
    } else if (child.nodeType === 3) {
      const t = child.textContent;
      if (t && t.trim()) stack.push({ text: t.trim() });
    }
  }
}

/** Build pdfmake content for a (possibly nested) task list <ul>. */
function buildTaskList(ulNode: Element, themeStyles: Record<string, unknown>): any[] {
  const rows: any[] = [];
  for (const li of Array.from(ulNode.children)) {
    if (li.tagName !== "LI") continue;
    const checked = li.getAttribute("data-checked") === "true";

    const contentStack: any[] = [];
    processChildren(li.childNodes, contentStack, themeStyles);
    if (contentStack.length === 0) contentStack.push({ text: "" });

    rows.push({
      columns: [
        {
          canvas: checkboxCanvas(checked),
          width: 13,
          margin: [0, 7.5, 0, 0],
        },
        {
          stack: contentStack,
          ...(checked ? { color: "#9ca3af", decoration: "lineThrough" } : {}),
        },
      ],
      columnGap: 6,
      margin: [0, 0, 0, 3],
    });
  }
  return rows;
}

function nodeHasMarker(node: any, marker: string): boolean {
  if (!node || typeof node !== "object") return false;
  const text = node.text;
  if (typeof text === "string") return text.includes(marker);
  if (Array.isArray(text)) {
    return text.some(
      (t) =>
        (typeof t === "string" && t.includes(marker)) ||
        (t && typeof t.text === "string" && t.text.includes(marker)),
    );
  }
  return false;
}

/** Recursively splice a placeholder node (and its wrapper) with replacement content. */
function splicePlaceholder(
  arr: any[],
  marker: string,
  replacement: any[],
): boolean {
  for (let i = 0; i < arr.length; i++) {
    const node = arr[i];
    if (nodeHasMarker(node, marker)) {
      arr.splice(i, 1, ...replacement);
      return true;
    }
    if (node && typeof node === "object") {
      if (Array.isArray(node.stack) && splicePlaceholder(node.stack, marker, replacement))
        return true;
      if (Array.isArray(node.text) && nodeHasMarker(node, marker)) {
        arr.splice(i, 1, ...replacement);
        return true;
      }
      if (Array.isArray(node.ul) && splicePlaceholder(node.ul, marker, replacement))
        return true;
      if (Array.isArray(node.ol) && splicePlaceholder(node.ol, marker, replacement))
        return true;
      if (Array.isArray(node.columns) && splicePlaceholder(node.columns, marker, replacement))
        return true;
      if (node.table && Array.isArray(node.table.body)) {
        for (const row of node.table.body) {
          if (Array.isArray(row)) {
            for (const cell of row) {
              if (Array.isArray(cell) && splicePlaceholder(cell, marker, replacement))
                return true;
              if (cell && Array.isArray(cell.stack) && splicePlaceholder(cell.stack, marker, replacement))
                return true;
            }
          }
        }
      }
    }
  }
  return false;
}

/** Extract task lists from the DOM, replacing them with sentinel placeholders. */
function extractTaskLists(
  doc: Document,
): { ul: Element; marker: string }[] {
  const all = Array.from(doc.querySelectorAll('ul[data-type="taskList"]'));
  const topLevel = all.filter(
    (ul) => !ul.parentElement!.closest('ul[data-type="taskList"]'),
  );
  return topLevel.map((ul, i) => {
    const marker = TASK_SENTINEL(i);
    const placeholder = doc.createElement("p");
    placeholder.textContent = marker;
    ul.replaceWith(placeholder);
    return { ul, marker };
  });
}

/**
 * Unwrap `<code>` tags inside `<pre>` so code blocks are styled only by the
 * `pre` style. Without this, the inline `code` background is applied inside
 * the block and produces a messy nested rectangle.
 */
function unwrapCodeBlocks(doc: Document): void {
  for (const code of Array.from(doc.querySelectorAll("pre code"))) {
    const fragment = doc.createDocumentFragment();
    while (code.firstChild) {
      fragment.appendChild(code.firstChild);
    }
    code.replaceWith(fragment);
  }
}

// ─── Thai word segmentation ───────────────────────────────────────────────────

const thaiParser = loadDefaultThaiParser();
const THAI_CHAR_REGEX = /[\u0E00-\u0E7F]/;

function containsThai(text: string): boolean {
  return THAI_CHAR_REGEX.test(text);
}

/**
 * Walks the DOM tree and inserts zero-width spaces at semantic boundaries
 * in Thai text nodes. BudouX's HTML mode uses browser APIs such as
 * getComputedStyle that are unavailable in some environments, so we use the
 * parser's low-level `parse` API on each text node instead.
 */
function applyThaiLineBreaks(doc: Document): void {
  if (!doc.body) return;

  const skipTags = new Set(["PRE", "CODE"]);
  const textNodes: Text[] = [];

  const collect = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      textNodes.push(node as Text);
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      if (skipTags.has(el.tagName)) return;
      for (const child of Array.from(el.childNodes)) {
        collect(child);
      }
    }
  };

  for (const child of Array.from(doc.body.childNodes)) {
    collect(child);
  }

  for (const node of textNodes) {
    const text = node.nodeValue || "";
    if (!containsThai(text)) continue;
    const chunks = thaiParser.parse(text);
    if (chunks.length <= 1) continue;
    node.nodeValue = chunks.join("\u200B");
  }
}

/**
 * Extract `<pre>` code blocks so BudouX does not insert zero-width spaces
 * inside source code. The blocks are replaced with sentinel spans and
 * restored after translation.
 */
function extractCodeBlocks(
  doc: Document,
): { pre: Element; marker: string }[] {
  const all = Array.from(doc.querySelectorAll("pre"));
  return all.map((pre, i) => {
    const marker = `%%CAPYEDIT_CODEBLOCK_${i}%%`;
    const placeholder = doc.createElement("span");
    placeholder.textContent = marker;
    pre.replaceWith(placeholder);
    return { pre, marker };
  });
}

function restoreCodeBlocks(html: string, codeBlocks: { pre: Element; marker: string }[]): string {
  let result = html;
  for (const { pre, marker } of codeBlocks) {
    result = result.replace(marker, pre.outerHTML);
  }
  return result;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Export HTML content to a clean, text-based A4 PDF.
 * Uses pdfmake + html-to-pdfmake for reliable layout and Thai font support.
 */
export async function exportToPdf(
  html: string,
  options: PdfExportOptions = {},
): Promise<Blob> {
  const themeId = options.theme || DEFAULT_PDF_THEME;
  const theme = getThemeStylesWithCustom(themeId, options.custom);

  // Pre-process task lists so checkboxes can be drawn as vector graphics.
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  unwrapCodeBlocks(doc);

  // Apply Thai phrase-based line breaks via BudouX. Code blocks are excluded
  // because zero-width spaces would alter source code layout.
  applyThaiLineBreaks(doc);

  const taskLists = extractTaskLists(doc);
  const codeBlocks = extractCodeBlocks(doc);
  let processedHtml = doc.body ? doc.body.innerHTML : html;
  processedHtml = restoreCodeBlocks(processedHtml, codeBlocks);

  const converted = htmlToPdfmake(processedHtml, {
    window,
    defaultStyles: theme.styles,
  }) as any[];

  const contentWrapped = converted.map(wrapBlockElements);

  for (const { ul, marker } of taskLists) {
    const built = buildTaskList(ul, theme.styles);
    splicePlaceholder(contentWrapped, marker, built);
  }

  const contentWithEmoji = contentWrapped.map(processEmoji);
  const contentThaiSplit = contentWithEmoji.map(splitThaiText);
  const contentWithTables = contentThaiSplit.map(expandTablesToFullWidth);

  const tableLayout = buildTableLayout(theme);
  const contentWithLayout = contentWithTables.map((node) =>
    applyTableLayout(node, tableLayout),
  );

  const docDefinition: any = {
    pageSize: "A4",
    pageMargins: theme.pageMargins,
    defaultStyle: theme.defaultStyle,
    styles: theme.styles,
    content: contentWithLayout,
  };

  if (options.title) {
    docDefinition.info = { title: options.title };
  }

  if (options.pageNumbers !== false) {
    docDefinition.footer = (currentPage: number, pageCount: number) => {
      if (pageCount <= 1) return null;
      return {
        text: `${currentPage}`,
        alignment: "center",
        fontSize: 8,
        color: theme.footerColor,
        margin: [0, 20, 0, 0],
        font: theme.defaultStyle.font,
      };
    };
  }

  const pdfDocGenerator = pdfMake.createPdf(docDefinition);
  return await pdfDocGenerator.getBlob();
}
