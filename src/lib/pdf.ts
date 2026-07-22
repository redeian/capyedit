import htmlToPdfmake from "html-to-pdfmake";
import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import {
  Sarabun_Regular_B64,
  Sarabun_Bold_B64,
} from "./fonts.data";

// ─── Setup pdfmake with Thai-capable fonts ────────────────────────────────────

// Add default Roboto fonts from pdfmake's vfs_fonts.js
// pdfFonts is the VFS object directly (keys are font filenames)
pdfMake.addVirtualFileSystem(pdfFonts);

// Add our embedded Sarabun Thai fonts
pdfMake.addVirtualFileSystem({
  "Sarabun-Regular.ttf": Sarabun_Regular_B64,
  "Sarabun-Bold.ttf": Sarabun_Bold_B64,
});

pdfMake.fonts = {
  Sarabun: {
    normal: "Sarabun-Regular.ttf",
    bold: "Sarabun-Bold.ttf",
    italics: "Sarabun-Regular.ttf",
    bolditalics: "Sarabun-Bold.ttf",
  },
};

// ─── Export options ───────────────────────────────────────────────────────────

export interface PdfExportOptions {
  title?: string;
  pageNumbers?: boolean;
}

// ─── Notion-like clean styles ─────────────────────────────────────────────────

const NOTION_STYLES = {
  body: {
    fontSize: 10.5,
    lineHeight: 1.55,
    color: "#333333",
    font: "Sarabun",
    margin: [0, 0, 0, 5],
  },
  h1: {
    fontSize: 22,
    bold: true,
    color: "#1a1a1a",
    margin: [0, 12, 0, 6],
    font: "Sarabun",
  },
  h2: {
    fontSize: 17,
    bold: true,
    color: "#262626",
    margin: [0, 10, 0, 5],
    font: "Sarabun",
  },
  h3: {
    fontSize: 14,
    bold: true,
    color: "#333333",
    margin: [0, 8, 0, 4],
    font: "Sarabun",
  },
  h4: {
    fontSize: 12,
    bold: true,
    color: "#444444",
    margin: [0, 6, 0, 3],
    font: "Sarabun",
  },
  h5: {
    fontSize: 11,
    bold: true,
    color: "#555555",
    margin: [0, 5, 0, 2],
    font: "Sarabun",
  },
  h6: {
    fontSize: 10,
    bold: true,
    color: "#666666",
    margin: [0, 4, 0, 2],
    font: "Sarabun",
  },
  code: {
    fontSize: 9,
    color: "#d63384",
    background: "#f0f0f0",
  },
  pre: {
    fontSize: 9,
    color: "#24292e",
    fillColor: "#f6f8fa",
    margin: [0, 6, 0, 6],
    padding: [8, 8, 8, 8],
  },
  blockquote: {
    italics: true,
    color: "#666666",
    margin: [0, 6, 0, 6],
    padding: [0, 0, 0, 10],
  },
  a: {
    color: "#0969da",
    decoration: "underline",
  },
  ul: {
    margin: [0, 4, 0, 4],
  },
  ol: {
    margin: [0, 4, 0, 4],
  },
  li: {
    margin: [0, 2, 0, 2],
  },
  table: {
    margin: [0, 6, 0, 6],
    fontSize: 9.5,
  },
  th: {
    bold: true,
    fillColor: "#f2f4f7",
    color: "#1a1a1a",
    margin: [4, 4, 4, 4],
  },
  td: {
    color: "#333333",
    margin: [4, 4, 4, 4],
  },
  hr: {
    color: "#e0e0e0",
    thickness: 1,
    margin: [0, 10, 0, 10],
  },
};

// ─── Task-list / checkbox rendering ───────────────────────────────────────────
//
// TipTap renders task lists as:
//   <ul data-type="taskList">
//     <li data-type="taskItem" data-checked="true|false">
//       <label><input type="checkbox"><span></span></label>
//       <div>…content…</div>
//     </li>
//   </ul>
//
// html-to-pdfmake has no handling for `<input type="checkbox">` (they silently
// vanish) and neither Sarabun nor the bundled Roboto font contains ballot-box /
// checkmark glyphs (☐ ☑ ✓). We therefore extract task lists from the DOM, swap
// them for sentinel placeholders, convert the rest of the document normally,
// then splice in checkbox rows drawn as crisp vector graphics via pdfmake's
// `canvas` (a stroked square, plus a checkmark polyline when checked).

