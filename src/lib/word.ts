// Word (.docx) export for CapyEdit.
//
// Reuses the exact same theme system as the PDF export
// (getThemeStylesWithCustom → ThemeStyles) so a Word document looks like the
// PDF: same fonts, colours, sizes, margins and table styling. The active Thai
// font family is embedded into the .docx so it renders even on machines that
// don't have the font installed.

import {
  AlignmentType,
  BorderStyle,
  Document as WordDocument,
  ExternalHyperlink,
  Footer,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TableLayoutType,
  TextRun,
  UnderlineType,
  WidthType,
} from "docx";
import {
  Sarabun_Regular_B64,
  NotoSansThai_Regular_B64,
  NotoSerifThai_Regular_B64,
} from "./fonts.data";
import {
  getThemeStylesWithCustom,
  type ThemeStyles,
} from "./pdfThemeStyles";
import {
  DEFAULT_PDF_THEME,
  type PdfThemeId,
  type PdfCustomSettings,
} from "./pdfThemes";
import { renderMermaidToDataUrl } from "./mermaid";

export interface WordExportOptions {
  title?: string;
  pageNumbers?: boolean;
  theme?: PdfThemeId;
  /** User-editable overrides applied on top of the preset theme. */
  custom?: PdfCustomSettings;
}

// ─── Small helpers ───────────────────────────────────────────────────────────

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Normalise a hex colour to the 6-digit form Word expects (no leading #). */
function hexColor(color?: string): string | undefined {
  if (!color) return undefined;
  const c = color.trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(c) ? c : undefined;
}

const ptToTwips = (pt: number) => Math.round(pt * 20);
const ptToHalfPoints = (pt: number) => Math.round(pt * 2);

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

function fontDisplayName(family: string): string {
  switch (family) {
    case "NotoSansThai":
      return "Noto Sans Thai";
    case "NotoSerifThai":
      return "Noto Serif Thai";
    case "Sarabun":
    default:
      return "Sarabun";
  }
}

/** The embedded regular font for a family (bold is faux-bolded by Word). */
function fontData(family: string): { name: string; regular: Uint8Array } {
  switch (family) {
    case "NotoSansThai":
      return {
        name: "Noto Sans Thai",
        regular: base64ToUint8Array(NotoSansThai_Regular_B64),
      };
    case "NotoSerifThai":
      return {
        name: "Noto Serif Thai",
        regular: base64ToUint8Array(NotoSerifThai_Regular_B64),
      };
    case "Sarabun":
    default:
      return { name: "Sarabun", regular: base64ToUint8Array(Sarabun_Regular_B64) };
  }
}

// ─── Run formatting ──────────────────────────────────────────────────────────

/** Accumulated inline formatting while walking the HTML. */
interface RunFmt {
  font: string;
  size?: number;
  color?: string;
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  underline?: boolean;
  fill?: string;
  subScript?: boolean;
  superScript?: boolean;
}

function baseFmt(theme: ThemeStyles): RunFmt {
  return {
    font: fontDisplayName(theme.defaultStyle.font),
    size: theme.defaultStyle.fontSize,
    color: theme.defaultStyle.color,
  };
}

function toRunOptions(fmt: RunFmt): Record<string, unknown> {
  return {
    font: fmt.font,
    size: fmt.size ? ptToHalfPoints(fmt.size) : undefined,
    color: hexColor(fmt.color),
    bold: fmt.bold,
    italics: fmt.italics,
    strike: fmt.strike,
    underline: fmt.underline ? { type: UnderlineType.SINGLE } : undefined,
    subScript: fmt.subScript,
    superScript: fmt.superScript,
    shading: fmt.fill
      ? { fill: hexColor(fmt.fill), type: ShadingType.CLEAR }
      : undefined,
  };
}

function applyTag(
  fmt: RunFmt,
  tag: string,
  theme: ThemeStyles,
): RunFmt {
  const next = { ...fmt };
  const s = theme.styles as Record<string, any>;
  switch (tag) {
    case "strong":
    case "b":
      next.bold = true;
      break;
    case "em":
    case "i":
      next.italics = true;
      break;
    case "s":
    case "del":
      next.strike = true;
      break;
    case "u":
      next.underline = true;
      break;
    case "code": {
      const code = s.code;
      if (code?.fontSize) next.size = code.fontSize;
      if (code?.color) next.color = code.color;
      if (code?.background) next.fill = code.background;
      break;
    }
    case "mark":
      next.fill = "#ffff00";
      break;
    case "sub":
      next.subScript = true;
      break;
    case "sup":
      next.superScript = true;
      break;
  }
  return next;
}

type InlineChild = TextRun | ExternalHyperlink | ImageRun;

function buildRuns(node: Node, theme: ThemeStyles, fmt: RunFmt): InlineChild[] {
  const out: InlineChild[] = [];
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent || "";
      if (text) out.push(new TextRun({ text, ...toRunOptions(fmt) }));
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === "br") {
        out.push(new TextRun({ break: 1 }));
      } else if (tag === "img") {
        const img = buildImageRun(el);
        if (img) out.push(img);
      } else if (tag === "a") {
        const href = el.getAttribute("href") || "";
        const inner = buildRuns(el, theme, fmt);
        out.push(new ExternalHyperlink({ link: href, children: inner }));
      } else {
        out.push(...buildRuns(el, theme, applyTag(fmt, tag, theme)));
      }
    }
  }
  return out;
}

