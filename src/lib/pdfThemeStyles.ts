import {
  DEFAULT_PDF_THEME,
  type PdfThemeId,
  type PdfCustomSettings,
  type PdfFontFamily,
  type PdfTableStyle,
} from "./pdfThemes";

// ─── Theme system ─────────────────────────────────────────────────────────────

/** Effective pdfmake style definitions for a PDF theme (preset + overrides). */
export interface ThemeStyles {
  defaultStyle: {
    font: string;
    fontSize: number;
    lineHeight: number;
    color: string;
  };
  styles: Record<string, unknown>;
  pageMargins: [number, number, number, number];
  footerColor: string;
  tableBorder: string;
  tableStyle: PdfTableStyle;
  tableBorderWeight: number;
}

export const TABLE_CELL_MARGIN = [1, 1, 1, 1];
export const TABLE_PADDING = 1;

interface ThemeConfig {
  pageMargins: [number, number, number, number];
  fontFamily: PdfFontFamily;
  defaultStyle: {
    fontSize: number;
    lineHeight: number;
    color: string;
  };
  footerColor: string;
  tableBorder: string;
  tableStyle: PdfTableStyle;
  tableBorderWeight: number;
  sizes: {
    body: number;
    h1: number;
    h2: number;
    h3: number;
    h4: number;
    h5: number;
    h6: number;
    code: number;
    table: number;
  };
  colors: {
    headings: [string, string, string, string, string, string];
    code: string;
    codeBackground: string;
    preText: string;
    preFill: string;
    blockquote: string;
    blockquoteFill: string;
    link: string;
    hr: string;
    thFill: string;
    thText: string;
    tdText: string;
  };
  margins: {
    body: [number, number, number, number];
    p: [number, number, number, number];
    headings: [
      [number, number, number, number],
      [number, number, number, number],
      [number, number, number, number],
      [number, number, number, number],
      [number, number, number, number],
      [number, number, number, number],
    ];
    pre: [number, number, number, number];
    blockquote: [number, number, number, number];
    blockquotePadding: [number, number, number, number];
    ul: [number, number, number, number];
    ol: [number, number, number, number];
    li: [number, number, number, number];
    table: [number, number, number, number];
    hr: [number, number, number, number];
  };
  lineHeights: {
    body: number;
    table: number;
  };
  hrThickness: number;
}

function createThemeStyles(config: ThemeConfig): ThemeStyles {
  const [h1Color, h2Color, h3Color, h4Color, h5Color, h6Color] =
    config.colors.headings;
  const [h1Margin, h2Margin, h3Margin, h4Margin, h5Margin, h6Margin] =
    config.margins.headings;

  return {
    pageMargins: config.pageMargins,
    defaultStyle: {
      font: config.fontFamily,
      fontSize: config.defaultStyle.fontSize,
      lineHeight: config.defaultStyle.lineHeight,
      color: config.defaultStyle.color,
    },
    footerColor: config.footerColor,
    tableBorder: config.tableBorder,
    tableStyle: config.tableStyle,
    tableBorderWeight: config.tableBorderWeight,
    styles: {
      body: {
        fontSize: config.sizes.body,
        lineHeight: config.lineHeights.body,
        color: config.defaultStyle.color,
        font: config.fontFamily,
        margin: config.margins.body,
      },
      p: {
        margin: config.margins.p,
      },
      h1: {
        fontSize: config.sizes.h1,
        bold: true,
        color: h1Color,
        margin: h1Margin,
        font: config.fontFamily,
      },
      h2: {
        fontSize: config.sizes.h2,
        bold: true,
        color: h2Color,
        margin: h2Margin,
        font: config.fontFamily,
      },
      h3: {
        fontSize: config.sizes.h3,
        bold: true,
        color: h3Color,
        margin: h3Margin,
        font: config.fontFamily,
      },
      h4: {
        fontSize: config.sizes.h4,
        bold: true,
        color: h4Color,
        margin: h4Margin,
        font: config.fontFamily,
      },
      h5: {
        fontSize: config.sizes.h5,
        bold: true,
        color: h5Color,
        margin: h5Margin,
        font: config.fontFamily,
      },
      h6: {
        fontSize: config.sizes.h6,
        bold: true,
        color: h6Color,
        margin: h6Margin,
        font: config.fontFamily,
      },
      b: { bold: true },
      i: { italics: true },
      s: { decoration: "lineThrough" },
      u: { decoration: "underline" },
      code: {
        fontSize: config.sizes.code,
        color: config.colors.code,
        background: config.colors.codeBackground,
      },
      pre: {
        fontSize: config.sizes.code,
        color: config.colors.preText,
        fillColor: config.colors.preFill,
        margin: config.margins.pre,
        padding: [5, 5, 5, 5],
      },
      blockquote: {
        italics: true,
        color: config.colors.blockquote,
        fillColor: config.colors.blockquoteFill,
        margin: config.margins.blockquote,
        padding: config.margins.blockquotePadding,
      },
      a: {
        color: config.colors.link,
        decoration: "underline",
      },
      ul: { margin: config.margins.ul },
      ol: { margin: config.margins.ol },
      li: { margin: config.margins.li },
      table: {
        margin: config.margins.table,
        fontSize: config.sizes.table,
      },
      th: {
        bold: true,
        fillColor: config.colors.thFill,
        color: config.colors.thText,
        lineHeight: config.lineHeights.table,
        margin: TABLE_CELL_MARGIN,
      },
      td: {
        color: config.colors.tdText,
        lineHeight: config.lineHeights.table,
        margin: TABLE_CELL_MARGIN,
      },
      hr: {
        color: config.colors.hr,
        thickness: config.hrThickness,
        margin: config.margins.hr,
      },
    },
  };
}

