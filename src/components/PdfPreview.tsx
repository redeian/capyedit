import { memo } from "react";
import type { ThemeStyles } from "../lib/pdfThemeStyles";
import {
  Sarabun_Regular_B64,
  Sarabun_Bold_B64,
  NotoSansThai_Regular_B64,
  NotoSansThai_Bold_B64,
  NotoSerifThai_Regular_B64,
  NotoSerifThai_Bold_B64,
} from "../lib/fonts.data";

// ─── Embedded font loading ──────────────────────────────────────────────────
// The Thai fonts used for PDF export are embedded in the app as base64. Inject
// them as @font-face rules so the preview renders the exact glyphs the PDF will
// use, instead of falling back to generic system fonts.

function fontFace(family: string, weight: number, data: string): string {
  return `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};src:url(data:font/ttf;base64,${data}) format('truetype');}`;
}

const FONT_FACE_CSS = [
  fontFace("Sarabun", 400, Sarabun_Regular_B64),
  fontFace("Sarabun", 700, Sarabun_Bold_B64),
  fontFace("Noto Sans Thai", 400, NotoSansThai_Regular_B64),
  fontFace("Noto Sans Thai", 700, NotoSansThai_Bold_B64),
  fontFace("Noto Serif Thai", 400, NotoSerifThai_Regular_B64),
  fontFace("Noto Serif Thai", 700, NotoSerifThai_Bold_B64),
].join("");

const FONT_STACK: Record<string, string> = {
  Sarabun: "'Sarabun', 'Helvetica Neue', Arial, sans-serif",
  NotoSansThai: "'Noto Sans Thai', 'Helvetica Neue', Arial, sans-serif",
  NotoSerifThai: "'Noto Serif Thai', Georgia, serif",
};

// ─── pdfmake → CSS helpers ──────────────────────────────────────────────────

type Css = Record<string, string | number>;

const num = (v: unknown, d: number): number =>
  typeof v === "number" ? v : d;
const str = (v: unknown, d: string): string =>
  typeof v === "string" ? v : d;

/** pdfmake margins/padding are [left, top, right, bottom]; CSS is top right bottom left. */
function boxCss(value: unknown, property: "margin" | "padding"): Css {
  if (Array.isArray(value) && value.length === 4) {
    const [l, t, r, b] = value as number[];
    return { [property]: `${t}px ${r}px ${b}px ${l}px` };
  }
  if (typeof value === "number") {
    return { [property]: `${value}px` };
  }
  return {};
}

/** Convert a single pdfmake style object to inline CSS. */
function styleCss(
  style: Record<string, unknown> | undefined,
  base: Record<string, unknown>,
): Css {
  const css: Css = {
    fontSize: num(style?.fontSize ?? base.fontSize, 10.5),
    color: str(style?.color ?? base.color, "#333333"),
    fontFamily: FONT_STACK[str(style?.font ?? base.font, "Sarabun")],
  };
  const lineHeight = num(style?.lineHeight, 1.4);
  if (lineHeight) css.lineHeight = lineHeight;
  if (style?.bold) css.fontWeight = "bold";
  if (style?.italics) css.fontStyle = "italic";
  if (style?.decoration === "underline") css.textDecoration = "underline";
  Object.assign(css, boxCss(style?.margin, "margin"));
  Object.assign(css, boxCss(style?.padding, "padding"));
  const fill = str(style?.fillColor, "");
  if (fill) css.backgroundColor = fill;
  const bg = str(style?.background, "");
  if (bg) css.backgroundColor = bg;
  return css;
}

// ─── Sample content ──────────────────────────────────────────────────────────

