# CapyEdit — Product Requirements Document

**Version:** 1.0
**Date:** 2026-07-11
**Status:** Draft

---

## 1. Product Overview

### 1.1 Vision
A lightweight, fast, native markdown editor that feels like writing in a rich text document — no split panes, no source mode toggle needed for everyday use. Inspired by Typora, built with Tauri for native performance.

### 1.2 Target Audience
- Writers and bloggers who work in markdown
- Developers who need a fast, native markdown editor
- Students taking notes in markdown
- Anyone who wants a distraction-free writing experience

### 1.3 Value Proposition
- **WYSIWYG markdown** — Type markdown, see formatted output inline
- **Native performance** — Built with Tauri (Rust + WebView), not Electron
- **Lightweight** — Small bundle, fast startup, low memory usage
- **Portable files** — Saves standard `.md` files, no proprietary format

---

## 2. Technical Stack

| Layer | Technology |
|-------|-----------|
| Desktop Framework | Tauri 2.x (Rust backend) |
| Frontend | React 19, TypeScript |
| Editor Engine | TipTap (ProseMirror) |
| Markdown | @tiptap/markdown |
| Styling | Tailwind CSS v4 |
| Icons | lucide-react |
| PDF Export | html2canvas + jspdf |
| Build | Vite 8 |

---

## 3. Features

### 3.1 Core Editor (P0)

| Feature | Status |
|---------|--------|
| WYSIWYG markdown editing | ✅ |
| Headings (H1–H6) | ✅ |
| Bold, italic, strikethrough | ✅ |
| Inline code, code blocks | ✅ |
| Blockquotes | ✅ |
| Ordered and unordered lists | ✅ |
| Horizontal rules | ✅ |
| Links | ✅ |
| Images (paste, drag-drop) | ✅ |
| Tables | ✅ |
| Table editing (right-click context menu) | ✅ |
| Find & Replace (Cmd+F) | ✅ |
| Raw markdown source mode (Cmd+Shift+M) | ✅ |

### 3.2 File Operations (P0)

| Feature | Status |
|---------|--------|
| Open file (Cmd+O) | ✅ |
| Save (Cmd+S) | ✅ |
| Save As (Cmd+Shift+S) | ✅ |
| New file (Cmd+N) | ✅ |
| Drag-drop .md file to open | ✅ |
| Double-click .md file to open (file association) | ✅ |
| Cold-start file open (CLI args) | ✅ |
| Supported extensions: .md, .markdown, .txt, .csv, .tsv | ✅ |

### 3.3 Document Management (P1)

| Feature | Status |
|---------|--------|
| Document outline sidebar (Cmd+\) | ✅ |
| Unsaved changes indicator | ✅ |
| Close confirmation for unsaved changes | ✅ |

### 3.4 Export (P1)

| Feature | Status |
|---------|--------|
| Export to PDF | ✅ |

### 3.5 Themes (P1)

| Feature | Status |
|---------|--------|
| Light theme | ✅ |
| Green theme (eye-friendly) | ✅ |
| Theme toggle | ✅ |
| Theme persistence (localStorage) | ✅ |

### 3.6 Image Handling (P1)

| Feature | Status |
|---------|--------|
| Paste image from clipboard | ✅ |
| Drag-drop image file | ✅ |
| Auto-save to `assets/` folder | ✅ |
| Blob URL rendering in editor | ✅ |
| Relative path in saved markdown | ✅ |

---

## 4. User Interface

### 4.1 Layout

```
┌─────────────────────────────────────────────┐
│  Title Bar (toolbar + filename + theme)      │
├──────────────┬──────────────────────────────┤
│              │                              │
│  Sidebar     │  Editor Area                 │
│  (Outline)   │  (WYSIWYG or Raw)            │
│              │                              │
│              │                              │
└──────────────┴──────────────────────────────┘
```

### 4.2 Title Bar
- Left: New, Open, Save, Export PDF, Toggle Sidebar, Toggle Source Mode
- Center: File name + unsaved indicator (●)
- Right: Theme toggle (light/green)

### 4.3 Sidebar
- Document outline: auto-generated from headings (H1–H6)
- Click to navigate to heading
- Toggle with Cmd+\ or toolbar button

### 4.4 Editor
- WYSIWYG mode: TipTap rendered view
- Source mode: monospace textarea with raw markdown
- Toggle with toolbar button or Cmd+Shift+M