const classicConfig: ThemeConfig = {
  pageMargins: [64, 72, 64, 72],
  fontFamily: "Sarabun",
  defaultStyle: { fontSize: 11, lineHeight: 1.5, color: "#1f1f1f" },
  footerColor: "#999999",
  tableBorder: "#d8d0c8",
  tableStyle: "bordered",
  tableBorderWeight: 0.5,
  sizes: { body: 11, h1: 24, h2: 18, h3: 15, h4: 13, h5: 12, h6: 11, code: 9, table: 10 },
  colors: {
    headings: ["#111111", "#1a1a1a", "#222222", "#2a2a2a", "#333333", "#444444"],
    code: "#7b2d4b",
    codeBackground: "#f5f0f0",
    preText: "#2a2a2a",
    preFill: "#f7f5f2",
    blockquote: "#555555",
    blockquoteFill: "#faf8f5",
    link: "#8b4513",
    hr: "#c8c0b8",
    thFill: "#ede9e4",
    thText: "#1a1a1a",
    tdText: "#1f1f1f",
  },
  margins: {
    body: [0, 0, 0, 5],
    p: [0, 0, 0, 3],
    headings: [
      [0, 12, 0, 6],
      [0, 10, 0, 5],
      [0, 7, 0, 4],
      [0, 6, 0, 3],
      [0, 5, 0, 2],
      [0, 4, 0, 2],
    ],
    pre: [0, 4, 0, 4],
    blockquote: [0, 6, 0, 6],
    blockquotePadding: [8, 8, 8, 12],
    ul: [0, 4, 0, 4],
    ol: [0, 4, 0, 4],
    li: [0, 2, 0, 2],
    table: [0, 6, 0, 6],
    hr: [0, 10, 0, 10],
  },
  lineHeights: { body: 1.5, table: 1.2 },
  hrThickness: 1,
};

const academicConfig: ThemeConfig = {
  pageMargins: [56, 64, 56, 64],
  fontFamily: "Sarabun",
  defaultStyle: { fontSize: 10, lineHeight: 1.4, color: "#000000" },
  footerColor: "#666666",
  tableBorder: "#c0c0c0",
  tableStyle: "bordered",
  tableBorderWeight: 0.5,
  sizes: { body: 10, h1: 18, h2: 15, h3: 13, h4: 11, h5: 10, h6: 9.5, code: 8.5, table: 9 },
  colors: {
    headings: ["#000000", "#111111", "#222222", "#333333", "#444444", "#555555"],
    code: "#a31515",
    codeBackground: "#f3f3f3",
    preText: "#000000",
    preFill: "#f5f5f5",
    blockquote: "#444444",
    blockquoteFill: "#f5f5f5",
    link: "#0000ee",
    hr: "#bbbbbb",
    thFill: "#e8e8e8",
    thText: "#000000",
    tdText: "#000000",
  },
  margins: {
    body: [0, 0, 0, 3],
    p: [0, 0, 0, 3],
    headings: [
      [0, 8, 0, 4],
      [0, 6, 0, 3],
      [0, 5, 0, 2],
      [0, 4, 0, 2],
      [0, 3, 0, 1],
      [0, 3, 0, 1],
    ],
    pre: [0, 4, 0, 4],
    blockquote: [0, 4, 0, 4],
    blockquotePadding: [8, 8, 8, 12],
    ul: [0, 2, 0, 2],
    ol: [0, 2, 0, 2],
    li: [0, 1, 0, 1],
    table: [0, 4, 0, 4],
    hr: [0, 6, 0, 6],
  },
  lineHeights: { body: 1.4, table: 1.2 },
  hrThickness: 1,
};

