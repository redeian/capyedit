# CapyEdit System 2 Experiment Archive

> Persistent evolutionary archive (inspired by *Darwin Gödel Machine* & Karpathy's *autoresearch*). Every optimization attempt must record its hypothesis, measured delta, verification status, and `KEEP` / `DISCARD` / `NEUTRAL` verdict so future runs learn from both wins and failed mutations.

## Baseline Reference (`benchmarks/baseline.json`)

- **Captured:** 2026-11-25 (`npm run bench:baseline`, commit `daa34e7`)
- **Main JS Bundle (`index-CqpE4eiB.js`):** 3.23 MB raw (`3,382,596 B`) / 1.37 MB gzip (`1,433,804 B`)
- **Total JS Gzip:** 3.47 MB (`3,639,375 B`, 26 chunks)
- **Editor Perf (42,563-word doc / 250 notes, Heap 67.74 MB):**
  - `extractCompletionContext`: 0.08 ms median (0.21 ms p95)
  - `extractRecentSentence`: 0.00 ms median (0.01 ms p95)
  - `extractDocumentSentences`: 0.42 ms median (1.08 ms p95)
  - `runUniversalSearch`: 0.29 ms median (0.48 ms p95)
- **AI Golden Eval (`overallAccuracy`):** 96.15% (`25/26` cases — 1 real Thai sentence-boundary gap: spaceless Thai sentences are counted as 1 whitespace word and skipped by `words < 2` in `grammarAssist.ts`)

## Experiment Log

| Date | Target | Hypothesis | Baseline | Candidate | Delta | Verify | Verdict | Commit / Branch | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-11-25 | `bundle.mainEntryGzipBytes` | Lazy-load PdfPreview in AISettingsPanel to split 1.59 MB fonts.data.ts out of main entry chunk | 1.37 MB | - | - | failed | **DISCARD** | `main` | Reverted: `AISettingsPanel.test.tsx:58` expects synchronous `Live PDF export preview` render; needs async test or lazy `fonts.data.ts` injection inside `PdfPreview`. |
| 2026-11-25 | `bundle.mainEntryGzipBytes` | Lazy-load SourceCodeEditor in App.tsx to split highlight.js out of main entry chunk | 1.37 MB | 1.08 MB | -299087 B (-20.86%) | passed | **KEEP** | `main` | Improved target metric(s): bundle.mainEntryGzipBytes |
| 2026-11-25 | `bundle.totalJsGzipBytes` | Use highlight.js/lib/common instead of full 190-language bundle in SourceCodeEditor | 3.47 MB | 3.23 MB | -252844 B (-6.95%) | passed | **KEEP** | `main` | Improved target metric(s): bundle.totalJsGzipBytes |
