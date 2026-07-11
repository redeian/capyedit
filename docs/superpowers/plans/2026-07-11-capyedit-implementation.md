# CapyEdit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Typora-style WYSIWYG markdown editor using Tauri + React + TipTap

**Architecture:** Tauri desktop app with a React frontend. TipTap (ProseMirror) provides the WYSIWYG editing experience with markdown serialization. Tauri's dialog and fs APIs handle file operations. CSS custom properties drive a light/green theme system.

**Tech Stack:** Tauri 2.x, React 18, TypeScript, Tailwind CSS v4, shadcn/ui, TipTap, html2canvas, jspdf, lucide-react

---

## File Structure

```
capyedit/
├── src-tauri/
│   ├── src/
│   │   └── main.rs              # Tauri entry (default, no custom commands needed for v1)
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/
│   ├── components/
│   │   ├── Editor.tsx            # TipTap editor wrapper
│   │   ├── Sidebar.tsx           # Document outline panel
│   │   ├── TitleBar.tsx          # File name + unsaved indicator
│   │   └── ThemeToggle.tsx       # Light / Green theme switcher
│   ├── hooks/
│   │   ├── useFileOps.ts         # Tauri file dialog + fs calls
│   │   ├── useImagePaste.ts      # Clipboard image handling
│   │   └── useTheme.ts           # Theme state + localStorage
│   ├── lib/
│   │   ├── markdown.ts           # Markdown serialization helpers
│   │   └── pdf.ts                # PDF export logic
│   ├── App.tsx                   # Root layout: sidebar + editor + title bar
│   ├── main.tsx                  # React entry
│   └── index.css                 # Tailwind + theme CSS variables
├── index.html
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── vite.config.ts
```

---

### Task 1: Scaffold Tauri + React + Tailwind + shadcn Project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/index.css`
- Create: `src-tauri/Cargo.toml`
- Create: `src-tauri/tauri.conf.json`
- Create: `src-tauri/src/main.rs`
- Create: `src-tauri/capabilities/default.json`
- Create: `tailwind.config.ts`

- [ ] **Step 1: Create the project with Tauri CLI**

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit
npm create tauri-app@latest capyedit -- --template react-ts --manager npm
```

If the above interactive command doesn't work, manually scaffold:

```bash
# Manual scaffold
npm create vite@latest . -- --template react-ts
npm install
npm install -D @tauri-apps/cli@latest
npm install @tauri-apps/api@latest
npx tauri init
```

- [ ] **Step 2: Install frontend dependencies**

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit
npm install @tiptap/react @tiptap/starter-kit @tiptap/extension-image @tiptap/extension-markdown @tiptap/pm
npm install lucide-react
npm install html2canvas jspdf
npm install -D tailwindcss @tailwindcss/vite
```

- [ ] **Step 3: Configure Tailwind CSS v4**

Update `vite.config.ts`:

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig(async () => ({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? { protocol: "ws", host, port: 1421 }
      : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
}));
```

Replace `src/index.css` with:

```css
@import "tailwindcss";

@theme {
  --color-bg-primary: var(--bg-primary);
  --color-bg-editor: var(--bg-editor);
  --color-bg-sidebar: var(--bg-sidebar);
  --color-text-primary: var(--text-primary);
  --color-text-muted: var(--text-muted);
  --color-accent: var(--accent);
  --color-border: var(--border);
  --color-surface: var(--surface);
}

/* Light theme (default) */
:root,
.theme-light {
  --bg-primary: #ffffff;
  --bg-editor: #fafafa;
  --bg-sidebar: #f5f5f5;
  --text-primary: #1a1a1a;
  --text-muted: #6b7280;
  --accent: #3b82f6;
  --border: #e5e7eb;
  --surface: #ffffff;
}

/* Green theme */
.theme-green {
  --bg-primary: #f0f7f0;
  --bg-editor: #e8f5e9;
  --bg-sidebar: #eef6ee;
  --text-primary: #2e3b2e;
  --text-muted: #5a6b5a;
  --accent: #4caf50;
  --border: #c8e6c9;
  --surface: #f5faf5;
}

