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
import { readFile } from "@tauri-apps/plugin-fs";

interface EditorProps {
  content: string;
  onUpdate: (markdown: string) => void;
  editorRef: React.MutableRefObject<Editor | null>;
  fileDir?: string | null;
  onEditorReady?: (editor: Editor | null) => void;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  initialScrollTop?: number;
}

// Cache for blob URLs so we can revoke them later
const blobUrlCache = new Map<string, string>();

// Clean up all cached blob URLs (called when file changes or component unmounts)
export function clearBlobUrlCache(): void {
  for (const url of blobUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrlCache.clear();
}

export async function resolveImageToBlobUrl(relativePath: string, fileDir: string): Promise<string> {
  const fullPath = `${fileDir}/${relativePath}`;
  // Check cache first
  if (blobUrlCache.has(fullPath)) {
    return blobUrlCache.get(fullPath)!;
  }
  try {
    const data = await readFile(fullPath);
    const ext = relativePath.split(".").pop() || "png";
    const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg"
      : ext === "png" ? "image/png"
      : ext === "gif" ? "image/gif"
      : ext === "webp" ? "image/webp"
      : "image/png";
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    blobUrlCache.set(fullPath, url);
    return url;
  } catch {
    return relativePath; // fallback to original path
  }
}

// Convert markdown with relative image paths to use blob URLs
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

export async function resolveMarkdownImages(markdown: string, fileDir: string): Promise<string> {
  // Match markdown image syntax: ![alt](assets/path)
  const mdRegex = /!\[([^\]]*)\]\((assets\/[^)]+)\)/g;
  const mdMatches: Array<{ full: string; alt: string; path: string }> = [];
  let match;
  while ((match = mdRegex.exec(markdown)) !== null) {
    mdMatches.push({ full: match[0], alt: match[1], path: match[2] });
  }

  // Match HTML <img> tags with assets/ paths: <img src="assets/..." ... />
  const htmlRegex = /<img\s+([^\u003e]*?)src="(assets\/[^"]+)"([^\u003e]*?)\s*\/?>/g;
  const htmlMatches: Array<{ full: string; before: string; path: string; after: string }> = [];
  while ((match = htmlRegex.exec(markdown)) !== null) {
    htmlMatches.push({ full: match[0], before: match[1], path: match[2], after: match[3] });
  }

  if (mdMatches.length === 0 && htmlMatches.length === 0) return markdown;

  // Resolve all images in parallel
  const mdResolved = await Promise.all(
    mdMatches.map(async (m) => ({
      ...m,
      blobUrl: await resolveImageToBlobUrl(m.path, fileDir),
    })),
  );
  const htmlResolved = await Promise.all(
    htmlMatches.map(async (m) => ({
      ...m,
      blobUrl: await resolveImageToBlobUrl(m.path, fileDir),
    })),
  );

  let result = markdown;
  for (const r of mdResolved) {
    result = result.replace(r.full, `![${r.alt}](${r.blobUrl})`);
  }
  for (const r of htmlResolved) {
    result = result.replace(r.full, `<img ${r.before}src="${r.blobUrl}"${r.after} />`);
  }
  return result;
}

// Convert blob URLs back to relative paths for saving
function relativizeMarkdownImages(markdown: string): string {
  let result = markdown;

  // Match markdown image syntax: ![alt](blob:url)
  result = result.replace(/!\[([^\]]*)\]\((blob:[^)]+)\)/g, (_, alt, url) => {
    for (const [fullPath, cachedUrl] of blobUrlCache) {
      if (cachedUrl === url) {
        const assetsIdx = fullPath.indexOf("assets/");
        if (assetsIdx !== -1) {
          return `![${alt}](${fullPath.substring(assetsIdx)})`;
        }
      }
    }
    return `![${alt}](${url})`;
  });

  // Match HTML <img> tags with blob URLs: <img src="blob:..." ... />
  result = result.replace(/<img\s+([^>]*?)src="(blob:[^"]+)"([^>]*?)\s*\/?>/g, (_, before, url, after) => {
    for (const [fullPath, cachedUrl] of blobUrlCache) {
      if (cachedUrl === url) {
        const assetsIdx = fullPath.indexOf("assets/");
        if (assetsIdx !== -1) {
          return `<img ${before}src="${fullPath.substring(assetsIdx)}"${after} />`;
        }
      }
    }
    return `<img ${before}src="${url}"${after} />`;
  });

  return result;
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
      isInternalChange.current = true;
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
              Math.min(coords.left - 8, window.innerWidth - menuWidth - margin),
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
    };

    loadContent();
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
