import { useState, useEffect, useRef, useCallback } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Copy, Download, Check } from "lucide-react";
import { writeImage } from "@tauri-apps/plugin-clipboard-manager";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { renderMermaid, renderMermaidForExport } from "../lib/mermaid";

/** Export resolution scale (3× for crisp, retina-grade output). */
const EXPORT_SCALE = 3;

/** Cap how long we wait for the SVG image to rasterise before failing. */
const EXPORT_TIMEOUT_MS = 4000;

/**
 * Rasterise an export-safe SVG string to a PNG blob at `scale`× resolution.
 * The SVG is parsed and cloned with explicit pixel dimensions, loaded as an
 * image, drawn onto a canvas and exported as PNG. Uses a timeout so it never
 * hangs silently.
 */
async function svgToPngBlob(
  svgString: string,
  scale: number,
): Promise<Blob> {
  const doc = new DOMParser().parseFromString(svgString, "image/svg+xml");
  const svgEl = doc.documentElement as unknown as SVGSVGElement;

  // Measure intrinsic size (prefer viewBox; fall back to a safe default).
  const vb = svgEl.viewBox?.baseVal;
  let w = vb?.width || 800;
  let h = vb?.height || 600;
  if (w <= 0) w = 800;
  if (h <= 0) h = 600;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create canvas context");

  // Clone the SVG, set explicit pixel dimensions and drop style/max-width.
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", String(canvas.width));
  clone.setAttribute("height", String(canvas.height));
  clone.removeAttribute("style");
  const outStr = new XMLSerializer().serializeToString(clone);

  const svgBlob = new Blob([outStr], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(svgBlob);
  let img: HTMLImageElement;
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      const timer = setTimeout(
        () => reject(new Error("Timed out rasterising the diagram")),
        EXPORT_TIMEOUT_MS,
      );
      i.onload = () => {
        clearTimeout(timer);
        resolve(i);
      };
      i.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Failed to load the rendered diagram"));
      };
      i.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }

  // White background for a clean, paste-ready image.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas toBlob returned null"))),
      "image/png",
    );
  });
}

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
      return await svgToPngBlob(result.svg, EXPORT_SCALE);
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
      className={`mermaid-block my-4 rounded-lg border-2 transition-colors ${
        selected
          ? "border-accent bg-accent/5"
          : "border-border bg-bg-sidebar/50"
      }`}
      onDoubleClick={handleDoubleClick}
    >
      {/* Header bar */}
      <div
        className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border bg-bg-sidebar rounded-t-lg"
        contentEditable={false}
      >
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" width="14" height="14" className="text-accent" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
          </svg>
          <span className="text-xs font-medium text-text-muted">mermaid</span>
          {error && <span className="text-[10px] text-red-500">— render error</span>}
          {exportError && (
            <span className="text-[10px] text-red-500 truncate max-w-[220px]" title={exportError}>
              — {exportError}
            </span>
          )}
        </div>
        {!editing && (
          <div className="flex items-center gap-1.5 shrink-0">
            {svg && !showSource && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyImage}
                  disabled={exporting}
                  title="Copy rendered diagram as PNG (3×)"
                  className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-md bg-black/5 hover:bg-black/10 text-text-muted hover:text-text-primary transition-colors disabled:opacity-50"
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
                  className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-md bg-black/5 hover:bg-black/10 text-text-muted hover:text-text-primary transition-colors disabled:opacity-50"
                >
                  <Download size={11} className={exporting ? "animate-pulse" : ""} />
                  {exporting ? "Exporting…" : "Download"}
                </button>
              </div>
            )}
            <div className="flex items-center bg-black/5 rounded-md p-0.5">
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowSource(false); }}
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
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowSource(true); }}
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
        </div>
      )}
    </NodeViewWrapper>
  );
}
