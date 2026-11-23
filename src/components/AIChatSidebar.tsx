import { useState, useRef, useEffect, useCallback, useMemo, memo } from "react";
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
  Wand2,
  Workflow,
  List,
  ArrowUpRight,
} from "lucide-react";
import { markdownToHtml } from "../lib/markdown";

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
  focusTrigger?: number;
}

export interface SlashCommand {
  command: string;
  label: string;
  description: string;
  prompt: string;
}

export interface MentionCommand {
  command: string;
  label: string;
  description: string;
}

export interface QuickTransformPill {
  id: string;
  label: string;
  command: string;
  prompt: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

export type QuickActionPill = QuickTransformPill;

export const SLASH_COMMANDS: SlashCommand[] = [
  {
    command: "/mermaid",
    label: "Mermaid Diagram",
    description: "Convert into Mermaid flowchart",
    prompt:
      'Convert the following description into a valid Mermaid flowchart diagram. Use `flowchart TD` for top-down or `flowchart LR` for left-right layouts. Use simple node shapes: rectangles `A[label]`, rounded rectangles `B(label)`, diamonds `C{label}`, and circles `D((label))`. ALWAYS wrap every node label and every edge label in double quotes. Respond with ONLY the mermaid source code inside a ```mermaid fenced code block.',
  },
  {
    command: "/translate",
    label: "Translate",
    description: "Translate between EN & TH",
    prompt:
      "Translate the following text. If it is in Thai, translate it to English. If it is in English (or any other language), translate it to Thai. Keep the meaning and tone the same. Respond with ONLY the translated text.",
  },
  {
    command: "/improve",
    label: "Improve Writing",
    description: "Enhance tone, clarity, and flow",
    prompt:
      "Improve the writing quality, clarity, and flow of the following text while keeping the meaning the same.",
  },
  {
    command: "/fix",
    label: "Fix Grammar",
    description: "Fix grammar, spelling, punctuation",
    prompt:
      "Fix grammar, spelling, and punctuation errors in the following text. Keep the meaning and style identical.",
  },
  {
    command: "/concise",
    label: "Make Concise",
    description: "Remove redundancy and tighten",
    prompt:
      "Make the following text concise and to the point. Remove redundancy.",
  },
  {
    command: "/expand",
    label: "Expand",
    description: "Elaborate and add detail",
    prompt:
      "Expand and elaborate on the following text, adding more detail and depth while keeping the same meaning.",
  },
  {
    command: "/organize",
    label: "Organize",
    description: "Structure into headings & lists",
    prompt:
      "Organize and restructure the following ideas into a clear, logical, and concise format. Use headings, bullet points, and proper structure where appropriate. Respond with ONLY the reorganized text in markdown format.",
  },
  {
    command: "/summarize",
    label: "Summarize",
    description: "Create structured summary",
    prompt:
      "Provide a clear, structured summary with key takeaways from the following text.",
  },
];

export const MENTION_COMMANDS: MentionCommand[] = [
  {
    command: "@selection",
    label: "Editor Selection",
    description: "Attach highlighted text as context",
  },
  {
    command: "@document",
    label: "Active Document",
    description: "Attach full document markdown as context",
  },
  {
    command: "@hermes",
    label: "Hermes Agent",
    description: "Switch active backend to Hermes Agent",
  },
  {
    command: "@ollama",
    label: "Ollama Model",
    description: "Switch active backend to local Ollama",
  },
];

export const QUICK_TRANSFORM_PILLS: QuickTransformPill[] = [
  {
    id: "improve",
    label: "Improve",
    command: "/improve",
    prompt: SLASH_COMMANDS.find((c) => c.command === "/improve")!.prompt,
    icon: Sparkles,
  },
  {
    id: "fix",
    label: "Fix Grammar",
    command: "/fix",
    prompt: SLASH_COMMANDS.find((c) => c.command === "/fix")!.prompt,
    icon: Wand2,
  },
  {
    id: "mermaid",
    label: "Mermaid",
    command: "/mermaid",
    prompt: SLASH_COMMANDS.find((c) => c.command === "/mermaid")!.prompt,
    icon: Workflow,
  },
  {
    id: "translate",
    label: "Translate",
    command: "/translate",
    prompt: SLASH_COMMANDS.find((c) => c.command === "/translate")!.prompt,
    icon: Globe,
  },
  {
    id: "organize",
    label: "Organize",
    command: "/organize",
    prompt: SLASH_COMMANDS.find((c) => c.command === "/organize")!.prompt,
    icon: List,
  },
  {
    id: "summarize",
    label: "Summarize",
    command: "/summarize",
    prompt: SLASH_COMMANDS.find((c) => c.command === "/summarize")!.prompt,
    icon: FileText,
  },
];

export const QUICK_ACTION_PILLS = QUICK_TRANSFORM_PILLS;

const CHAT_STORAGE_KEY = "capyedit_ai_chat_history_v1";

const QUICK_PROMPTS = [
  "Summarize this document",
  "Improve tone & fix grammar",
  "Continue writing next section",
  "Generate action items & tasks",
];

const getCommandIcon = (command: string) => {
  switch (command) {
    case "/mermaid":
      return Workflow;
    case "/translate":
      return Globe;
    case "/improve":
      return Sparkles;
    case "/fix":
      return Wand2;
    case "/concise":
      return Sparkles;
    case "/expand":
      return FileText;
    case "/organize":
      return List;
    case "/summarize":
      return FileText;
    case "@selection":
      return Paperclip;
    case "@document":
      return FileText;
    case "@hermes":
      return Bot;
    case "@ollama":
      return Sparkles;
    default:
      return Sparkles;
  }
};

interface TriggerInfo {
  trigger: "/" | "@";
  query: string;
  triggerIndex: number;
}

function getTriggerInfo(text: string, cursor: number | null): TriggerInfo | null {
  const activeCursor = cursor !== null && cursor !== undefined ? cursor : text.length;
  const textBeforeCursor = text.slice(0, activeCursor);
  const match = textBeforeCursor.match(/(?:^|\s)([/@])([^\s]*)$/);
  if (!match) return null;

  const trigger = match[1] as "/" | "@";
  const query = match[2];
  const matchStart = match.index ?? 0;
  const isLeadingSpace = /\s/.test(textBeforeCursor[matchStart]);
  const triggerIndex = isLeadingSpace ? matchStart + 1 : matchStart;

  return { trigger, query, triggerIndex };
}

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
  focusTrigger,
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

