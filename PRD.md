# CapyEdit — Product Requirements Document

**Version:** 2.0
**Date:** 2026-12-29
**Status:** Open-Source Release Ready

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
- **AI-assisted writing** — Optional 100% local Ollama integration (chat, edit, track changes, inline autocomplete)
- **LaTeX Studio** — Visual Live Preview with KaTeX, tables, BibTeX/IEEE citations, figures, and safe local PDF compilation
- **Presentation mode** — Turn a document into fullscreen slides instantly
- **Export to PDF, Word & PowerPoint** — Clean, print-ready documents and theme-ready slide decks

---

## 2. Technical Stack

| Layer | Technology |
|-------|-----------|
| Desktop Framework | Tauri 2.x (Rust backend) |
| Frontend | React 19, TypeScript |
| Editor Engine | TipTap (ProseMirror) |
| Markdown | @tiptap/markdown |
| Syntax Highlighting | highlight.js (source/code view) + lowlight (code blocks) |
| Styling | Tailwind CSS v4 |
| Icons | lucide-react |
| PDF Export | pdfmake + html-to-pdfmake (Sarabun Thai font) |
| Word Export | docx |
| PowerPoint Export | pptxgenjs |
| Diagrams | Mermaid |
| AI (local) | Ollama API (strictly local, no cloud keys) |
| Math / Thai Wrapping | KaTeX, BudouX |
| Linting | oxlint (`--deny-warnings`) |
| Build | Vite 8 |
| Unit Tests | Vitest + React Testing Library |
| E2E Tests | Playwright |

---

## 3. Features

### 3.1 Core Editor (P0)

| Feature | Status |
|---------|--------|
| WYSIWYG markdown editing | ✅ |
| Syntax-highlighted code blocks (with language switcher) | ✅ |
| Highlighted source view for code/data files (.yml, .json, .toml, ...) | ✅ |
| Shared undo/redo across Visual/Source modes | ✅ |
| Cursor + view preserved across mode switch (Cmd+Shift+M) | ✅ |
| Headings (H1–H6) | ✅ |
| Bold, italic, strikethrough | ✅ |
| Inline code, code blocks | ✅ |
| Blockquotes | ✅ |
| Ordered and unordered lists | ✅ |
| Nested lists | ✅ |
| Horizontal rules | ✅ |
| Links | ✅ |
| Images (paste, drag-drop) | ✅ |
| Resizable images (S / M / L / Full) | ✅ |
| Tables | ✅ |
| Table editing (right-click context menu) | ✅ |
| Find & Replace (Cmd+F) — works in markdown and code/data editors | ✅ |
| Raw markdown source mode (Cmd+Shift+M) | ✅ |
| Slash command menu (`/` at paragraph start) | ✅ |
| Mermaid diagrams | ✅ |
| Task lists / checkboxes | ✅ |
| Undo/redo | ✅ |

### 3.2 File Operations (P0)

| Feature | Status |
|---------|--------|
| Open file (Cmd+O) | ✅ |
| Save (Cmd+S) | ✅ |
| Save As (Cmd+Shift+S) | ✅ |
| New file — opens in new window (Cmd+N) | ✅ |
| Drag-drop file to open | ✅ |
| Double-click supported file to open (file association) | ✅ |
| Cold-start file open (CLI args / Apple Events) | ✅ |
| Supported extensions: .md, .markdown, .txt, .typ, .csv, .tsv, .yml, .yaml, .json, .jsonc, .toml, .ini, .cfg, .conf, .env, .properties, .xml, .html, .css, .scss, .less, .sh, .bash, .zsh, .js, .mjs, .cjs, .jsx, .ts, .tsx, .rb, .php, .py, .go, .rs, .java, .c, .h, .cpp, .cc, .cxx, .hpp, .cs, .swift, .kt, .dart, .sql | ✅ |
| Close window (Cmd+W) | ✅ |
| Quit (Cmd+Q) | ✅ |
| New / extension-less documents default to the rich Markdown editor | ✅ |

### 3.3 Document Management (P1)

