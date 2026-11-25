# Workflow: Documentation & PRD Sync

> **Goal:** Eliminate documentation drift between the codebase, `PRD.md`, and `CHANGELOG.md`.

## Inputs & Preconditions

1. Read `AGENTS.md` and `.agents/MEMORY.md`.
2. Run `npm run health -- --json` and inspect `docDrift`.
3. Proceed only if `PRD.md` or `CHANGELOG.md` is at least 3 commits behind `HEAD` (or triggered manually).

## Procedure

1. Inspect commits since the last doc update:
   - `git log <lastCommitHash>..HEAD --oneline`
   - Read changed source files/tests for any user-facing features, shortcuts, UI panels, or tech-stack changes.
2. Create a dedicated branch (`docs/sync-prd-changelog-YYYYMMDD`).
3. Update `PRD.md` (feature tables, keyboard shortcuts, AI capabilities, version/date metadata) and/or `CHANGELOG.md` (`## [Unreleased]` or current version section) **strictly using verified facts observed in code and commits**.
4. Do not invent unimplemented features, future plans, or unverified metrics.
5. Run `npm run lint && npm run typecheck` (or `npm run verify`) to confirm the repo remains clean.

## Guardrails

- **Evidence only:** Every documented feature, shortcut, or file path must exist in the current repository.
- **Preserve formatting:** Match the existing Markdown structure and tone of `PRD.md` and `CHANGELOG.md`.
- **Output:** Open a **Draft PR** referencing the commit range covered, and append a row to `.agents/MEMORY.md`.
