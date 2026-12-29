# Changelog

## 0.6.0 — 2026-12-29

### Added
- **In-App About Page (Settings → About):** Dedicated About & Software Updates view showing dynamic app version (`v0.6.0` injected from `package.json`), license, official website (`redeian.github.io/capyedit`), GitHub repository, Releases & Changelog, Issues, creator credits (`chatchaiwang.com`, `markdigitalacademy.com`), and interactive update status/progress UI.
- **Auto-Update (`tauri-plugin-updater` + `tauri-plugin-process`):** Signed updates via GitHub Releases (`latest.json`), silent startup check in native builds, manual **Check for Updates...** menu item in Help, live download progress bar, **Restart Now** action, and clickable Settings sidebar version footer (`CapyEdit v0.6.0`).
- **macOS-First Release Pipeline (`.github/workflows/release.yml`):** Automated GitHub Actions workflow building Apple Silicon (`aarch64-apple-darwin`) and Intel (`x86_64-apple-darwin`) `.dmg`, signed `.app.tar.gz` + `.sig`, and `latest.json` updater manifest on `v*` tags.

### Changed
- Shared app metadata & dynamic `__APP_VERSION__` (`src/lib/appMeta.ts`) across `AboutDialog`, `AboutSection`, `AISettingsPanel`, and Universal Search.
- Updated `AboutDialog` with a button to open the full About & Check for Updates page.

## 0.5.0 — 2026-12-29

