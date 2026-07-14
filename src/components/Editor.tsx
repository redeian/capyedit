import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import ImageExtension from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { Markdown } from "@tiptap/markdown";
import { MermaidBlock } from "../extensions/MermaidBlock";
import { TableContextMenu } from "./TableContextMenu";
import { useEffect, useRef } from "react";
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

async function resolveImageToBlobUrl(relativePath: string, fileDir: string): Promise<string> {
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
async function resolveMarkdownImages(markdown: string, fileDir: string): Promise<string> {
  const regex = /!\[([^\]]*)\]\((assets\/[^)]+)\)/g;
  const matches: Array<{ full: string; alt: string; path: string }> = [];

  let match;
  while ((match = regex.exec(markdown)) !== null) {
    matches.push({ full: match[0], alt: match[1], path: match[2] });
  }

  if (matches.length === 0) return markdown;

  // Resolve all images in parallel
  const resolved = await Promise.all(
    matches.map(async (m) => ({
      ...m,
      blobUrl: await resolveImageToBlobUrl(m.path, fileDir),
    })),
  );

  let result = markdown;
  for (const r of resolved) {
    result = result.replace(r.full, `![${r.alt}](${r.blobUrl})`);
  }
  return result;
}

// Convert blob URLs back to relative paths for saving
function relativizeMarkdownImages(markdown: string): string {
  // Match blob URLs
  return markdown.replace(/!\[([^\]]*)\]\((blob:[^)]+)\)/g, (_, alt, url) => {
    // Find the relative path from the cache
    for (const [fullPath, cachedUrl] of blobUrlCache) {
      if (cachedUrl === url) {
        // Extract relative path from full path
        const assetsIdx = fullPath.indexOf("assets/");
        if (assetsIdx !== -1) {
          return `![${alt}](${fullPath.substring(assetsIdx)})`;
        }
      }
    }
    return `![${alt}](${url})`; // fallback
  });
}

export function TipTapEditor({ content, onUpdate, editorRef, fileDir, onEditorReady, scrollRef, initialScrollTop }: EditorProps) {
  const contentResolvedRef = useRef(false);
  const lastResolvedFileDirRef = useRef<string | null>(null);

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
        class: "prose prose-sm max-w-none focus:outline-none min-h-full px-8 py-6",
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
        editor.commands.setContent(resolved || "", { contentType: "markdown" });
      }
    };
    resolveImages();
  }, [editor, fileDir]);

  // Load content (without re-resolving images on every edit)
  useEffect(() => {
    if (!editor || content === undefined) return;

    const loadContent = async () => {
      let resolvedContent = content || "";
      // Only resolve images if this is the first load for this fileDir
      if (fileDir && !contentResolvedRef.current) {
        resolvedContent = await resolveMarkdownImages(resolvedContent, fileDir);
      }
      const currentMd = (editor as any).getMarkdown?.() || "";
      if (resolvedContent !== currentMd) {
        editor.commands.setContent(resolvedContent || "", { contentType: "markdown" });
      }
      contentResolvedRef.current = true;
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
    <div ref={scrollRef} className="flex-1 overflow-y-auto bg-bg-editor relative">
      <TableContextMenu editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}