const TASK_SENTINEL = (i: number) => `%%CAPYEDIT_TASKLIST_${i}%%`;

/** Draw a checkbox as vector graphics. Returns a pdfmake `canvas` array. */
function checkboxCanvas(checked: boolean): any[] {
  const size = 9.5;
  // Notion-like: blue when checked, neutral grey when unchecked.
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
    // A clean checkmark stroke inside the box.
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
function convertHtml(html: string): any[] {
  const converted = htmlToPdfmake(html, {
    window,
    defaultStyles: NOTION_STYLES,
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
): void {
  for (const child of Array.from(childNodes)) {
    if (child.nodeType === 1) {
      const el = child as Element;
      if (el.tagName === "UL" && el.getAttribute("data-type") === "taskList") {
        // Nested task list → render as checkboxes, placed in the parent's
        // content stack so the two-column layout indents them naturally.
        stack.push(...buildTaskList(el));
      } else if (el.tagName === "DIV") {
        // TipTap wraps task item content (and any nested task lists) in a
        // <div>; dive into it to preserve paragraph/nesting order.
        processChildren(el.childNodes, stack);
      } else if (el.tagName === "LABEL") {
        // The checkbox control itself — drawn separately, skip here.
      } else {
        stack.push(...convertHtml((el as HTMLElement).outerHTML));
      }
    } else if (child.nodeType === 3) {
      const t = child.textContent;
      if (t && t.trim()) stack.push({ text: t.trim() });
    }
  }
}

/** Build pdfmake content for a (possibly nested) task list <ul>. */
function buildTaskList(ulNode: Element): any[] {
  const rows: any[] = [];
  for (const li of Array.from(ulNode.children)) {
    if (li.tagName !== "LI") continue;
    const checked = li.getAttribute("data-checked") === "true";

    const contentStack: any[] = [];
    processChildren(li.childNodes, contentStack);
    if (contentStack.length === 0) contentStack.push({ text: "" });

    rows.push({
      columns: [
        {
          canvas: checkboxCanvas(checked),
          width: 13,
          // Vertically centred on the first text line and aligned with
          // pdfmake's own bullet markers (which sit on the text x-height),
          // so checkboxes and regular bullets share the same baseline.
          margin: [0, 7.5, 0, 0],
        },
        {
          stack: contentStack,
          // Notion-style dimmed + struck-through text for completed items.
          // This is inherited by nested items, matching the editor's CSS
          // which applies the dimmed style to the content <div>.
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
  // Only top-level task lists get a placeholder; nested ones are handled by
  // buildTaskList's recursion (they live inside a top-level <ul>).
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

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Export HTML content to a clean, text-based A4 PDF.
 * Uses pdfmake + html-to-pdfmake for reliable layout and Thai font support.
 */
export async function exportToPdf(
  html: string,
  options: PdfExportOptions = {},
): Promise<Blob> {
  // Pre-process task lists so checkboxes can be drawn as vector graphics.
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const taskLists = extractTaskLists(doc);
  const processedHtml = doc.body ? doc.body.innerHTML : html;

  // Convert TipTap HTML to pdfmake content structure
  const converted = htmlToPdfmake(processedHtml, {
    window,
    defaultStyles: NOTION_STYLES,
  }) as any[];

  // Splice the vector-checkbox task lists back in where the placeholders are.
  for (const { ul, marker } of taskLists) {
    const built = buildTaskList(ul);
    splicePlaceholder(converted, marker, built);
  }

  const docDefinition: any = {
    pageSize: "A4",
    pageMargins: [60, 70, 60, 70], // left, top, right, bottom in points
    defaultStyle: {
      font: "Sarabun",
      fontSize: 10.5,
      lineHeight: 1.55,
      color: "#333333",
    },
    styles: NOTION_STYLES,
    content: converted,
  };

  if (options.title) {
    docDefinition.info = { title: options.title };
  }

  // Page numbers (multi-page only)
  if (options.pageNumbers !== false) {
    docDefinition.footer = (currentPage: number, pageCount: number) => {
      if (pageCount <= 1) return null;
      return {
        text: `${currentPage}`,
        alignment: "center",
        fontSize: 8,
        color: "#aaaaaa",
        margin: [0, 20, 0, 0],
        font: "Sarabun",
      };
    };
  }

  try {
    const pdfDocGenerator = pdfMake.createPdf(docDefinition);
    return await pdfDocGenerator.getBlob();
  } catch (err) {
    throw err;
  }
}
