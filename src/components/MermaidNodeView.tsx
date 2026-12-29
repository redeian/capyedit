import { useState, useEffect, useRef, useCallback } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Copy, Download, Check, Workflow, MousePointer2 } from "lucide-react";
import { writeImage } from "@tauri-apps/plugin-clipboard-manager";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { renderMermaid, renderMermaidForExport, svgToPngBlob } from "../lib/mermaid";

export function MermaidNodeView({ node, editor, selected, getPos }: NodeViewProps) {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editCode, setEditCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const renderIdRef = useRef(0);

  // Source is stored in the node attribute (not as text content),
  // so the cursor can never enter the block — backspace deletes the whole node.
  const source = node.attrs.source || "";

  // Detect theme from the DOM
  const getTheme = useCallback(() => {
    const cl = document.documentElement.classList;
    if (cl.contains("theme-dark")) return "dark";
    if (cl.contains("theme-green")) return "green";
    return "light";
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

  // Double-click to enter edit mode
  const handleDoubleClick = () => {
    setEditing(true);
    setEditCode(source);
  };

  // Save edited code — update the node's `source` attribute in the ProseMirror doc
  const handleSave = () => {
    const pos = getPos();
    if (pos === undefined) return;
    const { tr } = editor.state;
    const newNode = node.type.create(
      { ...node.attrs, source: editCode },
      undefined,
    );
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

  // Rasterise the diagram to a 3× PNG blob. Re-renders mermaid in an
  // export-safe mode (no foreignObject) so the canvas is not tainted.
  const exportPng = useCallback(async (): Promise<Blob | null> => {
    if (!source.trim()) {
      setExportError("No diagram to export");
      return null;
    }
    setExportError(null);
    try {
      const renderId = `mermaid-export-${renderIdRef.current++}-${Date.now()}`;
      const result = await renderMermaidForExport(
        renderId,
        source,
        getTheme(),
      );
      if (!result.svg) {
        setExportError(result.error || "Failed to render diagram");
        return null;
      }
      return await svgToPngBlob(result.svg);
    } catch (err) {
      console.error("[mermaid] export failed:", err);
      setExportError(err instanceof Error ? err.message : String(err));
      return null;
    }
  }, [source, getTheme]);

  // Copy the rendered diagram as a PNG image.
  const handleCopyImage = useCallback(
    async (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (exporting) return;
      setExporting(true);
      setCopied(false);
      setExportError(null);
      try {
        const blob = await exportPng();
        if (!blob) return;
        const bytes = new Uint8Array(await blob.arrayBuffer());

        // Prefer the Tauri clipboard plugin, then the web Clipboard API.
        try {
          await writeImage(bytes);
        } catch {
          if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
            await navigator.clipboard.write([
              new ClipboardItem({ "image/png": blob }),
            ]);
          } else {
            throw new Error(
              "Image clipboard unavailable (clipboard.writeImage is not supported here)",
            );
          }
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      } catch (err) {
        console.error("[mermaid] copy failed:", err);
        setExportError(err instanceof Error ? err.message : String(err));
      } finally {
        setExporting(false);
      }
    },
    [exporting, exportPng],
  );

  // Download the rendered diagram as a PNG file (via the native save dialog).
  const handleDownloadImage = useCallback(
    async (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (exporting) return;
      setExporting(true);
      setExportError(null);
      try {
        const blob = await exportPng();
        if (!blob) return;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const path = await save({
          filters: [{ name: "PNG Image", extensions: ["png"] }],
          defaultPath: "diagram.png",
        });
        if (!path) return;
        await writeFile(path, bytes);
      } catch (err) {
        console.error("[mermaid] download failed:", err);
        setExportError(err instanceof Error ? err.message : String(err));
      } finally {
        setExporting(false);
      }
    },
    [exporting, exportPng],
  );

  return (
    <NodeViewWrapper
      className={`mermaid-block my-4 rounded-2xl overflow-hidden border bg-surface shadow-sm transition-all duration-150 ${
        selected ? "border-accent ring-2 ring-accent/15" : "border-border"
      }`}
      onDoubleClick={handleDoubleClick}
    >
      {/* Header bar */}
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-border bg-bg-sidebar/80 select-none"
        contentEditable={false}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-accent/10 flex items-center justify-center shrink-0">
            <Workflow size={13} className="text-accent" />
          </div>
          <span className="text-xs font-semibold text-text-primary">Mermaid</span>
          {error && (
            <span className="text-[10px] text-red-500 font-medium">— render error</span>
          )}
          {exportError && (
            <span
              className="text-[10px] text-red-500 truncate max-w-[180px]"
              title={exportError}
            >
              — {exportError}
            </span>
          )}
        </div>
        {!editing && (
          <div className="flex items-center gap-2 shrink-0">
            {svg && !showSource && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyImage}
                  disabled={exporting}
                  title="Copy rendered diagram as PNG (3×)"
                  className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-md bg-hover-bg hover:bg-active-bg text-text-muted hover:text-text-primary transition-colors disabled:opacity-50"
                >
                  {copied ? (
                    <Check size={11} className="text-green-600" />
                  ) : (
                    <Copy size={11} className={exporting ? "animate-pulse" : ""} />
                  )}
                  {copied ? "Copied" : exporting ? "Exporting…" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadImage}
                  disabled={exporting}
                  title="Download rendered diagram as PNG (3×)"
                  className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-md bg-hover-bg hover:bg-active-bg text-text-muted hover:text-text-primary transition-colors disabled:opacity-50"
                >
                  <Download size={11} className={exporting ? "animate-pulse" : ""} />
                  {exporting ? "Exporting…" : "Download"}
                </button>
              </div>
            )}
            <div className="flex items-center bg-hover-bg rounded-lg p-0.5 border border-border/60">
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowSource(false); }}
                className={`text-[10px] px-2.5 py-1 rounded-md transition-colors ${
                  !showSource
                    ? "bg-surface text-text-primary shadow-sm font-medium"
                    : "text-text-muted hover:text-text-primary"
                }`}
                title="Show rendered diagram"
              >
                Diagram
              </button>
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowSource(true); }}
                className={`text-[10px] px-2.5 py-1 rounded-md transition-colors ${
                  showSource
                    ? "bg-surface text-text-primary shadow-sm font-medium"
                    : "text-text-muted hover:text-text-primary"
                }`}
                title="Show source code"
              >
                Source
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit mode: textarea */}
      {editing ? (
        <div className="p-3.5">
          <textarea
            ref={textareaRef}
            value={editCode}
            onChange={(e) => setEditCode(e.target.value)}
            onKeyDown={handleKeyDown}
            className="w-full min-h-[100px] font-mono text-xs bg-bg-primary border border-border rounded-lg p-2.5 text-text-primary outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 resize-y transition-shadow"
            spellCheck={false}
          />
          <div className="flex items-center justify-between mt-2.5">
            <span className="text-[10px] text-text-muted">Esc to cancel · ⌘Enter to save</span>
            <div className="flex gap-1.5">
              <button
                onClick={handleCancel}
                className="text-[11px] px-3 py-1.5 rounded-md bg-hover-bg hover:bg-active-bg text-text-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="text-[11px] px-3 py-1.5 rounded-md bg-accent text-white hover:opacity-90 transition-opacity font-medium"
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
              className="mermaid-svg-container px-4 py-5 overflow-x-auto bg-bg-primary/50"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )}

          {/* Error state */}
          {error && !showSource && (
            <div className="p-4 text-center">
              <div className="text-xs text-red-500 bg-red-500/10 border border-red-500/25 rounded-lg p-3 inline-block">
                <p className="font-medium mb-1">Mermaid render error</p>
                <p className="font-mono text-[11px]">{error}</p>
              </div>
            </div>
          )}

          {/* Source code (toggled, or shown when diagram is empty) */}
          {(showSource || (!svg && !error)) && (
            <pre className="mermaid-source px-3.5 py-3 overflow-x-auto">
              <code className="text-xs font-mono text-text-muted whitespace-pre">{source}</code>
            </pre>
          )}
        </>
      )}

      {/* Hint text */}
      {!editing && (
        <div className="px-3.5 py-1.5 border-t border-border text-[10px] text-text-muted/60 bg-bg-sidebar/40 flex items-center gap-1.5">
          <MousePointer2 size={10} />
          <span>Double-click to edit</span>
        </div>
      )}
    </NodeViewWrapper>
  );
}
