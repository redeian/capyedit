import { useState, useEffect, useRef, memo } from "react";
import {
  X,
  RefreshCw,
  AlertCircle,
  Loader2,
  Sparkles,
  Bot,
  Terminal,
  Globe,
  Search,
} from "lucide-react";
import { AnimatedPresence } from "./AnimatedPresence";

interface AISettingsPanelProps {
  open: boolean;
  onClose: () => void;
  url: string;
  models: string[];
  selectedModel: string;
  connectionStatus: "idle" | "connecting" | "connected" | "error";
  connectionError: string | null;
  onUpdateUrl: (url: string) => void;
  onSelectModel: (model: string) => void;
  onConnect: (url?: string) => void;
  // Hermes-specific props
  hermesUrl: string;
  hermesModels: string[];
  hermesSelectedModel: string;
  hermesConnectionStatus: "idle" | "connecting" | "connected" | "error";
  hermesConnectionError: string | null;
  hermesCliPath: string;
  hermesApiKey: string;
  hermesMode: "api" | "cli";
  onHermesUpdateUrl: (url: string) => void;
  onHermesSelectModel: (model: string) => void;
  onHermesUpdateCliPath: (path: string) => void;
  onHermesUpdateApiKey: (key: string) => void;
  onHermesConnect: (url?: string) => void;
  onHermesUpdateMode: (mode: "api" | "cli") => void;
  onHermesDetectPath: () => Promise<string | null>;
}

const CATEGORIES = [
  { id: "ollama" as const, label: "Ollama", icon: Sparkles },
  { id: "hermes" as const, label: "Hermes Agent", icon: Bot },
];
type CategoryId = (typeof CATEGORIES)[number]["id"];

function ConnectionBadge({
  status,
  error,
}: {
  status: "idle" | "connecting" | "connected" | "error";
  error?: string | null;
}) {
  if (status === "connected") {
    return (
      <div className="flex items-center gap-1.5 text-xs font-medium text-green-600">
        <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
        <span>Connected</span>
      </div>
    );
  }
  if (status === "connecting") {
    return (
      <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
        <Loader2 size={12} className="animate-spin" />
        <span>Connecting…</span>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="flex items-center gap-1.5 text-xs font-medium text-red-500" title={error ?? undefined}>
        <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
        <span>Offline</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
      <span className="w-1.5 h-1.5 rounded-full bg-text-muted/40" />
      <span>Idle</span>
    </div>
  );
}

function SettingRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-text-muted">{label}</label>
      {children}
    </div>
  );
}

