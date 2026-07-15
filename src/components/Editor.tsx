import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ResizableImage } from "../extensions/ResizableImage";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { Markdown } from "@tiptap/markdown";
import { MermaidBlock } from "../extensions/MermaidBlock";
import { TableContextMenu } from "./TableContextMenu";
import { SlashCommandMenu } from "./SlashCommandMenu";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  resolveMarkdownImages,
  relativizeMarkdownImages,
  clearBlobUrlCache,
} from "../lib/imageManager";
import { moveLine } from "../lib/editorCommands";

interface EditorProps {
  content: string;
  onUpdate: (markdown: string) => void;
  editorRef: React.MutableRefObject<Editor | null>;
  fileDir?: string | null;
  onEditorReady?: (editor: Editor | null) => void;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  initialScrollTop?: number;
}

export function TipTapEditor({
  content,
  onUpdate,
  editorRef,
  fileDir,
  onEditorReady,
  scrollRef,
  initialScrollTop,
}: EditorProps) {
  // ── Slash command menu state ──
  const [slashMenuPos, setSlashMenuPos] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const slashQueryRef = useRef("");

  const closeSlashMenu = useCallback(() => {
    setSlashMenuPos(null);
    slashQueryRef.current = "";
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
      }),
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
      MermaidBlock,
    ],
    content: "",
    contentType: "markdown",
    onUpdate: ({ editor: ed }) => {
      let md = (ed as any).getMarkdown?.() || "";
      // Convert blob URLs back to relative paths for storage
      md = relativizeMarkdownImages(md);
      onUpdate(md);
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none focus:outline-none min-h-full px-8 py-6",
      },
      handleKeyDown: (view, event) => {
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

            // Position the menu near the cursor, clamped to viewport
            const coords = view.coordsAtPos(selection.from);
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
              Math.min(
                coords.left - 8,
                window.innerWidth - menuWidth - margin,
              ),
            );

            setSlashMenuPos({ top, left });
            slashQueryRef.current = "";
            return true;
          }
        }

        // Close slash menu on Escape if it's open
        if (event.key === "Escape" && slashMenuPos) {
          closeSlashMenu();
          return true;
        }

        // ── Move line up/down: Cmd+ArrowUp / Cmd+ArrowDown ──
        if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
          if (event.key === "ArrowUp") {
            event.preventDefault();
            return moveLine(editor, "up");
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            return moveLine(editor, "down");
          }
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

  // Clean up blob URLs when the component unmounts.
  // The `key` prop in App.tsx (keyed on fileState.path) ensures this runs
  // when switching documents, giving each document a fresh editor instance
  // with a clean blob URL cache.
  useEffect(() => {
    return () => {
      clearBlobUrlCache();
    };
  }, []);

  // ── Load content into the editor ──
  //
  // This effect fires when `content` or `fileDir` changes. It uses a
  // content-comparison strategy to avoid unnecessary `setContent` calls:
  //
  // 1. Get the editor's current markdown (which has blob: URLs for images).
  // 2. Relativize it (convert blob: URLs back to assets/ paths).
  // 3. Compare with the incoming `content`.
  // 4. If they match, the content is already in sync (e.g. user just typed) — skip.
  // 5. If they differ, a new document was loaded — resolve images and set content.
  //
  // A cancellation flag prevents race conditions when switching documents quickly.
  useEffect(() => {
    if (!editor || content === undefined) return;

    let cancelled = false;

    const loadContent = async () => {
      // Compare incoming content with what the editor already has.
      // The editor stores blob: URLs; the incoming content has assets/ paths.
      // Relativize the editor's markdown to make them comparable.
      const currentMd = (editor as any).getMarkdown?.() || "";
      const relativizedCurrentMd = relativizeMarkdownImages(currentMd);

      // If the content matches, the editor is already in sync — skip.
      // This prevents setContent on every keystroke (where onUpdate →
      // updateContent → content prop changes, but the editor already has
      // the right content).
      if (content === relativizedCurrentMd) {
        return;
      }

      // Content is genuinely different (new file loaded) — resolve images.
      let resolvedContent = content || "";
      if (fileDir) {
        resolvedContent = await resolveMarkdownImages(resolvedContent, fileDir);
      }

      // Guard against race: if a newer effect run started, abort.
      if (cancelled || editor.isDestroyed) return;

      const latestMd = (editor as any).getMarkdown?.() || "";
      if (resolvedContent !== latestMd) {
        editor.commands.setContent(resolvedContent || "", {
          contentType: "markdown",
        });
      }
    };

    loadContent();

    return () => {
      cancelled = true;
    };
  }, [content, editor, fileDir]);

  // Restore scroll position after editor and content are ready
  useEffect(() => {
    if (!editor || !scrollRef?.current || !initialScrollTop) return;
    const raf = requestAnimationFrame(() => {
      if (scrollRef.current && initialScrollTop > 0) {
        scrollRef.current.scrollTop = initialScrollTop;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [editor, initialScrollTop, scrollRef]);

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
        />
      )}
    </div>
  );
}