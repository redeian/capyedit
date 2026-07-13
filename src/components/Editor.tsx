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
  const replacements: Array<{ full: string; alt: string; path: string; blobUrl: string }> = [];

  let match;
  while ((match = regex.exec(markdown)) !== null) {
    const alt = match[1];
    const path = match[2];
    const blobUrl = await resolveImageToBlobUrl(path, fileDir);
    replacements.push({ full: match[0], alt, path, blobUrl });
  }

  let result = markdown;
  for (const r of replacements) {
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

  // Load content with resolved image paths
  useEffect(() => {
    if (!editor || content === undefined) return;

    const loadContent = async () => {
      let resolvedContent = content || "";
      if (fileDir) {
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
