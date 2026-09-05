# Unified AI Right-Side Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a non-blocking, multi-turn AI chat right-side panel supporting both Ollama and Hermes backends with streaming responses, context attachments, and editor actions (insert at cursor, replace selection, copy), replacing the modal popups.

**Architecture:** A collapsible 3-column workspace layout in `App.tsx` with a new `AIChatSidebar` component in the right sidebar. The panel communicates with the existing `useOllama` and `useHermes` hooks, streaming output asynchronously while keeping the document editor 100% interactive.

**Tech Stack:** React 19, TypeScript, Tailwind CSS, Lucide React, TipTap / ProseMirror, Vitest, React Testing Library.

## Global Constraints
- React 19 compatibility across all hooks and components.
- Non-blocking async execution: document editor must remain interactive during AI streaming.
- State persistence for open/closed visibility (`capyedit_ai_panel_visible`) and active backend (`capyedit_ai_panel_backend`).
- All tests must pass with `npm run test:unit` and build cleanly with `npm run build`.

---

### Task 1: Create `AIChatSidebar` Component and Unit Tests

**Files:**
- Create: `src/components/AIChatSidebar.tsx`
- Test: `src/components/AIChatSidebar.test.tsx`

**Interfaces:**
- Produces: `AIChatSidebar` component with props:
  ```ts
  export type AIBackend = "ollama" | "hermes";

  export interface AIChatSidebarProps {
    backend: AIBackend;
    onSelectBackend: (b: AIBackend) => void;
    // Ollama state
    ollamaModel: string;
    ollamaModels: string[];
    onSelectOllamaModel: (m: string) => void;
    ollamaStatus: "idle" | "connecting" | "connected" | "error";
    ollamaError: string | null;
    webSearchEnabled: boolean;
    onToggleWebSearch: () => void;
    onOllamaGenerate: (params: { prompt: string; system?: string; onToken?: (t: string) => void }) => Promise<string>;
    // Hermes state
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
    // Editor integration & actions
    isGenerating: boolean;
    onCancel: () => void;
    selectedText?: string;
    documentContent?: string;
    onInsertAtCursor: (text: string) => void;
    onReplaceSelection: (text: string) => void;
    onOpenSettings: () => void;
    onClose: () => void;
  }
  ```

- [ ] **Step 1: Write failing unit tests in `src/components/AIChatSidebar.test.tsx`**

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AIChatSidebar, type AIChatSidebarProps } from "./AIChatSidebar";

const defaultProps: AIChatSidebarProps = {
  backend: "ollama",
  onSelectBackend: vi.fn(),
  ollamaModel: "llama3.2",
  ollamaModels: ["llama3.2", "qwen2.5"],
  onSelectOllamaModel: vi.fn(),
  ollamaStatus: "connected",
  ollamaError: null,
  webSearchEnabled: false,
  onToggleWebSearch: vi.fn(),
  onOllamaGenerate: vi.fn().mockResolvedValue("Generated answer from Ollama"),
  hermesModel: "hermes-3",
  hermesModels: ["hermes-3"],
  onSelectHermesModel: vi.fn(),
  hermesStatus: "connected",
  hermesError: null,
  onHermesGenerate: vi.fn().mockResolvedValue("Generated answer from Hermes"),
  isGenerating: false,
  onCancel: vi.fn(),
  selectedText: "Sample selected text",
  documentContent: "# Document Heading\n\nContent here",
  onInsertAtCursor: vi.fn(),
  onReplaceSelection: vi.fn(),
  onOpenSettings: vi.fn(),
  onClose: vi.fn(),
};

