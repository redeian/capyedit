import { useState, useEffect, useRef, useCallback, memo } from "react";
import {
  Loader2,
  X,
  RefreshCw,
  Bot,
  Sparkles,
  Check,
} from "lucide-react";
import { AnimatedPresence } from "./AnimatedPresence";

interface HermesTaskDialogProps {
  open: boolean;
  onClose: () => void;
  isGenerating: boolean;
  connectionStatus: "idle" | "connecting" | "connected" | "error";
  connectionError: string | null;
  onConnect: (url?: string) => void;
  onGenerate: (params: {
    prompt: string;
    system?: string;
    onToken?: (token: string) => void;
  }) => Promise<string>;
  onInsertAtCursor: (text: string) => void;
  onCancel: () => void;
  selectedText?: string;
  editorContent?: string;
}

const SYSTEM_PROMPT = `You are Hermes, an autonomous AI agent with full tool access (web search, file system, terminal). Complete the user's request using your tools when needed. For writing tasks, respond with ONLY the generated text — no explanations, no preamble, no markdown code fences. For research or file tasks, use your tools and return the complete result.`;

export const HermesTaskDialog = memo(function HermesTaskDialog({
  open,
  onClose,
  isGenerating,
  connectionStatus,
  connectionError,
  onConnect,
  onGenerate,
  onInsertAtCursor,
  onCancel,
  selectedText = "",
  editorContent = "",
}: HermesTaskDialogProps) {
  const [instruction, setInstruction] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [includeText, setIncludeText] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const hasSelection = selectedText.trim().length > 0;
  const contextText = hasSelection ? selectedText : editorContent;

  // Reset state when dialog opens/closes
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setInstruction("");
      setStreamingText("");
      setResult(null);
      setError(null);
      setIncludeText(false);
    }
  }, [open]);

  // Auto-connect if idle
  useEffect(() => {
    if (open && connectionStatus === "idle") {
      onConnect();
    }
  }, [open, connectionStatus, onConnect]);

  const handleSubmit = useCallback(async () => {
    const task = instruction.trim();
    if (!task) {
      setError("Type a task or instruction for Hermes.");
      return;
    }

    setError(null);
    setStreamingText("");
    setResult(null);

    // Build the prompt with optional context
    let fullPrompt = task;
    if (includeText && contextText) {
      const label = hasSelection ? "SELECTED TEXT" : "DOCUMENT CONTENT";
      fullPrompt = `${task}\n\n---\n${label}:\n${contextText}`;
    }

    try {
      setStreamingText("Hermes is working...\n\n");
      const resultText = await onGenerate({
        prompt: fullPrompt,
        system: SYSTEM_PROMPT,
        onToken: (token) => setStreamingText((prev) => prev + token),
      });
      const cleaned = resultText.trim().replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();
      setResult(cleaned);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg || "Hermes task failed.");
    }
  }, [instruction, includeText, contextText, hasSelection, onGenerate]);

  const handleInsert = useCallback(() => {
    if (result) {
      onInsertAtCursor(result);
      onClose();
    }
  }, [result, onInsertAtCursor, onClose]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const isResultReady = result && !isGenerating;

  // Escape to close; Cmd+Enter / Cmd+Shift+Enter to insert result when ready
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.key !== "Enter") return;
      if (isResultReady) {
        e.preventDefault();
        handleInsert();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose, isResultReady, handleInsert]);

  return (
    <AnimatedPresence open={open} origin="center">
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div
          className="bg-bg-primary border border-border shadow-xl rounded-2xl w-[520px] max-w-[90vw] max-h-[85vh] flex flex-col pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
        {/* Header */}
        <div className="glass-pop-header">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-hermes/15 flex items-center justify-center">
              <Bot size={16} className="text-hermes" />
            </div>
            <div>
              <h2 className="glass-pop-title">Hermes Agent</h2>
              <p className="text-[11px] text-text-muted">
                {connectionStatus === "connected" && "Ready"}
                {connectionStatus === "connecting" && "Connecting…"}
                {connectionStatus === "error" && "Offline"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="glass-pop-close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Task input */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-text-muted">Task</label>
            <textarea
              ref={inputRef}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                hasSelection
                  ? "e.g. Improve this text, translate to Thai, summarize…"
                  : "e.g. Research the latest AI papers, write a paragraph, count files…"
              }
              disabled={isGenerating}
              rows={3}
              className="w-full px-3.5 py-3 rounded-xl border border-border bg-bg-primary/80 text-text-primary text-sm outline-none focus:ring-2 focus:ring-hermes/20 focus:border-hermes resize-none disabled:opacity-50 placeholder:text-text-muted/50"
            />
          </div>

          {/* Context toggle */}
          {contextText && (
            <div className="flex items-center justify-between">
              <button
                onClick={() => setIncludeText(!includeText)}
                className="flex items-center gap-2.5 group"
              >
                <div
                  className={`relative w-9 h-5 rounded-full transition-colors ${
                    includeText ? "bg-hermes" : "bg-black/20"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
                      includeText ? "translate-x-4" : ""
                    }`}
                  />
                </div>
                <span className="text-xs text-text-muted group-hover:text-text-primary transition-colors">
                  Include {hasSelection ? "selected text" : "document content"}
                </span>
              </button>
              <span className="text-[11px] text-text-muted/60">
                {hasSelection ? `${selectedText.length} chars` : `${editorContent.length} chars`}
              </span>
            </div>
          )}

          {/* Context preview */}
          {includeText && contextText && (
            <div className="rounded-xl border border-border/60 bg-black/[0.03] p-3 max-h-32 overflow-y-auto">
              <p className="text-[11px] font-medium text-text-muted mb-1.5">
                {hasSelection ? "Selected text" : "Document content"}
              </p>
              <p className="text-xs text-text-primary/80 whitespace-pre-wrap leading-relaxed">
                {contextText.slice(0, 400)}
                {contextText.length > 400 ? "…" : ""}
              </p>
            </div>
          )}

          {/* Response */}
          {(streamingText || result) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-text-muted">
                  {isResultReady ? "Response" : isGenerating ? "Working…" : "Response"}
                </label>
                {isGenerating && (
                  <Loader2 size={12} className="animate-spin text-hermes" />
                )}
              </div>
              <div className="rounded-xl border border-border/60 bg-black/[0.03] p-3.5 max-h-56 overflow-y-auto">
                <p className="text-sm text-text-primary whitespace-pre-wrap leading-relaxed">
                  {streamingText}
                </p>
              </div>
            </div>
          )}

          {/* Validation error */}
          {error && (
            <p className="text-xs text-red-500">{error}</p>
          )}

          {/* Connection error */}
          {connectionStatus === "error" && connectionError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 p-3">
              <p className="text-xs text-red-600 font-medium">Hermes is not reachable</p>
              <p className="text-[11px] text-red-500/80 mt-1 whitespace-pre-wrap leading-relaxed">
                {connectionError}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-border/60">
          <div className="flex items-center gap-1.5">
            {connectionStatus === "connected" && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                <span className="text-[11px] text-text-muted">Online</span>
              </>
            )}
            {connectionStatus === "error" && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                <span className="text-[11px] text-text-muted">Offline</span>
              </>
            )}
            {connectionStatus === "connecting" && (
              <>
                <Loader2 size={10} className="animate-spin text-text-muted" />
                <span className="text-[11px] text-text-muted">Connecting</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isResultReady ? (
              <>
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-text-muted hover:bg-black/5 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => (isGenerating ? onCancel() : handleSubmit())}
                  disabled={!instruction.trim() && !isGenerating}
                  className={`px-4 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-1.5 active:scale-[0.97] ${
                    isGenerating
                      ? "bg-red-500 hover:bg-red-600"
                      : "bg-hermes hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                  }`}
                >
                  {isGenerating ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Cancel</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      <span>Run</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setResult(null);
                    setStreamingText("");
                    setInstruction("");
                    inputRef.current?.focus();
                  }}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-text-muted hover:bg-black/5 transition-colors flex items-center gap-1.5"
                >
                  <RefreshCw size={14} />
                  <span>New</span>
                </button>
                <button
                  onClick={handleInsert}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-hermes hover:opacity-90 transition-opacity flex items-center gap-1.5 active:scale-[0.97]"
                >
                  <Check size={14} />
                  <span>Insert</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
    </AnimatedPresence>
  );
});