function buildRunsFromNodes(
  nodes: Node[],
  theme: ThemeStyles,
  fmt: RunFmt,
): InlineChild[] {
  const frag = document.createDocumentFragment();
  for (const n of nodes) frag.appendChild(n);
  return buildRuns(frag, theme, fmt);
}

// ─── Images ───────────────────────────────────────────────────────────────────

function parseDataUrl(
  src: string,
): { type: "png" | "jpg" | "gif" | "bmp"; data: Uint8Array } | null {
  const m = /^data:image\/(png|jpe?g|gif|bmp);base64,(.*)$/i.exec(src);
  if (!m) return null;
  const ext = m[1].toLowerCase();
  const type = ext === "jpeg" ? "jpg" : ext;
  return { type: type as "png" | "jpg" | "gif" | "bmp", data: base64ToUint8Array(m[2]) };
}

function buildImageRun(el: HTMLElement): ImageRun | null {
  const src = el.getAttribute("src") || "";
  if (!src.startsWith("data:")) return null;
  const parsed = parseDataUrl(src);
  if (!parsed) return null;

  const dataSize = el.getAttribute("data-size");
  const width =
    dataSize === "small" ? 200 : dataSize === "mid" ? 400 : dataSize === "large" ? 800 : 500;
  let height = width;
  const natural = naturalSizeCache.get(src);
  if (natural && natural.w > 0) {
    height = Math.round(width * (natural.h / natural.w));
  }

  return new ImageRun({
    type: parsed.type,
    data: parsed.data,
    transformation: { width, height },
  });
}

// Cache of natural image dimensions keyed by data URL, filled during the async
// pre-pass so the synchronous converter can size images proportionally.
const naturalSizeCache = new Map<string, { w: number; h: number }>();

