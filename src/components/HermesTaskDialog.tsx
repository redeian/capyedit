import { useState, useEffect, useRef, useCallback, memo } from "react";
import {
  Loader2,
  X,
  ChevronDown,
  RefreshCw,
  Bot,
  FileText,
  Sparkles,
  TextSelect,
} from "lucide-react";

interface HermesTaskDialogProps {
  open: boolean;
  onClose: () => void;
  model: string;
  models: string[];
  onSelectModel: (model: string) => void;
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
  model,
  models,
  onSelectModel,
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

  // Escape to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 pointer-events-none">
      <div
        className="bg-surface border border-border rounded-xl shadow-2xl w-[520px] max-w-[90vw] overflow-hidden pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-bg-sidebar">
          <div className="flex items-center gap-2">
            <Bot size={16} className="text-hermes" />
            <span className="text-sm font-semibold text-text-primary">Hermes Agent</span>
            {models.length > 0 && (
              <div className="relative">
                <select
                  value={model}
                  onChange={(e) => onSelectModel(e.target.value)}
                  className="text-[11px] text-text-muted bg-black/5 px-1.5 py-0.5 rounded border-none outline-none cursor-pointer hover:bg-black/10 transition-colors appearance-none pr-5"
                >
                  {models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <ChevronDown size={9} className="absolute right-1 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {connectionStatus === "connected" && (
              <span className="text-[10px] text-green-600 font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                Connected
              </span>
            )}
            {connectionStatus === "error" && (
              <span className="text-[10px] text-red-500 font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                Disconnected
              </span>
            )}
            {connectionStatus === "connecting" && (
              <span className="text-[10px] text-text-muted font-medium flex items-center gap-1">
                <Loader2 size={10} className="animate-spin" />
                Connecting…
              </span>
            )}
            <button onClick={onClose} className="p-0.5 rounded hover:bg-black/5 transition-colors">
              <X size={14} className="text-text-muted" />
            </button>
          </div>
        </div>

        {/* Description */}
        <div className="px-4 pt-3 pb-1">
          <p className="text-[11px] text-text-muted leading-relaxed">
            Tell Hermes what to do — write content, research a topic, count files, or anything else.
          </p>
        </div>

        {/* Include text toggle */}
        {contextText && (
          <div className="px-4 pb-1">
            <button
              onClick={() => setIncludeText(!includeText)}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                includeText
                  ? "bg-hermes/15 text-hermes border border-hermes/30"
                  : "bg-black/5 text-text-muted hover:bg-black/10"
              }`}
            >
              <TextSelect size={12} />
              <span>
                {includeText ? "Include" : "Include"}{" "}
                {hasSelection
                  ? `selected text (${selectedText.length} chars)`
                  : `page content (${editorContent.length} chars)`}
              </span>
            </button>
          </div>
        )}

        {/* Context preview when toggled on */}
        {includeText && contextText && (
          <div className="px-4 pb-1">
            <div className="text-[10px] text-text-muted bg-black/5 rounded-lg p-2 max-h-20 overflow-y-auto whitespace-pre-wrap leading-relaxed line-clamp-3 font-mono">
              {contextText.slice(0, 300)}{contextText.length > 300 ? "…" : ""}
            </div>
          </div>
        )}

        {/* Input area */}
        <div className="px-4 py-2">
          <textarea
            ref={inputRef}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              hasSelection
                ? 'e.g. "Improve this text" or "Translate to Thai"'
                : 'e.g. "Research the latest AI papers" or "Write a paragraph about quantum computing"'
            }
            disabled={isGenerating}
            rows={3}
            className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-hermes resize-none disabled:opacity-50"
          />
        </div>

        {/* Action buttons */}
        <div className="px-4 pb-2 flex gap-1.5">
          <button
            onClick={() => (isGenerating ? onCancel() : handleSubmit())}
            disabled={!instruction.trim() && !isGenerating}
            className={`flex-1 px-3 py-2 rounded-lg text-white text-sm font-medium transition-opacity flex items-center justify-center gap-1.5 active:scale-[0.97] ${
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
        </div>

        {/* Connection error banner */}
        {connectionStatus === "error" && (
          <div className="px-4 pb-2">
            <div className="text-xs text-red-500 bg-red-50 dark:bg-red-950/30 rounded-lg p-2.5 flex items-start gap-2">
              <span className="shrink-0 mt-0.5">⚠</span>
              <div>
                <p className="font-medium">Hermes not reachable</p>
                <p className="text-red-400 mt-0.5">
                  {connectionError || "Check that Hermes gateway is running."}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Streaming / Result */}
        {(streamingText || result) && (
          <div className="px-4 pb-2">
            <div className="flex items-center justify-between mb-1">
              <div className="text-[10px] font-medium text-text-muted uppercase tracking-wider">
                {result ? "Result" : isGenerating ? "Working..." : "Output"}
              </div>
            </div>
            <div className="text-xs text-text-primary bg-black/5 dark:bg-white/5 rounded-lg p-3 max-h-48 overflow-y-auto whitespace-pre-wrap leading-relaxed font-mono">
              {streamingText}
            </div>
          </div>
        )}

        {/* Insert button */}
        {result && !isGenerating && (
          <div className="px-4 pb-3 flex gap-1.5">
            <button
              onClick={handleInsert}
              className="flex-1 px-3 py-2 rounded-lg bg-hermes text-white text-sm font-medium hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
            >
              <FileText size={14} />
              <span>Insert at Cursor</span>
            </button>
            <button
              onClick={() => {
                setResult(null);
                setStreamingText("");
                setInstruction("");
                inputRef.current?.focus();
              }}
              className="px-3 py-2 rounded-lg bg-black/5 text-text-muted hover:bg-black/10 hover:text-text-primary text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
            >
              <RefreshCw size={14} />
              <span>New Task</span>
            </button>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="px-4 pb-3">
            <div className="text-xs text-red-500 flex items-center gap-1.5 bg-red-50 dark:bg-red-950/30 rounded-lg p-2.5">
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* Footer hint */}
        {!streamingText && !error && (
          <div className="px-4 pb-3">
            <p className="text-[10px] text-text-muted/60 text-center">
              Press ⌘⏎ to run, Esc to close
            </p>
          </div>
        )}
      </div>
    </div>
  );
});
