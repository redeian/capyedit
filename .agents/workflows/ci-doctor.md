# Workflow: CI Doctor

> **Goal:** Rapidly diagnose and fix failing verification checks (`npm run verify` or Playwright E2E) without weakening test guarantees.

## Inputs & Preconditions

1. Read `AGENTS.md` and `.agents/MEMORY.md`.
2. Capture the exact failing command and error output (`npm run verify` or `npm run test`).

## Procedure

1. Reproduce the failure locally in the smallest reliable scope first (single Vitest file, `tsc -b`, `oxlint`, or single Playwright spec).
2. Inspect recent commits (`git log -n 10 --oneline`) and read the failing source + test files to identify the root cause.
3. Apply the minimal, clean fix that addresses the underlying bug (never mask failures with `try/catch` swallowing, `@ts-ignore`, `eslint-disable`, or weakened assertions).
4. Run the full verification suite:
   - `npm run verify`
   - `npm run test` (if E2E or UI behavior was involved)

## Guardrails

- **Root-cause fix only:** Do not skip flaky tests or relax thresholds.
- **Minimal blast radius:** Touch only files directly required to resolve the failure.
- **Output:** Open a **Draft PR** explaining the root cause, fix, and full verification output, and record any new pitfall in `.agents/MEMORY.md` under **Lessons & Rejected Patterns**.