function naturalSize(dataUrl: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Resolve blob: image URLs to data: URLs (so they can be embedded) and record
 * natural dimensions for every data: image. Also unwraps `<pre><code>` so code
 * blocks are styled only by the pre style (matching the PDF export), and
 * renders Mermaid diagram blocks to PNG images.
 */
async function preprocessImages(doc: Document): Promise<void> {
  for (const code of Array.from(doc.querySelectorAll("pre code"))) {
    const fragment = doc.createDocumentFragment();
    while (code.firstChild) fragment.appendChild(code.firstChild);
    code.replaceWith(fragment);
  }

  await renderMermaidDiagrams(doc);

  const imgs = Array.from(doc.querySelectorAll("img"));
  for (const img of imgs) {
    let src = img.getAttribute("src") || "";
    if (src.startsWith("blob:")) {
      try {
        const resp = await fetch(src);
        const blob = await resp.blob();
        src = await blobToDataUrl(blob);
        img.setAttribute("src", src);
      } catch {
        continue;
      }
    }
    if (src.startsWith("data:")) {
      const size = await naturalSize(src);
      if (size) naturalSizeCache.set(src, size);
    }
  }
}

/**
 * Render every Mermaid diagram block (`<div data-language="mermaid">`) to a
 * PNG data URL and replace it with an `<img>`. If rendering fails, fall back
 * to a code block so the diagram source is still preserved in the document.
 */
async function renderMermaidDiagrams(doc: Document): Promise<void> {
  const blocks = Array.from(
    doc.querySelectorAll('div[data-language="mermaid"]'),
  );
  for (const block of blocks) {
    const source = block.getAttribute("data-source") || "";
    const dataUrl = await renderMermaidToDataUrl(source, "light");
    if (dataUrl) {
      const img = doc.createElement("img");
      img.setAttribute("src", dataUrl);
      img.setAttribute("data-size", "full");
      block.replaceWith(img);
    } else {
      const pre = doc.createElement("pre");
      const code = doc.createElement("code");
      code.textContent = source;
      pre.appendChild(code);
      block.replaceWith(pre);
    }
  }
}

// ─── Block builders ───────────────────────────────────────────────────────────

function makeBodyParagraph(runs: InlineChild[], theme: ThemeStyles): Paragraph {
  const body = theme.styles.body as any;
  const margin = body?.margin as number[] | undefined;
  return new Paragraph({
    children: runs,
    spacing: {
      after: margin ? ptToTwips(margin[3] ?? 0) : 0,
      line: Math.round((theme.defaultStyle.lineHeight ?? 1.4) * 240),
      lineRule: "auto",
    },
  });
}

function makeHeading(
  el: HTMLElement,
  tag: string,
  theme: ThemeStyles,
): Paragraph {
  const level = parseInt(tag[1], 10);
  const style = theme.styles[tag] as any;
  const fmt: RunFmt = {
    ...baseFmt(theme),
    bold: true,
    size: style?.fontSize ?? theme.defaultStyle.fontSize,
    color: style?.color ?? theme.defaultStyle.color,
  };
  const runs = buildRuns(el, theme, fmt);
  const margin = style?.margin as number[] | undefined;
  return new Paragraph({
    heading: HeadingLevel[`HEADING_${level}` as keyof typeof HeadingLevel],
    children: runs,
    keepNext: true,
    spacing: {
      before: margin ? ptToTwips(margin[1] ?? 0) : 0,
      after: margin ? ptToTwips(margin[3] ?? 0) : 0,
      line: Math.round((theme.defaultStyle.lineHeight ?? 1.4) * 240),
      lineRule: "auto",
    },
  });
}

function splitLi(li: HTMLElement): { inline: Node[]; nested: HTMLElement[] } {
  const inline: Node[] = [];
  const nested: HTMLElement[] = [];
  for (const child of Array.from(li.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const tag = (child as HTMLElement).tagName.toLowerCase();
      if (tag === "ul" || tag === "ol") {
        nested.push(child as HTMLElement);
        continue;
      }
    }
    inline.push(child);
  }
  return { inline, nested };
}

function buildList(
  el: HTMLElement,
  theme: ThemeStyles,
  depth: number,
  base: RunFmt,
): Paragraph[] {
  const isTask = el.getAttribute("data-type") === "taskList";
  const isOrdered = el.tagName.toLowerCase() === "ol";
  const ref = isOrdered ? "numbers" : "bullets";
  const out: Paragraph[] = [];

  for (const li of Array.from(el.children)) {
    if (li.tagName.toLowerCase() !== "li") continue;
    const checked = li.getAttribute("data-checked") === "true";
    const { inline, nested } = splitLi(li as HTMLElement);
    const runs = buildRunsFromNodes(inline, theme, base);
    const children: InlineChild[] = [];
    if (isTask) {
      children.push(
        new TextRun({ text: checked ? "☑" : "☐", ...toRunOptions(base) }),
      );
    }
    children.push(...runs);
    out.push(
      new Paragraph({
        children,
        numbering: { reference: ref, level: depth },
        spacing: {
          after: 40,
          line: Math.round((theme.defaultStyle.lineHeight ?? 1.4) * 240),
          lineRule: "auto",
        },
      }),
    );
    for (const n of nested) {
      out.push(...buildList(n, theme, depth + 1, base));
    }
  }
  return out;
}

function makeCodeBlock(el: HTMLElement, theme: ThemeStyles): Paragraph {
  const pre = theme.styles.pre as any;
  const fmt: RunFmt = {
    ...baseFmt(theme),
    size: pre?.fontSize ?? theme.defaultStyle.fontSize,
    color: pre?.color ?? theme.defaultStyle.color,
    fill: pre?.fillColor,
  };
  const runs = buildRuns(el, theme, fmt);
  const margin = pre?.margin as number[] | undefined;
  const padding = pre?.padding as number[] | undefined;
  return new Paragraph({
    children: runs,
    shading: { fill: hexColor(pre?.fillColor), type: ShadingType.CLEAR },
    indent: padding
      ? { left: ptToTwips(padding[0] ?? 5), right: ptToTwips(padding[1] ?? 5) }
      : undefined,
    spacing: {
      before: margin ? ptToTwips(margin[1] ?? 0) : 0,
      after: margin ? ptToTwips(margin[3] ?? 0) : 0,
      line: Math.round((theme.defaultStyle.lineHeight ?? 1.4) * 240),
      lineRule: "auto",
    },
  });
}

function makeBlockquoteParagraph(
  runs: InlineChild[],
  bq: any,
  theme: ThemeStyles,
  margin: number[] | undefined,
  padding: number[] | undefined,
): Paragraph {
  return new Paragraph({
    children: runs,
    shading: { fill: hexColor(bq?.fillColor), type: ShadingType.CLEAR },
    border: {
      left: {
        style: BorderStyle.SINGLE,
        size: 12,
        color: hexColor(bq?.color ?? "#999999"),
      },
    },
    indent: padding ? { left: ptToTwips(padding[0] ?? 8) } : undefined,
    spacing: {
      before: margin ? ptToTwips(margin[1] ?? 0) : 0,
      after: margin ? ptToTwips(margin[3] ?? 0) : 0,
      line: Math.round((theme.defaultStyle.lineHeight ?? 1.4) * 240),
      lineRule: "auto",
    },
  });
}

function buildBlockquote(
  el: HTMLElement,
  theme: ThemeStyles,
): (Paragraph | Table)[] {
  const bq = theme.styles.blockquote as any;
  const base: RunFmt = {
    ...baseFmt(theme),
    italics: bq?.italics ?? false,
    color: bq?.color ?? theme.defaultStyle.color,
  };
  const margin = bq?.margin as number[] | undefined;
  const padding = bq?.padding as number[] | undefined;
  const out: (Paragraph | Table)[] = [];

  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = (child.textContent || "").trim();
      if (text) {
        out.push(
          makeBlockquoteParagraph(
            [new TextRun({ text, ...toRunOptions(base) })],
            bq,
            theme,
            margin,
            padding,
          ),
        );
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const c = child as HTMLElement;
      if (c.tagName.toLowerCase() === "p") {
        out.push(
          makeBlockquoteParagraph(buildRuns(c, theme, base), bq, theme, margin, padding),
        );
      } else {
        out.push(...buildBlocks(c, theme, base));
      }
    }
  }
  return out;
}