describe("AIChatSidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders backend switcher and active model selector", () => {
    render(<AIChatSidebar {...defaultProps} />);
    expect(screen.getByText("Ollama")).toBeInTheDocument();
    expect(screen.getByText("Hermes")).toBeInTheDocument();
    expect(screen.getByDisplayValue("llama3.2")).toBeInTheDocument();
  });

  it("switches backend when clicking Hermes tab", async () => {
    render(<AIChatSidebar {...defaultProps} />);
    const hermesTab = screen.getByText("Hermes");
    fireEvent.click(hermesTab);
    expect(defaultProps.onSelectBackend).toHaveBeenCalledWith("hermes");
  });

  it("shows selection context pill when text is selected", () => {
    render(<AIChatSidebar {...defaultProps} />);
    expect(screen.getByText(/Sample selected text/i)).toBeInTheDocument();
  });

  it("submits prompt and displays assistant response", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Explain quantum computing");
    const sendBtn = screen.getByTitle(/Send/i);
    await user.click(sendBtn);

    expect(defaultProps.onOllamaGenerate).toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });
  });

  it("calls onInsertAtCursor when clicking Insert action", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Draft an intro");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });

    const insertBtn = screen.getByTitle(/Insert at cursor/i);
    await user.click(insertBtn);
    expect(defaultProps.onInsertAtCursor).toHaveBeenCalledWith("Generated answer from Ollama");
  });

  it("calls onCancel when stop button is clicked while generating", () => {
    render(<AIChatSidebar {...defaultProps} isGenerating={true} />);
    const stopBtn = screen.getByTitle(/Stop generation/i);
    fireEvent.click(stopBtn);
    expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/AIChatSidebar.test.tsx`  
Expected: FAIL with "Cannot find module './AIChatSidebar'"

- [ ] **Step 3: Implement `src/components/AIChatSidebar.tsx`**

```tsx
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
  onOllamaGenerate: (params: { prompt: string; system?: string; onToken?: (t: string) => void }) => Promise<string>;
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
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [includeSelection, setIncludeSelection] = useState(true);
  const [includeDoc, setIncludeDoc] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState<string>("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeStatus = backend === "ollama" ? ollamaStatus : hermesStatus;
  const activeError = backend === "ollama" ? ollamaError : hermesError;

  // Auto-scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  // Adjust textarea height dynamically
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSend = async (customPrompt?: string) => {
    const textToSend = (customPrompt ?? input).trim();
    if (!textToSend || isGenerating) return;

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
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setStreamingContent("");

    try {
      let result = "";
      if (backend === "ollama") {
        result = await onOllamaGenerate({
          prompt: fullPrompt,
          onToken: (tok) => {
            result += tok;
            setStreamingContent(result);
          },
        });
      } else {
        const history = messages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));
        history.push({ role: "user", content: fullPrompt });

        result = await onHermesGenerate({
          prompt: fullPrompt,
          messages: history,
          onToken: (tok) => {
            result += tok;
            setStreamingContent(result);
          },
        });
      }

      const assistantMsg: ChatMessage = {
        id: String(Date.now() + 1),
        role: "assistant",
        content: result,
        backend,
        model: backend === "ollama" ? ollamaModel : hermesModel,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setStreamingContent("");
    } catch {
      setStreamingContent("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full bg-bg-sidebar select-none">
      {/* Top Header */}
      <div className="px-3.5 py-2.5 border-b border-border flex items-center justify-between gap-2 bg-bg-primary/50">
        {/* Backend switcher */}
        <div className="flex items-center p-0.5 rounded-lg bg-black/5 border border-border/60">
          <button
            onClick={() => onSelectBackend("ollama")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              backend === "ollama" ? "bg-bg-primary text-text-primary shadow-sm" : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Sparkles size={13} className={backend === "ollama" ? "text-accent" : ""} />
            <span>Ollama</span>
          </button>
          <button
            onClick={() => onSelectBackend("hermes")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              backend === "hermes" ? "bg-bg-primary text-text-primary shadow-sm" : "text-text-muted hover:text-text-primary"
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
            className="px-2 py-1 rounded border border-border bg-bg-primary text-[11px] font-medium text-text-primary outline-none max-w-[110px] truncate"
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
              className={`p-1.5 rounded transition-colors ${
                webSearchEnabled ? "text-accent bg-accent/10" : "text-text-muted hover:bg-black/5"
              }`}
              title={`Web search: ${webSearchEnabled ? "Enabled" : "Disabled"}`}
            >
              <Globe size={14} />
            </button>
          )}

          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded text-text-muted hover:bg-black/5 transition-colors"
            title="AI Settings"
          >
            <Settings size={14} />
          </button>

          <button
            onClick={onClose}
            className="p-1.5 rounded text-text-muted hover:bg-black/5 transition-colors"
            title="Close sidebar"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Messages Thread */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 && !isGenerating && (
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
                  className="w-full text-left px-3 py-2 rounded-lg border border-border/70 bg-bg-primary text-xs text-text-secondary hover:border-accent/40 hover:text-accent transition-colors"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs max-w-[92%] break-words whitespace-pre-wrap ${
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
                  className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-text-primary flex items-center gap-1"
                  title="Insert at cursor"
                >
                  <ArrowDownToLine size={12} />
                  <span>Insert</span>
                </button>
                {selectedText && (
                  <button
                    onClick={() => onReplaceSelection(msg.content)}
                    className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-text-primary flex items-center gap-1"
                    title="Replace selection"
                  >
                    <Check size={12} />
                    <span>Replace</span>
                  </button>
                )}
                <button
                  onClick={() => handleCopy(msg.id, msg.content)}
                  className="p-1 rounded hover:bg-black/5 text-text-muted hover:text-text-primary"
                  title="Copy to clipboard"
                >
                  {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
            )}
          </div>
        ))}

        {isGenerating && streamingContent && (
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
            className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-colors border ${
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
          className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-colors border ${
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

          {isGenerating ? (
            <button
              onClick={onCancel}
              className="p-1.5 rounded-lg bg-red-500 text-white hover:bg-red-600 transition-colors shrink-0"
              title="Stop generation"
            >
              <Square size={13} />
            </button>
          ) : (
            <button
              onClick={() => handleSend()}
              disabled={!input.trim()}
              className="p-1.5 rounded-lg bg-accent text-white hover:opacity-90 disabled:opacity-30 transition-opacity shrink-0"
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/AIChatSidebar.test.tsx`  
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/AIChatSidebar.tsx src/components/AIChatSidebar.test.tsx
git commit -m "feat: create AIChatSidebar component with Ollama & Hermes unified multi-turn chat"
```

---

### Task 2: Integrate `AIChatSidebar` into `App.tsx` & `TitleBar.tsx`

**Files:**
- Modify: `src/components/TitleBar.tsx` (add AI sidebar toggle button with Sparkles icon)
- Modify: `src/App.tsx` (add 3-column layout with `aiPanelVisible`, `Cmd+J` / `Cmd+Shift+/` shortcuts, persistence)
- Test: `src/components/TitleBar.test.tsx`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `AIChatSidebar` from `src/components/AIChatSidebar`
- Produces: `onToggleAiPanel` in `TitleBar`, `aiPanelVisible` state in `App.tsx`.

- [ ] **Step 1: Write failing tests in `src/components/TitleBar.test.tsx` and `src/App.test.tsx`**

In `src/components/TitleBar.test.tsx`:
```tsx
it("renders AI sidebar toggle button and calls onToggleAiPanel when clicked", () => {
  const onToggleAiPanel = vi.fn();
  render(<TitleBar {...defaultProps} onToggleAiPanel={onToggleAiPanel} />);
  const aiBtn = screen.getByTitle(/AI Assistant/i);
  expect(aiBtn).toBeInTheDocument();
  fireEvent.click(aiBtn);
  expect(onToggleAiPanel).toHaveBeenCalledTimes(1);
});
```

In `src/App.test.tsx`:
```tsx
it("toggles AI chat sidebar via TitleBar button and keyboard shortcut Cmd+J", () => {
  render(<App />);
  expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();

  const aiBtn = screen.getByTitle(/AI Assistant/i);
  fireEvent.click(aiBtn);
  expect(screen.getByTestId("ai-chat-sidebar-container")).toBeInTheDocument();

  // Press Cmd+J to toggle off
  fireEvent.keyDown(window, { key: "j", metaKey: true });
  expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npx vitest run src/components/TitleBar.test.tsx src/App.test.tsx`  
Expected: FAIL

- [ ] **Step 3: Modify `src/components/TitleBar.tsx` and `src/App.tsx`**

In `TitleBar.tsx`:
Add `onToggleAiPanel?: () => void;` and `aiPanelOpen?: boolean;` to props and render `Sparkles` icon button before Settings.

In `App.tsx`:
Add `aiPanelVisible` state with `localStorage` persistence, register `Cmd+J` / `Cmd+Shift+/` to toggle `aiPanelVisible`, and place `<aside data-testid="ai-chat-sidebar-container">` on the right side of the main container when `!zenMode && aiPanelVisible`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/TitleBar.test.tsx src/App.test.tsx`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/TitleBar.tsx src/components/TitleBar.test.tsx src/App.tsx src/App.test.tsx
git commit -m "feat: integrate AI chat sidebar into App and TitleBar with Cmd+J shortcut"
```

---

### Task 3: Deprecate `HermesTaskDialog` Modal & Clean Up Floating AI Popups

**Files:**
- Modify: `src/App.tsx` (remove `HermesTaskDialog` modal rendering)
- Modify: `src/components/AIEditToolbar.tsx` (simplify floating text selection toolbar so full chat takes place in side panel)
- Test: `src/components/AIEditToolbar.test.tsx`, `src/App.test.tsx`

- [ ] **Step 1: Write/update tests for `AIEditToolbar`**
- [ ] **Step 2: Remove `HermesTaskDialog` from `App.tsx`**
- [ ] **Step 3: Run full test suite: `npm run test:unit`**
- [ ] **Step 4: Commit**

```bash
git add src/App.tsx src/components/AIEditToolbar.tsx
git commit -m "refactor: replace modal Hermes dialog with unified right-side panel"
```

---

### Task 4: Full System Verification & Build Check

**Files:**
- Run: `npm run test:unit`
- Run: `npm run build`

- [ ] **Step 1: Execute all unit test suites**

Run: `npm run test:unit`  
Expected: All 45 test suites pass.

- [ ] **Step 2: Verify production build**

Run: `npm run build`  
Expected: `tsc -b && vite build` succeeds with 0 errors.

- [ ] **Step 3: Commit and final review**

```bash
git commit -am "chore: final verification for unified AI right-side panel"
```
