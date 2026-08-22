# Changelog

## 0.3.0

### Added
- **Scroll follows the cursor on mode switch**: toggling between WYSIWYG and source now not only restores the cursor to the same line/column, but scrolls the view so that caret is in view.
- **Cursor preserved across Visual/Source toggle**: toggling between WYSIWYG and source mode (Cmd/Ctrl+Shift+M) now restores the cursor to the same line and column in the other view, so you can keep editing where you left off. Works in both directions (Markdown block markers are stripped when leaving source).
- **Syntax-highlighted code blocks in WYSIWYG mode**: code blocks now render with lowlight/highlight.js syntax highlighting (dark theme), and a language `<select>` in the block header lets you change the language — which re-highlights live. Unknown language strings fall back to auto-detection.
- **Highlighted source view for code/data files**: opening a YAML, JSON, TOML, shell, or other non-markdown file now renders a syntax-highlighted source editor (via highlight.js) instead of being run through the Markdown parser — which previously mangled code (e.g. `# comment` became a heading, `- item` a list). Code files get one source view (the Visual/Source toggle is hidden); Markdown files keep the rich WYSIWYG editor. Undo/redo still uses the shared document history. Supported: yaml, json, toml, ini, xml, bash, python, javascript, typescript, go, rust, c/c++, ruby, php, sql, dockerfile, and more.
- **Open `.yml` / `.yaml` (YAML) files**: YAML files are now accepted in the open dialog, drag-and-drop, image garbage-collection scan, and OS file associations, alongside `.md` / `.markdown` / `.txt` / `.typ` / `.csv` / `.tsv`.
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
