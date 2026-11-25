# CapyEdit Persistent Agent Memory

> Shared cross-session memory for Continuous AI agents operating on `capyedit`. Read this file before starting any maintenance or optimization run, and append an entry to the **Maintenance Run Log** when finished.

## Baseline Snapshot

- **Established:** 2026-11-25 (System 1 initialization via `npm run health`)
- **Verification Gate (`npm run verify`):** `oxlint --deny-warnings src` (0 warnings, 0 errors), `tsc -b`, `vitest run` (73 files / 731 tests), `vite build`
- **E2E Suite:** 8 Playwright spec files in `e2e/` using `e2e/tauri-mock.ts` (39/39 tests passing)
- **File Size Hotspots:** 17 files >= 500 LOC (6 critical >= 1,000 LOC, 11 warning 500–999 LOC)
- **Untested Modules (`src/lib/`, `src/hooks/`, `src/extensions/`):** 7 modules without colocated `*.test.ts(x)` (`useHermes.ts`, `pdfThemeStyles.ts`, `useWysiwygEditor.ts`, `pdfThemes.ts`, `MermaidBlock.ts`, `TaskList.ts`, `ResizableImage.ts`)
- **Doc Drift:** `PRD.md` is 106 commits behind `HEAD` (last updated 2026-08-22); `CHANGELOG.md` is 103 commits behind `HEAD` (last updated 2026-08-22)
- **Main JS Bundle (`dist/assets/index-Bqc0Uy7U.js`):** 3.23 MB (3,382,596 bytes; over 1.00 MB limit — prime candidate for System 2 bundle optimization)
- **Generated Data Asset:** `src/lib/fonts.data.ts` (1.59 MB embedded font data; excluded from LOC refactor targets)

## Known Architectural Hotspots

Files flagged for gradual decomposition via `structural-simplifier`:

1. `src/App.tsx` (~2,883 LOC) — Root component holding extensive state/shortcut/modal coordination
2. `src/lib/workspaceFs.ts` (~1,623 LOC) — Workspace filesystem operations
3. `src/components/AISettingsPanel.tsx` (~1,566 LOC) — AI provider & settings UI
4. `src/hooks/useWorkspace.ts` (~1,241 LOC) — Workspace state & file orchestration hook
5. `src/components/AIEditToolbar.tsx` (~1,216 LOC) — Floating AI edit/generate toolbar
6. `src/components/AIChatSidebar.tsx` (~1,129 LOC) — AI chat sidebar component

## Lessons & Rejected Patterns

- **Do not run `tsc -b --noEmit`:** TypeScript 6 rejects `--noEmit` in build mode (`TS5072`). Always use `tsc -b` (`noEmit: true` is already in `tsconfig.app.json` and `tsconfig.node.json`).
- **Do not treat `src/lib/fonts.data.ts` as a code-splitting/LOC refactor file:** It is embedded PDF font data; optimize how it is lazily loaded rather than splitting lines.
- **Preserve `e2e/tauri-mock.ts` compatibility:** Any new `@tauri-apps/*` import, command, or plugin call in `src/` must fail gracefully in browser-only Playwright mode AND be mirrored in both `src/test/setup.ts` and `e2e/tauri-mock.ts` (otherwise Playwright's fallback `export {};` breaks page load).
- **Preserve all 3 CSS themes:** `.theme-light`, `.theme-dark`, and `.theme-green` (plus Dia tint overrides) rely on CSS variables in `src/index.css`.
- **`AIEditToolbar` proximity fading:** The collapsed selection toolbar intentionally stays at `opacity: 0; pointer-events: none` until `window.mousemove` enters within 10px of `collapsedToolbarRef`. In Playwright E2E, call `page.mouse.move` onto the target button before asserting visibility or clicking.
- **Known shortcut collision (`src/App.tsx:2080-2092`):** `mod && e.shiftKey && (e.key === "/" || e.key === "?")` is bound to `handleToggleAiPanel()` before the `e.key === "?"` branch for `setShortcutsHelpOpen(true)`, so `Cmd+?` opens the AI Assistant panel instead of Keyboard Shortcuts unless reordered.

## Maintenance Run Log

| Date | Workflow | Target | Result | PR / Commit | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-11-25 | system-1-init | Repo foundation | Passed | local setup | Added `AGENTS.md`, `scripts/repo-health.mjs`, `npm run verify`, 4 playbooks, and GitHub Actions CI + weekly health workflows; fixed 4 `oxlint` unused-var warnings. |
| 2026-11-25 | system-1-principles | `AGENTS.md`, workflows, `repo-health.mjs` | Passed | local setup | Added KISS/YAGNI, DRY, Shared Components First, and Dependency Management rules; updated `structural-simplifier.md`; added `dependency-hygiene.md` and dependency scanning in `repo-health.mjs`. |
| 2026-11-25 | test-coverage-expander | `src/lib/slug.ts` | Passed | pilot run | Added `src/lib/slug.test.ts` (4 tests); `npm run verify` passed (71/71 files, 725 tests); `untestedModules` dropped 8 -> 7. |
| 2026-11-25 | ci-doctor | `e2e/*.spec.ts` (5 specs, 10 tests) | Passed (38/38 E2E) | pilot run | Updated `ai-toolbar`, `basic`, `recent-files`, `slash-menu`, and `tasklist-and-copy` E2E specs to match unified AI sidebar, collapsed Recent drawer, current Settings menu, and `AIEditToolbar` mouse-proximity fading. `npm run test` (38/38) and `npm run verify` (71/71 files, 725 tests) both passed. |
| 2026-11-25 | system-2-init | `benchmarks/`, `.agents/EXPERIMENTS.md`, `docs/continuous-ai-system2.md` | Passed | local setup | Built System 2 closed-loop benchmark & evaluator (`bench:test` 7/7 passed, `bench:baseline` captured: 3.23 MB raw / 1.37 MB gzip main chunk, 42,563-word perf timings, 96.15% [25/26] AI golden accuracy — surfacing a real spaceless-Thai sentence-count gap in `grammarAssist.ts`). |
| 2026-11-25 | autoresearch-optimizer | `bundle.mainEntryGzipBytes` & `bundle.totalJsGzipBytes` (`App.tsx`, `SourceCodeEditor.tsx`) | Passed (2 KEEP, 1 DISCARD) | local loop | Iter 1 (`React.lazy` on `PdfPreview`) DISCARDED due to sync assertion in `AISettingsPanel.test.tsx`; Iter 2 (`React.lazy` `SourceCodeEditor`) & Iter 3 (`highlight.js/lib/common`) KEPT — main chunk `3.23 MB -> 2.36 MB` raw (`-26.81%`), `1.37 MB -> 1.08 MB` gzip (`-20.86%`), total JS gzip `3.47 MB -> 3.23 MB` (`-6.95%`), `verify` (71/71) + E2E (38/38) passed. |
| 2026-11-25 | feat-source-highlight | `RawProseMirrorEditor`, `syntaxHighlight.ts`, `RawMarkdownHighlight.ts` | Passed (73/73 unit, 39/39 E2E) | local feature | Added live Markdown + fenced code block syntax highlighting in Source mode reusing `sharedLowlight` (`common`) and `.hljs-*` theme styles (+~740 B gzip); `verify`, `test` (39/39), and `bench:eval` all passed. |
