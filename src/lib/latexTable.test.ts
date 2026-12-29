import { describe, it, expect } from "vitest";
import {
  parseColumnSpec,
  parseLatexTabular,
  parseNewColumnTypes,
  renderLatexTableHtml,
} from "./latexTable";

describe("latexTable", () => {
  it("parses column specs including |, p{width}, and *{N}{...}", () => {
    expect(parseColumnSpec("|l|*{2}{c}|r|p{2cm}|")).toEqual([
      "left",
      "center",
      "center",
      "right",
      "left",
    ]);
  });

  it("parses \\newcolumntype and preserves alignment for custom tabularx column specs", () => {
    const preamble = [
      "\\newcolumntype{Y}{>{\\centering\\arraybackslash}X}",
      "\\newcolumntype{Z}{>{\\RaggedRight\\arraybackslash}X}",
      "\\newcolumntype{R}{>{\\raggedleft\\arraybackslash}X}",
    ].join("\n");
    const custom = parseNewColumnTypes(preamble);
    expect(custom.get("Y")).toBe("center");
    expect(custom.get("Z")).toBe("left");
    expect(custom.get("R")).toBe("right");

    const tex = `
\\begin{tabularx}{\\columnwidth}{@{}ZccZ@{}}
\\toprule
Data & Prompts & Hours & Notes \\\\
\\midrule
Short & 296 & \\textasciitilde{}0.07 & Thai \\\\
\\bottomrule
\\end{tabularx}`;
    const table = parseLatexTabular(tex, custom);
    expect(table).not.toBeNull();
    expect(table!.alignments).toEqual(["left", "center", "center", "left"]);
  });

  it("parses booktabs tabular wrapped in \\resizebox", () => {
    const tex = `
\\resizebox{\\columnwidth}{!}{%
\\begin{tabular}{@{}l*{2}{c}@{}}
\\toprule
Set & FP32 & INT8 \\\\
\\midrule
Thai-10 & 9.21 & 8.14 \\\\
\\bottomrule
\\end{tabular}}`;
    const table = parseLatexTabular(tex);
    expect(table).not.toBeNull();
    expect(table!.headers).toHaveLength(1);
    expect(table!.rows).toHaveLength(1);
    expect(table!.rows[0].cells[0].text).toBe("Thai-10");
    expect(table!.alignments).toEqual(["left", "center", "center"]);
  });

  it("parses booktabs tabular with headers, alignments, and \\multicolumn", () => {
    const tex = `
\\begin{tabular}{lcr}
\\toprule
Model & \\multicolumn{2}{c}{Metrics} \\\\
\\midrule
Baseline & 3.4 & 92.1\\% \\\\
Ours & \\textbf{4.2} & $96.5\\%$ \\\\
\\bottomrule
\\end{tabular}`;

    const table = parseLatexTabular(tex);
    expect(table).not.toBeNull();
    expect(table!.hasBooktabs).toBe(true);
    expect(table!.headers).toHaveLength(1);
    expect(table!.headers[0].cells[1].colSpan).toBe(2);
    expect(table!.rows).toHaveLength(2);
    expect(table!.rows[1].cells[1].text).toBe("\\textbf{4.2}");

    const html = renderLatexTableHtml(table!, (s) => s.replace(/</g, "&lt;"));
    expect(html).toContain("<thead>");
    expect(html).toContain('colspan="2"');
    expect(html).toContain("text-align:right");
  });

  it("parses tabularx with width argument and classic \\hline separators", () => {
    const tex = `
\\begin{tabularx}{\\textwidth}{lX}
\\hline
Key & Description \\\\
\\hline
MOS & Mean Opinion Score \\\\
\\hline
\\end{tabularx}`;

    const table = parseLatexTabular(tex);
    expect(table).not.toBeNull();
    expect(table!.alignments).toEqual(["left", "left"]);
    expect(table!.headers).toHaveLength(1);
    expect(table!.rows).toHaveLength(1);
    expect(table!.rows[0].cells[1].text).toBe("Mean Opinion Score");
  });
});
