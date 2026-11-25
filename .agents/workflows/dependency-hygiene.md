# Workflow: Dependency Hygiene

> **Goal:** Keep `package.json` and `src-tauri/Cargo.toml` minimal, secure, tree-shaken, and free of unused or bloated eager dependencies.

## Inputs & Preconditions

1. Read `AGENTS.md` and `.agents/MEMORY.md`.
2. Run `npm run health -- --json` and inspect `dependencies` and `bundle`.
3. Check for outdated/vulnerable packages (`npm outdated` / `npm audit --omit=dev` / `cargo audit` if available).

## Procedure

1. Create a dedicated branch (`chore/deps-<scope>-YYYYMMDD`).
2. Pick **1** focused dependency improvement:
   - Remove a confirmed unused runtime dependency from `package.json` or `src-tauri/Cargo.toml` (verify both `src/` and `e2e/` and `src-tauri/src/` before removing).
   - Convert an eager heavy-library import (`mermaid`, `pdfmake`, `docx`, `pptxgenjs`, `highlight.js`) into a clean lazy `import()` or narrower import path.
   - Upgrade **1** cohesive dependency group (patch/minor or security fix) isolated from any feature or refactor changes.
3. Run `npm run verify` and `npm run test` (Playwright E2E) to verify bundle build, typecheck, and runtime behavior.

## Guardrails

- **No silent peer-dependency breakage:** Confirm indirect/peer requirements (e.g. `@tiptap/pm` for TipTap extensions) before pruning any package.
- **Keep upgrades isolated:** Never mix dependency bumps with feature or refactor changes in the same PR.
- **Output:** Open a **Draft PR** noting bundle/dependency delta and verification results, then append a row to `.agents/MEMORY.md`.
