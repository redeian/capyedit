import { describe, it, expect, vi, beforeEach } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { readFile } from "@tauri-apps/plugin-fs";
import {
  compileLatexToPdf,
  detectLatexEngine,
  parseLatexLog,
} from "./latexCompiler";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

describe("latexCompiler", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-pdf-url");
  });

  it("auto-selects xelatex for Thai text or fontspec and pdflatex otherwise", () => {
    expect(detectLatexEngine("\\documentclass{article}\nHello world")).toBe("pdflatex");
    expect(detectLatexEngine("การทดสอบภาษาไทย")).toBe("xelatex");
    expect(detectLatexEngine("\\usepackage{fontspec}")).toBe("xelatex");
  });

  it("parses errors and warnings from LaTeX logs", () => {
    const sample = `
LaTeX Warning: Citation \`missing' on page 1 undefined on input line 10.
! Undefined control sequence.
l.42 \\badcmd
Package hyperref Warning: Token not allowed in a PDF string.`;
    const parsed = parseLatexLog(sample);
    expect(parsed.errors).toEqual(["! Undefined control sequence. (l.42 \\badcmd)"]);
    expect(parsed.warnings).toHaveLength(2);
  });

  it("returns an error when filePath is empty without invoking Rust", async () => {
    const result = await compileLatexToPdf({ filePath: "", source: "Hello" });
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("Save the .tex file");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("invokes compile_latex and returns a PDF blob URL on exit code 0", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({
      code: 0,
      stdout: "Output written on draft.pdf.",
      stderr: "",
    });
    vi.mocked(readFile).mockResolvedValueOnce(new Uint8Array([37, 80, 68, 70]));

    const result = await compileLatexToPdf({
      filePath: "/Users/me/paper/draft.tex",
      source: "การทดสอบภาษาไทย",
    });

    expect(invoke).toHaveBeenCalledWith("compile_latex", {
      filePath: "/Users/me/paper/draft.tex",
      engine: "xelatex",
    });
    expect(readFile).toHaveBeenCalledWith("/Users/me/paper/draft.pdf");
    expect(result.ok).toBe(true);
    expect(result.pdfUrl).toBe("blob:mock-pdf-url");
    expect(result.engineUsed).toBe("xelatex");
  });

  it("returns parsed errors when compile_latex exits non-zero", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({
      code: 1,
      stdout: "! Undefined control sequence.\nl.12 \\foo",
      stderr: "",
    });

    const result = await compileLatexToPdf({
      filePath: "/Users/me/paper/draft.tex",
      source: "Hello world",
      engineChoice: "pdflatex",
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toEqual(["! Undefined control sequence. (l.12 \\foo)"]);
  });

  it("returns desktop-required error when invoke returns null in browser mode", async () => {
    vi.mocked(invoke).mockResolvedValueOnce(null);

    const result = await compileLatexToPdf({
      filePath: "/Users/me/paper/draft.tex",
      source: "Hello world",
    });

    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("desktop CapyEdit app");
  });
});
