import { describe, it, expect } from "vitest";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { getSchema } from "@tiptap/core";
import {
  buildLatexLiveDecorations,
  renderInlineLatexToHtml,
} from "./latexLivePreview";
import { parseBibtex } from "./latexCitations";
import type { ResolvedLatexImage } from "./latexImages";

const rawSchema = getSchema([Document, Paragraph, Text]);

function makeState(source: string, cursorPos = 0) {
  const doc = rawSchema.nodeFromJSON({
    type: "doc",
    content: source.split("\n").map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    })),
  });
  const clamped = Math.max(0, Math.min(cursorPos, doc.content.size));
  return EditorState.create({
    doc,
    selection: TextSelection.create(doc, clamped),
  });
}

describe("latexLivePreview", () => {
  const mockKatex = (tex: string, displayMode: boolean) =>
    `<span class="mock-katex-${displayMode ? "block" : "inline"}">${tex.trim()}</span>`;

  it("mutes preamble, renders headings/inline formatting/citations, and hides syntax on unfocused lines", () => {
    const src = [
      "\\documentclass{article}",
      "\\begin{document}",
      "\\section{Introduction}",
      "We show \\textbf{bold} and \\cite{smith2024} with $x^2$.",
      "Active line here.",
    ].join("\n");
    // Place cursor on the last line ("Active line here.")
    const activePos = src.length;
    const state = makeState(src, activePos);

    const set = buildLatexLiveDecorations(state, mockKatex);
    const all = set.find();

    const classes = all
      .map((d) => (d.spec as any)?.class || "")
      .concat(all.map((d) => (d as any).type?.attrs?.class || ""));

    expect(classes.some((c) => c.includes("latex-live-preamble"))).toBe(true);
    expect(classes.some((c) => c.includes("latex-live-h1"))).toBe(true);
    expect(classes.some((c) => c.includes("latex-live-bold"))).toBe(true);
    expect(classes.some((c) => c.includes("latex-live-cite"))).toBe(true);
    expect(classes.some((c) => c.includes("latex-syntax-hidden"))).toBe(true);
    // Inline KaTeX widget emitted
    expect(all.some((d) => (d.spec as any)?.key?.startsWith("im:"))).toBe(true);
  });

  it("reveals raw highlighted LaTeX on the active cursor line", () => {
    const src = "\\section{Intro}\nSecond line.";
    // Put cursor inside line 1 (\section{Intro})
    const state = makeState(src, 3);
    const set = buildLatexLiveDecorations(state, mockKatex);
    const all = set.find();

    expect(
      all.some((d) => ((d as any).type?.attrs?.class || "").includes("latex-live-h1")),
    ).toBe(false);
    expect(
      all.some((d) => ((d as any).type?.attrs?.class || "").includes("latex-syntax-hidden")),
    ).toBe(false);
  });

  it("renders display equation block via KaTeX when unfocused and reveals raw source when focused", () => {
    const src = [
      "\\begin{equation}",
      "E = mc^2",
      "\\end{equation}",
      "Outside line.",
    ].join("\n");

    const unfocusedState = makeState(src, src.length);
    const unfocusedSet = buildLatexLiveDecorations(unfocusedState, mockKatex);
    expect(
      unfocusedSet.find().some((d) => (d.spec as any)?.key?.startsWith("bm:")),
    ).toBe(true);

    const focusedState = makeState(src, 20);
    const focusedSet = buildLatexLiveDecorations(focusedState, mockKatex);
    expect(
      focusedSet.find().some((d) => (d.spec as any)?.key?.startsWith("bm:")),
    ).toBe(false);
    expect(
      focusedSet
        .find()
        .some((d) => ((d as any).type?.attrs?.class || "").includes("latex-live-math-editing")),
    ).toBe(true);
  });

  it("renders live LaTeX tables and resolved/missing citation chips when bibEntries are supplied", () => {
    const bib = parseBibtex(
      `@article{smith2024, author={Smith, John}, title={Neural TTS}, year={2024}}`,
    );
    const src = [
      "\\begin{document}",
      "See \\cite{smith2024} and \\cite{unknown99}.",
      "\\begin{tabular}{lr}",
      "\\toprule",
      "Model & MOS \\\\",
      "\\midrule",
      "Ours & 4.3 \\\\",
      "\\bottomrule",
      "\\end{tabular}",
      "\\bibliography{refs}",
      "Active line.",
      "\\end{document}",
    ].join("\n");

    const state = makeState(src, src.length + 30);
    const set = buildLatexLiveDecorations(state, mockKatex, bib);
    const all = set.find();

    expect(all.some((d) => (d.spec as any)?.key?.startsWith("tbl:"))).toBe(true);
    expect(all.some((d) => (d.spec as any)?.key?.includes("[1]:1"))).toBe(true);
    expect(all.some((d) => (d.spec as any)?.key?.includes("[unknown99]:0"))).toBe(true);
    expect(all.some((d) => (d.spec as any)?.key?.startsWith("refs:"))).toBe(true);
  });

  it("renders table floats with captions, \\resizebox, custom column types, and clean inline macros", () => {
    const src = [
      "\\newcolumntype{Z}{>{\\RaggedRight\\arraybackslash}X}",
      "\\begin{document}",
      "\\begin{table}[H]",
      "\\centering",
      "\\caption{Evaluation Results}",
      "\\label{tab:eval}",
      "\\scriptsize",
      "\\resizebox{\\columnwidth}{!}{%",
      "\\begin{tabularx}{\\columnwidth}{@{}Zcc@{}}",
      "\\toprule",
      "Model & Word & Duration \\\\",
      "\\midrule",
      "Ours & {\\thaifont กาแฟอุ่น} & \\textasciitilde{}0.07 \\\\",
      "\\bottomrule",
      "\\end{tabularx}}",
      "\\end{table}",
      "See Table \\ref{tab:eval}.",
      "\\end{document}",
    ].join("\n");

    const state = makeState(src, src.length + 20);
    const set = buildLatexLiveDecorations(state, mockKatex);
    const all = set.find();
    const widget = all.find((d) => (d.spec as any)?.key?.startsWith("tblf:")) as any;
    expect(widget).toBeTruthy();

    const dom = widget.type.toDOM() as HTMLElement;
    expect(dom.textContent).toContain("Table 1:");
    expect(dom.textContent).toContain("Evaluation Results");
    expect(dom.textContent).toContain("กาแฟอุ่น");
    expect(dom.textContent).toContain("~0.07");
    expect(dom.textContent).not.toContain("\\thaifont");
    expect(dom.textContent).not.toContain("\\textasciitilde");
    expect(dom.querySelector("th")?.getAttribute("style")).toContain("text-align:left");

    expect(renderInlineLatexToHtml("{\\bfseries\\thaifont สวัสดี} \\ldots", null)).toBe(
      "สวัสดี …",
    );
  });

  it("renders figure floats with resolved images, PDF fallback, placeholder, and standalone \\includegraphics", () => {
    const images = new Map<string, ResolvedLatexImage>([
      [
        "figures/fig1.pdf",
        {
          url: "blob:fig1-png",
          kind: "image",
          resolvedPath: "/paper/figures/fig1.png",
        },
      ],
      [
        "figures/fig2.pdf",
        {
          url: "blob:fig2-pdf",
          kind: "pdf",
          resolvedPath: "/paper/figures/fig2.pdf",
        },
      ],
    ]);

    const src = [
      "\\begin{document}",
      "\\begin{figure*}[!t]",
      "\\centering",
      "\\includegraphics[width=\\textwidth]{figures/fig1.pdf}",
      "\\caption{Architecture diagram}",
      "\\end{figure*}",
      "\\begin{figure}[!h]",
      "\\includegraphics{figures/fig2.pdf}",
      "\\caption{PDF fallback}",
      "\\end{figure}",
      "\\begin{figure}[!h]",
      "\\includegraphics{figures/missing.png}",
      "\\caption{Missing asset}",
      "\\end{figure}",
      "\\includegraphics{figures/fig1.pdf}",
      "Active line.",
      "\\end{document}",
    ].join("\n");

    const state = makeState(src, src.length + 30);
    const set = buildLatexLiveDecorations(state, mockKatex, undefined, images);
    const all = set.find();

    const figWidgets = all.filter((d) =>
      (d.spec as any)?.key?.startsWith("fig:"),
    ) as any[];
    expect(figWidgets).toHaveLength(3);

    const fig1Dom = figWidgets[0].type.toDOM() as HTMLElement;
    expect(fig1Dom.querySelector("img")?.getAttribute("src")).toBe("blob:fig1-png");
    expect(fig1Dom.textContent).toContain("Figure 1: Architecture diagram");

    const fig2Dom = figWidgets[1].type.toDOM() as HTMLElement;
    expect(fig2Dom.querySelector("iframe")?.getAttribute("src")).toContain("blob:fig2-pdf");
    expect(fig2Dom.textContent).toContain("Figure 2: PDF fallback");

    const fig3Dom = figWidgets[2].type.toDOM() as HTMLElement;
    expect(fig3Dom.querySelector(".latex-live-figure-placeholder")?.textContent).toContain(
      "figures/missing.png",
    );

    const standalone = all.find((d) => (d.spec as any)?.key?.startsWith("img:")) as any;
    expect(standalone).toBeTruthy();
    const standaloneDom = standalone.type.toDOM() as HTMLElement;
    expect(standaloneDom.querySelector("img")?.getAttribute("src")).toBe("blob:fig1-png");
  });
});
