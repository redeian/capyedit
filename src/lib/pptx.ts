// PowerPoint (.pptx) export for CapyEdit.
//
// Splits the document into slides exactly like Presentation Mode (see
// `parseSlides` in present.ts): `---` separators first, then heading-based
// fallback. Each slide is built on PowerPoint's standard "Title + Content"
// slide layout using native placeholders, so when the deck is re-themed in
// PowerPoint the title and body text automatically pick up the new theme's
// fonts, colours and positions.
//
// Text runs are deliberately given a theme scheme colour (tx1) and NO explicit
// font face, so PowerPoint resolves them against the applied theme instead of
// hardcoding Arial/black. Sizes are set large enough to read comfortably from a
// projector/screen. Images and tables are rendered as plain content objects —
// they are data, not theme styling. There is no decorative artwork.

import PptxGenJS from "pptxgenjs";
import { parseSlides } from "./present";
import { renderMermaidToDataUrl } from "./mermaid";
import type { PdfThemeId, PdfCustomSettings } from "./pdfThemes";

export interface PptxExportOptions {
  title?: string;
  theme?: PdfThemeId;
  /** Accepted for API parity with PDF/Word exports (unused by PPTX). */
  custom?: PdfCustomSettings;
}

// ─── Geometry (16:9) ─────────────────────────────────────────────────────────
const SLIDE_W = 13.333;
const MARGIN_X = 0.7;
const CONTENT_W = SLIDE_W - MARGIN_X * 2;
const TITLE_Y = 0.55;
const TITLE_H = 1.1;
const BODY_Y = 1.85;
const BODY_H = 5.15;
const BODY_GAP = 0.16;

// ─── Typography ──────────────────────────────────────────────────────────────
// Sizes are explicit so text is comfortably readable; font + colour are left to
// the theme (see comment above). `SCHEME_TEXT` is the theme "text 1" colour.
const SCHEME_TEXT = "tx1";
const TITLE_SIZE = 32;
const BODY_SIZE = 18;
const CODE_SIZE = 16;
const TABLE_SIZE = 15;
const HEADING_SIZES: Record<string, number> = {
  h1: 30,
  h2: 26,
  h3: 23,
  h4: 20,
  h5: 18,
  h6: 17,
};

// ─── Run formatting ──────────────────────────────────────────────────────────────

/** Inline formatting while walking the HTML (no colour/font — theme-owned). */
interface RunFmt {
  size?: number;
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  underline?: boolean;
}

function baseFmt(): RunFmt {
  return { size: BODY_SIZE };
}

function toRunOptions(fmt: RunFmt): Record<string, unknown> {
  return {
    fontSize: fmt.size,
    bold: fmt.bold,
    italic: fmt.italics,
    strike: fmt.strike,
    underline: fmt.underline,
  };
}

function applyTag(fmt: RunFmt, tag: string): RunFmt {
  const next = { ...fmt };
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
  }
  return next;
}

type Run = { text: string; options?: Record<string, unknown> };

function buildRuns(node: Node, fmt: RunFmt): Run[] {
  const out: Run[] = [];
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent || "";
      if (text) out.push({ text, options: toRunOptions(fmt) });
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === "br") {
        out.push({ text: "\n", options: toRunOptions(fmt) });
      } else if (tag === "img") {
        // Images handled at block level.
      } else if (tag === "a") {
        out.push(...buildRuns(el, fmt));
      } else {
        out.push(...buildRuns(el, applyTag(fmt, tag)));
      }
    }
  }
  return out;
}

function buildRunsFromNodes(nodes: Node[], fmt: RunFmt): Run[] {
  const frag = document.createDocumentFragment();
  for (const n of nodes) frag.appendChild(n);
  return buildRuns(frag as unknown as Element, fmt);
}

// ─── Images & tables ─────────────────────────────────────────────────────────

interface ImageItem {
  data: string;
  w: number;
  h: number;
}
interface TableItem {
  rows: any[][];
  colW: number[];
  height: number;
}

// Cache of natural image dimensions keyed by data URL, filled during the async
// pre-pass so we can size images proportionally.
const naturalSizeCache = new Map<string, { w: number; h: number }>();