body {
  @apply bg-bg-primary text-text-primary;
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
```

- [ ] **Step 4: Configure Tauri permissions for dialog and fs**

Update `src-tauri/capabilities/default.json`:

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Capability for the main window",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "dialog:default",
    "dialog:allow-open",
    "dialog:allow-save",
    "fs:default",
    "fs:allow-read-text-file",
    "fs:allow-write-text-file"
  ]
}
```

- [ ] **Step 5: Write minimal App.tsx to verify setup**

`src/App.tsx`:

```tsx
function App() {
  return (
    <div className="h-screen flex flex-col">
      <h1 className="p-4 text-lg font-semibold">CapyEdit</h1>
    </div>
  );
}

export default App;
```

`src/main.tsx`:

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 6: Verify the app builds and runs**

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit
npm run tauri dev
```

Expected: Tauri window opens showing "CapyEdit" heading.

- [ ] **Step 7: Commit**

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit
git add -A
git commit -m "feat: scaffold Tauri + React + Tailwind project"
```

---

### Task 2: Theme System (useTheme hook + ThemeToggle)

**Files:**
- Create: `src/hooks/useTheme.ts`
- Create: `src/components/ThemeToggle.tsx`

- [ ] **Step 1: Write useTheme hook**

`src/hooks/useTheme.ts`:

```typescript
import { useState, useEffect, useCallback } from "react";

type Theme = "light" | "green";

const STORAGE_KEY = "capyedit-theme";

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem(STORAGE_KEY) as Theme) || "light";
    }
    return "light";
  });

  useEffect(() => {
    document.documentElement.className = `theme-${theme}`;
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "light" ? "green" : "light"));
  }, []);

  return { theme, toggleTheme };
}
```

- [ ] **Step 2: Write ThemeToggle component**

`src/components/ThemeToggle.tsx`:

```tsx
import { Sun, Leaf } from "lucide-react";

interface ThemeToggleProps {
  theme: "light" | "green";
  onToggle: () => void;
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  return (
    <button
      onClick={onToggle}
      className="p-2 rounded-md hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
      title={`Switch to ${theme === "light" ? "green" : "light"} theme`}
    >
      {theme === "light" ? <Leaf size={18} /> : <Sun size={18} />}
    </button>
  );
}
```

- [ ] **Step 3: Verify theme toggle works**

Update `src/App.tsx` temporarily to test:

```tsx
import { useTheme } from "./hooks/useTheme";
import { ThemeToggle } from "./components/ThemeToggle";

function App() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="h-screen flex flex-col">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <h1 className="text-lg font-semibold">CapyEdit</h1>
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </div>
    </div>
  );
}

export default App;
```

Run: `npm run tauri dev`
Expected: Toggle button switches between light and green themes.

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useTheme.ts src/components/ThemeToggle.tsx src/App.tsx
git commit -m "feat: add theme system with light and green themes"
```

---

### Task 3: Editor Component (TipTap)

**Files:**
- Create: `src/components/Editor.tsx`
- Create: `src/lib/markdown.ts`

- [ ] **Step 1: Write markdown serialization helpers**

`src/lib/markdown.ts`:

```typescript
// TipTap's markdown extension handles serialization internally.
// This module provides helpers for loading/saving markdown content.

/**
 * Parse markdown string into HTML for TipTap.
 * TipTap's built-in markdown extension handles the reverse (HTML → markdown).
 */
export function markdownToHtml(markdown: string): string {
  // TipTap's Markdown extension uses prosemirror-markdown under the hood.
  // We pass the raw markdown string and let the extension handle it.
  // For initial content loading, we convert markdown to HTML first.
  
  // Simple markdown → HTML conversion for initial load.
  // This handles the common cases. TipTap's markdown extension
  // will handle the round-trip after the initial load.
  let html = markdown;
  
  // Escape HTML tags in the markdown source
  html = html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  
  // Headings
  html = html.replace(/^###### (.+)$/gm, "<h6>$1</h6>");
  html = html.replace(/^##### (.+)$/gm, "<h5>$1</h5>");
  html = html.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  
  // Bold and italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  
  // Inline code
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  
  // Images
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');
  
  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  
  // Blockquotes
  html = html.replace(/^> (.+)$/gm, "<blockquote><p>$1</p></blockquote>");
  
  // Code blocks
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, "<pre><code>$2</code></pre>");
  
  // Horizontal rules
  html = html.replace(/^---$/gm, "<hr />");
  
  // Paragraphs (wrap remaining lines)
  const lines = html.split("\n");
  let result = "";
  let inList = false;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    
    if (!trimmed) {
      if (inList) { result += "</ul>\n"; inList = false; }
      continue;
    }
    
    // Unordered list
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      if (!inList) { result += "<ul>\n"; inList = true; }
      result += `<li>${trimmed.slice(2)}</li>\n`;
      continue;
    }
    
    // Ordered list
    if (/^\d+\.\s/.test(trimmed)) {
      if (!inList) { result += "<ol>\n"; inList = true; }
      result += `<li>${trimmed.replace(/^\d+\.\s/, "")}</li>\n`;
      continue;
    }
    
    if (inList) { result += "</ul>\n"; inList = false; }
    
    // Skip if already wrapped in block-level HTML
    if (trimmed.startsWith("<h") || trimmed.startsWith("<blockquote") || 
        trimmed.startsWith("<pre") || trimmed.startsWith("<hr") ||
        trimmed.startsWith("<ul") || trimmed.startsWith("<ol") ||
        trimmed.startsWith("</")) {
      result += trimmed + "\n";
    } else {
      result += `<p>${trimmed}</p>\n`;
    }
  }
  
  if (inList) result += "</ul>\n";
  
  return result.trim();
}
```

- [ ] **Step 2: Write Editor component**

`src/components/Editor.tsx`:

```tsx
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import ImageExtension from "@tiptap/extension-image";
import Markdown from "@tiptap/extension-markdown";
import { useEffect, useCallback } from "react";
import { markdownToHtml } from "../lib/markdown";

