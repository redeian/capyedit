# Changelog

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