function naturalSize(dataUrl: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let done = false;
    const finish = (value: { w: number; h: number } | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    img.onload = () => finish({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => finish(null);
    img.src = dataUrl;
    // Guard against environments that never fire load/error (e.g. jsdom).
    const timer = setTimeout(() => finish(null), 1500);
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
 * Render every Mermaid diagram block (`<div data-language="mermaid">`) to a
 * PNG data URL and replace it with an `<img>`. If rendering fails, fall back
 * to a code block so the diagram source is still preserved.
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

/**
 * Unwrap `<pre><code>` so code blocks are styled only by the pre style, then
 * resolve blob: images to data: URLs and record natural sizes.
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

function buildImageItem(el: HTMLElement): ImageItem | null {
  const src = el.getAttribute("src") || "";
  if (!src.startsWith("data:")) return null;

  const size = el.getAttribute("data-size");
  let w: number;
  if (size === "small") w = 3;
  else if (size === "mid") w = 5;
  else if (size === "large") w = 9;
  else w = CONTENT_W;

  let h = w;
  const natural = naturalSizeCache.get(src);
  if (natural && natural.w > 0) h = w * (natural.h / natural.w);

  const maxH = BODY_H;
  if (h > maxH) {
    w *= maxH / h;
    h = maxH;
  }
  return { data: src, w, h };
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

function buildTableItem(el: HTMLElement): TableItem {
  const rows: any[][] = [];
  const trs = Array.from(
    el.querySelectorAll(":scope > thead > tr, :scope > tbody > tr, :scope > tr"),
  );
  trs.forEach((tr) => {
    const cells = Array.from(tr.children).filter((c) => {
      const t = (c as HTMLElement).tagName.toLowerCase();
      return t === "th" || t === "td";
    });
    const row = cells.map((cell) => {
      const isHeader = (cell as HTMLElement).tagName.toLowerCase() === "th";
      const runs = buildRuns(cell as HTMLElement, {
        size: TABLE_SIZE,
        bold: isHeader,
      });
      return {
        text: runs,
        options: { valign: "middle", color: SCHEME_TEXT },
      };
    });
    rows.push(row);
  });

  const colCount = rows.length > 0 ? rows[0].length : 1;
  const colW = Array(colCount).fill(CONTENT_W / colCount);
  const height = rows.length * 0.42 + (rows.length > 0 ? 0.15 : 0);
  return { rows, colW, height };
}

// ─── Body builder ────────────────────────────────────────────────────────────

function splitLiList(li: HTMLElement): { inline: Node[]; nested: HTMLElement[] } {
  return splitLi(li);
}

function buildListRuns(
  el: HTMLElement,
  out: Run[],
  depth: number,
): void {
  const isOrdered = el.tagName.toLowerCase() === "ol";
  const isTask = el.getAttribute("data-type") === "taskList";
  let num = 1;

  for (const li of Array.from(el.children)) {
    if (li.tagName.toLowerCase() !== "li") continue;
    const checked = li.getAttribute("data-checked") === "true";
    const { inline, nested } = splitLiList(li as HTMLElement);
    const runs = buildRunsFromNodes(inline, baseFmt());

    const indent = "      ".repeat(depth);
    let marker = "• ";
    if (isTask) marker = checked ? "☑ " : "☐ ";
    else if (isOrdered) marker = `${num++}. `;

    out.push({ text: indent + marker, options: toRunOptions(baseFmt()) });
    out.push(...runs);
    out.push({ text: "", options: { breakLine: true } });
    for (const n of nested) buildListRuns(n as HTMLElement, out, depth + 1);
  }
}

interface BodyContent {
  bodyRuns: Run[];
  images: ImageItem[];
  tables: TableItem[];
}

function buildBody(container: Element): BodyContent {
  const bodyRuns: Run[] = [];
  const images: ImageItem[] = [];
  const tables: TableItem[] = [];
  const separator = () => bodyRuns.push({ text: "", options: { breakLine: true } });

  const walk = (node: Node): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = (child.textContent || "").trim();
        if (text) bodyRuns.push({ text, options: toRunOptions(baseFmt()) });
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toLowerCase();
        switch (tag) {
          case "h1":
          case "h2":
          case "h3":
          case "h4":
          case "h5":
          case "h6": {
            const size = HEADING_SIZES[tag] ?? BODY_SIZE;
            const runs = buildRuns(el, { size, bold: true });
            if (runs.length) {
              bodyRuns.push(...runs);
              separator();
            }
            break;
          }
          case "p": {
            const runs = buildRuns(el, baseFmt());
            if (runs.length) {
              bodyRuns.push(...runs);
              separator();
            }
            break;
          }
          case "ul":
          case "ol": {
            buildListRuns(el, bodyRuns, 0);
            separator();
            break;
          }
          case "pre": {
            const runs = buildRuns(el, { size: CODE_SIZE });
            if (runs.length) {
              bodyRuns.push(...runs);
              separator();
            }
            break;
          }
          case "blockquote": {
            const runs = buildRuns(el, { size: BODY_SIZE, italics: true });
            if (runs.length) {
              bodyRuns.push(...runs);
              separator();
            }
            break;
          }
          case "img": {
            const img = buildImageItem(el);
            if (img) images.push(img);
            break;
          }
          case "table": {
            tables.push(buildTableItem(el));
            break;
          }
          case "hr":
            separator();
            break;
          case "div":
            walk(el);
            break;
          default: {
            const runs = buildRuns(el, baseFmt());
            if (runs.length) {
              bodyRuns.push(...runs);
              separator();
            }
          }
        }
      }
    }
  };

  walk(container);
  // Drop a single trailing separator.
  const last = bodyRuns[bodyRuns.length - 1];
  if (last && last.text === "") bodyRuns.pop();
  return { bodyRuns, images, tables };
}

// ─── Layout ───────────────────────────────────────────────────────────────────

function layoutSlide(
  slide: PptxGenJS.Slide,
  titleText: string,
  content: BodyContent,
): void {
  if (titleText) {
    slide.addText(
      [{ text: titleText, options: { bold: true, fontSize: TITLE_SIZE } }],
      {
        placeholder: "title",
        color: SCHEME_TEXT,
        valign: "top",
        wrap: true,
      },
    );
  }

  if (content.bodyRuns.length) {
    slide.addText(content.bodyRuns as any, {
      placeholder: "body",
      color: SCHEME_TEXT,
      valign: "top",
      wrap: true,
      lineSpacingMultiple: 1.2,
    });
  }

  // Images and tables are content objects placed below the title area.
  let y = TITLE_Y + TITLE_H + 0.1;
  for (const img of content.images) {
    slide.addImage({
      data: img.data,
      x: MARGIN_X + (CONTENT_W - img.w) / 2,
      y,
      w: img.w,
      h: img.h,
    });
    y += img.h + BODY_GAP;
  }
  for (const tbl of content.tables) {
    slide.addTable(tbl.rows, {
      x: MARGIN_X,
      y,
      w: CONTENT_W,
      colW: tbl.colW,
      border: { type: "solid", color: "D0D0D0", pt: 1 },
      margin: [0.04, 0.06, 0.04, 0.06],
    });
    y += tbl.height + BODY_GAP;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Export markdown content to a PowerPoint (.pptx) deck built on the default
 * "Title + Content" layout. Slides are split exactly like Presentation Mode
 * (`---` or headings). Text uses real placeholders stamped with the theme
 * text colour (tx1) and no explicit font, so applying a theme in PowerPoint
 * restyles the whole deck.
 *
 * Returns a Blob ready to be saved to disk.
 */
export async function exportToPptx(
  markdown: string,
  options: PptxExportOptions = {},
): Promise<Blob> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.333" × 7.5"
  pptx.author = "CapyEdit";
  if (options.title) pptx.title = options.title;

  pptx.defineSlideMaster({
    title: "CapyEdit Content",
    objects: [
      {
        placeholder: {
          options: {
            name: "title",
            type: "title",
            x: MARGIN_X,
            y: TITLE_Y,
            w: CONTENT_W,
            h: TITLE_H,
          },
        },
      },
      {
        placeholder: {
          options: {
            name: "body",
            type: "body",
            x: MARGIN_X,
            y: BODY_Y,
            w: CONTENT_W,
            h: BODY_H,
          },
        },
      },
    ],
  });

  const slides = parseSlides(markdown);

  for (const slideData of slides) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(slideData.html, "text/html");
    if (!doc.body) continue;
    await preprocessImages(doc);

    // The first heading becomes the slide title.
    let titleText = "";
    const heading = doc.body.querySelector("h1, h2, h3, h4, h5, h6");
    if (heading) {
      titleText = heading.textContent?.trim() || "";
      heading.remove();
    }

    const content = buildBody(doc.body);

    // Skip empty slides (e.g. nothing left after extracting the title).
    if (!titleText && content.bodyRuns.length === 0 && content.images.length === 0 && content.tables.length === 0) {
      continue;
    }

    const slide = pptx.addSlide({ masterName: "CapyEdit Content" });
    layoutSlide(slide, titleText, content);
  }

  const blob = await pptx.write({ outputType: "blob" });
  return blob as Blob;
}
