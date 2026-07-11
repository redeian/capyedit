import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import ImageExtension from "@tiptap/extension-image";
import { Markdown } from "@tiptap/markdown";
import { useEffect } from "react";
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
      Markdown.configure({
        indentation: { style: "space", size: 2 },
      }),
    ],
    content: markdownToHtml(content || ""),
    onUpdate: ({ editor: ed }) => {
      const md = (ed as any).getMarkdown?.() || "";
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
  }, [editor, editorRef]);

  // Update content when file changes externally
  useEffect(() => {
    if (editor && content !== undefined) {
      const currentMd = (editor as any).getMarkdown?.() || "";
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