const minimalConfig: ThemeConfig = {
  pageMargins: [72, 80, 72, 80],
  fontFamily: "Sarabun",
  defaultStyle: { fontSize: 11, lineHeight: 1.55, color: "#4a4a4a" },
  footerColor: "#a3a3a3",
  tableBorder: "#e0e0e0",
  tableStyle: "minimal",
  tableBorderWeight: 0.25,
  sizes: { body: 11, h1: 20, h2: 16, h3: 13, h4: 12, h5: 11, h6: 10.5, code: 9.5, table: 9.5 },
  colors: {
    headings: ["#2d2d2d", "#363636", "#404040", "#4a4a4a", "#555555", "#666666"],
    code: "#c2415f",
    codeBackground: "#fafafa",
    preText: "#2d2d2d",
    preFill: "#fafafa",
    blockquote: "#777777",
    blockquoteFill: "#fafafa",
    link: "#2563eb",
    hr: "#e5e5e5",
    thFill: "#f5f5f5",
    thText: "#2d2d2d",
    tdText: "#4a4a4a",
  },
  margins: {
    body: [0, 0, 0, 6],
    p: [0, 0, 0, 3],
    headings: [
      [0, 12, 0, 6],
      [0, 9, 0, 5],
      [0, 7, 0, 4],
      [0, 6, 0, 3],
      [0, 5, 0, 2],
      [0, 4, 0, 2],
    ],
    pre: [0, 4, 0, 4],
    blockquote: [0, 6, 0, 6],
    blockquotePadding: [8, 8, 8, 12],
    ul: [0, 4, 0, 4],
    ol: [0, 4, 0, 4],
    li: [0, 2, 0, 2],
    table: [0, 6, 0, 6],
    hr: [0, 10, 0, 10],
  },
  lineHeights: { body: 1.55, table: 1.2 },
  hrThickness: 1,
};

const editorialConfig: ThemeConfig = {
  pageMargins: [60, 70, 60, 70],
  fontFamily: "Sarabun",
  defaultStyle: { fontSize: 10.5, lineHeight: 1.45, color: "#111111" },
  footerColor: "#888888",
  tableBorder: "#d0d0d0",
  tableStyle: "grid",
  tableBorderWeight: 0.75,
  sizes: { body: 10.5, h1: 26, h2: 20, h3: 15, h4: 13, h5: 11.5, h6: 10.5, code: 9, table: 9.5 },
  colors: {
    headings: ["#000000", "#111111", "#222222", "#333333", "#444444", "#555555"],
    code: "#d63384",
    codeBackground: "#f7f7f7",
    preText: "#111111",
    preFill: "#f3f3f3",
    blockquote: "#555555",
    blockquoteFill: "#f7f7f7",
    link: "#0066cc",
    hr: "#cccccc",
    thFill: "#eeeeee",
    thText: "#000000",
    tdText: "#111111",
  },
  margins: {
    body: [0, 0, 0, 5],
    p: [0, 0, 0, 3],
    headings: [
      [0, 12, 0, 6],
      [0, 9, 0, 5],
      [0, 7, 0, 4],
      [0, 6, 0, 3],
      [0, 5, 0, 2],
      [0, 4, 0, 2],
    ],
    pre: [0, 4, 0, 4],
    blockquote: [0, 5, 0, 5],
    blockquotePadding: [8, 8, 8, 12],
    ul: [0, 4, 0, 4],
    ol: [0, 4, 0, 4],
    li: [0, 2, 0, 2],
    table: [0, 5, 0, 5],
    hr: [0, 10, 0, 10],
  },
  lineHeights: { body: 1.45, table: 1.2 },
  hrThickness: 1.5,
};

