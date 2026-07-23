# Changelog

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
