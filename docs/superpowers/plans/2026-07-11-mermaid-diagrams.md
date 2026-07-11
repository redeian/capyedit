# Mermaid Diagram Rendering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Mermaid diagram rendering to CapyEdit so that fenced code blocks with language `mermaid` are rendered as SVG diagrams inline in the WYSIWYG editor, while remaining editable as source code.

**Architecture:** A custom TipTap `MermaidBlock` node extension intercepts ````mermaid` fenced code blocks during markdown parsing (via `@tiptap/markdown`'s `parseMarkdown` API) and renders them as SVG diagrams using a React NodeView powered by the `mermaid` library. The node serializes back to ````mermaid` blocks on save. The raw source mode shows mermaid code as-is. PDF export includes rendered diagrams.

**Tech Stack:** React 19, TypeScript, TipTap 3.x, mermaid (npm), Tailwind CSS v4

**Worktree:** `../capyedit-mermaid` (branch `feat/mermaid-diagrams`)

---

## File Structure

### New Files
- `src/lib/mermaid.ts` — Mermaid initialization, render helper, error handling, theme config
- `src/components/MermaidNodeView.tsx` — React NodeView that renders mermaid source as SVG diagram
- `src/extensions/MermaidBlock.ts` — Custom TipTap node extension with markdown parse/serialize hooks

### Modified Files
- `src/components/Editor.tsx` — Register MermaidBlock extension
- `src/index.css` — Add mermaid diagram styles (responsive sizing, error states, theme colors)
- `package.json` — Add `mermaid` dependency

---

### Task 1: Install mermaid dependency

- [ ] **Step 1: Install mermaid package**

Run in the worktree directory:

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit-mermaid
npm install mermaid
```

Expected: `mermaid` added to `dependencies` in `package.json`.

- [ ] **Step 2: Verify install**

```bash
node -e "require('mermaid')"
```

Expected: no error (mermaid loads).

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add mermaid dependency"
```

---

### Task 2: Create mermaid renderer utility

**Files:**
- Create: `src/lib/mermaid.ts`

This module initializes mermaid once, provides a `renderMermaid` function that returns SVG, and handles errors gracefully. It maps the current theme (light/green) to mermaid's built-in themes.

- [ ] **Step 1: Create `src/lib/mermaid.ts`**

```typescript
import mermaid from "mermaid";

let initialized = false;

type MermaidTheme = "default" | "forest";

const themeMap: Record<string, MermaidTheme> = {
  light: "default",
  green: "forest",
};

export function initMermaid(theme: string = "light"): void {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: themeMap[theme] || "default",
    securityLevel: "loose",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  });
  initialized = true;
}

export function reinitMermaid(theme: string): void {
  initialized = false;
  initMermaid(theme);
}

export interface MermaidRenderSuccess {
  svg: string;
  error: null;
}

export interface MermaidRenderError {
  svg: null;
  error: string;
}

export type MermaidRenderResult = MermaidRenderSuccess | MermaidRenderError;

/**
 * Render mermaid source to SVG string.
 * Returns { svg: string } on success, { error: string } on failure.
 */
export async function renderMermaid(
  id: string,
  source: string,
  theme: string = "light",
): Promise<MermaidRenderResult> {
  initMermaid(theme);
  try {
    const { svg } = await mermaid.render(id, source);
    return { svg, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { svg: null, error: message };
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/mermaid.ts
git commit -m "feat: add mermaid renderer utility with theme support"
```

---

### Task 3: Create MermaidNodeView component

**Files:**
- Create: `src/components/MermaidNodeView.tsx`

This is a React NodeView that TipTap renders inside the editor for mermaid blocks. It shows the rendered SVG diagram, with the source code visible on click for editing. It handles loading, error, and re-render states.

- [ ] **Step 1: Create `src/components/MermaidNodeView.tsx`**

