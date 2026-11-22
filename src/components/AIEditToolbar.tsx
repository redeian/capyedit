import { useState, useEffect, useRef, useCallback, memo } from "react";
import { AnimatedPresence } from "./AnimatedPresence";
import {
  Sparkles,
  Loader2,
  X,
  Wand2,
  Globe,
  Bold,
  Italic,
  Strikethrough,
  Code,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Braces,
  Type,
  Heading1,
  Heading2,
  Heading3,
  ChevronDown,
  RefreshCw,
  Workflow,
  Link2,
  Copy,
  Check,
  AlertCircle,
  PanelRightOpen,
} from "lucide-react";
import type { Editor } from "@tiptap/react";
import { LinkMenu } from "./LinkMenu";
import { markdownToHtml } from "../lib/markdown";

interface AIEditToolbarProps {
  editor: Editor | null;
  isVisible: boolean;
  expanded: boolean;
  onSetExpanded: (expanded: boolean) => void;
  selectedText: string;
  model: string;
  models: string[];
  onSelectModel: (model: string) => void;
  isGenerating: boolean;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
  onWebSearch: (query: string) => Promise<string>;
  onGenerate: (params: { prompt: string; system?: string; onToken?: (token: string) => void }) => Promise<string>;
  onReplaceSelection: (newText: string) => void;
  onInsertAtCursor: (newText: string) => void;
  onCancel: () => void;
  onClose: () => void;
  onOpenSidebar?: () => void;
  isZenMode?: boolean;
}

interface QuickAction {
  label: string;
  prompt: string;
  mode?: "text" | "mermaid";
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: "Improve", prompt: "Improve the writing quality, clarity, and flow of the following text. Keep the meaning the same." },
  { label: "Fix grammar", prompt: "Fix grammar, spelling, and punctuation errors in the following text. Keep the meaning and style the same." },
  { label: "Make concise", prompt: "Make the following text more concise and to the point. Remove redundancy." },
  { label: "Expand", prompt: "Expand and elaborate on the following text, adding more detail and depth while keeping the same meaning." },
  { label: "Simplify", prompt: "Simplify the following text to make it easier to understand for a general audience." },
  {
    label: "Mermaid",
    mode: "mermaid",
    prompt:
      "Convert the following description into a valid Mermaid flowchart diagram. " +
      "Use `flowchart TD` for top-down or `flowchart LR` for left-right layouts. " +
      "Use simple node shapes: rectangles `A[label]`, rounded rectangles `B(label)`, diamonds `C{label}`, and circles `D((label))`. " +
      "ALWAYS wrap every node label and every edge label in double quotes, for example `A[\"Start\"] -->|\"Yes\"| B[\"End\"]`. " +
      "Do not use double quotes, square brackets, or parentheses inside labels. Keep labels short and plain. " +
      "Use `<br/>` for line breaks inside quoted labels. Do not use lowercase `end` as a node id. " +
      "Respond with ONLY the mermaid source code inside a ```mermaid fenced code block. No explanations.",
  },
  { label: "Organize", prompt: "Organize and restructure the following ideas into a clear, logical, and concise format. Use headings, bullet points, and proper structure where appropriate. Keep all key ideas but remove redundancy and improve clarity. Respond with ONLY the reorganized text in markdown format." },
  { label: "Translate", prompt: "Translate the following text. If it is in Thai, translate it to English. If it is in English (or any other language), translate it to Thai. Keep the meaning and tone the same. Respond with ONLY the translated text." },
];

// Shared utility: strip markdown code fences from AI response
function stripCodeFences(text: string): string {
  return text.trim().replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();
}

// Formatting button — extracted to module scope to prevent re-creation on every render
const FormatButton = memo(function FormatButton({
  onClick,
  isActive,
  title,
  children,
  isZenMode,
}: {
  onClick: () => void;
  isActive: boolean;
  title: string;
  children: React.ReactNode;
  isZenMode?: boolean;
}) {
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        onClick();
      }}
      onMouseDown={(e) => e.preventDefault()}
      title={title}
      className={
        isZenMode
          ? `zen-edit-btn active:scale-[0.97] ${isActive ? "active" : ""}`
          : `flex items-center justify-center w-7 h-7 rounded-md transition-colors active:scale-[0.97] ${
              isActive
                ? "bg-accent-soft text-accent"
                : "text-text-muted hover:bg-hover-bg hover:text-text-primary"
            }`
      }
    >
      {children}
    </button>
  );
});

