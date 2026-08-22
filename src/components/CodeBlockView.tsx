import { useState, useCallback, useMemo } from "react";
import { NodeViewWrapper, NodeViewContent, type NodeViewProps } from "@tiptap/react";
import { Copy, Check } from "lucide-react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";

/** Curated language choices for the code block header selector. */
const LANGUAGE_OPTIONS: Array<[string, string]> = [
  ["", "Plain text"],
  ["markdown", "Markdown"],
  ["yaml", "YAML"],
  ["json", "JSON"],
  ["javascript", "JavaScript"],
  ["typescript", "TypeScript"],
  ["bash", "Bash / Shell"],
  ["python", "Python"],
  ["html", "HTML"],
  ["xml", "XML"],
  ["css", "CSS"],
  ["sql", "SQL"],
  ["go", "Go"],
  ["rust", "Rust"],
  ["cpp", "C++"],
  ["c", "C"],
  ["java", "Java"],
  ["ruby", "Ruby"],
  ["php", "PHP"],
];

export function CodeBlockView({ node, updateAttributes }: NodeViewProps) {
  const language = (node.attrs.language as string | null) || "";
  const textContent = node.textContent || "";
  const [copied, setCopied] = useState(false);

  // Options = curated list, plus the current language if it isn't already there.
  const options = useMemo(() => {
    const exists = LANGUAGE_OPTIONS.some(([value]) => value === language);
    return exists ? LANGUAGE_OPTIONS : [["", "Plain text"], [language, language], ...LANGUAGE_OPTIONS] as Array<[string, string]>;
  }, [language]);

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

  const handleLanguageChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const value = event.target.value;
      updateAttributes({ language: value || null });
    },
    [updateAttributes],
  );

  return (
    <NodeViewWrapper className="code-block-wrapper">
      <div className="code-block-header" contentEditable={false}>
        <select
          className="code-block-language-select"
          value={language}
          onChange={handleLanguageChange}
          title="Code language"
          aria-label="Code language"
        >
          {options.map(([value, label]) => (
            <option key={value || "plain"} value={value}>
              {label}
            </option>
          ))}
        </select>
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
