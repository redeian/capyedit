import { describe, it, expect } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { extractCompletionContext } from "../src/lib/writingAutocomplete";
import { extractRecentSentence, extractDocumentSentences } from "../src/lib/grammarAssist";
import { runUniversalSearch, type UniversalSearchNote } from "../src/lib/universalSearch";

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function p95(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return sorted[idx];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function measure(fn: () => void, warmup: number, iterations: number) {
  for (let i = 0; i < warmup; i++) fn();
  const samples: number[] = [];
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    fn();
    samples.push(performance.now() - start);
  }
  return {
    iterations,
    medianMs: round2(median(samples)),
    p95Ms: round2(p95(samples)),
  };
}

function buildLargeDocumentJson() {
  const content: Array<Record<string, unknown>> = [];
  const sampleSentences =
    "CapyEdit is a native Markdown editor built with Tauri and ProseMirror for writers and engineers. " +
    "It maintains shared undo history across visual and source views while keeping startup fast and memory lean. " +
    "Incremental indexing, surgical document diffs, and local AI writing assistance help authors iterate rapidly. ";

  for (let section = 1; section <= 20; section++) {
    content.push({
      type: "heading",
      attrs: { level: section % 3 === 1 ? 1 : section % 3 === 2 ? 2 : 3 },
      content: [{ type: "text", text: `Section ${section}: Architecture & Benchmarks` }],
    });

    for (let p = 0; p < 20; p++) {
      const paraText =
        `Paragraph ${section}.${p + 1}. ` +
        sampleSentences.repeat(2) +
        "Dr. Ada reviewed Fig. 2, e.g. latency traces, and confirmed steady throughput.";
      content.push({
        type: "paragraph",
        content: [{ type: "text", text: paraText }],
      });
    }

    if (section % 2 === 0) {
      content.push({
        type: "codeBlock",
        attrs: { language: "typescript" },
        content: [{ type: "text", text: `export const metric_${section} = ${section * 42};` }],
      });
    }
  }

  // Ensure the end of the document is a prose paragraph for cursor-position benchmarks.
  content.push({
    type: "paragraph",
    content: [
      {
        type: "text",
        text: "Final summary sentence confirming that the editing pipeline and grammar checks remain responsive.",
      },
    ],
  });

  return { type: "doc", content };
}

function buildSearchFixture(noteCount: number) {
  const notes: UniversalSearchNote[] = [];
  const contentByPath = new Map<string, string>();

  for (let i = 0; i < noteCount; i++) {
    const filePath = `/workspace/Project-${i % 8}/note-${i}.md`;
    const title = i === 127 ? "Architecture Performance Roadmap" : `Engineering Note ${i}`;
    notes.push({
      path: filePath,
      name: `note-${i}.md`,
      title,
      projectName: `Project-${i % 8}`,
      updatedAt: 1_700_000_000_000 + i * 1000,
    });
    contentByPath.set(
      filePath,
      `# ${title}\n\nBenchmark latency notes for module ${i}. ` +
        (i % 7 === 0 ? "Target keyword: optimization pipeline and memory budget." : "Routine changelog entry."),
    );
  }

  return { notes, contentByPath };
}

describe("System 2: Editor Performance Benchmark", () => {
  it("measures large-document editor and search performance", () => {
    const heapBefore = process.memoryUsage().heapUsed;
    const editor = new Editor({
      extensions: [StarterKit],
      content: buildLargeDocumentJson(),
    });

    const doc = editor.state.doc;
    const endPos = Math.max(1, doc.content.size - 2);
    const wordCount = doc.textBetween(0, doc.content.size, " ", " ").split(/\s+/).filter(Boolean).length;
    expect(wordCount).toBeGreaterThan(20000);

    let lastCtxLen = 0;
    const completionStats = measure(
      () => {
        const ctx = extractCompletionContext(doc, endPos);
        lastCtxLen = ctx.prefix.length;
      },
      5,
      30,
    );
    expect(lastCtxLen).toBeGreaterThan(1000);

    let lastSentenceLen = 0;
    const recentSentenceStats = measure(
      () => {
        const extracted = extractRecentSentence(doc, endPos);
        lastSentenceLen = extracted?.sentence.length ?? 0;
      },
      10,
      80,
    );
    expect(lastSentenceLen).toBeGreaterThan(20);

    let extractedCount = 0;
    const docSentencesStats = measure(
      () => {
        const list = extractDocumentSentences(doc);
        extractedCount = list.length;
      },
      3,
      20,
    );
    expect(extractedCount).toBeGreaterThan(20);

    const { notes, contentByPath } = buildSearchFixture(250);
    let searchTotal = 0;
    const searchStats = measure(
      () => {
        const res = runUniversalSearch({
          query: "optimization pipeline",
          scope: "all",
          notes,
          contentByPath,
          settings: [],
          currentFilePath: notes[0].path,
        });
        searchTotal = res.counts.all;
      },
      5,
      25,
    );
    expect(searchTotal).toBeGreaterThan(10);

    const heapAfter = process.memoryUsage().heapUsed;
    editor.destroy();

    const report = {
      docWordCount: wordCount,
      docSizeBytes: doc.content.size,
      extractCompletionContext: completionStats,
      extractRecentSentence: recentSentenceStats,
      extractDocumentSentences: docSentencesStats,
      universalSearch: searchStats,
      heapUsedMb: round2(heapAfter / (1024 * 1024)),
      heapDeltaMb: round2((heapAfter - heapBefore) / (1024 * 1024)),
    };

    const outPath = path.join(process.cwd(), ".agents", "reports", "bench-editor-perf.json");
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  });
});