| Feature | Status |
|---------|--------|
| Document outline sidebar (Cmd+\) | ✅ |
| Recent files list in sidebar | ✅ |
| Remove/clear recent files | ✅ |
| Unsaved changes indicator | ✅ |
| Close confirmation for unsaved changes | ✅ |
| Window title reflects file name | ✅ |

### 3.4 AI Features (P1)

| Feature | Status |
|---------|--------|
| Ollama local LLM integration | ✅ |
| AI Chat Sidebar (`Cmd+J` / `Cmd+Shift+/`) | ✅ |
| Floating AI edit toolbar on text selection | ✅ |
| AI generate mode at cursor (no selection) | ✅ |
| Quick actions: Improve, Fix grammar, Make concise, Expand, Simplify, Mermaid, Organize, Translate | ✅ |
| Review & Refine Track Changes (`Cmd+Shift+G`) with EN/TH word diffs | ✅ |
| Inline Writing Assist ghost-text autocomplete | ✅ |
| Settings panel (General, Ollama, Export) | ✅ |
| Streaming token display | ✅ |
| Cancel generation | ✅ |

### 3.5 Export (P1)

| Feature | Status |
|---------|--------|
| Export to PDF (A4, Notion-like styling) | ✅ |
| Export to Word (.docx) with embedded Thai font | ✅ |
| Export to PowerPoint (.pptx) | ✅ |
| Embedded Thai font (Sarabun) | ✅ |
| Page numbers on multi-page exports | ✅ |
| PPTX slides split like Presentation Mode (`---` / headings) | ✅ |
| PPTX uses default Title + Content layout (theme-inheriting) | ✅ |
| PPTX renders images, tables, and Mermaid diagrams | ✅ |

### 3.6 Presentation Mode (P1)

| Feature | Status |
|---------|--------|
| Fullscreen slide presentation (Cmd+Shift+P) | ✅ |
| Split slides by `---` separator | ✅ |
| Fallback split by H1/H2 headings | ✅ |
| Keyboard navigation (←/→, Home/End, Esc) | ✅ |
| On-screen pointer (P) | ✅ |
| Slide counter | ✅ |
| Image size selector in slides | ✅ |

### 3.7 Themes (P1)

| Feature | Status |
|---------|--------|
| Light theme | ✅ |
| Green theme (eye-friendly) | ✅ |
| Theme toggle | ✅ |
| Theme persistence (localStorage) | ✅ |

### 3.8 Image Handling (P1)

| Feature | Status |
|---------|--------|
| Paste image from clipboard | ✅ |
| Drag-drop image file | ✅ |
| Browser-native image drop into editor | ✅ |
| Auto-save to `{fileDir}/assets/` folder | ✅ |
| Content-addressable storage: identical images share one file | ✅ |
| Automatic garbage collection of unreferenced assets on save | ✅ |
| Manual "Clean Up Unused Images" tool (Tools menu) | ✅ |
| Blob URL rendering in editor | ✅ |
| Relative path in saved markdown | ✅ |
| Image size selector (S/M/L/Full) | ✅ |
| Size persisted as `data-size` HTML attribute | ✅ |

---

## 4. User Interface

### 4.1 Layout