const modernConfig: ThemeConfig = {
  pageMargins: [60, 70, 60, 70],
  fontFamily: "Sarabun",
  defaultStyle: { fontSize: 10.5, lineHeight: 1.4, color: "#333333" },
  footerColor: "#aaaaaa",
  tableBorder: "#d0d0d0",
  tableStyle: "bordered",
  tableBorderWeight: 0.25,
  sizes: { body: 10.5, h1: 22, h2: 17, h3: 14, h4: 12, h5: 11, h6: 10, code: 9, table: 9.5 },
  colors: {
    headings: ["#1a1a1a", "#262626", "#333333", "#444444", "#555555", "#666666"],
    code: "#d63384",
    codeBackground: "#f0f0f0",
    preText: "#24292e",
    preFill: "#f6f8fa",
    blockquote: "#666666",
    blockquoteFill: "#f6f8fa",
    link: "#0969da",
    hr: "#e0e0e0",
    thFill: "#f2f4f7",
    thText: "#1a1a1a",
    tdText: "#333333",
  },
  margins: {
    body: [0, 0, 0, 4],
    p: [0, 0, 0, 3],
    headings: [
      [0, 10, 0, 5],
      [0, 8, 0, 4],
      [0, 6, 0, 3],
      [0, 5, 0, 2],
      [0, 4, 0, 2],
      [0, 3, 0, 1],
    ],
    pre: [0, 4, 0, 4],
    blockquote: [0, 4, 0, 4],
    blockquotePadding: [8, 8, 8, 12],
    ul: [0, 3, 0, 3],
    ol: [0, 3, 0, 3],
    li: [0, 1, 0, 1],
    table: [0, 4, 0, 4],
    hr: [0, 8, 0, 8],
  },
  lineHeights: { body: 1.4, table: 1.2 },
  hrThickness: 1,
};

/** Return the raw ThemeConfig for a preset theme id. */
function getBaseConfig(themeId: PdfThemeId = DEFAULT_PDF_THEME): ThemeConfig {
  switch (themeId) {
    case "classic":
      return classicConfig;
    case "academic":
      return academicConfig;
    case "minimal":
      return minimalConfig;
    case "editorial":
      return editorialConfig;
    case "modern":
    default:
      return modernConfig;
  }
}

/** Merge user-editable overrides into a base theme config. */
function applyCustomOverrides(
  config: ThemeConfig,
  custom: PdfCustomSettings,
): ThemeConfig {
  return {
    ...config,
    fontFamily: custom.fontFamily ?? config.fontFamily,
    defaultStyle: {
      fontSize: custom.fontSize ?? config.defaultStyle.fontSize,
      lineHeight: custom.lineHeight ?? config.defaultStyle.lineHeight,
      color: custom.fontColor ?? config.defaultStyle.color,
    },
    footerColor: custom.footerColor ?? config.footerColor,
    tableBorder: custom.tableBorder ?? config.tableBorder,
    tableStyle: custom.tableStyle ?? config.tableStyle,
    tableBorderWeight: custom.tableBorderWeight ?? config.tableBorderWeight,
    sizes: {
      ...config.sizes,
      body: custom.fontSize ?? config.sizes.body,
    },
    colors: {
      ...config.colors,
      headings: [
        custom.headingColor ?? config.colors.headings[0],
        custom.headingColor ?? config.colors.headings[1],
        custom.headingColor ?? config.colors.headings[2],
        custom.headingColor ?? config.colors.headings[3],
        custom.headingColor ?? config.colors.headings[4],
        custom.headingColor ?? config.colors.headings[5],
      ],
      code: custom.codeColor ?? config.colors.code,
      preFill: custom.preFill ?? config.colors.preFill,
      blockquote: custom.blockquoteColor ?? config.colors.blockquote,
      blockquoteFill: custom.blockquoteFill ?? config.colors.blockquoteFill,
      link: custom.linkColor ?? config.colors.link,
      thFill: custom.thFill ?? config.colors.thFill,
      thText: custom.thText ?? config.colors.thText,
      tdText: custom.tdText ?? config.colors.tdText,
    },
    lineHeights: {
      ...config.lineHeights,
      body: custom.lineHeight ?? config.lineHeights.body,
    },
  };
}

/**
 * Build pdfmake style definitions for a selected PDF theme.
 * Values are tuned for tight, print-friendly pages: moderate line height,
 * compact vertical margins, and thin table borders.
 */
export function getThemeStyles(themeId: PdfThemeId = DEFAULT_PDF_THEME): ThemeStyles {
  return createThemeStyles(getBaseConfig(themeId));
}

/**
 * Build pdfmake style definitions for a preset theme, optionally layered with
 * user-editable custom overrides from the PDF Export settings.
 */
export function getThemeStylesWithCustom(
  themeId: PdfThemeId = DEFAULT_PDF_THEME,
  custom?: PdfCustomSettings,
): ThemeStyles {
  const base = getBaseConfig(themeId);
  const config = custom ? applyCustomOverrides(base, custom) : base;
  return createThemeStyles(config);
}
