import { describe, it, expect } from "vitest";
import {
  isMarkdownFile,
  isLatexFile,
  highlightLanguage,
  docFormat,
  stripExtension,
  isSupportedTextFile,
} from "./fileFormat";

describe("isMarkdownFile", () => {
  it("is true for markdown-family extensions", () => {
    expect(isMarkdownFile("notes.md")).toBe(true);
    expect(isMarkdownFile("README.markdown")).toBe(true);
    expect(isMarkdownFile("doc.typ")).toBe(true);
    expect(isMarkdownFile("notes.MD")).toBe(true);
  });

  it("is false for code/data extensions", () => {
    expect(isMarkdownFile("config.yml")).toBe(false);
    expect(isMarkdownFile("deploy.yaml")).toBe(false);
    expect(isMarkdownFile("pkg.json")).toBe(false);
    expect(isMarkdownFile("data.csv")).toBe(false);
    expect(isMarkdownFile("data.tsv")).toBe(false);
  });

  it("is false when there is no known extension", () => {
    expect(isMarkdownFile("Untitled")).toBe(false);
    expect(isMarkdownFile("README")).toBe(false);
  });
});

describe("highlightLanguage", () => {
  it("maps known code extensions to highlight.js ids", () => {
    expect(highlightLanguage("config.yml")).toBe("yaml");
    expect(highlightLanguage("deploy.yaml")).toBe("yaml");
    expect(highlightLanguage("pkg.json")).toBe("json");
    expect(highlightLanguage("Cargo.toml")).toBe("toml");
    expect(highlightLanguage("script.sh")).toBe("bash");
    expect(highlightLanguage("app.py")).toBe("python");
    expect(highlightLanguage("dockerfile")).toBe("dockerfile");
  });

  it("returns null for markdown files", () => {
    expect(highlightLanguage("doc.md")).toBeNull();
    expect(highlightLanguage("doc.typ")).toBeNull();
  });

  it("falls back to plaintext for unknown or data extensions", () => {
    expect(highlightLanguage("file.xyz")).toBe("plaintext");
    expect(highlightLanguage("data.csv")).toBe("plaintext");
    expect(highlightLanguage("logs.txt")).toBe("plaintext");
  });
});

describe("docFormat", () => {
  it("classifies markdown vs code", () => {
    expect(docFormat("notes.md")).toBe("markdown");
    expect(docFormat("config.yml")).toBe("code");
    expect(docFormat("Untitled")).toBe("code");
  });
});

describe("stripExtension", () => {
  it("strips known text/code extensions", () => {
    expect(stripExtension("config.yml")).toBe("config");
    expect(stripExtension("deploy.yaml")).toBe("deploy");
    expect(stripExtension("pkg.json")).toBe("pkg");
    expect(stripExtension("app.py")).toBe("app");
    expect(stripExtension("notes.md")).toBe("notes");
    expect(stripExtension("README.MD")).toBe("README");
  });

  it("returns the name unchanged when there is no known extension", () => {
    expect(stripExtension("Untitled")).toBe("Untitled");
    expect(stripExtension("Dockerfile")).toBe("Dockerfile");
  });
});

describe("isSupportedTextFile", () => {
  it("accepts markdown and code/data extensions", () => {
    expect(isSupportedTextFile("notes.md")).toBe(true);
    expect(isSupportedTextFile("config.yml")).toBe(true);
    expect(isSupportedTextFile("pkg.json")).toBe(true);
    expect(isSupportedTextFile("main.go")).toBe(true);
    expect(isSupportedTextFile("data.csv")).toBe(true);
  });

  it("rejects unknown and extension-less names", () => {
    expect(isSupportedTextFile("photo.png")).toBe(false);
    expect(isSupportedTextFile("Untitled")).toBe(false);
    expect(isSupportedTextFile("README")).toBe(false);
  });
});

describe("LaTeX file support", () => {
  it("identifies .tex and .latex files without treating them as markdown", () => {
    expect(isLatexFile("paper.tex")).toBe(true);
    expect(isLatexFile("DRAFT.TEX")).toBe(true);
    expect(isLatexFile("main.latex")).toBe(true);
    expect(isLatexFile("refs.bib")).toBe(false);
    expect(isLatexFile("style.sty")).toBe(false);
    expect(isLatexFile("notes.md")).toBe(false);
    expect(isMarkdownFile("paper.tex")).toBe(false);
  });

  it("maps .tex, .latex, .bib, .sty, .cls to latex highlight language and supports open/save", () => {
    for (const name of ["paper.tex", "main.latex", "refs.bib", "ieee.sty", "article.cls"]) {
      expect(isSupportedTextFile(name)).toBe(true);
      expect(highlightLanguage(name)).toBe("latex");
    }
    expect(stripExtension("ECTICIT_DRAFT_v0.3.tex")).toBe("ECTICIT_DRAFT_v0.3");
    expect(stripExtension("references.bib")).toBe("references");
  });
});