```
┌─────────────────────────────────────────────────────────────┐
│  Title Bar (toolbar + filename + AI / settings / theme)      │
├──────────────┬──────────────────────────────────────────────┤
│              │                                              │
│  Sidebar     │  Editor Area                                 │
│  (Recent +   │  (WYSIWYG or Raw)                            │
│   Outline)   │                                              │
│              │  Floating: AI toolbar / slash menu           │
│              │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

### 4.2 Title Bar
- Left: New, Open, Save, Export (PDF / Word / PowerPoint), Toggle Sidebar, Present
- Center: File name + unsaved indicator (●)
- Right: Visual/Source toggle, AI Assistant button, Present, Focus Mode, Settings menu (Settings, Keyboard Shortcuts)

### 4.3 Sidebar
- **Recent files**: last 10 opened files with relative timestamps; click to open, hover to remove, clear-all with confirmation
- **Document outline**: auto-generated from headings (H1–H6); click to navigate
- Toggle with Cmd+\ or toolbar button

### 4.4 Editor
- **WYSIWYG mode**: TipTap rendered view with custom extensions (resizable image, mermaid, lowlight syntax-highlighted code blocks)
- **Source mode (markdown)**: monospace ProseMirror-based raw markdown editor
- **Code/data files**: non-markdown files (`.yml`, `.json`, `.toml`, ...) open in a single syntax-highlighted source editor (highlight.js) instead of being run through the Markdown parser
- Toggle with toolbar buttons or Cmd+Shift+M
- **Cursor and scroll position are preserved when switching modes** (the caret returns to the same line/column and is scrolled into view)

### 4.5 Slash Command Menu
- Triggered by typing `/` at the start of a paragraph
- Filterable menu for: Paragraph, Heading 1–3, Bullet/Numbered list, Table, Code block, Mermaid diagram, Quote, Divider

### 4.6 AI Toolbar
- Collapsed: floating formatting toolbar on selection (headings, bold, italic, strike, inline code, lists, blockquote, code block, mermaid, AI expand)
- Expanded: AI edit/generate dialog with quick actions, custom instruction input, model selector, streaming preview, Review Changes / Replace / Insert / Redo actions

### 4.7 Dialogs / Overlays
- **Settings Panel**: full-page macOS System Settings-style panel with a searchable left sidebar (General, Ollama, Export) and a right-hand detail pane using rounded grouped cards
- **Settings menu** (gear icon): Apple-style dropdown with icons, labels, and keyboard shortcuts
- **Shortcuts Help** (`Cmd+?`): keyboard shortcut reference
- **Universal Search** (`Cmd+Shift+F`): search across workspace notes, content, and settings
- **About** (Help menu → About CapyEdit): app name, version, author, and repository link
- **Present Mode** (`Cmd+Shift+P`): fullscreen slide overlay
- **Focus Mode**: distraction-free full-viewport writing canvas using semantic theme tokens

### 4.8 Glassmorphic UI Standard

All floating UI surfaces — context menus, toolbars, command palettes, dialogs, find/replace bar, and image size overlays — share a single glassmorphic CSS standard to keep the interface consistent and avoid duplicated styling.

| Class | Use |
|-------|-----|
| `.glass-pop` | Default translucent popup / floating panel |
| `.glass-pop-faint` | More transparent, stronger blur for overlays that must reveal content underneath (image size selectors) |
| `.glass-pop-item` | Menu / list row |
| `.glass-pop-item-danger` | Destructive menu row |
| `.glass-pop-section-label` | Group label inside a menu (e.g. Row / Column) |
| `.glass-pop-icon` | Icon slot inside a menu row |
| `.glass-pop-divider` | Separator line inside a menu |
| `.glass-pop-header` / `.glass-pop-title` / `.glass-pop-close` | Dialog header pieces |
| `.glass-pop-toolbar` / `.glass-pop-toolbtn` | Floating toolbars (formatting, table) |
| `.glass-pop-input` | Small input inside a popover |

Design requirements:
- **Table context menu** is clamped to the editor frame so it never appears outside the table area, and uses simple, world-standard arrow/trash icons.
- **Image size overlays** use `.glass-pop-faint` so the image behind stays clearly visible; control buttons keep a semi-opaque fill so they remain readable.
- **Find/replace bar, formatting toolbar, slash command menu, AI toolbar, settings panel, shortcuts help, and presentation controls** all render with the same glass-pop family.

### 4.10 Animation & Motion

All pop-up surfaces use a shared presence animation so they feel snappy, reliable, and Apple-like rather than abruptly appearing.

- **Component**: `src/components/AnimatedPresence.tsx` — a reusable wrapper that keeps a popup mounted long enough to play its exit animation.
- **Enter**: `220ms` `cubic-bezier(0.16, 1, 0.3, 1)` — scale `0.92 → 1` and opacity `0 → 1`.
- **Exit**: `180ms` `cubic-bezier(0.4, 0, 1, 1)` — scale `1 → 0.96` and opacity `1 → 0`.
- **Transform origin**: set per popup based on its trigger location (e.g. `top left` for context menus, `bottom center` for the table toolbar, `top right` for the settings dropdown, `center` for centered dialogs and Present Mode).
- **Applied to**: table context menu, slash command menu, AI edit/generate toolbar, find/replace bar, settings menu, Settings panel, Shortcuts Help, image size selector, and Present Mode.
- **Present Mode**: slide transitions also include a subtle `scale(0.98) → scale(1)` with the same ease-out curve so navigation feels continuous and polished.

### 4.9 Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Cmd+N | New file (new window) |
| Cmd+O | Open file |
| Cmd+S | Save |
| Cmd+Shift+S | Save As |
| Cmd+W | Close window |
| Cmd+Q | Quit (close all windows) |
| Cmd+Z | Undo (shared across modes) |
| Cmd+Shift+Z / Cmd+Y | Redo (shared across modes) |
| Cmd+\ | Toggle sidebar |
| Cmd+F | Find & Replace (markdown + code/data) |
| Cmd+Shift+M | Toggle Visual/Source (cursor preserved) |
| Cmd+J / Cmd+Shift+/ | Toggle AI Assistant sidebar |
| Cmd+/ | Slash command menu |
| Cmd+? | Show keyboard shortcuts help |
| Cmd+Shift+F | Universal Search |
| Cmd+Shift+G | Review & Refine Track Changes |
| Cmd+Shift+L / B | Toggle LaTeX PDF Preview / Compile PDF |
| Cmd+Shift+P | Present mode |
| Cmd+B | Bold |
| Cmd+I | Italic |
| Cmd+E | Inline code |
| Cmd+Shift+X | Strikethrough |
| Cmd+Shift+K | Code block |
| Cmd+Shift+Q | Blockquote |
| Cmd+Shift+7 | Numbered list |
| Cmd+0 | Paragraph |
| Cmd+1–4 | Heading 1–4 |
| Cmd+. | Bullet list |
| Esc | Close find bar / dialogs / exit present mode |

---

## 5. Architecture

### 5.1 Data Flow

```
User types → TipTap editor → getMarkdown() → relativize images → fileState.content
                                                                      ↓
