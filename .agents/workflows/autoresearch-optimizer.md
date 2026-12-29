# Workflow: Autoresearch Evolutionary Optimizer (System 2)

> **Goal:** Improve speed, memory efficiency, bundle size, or AI accuracy via a closed-loop, metric-driven hypothesis → mutate → verify → evaluate → `KEEP` / `DISCARD` cycle.

## Inputs & Preconditions

1. Read `AGENTS.md`, `.agents/MEMORY.md`, and `.agents/EXPERIMENTS.md`.
2. Ensure `benchmarks/baseline.json` exists (if missing, run `npm run bench:baseline`).
3. Pick **1** numeric target key from `benchmarks/evaluate.mjs`:
   - `bundle.mainEntryRawBytes` / `bundle.mainEntryGzipBytes` / `bundle.totalJsGzipBytes`
   - `editorPerf.extractCompletionContextMs` / `editorPerf.extractRecentSentenceMs` / `editorPerf.extractDocumentSentencesMs` / `editorPerf.universalSearchMs`
   - `aiEval.overallAccuracy`

## Bounded Loop Procedure (Max 3–5 Iterations per Run)

1. Create a dedicated optimization branch (`perf/<target>-YYYYMMDD` or `eval/<target>-YYYYMMDD`).
2. Check `.agents/EXPERIMENTS.md` so you do not repeat a previously discarded hypothesis.
3. Formulate **1** concrete, minimal hypothesis respecting **KISS / DRY / Dependency Management** in `AGENTS.md`.
4. Apply the change to production code (never weaken tests or edit `benchmarks/datasets/ai-golden.json` to inflate scores).
5. Run the combined correctness + optimization gate:
   - `npm run bench:eval -- --run --build --with-verify --target=<metricKey> --require-keep --record --hypothesis="<short summary>"`
   - (Omit `--build` if optimizing pure editor/AI logic rather than bundle chunking, or keep `--build` for full verification.)
6. Act strictly on the verdict:
   - **`KEEP` (exit 0):** Commit the improvement cleanly (`git commit`) and optionally run another small iteration if within the 3–5 iteration budget.
   - **`DISCARD` (exit 1) or `NEUTRAL` (exit 2):** Immediately revert the candidate code edits (`git checkout -- src/`), keeping only the logged row in `.agents/EXPERIMENTS.md`, then formulate a different hypothesis or stop.
7. Before opening a **Draft PR**, run `npm run verify` and `npm run test` (Playwright E2E), refresh `benchmarks/baseline.json` ONLY inside the reviewed PR if approved, and log the net result in `.agents/MEMORY.md`.

## Anti-Reward-Hacking Guardrails

- **Never game the benchmark:** Do not delete cases from `benchmarks/datasets/ai-golden.json`, reduce workload sizes in `editor-perf.runner.ts`, skip `npm run verify`, or add lazy placeholders that break runtime behavior.
- **No quality/speed trade-off traps:** `evaluate.mjs` automatically `DISCARD`s any candidate whose `aiEval.overallAccuracy` drops or whose bundle/perf regresses past threshold, even if the primary target improved.
- **Draft PRs only:** Never auto-merge to `main`.