```typescript
import { useState, useEffect, useRef, useCallback } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { renderMermaid } from "../lib/mermaid";

export function MermaidNodeView({ node, editor, selected }: NodeViewProps) {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editCode, setEditCode] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const renderIdRef = useRef(0);

  const source = node.textContent || "";

  // Detect theme from the DOM
  const getTheme = useCallback(() => {
    return document.documentElement.classList.contains("theme-green") ? "green" : "light";
  }, []);

  // Render the diagram
  const doRender = useCallback(async () => {
    if (!source.trim()) {
      setSvg(null);
      setError("Empty mermaid block");
      return;
    }

    const renderId = `mermaid-${renderIdRef.current++}-${Date.now()}`;
    const result = await renderMermaid(renderId, source, getTheme());

    if (result.svg) {
      setSvg(result.svg);
      setError(null);
    } else {
      setSvg(null);
      setError(result.error);
    }
  }, [source, getTheme]);

  // Re-render when source or theme changes
  useEffect(() => {
    doRender();
  }, [doRender]);

  // Re-render on theme change (MutationObserver on <html> class)
  useEffect(() => {
    const observer = new MutationObserver(() => {
      doRender();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [doRender]);

  // Focus textarea when entering edit mode
  useEffect(() => {
    if (editing && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [editing]);

  // Click to toggle source view
  const handleClick = () => {
    if (!editing) {
      setShowSource((v) => !v);
    }
  };

  // Double-click to enter edit mode
  const handleDoubleClick = () => {
    setEditing(true);
    setEditCode(source);
  };

  // Save edited code — replace the node's text content in the ProseMirror doc
  const handleSave = () => {
    const { tr } = editor.state;
    const newTextNode = editor.schema.text(editCode);
    const newNode = node.type.create(node.attrs, newTextNode);
    const newTr = tr.replaceWith(node.pos, node.pos + node.nodeSize, newNode);
    editor.view.dispatch(newTr);
    setEditing(false);
    setShowSource(false);
  };

  // Cancel editing
  const handleCancel = () => {
    setEditing(false);
    setEditCode("");
  };

  // Keyboard shortcuts in edit mode
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      handleCancel();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSave();
    }
  };

  return (
    <div
      className={`mermaid-block my-4 rounded-lg border-2 transition-colors ${
        selected
          ? "border-accent bg-accent/5"
          : "border-border bg-bg-sidebar/50"
      }`}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      contentEditable={false}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-bg-sidebar rounded-t-lg">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" width="14" height="14" className="text-accent" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
          </svg>
          <span className="text-xs font-medium text-text-muted">mermaid</span>
          {error && <span className="text-[10px] text-red-500">— render error</span>}
        </div>
        {!editing && (
          <button
            onClick={(e) => { e.stopPropagation(); setShowSource((v) => !v); }}
            className="text-[10px] px-1.5 py-0.5 rounded bg-black/5 hover:bg-black/10 text-text-muted transition-colors"
            title="Toggle source code"
          >
            {showSource ? "Hide source" : "Show source"}
          </button>
        )}
      </div>

      {/* Edit mode: textarea */}
      {editing ? (
        <div className="p-3">
          <textarea
            ref={textareaRef}
            value={editCode}
            onChange={(e) => setEditCode(e.target.value)}
            onKeyDown={handleKeyDown}
            className="w-full min-h-[100px] font-mono text-xs bg-bg-primary border border-border rounded-lg p-2 text-text-primary outline-none focus:border-accent resize-y"
            spellCheck={false}
          />
          <div className="flex items-center justify-between mt-2">
            <span className="text-[10px] text-text-muted">Esc to cancel · ⌘Enter to save</span>
            <div className="flex gap-1.5">
              <button
                onClick={handleCancel}
                className="text-[11px] px-2 py-1 rounded bg-black/5 hover:bg-black/10 text-text-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="text-[11px] px-2 py-1 rounded bg-accent text-white hover:opacity-90 transition-opacity"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Rendered diagram */}
          {svg && !showSource && (
            <div
              className="mermaid-svg-container p-4 flex justify-center overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )}

          {/* Error state */}
          {error && !showSource && (
            <div className="p-4 text-center">
              <div className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg p-3 inline-block">
                <p className="font-medium mb-1">Mermaid render error</p>
                <p className="font-mono text-[11px]">{error}</p>
              </div>
            </div>
          )}

          {/* Source code (toggled, or shown when diagram is empty) */}
          {(showSource || (!svg && !error)) && (
            <pre className="mermaid-source px-3 py-2 overflow-x-auto">
              <code className="text-xs font-mono text-text-muted whitespace-pre">{source}</code>
            </pre>
          )}
        </>
      )}

      {/* Hint text */}
      {!editing && (
        <div className="px-3 py-1 border-t border-border text-[10px] text-text-muted/60 flex items-center gap-2">
          <span>Double-click to edit</span>
          <span>·</span>
          <span>Click to {showSource ? "hide" : "show"} source</span>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/MermaidNodeView.tsx
git commit -m "feat: add MermaidNodeView component for rendering diagrams in editor"
```

---

### Task 4: Create MermaidBlock TipTap extension

**Files:**
- Create: `src/extensions/MermaidBlock.ts`

This custom TipTap node extension defines a `mermaidBlock` node that:
- Stores mermaid source as text content (`content: "text*"`)
- Uses the MermaidNodeView as its NodeView
- Parses from HTML (`<div data-language="mermaid">`)
- Renders to HTML (`<div data-language="mermaid">`)
- Registers for the `code` markdown token type (same as codeBlock) with `parseMarkdown` that checks `token.lang === "mermaid"`
- Serializes to markdown as ````mermaid` fenced code blocks via `renderMarkdown`
- Uses priority 101 to run before the default codeBlock extension (priority 100)

- [ ] **Step 1: Create `src/extensions/MermaidBlock.ts`**

```typescript
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { MermaidNodeView } from "../components/MermaidNodeView";