interface EditorProps {
  content: string;
  onUpdate: (markdown: string) => void;
  editorRef: React.MutableRefObject<Editor | null>;
}

export function TipTapEditor({ content, onUpdate, editorRef }: EditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
      }),
      ImageExtension.configure({
        inline: false,
        allowBase64: false,
      }),
      Markdown,
    ],
    content: markdownToHtml(content || ""),
    onUpdate: ({ editor: ed }) => {
      const md = ed.storage.markdown?.getMarkdown();
      onUpdate(md || "");
    },
    editorProps: {
      attributes: {
        class: "prose prose-sm max-w-none focus:outline-none min-h-full px-8 py-6",
      },
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor, editorRef]);

  // Update content when file changes externally
  useEffect(() => {
    if (editor && content !== undefined) {
      const currentMd = editor.storage.markdown?.getMarkdown() || "";
      if (content !== currentMd) {
        editor.commands.setContent(markdownToHtml(content || ""));
      }
    }
  }, [content, editor]);

  if (!editor) {
    return null;
  }

  return (
    <div className="flex-1 overflow-y-auto bg-bg-editor">
      <EditorContent editor={editor} />
    </div>
  );
}
```

- [ ] **Step 3: Verify editor renders**

Update `src/App.tsx`:

```tsx
import { useRef } from "react";
import type { Editor } from "@tiptap/react";
import { useTheme } from "./hooks/useTheme";
import { ThemeToggle } from "./components/ThemeToggle";
import { TipTapEditor } from "./components/Editor";

function App() {
  const { theme, toggleTheme } = useTheme();
  const editorRef = useRef<Editor | null>(null);

  return (
    <div className="h-screen flex flex-col">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-bg-primary">
        <h1 className="text-sm font-medium text-text-muted">CapyEdit</h1>
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </div>
      <TipTapEditor
        content="# Welcome to CapyEdit\n\nStart typing in **markdown** and see it rendered live."
        onUpdate={() => {}}
        editorRef={editorRef}
      />
    </div>
  );
}

export default App;
```

Run: `npm run tauri dev`
Expected: Editor shows rendered markdown with heading and bold text.

- [ ] **Step 4: Commit**

```bash
git add src/components/Editor.tsx src/lib/markdown.ts src/App.tsx
git commit -m "feat: add TipTap editor with markdown support"
```

---

### Task 4: File Operations (useFileOps hook)

**Files:**
- Create: `src/hooks/useFileOps.ts`

- [ ] **Step 1: Write useFileOps hook**

`src/hooks/useFileOps.ts`:

```typescript
import { useState, useCallback } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";

export interface FileState {
  path: string | null;
  name: string;
  content: string;
  savedContent: string;
  isDirty: boolean;
}

