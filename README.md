# CapyEdit

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Website](https://img.shields.io/badge/Website-redeian.github.io%2Fcapyedit-FED128?labelColor=0b0f17)](https://redeian.github.io/capyedit/)
[![CI](https://github.com/redeian/capyedit/actions/workflows/ci.yml/badge.svg)](https://github.com/redeian/capyedit/actions/workflows/ci.yml)
[![Tauri 2](https://img.shields.io/badge/Tauri-2.x-24C8DB?logo=tauri&logoColor=white)](https://tauri.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

![CapyEdit — 100% Local AI Writing Studio with Ollama & Gemma 4](website/assets/capyedit-banner.jpg)

**Not just another lightweight Markdown editor — CapyEdit is a 100% local AI Writing Studio** built with **Tauri 2**, **React 19**, and **TipTap**.

Write, rewrite, autocomplete sentences, and proofread **Thai & English** with **built-in local AI powered by [Ollama](https://ollama.com)** (`gemma4:e2b` / `gemma4:e4b` recommended) — plus full **WYSIWYG Markdown**, **LaTeX Studio**, **Mermaid diagrams**, and styled **PDF / Word / PowerPoint** export.

Zero cloud accounts, zero telemetry, zero API keys, and zero Electron bloat. Prefer writing without AI? Ollama is 100% optional.

---

## Screenshots

| AI Writing Studio (Dark + Ollama `gemma4:e4b` + Mermaid) | Review & Refine Track Changes (`⌘⇧G`, Light Glass) | LaTeX Studio Live Preview (Sage Glass + KaTeX) |
| :---: | :---: | :---: |
| ![AI Writing Studio](website/assets/shot-ai-studio.jpg) | ![Track Changes Review](website/assets/shot-track-changes.jpg) | ![LaTeX Studio](website/assets/shot-latex-studio.jpg) |

---

## Built-in Local AI & Recommended Models (Ollama)

CapyEdit connects directly to your local Ollama server (`http://localhost:11434`) to power:

- **AI Chat Sidebar (`⌘J` / `⌘⇧/`):** Chat with full-document context, summarize, shift tone, translate, or insert refined drafts directly.
- **Floating Selection Rewrite Toolbar:** Select any passage for one-click **Improve**, **Concise**, **Academic**, **Fix Grammar**, or **Mermaid** diagram generation.
- **Inline Ghost-Text Autocomplete:** Copilot-style sentence completion as you write — press `Tab` to accept.
- **Review & Refine Track Changes (`⌘⇧G`):** Word-level Thai & English diffs (`Intl.Segmenter`) with individual **Apply / Dismiss**, **Fix All**, paragraph reorder detection, and discrete undo steps.

### Recommended Local Models — Gemma 4

| Model | RAM / Speed | Best For |
| :--- | :--- | :--- |
| **`gemma4:e2b`** | Lightweight & ultra-fast (8–16 GB RAM) | Real-time inline autocomplete and quick sentence edits |
| **`gemma4:e4b`** ★ | Best overall balance (16 GB+ RAM) | Thai & English rewriting, Track Changes grammar review, and full-document AI chat |

```bash
# Install Ollama from https://ollama.com, then pull the recommended models:
ollama pull gemma4:e4b   # Recommended all-rounder (TH/EN rewrite, grammar, chat)
ollama pull gemma4:e2b   # Lightweight & ultra-fast (inline autocomplete)
```

---

## Platform Support & Downloads

### macOS (Official First-Class Support)
Pre-built `.dmg` installers and signed auto-updates are published on [GitHub Releases](https://github.com/redeian/capyedit/releases/latest):
- **Apple Silicon (M1 / M2 / M3 / M4):** `CapyEdit_0.6.0_aarch64.dmg`
- **Intel Mac (`x86_64`):** `CapyEdit_0.6.0_x64.dmg`
- **Auto-Update:** Signed `.app.tar.gz` + `.sig` + `latest.json` delivered automatically via `Help → Check for Updates...` and **Settings → About**.

If macOS Gatekeeper warns on first launch (unsigned build), right-click `CapyEdit.app` → **Open**, or run:
```bash
xattr -cr /Applications/CapyEdit.app
```

### Windows (Preview / Experimental)
64-bit Windows installers are built automatically via GitHub Actions (`windows-latest`) and attached to [GitHub Releases](https://github.com/redeian/capyedit/releases/latest):
- **64-bit Setup (NSIS, recommended):** `CapyEdit_0.6.0_x64-setup.exe`
- **64-bit Installer (MSI):** `CapyEdit_0.6.0_x64_en-US.msi`

> **Preview notice:** Windows builds are automated via CI and not yet tested on physical Windows hardware. If Windows Defender SmartScreen prompts on this unsigned preview build, click **More info → Run anyway**. Feedback and PRs from Windows users are very welcome in [GitHub Issues](https://github.com/redeian/capyedit/issues)!

### Linux & Build with Your Coding Agent
Official Linux packages (`.AppImage` / `.deb`) are waiting for community contributors — **or**, because CapyEdit is open-source Tauri 2, you can ask your own coding agent (Antigravity, Claude Code, Cursor, Codex, etc.) to build it directly on your machine:

```text
Clone https://github.com/redeian/capyedit.git, check the Tauri 2 prerequisites for my OS (Windows/Linux), run npm install and npm run tauri:build, fix any platform-specific build issues if needed, and show me where the installer binary was generated.
```

Want to help maintain Windows or Linux release builds? Read [CONTRIBUTING.md](CONTRIBUTING.md) or open an issue / PR on GitHub!

---

## All Features

- **WYSIWYG Markdown + Source Mode (`⌘⇧M`):** Live editing with tables (right-click context menu), task lists, Mermaid diagrams, syntax-highlighted code blocks, and resizable content-addressable images protected by multi-window GC safety. Shared undo/redo and cursor position across Visual and Source views.
- **LaTeX Studio (`.tex` / `.latex` / `.bib`):** Obsidian-style Visual Live Preview (headings, inline formatting, KaTeX math, tables, BibTeX/IEEE citation chips, and figures) over lossless raw LaTeX source, plus optional local PDF compilation (`⌘⇧L` / `⌘⇧B`) using `latexmk`, `xelatex`, `pdflatex`, or `lualatex`.
- **Code & Data Files:** Syntax-highlighted source view for YAML, JSON, TOML, Rust, TypeScript, Python, SQL, shell scripts, and more.
- **Workspace, Profiles & Focus Mode:** Local folder-backed `CapyEditHome` projects and Trash (with Undo), multi-profile color tints, 3 built-in themes (**Light**, **Dark**, **Sage**), Universal Search (`⌘⇧F`), Find & Replace (`⌘F`), resizable sidebars, and distraction-free **Focus Mode**.
- **Present & Export:** Fullscreen Markdown Presentation Mode (`⌘⇧P`) and export to styled **PDF** (with embedded Thai + Latin typography), **Word** (`.docx`), and **PowerPoint** (`.pptx`).
- **About Page & Auto-Update:** Dedicated **Settings → About** view with dynamic version, website/repo/creator links, and signed in-app auto-updates via Tauri 2 Updater.

## Security & Privacy

- **Local-first by design:** No telemetry, no analytics, and no cloud API keys.
- **Minimal Tauri capabilities:** `tauri-plugin-shell` and `tauri-plugin-http` are not installed; arbitrary shell execution is disabled.
- **Safe LaTeX compilation:** Local PDF compilation runs via an allowlisted Rust command (`compile_latex`) with `-no-shell-escape` and safe `./<filename>` argument prefixing.
- **Strict CSP:** Network connections are restricted strictly to `self`, Tauri IPC, and local Ollama (`http://localhost:11434` / `http://127.0.0.1:11434`).

See [SECURITY.md](SECURITY.md) for vulnerability reporting details.

## Getting Started (Build from Source)

### Prerequisites

- [Node.js](https://nodejs.org) 22+
- [Rust](https://www.rust-lang.org) 1.77.2+ and [Tauri 2 system prerequisites](https://v2.tauri.app/start/prerequisites/)
- *(Optional)* [Ollama](https://ollama.com) running locally (`ollama pull gemma4:e4b` / `gemma4:e2b`)
- *(Optional)* TeX Live / MacTeX for local `.tex` → PDF compilation

### Development & Build

```bash
npm install
npm run tauri:dev      # Native Tauri desktop dev mode
npm run dev            # Browser-only Vite dev server (UI work & Playwright)
npm run tauri:build    # Release installer / app bundle
```

### Verification & Testing

```bash
npm run verify         # oxlint --deny-warnings, tsc -b, Vitest, Vite build
npm run test           # Playwright E2E tests
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings
```

## Contributing

Contributions are welcome — especially **Windows & Linux build/release support**! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before submitting a pull request.

## Author

Created by [Chatchai Wangwiwattana](https://chatchaiwang.com) · [Mark Digital Academy](https://markdigitalacademy.com)

## License

Licensed under the [MIT License](LICENSE). Copyright © 2026 [Chatchai Wangwiwattana](https://chatchaiwang.com).

See [CHANGELOG.md](CHANGELOG.md) for release history.
