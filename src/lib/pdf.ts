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

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Export HTML content to a clean, text-based A4 PDF.
 * Uses pdfmake + html-to-pdfmake for reliable layout and Thai font support.
 */
export async function exportToPdf(
  html: string,
  options: PdfExportOptions = {},
): Promise<Blob> {
  // Convert TipTap HTML to pdfmake content structure
  const converted = htmlToPdfmake(html, {
    window,
    defaultStyles: NOTION_STYLES,
  });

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