Open file → readTextFile(path) → fileState.content → resolve images → TipTap editor
                                                                      ↓
Save → writeTextFile(path, fileState.content)
```

### 5.2 Image Flow

```
Paste/Drop image
  → detect format → optimize (resize) → SHA-256 hash
  → save to {fileDir}/assets/{hash}.{ext} (skip if already exists)
  → register blob URL in shared cache
  → setImage({ src: blobUrl })
  → on save: blobUrl → relative assets/ path in markdown

Save document
  → writeTextFile(path, markdown)
  → garbageCollectImages({fileDir})
    → scan all text files in directory for assets/ references
    → delete asset files not referenced by any document
```

### 5.3 File Open Flow

```
Cold start:
  macOS Apple Event / Windows+Linux CLI arg
  → Rust backend open_file(path)
  → create main window with ?file=URL-encoded-path
  → frontend handleLoadFile(path) → readTextFile → set content

App running:
  macOS Apple Event / drag-drop / open dialog
  → open_file(path)
  → first file claims main window; subsequent files open new windows
  → frontend loadFile(path) → readTextFile → set content
```

### 5.4 AI Flow

```
Ollama:
  AI Settings → connect to http://localhost:11434/api/tags
  → select model
  → select text or place cursor
  → AI toolbar / chat prompt → /api/generate or /api/chat (streaming)
  → Review Changes, Replace selection, or Insert at cursor
```

### 5.5 PDF Export Flow

```
Export PDF
  → editor.getHTML()
  → html-to-pdfmake → pdfmake docDefinition
  → createPdf().getBlob()
  → save dialog → writeFile(path, Uint8Array)
```

### 5.6 Word Export Flow

```
Export Word
  → editor.getHTML()
  → build .docx via `docx` (embed active Thai font)
  → Packer.toBlob()
  → save dialog → writeFile(path, Uint8Array)
```

### 5.7 PowerPoint Export Flow

```
Export PowerPoint
  → editor.getMarkdown()
  → parseSlides() (same split as Presentation Mode: `---` / headings)
  → per slide: markdownToHtml → preprocess images + Mermaid
  → build on default Title + Content layout (placeholders, theme tx1 colour)
  → pptxgenjs write({ outputType: 'blob' })
  → save dialog → writeFile(path, Uint8Array)
