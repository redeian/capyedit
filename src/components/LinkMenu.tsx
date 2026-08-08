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
      const text = href.startsWith("#")
        ? headings.find((h) => h.slug === href.slice(1))?.text || href
        : href;
      editor
        .chain()
        .focus()
        .insertContent(`<a href="${href}">${text}</a>`)
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }
    onClose();
  };

  const applyExternal = () => {
    const href = normalizeUrl(url);
    if (!href) {
      setError("Enter a URL");
      return;
    }
    applyLink(href);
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
      className="glass-pop rounded-xl py-1.5 w-64 z-50"
      onMouseDown={(e) => e.preventDefault()}
    >
      {/* Header */}
      <div className="flex items-center gap-1 px-2 pb-1.5 border-b border-border">
        <Link2 size={13} className="text-accent" />
        <span className="text-xs font-medium text-text-primary">Insert link</span>
        <button
          onClick={onClose}
          className="ml-auto p-0.5 rounded hover:bg-black/5 text-text-muted transition-colors"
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
            mode === "external" ? "bg-accent/15 text-accent" : "text-text-muted hover:bg-black/5"
          }`}
        >
          <Globe size={11} />
          <span>External</span>
        </button>
        <button
          onClick={() => setMode("internal")}
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
            mode === "internal" ? "bg-accent/15 text-accent" : "text-text-muted hover:bg-black/5"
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
              className="flex-1 px-2 py-1 rounded-md border border-border bg-surface text-text-primary text-xs outline-none focus:border-accent"
            />
            <button
              onClick={applyExternal}
              className="px-2 py-1 rounded-md bg-accent text-white text-[11px] font-medium hover:opacity-90 transition-opacity flex items-center gap-1 active:scale-[0.97]"
              title="Apply link"
            >
              <Check size={12} />
            </button>
          </div>
        ) : (
          <div className="max-h-40 overflow-y-auto">
            {headings.length === 0 ? (
              <p className="text-[11px] text-text-muted px-1 py-2">
                No headings in this document yet.
              </p>
            ) : (
              headings.map((h) => (
                <button
                  key={h.slug}
                  onClick={() => applyInternal(h.slug)}
                  className="flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-left text-xs text-text-primary hover:bg-black/5 transition-colors active:scale-[0.99]"
                  title={`Link to "${h.text}"`}
                >
                  <span className="text-text-muted/60 text-[10px] font-mono shrink-0">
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
            className="flex items-center gap-1.5 w-full px-2 py-1 rounded-md text-[11px] text-red-500 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 size={11} />
            <span>Remove link</span>
          </button>
        </div>
      )}
    </div>
  );
});
