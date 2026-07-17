import { useState, useCallback } from "react";
import { NodeViewWrapper, NodeViewContent, type NodeViewProps } from "@tiptap/react";
import { Copy, Check } from "lucide-react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";

export function CodeBlockView({ node }: NodeViewProps) {
  const language = (node.attrs.language as string | null) || null;
  const textContent = node.textContent || "";
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(
    async (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();

      const text = (textContent || node.textContent || "").replace(/\n$/, "");
      try {
        // Prefer Tauri clipboard in the app; fall back to the web Clipboard API.
        await writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      } catch {
        if (navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          } catch {
            // Fail silently; the button will simply not show the success state.
          }
        }
      }
    },
    [node.textContent, textContent],
  );

  return (
    <NodeViewWrapper className="code-block-wrapper">
      <div className="code-block-header" contentEditable={false}>
        <span className="code-block-language">{language || ""}</span>
        <button
          type="button"
          className="code-block-copy-btn"
          onClick={handleCopy}
          title={copied ? "Copied" : "Copy"}
          contentEditable={false}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
      <pre>
        <NodeViewContent
          as={"code" as any}
          className={language ? `language-${language}` : undefined}
        />
      </pre>
    </NodeViewWrapper>
  );
}