```

---

## 6. File Structure

```
capyedit/
├── src/
│   ├── components/
│   │   ├── Editor.tsx                 # TipTap WYSIWYG editor (uses imageManager for images)
│   │   ├── RawProseMirrorEditor.tsx   # Raw markdown source editor
│   │   ├── SourceCodeEditor.tsx       # Highlighted source editor for code/data files (highlight.js)
│   │   ├── Sidebar.tsx                # Outline + recent files
│   │   ├── TitleBar.tsx               # Toolbar + file info
│   │   ├── ThemeToggle.tsx            # Light/green toggle
│   │   ├── FindReplaceBar.tsx         # Find & replace UI
│   │   ├── TableContextMenu.tsx       # Right-click table menu
│   │   ├── SlashCommandMenu.tsx       # `/` command menu
│   │   ├── AIEditToolbar.tsx          # Floating AI/formatting toolbar
│   │   ├── AIChatSidebar.tsx          # Local Ollama chat sidebar
│   │   ├── AISettingsPanel.tsx        # General, Ollama, and Export settings
│   │   ├── GrammarReviewPanel.tsx     # Review & Refine Track Changes panel
│   │   ├── LatexPreviewPanel.tsx      # LaTeX PDF preview & compile panel
│   │   ├── ShortcutsHelp.tsx          # Keyboard shortcuts modal
│   │   ├── PresentMode.tsx            # Fullscreen presentation overlay
│   │   ├── ImageView.tsx              # Image NodeView with size selector
│   │   ├── AnimatedPresence.tsx       # Reusable popover animation wrapper
│   │   └── MermaidNodeView.tsx        # Mermaid diagram NodeView
│   ├── extensions/
│   │   ├── ResizableImage.ts          # Custom image extension with data-size
│   │   ├── CodeBlock.ts               # Code block: lowlight syntax highlighting + language switcher
│   │   ├── GrammarAssist.ts           # Inline Track Changes & grammar decorations
│   │   ├── LatexLivePreview.ts        # Visual Live Preview for .tex files
│   │   ├── SelectionHighlight.ts      # Persistent inactive selection highlight
│   │   └── MermaidBlock.ts            # Mermaid code-block extension
│   ├── hooks/
│   │   ├── useWorkspace.ts            # CapyEditHome workspace & profile state
│   │   ├── useWorkspaceActions.ts     # Workspace CRUD & profile handlers
│   │   ├── useFileOps.ts              # Open/save/save-as/new/load + shared undo/redo history
│   │   ├── useHistory.ts              # Shared document-level undo/redo (across modes)
│   │   ├── useFocusMode.ts            # Distraction-free Focus Mode + fullscreen sync
│   │   ├── useDocumentExport.ts       # Lazy PDF/Word/PPTX export actions
│   │   ├── useAppShortcuts.ts         # Global keyboard shortcut router
│   │   ├── useTauriMenuEvents.ts      # Native menu bar event subscriptions
│   │   ├── useTheme.ts                # Theme state + persistence
│   │   ├── useImagePaste.ts           # Clipboard image handling (content-addressable)
│   │   ├── useFileDrop.ts             # Drag-drop + file open events (content-addressable)
│   │   ├── useImageCleanup.ts         # Manual unused-image cleanup (GC-safe)
│   │   ├── useRecentFiles.ts          # Recent files persistence
│   │   ├── useOllama.ts               # Local Ollama connection + streaming generation
│   │   ├── useGrammarAssist.ts        # Review & Refine state and diff actions
│   │   └── useInlineAutocomplete.ts   # Ghost-text autocomplete hook
│   ├── lib/
│   │   ├── fileFormat.ts              # Format detection + supported text/code extensions
│   │   ├── cursor.ts                  # Cursor anchor capture/restore across mode switch
│   │   ├── markdown.ts                # Markdown → HTML converter
│   │   ├── pdf.ts                     # PDF export logic
│   │   ├── word.ts                    # Word (.docx) export logic
│   │   ├── pptx.ts                    # PowerPoint (.pptx) export logic
│   │   ├── present.ts                 # Markdown → slides parser
│   │   ├── mermaid.ts                 # Mermaid SVG renderer
│   │   ├── imageManager.ts            # Blob URL cache + markdown ↔ blob URL conversion
│   │   ├── imageStorage.ts            # Content-addressable image save + garbage collection
│   │   └── fonts.data.ts              # Embedded Sarabun font data
│   ├── App.tsx                        # Root layout + global state
│   ├── main.tsx                       # React entry
│   └── index.css                      # Tailwind + themes + editor styles
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs                     # Tauri setup + menu + CLI/Apple Events
│   │   └── main.rs                    # Entry point
│   ├── Cargo.toml
│   ├── tauri.conf.json                # App config + file associations + CSP
│   └── capabilities/
│       └── default.json               # Permissions
├── docs/superpowers/
│   ├── specs/                         # Design specs
│   └── plans/                         # Implementation plans
├── e2e/                               # Playwright E2E tests
├── src/test/                          # Test setup
└── package.json
```

---

## 7. Permissions

### 7.1 Tauri Capabilities

| Permission | Purpose |
|-----------|---------|
| `core:default` | Core Tauri APIs |
| `core:window:allow-set-title` | Update window title |
| `core:webview:allow-create-webview-window` | Open new windows |
| `core:window:allow-close` / `destroy` | Close windows |
| `core:event:allow-emit` | Emit menu events from Rust |
| `dialog:default` / `allow-open` / `allow-save` / `allow-confirm` / `allow-ask` | File dialogs and confirmations |
| `fs:default` | File system access |
| `fs:allow-read-text-file` | Read .md files |
| `fs:allow-read-file` | Read image files (binary) |
| `fs:allow-write-text-file` | Save .md files |
| `fs:allow-write-file` | Save image files (binary) |
| `fs:allow-mkdir` | Create assets/ directory |
| `fs:scope-home-recursive` | Access files anywhere in home dir |
| `clipboard-manager:allow-*` | Clipboard read/write/clear access |
| Rust command `compile_latex` | Allowlisted `xelatex`/`pdflatex`/`lualatex` (`-no-shell-escape`, no shell) |

### 7.2 macOS File Associations

| Extension | Role |
|-----------|------|
| .md | Editor |
| .markdown | Editor |
| .txt | Editor |
| .typ | Editor |
| .csv | Editor |
| .tsv | Editor |
| .yml | Editor |
| .yaml | Editor |
| .json / .jsonc | Editor |
| .toml / .ini / .cfg / .conf / .env / .properties | Editor |
| .xml / .html / .htm / .css / .scss / .less | Editor |
| .sh / .bash / .zsh | Editor |
| .js / .mjs / .cjs / .jsx / .ts / .tsx | Editor |
| .rb / .php / .py | Editor |
| .go / .rs / .java / .c / .h / .cpp / .cc / .hpp / .cs / .swift | Editor |
| .sql | Editor |

### 7.3 Content Security Policy

- `default-src 'self'`
- `img-src 'self' blob: data: asset: http://localhost:11434`
- `frame-src 'self' blob:`
- `object-src 'self' blob:`
- `style-src 'self' 'unsafe-inline'`
- `script-src 'self'`
- `connect-src 'self' ipc: http://ipc.localhost http://localhost:11434 http://127.0.0.1:11434`

---

## 8. Out of Scope (Future)

- Dark theme
- Export to HTML
- Spell check
- Project-based file tree
- Split-pane view
- Image drag from browser
- Math/LaTeX support
- Auto-save
- Multiple tabs within a single window
- Plugins / extensions marketplace
- Collaborative editing

---

## 9. Success Metrics

- **Startup time:** < 1 second
- **Bundle size:** < 5 MB (app) + < 2 MB (DMG)
- **Memory usage:** < 100 MB idle
- **File save:** < 100ms for 100KB file
- **Image paste:** < 500ms from clipboard to display
- **PDF export:** < 3s for a 10-page document
- **PPTX export:** < 3s for a 10-slide deck
