# Changelog

## 0.3.0

### Added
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