  // Autocomplete popover state
  const [cursorPos, setCursorPos] = useState<number | null>(null);
  const [isAutocompleteDismissed, setIsAutocompleteDismissed] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const highlightedItemRef = useRef<HTMLButtonElement>(null);

  const effectiveIsGenerating = isGenerating || isLocalGenerating;
  const activeStatus = backend === "ollama" ? ollamaStatus : hermesStatus;
  const activeError = backend === "ollama" ? ollamaError : hermesError;

  // Focus textarea when opened or when focusTrigger changes
  useEffect(() => {
    const focusTimer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
    return () => clearTimeout(focusTimer);
  }, [focusTrigger]);

  // Smoothly auto-resize composer textarea up to 120px height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(el.scrollHeight, 120);
    if (nextHeight > 0) {
      el.style.height = `${nextHeight}px`;
    }
    el.style.overflowY = el.scrollHeight > 120 ? "auto" : "hidden";
  }, [input]);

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

  // Close autocomplete on click outside composer
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) {
        setIsAutocompleteDismissed(true);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Adjust textarea height dynamically & track cursor for autocomplete
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    setCursorPos(e.target.selectionStart);
    setIsAutocompleteDismissed(false);
    setHighlightedIndex(0);

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  };

  const handleSelectionChange = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    setCursorPos(e.currentTarget.selectionStart);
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
    async (customPrompt?: string, forceIncludeSelection = false) => {
      const textToSend = (customPrompt ?? input).trim();
      if (!textToSend || effectiveIsGenerating) return;

      let fullPrompt = textToSend;
      if ((includeSelection || forceIncludeSelection) && selectedText.trim()) {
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

  const handleQuickPillClick = useCallback(
    (pill: QuickTransformPill) => {
      if (effectiveIsGenerating) return;
      if (selectedText && selectedText.trim()) {
        handleSend(pill.prompt, true);
      } else {
        setInput(pill.prompt);
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.style.height = "auto";
          textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
        }
      }
    },
    [effectiveIsGenerating, selectedText, handleSend],
  );

  const currentCursor =
    cursorPos !== null ? cursorPos : (textareaRef.current ? textareaRef.current.selectionStart : input.length);
  const triggerInfo = getTriggerInfo(input, currentCursor);

  const filteredItems: (SlashCommand | MentionCommand)[] = useMemo(() => {
    if (!triggerInfo) return [];
    const q = triggerInfo.query.toLowerCase().trim();

    if (triggerInfo.trigger === "/") {
      if (!q) return SLASH_COMMANDS;
      return SLASH_COMMANDS.filter((cmd) => {
        const id = cmd.command.replace(/^\//, "").toLowerCase();
        const command = cmd.command.toLowerCase();
        const label = cmd.label.toLowerCase();
        const desc = cmd.description.toLowerCase();
        return id.includes(q) || command.includes(q) || label.includes(q) || desc.includes(q);
      });
    } else {
      if (!q) return MENTION_COMMANDS;
      return MENTION_COMMANDS.filter((cmd) => {
        const id = cmd.command.replace(/^@/, "").toLowerCase();
        const command = cmd.command.toLowerCase();
        const label = cmd.label.toLowerCase();
        const desc = cmd.description.toLowerCase();
        return id.includes(q) || command.includes(q) || label.includes(q) || desc.includes(q);
      });
    }
  }, [triggerInfo]);

  const isPopoverOpen = Boolean(
    triggerInfo && !isAutocompleteDismissed && filteredItems.length > 0
  );

  const safeHighlightedIndex =
    filteredItems.length > 0 ? Math.min(Math.max(0, highlightedIndex), filteredItems.length - 1) : 0;

  useEffect(() => {
    setHighlightedIndex(0);
  }, [triggerInfo?.trigger, triggerInfo?.query]);

  useEffect(() => {
    if (highlightedItemRef.current) {
      highlightedItemRef.current.scrollIntoView?.({ block: "nearest" });
    }
  }, [safeHighlightedIndex]);

  const handleSelectAutocomplete = useCallback(
    (item: SlashCommand | MentionCommand) => {
      if (!triggerInfo) return;
      const { trigger, query, triggerIndex } = triggerInfo;
      setIsAutocompleteDismissed(true);

      if (trigger === "/") {
        const slashCmd = item as SlashCommand;
        if (selectedText && selectedText.trim()) {
          setInput("");
          if (textareaRef.current) textareaRef.current.style.height = "auto";
          handleSend(slashCmd.prompt, true);
        } else {
          const before = input.slice(0, triggerIndex);
          const after = input.slice(triggerIndex + 1 + query.length);
          const newInput = before + slashCmd.prompt + after;
          setInput(newInput);
          if (textareaRef.current) {
            textareaRef.current.focus();
            textareaRef.current.style.height = "auto";
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
          }
        }
      } else {
        const mentionCmd = item as MentionCommand;
        if (mentionCmd.command === "@selection") {
          setIncludeSelection(true);
        } else if (mentionCmd.command === "@document") {
          setIncludeDoc(true);
        } else if (mentionCmd.command === "@hermes") {
          onSelectBackend("hermes");
        } else if (mentionCmd.command === "@ollama") {
          onSelectBackend("ollama");
        }

        const before = input.slice(0, triggerIndex);
        let after = input.slice(triggerIndex + 1 + query.length);
        if (before.endsWith(" ") && after.startsWith(" ")) {
          after = after.slice(1);
        } else if (!before && after.startsWith(" ")) {
          after = after.slice(1);
        }
        const newInput = before + after;
        setInput(newInput);
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.style.height = "auto";
          textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
        }
      }
    },
    [
      triggerInfo,
      selectedText,
      input,
      handleSend,
      setIncludeSelection,
      setIncludeDoc,
      onSelectBackend,
    ],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (isPopoverOpen && filteredItems.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % filteredItems.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const itemToSelect = filteredItems[safeHighlightedIndex] ?? filteredItems[0];
        if (itemToSelect) {
          handleSelectAutocomplete(itemToSelect);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setIsAutocompleteDismissed(true);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full bg-transparent select-none">
      {/* Compact Two-Row Dia Header */}
      <div className="px-3 pt-2.5 pb-2 border-b border-border/60 flex flex-col gap-2 shrink-0">
        {/* Row 1: Sliding segmented backend switcher + action buttons */}
        <div className="flex items-center justify-between gap-2">
          <div className="relative grid grid-cols-2 p-0.5 rounded-full bg-surface-subtle/90 border border-border/80 shrink-0">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-surface shadow-xs transition-transform duration-200 ease-[var(--ease-spring)] ${
                backend === "hermes" ? "translate-x-full" : "translate-x-0"
              }`}
            />
            <button
              type="button"
              onClick={() => onSelectBackend("ollama")}
              className={`relative z-10 flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                backend === "ollama"
                  ? "text-text-primary"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              <Sparkles size={12} className={backend === "ollama" ? "text-accent" : ""} />
              <span>Ollama</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectBackend("hermes")}
              className={`relative z-10 flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                backend === "hermes"
                  ? "text-text-primary"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              <Bot size={12} className={backend === "hermes" ? "text-accent" : ""} />
              <span>Hermes</span>
            </button>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={handleClearHistory}
              className="p-1.5 rounded-full text-text-muted hover:bg-hover-bg hover:text-text-primary transition-all active:scale-95 cursor-pointer"
              title="New chat / Clear conversation"
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-1.5 rounded-full text-text-muted hover:bg-hover-bg hover:text-text-primary transition-all active:scale-95 cursor-pointer"
              title="AI Settings"
            >
              <Settings size={14} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-text-muted hover:bg-hover-bg hover:text-text-primary transition-all active:scale-95 cursor-pointer"
              title="Close sidebar"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Row 2: Status dot + flexible model selector + Web toggle pill */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span
              className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                activeStatus === "connected"
                  ? "bg-emerald-500 shadow-[0_0_0_2px_rgba(16,185,129,0.18)]"
                  : activeStatus === "connecting"
                    ? "bg-amber-500 animate-pulse"
                    : activeStatus === "error"
                      ? "bg-rose-500 shadow-[0_0_0_2px_rgba(244,63,94,0.18)]"
                      : "bg-slate-400"
              }`}
              title={`Status: ${activeStatus}`}
            />
            <select
              value={backend === "ollama" ? ollamaModel : hermesModel}
              onChange={(e) =>
                backend === "ollama"
                  ? onSelectOllamaModel(e.target.value)
                  : onSelectHermesModel(e.target.value)
              }
              className="flex-1 min-w-0 w-full h-7 px-2.5 rounded-full border border-border/80 bg-surface/80 hover:bg-surface text-[11px] leading-none font-medium text-text-primary outline-none focus:border-accent transition-colors truncate cursor-pointer"
            >
              {(backend === "ollama" ? ollamaModels : hermesModels).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {backend === "ollama" && (
            <button
              type="button"
              onClick={onToggleWebSearch}
              className={`shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] leading-none font-medium border transition-all active:scale-95 cursor-pointer ${
                webSearchEnabled
                  ? "text-accent bg-accent-soft border-accent/30 shadow-2xs"
                  : "text-text-muted bg-surface/60 border-border/80 hover:bg-hover-bg hover:text-text-primary"
              }`}
              title={`Web search: ${webSearchEnabled ? "Enabled" : "Disabled"}`}
            >
              <Globe size={12} />
              <span>Web</span>
            </button>
          )}
        </div>
      </div>

      {/* Messages Thread */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.length === 0 && !effectiveIsGenerating && (
          <div
            key={backend}
            className="py-5 px-1.5 flex flex-col items-center text-center animate-profile-switch"
          >
            <div
              className="w-12 h-12 rounded-[18px] text-accent flex items-center justify-center mb-3 border border-accent/20 animate-dia-orb"
              style={{
                background: "color-mix(in srgb, var(--accent) 14%, var(--surface))",
                boxShadow: "0 8px 24px color-mix(in srgb, var(--accent) 18%, transparent)",
              }}
            >
              {backend === "ollama" ? <Sparkles size={21} /> : <Bot size={21} />}
            </div>
            <h3 className="text-sm font-semibold text-text-primary tracking-[-0.01em]">
              {backend === "ollama" ? "Ollama Assistant" : "Hermes Agent"}
            </h3>
            <p className="text-xs text-text-muted mt-1 max-w-[224px] leading-relaxed">
              Ask questions, generate ideas, or request edits without interrupting your writing.
            </p>

            <div className="w-full mt-5 space-y-2">
              {QUICK_PROMPTS.map((qp, idx) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => handleSend(qp)}
                  style={{ animationDelay: `${idx * 40}ms` }}
                  className="group w-full flex items-center justify-between gap-2 text-left px-3 py-2.5 rounded-[14px] border border-border/80 bg-surface/85 hover:bg-surface hover:border-accent/40 hover:text-accent hover:-translate-y-px active:scale-[0.985] shadow-2xs transition-all text-xs text-text-secondary cursor-pointer animate-chat-msg-in"
                >
                  <span className="truncate">{qp}</span>
                  <ArrowUpRight
                    size={13}
                    className="shrink-0 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, index) => (
          <div
            key={msg.id}
            className={`flex flex-col animate-chat-msg-in ${
              msg.role === "user" ? "items-end" : "items-start"
            }`}
          >
            {msg.role === "user" ? (
              <div className="rounded-[15px] rounded-br-[5px] px-3 py-2 text-[12.5px] leading-[1.55] max-w-[92%] break-words whitespace-pre-wrap select-text bg-accent text-white shadow-xs">
                {msg.content}
              </div>
            ) : (
              <div
                className="rounded-[15px] rounded-bl-[5px] px-3 py-2 text-[12.5px] leading-[1.55] max-w-[92%] break-words select-text bg-surface/95 border border-border/80 text-text-primary shadow-xs chat-markdown"
                dangerouslySetInnerHTML={{ __html: markdownToHtml(msg.content) }}
              />
            )}

            {msg.role === "assistant" && (
              <div className="flex items-center gap-1 mt-1.5 text-[11px] text-text-muted">
                <button
                  type="button"
                  onClick={() => onInsertAtCursor(msg.content)}
                  className="px-1.5 py-0.5 rounded-lg hover:bg-hover-bg text-text-muted hover:text-text-primary flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                  title="Insert at cursor"
                >
                  <ArrowDownToLine size={12} />
                  <span>Insert</span>
                </button>
                {selectedText && (
                  <button
                    type="button"
                    onClick={() => onReplaceSelection(msg.content)}
                    className="px-1.5 py-0.5 rounded-lg hover:bg-hover-bg text-text-muted hover:text-text-primary flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                    title="Replace selection"
                  >
                    <Check size={12} />
                    <span>Replace</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(msg.id, msg.content)}
                  className="p-1 rounded-lg hover:bg-hover-bg text-text-muted hover:text-text-primary transition-all active:scale-95 cursor-pointer"
                  title="Copy to clipboard"
                >
                  {copiedId === msg.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() => handleRetry(index)}
                  className="p-1 rounded-lg hover:bg-hover-bg text-text-muted hover:text-text-primary transition-all active:scale-95 cursor-pointer"
                  title="Retry"
                >
                  <RotateCcw size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteMessage(msg.id)}
                  className="btn-danger-icon p-1 cursor-pointer"
                  title="Delete message"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}
          </div>
        ))}

        {effectiveIsGenerating && !streamingContent && (
          <div
            data-testid="ai-thinking-indicator"
            aria-label="Assistant is thinking"
            className="flex items-start animate-chat-msg-in"
          >
            <div className="rounded-[15px] rounded-bl-[5px] px-3 py-2.5 bg-surface/95 border border-border/80 shadow-xs flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-dia-dot" />
              <span
                className="w-1.5 h-1.5 rounded-full bg-accent animate-dia-dot"
                style={{ animationDelay: "140ms" }}
              />
              <span
                className="w-1.5 h-1.5 rounded-full bg-accent animate-dia-dot"
                style={{ animationDelay: "280ms" }}
              />
            </div>
          </div>
        )}

        {streamingContent && (
          <div className="flex flex-col items-start animate-chat-msg-in">
            <div
              className="rounded-[15px] rounded-bl-[5px] px-3 py-2 text-[12.5px] leading-[1.55] max-w-[92%] bg-surface/95 border border-border/80 text-text-primary shadow-xs chat-markdown"
              dangerouslySetInnerHTML={{ __html: markdownToHtml(streamingContent) }}
            />
          </div>
        )}

        {activeError && (
          <div className="p-2.5 rounded-xl bg-danger-soft border border-danger-border text-danger text-[12px] leading-snug animate-chat-msg-in">
            {activeError}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Unified Bottom Dock: Context Chips + Quick Actions + Composer */}
      <div
        ref={composerRef}
        className="px-3 pt-2 pb-2.5 border-t border-border/60 space-y-2 shrink-0"
      >
        {/* Context attachment chips */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {selectedText.trim() && (
            <button
              type="button"
              onClick={() => setIncludeSelection((v) => !v)}
              className={`inline-flex items-center gap-1 h-6 px-2 rounded-full text-[11px] leading-none transition-all active:scale-95 border cursor-pointer ${
                includeSelection
                  ? "bg-accent/10 border-accent/30 text-accent font-medium"
                  : "border-border/80 bg-surface/60 text-text-muted hover:bg-hover-bg"
              }`}
              title="Attach highlighted editor text"
            >
              <Paperclip size={11} />
              <span className="truncate max-w-[140px]">Selection ({selectedText.length} chars)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIncludeDoc((v) => !v)}
            className={`inline-flex items-center gap-1 h-6 px-2 rounded-full text-[11px] leading-none transition-all active:scale-95 border cursor-pointer ${
              includeDoc
                ? "bg-accent/10 border-accent/30 text-accent font-medium"
                : "border-border/80 bg-surface/60 text-text-muted hover:bg-hover-bg"
            }`}
            title="Attach entire document markdown as background context"
          >
            <FileText size={11} />
            <span>Full Document</span>
          </button>
        </div>

        {/* Quick Action Transform Pills */}
        <div
          data-testid="quick-transform-pills"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-5 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)]"
        >
          {QUICK_TRANSFORM_PILLS.map((pill) => {
            const Icon = pill.icon;
            return (
              <button
                key={pill.id}
                type="button"
                data-testid={`quick-pill-${pill.id}`}
                onClick={() => handleQuickPillClick(pill)}
                disabled={effectiveIsGenerating}
                title={pill.prompt}
                className="inline-flex items-center gap-1 h-[26px] px-2.5 rounded-full border border-border/75 bg-surface/80 hover:bg-surface hover:border-accent/40 text-text-secondary hover:text-accent hover:-translate-y-px active:scale-95 text-[11px] leading-none font-medium whitespace-nowrap transition-all cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
              >
                <Icon size={11} className="shrink-0 opacity-80" />
                <span>{pill.label}</span>
              </button>
            );
          })}
        </div>

        {/* Composer + Popover wrapper */}
        <div className="relative">
          {isPopoverOpen && (
            <div
              ref={popoverRef}
              data-testid="autocomplete-popover"
              role="listbox"
              className="animate-pop-enter origin-bottom absolute bottom-full left-0 right-0 mb-1.5 max-h-60 overflow-y-auto glass-pop rounded-2xl z-30 py-1.5 px-1"
            >
              <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-text-muted uppercase border-b border-border mb-1">
                {triggerInfo?.trigger === "/" ? "Slash Commands" : "Mentions & Context"}
              </div>
              {filteredItems.map((item, index) => {
                const isHighlighted = index === safeHighlightedIndex;
                const Icon = getCommandIcon(item.command);
                const itemKey = item.command.replace(/^[/@]/, "");
                return (
                  <button
                    key={item.command}
                    ref={isHighlighted ? highlightedItemRef : undefined}
                    data-testid={`autocomplete-item-${itemKey}`}
                    role="option"
                    aria-selected={isHighlighted}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectAutocomplete(item)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer rounded-xl mx-auto ${
                      isHighlighted
                        ? "bg-accent-soft text-accent font-medium"
                        : "text-text-primary hover:bg-hover-bg"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`p-1 rounded-md shrink-0 ${
                          isHighlighted ? "bg-accent-soft text-accent" : "bg-hover-bg text-text-muted"
                        }`}
                      >
                        <Icon size={12} />
                      </span>
                      <span className="font-semibold text-xs shrink-0">{item.command}</span>
                      <span className="text-[11px] text-text-muted truncate">{item.label}</span>
                    </div>
                    <span className="text-[10px] text-text-muted truncate text-right shrink-0 max-w-[130px]">
                      {item.description}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-end gap-2 rounded-[16px] border border-border/90 bg-surface/95 shadow-xs focus-within:border-accent/65 focus-within:ring-[3px] focus-within:ring-accent/12 pl-3 pr-1.5 py-1.5 transition-all">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onClick={handleSelectionChange}
              onKeyUp={handleSelectionChange}
              onSelect={handleSelectionChange}
              placeholder={
                backend === "ollama"
                  ? "Ask AI or give instructions…"
                  : "Give Hermes a task…"
              }
              rows={1}
              className="flex-1 min-w-0 bg-transparent text-[13px] leading-[20px] py-[4px] min-h-[28px] max-h-[120px] text-text-primary placeholder:text-text-muted/80 outline-none resize-none overflow-y-hidden"
            />

            {effectiveIsGenerating ? (
              <button
                type="button"
                onClick={handleCancelClick}
                className="w-7 h-7 rounded-full flex items-center justify-center bg-danger text-white hover:brightness-105 hover:scale-105 active:scale-95 transition-all shrink-0 cursor-pointer"
                title="Stop generation"
              >
                <Square size={11} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={!input.trim()}
                className="w-7 h-7 rounded-full flex items-center justify-center bg-accent text-white hover:opacity-90 hover:scale-105 active:scale-95 disabled:opacity-30 disabled:hover:scale-100 transition-all shrink-0 cursor-pointer"
                title="Send"
              >
                <Send size={12} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
