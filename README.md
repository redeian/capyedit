# CapyEdit

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Website](https://img.shields.io/badge/Website-redeian.github.io%2Fcapyedit-FED128?labelColor=0b0f17)](https://redeian.github.io/capyedit/)
[![CI](https://github.com/redeian/capyedit/actions/workflows/ci.yml/badge.svg)](https://github.com/redeian/capyedit/actions/workflows/ci.yml)
[![Tauri 2](https://img.shields.io/badge/Tauri-2.x-24C8DB?logo=tauri&logoColor=white)](https://tauri.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

![CapyEdit — Native Local-First Markdown, LaTeX & Code Editor](website/assets/capyedit-banner.jpg)

A fast, native, local-first WYSIWYG Markdown, LaTeX, and code editor built with **Tauri 2**, **React 19**, and **TipTap**.

No cloud accounts, no telemetry, and no Electron bloat — your files stay plain Markdown, LaTeX, and source files on disk.

---

## Features

- **WYSIWYG Markdown + Source Mode (`⌘⇧M`):** Live Markdown editing with headings, tables (right-click context menu), task lists, Mermaid diagrams, syntax-highlighted code blocks, and resizable content-addressable images protected by multi-window garbage-collection safety. Shared undo/redo and cursor position are preserved when toggling between Visual and Source views.
- **LaTeX Studio (`.tex` / `.latex` / `.bib`):** Obsidian-style Visual Live Preview (headings, inline formatting, KaTeX math, tables, BibTeX/IEEE citation chips, and figures) over lossless raw LaTeX source, plus optional local PDF compilation (`⌘⇧L` / `⌘⇧B`) using `latexmk`, `xelatex`, `pdflatex`, or `lualatex`.
- **Code & Data Files:** Syntax-highlighted source view for YAML, JSON, TOML, Rust, TypeScript, Python, SQL, shell scripts, and more (powered by `highlight.js` / `lowlight`).
- **Local-First AI Writing Assistant (Ollama):** 100% local and private — zero cloud API keys or external search calls. Connect to your local [Ollama](https://ollama.com) server for:
  - AI Chat Sidebar (`⌘J` / `⌘⇧/`)
  - Floating selection Edit / Generate toolbar
  - **Review & Refine** Track Changes (`⌘⇧G`) with word-level English & Thai diffs and discrete undo steps
  - Optional ghost-text **Inline Writing Assist** autocomplete
- **Workspace, Profiles & Focus Mode:** Local folder-backed `CapyEditHome` projects and Trash (with Undo), multi-profile color tints, 3 built-in themes (**Light**, **Dark**, **Sage**), Universal Search (`⌘⇧F`), Find & Replace (`⌘F`), resizable sidebars, and distraction-free **Focus Mode**.
- **Present & Export:** Instant fullscreen Markdown Presentation Mode (`⌘⇧P`) and export to styled **PDF** (with embedded Thai + Latin typography), **Word** (`.docx`), and **PowerPoint** (`.pptx`).
- **About Page & Auto-Update:** Dedicated **Settings → About** page (with version, license, website, and creator links) plus signed in-app auto-updates via **Tauri 2 Updater** & GitHub Releases (`Help → Check for Updates...`). macOS releases ship for both Apple Silicon (`aarch64`) and Intel (`x86_64`) via `.github/workflows/release.yml`.

## Security & Privacy

- **Local-first by design:** No telemetry, no analytics, and no cloud API keys.
- **Minimal Tauri capabilities:** `tauri-plugin-shell` and `tauri-plugin-http` are not installed; arbitrary shell execution is disabled.
- **Safe LaTeX compilation:** Local PDF compilation runs via an allowlisted Rust command (`compile_latex`) with `-no-shell-escape` and safe `./<filename>` argument prefixing.
- **Strict CSP:** Network connections are restricted strictly to `self`, Tauri IPC, and local Ollama (`http://localhost:11434` / `http://127.0.0.1:11434`).

See [SECURITY.md](SECURITY.md) for vulnerability reporting details.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) 22+
- [Rust](https://www.rust-lang.org) 1.77.2+ and [Tauri 2 system prerequisites](https://v2.tauri.app/start/prerequisites/)
- *(Optional)* [Ollama](https://ollama.com) running locally for AI features (e.g. `ollama pull llama3.2`)
- *(Optional)* TeX Live / MacTeX for local `.tex` → PDF compilation

### Development & Build

```bash
# Install frontend dependencies
npm install

# Run the native Tauri desktop app in dev mode
npm run tauri:dev

# Run browser-only Vite dev server (useful for UI work & Playwright)
npm run dev

# Build a release installer / app bundle
npm run tauri:build
```

### Verification & Testing

```bash
# Lint (oxlint --deny-warnings), typecheck (tsc -b), unit tests (Vitest), and production build
npm run verify

# Playwright end-to-end tests
npm run test

# Rust backend tests and strict Clippy
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings
```

## Project Structure

```text
src/
  components/   UI components (editor views, sidebars, settings, dialogs, Present Mode)
  extensions/   Custom TipTap / ProseMirror extensions (GrammarAssist, LatexLivePreview, etc.)
  hooks/        Stateful React hooks (useWorkspace, useFileOps, useOllama, useFocusMode, etc.)
  lib/          Pure TypeScript logic & exporters (pdf, word, pptx, latex, gcSafety, etc.)
src-tauri/      Tauri 2 Rust backend, capabilities, and config
e2e/            Playwright E2E tests and browser Tauri mocks
```

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before submitting a pull request.

## Author

Created by [Chatchai Wangwiwattana](https://chatchaiwang.com) · [Mark Digital Academy](https://markdigitalacademy.com)

## License

Licensed under the [MIT License](LICENSE). Copyright © 2026 [Chatchai Wangwiwattana](https://chatchaiwang.com).

See [CHANGELOG.md](CHANGELOG.md) for release history.
