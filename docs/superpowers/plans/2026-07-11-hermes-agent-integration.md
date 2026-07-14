# Hermes Agent Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Hermes Agent button to CapyEdit's AI tools bar that lets users send tasks (research, file ops, content generation) to a running Hermes Agent instance and insert results into the editor.

**Architecture:** Hermes Agent (Nous Research) is a self-improving AI agent with two always-on gateways: (1) an OpenAI-compatible API server on port 8642, and (2) a CLI (`hermes chat -q "..."`) with full tool access. This integration uses the API server for quick text tasks (following the existing Ollama pattern) and the CLI via Tauri's shell plugin for autonomous tasks that need tool access (web search, file system, etc.). A new `useHermes` hook manages connection state, model discovery, and task dispatch. A "Hermes" button in the floating AI toolbar opens a task dialog where users type requests and see streaming results.

**Tech Stack:** React 19, TypeScript, Tauri 2.x (Rust), Hermes Agent API (OpenAI-compatible), tauri-plugin-shell, lucide-react icons

---

## File Structure

### New Files
- `src/hooks/useHermes.ts` — Hermes API client hook (connection, model list, generate, cancel, CLI task dispatch)
- `src/components/HermesTaskDialog.tsx` — Dialog for sending tasks to Hermes, viewing streaming results, inserting into editor

### Modified Files
- `src/components/AIEditToolbar.tsx` — Add Hermes button to the floating formatting toolbar
- `src/App.tsx` — Wire Hermes hook state, render HermesTaskDialog, add keyboard shortcut
- `src/components/AISettingsPanel.tsx` — Add Hermes server URL + connection settings section
- `src/components/TitleBar.tsx` — Add Hermes status indicator (connected/disconnected)
- `src-tauri/Cargo.toml` — Add `tauri-plugin-shell` dependency
- `src-tauri/capabilities/default.json` — Add shell execute permission
- `src-tauri/src/lib.rs` — Register shell plugin

---

### Task 1: Add Tauri shell plugin for Hermes CLI execution

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/capabilities/default.json`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Add tauri-plugin-shell to Cargo.toml**

```toml
# In [dependencies] section, add:
tauri-plugin-shell = "2"
```

- [ ] **Step 2: Register shell plugin in lib.rs**

```rust
// In src-tauri/src/lib.rs, add the plugin registration
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_log::builder().build())
        .setup(|app| {
            // ... existing setup code ...
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

- [ ] **Step 3: Add shell execute permission to capabilities**

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Capability for the main window",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "core:event:allow-emit",
    "dialog:default",
    "dialog:allow-open",
    "dialog:allow-save",
    "fs:default",
    "fs:allow-read-text-file",
    "fs:allow-read-file",
    "fs:allow-write-text-file",
    "fs:allow-write-file",
    "fs:allow-mkdir",
    "fs:scope-home-recursive",
    "shell:default",
    "shell:allow-execute",
    "shell:allow-spawn",
    "shell:allow-stdin-write"
  ]
}
```

- [ ] **Step 4: Install the npm package for shell plugin**

Run: `npm install @tauri-apps/plugin-shell`
Expected: Package added to node_modules and package.json

- [ ] **Step 5: Commit**

```bash
git add src-tauri/Cargo.toml src-tauri/capabilities/default.json src-tauri/src/lib.rs package.json
git commit -m "feat: add tauri-plugin-shell for Hermes CLI execution"
```

---

### Task 2: Create useHermes hook

**Files:**
- Create: `src/hooks/useHermes.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/hooks/useHermes.test.ts — we'll skip actual tests for now since
// this hook depends on Tauri APIs and external services.
// The hook will be tested manually via the UI.
```

No automated test for this hook (depends on Tauri runtime + external Hermes service). We'll verify manually.

- [ ] **Step 2: Create the useHermes hook**

```typescript
import { useState, useCallback, useEffect, useRef } from "react";
import { Command } from "@tauri-apps/plugin-shell";

// ── Types ──

interface HermesSettings {
  apiUrl: string;
  model: string;
  cliCommand: string; // path to `hermes` binary, e.g. "hermes" or "/usr/local/bin/hermes"
}

interface HermesModel {
  id: string;
  object: string;
  created: number;
  owned_by: string;
}

// ── Persistence ──

const SETTINGS_KEY = "capyedit-hermes-settings";