export const AIEditToolbar = memo(function AIEditToolbar({
  editor,
  isVisible,
  expanded,
  onSetExpanded,
  selectedText,
  model,
  models,
  onSelectModel,
  isGenerating,
  webSearchEnabled,
  onToggleWebSearch,
  onWebSearch,
  onGenerate,
  onReplaceSelection,
  onInsertAtCursor,
  onCancel,
  onClose,
  onOpenSidebar,
  isZenMode,
}: AIEditToolbarProps) {
  const [instruction, setInstruction] = useState("");
  const [iconPos, setIconPos] = useState<{ top: number; left: number } | null>(null);
  const [dialogPos, setDialogPos] = useState<{ top: number; left: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [dialogHeight, setDialogHeight] = useState(300);
  const [searchingWeb, setSearchingWeb] = useState(false);
  const [headingMenuOpen, setHeadingMenuOpen] = useState(false);
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<{ prompt: string; system?: string } | null>(null);
  const [resultMode, setResultMode] = useState<"text" | "mermaid">("text");
  const [copied, setCopied] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const collapsedToolbarRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [proximityOpacity, setProximityOpacity] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingMenuRef = useRef<HTMLDivElement>(null);
  const linkMenuRef = useRef<HTMLDivElement>(null);

  const scrollContainerRef = useRef<HTMLElement | null>(null);

  const hasSelection = selectedText.trim().length > 0;

  // Toolbar dimensions for position calculation
  const TOOLBAR_WIDTH = 360; // approximate collapsed toolbar width

  // ── Position calculation ──
  // coordsAtPos() returns viewport-relative coordinates.
  // Since we render with position:fixed, we use them directly.

  const updatePosition = useCallback(() => {
    if (!editor) {
      setIconPos(null);
      setDialogPos(null);
      return;
    }

    const { from, to } = editor.state.selection;
    const view = editor.view;

    // ── Toolbar position (only when there's a selection and not expanded) ──
    if (!isVisible || from === to) {
      setIconPos(null);
    } else {
      const startCoords = view.coordsAtPos(from);
      const endCoords = view.coordsAtPos(to);

      const toolbarHeight = 36;
      const margin = 6;
      const centerX = (startCoords.left + endCoords.left) / 2;

      // Clamp to viewport
      const clampLeft = (left: number) => Math.max(4, Math.min(left, window.innerWidth - TOOLBAR_WIDTH - 4));
      const clampTop = (top: number) => Math.max(2, Math.min(top, window.innerHeight - toolbarHeight - 2));

      const aboveTop = startCoords.top - toolbarHeight - margin;
      const belowTop = endCoords.bottom + margin;

      const top = aboveTop >= 2 ? aboveTop : belowTop;
      setIconPos({ top: clampTop(top), left: clampLeft(centerX - TOOLBAR_WIDTH / 2) });
    }

    // ── Dialog position (when expanded) ──
    if (!expanded) {
      setDialogPos(null);
      return;
    }

    const dialogWidth = 600;
    const estHeight = dialogHeight;
    const margin = 8;

    const clampLeft = (left: number) => Math.max(8, Math.min(left, window.innerWidth - dialogWidth - 8));
    const clampTop = (top: number) => Math.max(4, Math.min(top, Math.max(4, window.innerHeight - estHeight - 4)));

    if (from !== to) {
      const startCoords = view.coordsAtPos(from);
      const endCoords = view.coordsAtPos(to);
      const centerX = (startCoords.left + endCoords.left) / 2;

      const aboveTop = startCoords.top - estHeight - margin;
      const belowTop = endCoords.bottom + margin;

      const top = aboveTop >= 4 ? aboveTop : belowTop;
      setDialogPos({ top: clampTop(top), left: clampLeft(centerX - dialogWidth / 2) });
    } else {
      const cursorCoords = view.coordsAtPos(from);
      const aboveTop = cursorCoords.top - estHeight - margin;
      const belowTop = cursorCoords.bottom + margin;

      const top = aboveTop >= 4 ? aboveTop : belowTop;
      setDialogPos({ top: clampTop(top), left: clampLeft(cursorCoords.left - dialogWidth / 2) });
    }
  }, [editor, isVisible, expanded, dialogHeight]);

  useEffect(() => {
    updatePosition();
  }, [updatePosition]);

  // Listen to selection changes AND scroll on the real scroll container
  useEffect(() => {
    if (!editor) return;

    const scrollEl = editor.view.dom.closest(".overflow-y-auto") as HTMLElement | null;
    scrollContainerRef.current = scrollEl;

    const handler = () => updatePosition();
    editor.on("selectionUpdate", handler);
    scrollEl?.addEventListener("scroll", handler, { passive: true });
    window.addEventListener("scroll", handler, { passive: true });
    window.addEventListener("resize", handler, { passive: true });

    return () => {
      editor.off("selectionUpdate", handler);
      scrollEl?.removeEventListener("scroll", handler);
      window.removeEventListener("scroll", handler);
      window.removeEventListener("resize", handler);
    };
  }, [editor, updatePosition]);

  // Track mouse proximity to the collapsed formatting toolbar
  useEffect(() => {
    if (!isVisible || expanded || !iconPos) {
      setProximityOpacity(0);
      setIsHovered(false);
      return;
    }

    const handleMouseMove = (e: MouseEvent) => {
      if (isHovered || headingMenuOpen || linkMenuOpen) {
        setProximityOpacity(1);
        return;
      }

      const el = collapsedToolbarRef.current;
      if (!el) {
        setProximityOpacity(0);
        return;
      }

      const rect = el.getBoundingClientRect();
      // Distance from point (e.clientX, e.clientY) to rect
      const dx = Math.max(rect.left - e.clientX, 0, e.clientX - rect.right);
      const dy = Math.max(rect.top - e.clientY, 0, e.clientY - rect.bottom);
      const dist = Math.sqrt(dx * dx + dy * dy);

      const MAX_DIST = 10;
      const MIN_DIST = 0;

      if (dist <= MIN_DIST) {
        setProximityOpacity(1);
      } else if (dist >= MAX_DIST) {
        setProximityOpacity(0);
      } else {
        // Linear fade between MAX_DIST and MIN_DIST
        const factor = 1 - (dist - MIN_DIST) / (MAX_DIST - MIN_DIST);
        setProximityOpacity(Math.max(0, Math.min(1, factor)));
      }
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, [isVisible, expanded, iconPos, isHovered, headingMenuOpen, linkMenuOpen]);

  // Focus input when dialog expands
  useEffect(() => {
    if (expanded) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [expanded]);

  // Measure actual dialog height after render and update if it changed
  useEffect(() => {
    if (!expanded || !toolbarRef.current) return;
    const measured = toolbarRef.current.offsetHeight;
    if (Math.abs(measured - dialogHeight) > 4) {
      setDialogHeight(measured);
    }
  }, [expanded, streamingText, aiResult, error]);

  // Reset state when dialog closes
  useEffect(() => {
    if (!expanded) {
      setInstruction("");
      setError(null);
      setStreamingText("");
      setAiResult(null);
      setLastPrompt(null);
      setResultMode("text");
    }
  }, [expanded]);

  // Close heading menu on outside click
  useEffect(() => {
    if (!headingMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (headingMenuRef.current && !headingMenuRef.current.contains(e.target as Node)) {
        setHeadingMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [headingMenuOpen]);

  // Close link menu on outside click / Escape
  useEffect(() => {
    if (!linkMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (linkMenuRef.current && !linkMenuRef.current.contains(e.target as Node)) {
        setLinkMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLinkMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [linkMenuOpen]);

  // Cmd+K opens the link menu (when the toolbar is visible)
  useEffect(() => {
    if (!isVisible || expanded) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setLinkMenuOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isVisible, expanded]);

  // Cancel generation
  const handleCancel = useCallback(() => {
    onCancel();
    setStreamingText("");
    setError(null);
    setSearchingWeb(false);
  }, [onCancel]);

  const handleGenerate = useCallback(
    async (customPrompt?: string) => {
      if (!model) {
        setError("No model selected. Open AI settings (✨) to configure.");
        return;
      }

      setError(null);
      setStreamingText("");
      setAiResult(null);

      const userInstruction = (customPrompt || instruction.trim()).trim();

      // ── Web search: fetch context from DuckDuckGo if enabled ──
      let webContext = "";
      if (webSearchEnabled) {
        const searchQuery = hasSelection
          ? userInstruction || selectedText.slice(0, 100)
          : userInstruction;
        if (searchQuery) {
          setSearchingWeb(true);
          try {
            webContext = await onWebSearch(searchQuery);
          } catch {
            // silently ignore search failures
          } finally {
            setSearchingWeb(false);
          }
        }
      }

      // ── Build timestamp so the AI knows the current date/time ──
      const now = new Date();
      const timestamp = now.toLocaleString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      const dateContext = `Current date and time: ${timestamp}`;

      if (hasSelection) {
        // ── Edit mode: revise selected text ──
        if (!userInstruction && !customPrompt) {
          setError("Type an instruction or pick a quick action.");
          return;
        }

        let systemPrompt = `${dateContext}\n\n${userInstruction}\n\nRespond with ONLY the revised text. No explanations, no preamble, no markdown code fences — just the rewritten text.`;
        if (webContext) {
          systemPrompt = `Web search results for context:\n${webContext}\n\n---\n\n${systemPrompt}`;
        }

        try {
          const result = await onGenerate({
            prompt: selectedText,
            system: systemPrompt,
            onToken: (token) => setStreamingText((prev) => prev + token),
          });
          const cleaned = stripCodeFences(result);
          setLastPrompt({ prompt: selectedText, system: systemPrompt });
          setAiResult(cleaned);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to generate. Is Ollama running?");
        }
      } else {
        // ── Generate mode: create new text from instruction ──
        if (!userInstruction) {
          setError("Type what you want the AI to write.");
          return;
        }

        let systemPrompt = `${dateContext}\n\nYou are a helpful writing assistant. Generate text based on the user's instruction. Respond with ONLY the generated text. No explanations, no preamble, no markdown code fences — just the text.`;
        if (webContext) {
          systemPrompt = `Web search results for context:\n${webContext}\n\n---\n\n${systemPrompt}`;
        }

        try {
          const result = await onGenerate({
            prompt: userInstruction,
            system: systemPrompt,
            onToken: (token) => setStreamingText((prev) => prev + token),
          });
          const cleaned = stripCodeFences(result);
          setLastPrompt({ prompt: userInstruction, system: systemPrompt });
          setAiResult(cleaned);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to generate. Is Ollama running?");
        }
      }
    },
    [hasSelection, selectedText, model, instruction, webSearchEnabled, onWebSearch, onGenerate, onSetExpanded, onClose],
  );

  // ── Result action handlers ──
  const insertMermaidBlock = useCallback((source: string) => {
    if (!editor) return;
    const cleaned = stripCodeFences(source);
    const node = editor.schema.nodes.mermaidBlock.create({
      language: "mermaid",
      source: cleaned,
    });
    const { from, to } = editor.state.selection;
    editor.chain().focus().insertContentAt({ from, to }, node).run();
  }, [editor]);

  const handleReplace = useCallback(() => {
    if (!aiResult) return;
    if (resultMode === "mermaid" && editor) {
      insertMermaidBlock(aiResult);
    } else {
      onReplaceSelection(aiResult);
    }
    onSetExpanded(false);
    onClose();
  }, [aiResult, editor, resultMode, insertMermaidBlock, onReplaceSelection, onSetExpanded, onClose]);

  const handleInsert = useCallback(() => {
    if (!aiResult) return;
    if (resultMode === "mermaid" && editor) {
      insertMermaidBlock(aiResult);
    } else {
      onInsertAtCursor(aiResult);
    }
    onSetExpanded(false);
    onClose();
  }, [aiResult, editor, resultMode, insertMermaidBlock, onInsertAtCursor, onSetExpanded, onClose]);

  // Close dialog on Escape and handle post-result shortcuts (Cmd+Enter/Cmd+Shift+Enter)
  useEffect(() => {
    if (!expanded) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onSetExpanded(false);
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.key !== "Enter") return;
      e.preventDefault();
      if (aiResult && !isGenerating) {
        if (!e.shiftKey && hasSelection) {
          handleReplace();
        } else {
          handleInsert();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [expanded, onSetExpanded, aiResult, isGenerating, hasSelection, handleReplace, handleInsert]);

  const handleRegenerate = useCallback(() => {
    if (!lastPrompt) return;
    setAiResult(null);
    setStreamingText("");
    setError(null);
    onGenerate({
      prompt: lastPrompt.prompt,
      system: lastPrompt.system,
      onToken: (token) => setStreamingText((prev) => prev + token),
    })
      .then((result) => {
        const cleaned = stripCodeFences(result);
        setAiResult(cleaned);
        setStreamingText("");
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to generate. Is Ollama running?");
      });
  }, [lastPrompt, onGenerate]);

  // Copy the AI result to the clipboard
  const copyResult = useCallback(async () => {
    if (!aiResult) return;
    try {
      await navigator.clipboard.writeText(aiResult);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard failures
    }
  }, [aiResult]);

  // ── Formatting command helpers ──
  const runCommand = useCallback(
    (command: () => void) => {
      if (!editor) return;
      editor.chain().focus().run();
      command();
    },
    [editor],
  );

  const isHeadingActive = (level: number) => editor?.isActive("heading", { level }) ?? false;

  const activeHeadingLevel = (() => {
    for (const lvl of [1, 2, 3]) {
      if (isHeadingActive(lvl)) return lvl;
    }
    return 0; // 0 = paragraph
  })();

  const toggleHeading = (level: 1 | 2 | 3) => {
    if (!editor) return;
    if (isHeadingActive(level)) {
      editor.chain().focus().setParagraph().run();
    } else {
      editor.chain().focus().toggleHeading({ level }).run();
    }
    setHeadingMenuOpen(false);
  };

  // ── Render: expanded dialog takes priority ──

  if (expanded && dialogPos) {
    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleGenerate();
      } else if (e.key === "Escape") {
        onSetExpanded(false);
      }
    };

    return (
      <AnimatedPresence open={expanded && !!dialogPos} origin="top center">
        <div
          ref={toolbarRef}
          className={`fixed z-50 rounded-2xl w-[600px] max-w-[calc(100vw-24px)] flex flex-col overflow-hidden ${
            isZenMode
              ? "zen-edit-dialog border border-amber-200/35 shadow-2xl"
              : "glass-pop"
          }`}
          style={{
            top: dialogPos.top,
            left: dialogPos.left,
            maxHeight: Math.min(window.innerHeight * 0.92 - 8, window.innerHeight - dialogPos.top - 8),
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {/* Header */}
          <div
            className={`shrink-0 px-4 py-3 border-b flex items-center justify-between gap-3 ${
              isZenMode
                ? "border-amber-200/20 bg-black/40"
                : "border-border bg-surface-subtle/50"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  isZenMode
                    ? "bg-amber-200/15 text-[#dfcfb0]"
                    : "bg-accent-soft text-accent"
                }`}
              >
                <Wand2 size={16} />
              </div>
              <div className="min-w-0">
                <div
                  className={`text-sm font-semibold leading-tight truncate ${
                    isZenMode ? "text-[#fff8e7]" : "text-text-primary"
                  }`}
                >
                  {hasSelection ? "AI Edit" : "AI Generate"}
                </div>
                <div
                  className={`text-[10px] leading-tight truncate ${
                    isZenMode ? "text-[#dfcfb0]/70" : "text-text-muted"
                  }`}
                >
                  {hasSelection ? "Revise the selected text" : "Write new text at the cursor"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {models.length > 0 ? (
                <div className="relative" onMouseDown={(e) => e.preventDefault()}>
                  <select
                    value={model}
                    onChange={(e) => onSelectModel(e.target.value)}
                    className="text-[11px] text-text-primary bg-surface-subtle px-2 py-1 rounded-lg border border-border outline-none cursor-pointer hover:bg-hover-bg transition-colors appearance-none pr-6 max-w-[160px] truncate"
                    title="Change model"
                  >
                    {models.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
                </div>
              ) : model ? (
                <span className="text-[11px] text-text-muted bg-surface-subtle px-2 py-1 rounded-lg border border-border">
                  {model}
                </span>
              ) : null}

              <button
                onClick={onToggleWebSearch}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors border ${
                  webSearchEnabled
                    ? "bg-accent-soft text-accent border-accent/30"
                    : "bg-hover-bg text-text-muted border-border hover:bg-active-bg"
                }`}
                title={webSearchEnabled ? "Web search is ON — click to disable" : "Web search is OFF — click to enable"}
                onMouseDown={(e) => e.preventDefault()}
              >
                <Globe size={12} />
                <span>Web</span>
              </button>

              {onOpenSidebar && (
                <button
                  onClick={() => {
                    onSetExpanded(false);
                    onOpenSidebar();
                  }}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors border bg-hover-bg text-text-muted border-border hover:bg-active-bg hover:text-text-primary"
                  title="Ask AI in Sidebar"
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <PanelRightOpen size={12} />
                  <span>Sidebar</span>
                </button>
              )}

              <button
                onClick={() => onSetExpanded(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-text-muted hover:bg-hover-bg hover:text-text-primary transition-colors active:scale-[0.97]"
                title="Close (Esc)"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto min-h-0 px-4 py-3 space-y-3">
            {/* Quick actions — only in edit mode (has selection) */}
            {hasSelection && (
              <div>
                <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1.5">
                  Quick actions
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ACTIONS.slice(0, 7).map((action) => (
                    <button
                      key={action.label}
                      onClick={() => {
                        setResultMode(action.mode || "text");
                        handleGenerate(action.prompt);
                      }}
                      disabled={isGenerating}
                      className="text-[11px] px-2.5 py-1.5 rounded-lg bg-hover-bg hover:bg-accent-soft hover:text-accent text-text-secondary transition-colors active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {action.label}
                    </button>
                  ))}
                  <div className="w-px h-4 bg-border mx-0.5 self-center" />
                  {QUICK_ACTIONS.slice(7).map((action) => (
                    <button
                      key={action.label}
                      onClick={() => {
                        setResultMode(action.mode || "text");
                        handleGenerate(action.prompt);
                      }}
                      disabled={isGenerating}
                      className="text-[11px] px-2.5 py-1.5 rounded-lg bg-accent-soft hover:bg-accent/20 text-accent border border-accent/20 transition-colors active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Web search status */}
            {searchingWeb && (
              <div className="flex items-center gap-2 text-xs text-text-muted bg-surface-subtle rounded-lg px-3 py-2">
                <Loader2 size={13} className="animate-spin text-accent" />
                <span>Searching the web for context…</span>
              </div>
            )}

            {/* Instruction input */}
            <div>
              <label className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1.5 block">
                {hasSelection ? "Instruction" : "What should the AI write?"}
              </label>
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    hasSelection
                      ? "e.g. translate to Spanish, make it more formal…"
                      : "e.g. a paragraph about cats…"
                  }
                  disabled={isGenerating}
                  className="flex-1 px-3 py-2 rounded-lg border border-border bg-surface-subtle text-sm text-text-primary outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-50 transition-shadow"
                />
                <button
                  onClick={() => {
                    if (isGenerating) {
                      handleCancel();
                    } else {
                      setResultMode("text");
                      handleGenerate();
                    }
                  }}
                  className={`px-4 py-2 rounded-lg text-white text-sm font-medium transition-opacity flex items-center gap-1.5 shrink-0 active:scale-[0.97] ${
                    isGenerating ? "bg-red-500 hover:bg-red-600" : "bg-accent hover:opacity-90"
                  }`}
                >
                  {isGenerating ? (
                    <><Loader2 size={14} className="animate-spin" /><span>Stop</span></>
                  ) : (
                    <><Sparkles size={14} /><span>Run</span></>
                  )}
                </button>
              </div>
            </div>

            {/* Streaming / Result */}
            {(streamingText || aiResult) && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                    {aiResult ? "Result" : "Generating…"}
                  </div>
                  <div className="flex items-center gap-2">
                    {aiResult && (
                      <>
                        <span className="text-[10px] text-text-muted tabular-nums">
                          {aiResult.length.toLocaleString()} chars
                        </span>
                        <button
                          onClick={copyResult}
                          onMouseDown={(e) => e.preventDefault()}
                          className="flex items-center gap-1 text-[11px] font-medium text-text-muted hover:text-text-primary transition-colors"
                        >
                          {copied ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
                          <span>{copied ? "Copied" : "Copy"}</span>
                        </button>
                      </>
                    )}
                    {isGenerating && (
                      <button
                        onClick={handleCancel}
                        className="text-[11px] text-red-500 hover:text-red-600 font-medium transition-colors"
                      >
                        Stop
                      </button>
                    )}
                  </div>
                </div>
                <div
                  className="text-sm text-text-primary bg-surface-subtle border border-border rounded-xl p-3 max-h-[40vh] overflow-y-auto select-text leading-relaxed chat-markdown"
                  dangerouslySetInnerHTML={{ __html: markdownToHtml(aiResult || streamingText) }}
                />
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/25 px-3 py-2">
                <AlertCircle size={14} className="shrink-0 mt-0.5 text-red-500" />
                <span className="text-xs text-red-500">{error}</span>
              </div>
            )}

            {/* Context preview */}
            {!streamingText && !error && (
              <div>
                {hasSelection ? (
                  <>
                    <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1.5">
                      Selected ({selectedText.length.toLocaleString()} chars)
                    </div>
                    <div className="text-xs text-text-muted bg-surface-subtle border border-border rounded-xl p-2.5 max-h-24 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                      {selectedText.slice(0, 300)}{selectedText.length > 300 ? "…" : ""}
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-text-muted bg-surface-subtle border border-border rounded-xl p-2.5 leading-relaxed">
                    No text selected — the AI will generate new text from your instruction and insert it at the cursor.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action buttons — shown when AI result is ready */}
          {aiResult && !isGenerating && (
            <div className="px-4 py-3 border-t border-border shrink-0 flex gap-2">
              {hasSelection && (
                <button
                  onClick={handleReplace}
                  onMouseDown={(e) => e.preventDefault()}
                  className="flex-1 px-3 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 active:scale-[0.97]"
                >
                  <span>Replace selection</span>
                </button>
              )}
              <button
                onClick={handleInsert}
                onMouseDown={(e) => e.preventDefault()}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-opacity flex items-center justify-center gap-1.5 active:scale-[0.97] ${
                  hasSelection
                    ? "bg-hover-bg text-text-primary hover:bg-active-bg"
                    : "flex-1 bg-accent text-white hover:opacity-90"
                }`}
              >
                <span>Insert</span>
              </button>
              <button
                onClick={handleRegenerate}
                onMouseDown={(e) => e.preventDefault()}
                className="px-3 py-2 rounded-lg bg-hover-bg text-text-muted hover:bg-active-bg hover:text-text-primary text-sm font-medium transition-colors flex items-center justify-center gap-1.5 active:scale-[0.97]"
              >
                <RefreshCw size={13} />
                <span>Redo</span>
              </button>
            </div>
          )}
        </div>
      </AnimatedPresence>
    );
  }

  if (isVisible && iconPos && editor) {
    const isInteracting = isHovered || headingMenuOpen || linkMenuOpen;
    const effectiveOpacity = isInteracting ? 1 : proximityOpacity;
    const pointerEvents = effectiveOpacity > 0.05 ? "auto" : "none";

    return (
      <div
        ref={collapsedToolbarRef}
          data-testid="ai-edit-collapsed-toolbar"
          className="fixed z-50 transition-opacity duration-150 ease-out"
          style={{
            top: iconPos.top,
            left: iconPos.left,
            opacity: effectiveOpacity,
            pointerEvents,
          }}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div
            className={
              isZenMode
                ? "zen-edit-toolbar"
                : "glass-pop-toolbar glass-pop !rounded-xl"
            }
            style={{ width: "fit-content" }}
          >
          {/* Heading / paragraph dropdown */}
          <div ref={headingMenuRef} className="relative">
            <button
              onClick={(e) => {
                e.preventDefault();
                setHeadingMenuOpen((v) => !v);
              }}
              onMouseDown={(e) => e.preventDefault()}
              title="Text style"
              className={
                isZenMode
                  ? `zen-edit-btn !w-auto px-1.5 gap-0.5 text-xs active:scale-[0.97] ${
                      activeHeadingLevel > 0 ? "active" : ""
                    }`
                  : `flex items-center gap-0.5 px-1.5 h-7 rounded-md transition-colors active:scale-[0.97] ${
                      activeHeadingLevel > 0
                        ? "bg-accent-soft text-accent"
                        : "text-text-muted hover:bg-hover-bg hover:text-text-primary"
                    }`
              }
            >
              {activeHeadingLevel === 1 && <Heading1 size={14} />}
              {activeHeadingLevel === 2 && <Heading2 size={14} />}
              {activeHeadingLevel === 3 && <Heading3 size={14} />}
              {activeHeadingLevel === 0 && <Type size={14} />}
              <ChevronDown size={10} />
            </button>

            {/* Heading dropdown menu */}
            {headingMenuOpen && (
              <div
                className={`absolute top-full left-0 mt-1 py-1 z-50 ${
                  isZenMode
                    ? "zen-edit-dropdown rounded-lg min-w-[120px]"
                    : "glass-pop rounded-xl px-1 min-w-[132px]"
                }`}
              >
                <button
                  onClick={(e) => { e.preventDefault(); runCommand(() => editor.chain().focus().setParagraph().run()); setHeadingMenuOpen(false); }}
                  onMouseDown={(e) => e.preventDefault()}
                  className={`flex items-center gap-2 w-full px-2.5 py-1.5 text-xs transition-colors active:scale-[0.97] ${
                    isZenMode
                      ? activeHeadingLevel === 0 ? "text-[#fff8e7] bg-amber-200/15" : "text-[#dfcfb0]/80 hover:bg-amber-200/10 hover:text-[#dfcfb0]"
                      : activeHeadingLevel === 0 ? "bg-accent-soft text-accent rounded-lg" : "text-text-muted hover:bg-hover-bg hover:text-text-primary rounded-lg"
                  }`}
                >
                  <Type size={13} />
                  <span>Paragraph</span>
                  <span className={`ml-auto text-[10px] font-mono ${isZenMode ? "text-[#dfcfb0]/50" : "text-text-muted/60"}`}>⌘0</span>
                </button>
                <div className={`h-px my-0.5 ${isZenMode ? "bg-amber-200/20" : "bg-border"}`} />
                <button
                  onClick={(e) => { e.preventDefault(); toggleHeading(1); }}
                  onMouseDown={(e) => e.preventDefault()}
                  className={`flex items-center gap-2 w-full px-2.5 py-1.5 text-xs transition-colors active:scale-[0.97] ${
                    isZenMode
                      ? isHeadingActive(1) ? "text-[#fff8e7] bg-amber-200/15" : "text-[#dfcfb0]/80 hover:bg-amber-200/10 hover:text-[#dfcfb0]"
                      : isHeadingActive(1) ? "bg-accent-soft text-accent rounded-lg" : "text-text-muted hover:bg-hover-bg hover:text-text-primary rounded-lg"
                  }`}
                >
                  <Heading1 size={13} />
                  <span>Heading 1</span>
                </button>
                <button
                  onClick={(e) => { e.preventDefault(); toggleHeading(2); }}
                  onMouseDown={(e) => e.preventDefault()}
                  className={`flex items-center gap-2 w-full px-2.5 py-1.5 text-xs transition-colors active:scale-[0.97] ${
                    isZenMode
                      ? isHeadingActive(2) ? "text-[#fff8e7] bg-amber-200/15" : "text-[#dfcfb0]/80 hover:bg-amber-200/10 hover:text-[#dfcfb0]"
                      : isHeadingActive(2) ? "bg-accent-soft text-accent rounded-lg" : "text-text-muted hover:bg-hover-bg hover:text-text-primary rounded-lg"
                  }`}
                >
                  <Heading2 size={13} />
                  <span>Heading 2</span>
                </button>
                <button
                  onClick={(e) => { e.preventDefault(); toggleHeading(3); }}
                  onMouseDown={(e) => e.preventDefault()}
                  className={`flex items-center gap-2 w-full px-2.5 py-1.5 text-xs transition-colors active:scale-[0.97] ${
                    isZenMode
                      ? isHeadingActive(3) ? "text-[#fff8e7] bg-amber-200/15" : "text-[#dfcfb0]/80 hover:bg-amber-200/10 hover:text-[#dfcfb0]"
                      : isHeadingActive(3) ? "bg-accent-soft text-accent rounded-lg" : "text-text-muted hover:bg-hover-bg hover:text-text-primary rounded-lg"
                  }`}
                >
                  <Heading3 size={13} />
                  <span>Heading 3</span>
                </button>
              </div>
            )}
          </div>

          {/* Divider */}
          <div className={isZenMode ? "zen-edit-divider" : "w-px h-5 bg-border mx-0.5"} />

          {/* Bold */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleBold().run())}
            isActive={editor.isActive("bold")}
            title="Bold (⌘B)"
            isZenMode={isZenMode}
          >
            <Bold size={14} />
          </FormatButton>

          {/* Italic */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleItalic().run())}
            isActive={editor.isActive("italic")}
            title="Italic (⌘I)"
            isZenMode={isZenMode}
          >
            <Italic size={14} />
          </FormatButton>

          {/* Strikethrough */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleStrike().run())}
            isActive={editor.isActive("strike")}
            title="Strikethrough"
            isZenMode={isZenMode}
          >
            <Strikethrough size={14} />
          </FormatButton>

          {/* Inline code */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleCode().run())}
            isActive={editor.isActive("code")}
            title="Inline code"
            isZenMode={isZenMode}
          >
            <Code size={14} />
          </FormatButton>

          {/* Divider */}
          <div className={isZenMode ? "zen-edit-divider" : "w-px h-5 bg-border mx-0.5"} />

          {/* Bullet list */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleBulletList().run())}
            isActive={editor.isActive("bulletList")}
            title="Bullet list"
            isZenMode={isZenMode}
          >
            <List size={14} />
          </FormatButton>

          {/* Task list */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleTaskList().run())}
            isActive={editor.isActive("taskList")}
            title="Task list"
            isZenMode={isZenMode}
          >
            <CheckSquare size={14} />
          </FormatButton>

          {/* Ordered list */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleOrderedList().run())}
            isActive={editor.isActive("orderedList")}
            title="Numbered list"
            isZenMode={isZenMode}
          >
            <ListOrdered size={14} />
          </FormatButton>

          {/* Blockquote */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleBlockquote().run())}
            isActive={editor.isActive("blockquote")}
            title="Quote"
            isZenMode={isZenMode}
          >
            <Quote size={14} />
          </FormatButton>

          {/* Code block */}
          <FormatButton
            onClick={() => runCommand(() => editor.chain().focus().toggleCodeBlock().run())}
            isActive={editor.isActive("codeBlock")}
            title="Code block"
            isZenMode={isZenMode}
          >
            <Braces size={14} />
          </FormatButton>

          {/* Mermaid diagram */}
          <FormatButton
            onClick={() => {
              if (!editor) return;
              if (editor.isActive("mermaidBlock")) {
                editor.chain().focus().deleteSelection().run();
              } else {
                const { tr } = editor.state;
                const node = editor.schema.nodes.mermaidBlock.create({
                  language: "mermaid",
                  source:
                    `graph TD\n    A[Start] --> B{Is it working?}\n    B -->|Yes| C[Great!]\n    B -->|No| D[Fix it]\n    D --> A`,
                });
                tr.replaceSelectionWith(node);
                editor.view.dispatch(tr);
                editor.view.focus();
              }
            }}
            isActive={editor.isActive("mermaidBlock")}
            title="Mermaid diagram"
            isZenMode={isZenMode}
          >
            <Workflow size={14} />
          </FormatButton>

          {/* Link */}
          <div ref={linkMenuRef} className="relative">
            <FormatButton
              onClick={() => setLinkMenuOpen((v) => !v)}
              isActive={editor.isActive("link")}
              title="Link (⌘K)"
              isZenMode={isZenMode}
            >
              <Link2 size={14} />
            </FormatButton>
            {linkMenuOpen && (
              <div className="absolute top-full right-0 mt-1">
                <LinkMenu editor={editor} onClose={() => setLinkMenuOpen(false)} isZenMode={isZenMode} />
              </div>
            )}
          </div>

          {/* Divider */}
          <div className={isZenMode ? "zen-edit-divider" : "w-px h-5 bg-border mx-0.5"} />

          {/* AI button */}
          <button
            onClick={() => {
              if (onOpenSidebar) {
                onOpenSidebar();
              } else {
                onSetExpanded(true);
              }
            }}
            onMouseDown={(e) => e.preventDefault()}
            title="Ask AI in Sidebar"
            className={
              isZenMode
                ? "zen-edit-btn text-[#dfcfb0] hover:text-[#fff8e7] hover:border-amber-200/40 active:scale-[0.97]"
                : "flex items-center justify-center w-7 h-7 rounded-md text-accent hover:bg-accent hover:text-white transition-all active:scale-[0.97]"
            }
          >
            <Sparkles size={14} />
          </button>
        </div>
      </div>
    );
  }

  return null;
});