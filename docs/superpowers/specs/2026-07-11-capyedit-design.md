# CapyEdit — Typora-style Markdown Editor

**Date:** 2026-07-11
**Stack:** Tauri + React + Tailwind CSS + shadcn/ui + TipTap

## Overview

A lightweight, fast, stable WYSIWYG markdown text editor inspired by Typora. Users write markdown and see formatted output inline — no split panes, no source mode toggle. Built with Tauri for native performance and a small footprint.

## Architecture

```
capyedit/
├── src-tauri/           # Tauri Rust backend
│   ├── src/
│   │   └── main.rs      # Tauri commands (thin wrappers around dialog/fs APIs)
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/                 # React frontend
│   ├── components/
│   │   ├── Editor.tsx           # TipTap editor wrapper
│   │   ├── Sidebar.tsx          # Document outline panel
│   │   ├── TitleBar.tsx         # File name + unsaved indicator
│   │   └── ThemeToggle.tsx      # Light / Green theme switcher
│   ├── hooks/
│   │   ├── useFileOps.ts        # Tauri file dialog + fs calls
│   │   ├── useImagePaste.ts     # Clipboard image handling
│   │   └── useTheme.ts          # Theme state + localStorage persistence
│   ├── lib/
│   │   ├── markdown.ts          # TipTap ↔ markdown serialization helpers
│   │   └── pdf.ts               # PDF export (html2canvas + jspdf)
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css                # Tailwind + theme CSS variables
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── vite.config.ts
```

**Key dependencies:**
- `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-image`, `@tiptap/extension-markdown`
- `@tauri-apps/api` (dialog, fs)
- `lucide-react` (icons)
- `html2canvas` + `jspdf` (PDF export)

**Data flow:** User types → TipTap manages document state → on save, serialize to markdown string → Tauri writes to disk. On open, Tauri reads file → parse markdown into TipTap document.

## 1. Editor Core

**TipTap configuration:**
- Extensions: StarterKit (bold, italic, strike, code, heading, blockquote, lists, code block, horizontal rule) + Image + Markdown
- Markdown bridge: `@tiptap/extension-markdown` handles serialization. On file open, read `.md` → convert to HTML → load into editor. On save, serialize editor state back to clean markdown.
- Standard markdown shortcuts work out of the box: `# ` for heading, `**bold**`, `` `code` ``, `> ` for blockquote, `- ` for lists
- Typora-style typing behavior (list continuation, backspace outdent) handled by TipTap natively

**Key behaviors:**
- Empty state: show placeholder text when no file is open
- Unsaved indicator: dot in the title bar when content differs from last save
- Auto-indent, list continuation, code block tab handling

**Edge cases:**
- Opening non-markdown file → treat as plain text
- Very large files → TipTap handles well
- Empty files → treat as empty document

## 2. File Operations

All file operations use Tauri's built-in dialog and fs APIs via `@tauri-apps/api`. No custom Rust commands needed for v1.

| Action | Behavior |
|--------|----------|
| **Open** | `dialog.open({ filters: [{ name: "Markdown", extensions: ["md", "markdown"] }] })` → `fs.readTextFile(path)` → parse markdown → load into editor |
| **Save** | If file has a known path → `fs.writeTextFile(path, markdownContent)`. If no path → triggers Save As |
| **Save As** | `dialog.save({ filters: [{ name: "Markdown", extensions: ["md"] }] })` → write file → update current path |
| **New** | Clear editor, reset path, prompt to save if dirty |

**Unsaved tracking:**
- `dirty` flag: `true` when editor content ≠ last saved content
- Title bar shows filename + `●` (unsaved) or filename only (saved)
- On close/quit, prompt to save if dirty (Tauri `on_window_event`)

**Keyboard shortcuts:**
- `Cmd+O` — Open
- `Cmd+S` — Save
- `Cmd+Shift+S` — Save As
- `Cmd+N` — New file

## 3. Sidebar — Document Outline

Shows a live-updating table of contents from the current document's headings.

**How it works:**
- Walk `editor.state.doc` to find heading nodes (H1–H6)
- Build a flat list with level info
- Render as a clickable list in a ~200px sidebar panel
- Click a heading → `editor.commands.focus()` + set selection to that position → scroll into view

**Layout:**
- Sidebar on the left, editor on the right
- Toggle visibility with `Cmd+\` or a button in the title bar
- Collapsible — hidden by default or toggleable
- Uses shadcn `ScrollArea` for long documents

**Edge cases:**
- No headings → show "No headings found" placeholder
- Very long heading → truncate with ellipsis
- Deeply nested headings → shown with appropriate indent

## 4. Image Paste

**Flow:**
1. User pastes (`Cmd+V`) → intercept paste event in the editor
2. Check clipboard for image data (`clipboardData.items` with `type.startsWith('image/')`)
3. If image found, save to `{fileDir}/assets/` directory
4. Insert markdown image reference: `![pasted image](assets/{timestamp}-{uuid}.{ext})`

**Rendering:**
- When loading markdown, resolve relative image paths to absolute `file://` paths for TipTap display
- On save, serialize back to relative paths for portability

**Edge cases:**
- No image in clipboard → ignore, let normal paste through
- Image save fails → toast error
- File not saved yet → prompt user to save first
- File moved after images saved → images break (acceptable for v1)

## 5. PDF Export

**Approach:** html2canvas + jspdf for a polished one-click export.

**Flow:**
1. Clone editor content into a hidden div with print-friendly styling
2. html2canvas captures it as an image
3. jspdf creates a PDF page, places the image
4. Tauri save dialog → write the PDF blob to disk

**Edge cases:**
- Long documents → paginate across multiple PDF pages
- Code blocks → monospace font in print stylesheet
- Images → included in canvas render automatically
- Empty document → export blank page
- Export fails → toast error

## 6. Themes

CSS custom properties system with two palettes, toggled via a button in the title bar. Preference persisted in `localStorage`.

**Light theme (default):**
- White/off-white backgrounds, dark text
- Standard shadcn default colors

**Green theme (easy on the eyes):**
- Soft mint background (`#f0f7f0`) for main surface
- Slightly deeper green for editor area (`#e8f5e9`)
- Dark green-gray text (`#2e3b2e`) for readability
- Accent green for selections, cursor, active elements (`#4caf50`)
- Warm green sidebar background (`#eef6ee`)

**Implementation:**
```css
.theme-light {
  --bg-primary: #ffffff;
  --bg-editor: #fafafa;
  --text-primary: #1a1a1a;
  --accent: #3b82f6;
}

.theme-green {
  --bg-primary: #f0f7f0;
  --bg-editor: #e8f5e9;
  --text-primary: #2e3b2e;
  --accent: #4caf50;
}
```

Tailwind classes reference these variables via `theme.extend.colors` in config.

## 7. Error Handling

| Scenario | Behavior |
|----------|----------|
| Open non-existent file | Toast: "File not found" |
| Open non-markdown file | Open as plain text |
| Permission denied | Toast: "Can't read/write file" |
| User cancels dialog | Silent no-op |
| Unsaved changes on close | Native confirm dialog |
| Paste image before saving | Prompt to save first |
| Image save fails | Toast error |
| PDF export fails | Toast error |
| Tauri API unavailable | Graceful error message |

## Out of Scope (v1)

- File tree sidebar (project-based) — v1 uses document outline only
- Dark theme — light and green only
- Export to HTML, DOCX, etc. — PDF only
- Spell check
- Find and replace
- Split-pane / source mode
- Drag-and-drop image import
