import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import {
  Loader2,
  X,
  RefreshCw,
  Bot,
  Sparkles,
  Check,
  Copy,
  Send,
  Quote,
  Plus,
} from "lucide-react";
import { markdownToHtml } from "../lib/markdown";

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
    messages?: { role: "system" | "user" | "assistant"; content: string }[];
    onToken?: (token: string) => void;
  }) => Promise<string>;
  onInsertAtCursor: (text: string) => void;
  onCancel: () => void;
  selectedText?: string;
  editorContent?: string;
}

const SYSTEM_PROMPT = `You are Hermes, an autonomous AI agent with full tool access (web search, file system, terminal). Complete the user's request using your tools when needed. For writing tasks, respond with ONLY the generated text — no explanations, no preamble, no markdown code fences. For research or file tasks, use your tools and return the complete result.`;

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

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
  const [mounted, setMounted] = useState(open);
  const [exiting, setExiting] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [includeText, setIncludeText] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);

  const hasSelection = selectedText.trim().length > 0;
  const contextText = hasSelection ? selectedText : editorContent;

  // Mount/unmount with a slide-in-from-right animation.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    if (open) {
      setMounted(true);
      setExiting(false);
      // Auto-include the editor selection in the chat context.
      setIncludeText(hasSelection);
      setTimeout(() => inputRef.current?.focus(), 80);
    } else {
      setExiting(true);
      t = setTimeout(() => setMounted(false), 200);
    }
    return () => clearTimeout(t);
  }, [open, hasSelection]);

  // Keep the conversation (messages + draft) across open/close so the
  // session persists until the user explicitly clicks "New". Only transient
  // error state is cleared on close.
  useEffect(() => {
    if (!open) {
      setError(null);
    }
  }, [open]);

  // Auto-connect if idle.
  useEffect(() => {
    if (open && connectionStatus === "idle") {
      onConnect();
    }
  }, [open, connectionStatus, onConnect]);

  // Auto-scroll to the newest message.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // The most recent completed assistant result (for Insert).
  const lastResult = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "assistant" && !m.streaming && m.content.trim()) {
        return m.content;
      }
    }
    return null;
  }, [messages]);

  const handleSubmit = useCallback(async () => {
    const task = input.trim();
    if (!task) {
      setError("Type a task or instruction for Hermes.");
      return;
    }
    setError(null);

    // Build the prompt with optional context.
    let fullPrompt = task;
    if (includeText && contextText) {
      const label = hasSelection ? "SELECTED TEXT" : "DOCUMENT CONTENT";
      fullPrompt = `${task}\n\n---\n${label}:\n${contextText}`;
    }

    // Carry the full conversation history so follow-up questions stay in the
    // same Hermes session (until the user clicks "New").
    const history = messages
      .filter((m) => m.content.trim())
      .map((m) => ({ role: m.role, content: m.content }));

    const userMsg: ChatMessage = { id: ++idRef.current, role: "user", content: task };
    const assistantMsg: ChatMessage = {
      id: ++idRef.current,
      role: "assistant",
      content: "",
      streaming: true,
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");

    try {
      const resultText = await onGenerate({
        prompt: fullPrompt,
        system: SYSTEM_PROMPT,
        messages: [...history, { role: "user", content: fullPrompt }],
        onToken: (token) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsg.id ? { ...m, content: m.content + token } : m,
            ),
          );
        },
      });
      const cleaned = resultText
        .trim()
        .replace(/^```[a-z]*\n?/i, "")
        .replace(/\n?```$/i, "")
        .trim();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id ? { ...m, content: cleaned, streaming: false } : m,
        ),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, content: m.content || "⚠️ " + (msg || "Hermes task failed."), streaming: false }
            : m,
        ),
      );
      setError(msg || "Hermes task failed.");
    }
  }, [input, includeText, contextText, hasSelection, onGenerate, messages]);

  const handleInsert = useCallback(() => {
    if (lastResult) {
      onInsertAtCursor(lastResult);
      onClose();
    }
  }, [lastResult, onInsertAtCursor, onClose]);

  const [copiedId, setCopiedId] = useState<number | null>(null);

  const handleCopy = useCallback(async (id: number, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  }, []);

  const handleNew = useCallback(() => {
    setMessages([]);
    setInput("");
    setError(null);
    inputRef.current?.focus();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Escape to close; Cmd+Enter / Cmd+Shift+Enter to insert result when ready.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.key !== "Enter") return;
      if (lastResult) {
        e.preventDefault();
        handleInsert();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose, lastResult, handleInsert]);

  if (!mounted) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/20 ${
          exiting ? "animate-fade-out" : "animate-fade-in"
        }`}
        onClick={onClose}
      />

      {/* Right-side chat panel */}
      <div
        className={`fixed inset-y-0 right-0 z-50 flex flex-col w-[400px] max-w-[92vw] bg-bg-primary border-l border-border shadow-2xl ${
          exiting ? "animate-panel-out" : "animate-panel-in"
        }`}
      >
        {/* Header */}
        <div className="glass-pop-header shrink-0">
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
          <button onClick={onClose} className="glass-pop-close">
            <X size={16} />
          </button>
        </div>

        {/* Messages */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3"
        >
          {messages.length === 0 && (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-2xl bg-hermes/15 flex items-center justify-center mb-3">
                <Sparkles size={20} className="text-hermes" />
              </div>
              <p className="text-sm font-medium text-text-primary">Ask Hermes anything</p>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                Research, write, summarize, or run tasks with full tool access.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              {m.role === "user" ? (
                <div className="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed bg-hermes text-white rounded-br-md">
                  {m.content}
                </div>
              ) : (
                <>
                  <div className="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm select-text leading-relaxed bg-black/[0.04] border border-border/60 text-text-primary rounded-bl-md chat-markdown">
                    {m.content ? (
                      <div dangerouslySetInnerHTML={{ __html: markdownToHtml(m.content) }} />
                    ) : m.streaming ? (
                      "…"
                    ) : (
                      ""
                    )}
                    {m.streaming && (
                      <Loader2 size={12} className="inline animate-spin text-hermes ml-1.5" />
                    )}
                  </div>
                  {m.content && !m.streaming && (
                    <div className="flex items-center gap-1 mt-1 text-[11px] text-text-muted">
                      <button
                        onClick={() => handleCopy(m.id, m.content)}
                        className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-text-primary transition-colors cursor-pointer flex items-center gap-1"
                        title="Copy to clipboard"
                      >
                        {copiedId === m.id ? (
                          <Check size={12} className="text-emerald-500" />
                        ) : (
                          <Copy size={12} />
                        )}
                        <span>{copiedId === m.id ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}

          {error && <p className="text-xs text-red-500 text-center">{error}</p>}

          {connectionStatus === "error" && connectionError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 p-3">
              <p className="text-xs text-red-600 font-medium">Hermes is not reachable</p>
              <p className="text-[11px] text-red-500/80 mt-1 whitespace-pre-wrap leading-relaxed">
                {connectionError}
              </p>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="shrink-0 border-t border-border/60 px-4 py-3 space-y-2">
          {/* Context attachment — selected text shows as a chip, auto-included */}
          {hasSelection ? (
            includeText ? (
              <div className="flex items-start gap-2 rounded-xl border border-hermes/30 bg-hermes/10 p-2.5">
                <Quote size={13} className="text-hermes shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-medium text-hermes uppercase tracking-wide">
                    Selected text
                  </p>
                  <p className="text-xs text-text-primary/80 whitespace-pre-wrap line-clamp-3 leading-relaxed mt-0.5">
                    {selectedText}
                  </p>
                </div>
                <button
                  onClick={() => setIncludeText(false)}
                  className="text-text-muted hover:text-text-primary shrink-0"
                  title="Remove from context"
                >
                  <X size={13} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIncludeText(true)}
                className="flex items-center gap-2 text-xs text-text-muted hover:text-text-primary transition-colors"
              >
                <Plus size={13} />
                <span>Attach selected text ({selectedText.length} chars)</span>
              </button>
            )
          ) : (
            contextText && (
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
                    Include document content
                  </span>
                </button>
                <span className="text-[11px] text-text-muted/60">
                  {editorContent.length} chars
                </span>
              </div>
            )
          )}

          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                hasSelection
                  ? "Ask Hermes about the selection…"
                  : "Ask Hermes anything…"
              }
              disabled={isGenerating}
              rows={2}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-border bg-bg-primary/80 text-text-primary text-sm outline-none focus:ring-2 focus:ring-hermes/20 focus:border-hermes resize-none disabled:opacity-50 placeholder:text-text-muted/50"
            />
            <button
              onClick={() => (isGenerating ? onCancel() : handleSubmit())}
              disabled={!input.trim() && !isGenerating}
              title={isGenerating ? "Cancel" : "Send"}
              className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-white active:scale-[0.95] ${
                isGenerating
                  ? "bg-red-500 hover:bg-red-600"
                  : "bg-hermes hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
              }`}
            >
              {isGenerating ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Send size={16} />
              )}
            </button>
          </div>

          {/* Action bar when a result is ready */}
          {lastResult && !isGenerating && (
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={handleNew}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-text-muted hover:bg-black/5 transition-colors flex items-center gap-1.5"
              >
                <RefreshCw size={13} />
                <span>New</span>
              </button>
              <button
                onClick={handleInsert}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-hermes hover:opacity-90 transition-opacity flex items-center gap-1.5 active:scale-[0.97]"
              >
                <Check size={13} />
                <span>Insert</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
});
