import { describe, it, expect } from "vitest";
import {
  buildImageCandidatePaths,
  extractGraphicsPaths,
  extractIncludeGraphicsPaths,
  isDirectImageUrl,
} from "./latexImages";

describe("latexImages", () => {
  it("extracts \\graphicspath directories while ignoring comments", () => {
    const tex = [
      "% \\graphicspath{{ignored/}}",
      "\\graphicspath{{figures/}{assets/plots/}}",
    ].join("\n");
    expect(extractGraphicsPaths(tex)).toEqual(["figures/", "assets/plots/"]);
  });

  it("extracts unique \\includegraphics paths while ignoring comments", () => {
    const tex = [
      "% \\includegraphics{figures/commented.png}",
      "\\includegraphics[width=\\textwidth]{figures/fig1.pdf}",
      "\\includegraphics{figures/fig1.pdf}",
      "\\includegraphics[scale=0.5]{assets/logo}",
    ].join("\n");
    expect(extractIncludeGraphicsPaths(tex)).toEqual([
      "figures/fig1.pdf",
      "assets/logo",
    ]);
  });

  it("prioritizes sibling raster/SVG exports before .pdf fallback", () => {
    const candidates = buildImageCandidatePaths(
      "figures/fig1.pdf",
      "/paper",
      ["img/"],
    );
    expect(candidates.slice(0, 6)).toEqual([
      { fullPath: "/paper/figures/fig1.png", kind: "image", mime: "image/png" },
      { fullPath: "/paper/figures/fig1.svg", kind: "image", mime: "image/svg+xml" },
      { fullPath: "/paper/figures/fig1.webp", kind: "image", mime: "image/webp" },
      { fullPath: "/paper/figures/fig1.jpg", kind: "image", mime: "image/jpeg" },
      { fullPath: "/paper/figures/fig1.jpeg", kind: "image", mime: "image/jpeg" },
      { fullPath: "/paper/figures/fig1.pdf", kind: "pdf", mime: "application/pdf" },
    ]);
    expect(candidates.some((c) => c.fullPath === "/paper/img/figures/fig1.png")).toBe(true);
  });

  it("handles extensionless paths and detects direct URLs", () => {
    expect(isDirectImageUrl("https://example.com/a.png")).toBe(true);
    expect(isDirectImageUrl("data:image/png;base64,abc")).toBe(true);
    expect(isDirectImageUrl("blob:http://localhost/123")).toBe(true);
    expect(isDirectImageUrl("figures/fig1.pdf")).toBe(false);

    const candidates = buildImageCandidatePaths("chart", "/docs");
    expect(candidates[0]).toEqual({
      fullPath: "/docs/chart.png",
      kind: "image",
      mime: "image/png",
    });
    expect(candidates.at(-1)).toEqual({
      fullPath: "/docs/chart.pdf",
      kind: "pdf",
      mime: "application/pdf",
    });
    expect(buildImageCandidatePaths("https://example.com/a.png", "/docs")).toEqual([]);
  });
});
