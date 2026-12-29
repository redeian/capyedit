import { describe, it, expect } from "vitest";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { getSchema } from "@tiptap/core";
import {
  cleanLatexDisplayText,
  countLatexProseWords,
  extractLatexHeadings,
  extractLatexParagraphBlocks,
  extractLatexSentences,
  extractLatexTitle,
  findUnescapedCommentIndex,
  isLatexNonProseAtPos,
  overlapsProtectedLatex,
  readBracedArg,
  stripLatexComment,
} from "./latex";

const rawSchema = getSchema([Document, Paragraph, Text]);

function makeRawDoc(source: string) {
  return rawSchema.nodeFromJSON({
    type: "doc",
    content: source.split("\n").map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    })),
  });
}

describe("latex utilities", () => {
  it("strips unescaped comments while preserving escaped percent signs", () => {
    expect(findUnescapedCommentIndex("Accuracy is 95\\% today % todo")).toBe(23);
    expect(stripLatexComment("Accuracy is 95\\% today % todo")).toBe("Accuracy is 95\\% today ");
    expect(stripLatexComment("No comment 100\\%")).toBe("No comment 100\\%");
  });

  it("reads balanced nested braces and cleans inline styling", () => {
    const input = "\\section{Analysis of \\textbf{Thai} TTS}";
    const open = input.indexOf("{");
    const arg = readBracedArg(input, open);
    expect(arg?.content).toBe("Analysis of \\textbf{Thai} TTS");
    expect(cleanLatexDisplayText(arg!.content)).toBe("Analysis of Thai TTS");
  });

  it("extracts hierarchical LaTeX outline headings skipping preamble, comments, and verbatim", () => {
    const doc = makeRawDoc(`\\documentclass{article}
% \\section{Ignored Comment}
\\section{Preamble Ignored}
\\begin{document}
\\section{Introduction}
Some text here.
\\subsection{Background}
\\begin{verbatim}
\\section{Not A Heading}
\\end{verbatim}
\\subsection*{\\textbf{Motivation} Overview}
\\subsubsection{Goals}
\\end{document}`);

    const headings = extractLatexHeadings(doc);
    expect(headings.map((h) => ({ level: h.level, text: h.text }))).toEqual([
      { level: 1, text: "Introduction" },
      { level: 2, text: "Background" },
      { level: 2, text: "Motivation Overview" },
      { level: 3, text: "Goals" },
    ]);
    // Verify pos points to the exact heading line
    const first = doc.nodeAt(headings[0].pos);
    expect(first?.textContent).toBe("\\section{Introduction}");
  });

  it("normalizes levels properly when \\chapter is present", () => {
    const doc = makeRawDoc(`\\chapter{Foundations}
\\section{Theory}
\\subsection{Proof}`);
    const headings = extractLatexHeadings(doc);
    expect(headings.map((h) => h.level)).toEqual([1, 2, 3]);
  });

  it("extracts prose blocks skipping preamble, equations, tables, verbatim, and isolating inline comments", () => {
    const doc = makeRawDoc(`\\documentclass{article}
\\usepackage{amsmath}
\\begin{document}
\\section{Intro}
First wrapped line
continues here. % keep comment

\\begin{equation}
E = mc^2
\\end{equation}

Second paragraph with \\cite{smith2024} and $x^2$.
\\end{document}`);

    const blocks = extractLatexParagraphBlocks(doc);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].text).toBe("First wrapped line\ncontinues here.");
    expect(doc.textBetween(blocks[0].contentFrom, blocks[0].contentTo, "\n")).toBe(
      "First wrapped line\ncontinues here.",
    );
    expect(blocks[1].text).toBe("Second paragraph with \\cite{smith2024} and $x^2$.");
  });

  it("splits LaTeX sentences without breaking on abbreviations or braces", () => {
    const doc = makeRawDoc(
      `As shown in Fig. 1, our model beats \\cite{a.b2024}. The second sentence confirms this.`,
    );
    const sentences = extractLatexSentences(doc);
    expect(sentences).toHaveLength(2);
    expect(sentences[0].sentence).toBe(
      "As shown in Fig. 1, our model beats \\cite{a.b2024}.",
    );
    expect(sentences[1].sentence).toBe("The second sentence confirms this.");
  });

  it("guards protected citations, refs, math, and commands from corruption", () => {
    const line = "See \\cite{smith2024} and $x^2$ with \\textbf{bold} gains.";
    const citeStart = line.indexOf("\\cite");
    const mathStart = line.indexOf("$x^2$");
    const gainsStart = line.indexOf("gains");

    expect(overlapsProtectedLatex(line, citeStart, citeStart + 5, "citation")).toBe(true);
    expect(overlapsProtectedLatex(line, mathStart, mathStart + 5, "x squared")).toBe(true);
    expect(overlapsProtectedLatex(line, gainsStart, gainsStart + 5, "improvements")).toBe(false);
    // Keeping the exact protected citation verbatim inside a broader phrase is allowed
    expect(
      overlapsProtectedLatex(
        line,
        citeStart,
        citeStart + "\\cite{smith2024}".length,
        "\\cite{smith2024}",
      ),
    ).toBe(false);
  });

  it("detects non-prose cursor positions in preamble, comments, and equations", () => {
    const doc = makeRawDoc(`\\documentclass{article}
\\begin{document}
\\begin{equation}
y = ax + b
\\end{equation}
Prose line here. % comment
\\end{document}`);
    expect(isLatexNonProseAtPos(doc, 2)).toBe(true); // preamble
    const eqPos = doc.textBetween(0, doc.content.size, "\n").indexOf("y = ax");
    expect(isLatexNonProseAtPos(doc, eqPos)).toBe(true); // equation
  });

  it("counts prose words accurately and extracts \\title", () => {
    const tex = `\\documentclass{article}
\\title{Thai \\textbf{TTS} Fine-Tuning}
\\begin{document}
\\section{Intro}
% ignored comment words here
We train a fast model \\cite{doe2025} with $x^2 + 1$.
\\begin{equation}
a = b + c
\\end{equation}
Results show clear gains.
\\end{document}`;
    expect(extractLatexTitle(tex)).toBe("Thai TTS Fine-Tuning");
    // "Intro" + "We train a fast model with" + "Results show clear gains." = 11 words
    expect(countLatexProseWords(tex)).toBe(11);
  });

  it("skips \\resizebox, \\scriptsize, \\setlength, and float boilerplate during prose extraction", () => {
    const doc = makeRawDoc(`\\documentclass{article}
\\newcolumntype{Z}{>{\\RaggedRight\\arraybackslash}X}
\\graphicspath{{figures/}}
\\begin{document}
First prose paragraph.
\\begin{figure*}[!t]
\\centering
\\includegraphics[width=\\textwidth]{figures/fig1.pdf}
\\caption{Architecture diagram.}
\\end{figure*}
\\begin{table}[H]
\\centering
\\caption{Metrics}
\\scriptsize
\\setlength{\\tabcolsep}{3pt}
\\resizebox{\\columnwidth}{!}{%
\\begin{tabularx}{\\columnwidth}{@{}Zr@{}}
\\toprule
Model & MOS \\\\
\\midrule
Ours & 4.3 \\\\
\\bottomrule
\\end{tabularx}}
\\end{table}
Second prose paragraph.
\\end{document}`);
    const blocks = extractLatexParagraphBlocks(doc);
    expect(blocks.map((b) => b.text)).toEqual([
      "First prose paragraph.",
      "Second prose paragraph.",
    ]);
  });
});