function makeTable(el: HTMLElement, theme: ThemeStyles): Table {
  const th = theme.styles.th as any;
  const td = theme.styles.td as any;
  const borderColor = hexColor(theme.tableBorder) ?? "d0d0d0";
  const weight = theme.tableBorderWeight ?? 0.25;
  const showVertical = ["bordered", "grid", "striped"].includes(theme.tableStyle);
  const zebra = theme.tableStyle === "striped";

  const border = {
    style: BorderStyle.SINGLE,
    size: Math.max(1, Math.round(weight * 8)),
    color: borderColor,
  };
  const none = { style: BorderStyle.NONE, size: 0, color: borderColor };
  const borders = {
    top: border,
    bottom: border,
    left: showVertical ? border : none,
    right: showVertical ? border : none,
    insideHorizontal: border,
    insideVertical: showVertical ? border : none,
  };

  const rows: TableRow[] = [];
  const trs = Array.from(
    el.querySelectorAll(":scope > thead > tr, :scope > tbody > tr, :scope > tr"),
  );
  trs.forEach((tr, ri) => {
    const cells = Array.from(tr.children).filter((c) => {
      const t = (c as HTMLElement).tagName.toLowerCase();
      return t === "th" || t === "td";
    });
    const rowCells = cells.map((cell) => {
      const isHeader = (cell as HTMLElement).tagName.toLowerCase() === "th";
      const cellStyle = isHeader ? th : td;
      const fmt: RunFmt = {
        ...baseFmt(theme),
        bold: isHeader ? true : false,
        size: cellStyle?.fontSize ?? theme.defaultStyle.fontSize,
        color: cellStyle?.color ?? theme.defaultStyle.color,
      };
      const runs = buildRuns(cell, theme, fmt);
      const zebraFill =
        zebra && ri > 0 && ri % 2 === 1
          ? mixWhite(String(th?.fillColor ?? "#f0f0f0"), 0.35)
          : undefined;
      return new TableCell({
        children: [new Paragraph({ children: runs, spacing: { after: 0 } })],
        shading: {
          fill: hexColor(isHeader ? th?.fillColor : zebraFill),
          type: ShadingType.CLEAR,
        },
        margins: { top: 40, bottom: 40, left: 80, right: 80 },
      });
    });
    rows.push(new TableRow({ children: rowCells }));
  });

  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders,
    layout: TableLayoutType.FIXED,
  });
}

function makeThematicBreak(theme: ThemeStyles): Paragraph {
  const hr = theme.styles.hr as any;
  const margin = hr?.margin as number[] | undefined;
  return new Paragraph({
    border: {
      bottom: {
        style: BorderStyle.SINGLE,
        size: Math.max(1, Math.round((hr?.thickness ?? 1) * 8)),
        color: hexColor(hr?.color ?? "#cccccc"),
      },
    },
    spacing: {
      before: margin ? ptToTwips(margin[1] ?? 0) : 0,
      after: margin ? ptToTwips(margin[3] ?? 0) : 0,
    },
  });
}

