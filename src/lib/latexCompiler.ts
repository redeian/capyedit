import { invoke } from "@tauri-apps/api/core";
import { readFile } from "@tauri-apps/plugin-fs";

export type LatexEngineChoice = "auto" | "xelatex" | "pdflatex" | "lualatex";
export type ResolvedLatexEngine = "xelatex" | "pdflatex" | "lualatex";

export interface LatexCompileResult {
  ok: boolean;
  pdfUrl: string | null;
  pdfPath: string | null;
  engineUsed: ResolvedLatexEngine;
  log: string;
  errors: string[];
  warnings: string[];
}

interface RawLatexCompileOutput {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Automatically pick `xelatex` when the manuscript uses Unicode/Thai text or
 * `fontspec` / `polyglossia` / `xeCJK`; otherwise default to `pdflatex`.
 */
export function detectLatexEngine(source: string): "xelatex" | "pdflatex" {
  if (/[\u0E00-\u0E7F]/.test(source)) return "xelatex";
  if (/\\usepackage(?:\[[^\]]*\])?\{[^}]*\b(?:fontspec|polyglossia|xeCJK)\b[^}]*\}/.test(source)) {
    return "xelatex";
  }
  return "pdflatex";
}

/**
 * Extract readable error and warning entries from TeX / latexmk stdout+stderr.
 */
export function parseLatexLog(log: string): {
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines = log.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line.startsWith("! ")) {
      const next = lines[i + 1]?.trim();
      if (next && /^l\.\d+/.test(next)) {
        errors.push(`${line} (${next})`);
        i += 1;
      } else {
        errors.push(line);
      }
    } else if (/(?:LaTeX|Package\s+\S+)\s+Warning:/i.test(line)) {
      warnings.push(line);
    }
  }

  return {
    errors: errors.slice(0, 30),
    warnings: warnings.slice(0, 40),
  };
}

/**
 * Compile a saved `.tex` file on disk using local TeX Live / MacTeX via the
 * safe Rust `compile_latex` Tauri command (no shell execution) and return a
 * Blob URL for embedded PDF preview.
 */
export async function compileLatexToPdf(params: {
  filePath: string;
  source: string;
  engineChoice?: LatexEngineChoice;
}): Promise<LatexCompileResult> {
  const { filePath, source, engineChoice = "auto" } = params;
  const engineUsed: ResolvedLatexEngine =
    engineChoice === "auto" ? detectLatexEngine(source) : engineChoice;

  if (!filePath) {
    return {
      ok: false,
      pdfUrl: null,
      pdfPath: null,
      engineUsed,
      log: "",
      errors: ["Save the .tex file to disk before compiling a PDF."],
      warnings: [],
    };
  }

  const pdfPath = filePath.replace(/\.(?:tex|latex)$/i, "") + ".pdf";

  try {
    const output = await invoke<RawLatexCompileOutput | null>("compile_latex", {
      filePath,
      engine: engineUsed,
    });
    if (!output) {
      return {
        ok: false,
        pdfUrl: null,
        pdfPath: null,
        engineUsed,
        log: "",
        errors: [
          "Local PDF compilation requires the desktop CapyEdit app with TeX Live / MacTeX installed.",
        ],
        warnings: [],
      };
    }

    const log = `${output.stdout || ""}\n${output.stderr || ""}`.trim();
    const { errors, warnings } = parseLatexLog(log);

    if (output.code !== 0) {
      return {
        ok: false,
        pdfUrl: null,
        pdfPath,
        engineUsed,
        log,
        errors:
          errors.length > 0
            ? errors
            : [`LaTeX compilation failed (exit code ${output.code}).`],
        warnings,
      };
    }

    const bytes = await readFile(pdfPath);
    const blob = new Blob([bytes], { type: "application/pdf" });
    const pdfUrl = URL.createObjectURL(blob);

    return {
      ok: true,
      pdfUrl,
      pdfPath,
      engineUsed,
      log,
      errors,
      warnings,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      pdfUrl: null,
      pdfPath: null,
      engineUsed,
      log: message,
      errors: [
        message.includes("not found") || message.includes("permission")
          ? "Local PDF compilation requires the desktop CapyEdit app with TeX Live / MacTeX installed."
          : `Failed to compile PDF: ${message}`,
      ],
      warnings: [],
    };
  }
}
