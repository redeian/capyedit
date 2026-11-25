import { describe, it, expect } from "vitest";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { MAX_COMPLETION_CHARS, sanitizeCompletion } from "../src/lib/writingAutocomplete";
import {
  extractDocumentSentences,
  extractRecentSentence,
  parseGrammarResponse,
  resolveGrammarEdits,
  type GrammarEdit,
} from "../src/lib/grammarAssist";

interface SanitizeCase {
  name: string;
  prefix: string;
  raw?: string;
  rawRepeat?: { unit: string; count: number };
  expected?: string;
  maxLength?: number;
  minLength?: number;
}

interface GrammarParseCase {
  name: string;
  raw: string;
  expected: GrammarEdit[];
}

interface GrammarResolutionCase {
  name: string;
  html: string;
  edits: GrammarEdit[];
  ignoredKeys: string[];
  expectedOriginals: string[];
}

interface SentenceBoundaryCase {
  name: string;
  html: string;
  expectedSentences: string[];
}

interface GoldenDataset {
  sanitizeCompletionCases: SanitizeCase[];
  grammarParseCases: GrammarParseCase[];
  grammarResolutionCases: GrammarResolutionCase[];
  sentenceBoundaryCases: SentenceBoundaryCase[];
}

describe("System 2: AI Accuracy Golden Eval", () => {
  it("evaluates deterministic autocomplete sanitization, grammar parsing, resolution, and sentence splitting", async () => {
    const datasetPath = path.join(process.cwd(), "benchmarks", "datasets", "ai-golden.json");
    const dataset = JSON.parse(readFileSync(datasetPath, "utf8")) as GoldenDataset;
    const failures: Array<{ suite: string; caseName: string; detail: string }> = [];

    // 1. Autocomplete sanitization suite
    let sanitizePassed = 0;
    for (const c of dataset.sanitizeCompletionCases) {
      const rawInput = c.rawRepeat ? c.rawRepeat.unit.repeat(c.rawRepeat.count) : (c.raw ?? "");
      const actual = sanitizeCompletion(rawInput, c.prefix);
      let ok = true;
      if (typeof c.expected === "string" && actual !== c.expected) {
        ok = false;
        failures.push({
          suite: "sanitizeCompletion",
          caseName: c.name,
          detail: `expected=${JSON.stringify(c.expected)} actual=${JSON.stringify(actual)}`,
        });
      }
      if (
        typeof c.maxLength === "number" &&
        (actual.length > Math.min(c.maxLength, MAX_COMPLETION_CHARS) ||
          (typeof c.minLength === "number" && actual.length < c.minLength))
      ) {
        ok = false;
        failures.push({
          suite: "sanitizeCompletion",
          caseName: c.name,
          detail: `length=${actual.length} outside [${c.minLength ?? 0}, ${c.maxLength}]`,
        });
      }
      if (ok) sanitizePassed++;
    }

    // 2. Grammar JSON parse & normalization suite
    let parsePassed = 0;
    for (const c of dataset.grammarParseCases) {
      const actual = parseGrammarResponse(c.raw);
      if (JSON.stringify(actual) === JSON.stringify(c.expected)) {
        parsePassed++;
      } else {
        failures.push({
          suite: "grammarParse",
          caseName: c.name,
          detail: `expected=${JSON.stringify(c.expected)} actual=${JSON.stringify(actual)}`,
        });
      }
    }

    // 3. Grammar ProseMirror offset resolution suite
    let resolutionPassed = 0;
    for (const c of dataset.grammarResolutionCases) {
      const ed = new Editor({ extensions: [StarterKit], content: c.html });
      const extracted = extractRecentSentence(ed.state.doc, ed.state.doc.content.size - 1);
      const resolved = extracted
        ? resolveGrammarEdits(extracted, c.edits, new Set(c.ignoredKeys))
        : [];
      const actualOriginals = resolved.map((r) => r.original);
      const spansMatch = resolved.every(
        (r) => ed.state.doc.textBetween(r.from, r.to, "\n") === r.original,
      );
      ed.destroy();

      if (
        spansMatch &&
        JSON.stringify(actualOriginals) === JSON.stringify(c.expectedOriginals)
      ) {
        resolutionPassed++;
      } else {
        failures.push({
          suite: "grammarResolution",
          caseName: c.name,
          detail: `spansMatch=${spansMatch} expected=${JSON.stringify(c.expectedOriginals)} actual=${JSON.stringify(actualOriginals)}`,
        });
      }
    }

    // 4. Sentence boundary extraction suite
    let boundaryPassed = 0;
    for (const c of dataset.sentenceBoundaryCases) {
      const ed = new Editor({ extensions: [StarterKit], content: c.html });
      const actualSentences = extractDocumentSentences(ed.state.doc).map((s) => s.sentence);
      ed.destroy();

      if (JSON.stringify(actualSentences) === JSON.stringify(c.expectedSentences)) {
        boundaryPassed++;
      } else {
        failures.push({
          suite: "sentenceBoundary",
          caseName: c.name,
          detail: `expected=${JSON.stringify(c.expectedSentences)} actual=${JSON.stringify(actualSentences)}`,
        });
      }
    }

    const suites = {
      sanitizeCompletion: {
        passed: sanitizePassed,
        total: dataset.sanitizeCompletionCases.length,
        accuracy: sanitizePassed / dataset.sanitizeCompletionCases.length,
      },
      grammarParse: {
        passed: parsePassed,
        total: dataset.grammarParseCases.length,
        accuracy: parsePassed / dataset.grammarParseCases.length,
      },
      grammarResolution: {
        passed: resolutionPassed,
        total: dataset.grammarResolutionCases.length,
        accuracy: resolutionPassed / dataset.grammarResolutionCases.length,
      },
      sentenceBoundary: {
        passed: boundaryPassed,
        total: dataset.sentenceBoundaryCases.length,
        accuracy: boundaryPassed / dataset.sentenceBoundaryCases.length,
      },
    };

    const totalCases =
      suites.sanitizeCompletion.total +
      suites.grammarParse.total +
      suites.grammarResolution.total +
      suites.sentenceBoundary.total;
    const passedCases =
      suites.sanitizeCompletion.passed +
      suites.grammarParse.passed +
      suites.grammarResolution.passed +
      suites.sentenceBoundary.passed;

    expect(totalCases).toBeGreaterThan(0);

    // Optional live Ollama evaluation (skipped unless OLLAMA_LIVE_EVAL=1)
    let liveOllama: Record<string, unknown> = { enabled: false };
    if (process.env.OLLAMA_LIVE_EVAL === "1") {
      const url = process.env.OLLAMA_URL || "http://localhost:11434";
      try {
        const resp = await fetch(`${url}/api/tags`, {
          signal: AbortSignal.timeout(3000),
        });
        liveOllama = {
          enabled: true,
          url,
          reachable: resp.ok,
          status: resp.status,
        };
      } catch (err) {
        liveOllama = {
          enabled: true,
          url,
          reachable: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    const report = {
      passedCases,
      totalCases,
      overallAccuracy: Math.round((passedCases / totalCases) * 10000) / 10000,
      suites,
      failures,
      liveOllama,
    };

    const outPath = path.join(process.cwd(), ".agents", "reports", "bench-ai-eval.json");
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  });
});
