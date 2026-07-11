import { useState, useEffect, useRef, useCallback } from "react";
import { Sparkles, Loader2, X, Wand2, Globe } from "lucide-react";
import type { Editor } from "@tiptap/react";

interface AIEditToolbarProps {
  editor: Editor | null;
  isVisible: boolean;
  expanded: boolean;
  onSetExpanded: (expanded: boolean) => void;
  selectedText: string;
  model: string;
  isGenerating: boolean;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
  onWebSearch: (query: string) => Promise<string>;
  onGenerate: (params: { prompt: string; system?: string; onToken?: (token: string) => void }) => Promise<string>;
  onReplaceSelection: (newText: string) => void;
  onInsertAtCursor: (newText: string) => void;
  onCancel: () => void;
  onClose: () => void;
}

const QUICK_ACTIONS = [
  { label: "Improve", prompt: "Improve the writing quality, clarity, and flow of the following text. Keep the meaning the same." },
  { label: "Fix grammar", prompt: "Fix grammar, spelling, and punctuation errors in the following text. Keep the meaning and style the same." },
  { label: "Make concise", prompt: "Make the following text more concise and to the point. Remove redundancy." },
  { label: "Expand", prompt: "Expand and elaborate on the following text, adding more detail and depth while keeping the same meaning." },
  { label: "Simplify", prompt: "Simplify the following text to make it easier to understand for a general audience." },
  { label: "Professional", prompt: "Rewrite the following text in a more professional and formal tone." },
];

