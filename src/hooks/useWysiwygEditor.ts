import { useEffect, useRef } from "react";
import { useEditor, type Editor } from "@tiptap/react";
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
import {
  InlineAutocomplete,
  hasActiveGhost,
  hasShowingGhost,
} from "../extensions/InlineAutocomplete";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import {
  GrammarAssist,
  hasActiveGrammarPill,
} from "../extensions/GrammarAssist";
import { SelectionHighlight } from "../extensions/SelectionHighlight";
import type { GrammarSuggestion } from "../lib/grammarAssist";
import {
  clearBlobUrlCache,
  resolveMarkdownImages,
  relativizeMarkdownImages,
} from "../lib/imageManager";
import { applySurgicalContent } from "../lib/surgicalDiff";
import { applyCursorAnchor, scrollToCursor, type CursorAnchor } from "../lib/cursor";
import { headingSlugIndex } from "../components/Editor";

export interface WysiwygEditorUIHandlers {
  onHeadingAnchorClick?: (pos: number) => void;
  onSlashTrigger?: (selectionFrom: number) => void;
  onEscape?: () => boolean;
  isSlashMenuOpen?: () => boolean;
}

export interface AutocompleteUIHandlers {
  onManualTrigger?: () => void;
  onAbort?: () => void;
  onGrammarDismiss?: (suggestion: GrammarSuggestion) => void;
}

export interface UseWysiwygEditorOptions {
  enabled: boolean;
  docSessionId: number;
  content: string;
  fileDir: string | null;
  /** True when the WYSIWYG view is currently active (!rawMode && isMarkdown). */
  active: boolean;
  onUpdate: (markdown: string) => void;
  uiHandlersRef: React.MutableRefObject<WysiwygEditorUIHandlers>;
  autocompleteHandlersRef?: React.MutableRefObject<AutocompleteUIHandlers>;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  initialAnchor?: CursorAnchor | null;
  onAnchorApplied?: () => void;
}

/**
 * Owns the persistent WYSIWYG TipTap `Editor` instance across Visual ↔ Source
 * mode switches so native ProseMirror undo/redo history and selection bookmarks
 * survive mode toggles. Recreated only when `docSessionId` or `enabled` changes.
 */
