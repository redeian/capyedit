import { describe, it, expect } from "vitest";
import {
  buildCitationIndex,
  extractBibFilenames,
  formatShortAuthor,
  parseBibtex,
  parseInlineBibitems,
} from "./latexCitations";

describe("latexCitations", () => {
  it("parses BibTeX entries including nested braces and multi-line fields", () => {
    const bib = `
@inproceedings{smith2024,
  author = {Smith, John and Doe, Jane and Lee, Kai},
  title = {Evaluating {Thai} {TTS} Systems at Scale},
  booktitle = "Proc. Interspeech",
  year = 2024,
}
@article{patel2025,
  author = {Patel, Maya and Chen, Lin},
  title = {Fast Vocoders},
  journal = {IEEE TASLP},
  year = {2025}
}`;

    const map = parseBibtex(bib);
    expect(map.size).toBe(2);

    const smith = map.get("smith2024")!;
    expect(smith.title).toBe("Evaluating Thai TTS Systems at Scale");
    expect(smith.shortAuthor).toBe("Smith et al.");
    expect(smith.year).toBe("2024");
    expect(smith.venue).toBe("Proc. Interspeech");

    const patel = map.get("patel2025")!;
    expect(patel.shortAuthor).toBe("Patel & Chen");
    expect(formatShortAuthor("Solo, Han")).toBe("Solo");
  });

  it("parses inline \\bibitem entries and extracts .bib filenames", () => {
    const tex = `
\\bibliography{refs, extra.bib}
\\addbibresource{local.bib}
% \\bibliography{ignored}
\\begin{thebibliography}{9}
\\bibitem{alpha2023} A. Alpha, "First Paper," 2023.
\\bibitem[Beta]{beta2024} B. Beta, \\emph{Second Paper}, 2024.
\\end{thebibliography}`;

    expect(extractBibFilenames(tex)).toEqual(["refs.bib", "extra.bib", "local.bib"]);

    const inlineMap = parseInlineBibitems(tex);
    expect(inlineMap.size).toBe(2);
    expect(inlineMap.get("alpha2023")?.year).toBe("2023");
    expect(inlineMap.get("beta2024")?.raw).toContain("Second Paper");
  });

  it("builds IEEE numbered citations, formats \\citet, and flags missing keys", () => {
    const bibMap = parseBibtex(`
@article{a2024, author = {Smith, John and Doe, Jane and Lee, Kai}, title = {Alpha}, year = {2024} }
@article{b2025, author = {Chen, Lin}, title = {Beta}, year = {2025} }`);

    const tex = `
\\begin{document}
We cite \\cite{a2024, b2025} and \\citet{a2024} plus \\cite{missing2099}.
\\end{document}`;

    const index = buildCitationIndex(tex, bibMap);
    expect(index.orderedKeys).toEqual(["a2024", "b2025", "missing2099"]);

    const multi = index.formatCite("cite", "a2024, b2025");
    expect(multi.label).toBe("[1, 2]");
    expect(multi.resolved).toBe(true);
    expect(multi.tooltip).toContain("Alpha");
    expect(multi.tooltip).toContain("Beta");

    const textual = index.formatCite("citet", "a2024");
    expect(textual.label).toBe("Smith et al. [1]");

    const missing = index.formatCite("cite", "missing2099");
    expect(missing.resolved).toBe(false);
    expect(missing.missingKeys).toEqual(["missing2099"]);
    expect(missing.tooltip).toContain("Unresolved citation: missing2099");
  });
});
