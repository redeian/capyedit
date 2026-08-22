import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ResizableImage } from "../extensions/ResizableImage";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { Markdown } from "@tiptap/markdown";
import { TaskItem } from "@tiptap/extension-task-item";
import { CheckboxTaskList } from "../extensions/TaskList";
import { CopyableCodeBlock } from "../extensions/CodeBlock";
import { MermaidBlock } from "../extensions/MermaidBlock";
import { TableContextMenu } from "./TableContextMenu";
import { SlashCommandMenu } from "./SlashCommandMenu";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  clearBlobUrlCache,
  resolveMarkdownImages,
  relativizeMarkdownImages,
} from "../lib/imageManager";
import { slugify } from "../lib/slug";
import { applyCursorAnchor, scrollToCursor, type CursorAnchor } from "../lib/cursor";

interface EditorProps {
  content: string;
  onUpdate: (markdown: string) => void;
  editorRef: React.MutableRefObject<Editor | null>;
  fileDir?: string | null;
  onEditorReady?: (editor: Editor | null) => void;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  initialScrollTop?: number;
  slashMenuTrigger?: number;
  onOpenAI?: () => void;
  onOpenHermes?: () => void;
  /** Cursor anchor to restore after a mode switch. */
  initialAnchor?: CursorAnchor | null;
  onAnchorApplied?: () => void;
}

// Load content into the editor WITHOUT adding to the undo history.
// TipTap's setContent() always adds to history, so after a fresh editor
// is created (e.g. switching raw→render), the history would contain
// [empty] → [loaded content], making undo wipe the entire document.
function loadContentWithoutHistory(editor: Editor, content: string) {
  const mdManager = (editor as any).markdown;
  if (mdManager?.parse) {
    const mdContent = mdManager.parse(content || "");
    if (mdContent) {
      const doc = editor.schema.nodeFromJSON(mdContent);
      const tr = editor.state.tr;
      tr.replaceWith(0, editor.state.doc.content.size, doc);
      tr.setMeta("addToHistory", false);
      tr.setMeta("preventUpdate", true);
      editor.view.dispatch(tr);
      return;
    }
  }
  // Fallback: use setContent if markdown parser is unavailable
  editor.commands.setContent(content || "", { contentType: "markdown" as any });
}

// ── Internal anchor links (#slug → jump to heading) ─────────────────────────

/** Map heading slug → absolute document position (first occurrence wins). */
export function headingSlugIndex(editor: Editor): Map<string, number> {
  const index = new Map<string, number>();
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      const slug = slugify(node.textContent);
      if (slug && !index.has(slug)) index.set(slug, pos);
    }
  });
  return index;
}

/** Scroll the editor's outer scroll container so a document position is visible. */
function scrollEditorToPos(
  editor: Editor,
  scrollRef: React.RefObject<HTMLDivElement | null> | undefined,
  pos: number,
): void {
  const container = scrollRef?.current;
  if (!container) return;
  const coords = editor.view.coordsAtPos(pos);
  if (!coords) return;
  const containerTop = container.getBoundingClientRect().top;
  container.scrollTop += coords.top - containerTop - 24;
}

