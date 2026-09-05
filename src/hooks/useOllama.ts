import { useState, useCallback, useEffect, useRef } from "react";

// ── Types ──

interface OllamaModel {
  name: string;
  size?: number;
  modified_at?: string;
}

export type WebSearchProvider = "duckduckgo" | "ollama";

export interface OllamaChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OllamaGenerateParams {
  prompt: string;
  system?: string;
  messages?: OllamaChatMessage[];
  onToken?: (token: string) => void;
}

interface OllamaSettings {
  url: string;
  model: string;
  webSearchEnabled: boolean;
  apiKey: string;
  webSearchProvider: WebSearchProvider;
}

// ── Persistence ──

const SETTINGS_KEY = "capyedit-ollama-settings";

function loadSettings(): OllamaSettings {
  const defaultUrl = "http://localhost:11434";
  if (typeof window === "undefined") {
    return { url: defaultUrl, model: "", webSearchEnabled: false, apiKey: "", webSearchProvider: "duckduckgo" };
  }
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        url: parsed.url || defaultUrl,
        model: parsed.model || "",
        webSearchEnabled: parsed.webSearchEnabled ?? false,
        apiKey: parsed.apiKey || "",
        webSearchProvider: parsed.webSearchProvider === "ollama" ? "ollama" : "duckduckgo",
      };
    }
  } catch {
    // ignore
  }
  return { url: defaultUrl, model: "", webSearchEnabled: false, apiKey: "", webSearchProvider: "duckduckgo" };
}