export const MermaidBlock = Node.create({
  name: "mermaidBlock",

  // Priority 101 ensures this extension's parseMarkdown runs before
  // the default codeBlock extension (priority 100) for the "code" token.
  priority: 101,

  group: "block",

  content: "text*",

  marks: "",

  code: true,

  defining: true,

  addAttributes() {
    return {
      language: {
        default: "mermaid",
        parseHTML: (el) => el.getAttribute("data-language") || "mermaid",
        renderHTML: (attrs) => {
          if (!attrs.language) return {};
          return { "data-language": attrs.language };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-language='mermaid']",
        priority: 100,
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-language": "mermaid" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MermaidNodeView);
  },

  addCommands() {
    return {
      setMermaidBlock:
        (attributes?: Record<string, string>) =>
        ({ commands }) => {
          return commands.setNode(this.name, attributes);
        },
    };
  },

  // ── Markdown token name ──
  // Register for the "code" token type (same as codeBlock).
  // Our handler runs first (priority 101) and only matches when lang === "mermaid".
  markdownTokenName: "code",

  // ── Markdown parsing ──
  // Called when a "code" token is encountered during markdown → ProseMirror parsing.
  // Return our node only when token.lang === "mermaid".
  // Return undefined/null for all other code blocks so the codeBlock handler takes them.
  parseMarkdown: (token: any, helpers: any) => {
    if (token.lang !== "mermaid") {
      return undefined; // let the next handler (codeBlock) try
    }
    return helpers.createNode(
      "mermaidBlock",
      { language: "mermaid" },
      token.text ? [helpers.createTextNode(token.text)] : [],
    );
  },

  // ── Markdown serialization ──
  // Called when a mermaidBlock node is serialized to markdown.
  renderMarkdown: (node: any, helpers: any) => {
    const lines = [`\`\`\`mermaid`];
    if (node.content) {
      lines.push(helpers.renderChildren(node.content));
    }
    lines.push("```");
    return lines.join("\n");
  },
});
```

- [ ] **Step 2: Commit**

```bash
git add src/extensions/MermaidBlock.ts
git commit -m "feat: add MermaidBlock TipTap node extension with markdown parse/serialize"
```

---

### Task 5: Register MermaidBlock in the editor

**Files:**
- Modify: `src/components/Editor.tsx`

Add the MermaidBlock extension to the TipTap editor's extension list.

- [ ] **Step 1: Add import and register extension**

In `src/components/Editor.tsx`, add the import at the top:

```typescript
import { MermaidBlock } from "../extensions/MermaidBlock";
```

Then add `MermaidBlock` to the extensions array in `useEditor`, after the other extensions:

```typescript
const editor = useEditor({
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
    }),
    ImageExtension.configure({
      inline: false,
      allowBase64: false,
    }),
    Markdown.configure({
      indentation: { style: "space", size: 2 },
    }),
    Table.configure({
      resizable: true,
    }),
    TableRow,
    TableCell,
    TableHeader,
    MermaidBlock, // <-- add here
  ],
  // ...
});
```

The exact location in the file is the `extensions` array inside `useEditor({...})`. The `MermaidBlock` should be added after `TableHeader` and before the closing `]`.

- [ ] **Step 2: Verify the editor compiles**

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit-mermaid
npx tsc --noEmit
```

Expected: No type errors. If there are errors, fix them.

- [ ] **Step 3: Commit**

```bash
git add src/components/Editor.tsx
git commit -m "feat: register MermaidBlock extension in TipTap editor"
```

---

### Task 6: Add CSS styles for mermaid diagrams

**Files:**
- Modify: `src/index.css`

Add styles for the mermaid block container, SVG container, source code view, and error state. These styles ensure diagrams are responsive, scroll horizontally when too wide, and match the editor's theme.

- [ ] **Step 1: Add mermaid styles to `src/index.css`**

Append the following at the end of `src/index.css`:

```css
/* ── Mermaid diagram styles ── */

.mermaid-block {
  user-select: none;
}

.mermaid-block .mermaid-svg-container svg {
  max-width: 100%;
  height: auto;
}

.mermaid-block .mermaid-svg-container svg * {
  /* Prevent mermaid's inline styles from breaking our layout */
  max-width: 100%;
}

.mermaid-block .mermaid-source {
  background: rgba(0, 0, 0, 0.03);
  border-radius: 0 0 8px 8px;
}

.theme-green .mermaid-block .mermaid-source {
  background: rgba(0, 0, 0, 0.02);
}

/* Mermaid error state */
.mermaid-block .mermaid-error {
  font-family: "SF Mono", "Fira Code", monospace;
  font-size: 0.75rem;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/index.css
git commit -m "style: add mermaid diagram CSS styles"
```