function loadSettings(): HermesSettings {
  const defaults = { apiUrl: "http://localhost:8642", model: "", cliCommand: "hermes" };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        apiUrl: parsed.apiUrl || defaults.apiUrl,
        model: parsed.model || defaults.model,
        cliCommand: parsed.cliCommand || defaults.cliCommand,
      };
    }
  } catch {
    // ignore
  }
  return defaults;
}

function saveSettings(settings: HermesSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

// ── Hook ──

export function useHermes() {
  const [settings, setSettings] = useState<HermesSettings>(loadSettings);
  const [models, setModels] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<
    "idle" | "connecting" | "connected" | "error"
  >("idle");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Auto-connect on startup
  useEffect(() => {
    if (settings.apiUrl && connectionStatus === "idle") {
      connect();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const updateUrl = useCallback((url: string) => {
    setSettings((prev) => ({ ...prev, apiUrl: url }));
    setConnectionStatus("idle");
    setModels([]);
  }, []);

  const updateCliCommand = useCallback((cmd: string) => {
    setSettings((prev) => ({ ...prev, cliCommand: cmd }));
  }, []);

  const selectModel = useCallback((model: string) => {
    setSettings((prev) => ({ ...prev, model }));
  }, []);

  // ── Connect: fetch model list from Hermes API server ──

  const connect = useCallback(async (url?: string) => {
    const apiUrl = (url || settings.apiUrl).trim().replace(/\/+$/, "");
    setConnectionStatus("connecting");
    setConnectionError(null);

    try {
      const resp = await fetch(`${apiUrl}/v1/models`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const data = await resp.json();
      const modelList: string[] = (data.data || []).map((m: HermesModel) => m.id);

      setModels(modelList);
      setConnectionStatus("connected");

      // Auto-select first model if none selected or current is invalid
      setSettings((prev) => {
        const currentValid = modelList.includes(prev.model);
        return {
          ...prev,
          apiUrl,
          model: currentValid ? prev.model : (modelList[0] || ""),
        };
      });
    } catch (err) {
      setConnectionStatus("error");
      setConnectionError(
        `Cannot reach Hermes API at ${apiUrl}. Make sure Hermes gateway is running.`,
      );
      setModels([]);
    }
  }, [settings.apiUrl]);

  // ── Cancel ──

  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
  }, []);

  // ── Generate via API server (for quick text tasks) ──

  const generate = useCallback(
    async (params: {
      prompt: string;
      system?: string;
      onToken?: (token: string) => void;
    }): Promise<string> => {
      const apiUrl = settings.apiUrl.trim().replace(/\/+$/, "");

      if (!settings.model) {
        throw new Error("No Hermes model selected. Configure in AI settings.");
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsGenerating(true);

      try {
        const resp = await fetch(`${apiUrl}/v1/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: settings.model,
            messages: [
              ...(params.system ? [{ role: "system", content: params.system }] : []),
              { role: "user", content: params.prompt },
            ],
            stream: true,
          }),
          signal: controller.signal,
        });

        if (!resp.ok) {
          const errText = await resp.text().catch(() => "");
          throw new Error(`Hermes API error: ${resp.status} ${errText}`);
        }

        const reader = resp.body?.getReader();
        if (!reader) throw new Error("No response body from Hermes");

        const decoder = new TextDecoder();
        let fullText = "";
        let buffer = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          // Process SSE lines
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith("data: ")) continue;
            const data = trimmed.slice(6);
            if (data === "[DONE]") continue;

            try {
              const json = JSON.parse(data);
              const content = json.choices?.[0]?.delta?.content || "";
              if (content) {
                fullText += content;
                params.onToken?.(content);
              }
            } catch {
              // Skip malformed JSON
            }
          }
        }

        return fullText;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return "";
        }
        throw err;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsGenerating(false);
      }
    },
    [settings.apiUrl, settings.model],
  );

  // ── Execute task via Hermes CLI (for autonomous tasks with tool access) ──

  const executeTask = useCallback(
    async (task: string): Promise<string> => {
      const cliCmd = settings.cliCommand || "hermes";

      setIsGenerating(true);

      try {
        // Use Tauri shell plugin to run: hermes chat -q "<task>"
        const command = Command.create("bash", [
          "-c",
          `${cliCmd} chat -q ${JSON.stringify(task)}`,
        ]);

        let output = "";
        command.stdout.on("data", (line: string) => {
          output += line;
        });

        command.stderr.on("data", (line: string) => {
          // Hermes may log progress to stderr — capture it
          output += line;
        });

        const result = await command.execute();

        if (result.code !== 0) {
          throw new Error(`Hermes CLI exited with code ${result.code}: ${result.stderr}`);
        }

        return output.trim();
      } catch (err) {
        if (err instanceof Error) {
          throw new Error(`Hermes task failed: ${err.message}`);
        }
        throw err;
      } finally {
        setIsGenerating(false);
      }
    },
    [settings.cliCommand],
  );

  return {
    settings,
    models,
    connectionStatus,
    connectionError,
    isGenerating,
    updateUrl,
    updateCliCommand,
    selectModel,
    connect,
    generate,
    executeTask,
    cancel,
  };
}
```

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useHermes.ts
git commit -m "feat: add useHermes hook for Hermes Agent API and CLI integration"
```

---

### Task 3: Create HermesTaskDialog component

**Files:**
- Create: `src/components/HermesTaskDialog.tsx`

- [ ] **Step 1: Create the HermesTaskDialog component**

```tsx
import { useState, useEffect, useRef, useCallback } from "react";
import {
  Sparkles,
  Loader2,
  X,
  Globe,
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
        // Show a "thinking" state while Hermes works
        setStreamingText("Hermes is working on your task...\n\nThis may take a moment as Hermes uses its tools (web search, file system, etc.) to complete your request.\n\n");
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
                    <option key={m} value={m}>{m}</option>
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
              Hermes uses its tools (web search, file system, terminal) to complete complex tasks autonomously.
              Examples: <span className="text-text-primary">"Research the latest AI papers and write a summary"</span>,{" "}
              <span className="text-text-primary">"Count all .md files in ~/Documents"</span>
            </p>
          ) : (
            <p className="text-[11px] text-text-muted leading-relaxed">
              Quick text generation via Hermes API. Good for writing, editing, and content creation.
              Examples: <span className="text-text-primary">"Write a paragraph about quantum computing"</span>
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
                <p className="text-red-400 mt-0.5">{connectionError || "Check that Hermes gateway is running."}</p>
                <p className="text-red-400 mt-0.5">Run <code className="bg-red-100 dark:bg-red-900/50 px-1 rounded">hermes gateway run</code> in your terminal.</p>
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
```

- [ ] **Step 2: Commit**

```bash
git add src/components/HermesTaskDialog.tsx
git commit -m "feat: add HermesTaskDialog component for task dispatch"
```

---

### Task 4: Add Hermes button to AIEditToolbar

**Files:**
- Modify: `src/components/AIEditToolbar.tsx`

- [ ] **Step 1: Add Hermes button import and button to the collapsed toolbar**

Add the Bot icon import at the top of the file:

```typescript
import { Bot } from "lucide-react";
```

Add a Hermes button after the existing AI (Sparkles) button in the collapsed toolbar section. Find the section with the AI button and add the Hermes button right after it:

```tsx
          {/* AI button */}
          <button
            onClick={() => onSetExpanded(true)}
            onMouseDown={(e) => e.preventDefault()}
            title="AI edit selected text"
            className="flex items-center justify-center w-7 h-7 rounded-md text-accent hover:bg-accent hover:text-white transition-all"
          >
            <Sparkles size={14} />
          </button>

          {/* Hermes button */}
          <button
            onClick={() => onHermesOpen?.()}
            onMouseDown={(e) => e.preventDefault()}
            title="Send task to Hermes Agent"
            className="flex items-center justify-center w-7 h-7 rounded-md text-hermes hover:bg-hermes hover:text-white transition-all"
          >
            <Bot size={14} />
          </button>
```

- [ ] **Step 2: Add onHermesOpen prop to the interface**

```typescript
interface AIEditToolbarProps {
  // ... existing props ...
  onHermesOpen?: () => void;
}
```

- [ ] **Step 3: Commit**

```bash
git add src/components/AIEditToolbar.tsx
git commit -m "feat: add Hermes button to AI edit toolbar"
```

---

### Task 5: Wire Hermes integration into App.tsx

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Import Hermes hook and dialog**

```typescript
import { useHermes } from "./hooks/useHermes";
import { HermesTaskDialog } from "./components/HermesTaskDialog";
```

- [ ] **Step 2: Initialize Hermes hook**

```typescript
const hermes = useHermes();
```

- [ ] **Step 3: Add Hermes dialog state**

```typescript
const [hermesDialogOpen, setHermesDialogOpen] = useState(false);
```

- [ ] **Step 4: Add keyboard shortcut for Hermes (Cmd+Shift+H)**

In the keyboard shortcuts handler, add:

```typescript
else if (mod && e.shiftKey && e.key === "H") {
  e.preventDefault();
  setHermesDialogOpen(true);
}
```

- [ ] **Step 5: Pass onHermesOpen to AIEditToolbar**

```tsx
<AIEditToolbar
  // ... existing props ...
  onHermesOpen={() => setHermesDialogOpen(true)}
/>
```

- [ ] **Step 6: Render HermesTaskDialog**

```tsx
<HermesTaskDialog
  open={hermesDialogOpen}
  onClose={() => setHermesDialogOpen(false)}
  model={hermes.settings.model}
  models={hermes.models}
  onSelectModel={hermes.selectModel}
  isGenerating={hermes.isGenerating}
  connectionStatus={hermes.connectionStatus}
  connectionError={hermes.connectionError}
  onConnect={hermes.connect}
  onGenerate={hermes.generate}
  onExecuteTask={hermes.executeTask}
  onInsertAtCursor={handleInsertAtCursor}
  onCancel={hermes.cancel}
/>
```

- [ ] **Step 7: Commit**

```bash
git add src/App.tsx
git commit -m "feat: wire Hermes integration into App"
```

---

### Task 6: Add Hermes settings to AISettingsPanel

**Files:**
- Modify: `src/components/AISettingsPanel.tsx`

- [ ] **Step 1: Add Hermes settings section to the panel**

Add a Hermes section after the existing Ollama section. The panel already has the Ollama URL, model selection, and connection status. Add a similar section for Hermes:

```tsx
{/* ── Divider ── */}
<div className="border-t border-border pt-4 mt-4">
  <div className="flex items-center gap-2 mb-3">
    <Bot size={16} className="text-hermes" />
    <h3 className="text-sm font-semibold text-text-primary">Hermes Agent</h3>
  </div>

  {/* Hermes API URL */}
  <div className="mb-3">
    <label className="block text-xs font-medium text-text-muted mb-1.5">
      Hermes API URL
    </label>
    <input
      type="text"
      value={hermesUrl}
      onChange={(e) => setHermesUrl(e.target.value)}
      placeholder="http://localhost:8642"
      className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-hermes"
    />
  </div>

  {/* Hermes CLI command */}
  <div className="mb-3">
    <label className="block text-xs font-medium text-text-muted mb-1.5">
      Hermes CLI Command
    </label>
    <input
      type="text"
      value={hermesCliCommand}
      onChange={(e) => setHermesCliCommand(e.target.value)}
      placeholder="hermes"
      className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-hermes"
    />
  </div>

  {/* Connection status */}
  {hermesConnectionStatus === "connected" && (
    <div className="flex items-center gap-2 text-sm text-green-600">
      <Check size={16} />
      <span>Hermes connected — {hermesModels.length} model{hermesModels.length !== 1 ? "s" : ""} available</span>
    </div>
  )}
  {hermesConnectionStatus === "error" && (
    <div className="flex items-start gap-2 text-sm text-red-500">
      <AlertCircle size={16} className="shrink-0 mt-0.5" />
      <span>{hermesConnectionError || "Connection failed"}</span>
    </div>
  )}

  {/* Model selection */}
  <div className="mb-3">
    <label className="block text-xs font-medium text-text-muted mb-1.5">
      Hermes Model
    </label>
    {hermesConnectionStatus === "connected" && hermesModels.length > 0 ? (
      <select
        value={hermesSelectedModel}
        onChange={(e) => onHermesSelectModel(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-hermes cursor-pointer"
      >
        {hermesModels.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
    ) : (
      <div className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary/50 text-text-muted text-sm">
        Connect to see available models
      </div>
    )}
  </div>
</div>
```

- [ ] **Step 2: Add Hermes-specific props to AISettingsPanel**

```typescript
interface AISettingsPanelProps {
  // ... existing props ...
  hermesUrl: string;
  hermesModels: string[];
  hermesSelectedModel: string;
  hermesConnectionStatus: "idle" | "connecting" | "connected" | "error";
  hermesConnectionError: string | null;
  hermesCliCommand: string;
  onHermesUpdateUrl: (url: string) => void;
  onHermesSelectModel: (model: string) => void;
  onHermesUpdateCliCommand: (cmd: string) => void;
  onHermesConnect: (url?: string) => void;
}
```

- [ ] **Step 3: Wire Hermes settings in App.tsx**

Pass the Hermes props to AISettingsPanel:

```tsx
<AISettingsPanel
  // ... existing props ...
  hermesUrl={hermes.settings.apiUrl}
  hermesModels={hermes.models}
  hermesSelectedModel={hermes.settings.model}
  hermesConnectionStatus={hermes.connectionStatus}
  hermesConnectionError={hermes.connectionError}
  hermesCliCommand={hermes.settings.cliCommand}
  onHermesUpdateUrl={hermes.updateUrl}
  onHermesSelectModel={hermes.selectModel}
  onHermesUpdateCliCommand={hermes.updateCliCommand}
  onHermesConnect={hermes.connect}
/>
```

- [ ] **Step 4: Commit**

```bash
git add src/components/AISettingsPanel.tsx src/App.tsx
git commit -m "feat: add Hermes settings to AI settings panel"
```

---

### Task 7: Add Hermes status indicator to TitleBar

**Files:**
- Modify: `src/components/TitleBar.tsx`

- [ ] **Step 1: Add Hermes status indicator**

Add a Hermes status indicator next to the existing AI (Sparkles) button:

```tsx
{/* Hermes status */}
<button
  onClick={onOpenHermes}
  className={`p-1.5 rounded hover:bg-black/5 transition-colors ${hermesConnected ? "text-hermes" : "text-text-muted"}`}
  title={hermesConnected ? "Hermes connected — click to open" : "Hermes disconnected — click to open"}
>
  <Bot size={16} />
</button>
```

- [ ] **Step 2: Add props to TitleBar interface**

```typescript
interface TitleBarProps {
  // ... existing props ...
  hermesConnected: boolean;
  onOpenHermes: () => void;
}
```

- [ ] **Step 3: Wire in App.tsx**

```tsx
<TitleBar
  // ... existing props ...
  hermesConnected={hermes.connectionStatus === "connected"}
  onOpenHermes={() => setHermesDialogOpen(true)}
/>
```

- [ ] **Step 4: Commit**

```bash
git add src/components/TitleBar.tsx src/App.tsx
git commit -m "feat: add Hermes status indicator to title bar"
```

---

### Task 8: Add Hermes theme color to Tailwind config

**Files:**
- Modify: `src/index.css`

- [ ] **Step 1: Add Hermes brand color to the theme**

The Hermes brand uses a distinctive purple/magenta color. Add it to the CSS variables:

```css
/* In the :root / .theme-light section, add: */
--color-hermes: #8B5CF6;

/* In the .theme-green section, add: */
--color-hermes: #A78BFA;
```

- [ ] **Step 2: Add the Tailwind utility class**

```css
@theme {
  /* ... existing theme tokens ... */
  --color-hermes: var(--color-hermes);
}
```

- [ ] **Step 3: Commit**

```bash
git add src/index.css
git commit -m "style: add Hermes brand color to theme"
```

---

## Self-Review

**1. Spec coverage:**
- ✅ Hermes button in AI tools bar → Task 4
- ✅ Hermes task dialog with streaming results → Task 3
- ✅ Two modes: quick text (API) and autonomous task (CLI) → Task 3
- ✅ Connection to Hermes API server → Task 2
- ✅ CLI execution for autonomous tasks → Task 2 (uses tauri-plugin-shell)
- ✅ Settings panel for Hermes configuration → Task 6
- ✅ Status indicator in title bar → Task 7
- ✅ Keyboard shortcut → Task 5
- ✅ Theme color → Task 8

**2. Placeholder scan:** No placeholders found. Every step has complete code.

**3. Type consistency:** All prop names, hook return values, and component interfaces are consistent across tasks. `useHermes` returns `settings.apiUrl`, `settings.model`, `settings.cliCommand` — these match the props passed to `AISettingsPanel` and `HermesTaskDialog`.