export function useFileOps() {
  const [fileState, setFileState] = useState<FileState>({
    path: null,
    name: "Untitled",
    content: "",
    savedContent: "",
    isDirty: false,
  });

  const updateContent = useCallback((newContent: string) => {
    setFileState((prev) => ({
      ...prev,
      content: newContent,
      isDirty: newContent !== prev.savedContent,
    }));
  }, []);

  const openFile = useCallback(async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [
          { name: "Markdown", extensions: ["md", "markdown"] },
          { name: "All Files", extensions: ["*"] },
        ],
      });

      if (!selected) return; // User cancelled

      const path = selected as string;
      const content = await readTextFile(path);
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";

      setFileState({
        path,
        name,
        content,
        savedContent: content,
        isDirty: false,
      });
    } catch (err) {
      console.error("Failed to open file:", err);
      throw err;
    }
  }, []);

  const saveFile = useCallback(async () => {
    try {
      if (fileState.path) {
        await writeTextFile(fileState.path, fileState.content);
        setFileState((prev) => ({
          ...prev,
          savedContent: prev.content,
          isDirty: false,
        }));
      } else {
        await saveFileAs();
      }
    } catch (err) {
      console.error("Failed to save file:", err);
      throw err;
    }
  }, [fileState]);

  const saveFileAs = useCallback(async () => {
    try {
      const path = await save({
        filters: [
          { name: "Markdown", extensions: ["md"] },
        ],
        defaultPath: fileState.name.endsWith(".md")
          ? fileState.name
          : `${fileState.name}.md`,
      });

      if (!path) return; // User cancelled

      await writeTextFile(path, fileState.content);
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";

      setFileState((prev) => ({
        ...prev,
        path,
        name,
        savedContent: prev.content,
        isDirty: false,
      }));
    } catch (err) {
      console.error("Failed to save file as:", err);
      throw err;
    }
  }, [fileState]);

  const newFile = useCallback(() => {
    setFileState({
      path: null,
      name: "Untitled",
      content: "",
      savedContent: "",
      isDirty: false,
    });
  }, []);

  return {
    fileState,
    updateContent,
    openFile,
    saveFile,
    saveFileAs,
    newFile,
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/hooks/useFileOps.ts
git commit -m "feat: add file operations hook (open, save, save as, new)"
```

---

### Task 5: Title Bar with File Info and Keyboard Shortcuts

**Files:**
- Create: `src/components/TitleBar.tsx`

- [ ] **Step 1: Write TitleBar component**

`src/components/TitleBar.tsx`:

```tsx
import { FileText, Save, FolderOpen, Plus, FileDown, PanelRightOpen } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

interface TitleBarProps {
  fileName: string;
  isDirty: boolean;
  theme: "light" | "green";
  onToggleTheme: () => void;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onExportPdf: () => void;
  onToggleSidebar: () => void;
  sidebarVisible: boolean;
}

export function TitleBar({
  fileName,
  isDirty,
  theme,
  onToggleTheme,
  onNew,
  onOpen,
  onSave,
  onExportPdf,
  onToggleSidebar,
  sidebarVisible,
}: TitleBarProps) {
  return (
    <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-bg-primary select-none">
      <div className="flex items-center gap-1">
        <button onClick={onNew} className="p-1.5 rounded hover:bg-black/5 transition-colors" title="New file (Cmd+N)">
          <Plus size={16} />
        </button>
        <button onClick={onOpen} className="p-1.5 rounded hover:bg-black/5 transition-colors" title="Open file (Cmd+O)">
          <FolderOpen size={16} />
        </button>
        <button onClick={onSave} className="p-1.5 rounded hover:bg-black/5 transition-colors" title="Save (Cmd+S)">
          <Save size={16} />
        </button>
        <div className="w-px h-4 bg-border mx-1" />
        <button onClick={onExportPdf} className="p-1.5 rounded hover:bg-black/5 transition-colors" title="Export PDF">
          <FileDown size={16} />
        </button>
        <div className="w-px h-4 bg-border mx-1" />
        <button
          onClick={onToggleSidebar}
          className={`p-1.5 rounded hover:bg-black/5 transition-colors ${sidebarVisible ? "bg-black/5" : ""}`}
          title="Toggle outline (Cmd+\)"
        >
          <PanelRightOpen size={16} />
        </button>
      </div>

      <div className="flex items-center gap-2 text-sm text-text-muted">
        <FileText size={14} />
        <span>{fileName}</span>
        {isDirty && <span className="text-accent font-bold">●</span>}
      </div>

      <ThemeToggle theme={theme} onToggle={onToggleTheme} />
    </div>
  );
}
```

- [ ] **Step 2: Add keyboard shortcuts to App.tsx**

Update `src/App.tsx` to wire up keyboard shortcuts:

```tsx
import { useRef, useEffect, useCallback } from "react";
import type { Editor } from "@tiptap/react";
import { useTheme } from "./hooks/useTheme";
import { useFileOps } from "./hooks/useFileOps";
import { ThemeToggle } from "./components/ThemeToggle";
import { TipTapEditor } from "./components/Editor";
import { TitleBar } from "./components/TitleBar";

function App() {
  const { theme, toggleTheme } = useTheme();
  const { fileState, updateContent, openFile, saveFile, saveFileAs, newFile } = useFileOps();
  const editorRef = useRef<Editor | null>(null);
  const [sidebarVisible, setSidebarVisible] = useState(true);

  const handleExportPdf = useCallback(() => {
    // Will be implemented in Task 8
    console.log("Export PDF");
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      
      if (mod && e.key === "n") {
        e.preventDefault();
        newFile();
      } else if (mod && e.key === "o") {
        e.preventDefault();
        openFile();
      } else if (mod && e.key === "s") {
        e.preventDefault();
        if (e.shiftKey) {
          saveFileAs();
        } else {
          saveFile();
        }
      } else if (mod && e.key === "\\") {
        e.preventDefault();
        setSidebarVisible((v) => !v);
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [newFile, openFile, saveFile, saveFileAs]);

  return (
    <div className="h-screen flex flex-col">
      <TitleBar
        fileName={fileState.name}
        isDirty={fileState.isDirty}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNew={newFile}
        onOpen={openFile}
        onSave={saveFile}
        onExportPdf={handleExportPdf}
        onToggleSidebar={() => setSidebarVisible((v) => !v)}
        sidebarVisible={sidebarVisible}
      />
      <div className="flex flex-1 overflow-hidden">
        {sidebarVisible && (
          <aside className="w-56 border-r border-border bg-bg-sidebar overflow-y-auto">
            <div className="p-3 text-xs font-medium text-text-muted uppercase tracking-wider">
              Outline
            </div>
            {/* Sidebar content will be implemented in Task 6 */}
          </aside>
        )}
        <TipTapEditor
          content={fileState.content}
          onUpdate={updateContent}
          editorRef={editorRef}
        />
      </div>
    </div>
  );
}

export default App;
```

Add the `useState` import:

```tsx
import { useRef, useEffect, useCallback, useState } from "react";
```

- [ ] **Step 3: Verify title bar and shortcuts work**

Run: `npm run tauri dev`
Expected: Title bar with buttons, file name display, dirty indicator, keyboard shortcuts.

- [ ] **Step 4: Commit**

```bash
git add src/components/TitleBar.tsx src/App.tsx
git commit -m "feat: add title bar with file info and keyboard shortcuts"
```

---

### Task 6: Sidebar — Document Outline

**Files:**
- Create: `src/components/Sidebar.tsx`

- [ ] **Step 1: Write Sidebar component**

`src/components/Sidebar.tsx`:

```tsx
import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Heading } from "lucide-react";

interface HeadingItem {
  level: number;
  text: string;
  pos: number;
}

interface SidebarProps {
  editor: Editor | null;
}

export function Sidebar({ editor }: SidebarProps) {
  const [headings, setHeadings] = useState<HeadingItem[]>([]);

  useEffect(() => {
    if (!editor) {
      setHeadings([]);
      return;
    }

    const updateHeadings = () => {
      const items: HeadingItem[] = [];
      editor.state.doc.descendants((node: any, pos: number) => {
        if (node.type.name === "heading") {
          const text = node.textContent;
          if (text) {
            items.push({ level: node.attrs.level, text, pos });
          }
        }
      });
      setHeadings(items);
    };

    // Initial update
    updateHeadings();

    // Update on every editor change
    editor.on("update", updateHeadings);
    return () => { editor.off("update", updateHeadings); };
  }, [editor]);

  const scrollToHeading = (pos: number) => {
    if (!editor) return;
    editor.commands.focus();
    editor.commands.setTextSelection({ from: pos, to: pos });
    const { view } = editor;
    const coords = view.coordsAtPos(pos);
    if (coords) {
      window.scrollTo({ top: coords.top - 100, behavior: "smooth" });
    }
  };

  if (headings.length === 0) {
    return (
      <div className="p-4 text-sm text-text-muted text-center">
        No headings found
      </div>
    );
  }

  return (
    <nav className="p-2 space-y-0.5">
      {headings.map((h, i) => (
        <button
          key={`${h.pos}-${i}`}
          onClick={() => scrollToHeading(h.pos)}
          className="w-full text-left px-2 py-1 rounded text-sm hover:bg-black/5 transition-colors truncate"
          style={{ paddingLeft: `${8 + (h.level - 1) * 16}px` }}
        >
          <span className="text-xs text-text-muted mr-1.5 font-mono">
            H{h.level}
          </span>
          {h.text}
        </button>
      ))}
    </nav>
  );
}
```

- [ ] **Step 2: Wire Sidebar into App.tsx**

Replace the sidebar placeholder in `App.tsx`:

```tsx
{sidebarVisible && (
  <aside className="w-56 border-r border-border bg-bg-sidebar overflow-y-auto flex flex-col">
    <div className="p-3 text-xs font-medium text-text-muted uppercase tracking-wider border-b border-border">
      Outline
    </div>
    <Sidebar editor={editorRef.current} />
  </aside>
)}
```

Add import:

```tsx
import { Sidebar } from "./components/Sidebar";
```

- [ ] **Step 3: Verify sidebar works**

Run: `npm run tauri dev`
Expected: Sidebar shows headings from the document. Clicking a heading scrolls to it. Toggle with `Cmd+\`.

- [ ] **Step 4: Commit**

```bash
git add src/components/Sidebar.tsx src/App.tsx
git commit -m "feat: add document outline sidebar"
```

---

### Task 7: Image Paste

**Files:**
- Create: `src/hooks/useImagePaste.ts`

- [ ] **Step 1: Write useImagePaste hook**

`src/hooks/useImagePaste.ts`:

```typescript
import { useEffect } from "react";
import type { Editor } from "@tiptap/react";
import { writeFile } from "@tauri-apps/plugin-fs";

interface UseImagePasteOptions {
  editor: Editor | null;
  filePath: string | null;
  onError: (message: string) => void;
  onNeedSave: () => void;
}

export function useImagePaste({ editor, filePath, onError, onNeedSave }: UseImagePasteOptions) {
  useEffect(() => {
    if (!editor) return;

    const handlePaste = async (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      let imageItem: DataTransferItem | null = null;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          imageItem = items[i];
          break;
        }
      }

      if (!imageItem) return; // No image in clipboard, let normal paste through

      event.preventDefault();

      if (!filePath) {
        onNeedSave();
        return;
      }

      try {
        const file = imageItem.getAsFile();
        if (!file) {
          onError("Could not read image from clipboard");
          return;
        }

        const buffer = await file.arrayBuffer();
        const uint8Array = new Uint8Array(buffer);

        // Determine file extension
        const ext = imageItem.type.split("/")[1] || "png";
        const timestamp = Date.now();
        const filename = `${timestamp}.${ext}`;

        // Save to assets directory alongside the markdown file
        const dir = filePath.substring(0, filePath.lastIndexOf("/"));
        const assetsDir = `${dir}/assets`;

        // Create assets directory if needed (Tauri fs writeFile creates parent dirs)
        await writeFile(`${assetsDir}/${filename}`, uint8Array);

        // Insert image into editor
        const relativePath = `assets/${filename}`;
        editor.chain().focus().setImage({ src: relativePath }).run();
      } catch (err) {
        onError(`Failed to save image: ${err}`);
      }
    };

    const editorElement = editor.view.dom;
    editorElement.addEventListener("paste", handlePaste);
    return () => editorElement.removeEventListener("paste", handlePaste);
  }, [editor, filePath, onError, onNeedSave]);
}
```

- [ ] **Step 2: Wire image paste into App.tsx**

Add to App.tsx:

```tsx
import { useImagePaste } from "./hooks/useImagePaste";

