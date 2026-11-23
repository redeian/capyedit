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
  FileText,
  Check,
  Settings,
  Sun,
  Moon,
  Leaf,
  Keyboard,
  Volume2,
  VolumeX,
  Waves,
  FolderOpen,
} from "lucide-react";
import { AnimatedPresence } from "./AnimatedPresence";
import PdfPreview from "./PdfPreview";
import type { Theme } from "../hooks/useTheme";
import {
  PDF_THEME_OPTIONS,
  PDF_FONT_OPTIONS,
  TABLE_STYLE_OPTIONS,
  type PdfThemeId,
  type PdfCustomSettings,
  type PdfTableStyle,
} from "../lib/pdfThemes";
import { getThemeStylesWithCustom } from "../lib/pdfThemeStyles";
import { ZEN_SCENES, DEFAULT_ZEN_SCENE_ID } from "../lib/zenScenes";
import type { TypingSoundStyle } from "../lib/typingSound";
import { AMBIENT_PRESETS, type AmbientSoundPreset } from "../lib/ambientSound";
import { WRITING_MODES, formatTriggerDelay, type WritingMode } from "../lib/writingAutocomplete";

interface AISettingsPanelProps {
  open: boolean;
  onClose: () => void;
  initialCategory?: "general" | "ollama" | "hermes" | "pdf";
  url: string;
  models: string[];
  selectedModel: string;
  connectionStatus: "idle" | "connecting" | "connected" | "error";
  connectionError: string | null;
  onUpdateUrl: (url: string) => void;
  onSelectModel: (model: string) => void;
  onConnect: (url?: string) => void;
  // Ollama web search props
  apiKey: string;
  webSearchProvider: "duckduckgo" | "ollama";
  onUpdateApiKey: (key: string) => void;
  onSetWebSearchProvider: (provider: "duckduckgo" | "ollama") => void;
  // Inline writing autocomplete props
  autocompleteEnabled?: boolean;
  autocompleteModel?: string;
  autocompleteMode?: WritingMode;
  autocompleteDelayMs?: number;
  onToggleAutocomplete?: () => void;
  onSelectAutocompleteModel?: (model: string) => void;
  onSelectAutocompleteMode?: (mode: WritingMode) => void;
  onChangeAutocompleteDelayMs?: (ms: number) => void;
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
  // PDF export props
  pdfTheme: PdfThemeId;
  onApplyPdfTheme: (theme: PdfThemeId) => void;
  pdfCustomSettings: PdfCustomSettings;
  onUpdatePdfCustomSetting: <K extends keyof PdfCustomSettings>(
    key: K,
    value: PdfCustomSettings[K],
  ) => void;
  onResetPdfCustomSettings: () => void;
  onClearPdfCustomSettings: () => void;
  // General settings
  recentFilesCount: number;
  onSetRecentFilesCount: (n: number) => void;
  theme: Theme;
  onToggleTheme: () => void;
  onSelectTheme?: (theme: Theme) => void;
  onOpenShortcutsHelp: () => void;
  showStatusBar?: boolean;
  onToggleShowStatusBar?: () => void;
  // Workspace Home Folder settings
  homeFolderPath?: string;
  isCustomHomeFolder?: boolean;
  projectCount?: number;
  noteCount?: number;
  workspaceError?: string | null;
  onChooseHomeFolder?: () => void;
  onResetHomeFolder?: () => void;
  // Zen Mode settings
  zenSceneId?: string;
  onSelectZenScene?: (sceneId: string) => void;
  ambientSoundEnabled?: boolean;
  onToggleAmbientSound?: () => void;
  ambientPreset?: AmbientSoundPreset;
  onSelectAmbientPreset?: (preset: AmbientSoundPreset) => void;
  typingSoundEnabled?: boolean;
  onToggleTypingSound?: () => void;
  typingSoundStyle?: TypingSoundStyle;
  onUpdateTypingSoundStyle?: (style: TypingSoundStyle) => void;
  zenOverlayDim?: number;
  onUpdateZenOverlayDim?: (val: number) => void;
  zenPaperOpacity?: number;
  onUpdateZenPaperOpacity?: (val: number) => void;
}

