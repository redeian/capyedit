# CapyEdit Agent Contract (`AGENTS.md`)

CapyEdit is a native, fast, WYSIWYG Markdown and code/data editor built with **Tauri 2 (Rust)**, **React 19**, **TypeScript 6**, **TipTap / ProseMirror**, **Tailwind CSS v4**, and **Vite 8**.

This file defines the repository rules, architectural invariants, and Continuous AI safety constraints that every AI coding agent must follow.

## Directory Map

- `src/App.tsx` — Root application shell, keyboard shortcuts, workspace & modal wiring
- `src/components/` — UI components (`AIChatSidebar`, `AISettingsPanel`, `GrammarFixPopover`, `GrammarReviewPanel`, `UniversalSearch`, etc.)
- `src/hooks/` — Stateful React hooks (`useWorkspace`, `useWorkspaceActions`, `useFileOps`, `useHistory`, `useOllama`, `useTheme`, `useFocusMode`, `useDocumentExport`, `useAppShortcuts`, `useTauriMenuEvents`, `useGrammarAssist`, `useInlineAutocomplete`)
- `src/lib/` — Pure TypeScript logic & exporters (`workspaceFs`, `pdf`, `word`, `pptx`, `mermaid`, `grammarAssist`, `writingAutocomplete`, `imageStorage`, `imageManager`, `gcSafety`, `diaTint`)
- `src/extensions/` — Custom TipTap / ProseMirror extensions (`GrammarAssist`, `InlineAutocomplete`, `CodeBlock`, `MermaidBlock`, `ResizableImage`, `TaskList`)
- `src-tauri/src/` — Rust Tauri backend (`lib.rs`, `main.rs`)
- `e2e/` — Playwright end-to-end specs + `e2e/tauri-mock.ts`
- `scripts/repo-health.mjs` — Deterministic repository health scanner (`npm run health`)
- `benchmarks/` — System 2 metric-driven benchmark & eval harness (`npm run bench`, `npm run bench:eval`)
- `.agents/` — Persistent repo memory (`MEMORY.md`), experiment archive (`EXPERIMENTS.md`), and bounded playbooks (`workflows/`)

## Mandatory Verification Gate

Every code change must pass before opening a PR or declaring completion:

```bash
npm run verify   # runs: oxlint --deny-warnings src && tsc -b && vitest run && vite build
```

For changes touching UI, editor behavior, keyboard shortcuts, themes, or `e2e/`, also run:

```bash
npm run test     # runs Playwright E2E suite against localhost:1420 (chromium)
```

For performance, bundle-size, or AI accuracy optimization work (System 2), also run:

```bash
npm run bench:eval -- --run --build --with-verify --target=<metricKey>
```

> **TypeScript note:** Use `tsc -b` (never `tsc -b --noEmit`, which fails with TS5072). `noEmit: true` is already enabled in `tsconfig.app.json` and `tsconfig.node.json`.

## Architectural Invariants & Design Guardrails

1. **Theme & Design System Integrity:** Preserve all 3 base themes (`.theme-light`, `.theme-dark`, `.theme-green`) and CSS custom properties / Dia tint tokens in `src/index.css`. Never replace semantic theme variables (`--bg-primary`, `--surface`, `--text-primary`, `--accent`, `--glass-*`, etc.) with hardcoded generic Tailwind colors.
2. **Shared Document History:** Preserve shared document-level undo/redo across Visual (WYSIWYG) and Source modes via `src/hooks/useHistory.ts`.
3. **Image Storage & GC Safety:** Preserve content-addressable image storage (`src/lib/imageStorage.ts`, `src/lib/imageManager.ts`) and garbage-collection safety checks (`src/lib/gcSafety.ts`).
4. **Playwright / Browser Runtime Compatibility:** Never assume `window.__TAURI_INTERNALS__` always exists without a safe fallback or mock compatibility in `e2e/tauri-mock.ts`.
5. **Generated Assets:** Do not refactor `src/lib/fonts.data.ts` (embedded Thai Sarabun font data for `pdfmake`); track its bundle impact separately rather than as a LOC hotspot.

## Engineering Principles & Dependency Management

1. **KISS & YAGNI:** Prefer the simplest, clearest solution that solves the concrete problem. Avoid speculative abstractions, unnecessary wrapper layers, or premature indirection.
2. **DRY (Rule of Three, Balanced with KISS):** Never copy-paste business logic, validation, prompt builders, or styling across files. Extract shared pure logic into `src/lib/` and shared stateful logic into `src/hooks/` once a pattern recurs (2–3+ sites), without forcing unrelated code into tightly coupled abstractions.
3. **Shared Components First:** Before creating a new UI component (popover, modal, menu, button, toolbar, panel, toast), inspect `src/components/` for an existing reusable component or extract a shared primitive. Keep presentation decoupled from feature-specific state and style strictly with semantic CSS tokens from `src/index.css`.
4. **Dependency Management:**
   - Do not add new npm or Cargo dependencies when standard Web/Node/Rust APIs or existing packages in `package.json` / `src-tauri/Cargo.toml` suffice.
   - Prefer tree-shakeable imports and dynamic `import()` for heavy libraries (`mermaid`, `pdfmake`, `docx`, `pptxgenjs`, `highlight.js`).
   - Prune unused dependencies and isolate dependency upgrades into dedicated PRs separate from feature or refactor work.

## Continuous AI Safety Rules

1. **Read memory first:** Inspect `.agents/MEMORY.md` and run `npm run health -- --json` before choosing work.
2. **One scoped task per run:** Pick at most **1** focused task per maintenance run so diffs remain small, reviewable, and easy to revert.
3. **Draft PRs only:** Never push directly to `main` or auto-merge. Propose changes on a dedicated branch / Draft PR for human review.
4. **Never weaken the oracle:** Never relax assertions, skip tests, disable lint rules, or lower thresholds to make checks pass.
5. **Log every run:** Append a concise row to `.agents/MEMORY.md` under **Maintenance Run Log** describing what changed, what checks ran, and any lessons learned.
