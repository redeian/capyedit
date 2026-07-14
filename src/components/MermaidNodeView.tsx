import { useState, useEffect, useRef, useCallback } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { renderMermaid } from "../lib/mermaid";

export function MermaidNodeView({ node, editor, selected, getPos }: NodeViewProps) {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editCode, setEditCode] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const renderIdRef = useRef(0);

  const source = node.textContent || "";

  // Detect theme from the DOM
  const getTheme = useCallback(() => {
    return document.documentElement.classList.contains("theme-green") ? "green" : "light";
  }, []);

  // Render the diagram
  const doRender = useCallback(async () => {
    if (!source.trim()) {
      setSvg(null);
      setError("Empty mermaid block");
      return;
    }

    const renderId = `mermaid-${renderIdRef.current++}-${Date.now()}`;
    const result = await renderMermaid(renderId, source, getTheme());

    if (result.svg) {
      setSvg(result.svg);
      setError(null);
    } else {
      setSvg(null);
      setError(result.error);
    }
  }, [source, getTheme]);

  // Re-render when source or theme changes
  useEffect(() => {
    doRender();
  }, [doRender]);

  // Re-render on theme change (MutationObserver on <html> class — filtered to theme only)
  useEffect(() => {
    let lastTheme = getTheme();
    const observer = new MutationObserver(() => {
      const newTheme = getTheme();
      if (newTheme !== lastTheme) {
        lastTheme = newTheme;
        doRender();
      }
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [doRender, getTheme]);

  // Focus textarea when entering edit mode
  useEffect(() => {
    if (editing && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [editing]);

  // Click to toggle source view
  const handleClick = () => {
    if (!editing) {
      setShowSource((v) => !v);
    }
  };

  // Double-click to enter edit mode
  const handleDoubleClick = () => {
    setEditing(true);
    setEditCode(source);
  };

  // Save edited code — replace the node's text content in the ProseMirror doc
  const handleSave = () => {
    const pos = getPos();
    if (pos === undefined) return;
    const { tr } = editor.state;
    const newTextNode = editor.schema.text(editCode);
    const newNode = node.type.create(node.attrs, newTextNode);
    const newTr = tr.replaceWith(pos, pos + node.nodeSize, newNode);
    editor.view.dispatch(newTr);
    setEditing(false);
    setShowSource(false);
  };

  // Cancel editing
  const handleCancel = () => {
    setEditing(false);
    setEditCode("");
  };

  // Keyboard shortcuts in edit mode
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      handleCancel();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSave();
    }
  };

  return (
    <NodeViewWrapper
      className={`mermaid-block my-4 rounded-lg border-2 transition-colors ${
        selected
          ? "border-accent bg-accent/5"
          : "border-border bg-bg-sidebar/50"
      }`}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-bg-sidebar rounded-t-lg">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" width="14" height="14" className="text-accent" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
          </svg>
          <span className="text-xs font-medium text-text-muted">mermaid</span>
          {error && <span className="text-[10px] text-red-500">— render error</span>}
        </div>
        {!editing && (
          <div className="flex items-center bg-black/5 rounded-md p-0.5">
            <button
              onClick={(e) => { e.stopPropagation(); setShowSource(false); }}
              className={`text-[10px] px-2 py-0.5 rounded transition-colors ${
                !showSource
                  ? "bg-surface text-text-primary shadow-sm font-medium"
                  : "text-text-muted hover:text-text-primary"
              }`}
              title="Show rendered diagram"
            >
              Diagram
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setShowSource(true); }}
              className={`text-[10px] px-2 py-0.5 rounded transition-colors ${
                showSource
                  ? "bg-surface text-text-primary shadow-sm font-medium"
                  : "text-text-muted hover:text-text-primary"
              }`}
              title="Show source code"
            >
              Source
            </button>
          </div>
        )}
      </div>

      {/* Edit mode: textarea */}
      {editing ? (
        <div className="p-3">
          <textarea
            ref={textareaRef}
            value={editCode}
            onChange={(e) => setEditCode(e.target.value)}
            onKeyDown={handleKeyDown}
            className="w-full min-h-[100px] font-mono text-xs bg-bg-primary border border-border rounded-lg p-2 text-text-primary outline-none focus:border-accent resize-y"
            spellCheck={false}
          />
          <div className="flex items-center justify-between mt-2">
            <span className="text-[10px] text-text-muted">Esc to cancel · ⌘Enter to save</span>
            <div className="flex gap-1.5">
              <button
                onClick={handleCancel}
                className="text-[11px] px-2 py-1 rounded bg-black/5 hover:bg-black/10 text-text-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="text-[11px] px-2 py-1 rounded bg-accent text-white hover:opacity-90 transition-opacity"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Rendered diagram */}
          {svg && !showSource && (
            <div
              className="mermaid-svg-container p-4 flex justify-center overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )}

          {/* Error state */}
          {error && !showSource && (
            <div className="p-4 text-center">
              <div className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg p-3 inline-block">
                <p className="font-medium mb-1">Mermaid render error</p>
                <p className="font-mono text-[11px]">{error}</p>
              </div>
            </div>
          )}

          {/* Source code (toggled, or shown when diagram is empty) */}
          {(showSource || (!svg && !error)) && (
            <pre className="mermaid-source px-3 py-2 overflow-x-auto">
              <code className="text-xs font-mono text-text-muted whitespace-pre">{source}</code>
            </pre>
          )}
        </>
      )}

      {/* Hint text */}
      {!editing && (
        <div className="px-3 py-1 border-t border-border text-[10px] text-text-muted/60 flex items-center gap-2">
          <span>Double-click to edit</span>
          <span>·</span>
          <span>Toggle between Diagram and Source view</span>
        </div>
      )}
    </NodeViewWrapper>
  );
}
