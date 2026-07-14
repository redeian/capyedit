import { useState, useCallback, useEffect, useRef } from "react";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";

// ── Types ──

interface HermesSettings {
  apiUrl: string;
  model: string;
  cliCommand: string;
  apiKey: string;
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
  const defaults = { apiUrl: "http://localhost:8642", model: "", cliCommand: "hermes", apiKey: "" };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        apiUrl: parsed.apiUrl || defaults.apiUrl,
        model: parsed.model || defaults.model,
        cliCommand: parsed.cliCommand || defaults.cliCommand,
        apiKey: parsed.apiKey || defaults.apiKey,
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

  // Keep a ref of current settings so auto-connect reads the latest values
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Auto-connect on startup if URL and API key are configured
  useEffect(() => {
    if (settingsRef.current.apiUrl && settingsRef.current.apiKey && connectionStatus === "idle") {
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

  const updateApiKey = useCallback((key: string) => {
    setSettings((prev) => ({ ...prev, apiKey: key }));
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
        throw new Error("Authentication failed. Check your Hermes API key.");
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
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (settings.apiKey) {
          headers["Authorization"] = `Bearer ${settings.apiKey}`;
        }

        const resp = await tauriFetch(`${apiUrl}/v1/chat/completions`, {
          method: "POST",
          headers,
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

        const resp = await tauriFetch(`${apiUrl}/v1/chat/completions`, {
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
    updateCliCommand,
    updateApiKey,
    selectModel,
    connect,
    generate,
    executeTask,
    cancel,
  };
}