const PREVIEW = {
  title: "Product Overview",
  paragraph: (
    <>
      Capyedit produces clean, print-ready documents. This preview updates{" "}
      <span>live</span> as you adjust the theme and colours below.
    </>
  ),
  thai: "สวัสดีครับ นี่คือตัวอย่างแบบอักษรภาษาไทย",
  inlineCode: "const theme = 'modern';",
  quote: "Good typography is invisible — it simply makes ideas clearer.",
  codeBlock: `const theme = require('capyedit-theme');
const doc = theme.build({ preset: 'modern' });`,
  link: "View the full documentation",
  table: [
    ["Feature", "Status", "Notes"],
    ["PDF Export", "Ready", "A4, vector text"],
    ["Thai support", "Ready", "BudouX word wrap"],
    ["Tables", "Ready", "Styled grids"],
  ],
};

function PdfPreview({ themeStyles }: { themeStyles: ThemeStyles }) {
  const s = themeStyles.styles;
  const body = styleCss(s.body as Record<string, unknown>, themeStyles.defaultStyle);
  const h1 = styleCss(s.h1 as Record<string, unknown>, themeStyles.defaultStyle);
  const blockquote = styleCss(
    s.blockquote as Record<string, unknown>,
    themeStyles.defaultStyle,
  );
  const pre = styleCss(s.pre as Record<string, unknown>, themeStyles.defaultStyle);
  const code = styleCss(
    s.code as Record<string, unknown>,
    themeStyles.defaultStyle,
  );
  const a = styleCss(s.a as Record<string, unknown>, themeStyles.defaultStyle);
  const th = styleCss(s.th as Record<string, unknown>, themeStyles.defaultStyle);
  const td = styleCss(s.td as Record<string, unknown>, themeStyles.defaultStyle);
  const table = styleCss(
    s.table as Record<string, unknown>,
    themeStyles.defaultStyle,
  );

  // Table visual style derived from the theme.
  const weight = themeStyles.tableBorderWeight;
  const borderColor = themeStyles.tableBorder;
  const showVertical = ["bordered", "grid", "striped"].includes(
    themeStyles.tableStyle,
  );
  const zebraFill =
    themeStyles.tableStyle === "striped"
      ? "rgba(0,0,0,0.035)"
      : null;
  const cellBorder: Css =
    themeStyles.tableStyle === "plain"
      ? { border: "none" }
      : {
          borderBottom: `${weight}px solid ${borderColor}`,
          ...(showVertical ? { borderRight: `${weight}px solid ${borderColor}` } : {}),
        };

  return (
    <div
      className="mx-auto w-full max-w-[340px] rounded-lg bg-white p-3 shadow-lg shadow-black/10 ring-1 ring-black/10"
      aria-label="Live PDF export preview"
    >
      <style>{FONT_FACE_CSS}</style>
      <div className="rounded-[2px] bg-white px-4 py-6" style={body}>
        <p style={h1}>{PREVIEW.title}</p>
        <p>{PREVIEW.paragraph}</p>
        <p lang="th" style={{ marginTop: 2 }}>{PREVIEW.thai}</p>

        <div style={{ ...code, margin: "6px 0", padding: "1px 4px" }}>
          {PREVIEW.inlineCode}
        </div>

        <blockquote style={blockquote}>{PREVIEW.quote}</blockquote>

        <pre style={{ ...pre, whiteSpace: "pre-wrap" }}>{PREVIEW.codeBlock}</pre>

        <p>
          <span style={a}>{PREVIEW.link}</span>
        </p>

        <table style={{ ...table, width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {PREVIEW.table[0].map((cell, i) => (
                <th key={i} style={{ ...th, ...cellBorder }}>
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PREVIEW.table.slice(1).map((row, i) => {
              const rowStyle = zebraFill && i % 2 === 1 ? { backgroundColor: zebraFill } : {};
              return (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} style={{ ...td, ...cellBorder, ...rowStyle }}>
                      {cell}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div
        className="pt-1 text-center text-[8px]"
        style={{ color: themeStyles.footerColor }}
      >
        1
      </div>
    </div>
  );
}

export default memo(PdfPreview);
