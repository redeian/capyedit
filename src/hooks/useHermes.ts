import { useState, useCallback, useEffect, useRef } from "react";

import { Command } from "@tauri-apps/plugin-shell";

// ── Types ──

type HermesMode = "api" | "cli";

interface HermesSettings {
  apiUrl: string;
  model: string;
  cliCommand: string;
  cliPath: string;
  apiKey: string;
  mode: HermesMode;
}

interface HermesModel {
  id: string;
  object: string;
  created: number;
  owned_by: string;
}

// A single chat message in a conversation. Used to carry the full history so
// follow-up questions stay in the same Hermes session.
export interface HermesChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

// ── Persistence ──

const SETTINGS_KEY = "capyedit-hermes-settings";

function loadSettings(): HermesSettings {
  const defaults = { apiUrl: "http://127.0.0.1:8643", model: "", cliCommand: "hermes", cliPath: "", apiKey: "", mode: "api" as HermesMode };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        apiUrl: parsed.apiUrl || defaults.apiUrl,
        model: parsed.model || defaults.model,
        cliCommand: parsed.cliCommand || defaults.cliCommand,
        cliPath: parsed.cliPath || defaults.cliPath,
        apiKey: parsed.apiKey || defaults.apiKey,
        mode: (parsed.mode === "cli" ? "cli" : "api") as HermesMode,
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

// ── Helpers ──

/**
 * Escape a string for safe use as a single-quoted shell argument.
 * The strategy: wrap in single quotes, and embed any single quote
 * as `'\''` (end quote, escaped quote, reopen quote).
 */
function shellEscape(s: string): string {
  return `'${s.replace(/'/g, "'\\''")}'`;
}

/**
 * Prefix that sets PATH to include common Hermes install locations.
 * macOS GUI apps don't inherit the user's shell PATH, so we set it explicitly.
 * $HOME is always available, even in bundled apps.
 */
const PATH_PREFIX =
  'export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH";';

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

  // Keep a ref of current settings so auto-connect reads the latest values
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Auto-connect on startup when in API mode (Hermes gateway). The gateway
  // listens on http://127.0.0.1:8642 by default; connect() health-checks it
  // so it can tell the user to start it if it isn't running yet.
  useEffect(() => {
    if (
      settingsRef.current.mode === "api" &&
      settingsRef.current.apiUrl &&
      connectionStatus === "idle"
    ) {
      connect();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const updateUrl = useCallback((url: string) => {
    setSettings((prev) => ({ ...prev, apiUrl: url }));
    setConnectionStatus("idle");
    setModels([]);
  }, []);

  const updateMode = useCallback((mode: HermesMode) => {
    setSettings((prev) => ({ ...prev, mode }));
    if (mode === "cli") {
      // In CLI mode, check if hermes is available
      checkCli();
    } else {
      setConnectionStatus("idle");
    }
  }, []);

  const updateCliCommand = useCallback((cmd: string) => {
    setSettings((prev) => ({ ...prev, cliCommand: cmd }));
  }, []);

  const updateCliPath = useCallback((path: string) => {
    setSettings((prev) => ({ ...prev, cliPath: path }));
  }, []);

  // ── Detect Hermes binary path ──

  const detectCliPath = useCallback(async (): Promise<string | null> => {
    try {
      const command = Command.create("hermes-cli", ["-c", `${PATH_PREFIX} command -v hermes 2>/dev/null`]);
      const output = await command.execute();
      if (output.code === 0) {
        const path = output.stdout.trim();
        if (path) {
          setSettings((prev) => ({ ...prev, cliPath: path }));
          return path;
        }
      }
    } catch {
      // ignore
    }
    return null;
  }, []);

  const updateApiKey = useCallback((key: string) => {
    setSettings((prev) => ({ ...prev, apiKey: key }));
  }, []);

  const selectModel = useCallback((model: string) => {
    setSettings((prev) => ({ ...prev, model }));
  }, []);

  // ── Check CLI availability ──

  const checkCli = useCallback(async () => {
    setConnectionStatus("connecting");
    setConnectionError(null);

    // Use explicit path if set, otherwise rely on PATH prefix
    const cliPath = settingsRef.current.cliPath.trim();
    const hermesBin = cliPath || "hermes";
    const cmdPrefix = cliPath ? "" : `${PATH_PREFIX} `;

    try {
      const command = Command.create("hermes-cli", ["-c", `${cmdPrefix}${hermesBin} --version`]);
      const output = await command.execute();

      if (output.code === 0) {
        const version = output.stdout.trim() || output.stderr.trim() || "available";
        setModels([`hermes CLI (${version})`]);
        setConnectionStatus("connected");
      } else {
        throw new Error(`Exit code ${output.code}: ${output.stderr || "unknown error"}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConnectionStatus("error");
      setConnectionError(
        `Hermes CLI not found. Make sure "hermes" is installed.` +
        `\n(${msg})` +
        "\nInstall: curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash",
      );
      setModels([]);
    }
  }, []);

  // ── Connect: talk to the Hermes gateway (OpenAI-compatible API server) ──
  // The gateway is started with `hermes gateway` and listens on
  // http://127.0.0.1:8642 (OpenAI format). We health-check it first so we can
  // tell the user to start it, then fetch /v1/models (which needs the
  // API_SERVER_KEY bearer token) to list available model aliases.
  const connect = useCallback(async (url?: string) => {
    // If in CLI mode, check CLI instead
    if (settingsRef.current.mode === "cli") {
      await checkCli();
      return;
    }

    const apiUrl = (url || settings.apiUrl)
      .trim()
      .replace(/\/+$/, "")
      // The gateway binds to 127.0.0.1 (IPv4). Normalize "localhost" so the
      // HTTP client doesn't try IPv6 (::1) first and fail to connect.
      .replace("localhost", "127.0.0.1");
    setConnectionStatus("connecting");
    setConnectionError(null);

    // 1) Health probe (public, no auth) — separates "gateway not running"
    //    from an authentication problem.
    try {
      const healthResp = await fetch(`${apiUrl}/v1/health`, {
        method: "GET",
        signal: AbortSignal.timeout(5000),
      });
      if (!healthResp.ok) throw new Error(`health HTTP ${healthResp.status}`);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setConnectionStatus("error");
      setConnectionError(
        `Hermes gateway is not reachable at ${apiUrl}. Start it with:\n\n` +
        `  hermes gateway\n\n` +
        `(requires API_SERVER_ENABLED=true and API_SERVER_KEY in ~/.hermes/.env)\n\n` +
        `Detail: ${detail}`, 
      );
      setModels([]);
      return;
    }

    // 2) Fetch the model catalog (needs the gateway's bearer key).
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (settings.apiKey) {
        headers["Authorization"] = `Bearer ${settings.apiKey}`;
      }

      const resp = await fetch(`${apiUrl}/v1/models`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(5000),
      });

      if (resp.status === 401 || resp.status === 403) {
        setConnectionStatus("error");
        setConnectionError(
          `Hermes gateway requires the API key. Enter the same API_SERVER_KEY ` +
          `you set for the gateway (in ~/.hermes/.env).`,
        );
        setModels([]);
        return;
      }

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
        `Failed to load models from Hermes gateway (${apiUrl}). ` +
        (err instanceof Error ? err.message : String(err)),
      );
      setModels([]);
    }
  }, [settings.apiUrl, checkCli]);

  // ── Cancel ──

  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
  }, []);

  // ── Generate via CLI (hermes -z) ──

  const generateViaCli = useCallback(
    async (params: {
      prompt: string;
      system?: string;
      messages?: HermesChatMessage[];
      onToken?: (token: string) => void;
    }): Promise<string> => {
      // Build the full prompt (system + user). If a conversation history is
      // provided, serialize it so the CLI keeps the same session context.
      let fullPrompt = params.prompt;
      if (params.messages && params.messages.length) {
        fullPrompt = params.messages
          .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
          .join("\n\n");
      }
      if (params.system) {
        fullPrompt = `${params.system}\n\n${fullPrompt}`;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsGenerating(true);

      try {
        // Use hermes -z for scripted one-shot via sh -c
        const cliPath = settingsRef.current.cliPath.trim();
        const hermesBin = cliPath || "hermes";
        const cmdPrefix = cliPath ? "" : `${PATH_PREFIX} `;
        const shellCmd = `${cmdPrefix}${hermesBin} -z ${shellEscape(fullPrompt)}`;
        const command = Command.create("hermes-cli", ["-c", shellCmd]);
        const output = await command.execute();

        if (controller.signal.aborted) {
          return "";
        }

        if (output.code !== 0) {
          const stderr = output.stderr?.trim() || `exit code ${output.code}`;
          throw new Error(`Hermes CLI error: ${stderr}`);
        }

        const result = output.stdout?.trim() || "";

        // Simulate streaming by yielding the full result in one chunk
        if (result) {
          params.onToken?.(result);
        }

        return result;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return "";
        }
        // Ensure we always throw a proper Error with a useful message
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[Hermes CLI] generateViaCli failed:", msg, err);
        throw new Error(`Hermes CLI error: ${msg}`);
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsGenerating(false);
      }
    },
    [],
  );

  // ── Generate via API server (for quick text tasks) ──

  const generate = useCallback(
    async (params: {
      prompt: string;
      system?: string;
      messages?: HermesChatMessage[];
      onToken?: (token: string) => void;
    }): Promise<string> => {
      // Route to CLI mode if active
      if (settingsRef.current.mode === "cli") {
        return generateViaCli(params);
      }

      const apiUrl = settings.apiUrl.trim().replace(/\/+$/, "");

      if (!settings.model) {
        throw new Error("No Hermes model selected. Configure in AI settings.");
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsGenerating(true);

      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (settings.apiKey) {
          headers["Authorization"] = `Bearer ${settings.apiKey}`;
        }

        // Use the full conversation history when provided, otherwise fall back
        // to a single user prompt.
        const messages: HermesChatMessage[] = params.messages
          ? [
              ...(params.system ? [{ role: "system" as const, content: params.system }] : []),
              ...params.messages,
            ]
          : [
              ...(params.system ? [{ role: "system" as const, content: params.system }] : []),
              { role: "user" as const, content: params.prompt },
            ];

        const resp = await fetch(`${apiUrl}/v1/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: settings.model,
            messages,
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
    [settings.apiUrl, settings.model, generateViaCli],
  );

  // ── Execute task via Hermes API server (for autonomous tasks with tool access) ──

  const executeTask = useCallback(
    async (task: string): Promise<string> => {
      const apiUrl = settings.apiUrl.trim().replace(/\/+$/, "");

      if (!settings.model) {
        throw new Error("No Hermes model selected. Configure in AI settings.");
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsGenerating(true);

      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (settings.apiKey) {
          headers["Authorization"] = `Bearer ${settings.apiKey}`;
        }

        const resp = await fetch(`${apiUrl}/v1/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: settings.model,
            messages: [
              {
                role: "system",
                content: `You are Hermes, an autonomous AI agent with full tool access. Complete the following task using your available tools (web search, file system, terminal, etc.). Return the complete result.`,
              },
              { role: "user", content: task },
            ],
            stream: false,
          }),
          signal: controller.signal,
        });

        if (!resp.ok) {
          const errText = await resp.text().catch(() => "");
          throw new Error(`Hermes API error: ${resp.status} ${errText}`);
        }

        const data = await resp.json();
        const content = data.choices?.[0]?.message?.content || "";
        return content.trim();
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return "";
        }
        if (err instanceof Error) {
          throw new Error(`Hermes task failed: ${err.message}`);
        }
        throw err;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsGenerating(false);
      }
    },
    [settings.apiUrl, settings.model, settings.apiKey],
  );

  return {
    settings,
    models,
    connectionStatus,
    connectionError,
    isGenerating,
    updateUrl,
    updateMode,
    updateCliCommand,
    updateCliPath,
    updateApiKey,
    selectModel,
    connect,
    checkCli,
    detectCliPath,
    generate,
    generateViaCli,
    executeTask,
    cancel,
  };
}
