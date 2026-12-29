import { useState, useEffect, useRef, memo } from "react";
import { Link2, Globe, Heading, X, Check, Trash2 } from "lucide-react";
import type { Editor } from "@tiptap/react";
import { slugify } from "../lib/slug";

interface LinkMenuProps {
  editor: Editor;
  onClose: () => void;
}

interface HeadingItem {
  slug: string;
  text: string;
  level: number;
}

/** Collect the document's headings (slug + text) for the internal-link list. */
function collectHeadings(editor: Editor): HeadingItem[] {
  const items: HeadingItem[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "heading") {
      const text = node.textContent;
      const slug = slugify(text);
      if (slug) items.push({ slug, text, level: node.attrs.level });
    }
  });
  return items;
}

/** Normalise a user-typed URL: add https:// when no scheme is present. */
function normalizeUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  return /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
}

export const LinkMenu = memo(function LinkMenu({ editor, onClose }: LinkMenuProps) {
  const [mode, setMode] = useState<"external" | "internal">("external");
  const [url, setUrl] = useState("");
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const existingHref = editor.getAttributes("link").href as string | undefined;

  // Prefill from an existing link on the selection, and build the heading list.
  useEffect(() => {
    if (existingHref) {
      setUrl(existingHref);
      setMode(existingHref.startsWith("#") ? "internal" : "external");
    }
    setHeadings(collectHeadings(editor));
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [editor, existingHref]);

  const applyLink = (href: string) => {
    if (!editor || editor.isDestroyed) return;
    const { from, to } = editor.state.selection;
    if (from === to) {
      // No selection: insert a link whose text is the target.
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: href,
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }
    onClose();
  };

  const applyExternal = () => {
    const normalised = normalizeUrl(url);
    if (!normalised) {
      setError("Please enter a URL");
      return;
    }
    applyLink(normalised);
  };

  const applyInternal = (slug: string) => {
    applyLink(`#${slug}`);
  };

  const removeLink = () => {
    if (!editor || editor.isDestroyed) return;
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onClose();
  };

  return (
    <div
      className="glass-pop rounded-2xl py-1.5 w-64 z-50"
      onMouseDown={(e) => e.preventDefault()}
    >
      {/* Header */}
      <div className="flex items-center gap-1 px-2 pb-1.5 border-b border-border">
        <Link2 size={13} className="text-accent" />
        <span className="text-xs font-medium text-text-primary">
          Insert link
        </span>
        <button
          onClick={onClose}
          className="ml-auto p-0.5 transition-colors hover:bg-hover-bg text-text-muted hover:text-text-primary rounded-lg"
          title="Close (Esc)"
        >
          <X size={13} />
        </button>
      </div>

      {/* Mode tabs */}
      <div className="flex gap-1 px-2 pt-1.5">
        <button
          onClick={() => setMode("external")}
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
            mode === "external"
              ? "bg-accent-soft text-accent"
              : "text-text-muted hover:bg-hover-bg"
          }`}
        >
          <Globe size={11} />
          <span>External</span>
        </button>
        <button
          onClick={() => setMode("internal")}
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
            mode === "internal"
              ? "bg-accent-soft text-accent"
              : "text-text-muted hover:bg-hover-bg"
          }`}
        >
          <Heading size={11} />
          <span>Internal</span>
        </button>
      </div>

      {/* Body */}
      <div className="px-2 py-1.5">
        {mode === "external" ? (
          <div className="flex gap-1.5">
            <input
              ref={inputRef}
              type="text"
              value={url}
              onChange={(e) => { setUrl(e.target.value); setError(null); }}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); applyExternal(); }
                else if (e.key === "Escape") onClose();
              }}
              placeholder="https://example.com"
              className="flex-1 px-2 py-1 rounded-md text-xs outline-none border border-border bg-surface-subtle text-text-primary placeholder:text-text-muted focus:border-accent"
            />
            <button
              onClick={applyExternal}
              className="px-2 py-1 rounded-md text-[11px] font-medium transition-all flex items-center gap-1 active:scale-[0.97] bg-accent text-white hover:opacity-90"
              title="Apply link"
            >
              <Check size={12} />
            </button>
          </div>
        ) : (
          <div className="max-h-40 overflow-y-auto">
            {headings.length === 0 ? (
              <p className="text-[11px] px-1 py-2 text-text-muted">
                No headings in this document yet.
              </p>
            ) : (
              headings.map((h) => (
                <button
                  key={h.slug}
                  onClick={() => applyInternal(h.slug)}
                  className="flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-left text-xs transition-colors active:scale-[0.99] text-text-primary hover:bg-hover-bg"
                  title={`Link to "${h.text}"`}
                >
                  <span className="text-[10px] font-mono shrink-0 text-text-muted/60">
                    H{h.level}
                  </span>
                  <span className="truncate">{h.text}</span>
                </button>
              ))
            )}
          </div>
        )}

        {error && <p className="text-[11px] text-red-500 mt-1 px-1">{error}</p>}
      </div>

      {/* Footer: remove link when one exists */}
      {existingHref && (
        <div className="px-2 pb-1 pt-1 border-t border-border">
          <button
            onClick={removeLink}
            className="btn-danger-subtle w-full px-2.5 py-1.5 rounded-[8px] text-[11px] font-medium"
          >
            <Trash2 size={11} />
            <span>Remove link</span>
          </button>
        </div>
      )}
    </div>
  );
});
