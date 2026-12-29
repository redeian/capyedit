#!/usr/bin/env node

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runBenchmarks } from "./run-benchmarks.mjs";

const ROOT = process.cwd();

const METRIC_SPECS = [
  {
    key: "bundle.mainEntryRawBytes",
    label: "Main JS Raw",
    unit: "bytes",
    direction: "lower",
    improveMinRel: 0.02,
    improveMinAbs: 1024,
    regressMaxRel: 0.02,
    regressMinAbs: 1024,
    get: (r) => r.bundle?.mainEntry?.rawBytes ?? 0,
  },
  {
    key: "bundle.mainEntryGzipBytes",
    label: "Main JS Gzip",
    unit: "bytes",
    direction: "lower",
    improveMinRel: 0.02,
    improveMinAbs: 512,
    regressMaxRel: 0.02,
    regressMinAbs: 512,
    get: (r) => r.bundle?.mainEntry?.gzipBytes ?? 0,
  },
  {
    key: "bundle.totalJsGzipBytes",
    label: "Total JS Gzip",
    unit: "bytes",
    direction: "lower",
    improveMinRel: 0.02,
    improveMinAbs: 512,
    regressMaxRel: 0.02,
    regressMinAbs: 512,
    get: (r) => r.bundle?.totalJsGzipBytes ?? 0,
  },
  {
    key: "editorPerf.extractCompletionContextMs",
    label: "extractCompletionContext (median)",
    unit: "ms",
    direction: "lower",
    improveMinRel: 0.05,
    improveMinAbs: 0.2,
    regressMaxRel: 0.15,
    regressMinAbs: 0.5,
    get: (r) => r.editorPerf?.extractCompletionContext?.medianMs ?? 0,
  },
  {
    key: "editorPerf.extractRecentSentenceMs",
    label: "extractRecentSentence (median)",
    unit: "ms",
    direction: "lower",
    improveMinRel: 0.05,
    improveMinAbs: 0.2,
    regressMaxRel: 0.15,
    regressMinAbs: 0.5,
    get: (r) => r.editorPerf?.extractRecentSentence?.medianMs ?? 0,
  },
  {
    key: "editorPerf.extractDocumentSentencesMs",
    label: "extractDocumentSentences (median)",
    unit: "ms",
    direction: "lower",
    improveMinRel: 0.05,
    improveMinAbs: 0.2,
    regressMaxRel: 0.15,
    regressMinAbs: 0.5,
    get: (r) => r.editorPerf?.extractDocumentSentences?.medianMs ?? 0,
  },
  {
    key: "editorPerf.universalSearchMs",
    label: "runUniversalSearch (median)",
    unit: "ms",
    direction: "lower",
    improveMinRel: 0.05,
    improveMinAbs: 0.2,
    regressMaxRel: 0.15,
    regressMinAbs: 0.5,
    get: (r) => r.editorPerf?.universalSearch?.medianMs ?? 0,
  },
  {
    key: "aiEval.overallAccuracy",
    label: "AI Golden Accuracy",
    unit: "ratio",
    direction: "higher",
    improveMinRel: 0,
    improveMinAbs: 0.005,
    regressMaxRel: 0,
    regressMinAbs: 0.0001,
    get: (r) => r.aiEval?.overallAccuracy ?? 0,
  },
];

function formatValue(value, unit) {
  if (unit === "bytes") {
    if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(2)} MB`;
    if (value >= 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${value} B`;
  }
  if (unit === "ms") return `${value.toFixed(2)} ms`;
  return `${(value * 100).toFixed(2)}%`;
}

function formatDelta(delta, relPct, unit) {
  const sign = delta > 0 ? "+" : "";
  if (unit === "bytes") {
    return `${sign}${Math.round(delta)} B (${sign}${relPct.toFixed(2)}%)`;
  }
  if (unit === "ms") {
    return `${sign}${delta.toFixed(2)} ms (${sign}${relPct.toFixed(2)}%)`;
  }
  return `${sign}${(delta * 100).toFixed(2)} pp`;
}