// Inside App component, add:
const [error, setError] = useState<string | null>(null);

useImagePaste({
  editor: editorRef.current,
  filePath: fileState.path,
  onError: (msg) => setError(msg),
  onNeedSave: () => setError("Save the file first to store images alongside it"),
});
```

Add a toast-like error display in the App component JSX:

```tsx
{error && (
  <div className="fixed bottom-4 right-4 bg-red-500 text-white px-4 py-2 rounded-lg shadow-lg text-sm z-50">
    {error}
    <button onClick={() => setError(null)} className="ml-3 font-bold">&times;</button>
  </div>
)}
```

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useImagePaste.ts src/App.tsx
git commit -m "feat: add image paste support"
```

---

### Task 8: PDF Export

**Files:**
- Create: `src/lib/pdf.ts`

- [ ] **Step 1: Write PDF export logic**

`src/lib/pdf.ts`:

```typescript
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

export async function exportToPdf(element: HTMLElement): Promise<Blob> {
  const canvas = await html2canvas(element, {
    scale: 2, // Retina quality
    useCORS: true,
    logging: false,
    backgroundColor: "#ffffff",
  });

  const imgData = canvas.toDataURL("image/png");
  const imgWidth = 210; // A4 width in mm
  const pageHeight = 297; // A4 height in mm
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  const pdf = new jsPDF("p", "mm", "a4");
  let heightLeft = imgHeight;
  let position = 0;

  // First page
  pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  // Additional pages if content overflows
  while (heightLeft > 0) {
    position = heightLeft - imgHeight; // Move up by page height
    pdf.addPage();
    pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  return pdf.output("blob");
}
```