const CATEGORIES: ReadonlyArray<{
  id: "general" | "ollama" | "hermes" | "pdf";
  label: string;
  icon: typeof Settings;
  keywords?: readonly string[];
}> = [
  {
    id: "general",
    label: "General",
    icon: Settings,
    keywords: ["home", "folder", "workspace", "projects"],
  },
  {
    id: "ollama",
    label: "Ollama",
    icon: Sparkles,
    keywords: ["autocomplete", "writing", "assist", "ghost", "inline", "academic", "grammar", "spelling"],
  },
  { id: "hermes", label: "Hermes Agent", icon: Bot },
  { id: "pdf", label: "Export", icon: FileText },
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

// ─── PDF custom settings controls ────────────────────────────────────────────

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-text-muted">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value || "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded-md border border-border bg-transparent cursor-pointer p-0.5"
        />
        <input
          type="text"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#333333"
          className="w-24 rounded-lg border border-border bg-bg-primary px-2 py-1 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
      </div>
    </div>
  );
}

export const AISettingsPanel = memo(function AISettingsPanel({
  open,
  onClose,
  initialCategory = "ollama",
  url,
  models,
  selectedModel,
  connectionStatus,
  connectionError,
  onUpdateUrl,
  onSelectModel,
  onConnect,
  apiKey,
  webSearchProvider,
  onUpdateApiKey,
  onSetWebSearchProvider,
  autocompleteEnabled = false,
  autocompleteModel = "",
  autocompleteMode = "auto",
  autocompleteDelayMs = 600,
  onToggleAutocomplete,
  onSelectAutocompleteModel,
  onSelectAutocompleteMode,
  onChangeAutocompleteDelayMs,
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
  pdfTheme,
  onApplyPdfTheme,
  pdfCustomSettings,
  onUpdatePdfCustomSetting,
  onResetPdfCustomSettings,
  onClearPdfCustomSettings,
  recentFilesCount,
  onSetRecentFilesCount,
  theme,
  onToggleTheme,
  onSelectTheme,
  onOpenShortcutsHelp,
  showStatusBar = true,
  onToggleShowStatusBar,
  homeFolderPath,
  isCustomHomeFolder = false,
  projectCount = 0,
  noteCount = 0,
  workspaceError = null,
  onChooseHomeFolder,
  onResetHomeFolder,
  zenSceneId = DEFAULT_ZEN_SCENE_ID,
  onSelectZenScene,
  ambientSoundEnabled = true,
  onToggleAmbientSound,
  ambientPreset = "forest",
  onSelectAmbientPreset,
  typingSoundEnabled = true,
  onToggleTypingSound,
  typingSoundStyle = "typewriter",
  onUpdateTypingSoundStyle,
  zenOverlayDim = 35,
  onUpdateZenOverlayDim,
  zenPaperOpacity = 95,
  onUpdateZenPaperOpacity,
}: AISettingsPanelProps) {
  const [localUrl, setLocalUrl] = useState(url);
  const [localHermesUrl, setLocalHermesUrl] = useState(hermesUrl);
  const [localHermesPath, setLocalHermesPath] = useState(hermesCliPath);
  const [localHermesApiKey, setLocalHermesApiKey] = useState(hermesApiKey);
  const [localHermesMode, setLocalHermesMode] = useState(hermesMode);
  const [localApiKey, setLocalApiKey] = useState(apiKey);
  const [detecting, setDetecting] = useState(false);
  const [category, setCategory] = useState<CategoryId>(initialCategory);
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
      setLocalApiKey(apiKey);
      setCategory(initialCategory);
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

  const normalizedQuery = query.trim().toLowerCase();
  const filteredCategories = CATEGORIES.filter(
    (c) =>
      !normalizedQuery ||
      c.label.toLowerCase().includes(normalizedQuery) ||
      c.keywords?.some((kw) => kw.includes(normalizedQuery)),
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
    "px-3 py-2 rounded-lg bg-hover-bg text-text-muted hover:bg-active-bg hover:text-text-primary text-sm font-medium transition-colors flex items-center justify-center gap-1.5 active:scale-[0.97]";

  return (
    <AnimatedPresence open={open} variant="fade">
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Settings"
          className="relative flex w-full max-w-[940px] h-[min(80vh,720px)] rounded-[20px] liquid-glass-panel overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 z-10 p-2 rounded-full text-text-muted hover:bg-hover-bg transition-colors active:scale-[0.97]"
            title="Close (Esc)"
          >
            <X size={18} />
          </button>

          {/* Sidebar */}
          <aside className="w-56 border-r border-border flex flex-col shrink-0 bg-transparent">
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
                  className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-border bg-surface-subtle text-text-primary text-xs outline-none focus:border-accent"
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
                        ? "bg-accent-soft text-accent font-medium"
                        : "text-text-primary hover:bg-hover-bg"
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
          <main className="flex-1 overflow-y-auto relative bg-bg-primary">
        <div
          className={`mx-auto px-8 py-8 ${category === "pdf" ? "max-w-5xl" : "max-w-2xl"}`}
        >
          {category === "general" && (
            <section className="space-y-6">
              <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                      <Settings size={20} className="text-accent" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-text-primary">General</h3>
                      <p className="text-xs text-text-muted">Appearance and editor preferences</p>
                    </div>
                  </div>
                </div>

                <div className="p-5 space-y-5">
                  {homeFolderPath !== undefined && (
                    <div className="pb-5 border-b border-border space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FolderOpen size={16} className="text-accent shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-text-primary">
                              Workspace Home Folder
                            </div>
                            <p className="text-xs text-text-muted mt-0.5">
                              Local folder storing project folders and Markdown notes (CapyEditHome/[project]/note.md).
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={onChooseHomeFolder}
                            disabled={!onChooseHomeFolder}
                            className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-medium text-text-primary hover:bg-hover-bg transition-colors active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none"
                          >
                            Choose Folder…
                          </button>
                          {isCustomHomeFolder && onResetHomeFolder && (
                            <button
                              type="button"
                              onClick={onResetHomeFolder}
                              className="px-2.5 py-1.5 rounded-lg bg-hover-bg text-xs font-medium text-text-muted hover:bg-active-bg hover:text-text-primary transition-colors active:scale-[0.97]"
                            >
                              Reset Default
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg-primary px-3 py-2">
                        <span
                          title={homeFolderPath}
                          className="text-xs font-mono text-text-primary truncate min-w-0"
                        >
                          {homeFolderPath || "Resolving…"}
                        </span>
                        <span className="text-[11px] text-text-muted tabular-nums shrink-0">
                          {projectCount} {projectCount === 1 ? "project" : "projects"} · {noteCount}{" "}
                          {noteCount === 1 ? "note" : "notes"}
                        </span>
                      </div>

                      {workspaceError && (
                        <div className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/25 p-3">
                          <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-500" />
                          <p className="text-xs text-red-500 whitespace-pre-wrap break-words">
                            {workspaceError}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Recent files count */}
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-text-primary">Recent files shown</div>
                      <p className="text-xs text-text-muted mt-0.5">
                        How many recent files appear in the sidebar before collapsing the rest.
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onSetRecentFilesCount(recentFilesCount - 1)}
                        disabled={recentFilesCount <= 1}
                        className="w-8 h-8 rounded-lg border border-border bg-bg-primary text-text-primary text-lg leading-none hover:bg-hover-bg disabled:opacity-30 transition-colors active:scale-[0.97]"
                        title="Decrease"
                      >
                        −
                      </button>
                      <span className="w-10 text-center text-sm font-semibold text-text-primary tabular-nums">
                        {recentFilesCount}
                      </span>
                      <button
                        onClick={() => onSetRecentFilesCount(recentFilesCount + 1)}
                        disabled={recentFilesCount >= 20}
                        className="w-8 h-8 rounded-lg border border-border bg-bg-primary text-text-primary text-lg leading-none hover:bg-hover-bg disabled:opacity-30 transition-colors active:scale-[0.97]"
                        title="Increase"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-border" />

                  {/* Show Status Bar Toggle */}
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-text-primary">Status bar</div>
                      <p className="text-xs text-text-muted mt-0.5">
                        Display word count and zoom slider at the bottom of the window.
                      </p>
                    </div>
                    <button
                      data-testid="toggle-status-bar-btn"
                      type="button"
                      onClick={onToggleShowStatusBar}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        showStatusBar ? "bg-accent" : "bg-border"
                      }`}
                      role="switch"
                      aria-checked={showStatusBar}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                          showStatusBar ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="pt-4 border-t border-border" />

                  {/* Theme */}
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-text-primary">Theme</div>
                      <p className="text-xs text-text-muted mt-0.5">
                        Choose Light, Dark, or Sage appearance.
                      </p>
                    </div>
                    <div className="bg-hover-bg rounded-xl p-1 flex items-center gap-1 shrink-0">
                      {([
                        { id: "light" as const, label: "Light", icon: Sun },
                        { id: "dark" as const, label: "Dark", icon: Moon },
                        { id: "green" as const, label: "Sage", icon: Leaf },
                      ]).map((opt) => {
                        const Icon = opt.icon;
                        const active = theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => (onSelectTheme ? onSelectTheme(opt.id) : onToggleTheme())}
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all active:scale-[0.97] ${
                              active
                                ? "bg-surface text-text-primary shadow-xs"
                                : "text-text-muted hover:text-text-primary"
                            }`}
                          >
                            <Icon size={13} className={active ? "text-accent" : ""} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-border" />

                  {/* Zen Mode Wallpaper */}
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-text-primary">Zen Mode Wallpaper</div>
                      <p className="text-xs text-text-muted mt-0.5">
                        High-resolution scenic landscape wallpaper for Zen mode.
                      </p>
                    </div>
                    <select
                      value={zenSceneId}
                      onChange={(e) => onSelectZenScene?.(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-medium text-text-primary outline-none focus:border-accent"
                    >
                      {ZEN_SCENES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="pt-4 border-t border-border" />

                  {/* Nature Ambience Sound */}
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-text-primary">Nature Ambience Sound</div>
                      <p className="text-xs text-text-muted mt-0.5">
                        Peaceful background soundscape (forest, wind, rain, snow).
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={ambientPreset}
                        disabled={!ambientSoundEnabled}
                        onChange={(e) => onSelectAmbientPreset?.(e.target.value as AmbientSoundPreset)}
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-medium text-text-primary outline-none focus:border-accent disabled:opacity-40"
                      >
                        {AMBIENT_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={onToggleAmbientSound}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          ambientSoundEnabled
                            ? "border-accent/40 bg-accent/10 text-accent"
                            : "border-border bg-bg-primary text-text-muted hover:bg-hover-bg"
                        }`}
                      >
                        <Waves size={13} />
                        <span>{ambientSoundEnabled ? "On" : "Off"}</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-border" />

                  {/* Typing Sound Effects */}
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-text-primary">Typing Sound Effects</div>
                      <p className="text-xs text-text-muted mt-0.5">
                        Tactile keystroke audio feedback while typing.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={typingSoundStyle}
                        disabled={!typingSoundEnabled}
                        onChange={(e) => onUpdateTypingSoundStyle?.(e.target.value as TypingSoundStyle)}
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-medium text-text-primary outline-none focus:border-accent disabled:opacity-40"
                      >
                        <option value="typewriter">Typewriter</option>
                        <option value="mechanical">Mechanical</option>
                        <option value="soft">Soft Click</option>
                      </select>
                      <button
                        onClick={onToggleTypingSound}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          typingSoundEnabled
                            ? "border-accent/40 bg-accent/10 text-accent"
                            : "border-border bg-bg-primary text-text-muted hover:bg-hover-bg"
                        }`}
                      >
                        {typingSoundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                        <span>{typingSoundEnabled ? "On" : "Off"}</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-border" />

                  {/* Background Darkness / Overlay Dim */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-text-primary">Background Darkness</div>
                        <p className="text-xs text-text-muted mt-0.5">
                          Dark overlay level over the video background.
                        </p>
                      </div>
                      <span className="text-xs font-mono text-text-muted px-2 py-0.5 rounded bg-hover-bg">
                        {zenOverlayDim}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      step={5}
                      value={zenOverlayDim}
                      onChange={(e) => onUpdateZenOverlayDim?.(Number(e.target.value))}
                      className="w-full h-1.5 bg-border rounded-lg appearance-none cursor-pointer accent-accent"
                    />
                  </div>

                  <div className="pt-4 border-t border-border" />

                  {/* Paper Transparency */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-text-primary">Paper Transparency</div>
                        <p className="text-xs text-text-muted mt-0.5">
                          Floating paper sheet opacity and frosted glass blur.
                        </p>
                      </div>
                      <span className="text-xs font-mono text-text-muted px-2 py-0.5 rounded bg-hover-bg">
                        {zenPaperOpacity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={100}
                      step={5}
                      value={zenPaperOpacity}
                      onChange={(e) => onUpdateZenPaperOpacity?.(Number(e.target.value))}
                      className="w-full h-1.5 bg-border rounded-lg appearance-none cursor-pointer accent-accent"
                    />
                  </div>

                  <div className="pt-4 border-t border-border" />

                  {/* Keyboard shortcuts */}
                  <button
                    onClick={onOpenShortcutsHelp}
                    className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl border border-border bg-bg-primary text-left hover:bg-hover-bg transition-colors active:scale-[0.99]"
                  >
                    <Keyboard size={16} className="text-accent" />
                    <span className="text-sm font-medium text-text-primary">Keyboard Shortcuts</span>
                    <span className="ml-auto text-[10px] text-text-muted font-mono">⌘?</span>
                  </button>
                </div>
              </div>
            </section>
          )}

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
                    <div className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/25 p-3">
                      <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-500" />
                      <p className="text-xs text-red-500 whitespace-pre-wrap break-words">{connectionError}</p>
                    </div>
                  )}

                  <div className="pt-4 border-t border-border" />

                  {/* Web search provider */}
                  <SettingRow label="Web search provider">
                    <div className="flex gap-1.5 bg-hover-bg rounded-lg p-1">
                      <button
                        onClick={() => onSetWebSearchProvider("duckduckgo")}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          webSearchProvider === "duckduckgo"
                            ? "bg-surface text-accent shadow-sm border border-accent/20"
                            : "text-text-muted hover:text-text-primary"
                        }`}
                      >
                        <Search size={13} />
                        <span>DuckDuckGo</span>
                      </button>
                      <button
                        onClick={() => onSetWebSearchProvider("ollama")}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          webSearchProvider === "ollama"
                            ? "bg-surface text-accent shadow-sm border border-accent/20"
                            : "text-text-muted hover:text-text-primary"
                        }`}
                      >
                        <Globe size={13} />
                        <span>Ollama</span>
                      </button>
                    </div>
                    <p className="text-[10px] text-text-muted">
                      Ollama web search returns richer snippets and supports fetching full pages. Requires an API key below.
                    </p>
                  </SettingRow>

                  {webSearchProvider === "ollama" && (
                    <SettingRow label="Ollama API key">
                      <input
                        type="password"
                        value={localApiKey}
                        onChange={(e) => setLocalApiKey(e.target.value)}
                        onBlur={() => onUpdateApiKey(localApiKey.trim())}
                        placeholder="ollama_..."
                        className={inputClass}
                      />
                      <p className="text-[10px] text-text-muted">
                        Create a free key at{" "}
                        <a
                          href="https://ollama.com/settings/keys"
                          target="_blank"
                          rel="noopener"
                          className="text-accent underline"
                        >
                          ollama.com/settings/keys
                        </a>
                        . Stored locally on this device.
                      </p>
                    </SettingRow>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                      <Sparkles size={18} className="text-accent" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-text-primary">Inline Writing Assist</h3>
                      <p className="text-xs text-text-muted">Ghost-text suggestions while drafting prose</p>
                    </div>
                  </div>
                  <button
                    data-testid="toggle-inline-autocomplete-btn"
                    type="button"
                    role="switch"
                    aria-checked={autocompleteEnabled}
                    onClick={onToggleAutocomplete}
                    disabled={!onToggleAutocomplete}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                      autocompleteEnabled ? "bg-accent" : "bg-border"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        autocompleteEnabled ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="p-5 space-y-5">
                  <SettingRow label="Autocomplete model">
                    {connectionStatus === "connected" && models.length > 0 ? (
                      <select
                        data-testid="autocomplete-model-select"
                        value={autocompleteModel}
                        onChange={(e) => onSelectAutocompleteModel?.(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">
                          {selectedModel
                            ? `Same as chat model (${selectedModel})`
                            : "Same as chat model"}
                        </option>
                        {models.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className={placeholderClass}>
                        {autocompleteModel
                          ? `Selected: ${autocompleteModel}`
                          : "Same as chat model (connect Ollama to choose a fast model)"}
                      </div>
                    )}
                    <p className="text-[10px] text-text-muted">
                      Tip: a small local model (e.g. 1B–3B) gives the snappiest inline suggestions.
                    </p>
                  </SettingRow>

                  <SettingRow label="Writing mode">
                    <div className="grid grid-cols-4 gap-1.5 bg-hover-bg rounded-lg p-1">
                      {WRITING_MODES.map((m) => {
                        const active = autocompleteMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onSelectAutocompleteMode?.(m.id)}
                            className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? "bg-surface text-accent shadow-sm border border-accent/20"
                                : "text-text-muted hover:text-text-primary"
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-text-muted">
                      {WRITING_MODES.find((m) => m.id === autocompleteMode)?.description}
                    </p>
                  </SettingRow>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-medium text-text-muted">Trigger delay</div>
                        <p className="text-[10px] text-text-muted mt-0.5">
                          Pause duration before ghost text appears automatically.
                        </p>
                      </div>
                      <span className="text-xs font-mono text-text-muted px-2 py-0.5 rounded bg-hover-bg tabular-nums">
                        {formatTriggerDelay(autocompleteDelayMs)}
                      </span>
                    </div>
                    <input
                      data-testid="autocomplete-delay-slider"
                      type="range"
                      min={300}
                      max={5000}
                      step={100}
                      value={autocompleteDelayMs}
                      onChange={(e) => onChangeAutocompleteDelayMs?.(Number(e.target.value))}
                      className="w-full h-1.5 bg-border rounded-lg appearance-none cursor-pointer accent-accent"
                    />
                  </div>

                  <div className="pt-4 border-t border-border" />

                  <div data-testid="grammar-ondemand-note">
                    <div className="text-sm font-medium text-text-primary">
                      Grammar &amp; spelling check
                    </div>
                    <p className="text-xs text-text-muted mt-0.5">
                      Runs only on demand (⌘⇧G or via AI Assist in the status bar) so it never interrupts your writing flow.
                    </p>
                  </div>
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
                    <code className="text-text-primary bg-hover-bg px-1 rounded">ollama pull llama3.2</code>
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
                    <div className="flex gap-1.5 bg-hover-bg rounded-lg p-1">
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
                            placeholder="http://127.0.0.1:8643 (Hermes gateway)"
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
                    <div className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/25 p-3">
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
                      <code className="text-text-primary bg-hover-bg px-1 rounded">hermes gateway run</code>
                    </li>
                  ) : (
                    <li>
                      Configure a provider:{" "}
                      <code className="text-text-primary bg-hover-bg px-1 rounded">hermes model</code>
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

          {category === "pdf" && (
            <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
              <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm order-2 lg:order-1">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                      <FileText size={20} className="text-accent" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-text-primary">Export</h3>
                      <p className="text-xs text-text-muted">Theme for PDF &amp; Word export — pick a preset, then fine-tune (preview updates live)</p>
                    </div>
                  </div>
                </div>

                <div className="p-5 space-y-5">

                  {/* Presets */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold text-text-primary">Preset theme</h4>
                      <button
                        onClick={onResetPdfCustomSettings}
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        Defaults
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {PDF_THEME_OPTIONS.map((theme) => {
                        const active = pdfTheme === theme.id;
                        return (
                          <button
                            key={theme.id}
                            onClick={() => onApplyPdfTheme(theme.id)}
                            title={theme.description}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                              active
                                ? "border-accent bg-accent/5 text-accent"
                                : "border-border bg-bg-primary text-text-primary hover:bg-hover-bg"
                            }`}
                          >
                            <span className="text-sm font-medium">{theme.name}</span>
                            {active && <Check size={14} className="shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Typography */}
                  <div className="pt-4 border-t border-border">
                    <h4 className="text-sm font-semibold text-text-primary mb-3">Typography</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <SettingRow label="Font family">
                        <select
                          value={pdfCustomSettings.fontFamily ?? "Sarabun"}
                          onChange={(e) =>
                            onUpdatePdfCustomSetting(
                              "fontFamily",
                              e.target.value as PdfCustomSettings["fontFamily"],
                            )
                          }
                          className={selectClass}
                        >
                          {PDF_FONT_OPTIONS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </SettingRow>

                      <SettingRow label="Font size">
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={8}
                            max={16}
                            step={0.5}
                            value={pdfCustomSettings.fontSize ?? 10.5}
                            onChange={(e) =>
                              onUpdatePdfCustomSetting("fontSize", Number(e.target.value))
                            }
                            className="flex-1 accent-accent"
                          />
                          <span className="text-xs tabular-nums text-text-muted w-8 text-right">
                            {pdfCustomSettings.fontSize ?? 10.5}
                          </span>
                        </div>
                      </SettingRow>

                      <SettingRow label="Line height">
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={1.0}
                            max={2.2}
                            step={0.05}
                            value={pdfCustomSettings.lineHeight ?? 1.4}
                            onChange={(e) =>
                              onUpdatePdfCustomSetting("lineHeight", Number(e.target.value))
                            }
                            className="flex-1 accent-accent"
                          />
                          <span className="text-xs tabular-nums text-text-muted w-8 text-right">
                            {(pdfCustomSettings.lineHeight ?? 1.4).toFixed(2)}
                          </span>
                        </div>
                      </SettingRow>
                    </div>

                    <div className="pt-4 border-t border-border">
                      <h4 className="text-sm font-semibold text-text-primary mb-3">Colours</h4>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                        <ColorField
                          label="Body text"
                          value={pdfCustomSettings.fontColor}
                          onChange={(v) => onUpdatePdfCustomSetting("fontColor", v)}
                        />
                        <ColorField
                          label="Headings"
                          value={pdfCustomSettings.headingColor}
                          onChange={(v) => onUpdatePdfCustomSetting("headingColor", v)}
                        />
                        <ColorField
                          label="Quote text"
                          value={pdfCustomSettings.blockquoteColor}
                          onChange={(v) => onUpdatePdfCustomSetting("blockquoteColor", v)}
                        />
                        <ColorField
                          label="Quote fill"
                          value={pdfCustomSettings.blockquoteFill}
                          onChange={(v) => onUpdatePdfCustomSetting("blockquoteFill", v)}
                        />
                        <ColorField
                          label="Code text"
                          value={pdfCustomSettings.codeColor}
                          onChange={(v) => onUpdatePdfCustomSetting("codeColor", v)}
                        />
                        <ColorField
                          label="Code fill"
                          value={pdfCustomSettings.preFill}
                          onChange={(v) => onUpdatePdfCustomSetting("preFill", v)}
                        />
                        <ColorField
                          label="Links"
                          value={pdfCustomSettings.linkColor}
                          onChange={(v) => onUpdatePdfCustomSetting("linkColor", v)}
                        />
                        <ColorField
                          label="Page footer"
                          value={pdfCustomSettings.footerColor}
                          onChange={(v) => onUpdatePdfCustomSetting("footerColor", v)}
                        />
                      </div>
                    </div>

                    <div className="pt-4 border-t border-border space-y-4">
                      <div>
                        <h4 className="text-sm font-semibold text-text-primary">Tables</h4>
                        <p className="text-xs text-text-muted">Grid style, borders and header colours</p>
                      </div>

                      <SettingRow label="Style">
                        <select
                          value={pdfCustomSettings.tableStyle ?? "bordered"}
                          onChange={(e) =>
                            onUpdatePdfCustomSetting(
                              "tableStyle",
                              e.target.value as PdfTableStyle,
                            )
                          }
                          className={selectClass}
                        >
                          {TABLE_STYLE_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </SettingRow>

                      <SettingRow label="Border weight">
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={2}
                            step={0.25}
                            value={pdfCustomSettings.tableBorderWeight ?? 0.25}
                            onChange={(e) =>
                              onUpdatePdfCustomSetting("tableBorderWeight", Number(e.target.value))
                            }
                            className="flex-1 accent-accent"
                          />
                          <span className="text-xs tabular-nums text-text-muted w-8 text-right">
                            {(pdfCustomSettings.tableBorderWeight ?? 0.25).toFixed(2)}
                          </span>
                        </div>
                      </SettingRow>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                        <ColorField
                          label="Border color"
                          value={pdfCustomSettings.tableBorder}
                          onChange={(v) => onUpdatePdfCustomSetting("tableBorder", v)}
                        />
                        <ColorField
                          label="Header fill"
                          value={pdfCustomSettings.thFill}
                          onChange={(v) => onUpdatePdfCustomSetting("thFill", v)}
                        />
                        <ColorField
                          label="Header text"
                          value={pdfCustomSettings.thText}
                          onChange={(v) => onUpdatePdfCustomSetting("thText", v)}
                        />
                        <ColorField
                          label="Body text"
                          value={pdfCustomSettings.tdText}
                          onChange={(v) => onUpdatePdfCustomSetting("tdText", v)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sticky live preview */}
              <div className="order-1 lg:order-2 lg:sticky lg:top-6 space-y-3">
                <div className="rounded-2xl border border-border bg-surface shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                    <span className="text-xs font-semibold text-text-muted uppercase tracking-wide">
                      Live preview
                    </span>
                    <button
                      onClick={onClearPdfCustomSettings}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      Reset theme
                    </button>
                  </div>
                  <div className="bg-surface-subtle p-4 flex justify-center">
                    <PdfPreview
                      themeStyles={getThemeStylesWithCustom(pdfTheme, pdfCustomSettings)}
                    />
                  </div>
                </div>
                <p className="text-xs text-text-muted text-center px-1">
                  Updates instantly as you change settings.
                </p>
              </div>
            </section>
          )}
        </div>
      </main>
        </div>
      </div>
    </AnimatedPresence>
  );
});