export function evaluateCandidate(baseline, candidate, { target = "all" } = {}) {
  const targetKeys =
    target === "all"
      ? null
      : new Set(
          target
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        );

  const metricsTable = [];
  const improvements = [];
  const regressions = [];

  for (const spec of METRIC_SPECS) {
    const baseVal = spec.get(baseline);
    const candVal = spec.get(candidate);
    const delta = candVal - baseVal;
    const rel = baseVal > 0 ? delta / baseVal : 0;
    const relPct = rel * 100;

    let status = "neutral";

    if (spec.direction === "higher") {
      if (delta < -spec.regressMinAbs) {
        status = "regression";
      } else if (delta >= spec.improveMinAbs) {
        status = "improved";
      }
    } else {
      // Lower is better
      const absIncrease = delta;
      const absReduction = -delta;
      const relIncrease = rel;
      const relReduction = -rel;

      if (absIncrease > spec.regressMinAbs && relIncrease > spec.regressMaxRel) {
        status = "regression";
      } else if (
        absReduction >= spec.improveMinAbs &&
        relReduction >= spec.improveMinRel
      ) {
        status = "improved";
      }
    }

    const entry = {
      key: spec.key,
      label: spec.label,
      unit: spec.unit,
      baseline: baseVal,
      candidate: candVal,
      delta,
      relPct: Math.round(relPct * 100) / 100,
      status,
    };
    metricsTable.push(entry);

    if (status === "regression") {
      regressions.push(entry);
    } else if (status === "improved" && (!targetKeys || targetKeys.has(spec.key))) {
      improvements.push(entry);
    }
  }

  let verdict = "NEUTRAL";
  let reason = "No target metric cleared improvement thresholds without regressions.";

  if (regressions.length > 0) {
    verdict = "DISCARD";
    reason = `Regression gate triggered on: ${regressions.map((r) => r.key).join(", ")}`;
  } else if (improvements.length > 0) {
    verdict = "KEEP";
    reason = `Improved target metric(s): ${improvements.map((i) => i.key).join(", ")}`;
  }

  return {
    verdict,
    target,
    reason,
    improvements,
    regressions,
    metricsTable,
  };
}