- [ ] **Step 2: Wire PDF export into App.tsx**

Update the `handleExportPdf` callback in App.tsx:

```tsx
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { exportToPdf } from "./lib/pdf";

const handleExportPdf = useCallback(async () => {
  if (!editorRef.current) return;

  try {
    const editorElement = editorRef.current.view.dom;
    const blob = await exportToPdf(editorElement);

    const path = await save({
      filters: [{ name: "PDF", extensions: ["pdf"] }],
      defaultPath: fileState.name.replace(/\.md$/, "") + ".pdf",
    });

    if (!path) return; // User cancelled

    const arrayBuffer = await blob.arrayBuffer();
    await writeFile(path, new Uint8Array(arrayBuffer));
  } catch (err) {
    console.error("PDF export failed:", err);
    setError(`PDF export failed: ${err}`);
  }
}, [fileState.name]);
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/pdf.ts src/App.tsx
git commit -m "feat: add PDF export"
```

---

### Task 9: Error Handling Polish

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Add auto-dismissing toast for errors**

Replace the simple error display with a proper auto-dismissing toast. Add to `src/App.tsx`:

```tsx
// Add useEffect for auto-dismiss
useEffect(() => {
  if (error) {
    const timer = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(timer);
  }
}, [error]);
```

- [ ] **Step 2: Add close confirmation for unsaved changes**