export function TipTapEditor({
  content,
  onUpdate,
  editorRef,
  fileDir,
  onEditorReady,
  scrollRef,
  initialScrollTop,
  slashMenuTrigger,
  onOpenAI,
  onOpenHermes,
  initialAnchor,
  onAnchorApplied,
}: EditorProps) {
  const lastResolvedFileDirRef = useRef<string | null>(null);
  // Track whether the latest content prop change originated from the
  // editor's own onUpdate (typing, paste, etc.). When true, the content
  // loading effect should skip — otherwise it would reload the editor
  // with the storage-format markdown (relative paths instead of blob
  // URLs), breaking image display.
  const isInternalChange = useRef(false);

  // ── Slash command menu state ──
  const [slashMenuPos, setSlashMenuPos] = useState<{ top: number; left: number } | null>(null);
  const slashQueryRef = useRef("");
  const slashHadTriggerRef = useRef(false);
  // Track the last trigger value we processed. Without this, remounting
  // TipTapEditor (e.g. toggling between render and source modes) would see
  // the persisted counter value and reopen the slash menu.
  const lastSlashMenuTriggerRef = useRef(slashMenuTrigger);

  const closeSlashMenu = useCallback(() => {
    setSlashMenuPos(null);
    slashQueryRef.current = "";
  }, []);

  // Ref so the slash-menu positioning helper can be used both inside the
  // useEditor handleKeyDown closure (which is created before the helper is
  // declared) and in the Cmd+/ effect below.
  const positionSlashMenuRef = useRef<(selectionFrom: number) => { top: number; left: number } | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        codeBlock: false,
        // Undo/redo is handled by the shared document-level history in
        // useFileOps (Option A), so it survives mode switches. Disable TipTap's
        // native per-editor undo/redo to avoid two conflicting undo stacks.
        undoRedo: false,
      }),
      CopyableCodeBlock,
      ResizableImage.configure({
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
      CheckboxTaskList,
      TaskItem.configure({
        nested: true,
      }),
      MermaidBlock,
    ],
    content: "",
    contentType: "markdown",
    onUpdate: ({ editor: ed }) => {
      let md = (ed as any).getMarkdown?.() || "";
      // Convert blob URLs back to relative paths for storage
      md = relativizeMarkdownImages(md);
      isInternalChange.current = true;
      onUpdate(md);
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none focus:outline-none min-h-full px-8 py-6",
      },
      // ProseMirror's default clipboard serializer joins block nodes with
      // "\n\n" (a blank line between every paragraph), which makes copied
      // text come out with extra blank lines. Join with a single "\n" so
      // the copy matches what's on screen.
      clipboardTextSerializer: (slice) =>
        slice.content.textBetween(0, slice.content.size, "\n"),
      // Internal anchor links: #[slug] → jump to the matching heading.
      // Returning true stops the Link extension's default window.open().
      handleClickOn: (_view, _pos, _node, _nodePos, event) => {
        if (event.button !== 0) return false;
        const anchor = (event.target as HTMLElement | null)?.closest?.("a");
        const href = anchor?.getAttribute("href") ?? "";
        if (!href.startsWith("#") || href.length <= 1) return false;
        // Internal link — we own it (prevents a useless window.open("#...")).
        event.preventDefault();
        const ed = editorRef.current;
        if (!ed || ed.isDestroyed) return true;
        const targetPos = headingSlugIndex(ed).get(href.slice(1));
        if (targetPos === undefined) return true; // no matching heading; no-op
        ed.commands.focus();
        ed.commands.setTextSelection({ from: targetPos, to: targetPos });
        scrollEditorToPos(ed, scrollRef, targetPos);
        return true;
      },
      handleKeyDown: (view, event) => {
        // ── Undo/redo keys are handled by the shared history in App.tsx ──
        // Swallow them here so ProseMirror never also fires a native undo on
        // the contenteditable (which would fight the shared stack). The App
        // window handler still receives the event (preventDefault does not stop
        // propagation) and runs the shared undo/redo.
        const mod = event.metaKey || event.ctrlKey;
        if (mod && (event.key.toLowerCase() === "z" || event.key.toLowerCase() === "y")) {
          event.preventDefault();
          return true;
        }

        // ── Tab / Shift-Tab: keep focus inside the editor ──
        // The browser's default Tab action moves focus to the next focusable
        // element (checkboxes, copy buttons, etc.). We prevent that and use
        // Tab for list indentation instead. For non-list contexts we just
        // swallow it so focus stays put.
        if (event.key === "Tab") {
          event.preventDefault();
          const ed = editorRef.current;
          if (ed && !ed.isDestroyed) {
            const { $from } = view.state.selection;
            let itemType: "listItem" | "taskItem" | null = null;
            for (let d = $from.depth; d > 0; d--) {
              const name = $from.node(d).type.name;
              if (name === "listItem" || name === "taskItem") {
                itemType = name;
                break;
              }
            }
            if (itemType) {
              if (event.shiftKey) {
                ed.chain().focus().liftListItem(itemType).run();
              } else {
                ed.chain().focus().sinkListItem(itemType).run();
              }
            }
          }
          return true;
        }

        // ── Slash command: "/" at start of paragraph ──
        if (
          event.key === "/" &&
          !event.shiftKey &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.altKey
        ) {
          const { state } = view;
          const { selection } = state;
          const { $from } = selection;

          // Only trigger at the start of a paragraph
          const isAtStart = $from.parentOffset === 0;
          const isParagraph = $from.parent.type.name === "paragraph";

          if (isAtStart && isParagraph) {
            event.preventDefault();

            const pos = positionSlashMenuRef.current?.(selection.from);
            if (pos) {
              slashHadTriggerRef.current = true;
              setSlashMenuPos(pos);
              slashQueryRef.current = "";
            }
            return true;
          }
        }

        // Close slash menu on Escape if it's open
        if (event.key === "Escape" && slashMenuPos) {
          closeSlashMenu();
          return true;
        }

        return false;
      },
    },
  });

  useEffect(() => {
    editorRef.current = editor;
    onEditorReady?.(editor);
    return () => {
      editorRef.current = null;
      onEditorReady?.(null);
    };
  }, [editor, editorRef, onEditorReady]);

  // Assign the positioning helper now that `editor` is declared.
  positionSlashMenuRef.current = (selectionFrom: number) => {
    const view = editor?.view;
    if (!view) return null;
    const coords = view.coordsAtPos(selectionFrom);
    const menuWidth = 280;
    const menuHeight = 320; // estimate: max-h-[280px] + search + padding
    const margin = 6;

    // Prefer below, flip above if not enough room
    const spaceBelow = window.innerHeight - coords.bottom;
    const top =
      spaceBelow >= menuHeight + margin
        ? coords.bottom + margin
        : Math.max(margin, coords.top - menuHeight - margin);

    // Clamp left so menu doesn't overflow right edge
    const left = Math.max(
      margin,
      Math.min(coords.left - 8, window.innerWidth - menuWidth - margin),
    );

    return { top, left };
  };

  // Open the slash menu from an external trigger (e.g. Cmd+/).
  useEffect(() => {
    if (!editor || !slashMenuTrigger) return;
    // Ignore trigger values already processed, including the persisted counter
    // value present when this component remounts.
    if (slashMenuTrigger === lastSlashMenuTriggerRef.current) return;
    lastSlashMenuTriggerRef.current = slashMenuTrigger;

    editor.commands.focus();
    const pos = positionSlashMenuRef.current?.(editor.state.selection.from);
    if (pos) {
      slashHadTriggerRef.current = false;
      setSlashMenuPos(pos);
      slashQueryRef.current = "";
    }
  }, [editor, slashMenuTrigger]);

  // Clean up blob URLs when fileDir changes or component unmounts
  useEffect(() => {
    return () => {
      clearBlobUrlCache();
      lastResolvedFileDirRef.current = null;
    };
  }, []);

  // Re-resolve images only when fileDir changes (not on every keystroke)
  useEffect(() => {
    if (!editor || !fileDir) return;
    if (lastResolvedFileDirRef.current === fileDir) return;
    lastResolvedFileDirRef.current = fileDir;

    const resolveImages = async () => {
      const currentMd = (editor as any).getMarkdown?.() || "";
      const resolved = await resolveMarkdownImages(currentMd, fileDir);
      if (resolved !== currentMd) {
        loadContentWithoutHistory(editor, resolved);
      }
    };
    resolveImages();
  }, [editor, fileDir]);

  // Load content (without re-resolving images on every edit)
  useEffect(() => {
    if (!editor || content === undefined) return;

    // Skip if this content change originated from the editor's own
    // onUpdate (typing, paste, etc.) — reloading would replace blob
    // URLs with relative paths and break image display.
    if (isInternalChange.current) {
      isInternalChange.current = false;
      return;
    }

    const loadContent = async () => {
      let resolvedContent = content || "";
      // Always resolve images for external content changes (file open,
      // mode switch). The isInternalChange ref above ensures this only
      // runs for external changes, not on every keystroke.
      if (fileDir) {
        resolvedContent = await resolveMarkdownImages(resolvedContent, fileDir);
      }
      const currentMd = (editor as any).getMarkdown?.() || "";
      if (resolvedContent !== currentMd) {
        loadContentWithoutHistory(editor, resolvedContent);
      }
      // Restore the cursor after content is loaded (mode switch / undo/redo).
      if (initialAnchor) {
        const applied = applyCursorAnchor(editor, initialAnchor);
        if (applied) scrollToCursor(editor, scrollRef);
        onAnchorApplied?.();
      }
    };

    loadContent();
  }, [content, editor, fileDir, initialAnchor, onAnchorApplied, scrollRef]);

  // Restore scroll position after editor and content are ready (skip when
  // restoring a cursor anchor — scrolling to the cursor takes precedence).
  useEffect(() => {
    if (!editor || !scrollRef?.current || !initialScrollTop) return;
    if (initialAnchor) return;
    const raf = requestAnimationFrame(() => {
      if (scrollRef.current && initialScrollTop > 0) {
        scrollRef.current.scrollTop = initialScrollTop;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [editor, initialScrollTop, scrollRef, initialAnchor]);

  if (!editor) {
    return null;
  }

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto bg-bg-editor relative"
    >
      <TableContextMenu editor={editor} />
      <EditorContent editor={editor} />

      {/* Slash command menu */}
      {slashMenuPos && (
        <SlashCommandMenu
          editor={editor}
          position={slashMenuPos}
          onClose={closeSlashMenu}
          deleteTriggerRef={slashHadTriggerRef}
          onOpenAI={onOpenAI}
          onOpenHermes={onOpenHermes}
        />
      )}
    </div>
  );
}
