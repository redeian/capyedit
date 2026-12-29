import { memo, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  FileText,
  Loader2,
  Play,
  RefreshCw,
  X,
} from "lucide-react";
import type {
  LatexCompileResult,
  LatexEngineChoice,
} from "../lib/latexCompiler";

export interface LatexPreviewPanelProps {
  filePath: string | null;
  onCompilePdf: (engine: LatexEngineChoice) => Promise<LatexCompileResult>;
  onClose: () => void;
  compileTrigger?: number;
}

export const LatexPreviewPanel = memo(function LatexPreviewPanel({
  filePath,
  onCompilePdf,
  onClose,
  compileTrigger = 0,
}: LatexPreviewPanelProps) {
  const [engine, setEngine] = useState<LatexEngineChoice>("auto");

  const [compiling, setCompiling] = useState(false);
  const [compileResult, setCompileResult] = useState<LatexCompileResult | null>(
    null,
  );
  const [showLog, setShowLog] = useState(false);
  const lastPdfUrlRef = useRef<string | null>(null);
  const lastTriggerRef = useRef(compileTrigger);

  // Cleanup any created PDF blob URL on unmount
  useEffect(() => {
    return () => {
      if (lastPdfUrlRef.current) {
        URL.revokeObjectURL(lastPdfUrlRef.current);
        lastPdfUrlRef.current = null;
      }
    };
  }, []);

  const handleCompile = async () => {
    setCompiling(true);
    try {
      const result = await onCompilePdf(engine);
      if (lastPdfUrlRef.current && lastPdfUrlRef.current !== result.pdfUrl) {
        URL.revokeObjectURL(lastPdfUrlRef.current);
      }
      lastPdfUrlRef.current = result.pdfUrl;
      setCompileResult(result);
      if (!result.ok) {
        setShowLog(true);
      }
    } finally {
      setCompiling(false);
    }
  };

  // Support external Cmd+Shift+B compile trigger
  useEffect(() => {
    if (compileTrigger === lastTriggerRef.current) return;
    lastTriggerRef.current = compileTrigger;
    void handleCompile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compileTrigger]);

  return (
    <div className="flex flex-col h-full bg-transparent text-text-primary select-none">
      {/* Header */}
      <div className="px-3.5 pt-3 pb-2.5 border-b border-border/70 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-accent-soft flex items-center justify-center shrink-0">
              <FileText size={14} className="text-accent" />
            </div>
            <h2 className="text-[13px] font-semibold tracking-tight text-text-primary truncate">
              PDF Preview
            </h2>
          </div>

          <button
            type="button"
            data-testid="latex-preview-close-btn"
            onClick={onClose}
            className="p-1.5 rounded-full text-text-muted hover:bg-hover-bg hover:text-text-primary transition-all active:scale-95 cursor-pointer"
            title="Close preview (⌘⇧L)"
          >
            <X size={14} />
          </button>
        </div>

        {/* PDF controls */}
        <div className="flex items-center gap-1.5">
          <select
            data-testid="latex-engine-select"
            aria-label="LaTeX compiler engine"
            value={engine}
            onChange={(e) => setEngine(e.target.value as LatexEngineChoice)}
            className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-border/80 bg-surface/80 text-[11px] font-medium text-text-primary outline-none focus:border-accent cursor-pointer"
          >
            <option value="auto">Auto (XeLaTeX/pdfLaTeX)</option>
            <option value="xelatex">XeLaTeX</option>
            <option value="pdflatex">pdfLaTeX</option>
            <option value="lualatex">LuaLaTeX</option>
          </select>
          <button
            type="button"
            data-testid="latex-compile-pdf-btn"
            disabled={compiling}
            onClick={() => void handleCompile()}
            className="h-7 px-3 rounded-lg bg-accent text-white text-[11px] font-medium hover:opacity-90 active:scale-[0.97] transition-all inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {compiling ? (
              <>
                <Loader2 size={12} className="animate-spin" />
                <span>Compiling…</span>
              </>
            ) : compileResult?.pdfUrl ? (
              <>
                <RefreshCw size={12} />
                <span>Recompile</span>
              </>
            ) : (
              <>
                <Play size={12} />
                <span>Compile PDF</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 flex flex-col min-h-0">
        {compileResult?.pdfUrl ? (
          <iframe
            data-testid="latex-pdf-iframe"
            src={compileResult.pdfUrl}
            title="Compiled LaTeX PDF"
            className="flex-1 w-full border-0 bg-surface"
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10 space-y-3">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft flex items-center justify-center">
              <FileText size={18} className="text-accent" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold text-text-primary">
                {compileResult && !compileResult.ok
                  ? "Compilation failed"
                  : "Ready to compile PDF"}
              </div>
              <p className="text-[11px] text-text-muted leading-relaxed">
                {!filePath
                  ? "Save this .tex file first, then click Compile PDF."
                  : compileResult && !compileResult.ok
                    ? compileResult.errors[0]
                    : "Uses local latexmk / XeLaTeX / pdfLaTeX installed on your Mac to build an exact PDF preview."}
              </p>
            </div>
          </div>
        )}

        {compileResult && (
          <div className="border-t border-border/70 shrink-0">
            <button
              type="button"
              data-testid="latex-toggle-log-btn"
              onClick={() => setShowLog((v) => !v)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-[11px] font-medium hover:bg-hover-bg transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                {compileResult.errors.length > 0 && (
                  <AlertCircle size={12} className="text-red-500" />
                )}
                <span>
                  {compileResult.engineUsed} · {compileResult.errors.length}{" "}
                  {compileResult.errors.length === 1 ? "error" : "errors"} ·{" "}
                  {compileResult.warnings.length}{" "}
                  {compileResult.warnings.length === 1 ? "warning" : "warnings"}
                </span>
              </span>
              <span className="text-text-muted">
                {showLog ? "Hide log" : "Show log"}
              </span>
            </button>

            {showLog && (
              <div className="max-h-40 overflow-y-auto px-3.5 pb-3 space-y-1.5 select-text">
                {compileResult.errors.map((err, i) => (
                  <div
                    key={`err-${i}`}
                    className="text-[10.5px] font-mono text-red-500 break-words"
                  >
                    {err}
                  </div>
                ))}
                {compileResult.warnings.map((warn, i) => (
                  <div
                    key={`warn-${i}`}
                    className="text-[10.5px] font-mono text-amber-600 dark:text-amber-400 break-words"
                  >
                    {warn}
                  </div>
                ))}
                {compileResult.errors.length === 0 &&
                  compileResult.warnings.length === 0 && (
                    <div className="text-[10.5px] font-mono text-text-muted whitespace-pre-wrap">
                      {compileResult.log || "Compiled cleanly with no warnings."}
                    </div>
                  )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
