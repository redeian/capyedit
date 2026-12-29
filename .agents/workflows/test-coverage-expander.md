# Workflow: Test Coverage Expander

> **Goal:** Close unit and integration test gaps on untested modules and low-coverage branches.

## Inputs & Preconditions

1. Read `AGENTS.md` and `.agents/MEMORY.md`.
2. Run `npm run health -- --json` and inspect `untestedModules`.
3. Optionally run `npm run test:coverage` to identify critical branches lacking coverage.
4. Select **1** untested module or 1 under-tested high-risk module (e.g., `useHistory`, `useGrammarAssist`, `src/lib/*`, `src/extensions/*`).

## Procedure

1. Create a dedicated branch (`test/cover-<module>-YYYYMMDD`).
2. Read the target module thoroughly, including edge cases, error paths, timers/abort signals, and Tauri/browser fallbacks.
3. Add a colocated `<module>.test.ts` or `<module>.test.tsx` test file (or expand existing tests) covering normal paths, boundary cases, and failure modes.
4. Do **not** modify production code unless you uncover a verifiable bug — if you do, document it clearly or leave it for a separate focused fix PR.
5. Run `npm run verify`.

## Guardrails

- **No tautological tests:** Test observable behavior and edge cases, not mocked implementation details alone.
- **Clean mocks:** Follow existing Vitest + `src/test/setup.ts` patterns and keep `oxlint --deny-warnings src` clean.
- **Output:** Open a **Draft PR** listing added test cases and verification output, then update `.agents/MEMORY.md`.