### 4.5 Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Cmd+N | New file |
| Cmd+O | Open file |
| Cmd+S | Save |
| Cmd+Shift+S | Save As |
| Cmd+F | Find & Replace |
| Cmd+\ | Toggle sidebar |
| Cmd+Shift+M | Toggle source mode |
| Esc | Close find bar |

---

## 5. Architecture

### 5.1 Data Flow

```
User types → TipTap editor → getMarkdown() → fileState.content
                                                      ↓
Open file → readTextFile(path) → fileState.content → TipTap editor
                                                      ↓
Save → writeTextFile(path, fileState.content)
```

### 5.2 Image Flow

```
Paste/Drop image → save to {fileDir}/assets/{timestamp}.{ext}
                 → readFile() → Blob → URL.createObjectURL()
                 → setImage({ src: blobUrl })
                 → on save: blobUrl → relative path in markdown
```

### 5.3 File Open Flow

```
Double-click .md file (cold start):
  macOS → CLI args → Rust backend → emit "tauri://open-file" event
  → frontend listener → loadFile(path) → readTextFile → set content

Double-click .md file (app running):
  macOS → Launch Services → "tauri://open-file" event on window
  → frontend listener → loadFile(path) → readTextFile → set content

Drag-drop .md file:
  Tauri drag-drop event → loadFile(path) → readTextFile → set content
```

---

## 6. File Structure

```
capyedit/
├── src/
│   ├── components/
│   │   ├── Editor.tsx           # TipTap WYSIWYG editor
│   │   ├── RawEditor.tsx        # Raw markdown textarea
│   │   ├── Sidebar.tsx          # Document outline
│   │   ├── TitleBar.tsx         # Toolbar + file info
│   │   ├── ThemeToggle.tsx      # Light/green toggle
│   │   ├── FindReplaceBar.tsx   # Find & replace UI
│   │   └── TableContextMenu.tsx # Right-click table menu
│   ├── hooks/
│   │   ├── useFileOps.ts        # Open/save/save-as/new
│   │   ├── useTheme.ts          # Theme state + persistence
│   │   ├── useImagePaste.ts     # Clipboard image handling
│   │   └── useFileDrop.ts       # Drag-drop + file open events
│   ├── lib/
│   │   ├── markdown.ts          # Markdown → HTML converter
│   │   └── pdf.ts               # PDF export logic
│   ├── App.tsx                  # Root layout + state
│   ├── main.tsx                 # React entry
│   └── index.css                # Tailwind + theme + editor styles
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs               # Tauri setup + CLI arg handling
│   │   └── main.rs              # Entry point
│   ├── Cargo.toml
│   ├── tauri.conf.json          # App config + file associations
│   └── capabilities/
│       └── default.json         # Permissions
├── docs/
│   ├── specs/
│   │   └── 2026-07-11-capyedit-design.md
│   └── plans/
│       └── 2026-07-11-capyedit-implementation.md
└── package.json
```

---

## 7. Permissions

### 7.1 Tauri Capabilities

| Permission | Purpose |
|-----------|---------|
| `dialog:default` | File open/save dialogs |
| `dialog:allow-open` | Open file dialog |
| `dialog:allow-save` | Save file dialog |
| `fs:default` | File system access |
| `fs:allow-read-text-file` | Read .md files |
| `fs:allow-read-file` | Read image files (binary) |
| `fs:allow-write-text-file` | Save .md files |
| `fs:allow-write-file` | Save image files (binary) |
| `fs:allow-mkdir` | Create assets/ directory |
| `fs:scope-home-recursive` | Access files anywhere in home dir |
| `core:event:allow-emit` | Emit events from Rust backend |

### 7.2 macOS File Associations

| Extension | Role |
|-----------|------|
| .md | Editor |
| .markdown | Editor |
| .txt | Editor |
| .csv | Editor |
| .tsv | Editor |

---

## 8. Out of Scope (Future)

- Dark theme
- Export to HTML, DOCX
- Spell check
- Project-based file tree
- Split-pane view
- Image drag from browser
- Math/LaTeX support
- Mermaid diagrams
- Auto-save
- Multiple windows/tabs
- Plugin system

---

## 9. Success Metrics

- **Startup time:** < 1 second
- **Bundle size:** < 5 MB (app) + < 2 MB (DMG)
- **Memory usage:** < 100 MB idle
- **File save:** < 100ms for 100KB file
- **Image paste:** < 500ms from clipboard to display
