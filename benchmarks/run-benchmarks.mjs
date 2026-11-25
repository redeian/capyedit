#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { collectBundleMetrics } from "./bundle-metrics.mjs";

const ROOT = process.cwd();

function getGitCommit() {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "unknown";
  }
}

function runVitestRunners() {
  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  execFileSync(
    npxCmd,
    ["vitest", "run", "--config", "benchmarks/vitest.bench-runner.config.ts"],
    {
      cwd: ROOT,
      stdio: "pipe",
      encoding: "utf8",
    },
  );
}

function readJsonReport(relPath) {
  const fullPath = path.join(ROOT, relPath);
  if (!existsSync(fullPath)) {
    throw new Error(`Expected benchmark sub-report at ${relPath}`);
  }
  return JSON.parse(readFileSync(fullPath, "utf8"));
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function renderScorecard(report) {
  const lines = [];
  lines.push("# CapyEdit System 2 Benchmark Scorecard");
  lines.push("");
  lines.push(`- **Generated:** ${report.generatedAt}`);
  lines.push(`- **Git Commit:** \`${report.gitCommit}\``);
  lines.push("");

  lines.push("## 1. Bundle Metrics");
  if (report.bundle.mainEntry) {
    lines.push(
      `- Main JS chunk (\`${report.bundle.mainEntry.name}\`): **${formatBytes(report.bundle.mainEntry.rawBytes)}** raw / **${formatBytes(report.bundle.mainEntry.gzipBytes)}** gzip`,
    );
  }
  lines.push(
    `- Total JS: **${formatBytes(report.bundle.totalJsRawBytes)}** raw / **${formatBytes(report.bundle.totalJsGzipBytes)}** gzip (${report.bundle.chunkCount} chunks)`,
  );
  lines.push("");

  lines.push("## 2. Editor Performance (Large Document)");
  lines.push(
    `- Document size: **${report.editorPerf.docWordCount.toLocaleString()} words**, Heap: **${report.editorPerf.heapUsedMb} MB**`,
  );
  lines.push("");
  lines.push("| Operation | Median | p95 | Iterations |");
  lines.push("| :--- | ---: | ---: | ---: |");
  for (const [label, stats] of [
    ["`extractCompletionContext`", report.editorPerf.extractCompletionContext],
    ["`extractRecentSentence`", report.editorPerf.extractRecentSentence],
    ["`extractDocumentSentences`", report.editorPerf.extractDocumentSentences],
    ["`runUniversalSearch` (250 notes)", report.editorPerf.universalSearch],
  ]) {
    lines.push(`| ${label} | ${stats.medianMs} ms | ${stats.p95Ms} ms | ${stats.iterations} |`);
  }
  lines.push("");

  lines.push("## 3. AI Golden Eval");
  lines.push(
    `- Overall Accuracy: **${(report.aiEval.overallAccuracy * 100).toFixed(2)}%** (${report.aiEval.passedCases}/${report.aiEval.totalCases} cases)`,
  );
  lines.push("");
  lines.push("| Suite | Passed | Accuracy |");
  lines.push("| :--- | ---: | ---: |");
  for (const [name, suite] of Object.entries(report.aiEval.suites)) {
    lines.push(
      `| \`${name}\` | ${suite.passed}/${suite.total} | ${(suite.accuracy * 100).toFixed(1)}% |`,
    );
  }
  lines.push("");

  return lines.join("\n");
}

export function runBenchmarks({ runBuild = false, saveBaseline = false } = {}) {
  const bundle = collectBundleMetrics(ROOT, { runBuild });
  runVitestRunners();
  const editorPerf = readJsonReport(".agents/reports/bench-editor-perf.json");
  const aiEval = readJsonReport(".agents/reports/bench-ai-eval.json");

  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    gitCommit: getGitCommit(),
    bundle,
    editorPerf,
    aiEval,
  };

  const latestPath = path.join(ROOT, ".agents", "reports", "bench-latest.json");
  mkdirSync(path.dirname(latestPath), { recursive: true });
  writeFileSync(latestPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  if (saveBaseline) {
    const baselinePath = path.join(ROOT, "benchmarks", "baseline.json");
    writeFileSync(baselinePath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }

  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = new Set(process.argv.slice(2));
  const report = runBenchmarks({
    runBuild: args.has("--build"),
    saveBaseline: args.has("--save-baseline"),
  });

  if (args.has("--json")) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(renderScorecard(report));
  }
}
