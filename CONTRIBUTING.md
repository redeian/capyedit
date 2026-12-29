# Contributing to CapyEdit

Thank you for helping improve CapyEdit!

CapyEdit aims to stay **fast, clean, local-first, and focused** on writing, LaTeX manuscripts, and code/data editing. Before proposing large features or new external integrations, please open an issue so we can discuss whether it fits the project scope.

## Local Setup

1. Install [Node.js](https://nodejs.org) 22+, [Rust](https://www.rust-lang.org) 1.77.2+, and [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the app:
   ```bash
   npm run tauri:dev
   ```

## Mandatory Verification Gates

Before opening a pull request, run all applicable checks:

```bash
# 1. Lint, typecheck, unit tests, and Vite production build
npm run verify

# 2. Playwright E2E tests (required for UI, editor, shortcut, or theme changes)
npm run test

# 3. Rust unit tests and strict Clippy (required for src-tauri/ changes)
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings
```

> **TypeScript note:** Use `tsc -b` (via `npm run typecheck` or `npm run verify`). Do **not** run `tsc -b --noEmit`, as TypeScript 6 rejects that flag in build mode.

## Engineering Guidelines

- **Keep PRs small and focused:** One clear change per PR makes review and bisecting straightforward.
- **Preserve all 3 themes:** Keep `.theme-light`, `.theme-dark`, and `.theme-green` (plus Dia profile tint tokens) intact. Use semantic CSS variables from `src/index.css` instead of hardcoded colors.
- **Preserve shared document history:** Maintain unified undo/redo across Visual and Source modes.
- **Maintain browser / Playwright compatibility:** Any new `@tauri-apps/*` call must fail gracefully when running outside Tauri and be mirrored in both `src/test/setup.ts` and `e2e/tauri-mock.ts`.
- **Keep dependencies lean:** Prefer standard Web/Node/Rust APIs and existing packages. Heavy libraries should be lazy-loaded via dynamic `import()`.
- **Security first:** Never introduce shell-execution plugins or bypass Tauri's CSP / capability restrictions.
- **Never weaken checks:** Do not skip tests, silence warnings, or relax assertions just to pass CI.

## Reporting Bugs & Requesting Features

Use the GitHub issue templates for bug reports and feature requests. For security vulnerabilities, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
