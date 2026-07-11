import { useState, useEffect, useRef, useCallback } from "react";
import {
  Loader2,
  X,
  ChevronDown,
  RefreshCw,
  Bot,
  Terminal,
  FileText,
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
  onExecuteTask: (task: string) => Promise<string>;
  onInsertAtCursor: (text: string) => void;
  onCancel: () => void;
}

type TaskMode = "quick" | "autonomous";

const QUICK_SYSTEM_PROMPT = `You are a helpful writing assistant. Respond with ONLY the generated text. No explanations, no preamble, no markdown code fences — just the text.`;

export function HermesTaskDialog({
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
  onExecuteTask,
  onInsertAtCursor,
  onCancel,
}: HermesTaskDialogProps) {
  const [instruction, setInstruction] = useState("");
  const [mode, setMode] = useState<TaskMode>("autonomous");
  const [streamingText, setStreamingText] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastTask, setLastTask] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Reset state when dialog opens/closes
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setInstruction("");
      setStreamingText("");
      setResult(null);
      setError(null);
      setLastTask(null);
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
    setLastTask(task);

    try {
      if (mode === "quick") {
        // Quick mode: use API server for text generation
        const resultText = await onGenerate({
          prompt: task,
          system: QUICK_SYSTEM_PROMPT,
          onToken: (token) => setStreamingText((prev) => prev + token),
        });
        const cleaned = resultText
          .trim()
          .replace(/^```[a-z]*\n?/i, "")
          .replace(/\n?```$/i, "")
          .trim();
        setResult(cleaned);
      } else {
        // Autonomous mode: use Hermes CLI with full tool access
        setStreamingText(
          "Hermes is working on your task...\n\nThis may take a moment as Hermes uses its tools (web search, file system, etc.) to complete your request.\n\n",
        );
        const resultText = await onExecuteTask(task);
        setStreamingText((prev) => prev + resultText);
        setResult(resultText);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hermes task failed.");
    }
  }, [instruction, mode, onGenerate, onExecuteTask]);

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
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-black/20"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-border rounded-xl shadow-2xl w-[520px] max-w-[90vw] overflow-hidden"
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
            {/* Connection status */}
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
            <button
              onClick={onClose}
              className="p-0.5 rounded hover:bg-black/5 transition-colors"
            >
              <X size={14} className="text-text-muted" />
            </button>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="px-4 pt-3 pb-1 flex gap-1">
          <button
            onClick={() => setMode("autonomous")}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              mode === "autonomous"
                ? "bg-hermes/15 text-hermes border border-hermes/30"
                : "bg-black/5 text-text-muted hover:bg-black/10"
            }`}
          >
            <Terminal size={13} />
            <span>Autonomous Task</span>
          </button>
          <button
            onClick={() => setMode("quick")}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              mode === "quick"
                ? "bg-accent/15 text-accent border border-accent/30"
                : "bg-black/5 text-text-muted hover:bg-black/10"
            }`}
          >
            <FileText size={13} />
            <span>Quick Text</span>
          </button>
        </div>

        {/* Mode description */}
        <div className="px-4 pb-1">
          {mode === "autonomous" ? (
            <p className="text-[11px] text-text-muted leading-relaxed">
              Hermes uses its tools (web search, file system, terminal) to complete complex tasks
              autonomously. Examples:{" "}
              <span className="text-text-primary">
                "Research the latest AI papers and write a summary"
              </span>
              ,{" "}
              <span className="text-text-primary">"Count all .md files in ~/Documents"</span>
            </p>
          ) : (
            <p className="text-[11px] text-text-muted leading-relaxed">
              Quick text generation via Hermes API. Good for writing, editing, and content creation.
              Examples:{" "}
              <span className="text-text-primary">
                "Write a paragraph about quantum computing"
              </span>
            </p>
          )}
        </div>

        {/* Input area */}
        <div className="px-4 py-2">
          <textarea
            ref={inputRef}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              mode === "autonomous"
                ? "What should Hermes do? (e.g. 'Research topic X and write a draft')"
                : "What should Hermes write? (e.g. 'a paragraph about cats')"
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
            className={`flex-1 px-3 py-2 rounded-lg text-white text-sm font-medium transition-opacity flex items-center justify-center gap-1.5 ${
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
                <Bot size={14} />
                <span>{mode === "autonomous" ? "Run Task" : "Generate"}</span>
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
                <p className="text-red-400 mt-0.5">
                  Run <code className="bg-red-100 dark:bg-red-900/50 px-1 rounded">hermes gateway run</code> in your
                  terminal.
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
              {mode === "autonomous"
                ? "Hermes will use its tools to complete this task. Results may take a moment."
                : "Press ⌘⏎ to generate, Esc to close"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
