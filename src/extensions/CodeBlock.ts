import CodeBlock from "@tiptap/extension-code-block";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { CodeBlockView } from "../components/CodeBlockView";

/**
 * Code block extension that adds a copy icon button in rendered mode.
 *
 * The button sits in the top-right corner of the code block and copies the
 * block's plain text to the clipboard via Tauri's clipboard-manager plugin.
 */
export const CopyableCodeBlock = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
});

export default CopyableCodeBlock;
