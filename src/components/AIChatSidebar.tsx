import { useState, useRef, useEffect, useCallback, memo } from "react";
import {
  Sparkles,
  Bot,
  Send,
  Square,
  Globe,
  Settings,
  X,
  Plus,
  Trash2,
  ArrowDownToLine,
  Check,
  Copy,
  RotateCcw,
  FileText,
  Paperclip,
} from "lucide-react";

export type AIBackend = "ollama" | "hermes";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  backend: AIBackend;
  model: string;
  timestamp: number;
}

export interface AIChatSidebarProps {
  backend: AIBackend;
  onSelectBackend: (b: AIBackend) => void;
  // Ollama
  ollamaModel: string;
  ollamaModels: string[];
  onSelectOllamaModel: (m: string) => void;
  ollamaStatus: "idle" | "connecting" | "connected" | "error";
  ollamaError: string | null;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
  onOllamaGenerate: (params: {
    prompt: string;
    system?: string;
    messages?: { role: "system" | "user" | "assistant"; content: string }[];
    onToken?: (t: string) => void;
  }) => Promise<string>;
  // Hermes
  hermesModel: string;
  hermesModels: string[];
  onSelectHermesModel: (m: string) => void;
  hermesStatus: "idle" | "connecting" | "connected" | "error";
  hermesError: string | null;
  onHermesGenerate: (params: {
    prompt: string;
    system?: string;
    messages?: { role: "system" | "user" | "assistant"; content: string }[];
    onToken?: (t: string) => void;
  }) => Promise<string>;
  // Common
  isGenerating: boolean;
  onCancel: () => void;
  selectedText?: string;
  documentContent?: string;
  onInsertAtCursor: (text: string) => void;
  onReplaceSelection: (text: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const CHAT_STORAGE_KEY = "capyedit_ai_chat_history_v1";

const QUICK_PROMPTS = [
  "Summarize this document",
  "Improve tone & fix grammar",
  "Continue writing next section",
  "Generate action items & tasks",
];

export const AIChatSidebar = memo(function AIChatSidebar({
  backend,
  onSelectBackend,
  ollamaModel,
  ollamaModels,
  onSelectOllamaModel,
  ollamaStatus,
  ollamaError,
  webSearchEnabled,
  onToggleWebSearch,
  onOllamaGenerate,
  hermesModel,
  hermesModels,
  onSelectHermesModel,
  hermesStatus,
  hermesError,
  onHermesGenerate,
  isGenerating,
  onCancel,
  selectedText = "",
  documentContent = "",
  onInsertAtCursor,
  onReplaceSelection,
  onOpenSettings,
  onClose,
}: AIChatSidebarProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState("");
  const [includeSelection, setIncludeSelection] = useState(true);
  const [includeDoc, setIncludeDoc] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState<string>("");
  const [isLocalGenerating, setIsLocalGenerating] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const effectiveIsGenerating = isGenerating || isLocalGenerating;
  const activeStatus = backend === "ollama" ? ollamaStatus : hermesStatus;
  const activeError = backend === "ollama" ? ollamaError : hermesError;

  // Persist chat history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages]);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages, streamingContent]);

  // Adjust textarea height dynamically
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  };

  const handleCopy = useCallback(async (id: string, text: string) => {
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

  const handleClearHistory = useCallback(() => {
    setMessages([]);
    setStreamingContent("");
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const handleDeleteMessage = useCallback((id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const handleSend = useCallback(
    async (customPrompt?: string) => {
      const textToSend = (customPrompt ?? input).trim();
      if (!textToSend || effectiveIsGenerating) return;

      let fullPrompt = textToSend;
      if (includeSelection && selectedText.trim()) {
        fullPrompt = `[Context from Selected Text]:\n"""\n${selectedText.trim()}\n"""\n\n${fullPrompt}`;
      }
      if (includeDoc && documentContent.trim()) {
        fullPrompt = `[Full Document Context]:\n"""\n${documentContent.trim()}\n"""\n\n${fullPrompt}`;
      }

      const userMsg: ChatMessage = {
        id: String(Date.now()),
        role: "user",
        content: textToSend,
        backend,
        model: backend === "ollama" ? ollamaModel : hermesModel,
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, userMsg]);
      if (!customPrompt) {
        setInput("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";
      }
      setStreamingContent("");
      setIsLocalGenerating(true);

      try {
        const history: { role: "system" | "user" | "assistant"; content: string }[] = messages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));
        history.push({ role: "user", content: fullPrompt });

        let result = "";
        if (backend === "ollama") {
          result = await onOllamaGenerate({
            prompt: fullPrompt,
            messages: history,
            onToken: (tok) => {
              result += tok;
              setStreamingContent(result);
            },
          });
        } else {
          result = await onHermesGenerate({
            prompt: fullPrompt,
            messages: history,
            onToken: (tok) => {
              result += tok;
              setStreamingContent(result);
            },
          });
        }

        if (result.trim()) {
          const assistantMsg: ChatMessage = {
            id: String(Date.now() + 1),
            role: "assistant",
            content: result,
            backend,
            model: backend === "ollama" ? ollamaModel : hermesModel,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
        }
        setStreamingContent("");
      } catch {
        setStreamingContent("");
      } finally {
        setIsLocalGenerating(false);
      }
    },
    [
      input,
      effectiveIsGenerating,
      includeSelection,
      selectedText,
      includeDoc,
      documentContent,
      backend,
      ollamaModel,
      hermesModel,
      onOllamaGenerate,
      messages,
      onHermesGenerate,
    ],
  );

  const handleRetry = useCallback(
    (msgIndex: number) => {
      const prevUserMsg = messages.slice(0, msgIndex).reverse().find((m) => m.role === "user");
      if (prevUserMsg) {
        handleSend(prevUserMsg.content);
      }
    },
    [messages, handleSend],
  );

  const handleCancelClick = useCallback(() => {
    onCancel();
    setIsLocalGenerating(false);
    setStreamingContent("");
  }, [onCancel]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full bg-bg-sidebar select-none">
      {/* Top Header */}
      <div className="px-3.5 py-2.5 border-b border-border flex items-center justify-between gap-2 bg-bg-primary/50 shrink-0">
        {/* Backend switcher */}
        <div className="flex items-center p-0.5 rounded-lg bg-black/5 border border-border/60">
          <button
            onClick={() => onSelectBackend("ollama")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              backend === "ollama" ? "bg-bg-primary text-text-primary shadow-xs" : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Sparkles size={13} className={backend === "ollama" ? "text-accent" : ""} />
            <span>Ollama</span>
          </button>
          <button
            onClick={() => onSelectBackend("hermes")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              backend === "hermes" ? "bg-bg-primary text-text-primary shadow-xs" : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Bot size={13} className={backend === "hermes" ? "text-accent" : ""} />
            <span>Hermes</span>
          </button>
        </div>

        {/* Model selector & actions */}
        <div className="flex items-center gap-1.5">
          <select
            value={backend === "ollama" ? ollamaModel : hermesModel}
            onChange={(e) =>
              backend === "ollama"
                ? onSelectOllamaModel(e.target.value)
                : onSelectHermesModel(e.target.value)
            }
            className="px-2 py-1 rounded border border-border bg-bg-primary text-[11px] font-medium text-text-primary outline-none max-w-[110px] truncate cursor-pointer"
          >
            {(backend === "ollama" ? ollamaModels : hermesModels).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {backend === "ollama" && (
            <button
              onClick={onToggleWebSearch}
              className={`p-1.5 rounded transition-colors cursor-pointer ${
                webSearchEnabled ? "text-accent bg-accent/10" : "text-text-muted hover:bg-black/5"
              }`}
              title={`Web search: ${webSearchEnabled ? "Enabled" : "Disabled"}`}
            >
              <Globe size={14} />
            </button>
          )}

          {/* Connection status indicator dot */}
          <div
            className={`w-2 h-2 rounded-full ${
              activeStatus === "connected"
                ? "bg-emerald-500"
                : activeStatus === "connecting"
                ? "bg-amber-500 animate-pulse"
                : activeStatus === "error"
                ? "bg-rose-500"
                : "bg-slate-400"
            }`}
            title={`Status: ${activeStatus}`}
          />

          {/* New Chat / Clear buttons */}
          <button
            onClick={handleClearHistory}
            className="p-1.5 rounded text-text-muted hover:bg-black/5 hover:text-text-primary transition-colors cursor-pointer"
            title="New chat / Clear conversation"
          >
            <Plus size={14} />
          </button>

          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded text-text-muted hover:bg-black/5 transition-colors cursor-pointer"
            title="AI Settings"
          >
            <Settings size={14} />
          </button>

          <button
            onClick={onClose}
            className="p-1.5 rounded text-text-muted hover:bg-black/5 transition-colors cursor-pointer"
            title="Close sidebar"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Messages Thread */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 && !effectiveIsGenerating && (
          <div className="py-6 px-2 flex flex-col items-center text-center">
            <div className="w-10 h-10 rounded-2xl bg-accent/10 text-accent flex items-center justify-center mb-3">
              {backend === "ollama" ? <Sparkles size={20} /> : <Bot size={20} />}
            </div>
            <h3 className="text-sm font-semibold text-text-primary">
              {backend === "ollama" ? "Ollama Assistant" : "Hermes Agent"}
            </h3>
            <p className="text-xs text-text-muted mt-1 max-w-[220px]">
              Ask questions, generate ideas, or request edits without interrupting your writing.
            </p>

            <div className="w-full mt-5 space-y-1.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  onClick={() => handleSend(qp)}
                  className="w-full text-left px-3 py-2 rounded-lg border border-border/70 bg-bg-primary text-xs text-text-secondary hover:border-accent/40 hover:text-accent transition-colors cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, index) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs max-w-[92%] break-words whitespace-pre-wrap select-text ${
                msg.role === "user"
                  ? "bg-accent text-white"
                  : "bg-bg-primary border border-border text-text-primary shadow-xs"
              }`}
            >
              {msg.content}
            </div>

            {msg.role === "assistant" && (
              <div className="flex items-center gap-1 mt-1 text-[11px] text-text-muted">
                <button
                  onClick={() => onInsertAtCursor(msg.content)}
                  className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-text-primary flex items-center gap-1 transition-colors cursor-pointer"
                  title="Insert at cursor"
                >
                  <ArrowDownToLine size={12} />
                  <span>Insert</span>
                </button>
                {selectedText && (
                  <button
                    onClick={() => onReplaceSelection(msg.content)}
                    className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-text-primary flex items-center gap-1 transition-colors cursor-pointer"
                    title="Replace selection"
                  >
                    <Check size={12} />
                    <span>Replace</span>
                  </button>
                )}
                <button
                  onClick={() => handleCopy(msg.id, msg.content)}
                  className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  title="Copy to clipboard"
                >
                  {copiedId === msg.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </button>
                <button
                  onClick={() => handleRetry(index)}
                  className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  title="Retry"
                >
                  <RotateCcw size={12} />
                </button>
                <button
                  onClick={() => handleDeleteMessage(msg.id)}
                  className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-rose-500 transition-colors cursor-pointer"
                  title="Delete message"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}
          </div>
        ))}

        {streamingContent && (
          <div className="flex flex-col items-start">
            <div className="rounded-xl px-3.5 py-2.5 text-xs max-w-[92%] bg-bg-primary border border-border text-text-primary whitespace-pre-wrap">
              {streamingContent}
            </div>
          </div>
        )}

        {activeError && (
          <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 text-xs">
            {activeError}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Context attachment bar */}
      <div className="px-3 py-1.5 border-t border-border/70 flex items-center gap-2 bg-bg-primary/30 flex-wrap">
        {selectedText.trim() && (
          <button
            onClick={() => setIncludeSelection((v) => !v)}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-colors border cursor-pointer ${
              includeSelection
                ? "bg-accent/10 border-accent/30 text-accent font-medium"
                : "border-border text-text-muted hover:bg-black/5"
            }`}
            title="Attach highlighted editor text"
          >
            <Paperclip size={11} />
            <span className="truncate max-w-[140px]">Selection ({selectedText.length} chars)</span>
          </button>
        )}

        <button
          onClick={() => setIncludeDoc((v) => !v)}
          className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-colors border cursor-pointer ${
            includeDoc
              ? "bg-accent/10 border-accent/30 text-accent font-medium"
              : "border-border text-text-muted hover:bg-black/5"
          }`}
          title="Attach entire document markdown as background context"
        >
          <FileText size={11} />
          <span>Full Document</span>
        </button>
      </div>

      {/* Input Composer */}
      <div className="p-3 border-t border-border bg-bg-primary">
        <div className="relative flex items-end gap-1.5 border border-border rounded-xl bg-bg-sidebar focus-within:border-accent px-2.5 py-1.5 transition-colors">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={
              backend === "ollama"
                ? "Ask AI or give instructions… (Enter to send)"
                : "Give Hermes a task… (Enter to send)"
            }
            rows={1}
            className="w-full bg-transparent text-xs text-text-primary placeholder:text-text-muted outline-none resize-none max-h-40 leading-relaxed"
          />

          {effectiveIsGenerating ? (
            <button
              onClick={handleCancelClick}
              className="p-1.5 rounded-lg bg-red-500 text-white hover:bg-red-600 transition-colors shrink-0 cursor-pointer"
              title="Stop generation"
            >
              <Square size={13} />
            </button>
          ) : (
            <button
              onClick={() => handleSend()}
              disabled={!input.trim()}
              className="p-1.5 rounded-lg bg-accent text-white hover:opacity-90 disabled:opacity-30 transition-opacity shrink-0 cursor-pointer"
              title="Send"
            >
              <Send size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
