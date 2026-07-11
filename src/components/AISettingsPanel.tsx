import { useState, useEffect, useRef } from "react";
import { X, RefreshCw, Check, AlertCircle, Loader2, Sparkles } from "lucide-react";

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
}

export function AISettingsPanel({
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
}: AISettingsPanelProps) {
  const [localUrl, setLocalUrl] = useState(url);
  const urlInputRef = useRef<HTMLInputElement>(null);

  // Sync local URL when panel opens
  useEffect(() => {
    if (open) {
      setLocalUrl(url);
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
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/20"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-border rounded-xl shadow-2xl w-[440px] max-w-[90vw] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-accent" />
            <h2 className="text-sm font-semibold text-text-primary">AI Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-black/5 transition-colors"
          >
            <X size={16} className="text-text-muted" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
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
                className="px-3 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-1.5 shrink-0"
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

          {/* Help text */}
          <div className="text-xs text-text-muted leading-relaxed pt-1">
            <p className="font-medium mb-1">How to use:</p>
            <ol className="list-decimal list-inside space-y-0.5">
              <li>Install & run <a href="https://ollama.com" target="_blank" rel="noopener" className="text-accent underline">Ollama</a></li>
              <li>Pull a model: <code className="text-text-primary bg-black/5 px-1 rounded">ollama pull llama3.2</code></li>
              <li>Click Connect above</li>
              <li>Select text in the editor → AI edit toolbar appears</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}