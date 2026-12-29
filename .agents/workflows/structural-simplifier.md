# Workflow: Structural Simplifier

> **Goal:** Gradually reduce complexity in oversized files without changing runtime behavior.

## Inputs & Preconditions

1. Read `AGENTS.md` and `.agents/MEMORY.md`.
2. Run `npm run health -- --json` and inspect `hotspots`.
3. Select **1** file with `lines >= 800` (prioritizing `severity: "critical"`). Never touch `src/lib/fonts.data.ts`.

## Procedure

1. Create a dedicated branch (`chore/simplify-<module>-YYYYMMDD`).
2. Read the target file and check for **duplicated logic or UI** across related files (`src/components/`, `src/hooks/`, `src/lib/`) as well as oversized responsibilities.
3. Identify **one** cohesive responsibility that can be extracted or unified cleanly:
   - Pure helper/logic -> `src/lib/`
   - Stateful logic -> `src/hooks/`
   - Reusable UI -> shared primitive or reusable component in `src/components/` (decoupled from feature state, styled via `src/index.css` tokens)
4. Apply **KISS**: keep the extracted API simple and direct without speculative wrappers; keep public props/APIs of callers clean and typechecked.
5. Add dedicated unit tests (`*.test.ts` or `*.test.tsx`) covering the extracted or shared logic.
6. Run `npm run verify` and `npm run test` (Playwright E2E).

## Guardrails

- **Max scope:** 1 extraction or deduplication per run; do not refactor unrelated files.
- **KISS & DRY balance:** Unify genuinely repeated code/UI, but never force unrelated behaviors into a convoluted shared abstraction.
- **Zero behavior drift:** Existing tests must pass without relaxing or deleting assertions.
- **Output:** Open a **Draft PR** summarizing LOC before/after, extracted/shared module path, and verification results. Append a row to `.agents/MEMORY.md`.