function buildBlocks(
  container: Node,
  theme: ThemeStyles,
  base?: RunFmt,
): (Paragraph | Table)[] {
  const b = base ?? baseFmt(theme);
  const out: (Paragraph | Table)[] = [];

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = (child.textContent || "").trim();
      if (text) {
        out.push(makeBodyParagraph([new TextRun({ text, ...toRunOptions(b) })], theme));
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      switch (tag) {
        case "h1":
        case "h2":
        case "h3":
        case "h4":
        case "h5":
        case "h6":
          out.push(makeHeading(el, tag, theme));
          break;
        case "p":
          out.push(makeBodyParagraph(buildRuns(el, theme, b), theme));
          break;
        case "ul":
        case "ol":
          out.push(...buildList(el, theme, 0, b));
          break;
        case "pre":
          out.push(makeCodeBlock(el, theme));
          break;
        case "blockquote":
          out.push(...buildBlockquote(el, theme));
          break;
        case "table":
          out.push(makeTable(el, theme));
          break;
        case "hr":
          out.push(makeThematicBreak(theme));
          break;
        case "img": {
          const img = buildImageRun(el);
          if (img) {
            out.push(new Paragraph({ children: [img], alignment: AlignmentType.CENTER }));
          }
          break;
        }
        case "div":
          out.push(...buildBlocks(el, theme, b));
          break;
        default: {
          const runs = buildRuns(el, theme, b);
          if (runs.length) out.push(makeBodyParagraph(runs, theme));
        }
      }
    }
  }
  return out;
}

// ─── Numbering (bullets / ordered lists) ─────────────────────────────────────

const bulletLevels = [0, 1, 2, 3].map((level) => ({
  level,
  format: LevelFormat.BULLET,
  text: "•",
  alignment: AlignmentType.LEFT,
  style: {
    paragraph: {
      indent: { left: 720 + level * 360, hanging: 360 },
    },
  },
}));

const numberLevels = [0, 1, 2, 3].map((level) => ({
  level,
  format: LevelFormat.DECIMAL,
  text: "%1.",
  alignment: AlignmentType.LEFT,
  style: {
    paragraph: {
      indent: { left: 720 + level * 360, hanging: 360 },
    },
  },
}));

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Export HTML content to a Microsoft Word (.docx) document using the same
 * theme as the PDF export. Returns a Blob ready to be saved to disk.
 */
export async function exportToWord(
  html: string,
  options: WordExportOptions = {},
): Promise<Blob> {
  const themeId = options.theme || DEFAULT_PDF_THEME;
  const theme = getThemeStylesWithCustom(themeId, options.custom);

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  await preprocessImages(doc);

  const content = buildBlocks(doc.body, theme);

  const font = fontData(theme.defaultStyle.font);
  const fontName = font.name;

  const section: any = {
    properties: {
      page: {
        // A4 in twips (210mm × 297mm)
        size: { width: 11906, height: 16838 },
        margin: {
          top: ptToTwips(theme.pageMargins[1]),
          right: ptToTwips(theme.pageMargins[2]),
          bottom: ptToTwips(theme.pageMargins[3]),
          left: ptToTwips(theme.pageMargins[0]),
        },
      },
    },
    children: content,
  };

  if (options.pageNumbers !== false) {
    section.footers = {
      default: new Footer({
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                children: [PageNumber.CURRENT],
                size: 16, // 8pt
                color: hexColor(theme.footerColor),
              }),
            ],
          }),
        ],
      }),
    };
  }

  const docx = new WordDocument({
    creator: "CapyEdit",
    title: options.title,
    // Embed the active Thai font so the document renders correctly everywhere.
    fonts: [{ name: fontName, data: font.regular } as any],
    styles: {
      default: {
        document: {
          run: {
            font: fontName,
            size: ptToHalfPoints(theme.defaultStyle.fontSize),
            color: hexColor(theme.defaultStyle.color),
          },
          paragraph: {
            spacing: {
              line: Math.round((theme.defaultStyle.lineHeight ?? 1.4) * 240),
              lineRule: "auto",
            },
          },
        },
      },
    },
    numbering: {
      config: [
        { reference: "bullets", levels: bulletLevels },
        { reference: "numbers", levels: numberLevels },
      ],
    },
    sections: [section],
  });

  return await Packer.toBlob(docx);
}