---

### Task 7: Verify the build compiles

- [ ] **Step 1: Run TypeScript check**

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit-mermaid
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 2: Run Vite build**

```bash
npx vite build
```

Expected: Build succeeds with no errors.

- [ ] **Step 3: Commit any remaining fixes**

```bash
git add -A
git commit -m "chore: fix build issues after mermaid integration"
```

---

### Task 8: Manual smoke test

- [ ] **Step 1: Start the dev server**

```bash
cd /Users/chatchaiwangwiwattana/Documents/Projects/capyedit-mermaid
npm run tauri:dev
```

Expected: App launches without errors.

- [ ] **Step 2: Test mermaid rendering**

In the editor, type or paste the following markdown:

````markdown
```mermaid
graph TD
    A[Start] --> B{Is it working?}
    B -->|Yes| C[Great!]
    B -->|No| D[Debug]
    D --> B
```
````

Expected: The mermaid code block renders as an SVG flowchart diagram with a header bar showing "mermaid" and a "Show source" button.

- [ ] **Step 3: Test source toggle**

Click the "Show source" button. Expected: The raw mermaid source code is displayed instead of the diagram. Click "Hide source" to see the diagram again.

- [ ] **Step 4: Test double-click editing**

Double-click the mermaid block. Expected: A textarea appears with the mermaid source code. Edit the code and press ⌘Enter to save. Expected: The diagram re-renders with the changes.

- [ ] **Step 5: Test theme switching**

Toggle between light and green themes. Expected: The mermaid diagram re-renders with the corresponding theme (default for light, forest for green).

- [ ] **Step 6: Test error handling**

Type invalid mermaid syntax:

````markdown
```mermaid
invalid syntax here
```
````

Expected: A red error box appears showing the mermaid render error message.

- [ ] **Step 7: Test raw source mode**

Toggle to raw source mode (Cmd+Shift+M). Expected: The mermaid code appears as raw markdown text (````mermaid` blocks), not as rendered diagrams.

- [ ] **Step 8: Test save and reload**

Save the file, close it, and reopen it. Expected: The mermaid diagram renders correctly after reload.

- [ ] **Step 9: Test regular code blocks still work**

Type a regular code block:

````markdown
```javascript
console.log("hello");
```
````

Expected: This renders as a normal code block (not a mermaid block).

- [ ] **Step 10: Commit final changes**

```bash
git add -A
git commit -m "feat: complete mermaid diagram rendering integration"
```

---

## Self-Review

### 1. Spec Coverage
- **Mermaid rendering in WYSIWYG mode** — Task 3 (MermaidNodeView) + Task 4 (MermaidBlock extension) + Task 5 (register in editor)
- **Markdown round-trip (````mermaid` blocks)** — Task 4 (parseMarkdown + renderMarkdown on MermaidBlock)
- **Source code toggle** — Task 3 (showSource state in MermaidNodeView)
- **Double-click editing** — Task 3 (editing state + textarea in MermaidNodeView)
- **Theme support** — Task 2 (themeMap in mermaid.ts) + Task 3 (MutationObserver for theme changes)
- **Error handling** — Task 2 (try/catch in renderMermaid) + Task 3 (error state rendering)
- **Raw source mode** — No changes needed; raw mode shows markdown source as-is
- **Regular code blocks unaffected** — Task 4 (parseMarkdown returns undefined for non-mermaid lang)
- **PDF export** — No changes needed; mermaid renders inline SVG in the DOM, which html2canvas captures

### 2. Placeholder Scan
No placeholders, TODOs, or "implement later" patterns found.

### 3. Type Consistency
- `renderMermaid(id, source, theme)` — called from MermaidNodeView with matching signature
- `MermaidBlock.parseMarkdown(token, helpers)` — matches @tiptap/markdown API (returns ProseMirror JSON or undefined)
- `MermaidBlock.renderMarkdown(node, helpers)` — matches @tiptap/markdown API (returns markdown string)
- `MermaidNodeView` receives `NodeViewProps` from `@tiptap/react` — `{ node, editor, selected }` are standard props
- `MermaidBlock` priority 101 > codeBlock default 100 — ensures our parseMarkdown runs first

### 4. Edge Cases
- **Empty mermaid block**: Shows "Empty mermaid block" error message
- **Invalid mermaid syntax**: Shows mermaid's error message in a red box
- **Theme switch while editing**: MutationObserver triggers re-render
- **Multiple mermaid blocks**: Each gets a unique render ID via `renderIdRef`
- **Very wide diagrams**: `overflow-x-auto` on the SVG container enables horizontal scroll
- **No text content**: `node.textContent || ""` handles empty nodes gracefully
