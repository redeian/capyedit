import { useState, useEffect, useRef, memo } from "react";
import { X, RefreshCw, Check, AlertCircle, Loader2, Sparkles, Bot, HelpCircle, Terminal, Globe } from "lucide-react";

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
  const [helpOpen, setHelpOpen] = useState(false);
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
      // Auto-connect if not yet connected
      if (connectionStatus === "idle") {
        onConnect(url);
      }
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus URL input on open
  useEffect(() => {
    if (open) {
      setTimeout(() => urlInputRef.current?.focus(), 50);
    }
  }, [open]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;

  const handleConnect = () => {
    onUpdateUrl(localUrl.trim());
    onConnect(localUrl.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 bg-black/20"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-border rounded-xl shadow-2xl w-[440px] max-w-[90vw] max-h-[calc(100vh-5rem)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-accent" />
            <h2 className="text-sm font-semibold text-text-primary">AI Settings</h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setHelpOpen(!helpOpen)}
              className={`p-1 rounded transition-colors active:scale-[0.97] ${helpOpen ? "bg-accent/10 text-accent" : "hover:bg-black/5 text-text-muted"}`}
              title={helpOpen ? "Hide setup instructions" : "Show setup instructions"}
            >
              <HelpCircle size={16} />
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded hover:bg-black/5 transition-colors active:scale-[0.97]"
            >
              <X size={16} className="text-text-muted" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Ollama URL */}
          <div>
            <label className="block text-xs font-medium text-text-muted mb-1.5">
              Ollama Server URL
            </label>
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
                className="flex-1 px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-accent"
              />
              <button
                onClick={handleConnect}
                disabled={connectionStatus === "connecting"}
                className="px-3 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-1.5 shrink-0 active:scale-[0.97]"
              >
                {connectionStatus === "connecting" ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                {connectionStatus === "connecting" ? "Connecting…" : "Connect"}
              </button>
            </div>
          </div>

          {/* Connection Status */}
          {connectionStatus === "connected" && (
            <div className="flex items-center gap-2 text-sm text-green-600">
              <Check size={16} />
              <span>Connected — {models.length} model{models.length !== 1 ? "s" : ""} available</span>
            </div>
          )}
          {connectionStatus === "error" && (
            <div className="flex items-start gap-2 text-sm text-red-500">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{connectionError || "Connection failed"}</span>
            </div>
          )}
          {connectionStatus === "connecting" && (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 size={16} className="animate-spin" />
              <span>Connecting to Ollama…</span>
            </div>
          )}

          {/* Model Selection */}
          <div>
            <label className="block text-xs font-medium text-text-muted mb-1.5">
              Model
            </label>
            {connectionStatus === "connected" && models.length > 0 ? (
              <select
                value={selectedModel}
                onChange={(e) => onSelectModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-accent cursor-pointer"
              >
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <div className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary/50 text-text-muted text-sm">
                {connectionStatus === "connected"
                  ? "No models found. Pull a model with `ollama pull <name>`."
                  : "Connect to see available models"}
              </div>
            )}
          </div>

          {/* Help section — collapsible */}
          {helpOpen && (
            <div className="text-xs text-text-muted leading-relaxed space-y-4">
              <div>
                <p className="font-medium mb-1">How to use Ollama:</p>
                <ol className="list-decimal list-inside space-y-0.5">
                  <li>Install & run <a href="https://ollama.com" target="_blank" rel="noopener" className="text-accent underline">Ollama</a></li>
                  <li>Pull a model: <code className="text-text-primary bg-black/5 px-1 rounded">ollama pull llama3.2</code></li>
                  <li>Click Connect above</li>
                  <li>Select text in the editor → AI edit toolbar appears</li>
                </ol>
              </div>
              <div>
                <p className="font-medium mb-1">How to use Hermes:</p>
                <ol className="list-decimal list-inside space-y-0.5">
                  <li>Install <a href="https://hermes-agent.nousresearch.com" target="_blank" rel="noopener" className="text-hermes underline">Hermes Agent</a></li>
                  {localHermesMode === "api" ? (
                    <li>Run: <code className="text-text-primary bg-black/5 px-1 rounded">hermes gateway run</code></li>
                  ) : (
                    <li>Configure: <code className="text-text-primary bg-black/5 px-1 rounded">hermes model</code></li>
                  )}
                  <li>Click Connect/Check above</li>
                  <li>Click the <Bot size={12} className="inline" /> button in the toolbar to send tasks</li>
                </ol>
              </div>
            </div>
          )}

          {/* ── Divider ── */}
          <div className="border-t border-border pt-4 mt-4">
            <div className="flex items-center gap-2 mb-3">
              <Bot size={16} className="text-hermes" />
              <h3 className="text-sm font-semibold text-text-primary">Hermes Agent</h3>
            </div>

            {/* Mode toggle: API Server vs CLI */}
            <div className="mb-3">
              <label className="block text-xs font-medium text-text-muted mb-1.5">
                Connection Mode
              </label>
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
            </div>

            {/* Hermes API URL (API mode only) */}
            {localHermesMode === "api" && (
              <div className="mb-3">
                <label className="block text-xs font-medium text-text-muted mb-1.5">
                  Hermes API URL
                </label>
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
                    className="flex-1 px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-hermes"
                  />
                  <button
                    onClick={() => {
                      onHermesUpdateUrl(localHermesUrl.trim());
                      onHermesUpdateApiKey(localHermesApiKey.trim());
                      onHermesConnect(localHermesUrl.trim());
                    }}
                    disabled={hermesConnectionStatus === "connecting"}
                    className="px-3 py-2 rounded-lg bg-hermes text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-1.5 shrink-0 active:scale-[0.97]"
                  >
                    {hermesConnectionStatus === "connecting" ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <RefreshCw size={14} />
                    )}
                    {hermesConnectionStatus === "connecting" ? "Connecting…" : "Connect"}
                  </button>
                </div>
              </div>
            )}

            {/* Hermes CLI (CLI mode only) */}
            {localHermesMode === "cli" && (
              <div className="mb-3">
                <label className="block text-xs font-medium text-text-muted mb-1.5">
                  Hermes Binary Path
                </label>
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
                  className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-hermes mb-2"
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
                    className="flex-1 px-3 py-2 rounded-lg bg-black/5 text-text-muted hover:bg-black/10 hover:text-text-primary text-sm font-medium transition-colors flex items-center justify-center gap-1.5 active:scale-[0.97]"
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
                    className="flex-1 px-3 py-2 rounded-lg bg-hermes text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-1.5 active:scale-[0.97]"
                  >
                    {hermesConnectionStatus === "connecting" ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <RefreshCw size={14} />
                    )}
                    {hermesConnectionStatus === "connecting" ? "Checking…" : "Check"}
                  </button>
                </div>
                <p className="text-[10px] text-text-muted mt-1">
                  Full path to the Hermes binary. Leave empty to search PATH automatically.
                </p>
              </div>
            )}

            {/* Hermes API Key (API mode only) */}
            {localHermesMode === "api" && (
              <div className="mb-3">
                <label className="block text-xs font-medium text-text-muted mb-1.5">
                  Hermes API Key
                </label>
                <input
                  type="password"
                  value={localHermesApiKey}
                  onChange={(e) => setLocalHermesApiKey(e.target.value)}
                  onBlur={() => onHermesUpdateApiKey(localHermesApiKey.trim())}
                  placeholder="API_SERVER_KEY from your Hermes .env"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-bg-primary text-text-primary text-sm outline-none focus:border-hermes"
                />
              </div>
            )}

            {/* Connection Status */}
            {hermesConnectionStatus === "connected" && (
              <div className="flex items-center gap-2 text-sm text-green-600">
                <Check size={16} />
                <span>Hermes connected — {hermesModels.length} model{hermesModels.length !== 1 ? "s" : ""} available</span>
              </div>
            )}
            {hermesConnectionStatus === "error" && (
              <div className="flex items-start gap-2 text-sm text-red-500">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span className="whitespace-pre-wrap break-words">{hermesConnectionError || "Connection failed"}</span>
              </div>
            )}
            {hermesConnectionStatus === "connecting" && (
              <div className="flex items-center gap-2 text-sm text-text-muted">
                <Loader2 size={16} className="animate-spin" />
                <span>Connecting to Hermes…</span>
              </div>
            )}

            {/* Model Selection */}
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
                  {hermesConnectionStatus === "connected"
                    ? "No models found. Make sure Hermes is configured."
                    : "Connect to see available models"}
                </div>
              )}
            </div>

            {/* Help section — collapsible */}
            {helpOpen && (
              <div className="text-xs text-text-muted leading-relaxed pt-1">
                <p className="font-medium mb-1">How to use Hermes:</p>
                <ol className="list-decimal list-inside space-y-0.5">
                  <li>Install <a href="https://hermes-agent.nousresearch.com" target="_blank" rel="noopener" className="text-hermes underline">Hermes Agent</a></li>
                  {localHermesMode === "api" ? (
                    <li>Run: <code className="text-text-primary bg-black/5 px-1 rounded">hermes gateway run</code></li>
                  ) : (
                    <li>Configure a provider: <code className="text-text-primary bg-black/5 px-1 rounded">hermes model</code></li>
                  )}
                  <li>Click Connect/Check above</li>
                  <li>Click the <Bot size={12} className="inline" /> button in the toolbar to send tasks</li>
                </ol>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});