Add to `src/App.tsx`:

```tsx
// Close confirmation
useEffect(() => {
  const handleBeforeUnload = (e: BeforeUnloadEvent) => {
    if (fileState.isDirty) {
      e.preventDefault();
    }
  };
  window.addEventListener("beforeunload", handleBeforeUnload);
  return () => window.removeEventListener("beforeunload", handleBeforeUnload);
}, [fileState.isDirty]);
```

- [ ] **Step 3: Commit**

```bash
git add src/App.tsx
git commit -m "feat: add error toasts and unsaved changes confirmation"
```

---

### Task 10: Final Integration and Polish

**Files:**
- Modify: `src/App.tsx` (final version)
- Modify: `src/index.css` (final theme polish)

- [ ] **Step 1: Write the final App.tsx**

`src/App.tsx`:

```tsx
import { useRef, useEffect, useCallback, useState } from "react";
import type { Editor } from "@tiptap/react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { useTheme } from "./hooks/useTheme";
import { useFileOps } from "./hooks/useFileOps";
import { useImagePaste } from "./hooks/useImagePaste";
import { TipTapEditor } from "./components/Editor";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { exportToPdf } from "./lib/pdf";

function App() {
  const { theme, toggleTheme } = useTheme();
  const { fileState, updateContent, openFile, saveFile, saveFileAs, newFile } = useFileOps();
  const editorRef = useRef<Editor | null>(null);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auto-dismiss error toasts
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Close confirmation for unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (fileState.isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [fileState.isDirty]);

  // Image paste
  useImagePaste({
    editor: editorRef.current,
    filePath: fileState.path,
    onError: (msg) => setError(msg),
    onNeedSave: () => setError("Save the file first to store images alongside it"),
  });

  // PDF export
  const handleExportPdf = useCallback(async () => {
    if (!editorRef.current) return;
    try {
      const editorElement = editorRef.current.view.dom;
      const blob = await exportToPdf(editorElement);
      const path = await save({
        filters: [{ name: "PDF", extensions: ["pdf"] }],
        defaultPath: fileState.name.replace(/\.md$/, "") + ".pdf",
      });
      if (!path) return;
      const arrayBuffer = await blob.arrayBuffer();
      await writeFile(path, new Uint8Array(arrayBuffer));
    } catch (err) {
      setError(`PDF export failed: ${err}`);
    }
  }, [fileState.name]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === "n") { e.preventDefault(); newFile(); }
      else if (mod && e.key === "o") { e.preventDefault(); openFile(); }
      else if (mod && e.key === "s") {
        e.preventDefault();
        e.shiftKey ? saveFileAs() : saveFile();
      }
      else if (mod && e.key === "\\") { e.preventDefault(); setSidebarVisible((v) => !v); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [newFile, openFile, saveFile, saveFileAs]);

  return (
    <div className="h-screen flex flex-col">
      <TitleBar
        fileName={fileState.name}
        isDirty={fileState.isDirty}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNew={newFile}
        onOpen={openFile}
        onSave={saveFile}
        onExportPdf={handleExportPdf}
        onToggleSidebar={() => setSidebarVisible((v) => !v)}
        sidebarVisible={sidebarVisible}
      />
      <div className="flex flex-1 overflow-hidden">
        {sidebarVisible && (
          <aside className="w-56 border-r border-border bg-bg-sidebar overflow-y-auto flex flex-col shrink-0">
            <div className="p-3 text-xs font-medium text-text-muted uppercase tracking-wider border-b border-border">
              Outline
            </div>
            <Sidebar editor={editorRef.current} />
          </aside>
        )}
        <TipTapEditor
          content={fileState.content}
          onUpdate={updateContent}
          editorRef={editorRef}
        />
      </div>
      {error && (
        <div className="fixed bottom-4 right-4 bg-red-500 text-white px-4 py-2 rounded-lg shadow-lg text-sm z-50 flex items-center gap-3">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold hover:opacity-80">&times;</button>
        </div>
      )}
    </div>
  );
}

export default App;
```