export function useWysiwygEditor({
  enabled,
  docSessionId,
  content,
  fileDir,
  active,
  onUpdate,
  uiHandlersRef,
  autocompleteHandlersRef,
  scrollRef,
  initialAnchor,
  onAnchorApplied,
}: UseWysiwygEditorOptions): Editor | null {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const autocompleteManualTriggerRef = useRef<() => void>(() => {});
  const autocompleteAbortRef = useRef<() => void>(() => {});
  const grammarDismissRef = useRef<(s: GrammarSuggestion) => void>(() => {});
  const parseMarkdownRef = useRef<((markdown: string) => ProseMirrorNode | null) | null>(null);
  autocompleteManualTriggerRef.current = () => {
    autocompleteHandlersRef?.current?.onManualTrigger?.();
  };
  autocompleteAbortRef.current = () => {
    autocompleteHandlersRef?.current?.onAbort?.();
  };
  grammarDismissRef.current = (s: GrammarSuggestion) => {
    autocompleteHandlersRef?.current?.onGrammarDismiss?.(s);
  };

  const hasLoadedSessionRef = useRef(false);
  const lastSyncedMarkdownRef = useRef<string | null>(null);
  const lastResolvedFileDirRef = useRef<string | null>(null);
  const editorInstanceRef = useRef<Editor | null>(null);

  const sessionKey = `${enabled ? 1 : 0}:${docSessionId}`;
  const prevSessionKeyRef = useRef(sessionKey);
  if (prevSessionKeyRef.current !== sessionKey) {
    prevSessionKeyRef.current = sessionKey;
    hasLoadedSessionRef.current = false;
    lastSyncedMarkdownRef.current = null;
    lastResolvedFileDirRef.current = null;
  }

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3, 4, 5, 6] },
          codeBlock: false,
          undoRedo: { depth: 200, newGroupDelay: 500 },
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
        InlineAutocomplete.configure({
          onManualTriggerRef: autocompleteManualTriggerRef,
          onAbortRef: autocompleteAbortRef,
        }),
        GrammarAssist.configure({
          onDismissRef: grammarDismissRef,
          parseMarkdownRef,
        }),
        SelectionHighlight,
      ],
      content: "",
      contentType: "markdown",
      onUpdate: ({ editor: ed }) => {
        let md = (ed as any).getMarkdown?.() || "";
        // Convert blob URLs back to relative paths for storage
        md = relativizeMarkdownImages(md);
        hasLoadedSessionRef.current = true;
        lastSyncedMarkdownRef.current = md;
        onUpdateRef.current(md);
      },
      editorProps: {
        attributes: {
          class:
            "prose prose-sm max-w-[740px] mx-auto w-full focus:outline-none min-h-full px-12 pt-10 pb-24 bear-prose",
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
          event.preventDefault();
          const ed = editorInstanceRef.current;
          if (!ed || ed.isDestroyed) return true;
          const targetPos = headingSlugIndex(ed).get(href.slice(1));
          if (targetPos === undefined) return true;
          ed.commands.focus();
          ed.commands.setTextSelection({ from: targetPos, to: targetPos });
          uiHandlersRef.current.onHeadingAnchorClick?.(targetPos);
          return true;
        },
        handleKeyDown: (view, event) => {
          // ── Suppress TipTap's Mod-e inline code keymap so Cmd+E toggles the sidebar ──
          if (
            (event.metaKey || event.ctrlKey) &&
            !event.shiftKey &&
            !event.altKey &&
            event.key.toLowerCase() === "e"
          ) {
            return true;
          }

          // ── Tab / Shift-Tab: keep focus inside the editor (or yield to active ghost text) ──
          if (event.key === "Tab") {
            if (
              !event.shiftKey &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.altKey &&
              !view.composing &&
              hasShowingGhost(view.state)
            ) {
              return false;
            }
            event.preventDefault();
            const ed = editorInstanceRef.current;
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

            const isAtStart = $from.parentOffset === 0;
            const isParagraph = $from.parent.type.name === "paragraph";

            if (isAtStart && isParagraph) {
              event.preventDefault();
              uiHandlersRef.current.onSlashTrigger?.(selection.from);
              return true;
            }
          }

          // Close active ghost text / grammar pill first, or slash menu on Escape if it's open
          if (event.key === "Escape") {
            if (
              !view.composing &&
              (hasActiveGhost(view.state) || hasActiveGrammarPill(view.state))
            ) {
              return false;
            }
            if (uiHandlersRef.current.onEscape?.()) {
              return true;
            }
          }

          return false;
        },
      },
    },
    [enabled, docSessionId],
  );

  editorInstanceRef.current = editor;
  parseMarkdownRef.current = (markdown: string) => {
    const ed = editorInstanceRef.current;
    if (!ed || ed.isDestroyed) return null;
    const md = (ed as unknown as { markdown?: { parse(t: string): unknown } }).markdown;
    if (!md || typeof md.parse !== "function") return null;
    const json = md.parse(markdown || "");
    return json ? ed.schema.nodeFromJSON(json) : null;
  };

  // Clean up blob URLs when docSessionId changes or component unmounts
  useEffect(() => {
    return () => {
      clearBlobUrlCache();
      lastResolvedFileDirRef.current = null;
    };
  }, [docSessionId]);

  // Re-resolve images when fileDir changes for the same doc (e.g. Save As)
  useEffect(() => {
    if (!enabled || !active || !editor || editor.isDestroyed || !fileDir) return;
    if (lastResolvedFileDirRef.current === fileDir) return;
    lastResolvedFileDirRef.current = fileDir;

    const currentMd = (editor as any).getMarkdown?.() || "";
    if (!currentMd.includes("assets/")) return;

    let cancelled = false;
    resolveMarkdownImages(currentMd, fileDir).then((resolved) => {
      if (cancelled || editor.isDestroyed) return;
      if (resolved !== currentMd) {
        applySurgicalContent(editor, resolved, { addToHistory: false, preventUpdate: true });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, active, editor, fileDir, docSessionId]);

  // Sync content on initial load or when returning from Source mode, and restore cursor anchor.
  useEffect(() => {
    if (!enabled || !active || !editor || editor.isDestroyed || content === undefined) return;

    const applyAnchorIfNeeded = () => {
      if (initialAnchor) {
        const applied = applyCursorAnchor(editor, initialAnchor);
        if (applied) scrollToCursor(editor, scrollRef);
        onAnchorApplied?.();
      }
    };

    // Skip if this content already matches what WYSIWYG produced or last synced.
    if (hasLoadedSessionRef.current && content === lastSyncedMarkdownRef.current) {
      applyAnchorIfNeeded();
      return;
    }

    const isInitialLoad = !hasLoadedSessionRef.current;
    const targetStorageContent = content || "";
    const needsImageResolve = Boolean(fileDir && targetStorageContent.includes("assets/"));

    const applyResolved = (resolvedContent: string) => {
      if (editor.isDestroyed) return;
      const currentMd = (editor as any).getMarkdown?.() || "";
      if (resolvedContent !== currentMd) {
        applySurgicalContent(editor, resolvedContent, {
          // Initial file load must NOT enter history (prevents undo wiping a newly opened file).
          // Returning from Source mode with edits records a single isolated undo step so Cmd+Z
          // undoes the Source-mode edits cleanly and then continues into earlier WYSIWYG history.
          addToHistory: !isInitialLoad,
          closeHistoryGroup: !isInitialLoad,
          preventUpdate: true,
        });
      }
      hasLoadedSessionRef.current = true;
      lastSyncedMarkdownRef.current = targetStorageContent;
      applyAnchorIfNeeded();
    };

    if (!needsImageResolve) {
      applyResolved(targetStorageContent);
      return;
    }

    let cancelled = false;
    resolveMarkdownImages(targetStorageContent, fileDir!).then((resolved) => {
      if (cancelled) return;
      applyResolved(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, active, editor, content, fileDir, docSessionId, initialAnchor, onAnchorApplied, scrollRef]);

  return enabled ? editor : null;
}