function saveSettings(settings: OllamaSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

// ── Hook ──

export function useOllama() {
  const [settings, setSettings] = useState<OllamaSettings>(loadSettings);
  const [models, setModels] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<
    "idle" | "connecting" | "connected" | "error"
  >("idle");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Keep a ref of current settings so auto-connect reads the latest URL
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Persist settings whenever they change
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Auto-connect on startup if a URL is configured
  useEffect(() => {
    if (settingsRef.current.url && connectionStatus === "idle") {
      connect();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const updateUrl = useCallback((url: string) => {
    setSettings((prev) => ({ ...prev, url }));
    setConnectionStatus("idle");
    setModels([]);
  }, []);

  const selectModel = useCallback((model: string) => {
    setSettings((prev) => ({ ...prev, model }));
  }, []);

  // ── Toggle web search ──

  const toggleWebSearch = useCallback(() => {
    setSettings((prev) => ({ ...prev, webSearchEnabled: !prev.webSearchEnabled }));
  }, []);

  const updateApiKey = useCallback((apiKey: string) => {
    setSettings((prev) => ({ ...prev, apiKey }));
  }, []);

  const setWebSearchProvider = useCallback((provider: WebSearchProvider) => {
    setSettings((prev) => ({ ...prev, webSearchProvider: provider }));
  }, []);

  // ── Connect: fetch model list from Ollama ──

  const connect = useCallback(async (url?: string) => {
    const apiUrl = (url || settings.url).trim().replace(/\/+$/, "");
    setConnectionStatus("connecting");
    setConnectionError(null);

    try {
      const resp = await fetch(`${apiUrl}/api/tags`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5000),
      });

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const data = await resp.json();
      const modelList: string[] = (data.models || []).map((m: OllamaModel) => m.name);

      setModels(modelList);
      setConnectionStatus("connected");

      // Auto-select first model if none selected or current is invalid
      setSettings((prev) => {
        const currentValid = modelList.includes(prev.model);
        return {
          ...prev,
          url: apiUrl,
          model: currentValid ? prev.model : (modelList[0] || ""),
        };
      });
    } catch (err) {
      setConnectionStatus("error");
      setConnectionError(
        `Cannot reach Ollama at ${apiUrl}. Make sure Ollama is running.`,
      );
      setModels([]);
    }
  }, [settings.url]);

  // ── Web search via Ollama web search API ──

  const ollamaSearchWeb = useCallback(async (query: string): Promise<string> => {
    const key = settingsRef.current.apiKey.trim();
    if (!key) return "";
    try {
      const resp = await fetch("https://ollama.com/api/web_search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${key}`,
        },
        body: JSON.stringify({ query, max_results: 5 }),
        signal: AbortSignal.timeout(15000),
      });
      if (!resp.ok) return "";

      const data = await resp.json();
      const results: { title?: string; url?: string; content?: string }[] = data.results || [];
      if (results.length === 0) return "";

      return results
        .map((r, i) => {
          const title = r.title ? r.title : "(untitled)";
          const url = r.url ? `\nURL: ${r.url}` : "";
          const content = r.content ? `\n${r.content}` : "";
          return `[${i + 1}] ${title}${url}${content}`;
        })
        .join("\n\n");
    } catch {
      return "";
    }
  }, []);

  // ── Web fetch via Ollama web fetch API ──

  const webFetch = useCallback(async (url: string): Promise<string> => {
    const key = settingsRef.current.apiKey.trim();
    if (!key) return "";
    try {
      const resp = await fetch("https://ollama.com/api/web_fetch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${key}`,
        },
        body: JSON.stringify({ url }),
        signal: AbortSignal.timeout(15000),
      });
      if (!resp.ok) return "";

      const data = await resp.json();
      const parts: string[] = [];
      if (data.title) parts.push(`Title: ${data.title}`);
      if (data.content) parts.push(data.content);
      return parts.join("\n\n").trim();
    } catch {
      return "";
    }
  }, []);

  // ── Web search via DuckDuckGo Instant Answer API (fallback) ──

  const duckDuckGoSearch = useCallback(async (query: string): Promise<string> => {
    try {
      const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
      const resp = await fetch(url, {
        method: "GET",
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) return "";

      const data = await resp.json();
      const parts: string[] = [];

      // Primary abstract (Wikipedia/other source summary)
      if (data.AbstractText) {
        parts.push(data.AbstractText);
        if (data.AbstractURL) {
          parts.push(`(Source: ${data.AbstractURL})`);
        }
      }

      // Direct answer
      if (data.Answer) {
        parts.push(`Answer: ${data.Answer}`);
      }

      // Definition
      if (data.Definition) {
        parts.push(`Definition: ${data.Definition}`);
      }

      // Related topics — extract text snippets
      if (Array.isArray(data.RelatedTopics) && parts.length < 3) {
        const snippets: string[] = [];
        for (const topic of data.RelatedTopics) {
          if (snippets.length >= 5) break;
          if (topic.Text) {
            snippets.push(topic.Text);
          } else if (Array.isArray(topic.Topics)) {
            // Nested related topics
            for (const sub of topic.Topics) {
              if (snippets.length >= 5) break;
              if (sub.Text) snippets.push(sub.Text);
            }
          }
        }
        if (snippets.length > 0) {
          parts.push(snippets.join("\n"));
        }
      }

      return parts.join("\n\n").trim();
    } catch {
      return "";
    }
  }, []);

  // ── Web search: route to the configured provider ──

  const searchWeb = useCallback(
    async (query: string): Promise<string> => {
      const provider = settingsRef.current.webSearchProvider;
      if (provider === "ollama") {
        const result = await ollamaSearchWeb(query);
        if (result) return result;
        // Fall back to DuckDuckGo if Ollama search returned nothing
        return duckDuckGoSearch(query);
      }
      return duckDuckGoSearch(query);
    },
    [ollamaSearchWeb, duckDuckGoSearch],
  );

  // ── Cancel: abort the ongoing generate request ──

  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
  }, []);

  // ── Chat: send prompt / messages to Ollama and get response ──

  const generate = useCallback(
    async (params: OllamaGenerateParams): Promise<string> => {
      const apiUrl = settings.url.trim().replace(/\/+$/, "");

      if (!settings.model) {
        throw new Error("No model selected. Open AI settings and choose a model.");
      }

      // Abort any previous request
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsGenerating(true);

      try {
        let systemPrompt = params.system || "";
        let promptToSend = params.prompt;

        // If web search enabled, augment context
        if (settings.webSearchEnabled) {
          const query = params.prompt.trim() || params.messages?.slice(-1)[0]?.content || "";
          if (query) {
            try {
              const searchResults = await searchWeb(query);
              if (searchResults) {
                const searchContext = `[Web Search Results]:\n${searchResults}\n\nUse the above search results if helpful.`;
                systemPrompt = systemPrompt ? `${systemPrompt}\n\n${searchContext}` : searchContext;
              }
            } catch {
              // Ignore search failures and continue
            }
          }
        }

        const isChatMode = Array.isArray(params.messages) && params.messages.length > 0;
        const endpoint = isChatMode ? `${apiUrl}/api/chat` : `${apiUrl}/api/generate`;

        let requestBody: Record<string, any>;
        if (isChatMode) {
          const chatMessages: OllamaChatMessage[] = [];
          if (systemPrompt) {
            chatMessages.push({ role: "system", content: systemPrompt });
          }
          chatMessages.push(...(params.messages || []));

          requestBody = {
            model: settings.model,
            messages: chatMessages,
            stream: true,
          };
        } else {
          requestBody = {
            model: settings.model,
            prompt: promptToSend,
            system: systemPrompt,
            stream: true,
          };
        }

        const resp = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });

        if (!resp.ok) {
          const errText = await resp.text().catch(() => "");
          throw new Error(`Ollama error: ${resp.status} ${errText}`);
        }

        const reader = resp.body?.getReader();
        if (!reader) throw new Error("No response body from Ollama");

        const decoder = new TextDecoder();
        let fullText = "";
        let buffer = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          // Process complete JSON lines
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const json = JSON.parse(trimmed);
              const token = json.message?.content ?? json.response ?? "";
              if (token) {
                fullText += token;
                params.onToken?.(token);
              }
              if (json.error) {
                throw new Error(json.error);
              }
            } catch (e) {
              if (e instanceof Error && e.message.includes("Ollama")) throw e;
              // Skip malformed JSON fragments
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
    [settings.url, settings.model, settings.webSearchEnabled, searchWeb],
  );

  return {
    settings,
    models,
    connectionStatus,
    connectionError,
    isGenerating,
    updateUrl,
    selectModel,
    toggleWebSearch,
    updateApiKey,
    setWebSearchProvider,
    connect,
    generate,
    searchWeb,
    webFetch,
    cancel,
  };
}