function renderEvalMarkdown(result) {
  const lines = [];
  lines.push(`# Autoresearch Evaluation Verdict: **${result.verdict}**`);
  lines.push("");
  lines.push(`- **Target:** \`${result.target}\``);
  lines.push(`- **Reason:** ${result.reason}`);
  lines.push("");
  lines.push("| Metric | Baseline | Candidate | Delta | Status |");
  lines.push("| :--- | ---: | ---: | ---: | :--- |");
  for (const m of result.metricsTable) {
    lines.push(
      `| \`${m.key}\` | ${formatValue(m.baseline, m.unit)} | ${formatValue(m.candidate, m.unit)} | ${formatDelta(m.delta, m.relPct, m.unit)} | ${m.status} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

function appendExperimentRecord({ result, hypothesis, verifyPassed }) {
  const expPath = path.join(ROOT, ".agents", "EXPERIMENTS.md");
  if (!existsSync(expPath)) return;

  const focusMetric =
    result.regressions[0] ??
    result.improvements[0] ??
    result.metricsTable.find((m) => m.key === result.target) ??
    result.metricsTable[0];

  const today = new Date().toISOString().slice(0, 10);
  let branch = "local";
  try {
    branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // ignore
  }

  const cleanHypothesis = (hypothesis || "Unspecified optimization experiment").replace(/\|/g, "/");
  const row = `| ${today} | \`${result.target}\` | ${cleanHypothesis} | ${formatValue(focusMetric.baseline, focusMetric.unit)} | ${formatValue(focusMetric.candidate, focusMetric.unit)} | ${formatDelta(focusMetric.delta, focusMetric.relPct, focusMetric.unit)} | ${verifyPassed === null ? "skipped" : verifyPassed ? "passed" : "failed"} | **${result.verdict}** | \`${branch}\` | ${result.reason.replace(/\|/g, "/")} |\n`;
  const existing = readFileSync(expPath, "utf8");
  writeFileSync(expPath, existing + row, "utf8");
}

function runSelfTest() {
  const base = {
    bundle: {
      mainEntry: { name: "index-test.js", rawBytes: 3_000_000, gzipBytes: 1_400_000 },
      totalJsGzipBytes: 3_000_000,
    },
    editorPerf: {
      extractCompletionContext: { medianMs: 12.0 },
      extractRecentSentence: { medianMs: 1.5 },
      extractDocumentSentences: { medianMs: 4.0 },
      universalSearch: { medianMs: 8.0 },
    },
    aiEval: { overallAccuracy: 1.0 },
  };

  const clone = (x) => JSON.parse(JSON.stringify(x));

  // 1. KEEP on bundle shrink (>2%)
  const bundleBetter = clone(base);
  bundleBetter.bundle.mainEntry.rawBytes = 2_400_000;
  bundleBetter.bundle.mainEntry.gzipBytes = 1_100_000;
  assert.equal(
    evaluateCandidate(base, bundleBetter, { target: "bundle.mainEntryGzipBytes" }).verdict,
    "KEEP",
  );

  // 2. KEEP on editor perf speedup (>5% and >=0.2ms)
  const perfBetter = clone(base);
  perfBetter.editorPerf.extractCompletionContext.medianMs = 3.0;
  assert.equal(
    evaluateCandidate(base, perfBetter, { target: "editorPerf.extractCompletionContextMs" }).verdict,
    "KEEP",
  );

  // 3. KEEP on AI accuracy improvement (+0.02)
  const baseLowAcc = clone(base);
  baseLowAcc.aiEval.overallAccuracy = 0.9;
  const aiBetter = clone(base);
  aiBetter.aiEval.overallAccuracy = 0.95;
  assert.equal(
    evaluateCandidate(baseLowAcc, aiBetter, { target: "aiEval.overallAccuracy" }).verdict,
    "KEEP",
  );

  // 4. DISCARD on AI accuracy drop even when bundle got smaller (anti-reward-hacking)
  const hacked = clone(bundleBetter);
  hacked.aiEval.overallAccuracy = 0.95;
  assert.equal(evaluateCandidate(base, hacked, { target: "all" }).verdict, "DISCARD");

  // 5. DISCARD on bundle bloat (>2%)
  const bloated = clone(base);
  bloated.bundle.mainEntry.gzipBytes = 1_500_000;
  assert.equal(evaluateCandidate(base, bloated, { target: "all" }).verdict, "DISCARD");

  // 6. DISCARD on perf regression (>15% and >0.5ms)
  const slow = clone(base);
  slow.editorPerf.universalSearch.medianMs = 11.0;
  assert.equal(evaluateCandidate(base, slow, { target: "all" }).verdict, "DISCARD");

  // 7. NEUTRAL on tiny jitter (<0.5ms / <2%)
  const jitter = clone(base);
  jitter.editorPerf.extractRecentSentence.medianMs = 1.85; // +0.35ms < 0.5ms floor
  jitter.bundle.mainEntry.gzipBytes = 1_395_000; // < 2%
  assert.equal(evaluateCandidate(base, jitter, { target: "all" }).verdict, "NEUTRAL");

  process.stdout.write("System 2 evaluator self-test: 7/7 scenarios passed.\n");
}

function main() {
  const args = process.argv.slice(2);
  const flagSet = new Set(args);

  if (flagSet.has("--self-test")) {
    runSelfTest();
    return;
  }

  const targetArg = args.find((a) => a.startsWith("--target="));
  const target = targetArg ? targetArg.slice("--target=".length) : "all";
  const hypothesisArg = args.find((a) => a.startsWith("--hypothesis="));
  const hypothesis = hypothesisArg ? hypothesisArg.slice("--hypothesis=".length) : "";

  let verifyPassed = null;
  if (flagSet.has("--with-verify")) {
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    try {
      execFileSync(npmCmd, ["run", "verify"], { cwd: ROOT, stdio: "inherit" });
      verifyPassed = true;
    } catch {
      verifyPassed = false;
      const failedResult = {
        verdict: "DISCARD",
        target,
        reason: "Mandatory `npm run verify` gate failed.",
        improvements: [],
        regressions: [],
        metricsTable: [],
      };
      if (flagSet.has("--json")) {
        process.stdout.write(`${JSON.stringify(failedResult, null, 2)}\n`);
      } else {
        process.stdout.write(renderEvalMarkdown(failedResult));
      }
      process.exit(1);
    }
  }

  const baselinePath = path.join(ROOT, "benchmarks", "baseline.json");
  if (!existsSync(baselinePath)) {
    throw new Error("Missing benchmarks/baseline.json — run `npm run bench:baseline` first.");
  }
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));

  const candidate = flagSet.has("--run")
    ? runBenchmarks({ runBuild: flagSet.has("--build"), saveBaseline: false })
    : JSON.parse(
        readFileSync(path.join(ROOT, ".agents", "reports", "bench-latest.json"), "utf8"),
      );

  const result = evaluateCandidate(baseline, candidate, { target });

  if (flagSet.has("--record")) {
    appendExperimentRecord({ result, hypothesis, verifyPassed });
  }

  if (flagSet.has("--json")) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    process.stdout.write(renderEvalMarkdown(result));
  }

  if (result.verdict === "DISCARD") {
    process.exit(1);
  }
  if (flagSet.has("--require-keep") && result.verdict !== "KEEP") {
    process.exit(2);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
