import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { common, createLowlight } from "lowlight";
import { CodeBlockView } from "../components/CodeBlockView";

/**
 * Code block extension with syntax highlighting (via lowlight/highlight.js)
 * and a copy button in rendered mode.
 *
 * The button sits in the top-right corner of the code block and copies the
 * block's plain text to the clipboard via Tauri's clipboard-manager plugin.
 * The header also lets the user change the block's language, which re-runs the
 * highlighter via ProseMirror decorations (keeps the code editable).
 */
const lowlight = createLowlight(common);

export const CopyableCodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
}).configure({ lowlight });

export default CopyableCodeBlock;
