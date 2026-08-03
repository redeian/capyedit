export type PdfThemeId = "modern" | "classic" | "academic" | "minimal" | "editorial";

/** Font families embedded in the app and available for PDF export. */
export type PdfFontFamily = "Sarabun" | "NotoSansThai" | "NotoSerifThai";

export interface PdfThemeMeta {
  id: PdfThemeId;
  name: string;
  description: string;
}

export const PDF_THEME_OPTIONS: PdfThemeMeta[] = [
  {
    id: "modern",
    name: "Modern Clean",
    description: "A balanced, contemporary page — crisp hierarchy with plenty of breathing room.",
  },
  {
    id: "classic",
    name: "Classic Book",
    description: "Old-style proportions, a warm palette, and a serif face for long-form reading.",
  },
  {
    id: "academic",
    name: "Academic",
    description: "Compact, high-contrast layout optimized for reports and reference documents.",
  },
  {
    id: "minimal",
    name: "Minimal",
    description: "Generous whitespace, soft greys, and understated headings for a calm read.",
  },
  {
    id: "editorial",
    name: "Editorial",
    description: "Bold hierarchy and strong contrast inspired by magazine and essay layouts.",
  },
];

export const PDF_FONT_OPTIONS: { id: PdfFontFamily; name: string }[] = [
  { id: "Sarabun", name: "Sarabun (Sans)" },
  { id: "NotoSansThai", name: "Noto Sans Thai" },
  { id: "NotoSerifThai", name: "Noto Serif Thai" },
];

export const DEFAULT_PDF_THEME: PdfThemeId = "modern";

/** Table visual variants for exported PDFs. */
export type PdfTableStyle =
  | "bordered"
  | "grid"
  | "striped"
  | "minimal"
  | "plain";

export interface PdfTableStyleMeta {
  id: PdfTableStyle;
  name: string;
  description: string;
}

export const TABLE_STYLE_OPTIONS: PdfTableStyleMeta[] = [
  {
    id: "bordered",
    name: "Bordered",
    description: "Even grid lines around every cell with a shaded header.",
  },
  {
    id: "grid",
    name: "Grid",
    description: "Heavier, high-contrast grid lines with a shaded header.",
  },
  {
    id: "striped",
    name: "Striped",
    description: "Zebra-striped body rows with light grid lines.",
  },
  {
    id: "minimal",
    name: "Minimal",
    description: "A single underline under the header, no vertical lines.",
  },
  {
    id: "plain",
    name: "Plain",
    description: "No grid lines — just a shaded header for structure.",
  },
];


/**
 * User-editable overrides that are applied on top of the chosen preset theme.
 * These map to the PDF Export settings panel. `undefined` means "inherit the
 * value from the selected preset theme".
 */
export interface PdfCustomSettings {
  fontFamily?: PdfFontFamily;
  /** Body font size in points. */
  fontSize?: number;
  /** Body line height multiplier. */
  lineHeight?: number;
  /** Body text color (hex). */
  fontColor?: string;
  /** Heading text color (hex). */
  headingColor?: string;
  /** Blockquote text color (hex). */
  blockquoteColor?: string;
  /** Blockquote background color (hex). */
  blockquoteFill?: string;
  /** Inline & block code text color (hex). */
  codeColor?: string;
  /** Code block background color (hex). */
  preFill?: string;
  /** Link text color (hex). */
  linkColor?: string;
  /** Page footer / page-number color (hex). */
  footerColor?: string;
  /** Table border color (hex). */
  tableBorder?: string;
  /** Table grid style. */
  tableStyle?: PdfTableStyle;
  /** Table header background color (hex). */
  thFill?: string;
  /** Table header text color (hex). */
  thText?: string;
  /** Table body text color (hex). */
  tdText?: string;
  /** Table border thickness in points. */
  tableBorderWeight?: number;
}

/** Defaults aligned with the Modern Clean preset, used as the "reset" target. */
export const DEFAULT_PDF_CUSTOM_SETTINGS: Required<PdfCustomSettings> = {
  fontFamily: "Sarabun",
  fontSize: 10.5,
  lineHeight: 1.4,
  fontColor: "#333333",
  headingColor: "#1a1a1a",
  blockquoteColor: "#666666",
  blockquoteFill: "#f6f8fa",
  codeColor: "#d63384",
  preFill: "#f6f8fa",
  linkColor: "#0969da",
  footerColor: "#aaaaaa",
  tableBorder: "#d0d0d0",
  tableStyle: "bordered",
  thFill: "#f2f4f7",
  thText: "#1a1a1a",
  tdText: "#333333",
  tableBorderWeight: 0.25,
};