- [ ] **Step 2: Add editor prose styles to index.css**

Add to `src/index.css`:

```css
/* TipTap editor styles */
.ProseMirror {
  min-height: 100%;
  outline: none;
}

.ProseMirror h1 { font-size: 1.875rem; font-weight: 700; margin: 1.5rem 0 0.5rem; line-height: 1.2; }
.ProseMirror h2 { font-size: 1.5rem; font-weight: 600; margin: 1.25rem 0 0.5rem; line-height: 1.3; }
.ProseMirror h3 { font-size: 1.25rem; font-weight: 600; margin: 1rem 0 0.5rem; line-height: 1.4; }
.ProseMirror h4 { font-size: 1.125rem; font-weight: 600; margin: 0.75rem 0 0.5rem; }
.ProseMirror h5 { font-size: 1rem; font-weight: 600; margin: 0.75rem 0 0.5rem; }
.ProseMirror h6 { font-size: 0.875rem; font-weight: 600; margin: 0.75rem 0 0.5rem; text-transform: uppercase; letter-spacing: 0.05em; }

.ProseMirror p { margin: 0.5rem 0; line-height: 1.7; }

.ProseMirror ul, .ProseMirror ol { margin: 0.5rem 0; padding-left: 1.5rem; }
.ProseMirror li { margin: 0.25rem 0; }

.ProseMirror blockquote {
  border-left: 3px solid var(--accent);
  margin: 0.75rem 0;
  padding: 0.25rem 1rem;
  color: var(--text-muted);
  font-style: italic;
}

.ProseMirror pre {
  background: #1a1a2e;
  color: #e0e0e0;
  border-radius: 8px;
  padding: 1rem;
  margin: 0.75rem 0;
  overflow-x: auto;
  font-size: 0.875rem;
  line-height: 1.5;
}

.ProseMirror code {
  background: rgba(0, 0, 0, 0.08);
  border-radius: 4px;
  padding: 0.125rem 0.375rem;
  font-size: 0.875em;
  font-family: "SF Mono", "Fira Code", "Fira Mono", monospace;
}

.ProseMirror pre code {
  background: none;
  padding: 0;
  border-radius: 0;
}

.ProseMirror img {
  max-width: 100%;
  height: auto;
  border-radius: 8px;
  margin: 1rem 0;
  display: block;
}

.ProseMirror hr {
  border: none;
  border-top: 1px solid var(--border);
  margin: 1.5rem 0;
}

.ProseMirror a {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.ProseMirror a:hover {
  opacity: 0.8;
}

/* Selection color */
.ProseMirror ::selection {
  background: rgba(59, 130, 246, 0.2);
}

.theme-green .ProseMirror ::selection {
  background: rgba(76, 175, 80, 0.2);
}
```

- [ ] **Step 3: Full build test**

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit
npm run tauri build
```

Expected: App builds without errors.

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "feat: final integration and polish"
```

---

## Self-Review Checklist

- [ ] **Spec coverage:** Every section from the spec has a corresponding task:
  - Editor Core → Task 3
  - File Operations → Task 4
  - Sidebar (Document Outline) → Task 6
  - Image Paste → Task 7
  - PDF Export → Task 8
  - Themes → Task 2
  - Error Handling → Task 9
  - Title Bar + Shortcuts → Task 5
  - Project Scaffold → Task 1
  - Final Polish → Task 10

- [ ] **Placeholder scan:** No TBD, TODO, or incomplete code blocks. Every step has complete code.

- [ ] **Type consistency:** All imports, function names, and type references are consistent across tasks.

- [ ] **Scope check:** Focused on a single Tauri app. No decomposition needed.