export function AIEditToolbar({
  editor,
  isVisible,
  expanded,
  onSetExpanded,
  selectedText,
  model,
  isGenerating,
  webSearchEnabled,
  onToggleWebSearch,
  onWebSearch,
  onGenerate,
  onReplaceSelection,
  onInsertAtCursor,
  onCancel,
  onClose,
}: AIEditToolbarProps) {
  const [instruction, setInstruction] = useState("");
  const [iconPos, setIconPos] = useState<{ top: number; left: number } | null>(null);
  const [dialogPos, setDialogPos] = useState<{ top: number; left: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [dialogHeight, setDialogHeight] = useState(300);
  const [searchingWeb, setSearchingWeb] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollContainerRef = useRef<HTMLElement | null>(null);

  const hasSelection = selectedText.trim().length > 0;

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

    // ── Icon position (only when there's a selection and not expanded) ──
    if (!isVisible || from === to) {
      setIconPos(null);
    } else {
      const startCoords = view.coordsAtPos(from);
      const endCoords = view.coordsAtPos(to);

      const iconSize = 28;
      const iconTop = startCoords.top - iconSize - 2;
      const iconLeft = Math.min(endCoords.right - iconSize + 2, window.innerWidth - iconSize - 8);
      setIconPos({ top: Math.max(2, iconTop), left: Math.max(4, iconLeft) });
    }

    // ── Dialog position (when expanded) ──
    if (!expanded) {
      setDialogPos(null);
      return;
    }

    const dialogWidth = 360;
    const estHeight = dialogHeight;
    const margin = 8;

    // Clamp helper: keep within viewport bounds
    const clampLeft = (left: number) => Math.max(8, Math.min(left, window.innerWidth - dialogWidth - 8));
    const clampTop = (top: number) => Math.max(4, Math.min(top, Math.max(4, window.innerHeight - estHeight - 4)));

    if (from !== to) {
      // Selection exists — try above, flip below if no room
      const startCoords = view.coordsAtPos(from);
      const endCoords = view.coordsAtPos(to);
      const centerX = (startCoords.left + endCoords.left) / 2;

      const aboveTop = startCoords.top - estHeight - margin;
      const belowTop = endCoords.bottom + margin;

      const top = aboveTop >= 4 ? aboveTop : belowTop;
      setDialogPos({ top: clampTop(top), left: clampLeft(centerX - dialogWidth / 2) });
    } else {
      // No selection — position at cursor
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

    return () => {
      editor.off("selectionUpdate", handler);
      scrollEl?.removeEventListener("scroll", handler);
      window.removeEventListener("scroll", handler);
    };
  }, [editor, updatePosition]);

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
  });

  // Reset state when dialog closes
  useEffect(() => {
    if (!expanded) {
      setInstruction("");
      setError(null);
      setStreamingText("");
    }
  }, [expanded]);

  // Close dialog on Escape
  useEffect(() => {
    if (!expanded) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onSetExpanded(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [expanded, onSetExpanded]);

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
          const cleaned = result.trim().replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();
          onReplaceSelection(cleaned);
          onSetExpanded(false);
          onClose();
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
          const cleaned = result.trim().replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();
          onInsertAtCursor(cleaned);
          onSetExpanded(false);
          onClose();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to generate. Is Ollama running?");
        }
      }
    },
    [hasSelection, selectedText, model, instruction, webSearchEnabled, onWebSearch, onGenerate, onReplaceSelection, onInsertAtCursor, onSetExpanded, onClose],
  );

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
      <div
        ref={toolbarRef}
        className="fixed z-50 bg-surface border border-border rounded-xl shadow-2xl w-[360px] overflow-hidden"
        style={{ top: dialogPos.top, left: dialogPos.left }}
        onMouseDown={(e) => e.preventDefault()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-bg-sidebar">
          <div className="flex items-center gap-1.5">
            <Wand2 size={14} className="text-accent" />
            <span className="text-xs font-semibold text-text-primary">
              {hasSelection ? "AI Edit" : "AI Generate"}
            </span>
            {model && (
              <span className="text-[10px] text-text-muted bg-black/5 px-1.5 py-0.5 rounded">
                {model}
              </span>
            )}
            <button
              onClick={onToggleWebSearch}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${webSearchEnabled ? "bg-accent/15 text-accent" : "bg-black/5 text-text-muted hover:bg-black/10"}`}
              title={webSearchEnabled ? "Web search is ON — click to disable" : "Web search is OFF — click to enable"}
              onMouseDown={(e) => e.preventDefault()}
            >
              <Globe size={11} />
              <span>Web</span>
            </button>
          </div>
          <button
            onClick={() => onSetExpanded(false)}
            className="p-0.5 rounded hover:bg-black/5 transition-colors"
            title="Close (Esc)"
          >
            <X size={14} className="text-text-muted" />
          </button>
        </div>

        {/* Quick actions — only in edit mode (has selection) */}
        {hasSelection && (
          <div className="px-3 pt-2.5 pb-1 flex flex-wrap gap-1">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action.label}
                onClick={() => handleGenerate(action.prompt)}
                disabled={isGenerating}
                className="text-[11px] px-2 py-1 rounded-md bg-black/5 hover:bg-accent/10 hover:text-accent text-text-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {action.label}
              </button>
            ))}
          </div>
        )}

        {/* Web search status */}
        {searchingWeb && (
          <div className="px-3 py-1.5 flex items-center gap-2 text-xs text-text-muted">
            <Loader2 size={12} className="animate-spin text-accent" />
            <span>Searching the web…</span>
          </div>
        )}

        {/* Custom instruction input */}
        <div className="px-3 py-2">
          <div className="flex gap-1.5">
            <input
              ref={inputRef}
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                hasSelection
                  ? "Custom instruction… (e.g. 'translate to Spanish')"
                  : "What should the AI write? (e.g. 'a paragraph about cats')"
              }
              disabled={isGenerating}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary text-xs outline-none focus:border-accent disabled:opacity-50"
            />
            <button
              onClick={() => (isGenerating ? handleCancel() : handleGenerate())}
              disabled={false}
              className={`px-2.5 py-1.5 rounded-lg text-white text-xs font-medium transition-opacity flex items-center gap-1 shrink-0 ${isGenerating ? "bg-red-500 hover:bg-red-600" : "bg-accent hover:opacity-90"}`}
            >
              {isGenerating ? <><Loader2 size={12} className="animate-spin" /><span>Cancel</span></> : <><Sparkles size={12} /><span>Run</span></>}
            </button>
          </div>
        </div>

        {/* Streaming preview */}
        {streamingText && (
          <div className="px-3 pb-2">
            <div className="flex items-center justify-between mb-1">
              <div className="text-[10px] font-medium text-text-muted uppercase tracking-wider">
                Preview
              </div>
              {isGenerating && (
                <button
                  onClick={handleCancel}
                  className="text-[10px] text-red-500 hover:text-red-600 font-medium transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
            <div className="text-xs text-text-primary bg-black/5 rounded-lg p-2 max-h-24 overflow-y-auto whitespace-pre-wrap leading-relaxed">
              {streamingText}
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="px-3 pb-2">
            <div className="text-xs text-red-500 flex items-center gap-1.5">
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* Context preview */}
        {!streamingText && !error && (
          <div className="px-3 pb-2.5">
            {hasSelection ? (
              <>
                <div className="text-[10px] font-medium text-text-muted uppercase tracking-wider mb-1">
                  Selected ({selectedText.length} chars)
                </div>
                <div className="text-xs text-text-muted bg-black/5 rounded-lg p-2 max-h-20 overflow-y-auto whitespace-pre-wrap leading-relaxed line-clamp-3">
                  {selectedText.slice(0, 200)}{selectedText.length > 200 ? "…" : ""}
                </div>
              </>
            ) : (
              <div className="text-xs text-text-muted bg-black/5 rounded-lg p-2 leading-relaxed">
                No text selected — the AI will generate new text from your instruction and insert it at the cursor.
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ── Collapsed: small floating icon (only with selection) ──

  if (isVisible && iconPos) {
    return (
      <div
        className="fixed z-50"
        style={{ top: iconPos.top, left: iconPos.left }}
        onMouseDown={(e) => e.preventDefault()}
      >
        <button
          onClick={() => onSetExpanded(true)}
          className="flex items-center justify-center w-7 h-7 rounded-lg bg-surface border border-border shadow-lg text-accent hover:bg-accent hover:text-white transition-all group"
          title="AI edit selected text"
        >
          <Sparkles size={15} />
        </button>
      </div>
    );
  }

  return null;
}