### Added
- **LaTeX Studio (`.tex` / `.latex` / `.bib` / `.sty` / `.cls`)**: Visual Live Preview (headings, inline formatting, KaTeX math, tables, BibTeX/IEEE citation chips, figures) over lossless raw LaTeX, outline navigation, prose word count, persisted Word Wrap toggle (`⌥Z`), and PDF-only preview panel (`⌘⇧L` / `⌘⇧B`).
- **Review & Refine Track Changes (`⌘⇧G`)**: Unified grammar, spelling, and rewrite review with English/Thai word-level diffs (`Intl.Segmenter`), block rewrite cards, paragraph reorder detection, discrete undo steps, and Track/Clean toggle.
- **Inline Writing Assist**: Optional ghost-text autocomplete powered by local Ollama.
- **Workspace Profiles & Dia-Style Tints**: Local `CapyEditHome` folder-backed projects, Trash with Undo, inline TitleBar rename, Universal Search (`⌘⇧F`), resizable left/right sidebars, and persistent inactive selection highlighting.
- **Open-Source Community & Rust CI**: Added `LICENSE` (MIT), `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, GitHub issue/PR templates, and a `rust-check` CI job running `cargo test` and `cargo clippy --all-targets -- -D warnings`.
- **Unit Test Coverage**: Added tests for `latexCompiler`, `syntaxHighlight`, `ResizableImage`, `MermaidBlock`, `LatexLivePreview`, `useFocusMode`, `useDocumentExport`, `useTauriMenuEvents`, `useAppShortcuts`, and multi-window `gcSafety`.

### Changed
- Updated Tauri bundle identifier to `com.markdigital.capyedit`.
- Simplified Zen Mode into a clean, theme-aware Focus Mode using semantic CSS tokens.
- Decomposed `src/App.tsx` into focused hooks (`useFocusMode`, `useDocumentExport`, `useTauriMenuEvents`, `useAppShortcuts`, `useWorkspaceActions`) and lazy-loaded `AISettingsPanel`, `PresentMode`, and `LatexPreviewPanel`, reducing the main entry JS chunk from **3.23 MB** to **783.6 KB raw** (**230.0 KB gzip**, -83.57%).

### Security
- Replaced arbitrary `sh -c` shell execution (`latex-cli` / `hermes-cli`) with an allowlisted Rust `compile_latex` command (`xelatex`, `pdflatex`, `lualatex`) using `-no-shell-escape` and safe `./<filename>` argument prefixing.
- Removed `@tauri-apps/plugin-shell` / `tauri-plugin-shell`, `@tauri-apps/plugin-http` / `tauri-plugin-http`, and all `shell:allow-*` permissions from `src-tauri/capabilities/default.json`.
- Tightened CSP in `src-tauri/tauri.conf.json` to `self`, Tauri IPC, and local Ollama only.
- Wired multi-window `gcSafety` path tracking into save and manual image garbage collection.

### Removed
- Hermes Agent connector and CLI integration.
- Skyrim-branded Zen assets/audio/UI, procedural ambient and typing sound engines, orphaned wallpapers, duplicate public fonts, and `iconedit.ico` (favicon now uses `app-icon.png`).
- AI Web Search (DuckDuckGo and Ollama cloud search) — AI features are now strictly local-first via Ollama.
- Dead components (`TableToolbar`, `ThemeToggle`, `HermesTaskDialog`) and tracked `.superpowers/` scratch files.

### Fixed
- `⌘?` Keyboard Shortcuts shortcut is no longer intercepted by the AI Assistant panel.
- `Fix All` grammar popover button handler and same-offset suggestion sorting.
- Word Wrap toggle behavior in Source and Live Preview modes.
- OS file-open dot-directory path handling and runtime FS scope grant.

## 0.4.0

### Added
- **Shared undo/redo across Visual/Source modes**: undo history now lives on the document (not per-editor), so switching between WYSIWYG and source mode keeps the same undo stack. Rapid typing coalesces into steps; Cmd/Ctrl+Z, Shift+Z, and Y plus the Edit menu drive the same history.
- **Highlighted source view for code/data files**: YAML, JSON, TOML, shell, and source files render in a syntax-highlighted editor (highlight.js) instead of being mangled by the Markdown parser. Code files get one source view (the Visual/Source toggle is hidden); Markdown files keep the rich WYSIWYG editor.
- **Code/data extension support**: `.yml`/`.yaml`/`.json`/`.toml`/`.ini`/`.sh`/`.py`/`.go`/`.rs`/… are accepted in the open/save-as dialogs, drag-and-drop, image garbage collection, and macOS file associations. Extension-less/new documents default to the rich Markdown editor.
- **Universal find & replace**: works in both the Markdown and code/data editors, with in-editor match highlighting. The bar is a floating overlay (no longer pushes content down), focuses the search box on open, and keeps focus there while typing.
- **Syntax-highlighted code blocks (WYSIWYG)**: code blocks render with lowlight/highlight.js highlighting, and a language `<select>` in the block header re-highlights on change.
- **Cursor preserved and view scrolls on mode switch**: toggling Visual/Source (Cmd/Ctrl+Shift+M) restores the caret to the same line/column and scrolls it into view.
- **About dialog (Help → About CapyEdit)**: shows the app name, version, author (Chatchai Wangwiwattana / หมาก ดิจิทัล), description, tech stack, and GitHub link. App metadata (author, description, license, repository) set in Cargo.toml.
- **Hermes gateway connection**: connect to the local Hermes Agent gateway (`hermes gateway`, OpenAI-compatible API on http://localhost:8642) for quick access. Connect now health-checks `/v1/health`, gives clear setup guidance (start `hermes gateway`, set `API_SERVER_KEY`), and auto-connects on startup. Generation and autonomous tasks stream via `/v1/chat/completions`.

### Fixed
- **Undo/redo no longer jumps the cursor to the end**: because undo replaces the whole document content (which reset the selection), the caret is now captured before an undo/redo and restored (and scrolled into view) after the new content loads — in both the Markdown editors and the code/data source editor.

## 0.3.0

### Added
- **PowerPoint (.pptx) export**: builds each slide on PowerPoint's default Title + Content layout using native placeholders, so re-theming in PowerPoint restyles fonts, colours and positions. Slides are split exactly like Presentation Mode (`---` separators / headings). Text is stamped with the theme scheme colour (`tx1`) and no explicit font face so theme changes propagate to every run. Images, tables, and Mermaid diagrams render as content.
- **Open `.typ` (Typst) files**: `.typ` is now accepted in the open dialog, drag-and-drop, and image garbage-collection scan, alongside `.md` / `.markdown` / `.txt` / `.csv` / `.tsv`.

## 0.2.1

### Added
- **AI Mermaid quick action**: replaced the "Professional" quick action in the AI popup with "Mermaid". Selecting text and clicking it asks the AI to generate a valid Mermaid flowchart.
- AI-generated Mermaid output is inserted as a native `mermaidBlock` node, so it renders as an editable diagram rather than plain text.

### Fixed
- **Slash command menu no longer reopens on view switch**: toggling between Visual and Source modes while the slash menu was open caused it to reappear when returning to Visual mode. The trigger counter is now tracked per `TipTapEditor` instance so it is not replayed after remount.
- **AI popup visibility**: the expanded AI dialog now has a `max-height` of `90vh` and scrolls, so it stays inside the viewport on smaller screens.

### Changed
- Mermaid generation prompt strictly requires quoted node/edge labels, avoids nested brackets/parentheses in labels, and uses `<br/>` for line breaks to minimize Mermaid syntax errors.

## 0.2.0

### Added
- Slash command menu (`Cmd+/`) with inline formatting, AI, and Hermes items.
- Task lists with checkboxes and nested task list support.
- Copyable code blocks.
- Content-addressable image storage with garbage collection and manual cleanup.
- Presentation mode improvements and e2e layout checks.