export const AISettingsPanel = memo(function AISettingsPanel({
  open,
  onClose,
  url,
  models,
  selectedModel,
  connectionStatus,
  connectionError,
  onUpdateUrl,
  onSelectModel,
  onConnect,
  hermesUrl,
  hermesModels,
  hermesSelectedModel,
  hermesConnectionStatus,
  hermesConnectionError,
  hermesCliPath,
  hermesApiKey,
  hermesMode,
  onHermesUpdateUrl,
  onHermesSelectModel,
  onHermesUpdateCliPath,
  onHermesUpdateApiKey,
  onHermesConnect,
  onHermesUpdateMode,
  onHermesDetectPath,
}: AISettingsPanelProps) {
  const [localUrl, setLocalUrl] = useState(url);
  const [localHermesUrl, setLocalHermesUrl] = useState(hermesUrl);
  const [localHermesPath, setLocalHermesPath] = useState(hermesCliPath);
  const [localHermesApiKey, setLocalHermesApiKey] = useState(hermesApiKey);
  const [localHermesMode, setLocalHermesMode] = useState(hermesMode);
  const [detecting, setDetecting] = useState(false);
  const [category, setCategory] = useState<CategoryId>("ollama");
  const [query, setQuery] = useState("");
  const urlInputRef = useRef<HTMLInputElement>(null);
  const hermesUrlInputRef = useRef<HTMLInputElement>(null);

  // Sync local URL when panel opens
  useEffect(() => {
    if (open) {
      setLocalUrl(url);
      setLocalHermesUrl(hermesUrl);
      setLocalHermesPath(hermesCliPath);
      setLocalHermesApiKey(hermesApiKey);
      setLocalHermesMode(hermesMode);
      setCategory("ollama");
      setQuery("");
      // Auto-connect if not yet connected
      if (connectionStatus === "idle") {
        onConnect(url);
      }
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus URL input on open / category switch
  useEffect(() => {
    if (!open) return;
    setTimeout(() => {
      if (category === "ollama") {
        urlInputRef.current?.focus();
      } else if (localHermesMode === "api") {
        hermesUrlInputRef.current?.focus();
      }
    }, 50);
  }, [open, category, localHermesMode]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  const handleConnect = () => {
    onUpdateUrl(localUrl.trim());
    onConnect(localUrl.trim());
  };

  const filteredCategories = CATEGORIES.filter((c) =>
    c.label.toLowerCase().includes(query.toLowerCase()),
  );

  const inputClass =
    "w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-accent";
  const selectClass =
    "w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-accent cursor-pointer";
  const placeholderClass =
    "w-full px-3 py-2 rounded-lg border border-border bg-bg-primary/50 text-text-muted text-sm";
  const btnPrimaryClass =
    "px-3 py-2 rounded-lg text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-1.5 shrink-0 active:scale-[0.97]";
  const btnSecondaryClass =
    "px-3 py-2 rounded-lg bg-black/5 text-text-muted hover:bg-black/10 hover:text-text-primary text-sm font-medium transition-colors flex items-center justify-center gap-1.5 active:scale-[0.97]";

  return (
    <AnimatedPresence open={open} origin="center">
      <div className="fixed inset-0 z-50 flex bg-bg-primary">
        {/* Sidebar */}
        <aside className="w-60 bg-bg-sidebar border-r border-border flex flex-col shrink-0">
        <div className="px-4 pt-4 pb-3">
          <div className="flex items-center justify-between px-1 mb-3">
            <h2 className="text-lg font-semibold text-text-primary">Settings</h2>
          </div>
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary text-xs outline-none focus:border-accent"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5">
          {filteredCategories.map((cat) => {
            const Icon = cat.icon;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-left transition-colors ${
                  active
                    ? "bg-accent/10 text-accent"
                    : "text-text-primary hover:bg-black/5"
                }`}
              >
                <Icon size={16} />
                <span>{cat.label}</span>
                {cat.id === "ollama" && connectionStatus === "connected" && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full bg-green-500" />
                )}
                {cat.id === "hermes" && hermesConnectionStatus === "connected" && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full bg-green-500" />
                )}
              </button>
            );
          })}
          {filteredCategories.length === 0 && (
            <p className="px-2.5 py-2 text-xs text-text-muted">No results</p>
          )}
        </nav>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full text-text-muted hover:bg-black/5 transition-colors active:scale-[0.97]"
          title="Close (Esc)"
        >
          <X size={18} />
        </button>

        <div className="max-w-2xl mx-auto px-8 py-8">
          {category === "ollama" && (
            <section className="space-y-6">
              <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                      <Sparkles size={20} className="text-accent" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-text-primary">Ollama</h3>
                      <p className="text-xs text-text-muted">Local large language model server</p>
                    </div>
                  </div>
                  <ConnectionBadge status={connectionStatus} error={connectionError} />
                </div>

                <div className="p-5 space-y-5">
                  <SettingRow label="Server URL">
                    <div className="flex gap-2">
                      <input
                        ref={urlInputRef}
                        type="text"
                        value={localUrl}
                        onChange={(e) => setLocalUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleConnect();
                        }}
                        placeholder="http://localhost:11434"
                        className={inputClass}
                      />
                      <button
                        onClick={handleConnect}
                        disabled={connectionStatus === "connecting"}
                        className={`${btnPrimaryClass} bg-accent`}
                      >
                        {connectionStatus === "connecting" ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <RefreshCw size={14} />
                        )}
                        {connectionStatus === "connecting" ? "Connecting…" : "Connect"}
                      </button>
                    </div>
                  </SettingRow>

                  <SettingRow label="Model">
                    {connectionStatus === "connected" && models.length > 0 ? (
                      <select
                        value={selectedModel}
                        onChange={(e) => onSelectModel(e.target.value)}
                        className={selectClass}
                      >
                        {models.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className={placeholderClass}>
                        {connectionStatus === "connected"
                          ? "No models found. Pull a model with `ollama pull <name>`."
                          : "Connect to see available models"}
                      </div>
                    )}
                  </SettingRow>

                  {connectionStatus === "error" && connectionError && (
                    <div className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 p-3">
                      <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-500" />
                      <p className="text-xs text-red-500 whitespace-pre-wrap break-words">{connectionError}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="text-xs text-text-muted leading-relaxed px-1 space-y-2">
                <p className="font-medium text-text-primary">How to use Ollama</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Install & run{" "}
                    <a href="https://ollama.com" target="_blank" rel="noopener" className="text-accent underline">
                      Ollama
                    </a>
                  </li>
                  <li>
                    Pull a model:{" "}
                    <code className="text-text-primary bg-black/5 px-1 rounded">ollama pull llama3.2</code>
                  </li>
                  <li>Click Connect above</li>
                  <li>Select text in the editor → the AI edit toolbar appears</li>
                </ol>
              </div>
            </section>
          )}

          {category === "hermes" && (
            <section className="space-y-6">
              <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-hermes/10 flex items-center justify-center">
                      <Bot size={20} className="text-hermes" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-text-primary">Hermes Agent</h3>
                      <p className="text-xs text-text-muted">Autonomous AI agent integration</p>
                    </div>
                  </div>
                  <ConnectionBadge status={hermesConnectionStatus} error={hermesConnectionError} />
                </div>

                <div className="p-5 space-y-5">
                  <SettingRow label="Connection Mode">
                    <div className="flex gap-1.5 bg-black/5 rounded-lg p-1">
                      <button
                        onClick={() => {
                          setLocalHermesMode("api");
                          onHermesUpdateMode("api");
                        }}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          localHermesMode === "api"
                            ? "bg-surface text-hermes shadow-sm border border-hermes/20"
                            : "text-text-muted hover:text-text-primary"
                        }`}
                      >
                        <Globe size={13} />
                        <span>API Server</span>
                      </button>
                      <button
                        onClick={() => {
                          setLocalHermesMode("cli");
                          onHermesUpdateMode("cli");
                        }}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          localHermesMode === "cli"
                            ? "bg-surface text-hermes shadow-sm border border-hermes/20"
                            : "text-text-muted hover:text-text-primary"
                        }`}
                      >
                        <Terminal size={13} />
                        <span>CLI</span>
                      </button>
                    </div>
                  </SettingRow>

                  {localHermesMode === "api" && (
                    <>
                      <SettingRow label="Hermes API URL">
                        <div className="flex gap-2">
                          <input
                            ref={hermesUrlInputRef}
                            type="text"
                            value={localHermesUrl}
                            onChange={(e) => setLocalHermesUrl(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                onHermesUpdateUrl(localHermesUrl.trim());
                                onHermesUpdateApiKey(localHermesApiKey.trim());
                                onHermesConnect(localHermesUrl.trim());
                              }
                            }}
                            placeholder="http://localhost:8642"
                            className={inputClass}
                          />
                          <button
                            onClick={() => {
                              onHermesUpdateUrl(localHermesUrl.trim());
                              onHermesUpdateApiKey(localHermesApiKey.trim());
                              onHermesConnect(localHermesUrl.trim());
                            }}
                            disabled={hermesConnectionStatus === "connecting"}
                            className={`${btnPrimaryClass} bg-hermes`}
                          >
                            {hermesConnectionStatus === "connecting" ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <RefreshCw size={14} />
                            )}
                            {hermesConnectionStatus === "connecting" ? "Connecting…" : "Connect"}
                          </button>
                        </div>
                      </SettingRow>

                      <SettingRow label="Hermes API Key">
                        <input
                          type="password"
                          value={localHermesApiKey}
                          onChange={(e) => setLocalHermesApiKey(e.target.value)}
                          onBlur={() => onHermesUpdateApiKey(localHermesApiKey.trim())}
                          placeholder="API_SERVER_KEY from your Hermes .env"
                          className={inputClass}
                        />
                      </SettingRow>
                    </>
                  )}

                  {localHermesMode === "cli" && (
                    <SettingRow label="Hermes Binary Path">
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={localHermesPath}
                          onChange={(e) => setLocalHermesPath(e.target.value)}
                          onBlur={() => onHermesUpdateCliPath(localHermesPath.trim())}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              onHermesUpdateCliPath(localHermesPath.trim());
                              onHermesConnect();
                            }
                          }}
                          placeholder="/Users/you/.local/bin/hermes"
                          className={inputClass}
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              setDetecting(true);
                              const path = await onHermesDetectPath();
                              setDetecting(false);
                              if (path) {
                                setLocalHermesPath(path);
                                onHermesUpdateCliPath(path);
                                onHermesConnect();
                              }
                            }}
                            disabled={detecting}
                            className={btnSecondaryClass}
                          >
                            {detecting ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <RefreshCw size={14} />
                            )}
                            {detecting ? "Detecting…" : "Auto-Detect"}
                          </button>
                          <button
                            onClick={() => {
                              onHermesUpdateCliPath(localHermesPath.trim());
                              onHermesConnect();
                            }}
                            disabled={hermesConnectionStatus === "connecting"}
                            className={`${btnPrimaryClass} bg-hermes flex-1`}
                          >
                            {hermesConnectionStatus === "connecting" ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <RefreshCw size={14} />
                            )}
                            {hermesConnectionStatus === "connecting" ? "Checking…" : "Check"}
                          </button>
                        </div>
                        <p className="text-[10px] text-text-muted">
                          Full path to the Hermes binary. Leave empty to search PATH automatically.
                        </p>
                      </div>
                    </SettingRow>
                  )}

                  <SettingRow label="Hermes Model">
                    {hermesConnectionStatus === "connected" && hermesModels.length > 0 ? (
                      <select
                        value={hermesSelectedModel}
                        onChange={(e) => onHermesSelectModel(e.target.value)}
                        className={selectClass}
                      >
                        {hermesModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className={placeholderClass}>
                        {hermesConnectionStatus === "connected"
                          ? "No models found. Make sure Hermes is configured."
                          : "Connect to see available models"}
                      </div>
                    )}
                  </SettingRow>

                  {hermesConnectionStatus === "error" && hermesConnectionError && (
                    <div className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 p-3">
                      <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-500" />
                      <p className="text-xs text-red-500 whitespace-pre-wrap break-words">{hermesConnectionError}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="text-xs text-text-muted leading-relaxed px-1 space-y-2">
                <p className="font-medium text-text-primary">How to use Hermes</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Install{" "}
                    <a
                      href="https://hermes-agent.nousresearch.com"
                      target="_blank"
                      rel="noopener"
                      className="text-hermes underline"
                    >
                      Hermes Agent
                    </a>
                  </li>
                  {localHermesMode === "api" ? (
                    <li>
                      Run:{" "}
                      <code className="text-text-primary bg-black/5 px-1 rounded">hermes gateway run</code>
                    </li>
                  ) : (
                    <li>
                      Configure a provider:{" "}
                      <code className="text-text-primary bg-black/5 px-1 rounded">hermes model</code>
                    </li>
                  )}
                  <li>Click Connect/Check above</li>
                  <li>
                    Click the <Bot size={12} className="inline text-hermes" /> button in the toolbar to send tasks
                  </li>
                </ol>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
    </AnimatedPresence>
  );
});
