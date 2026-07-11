import { FileText, Save, FolderOpen, Plus, FileDown, PanelRightOpen, Code2, Sparkles, HelpCircle, Bot } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

interface TitleBarProps {
  fileName: string;
  isDirty: boolean;
  theme: "light" | "green";
  onToggleTheme: () => void;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onExportPdf: () => void;
  onToggleSidebar: () => void;
  sidebarVisible: boolean;
  rawMode: boolean;
  onToggleRawMode: () => void;
  exporting?: boolean;
  onOpenAISettings: () => void;
  onOpenShortcutsHelp: () => void;
  aiModel: string;
  hermesConnected: boolean;
  onOpenHermes: () => void;
}

export function TitleBar({
  fileName,
  isDirty,
  theme,
  onToggleTheme,
  onNew,
  onOpen,
  onSave,
  onExportPdf,
  onToggleSidebar,
  sidebarVisible,
  rawMode,
  onToggleRawMode,
  exporting = false,
  onOpenAISettings,
  onOpenShortcutsHelp,
  aiModel,
  hermesConnected,
  onOpenHermes,
}: TitleBarProps) {
  return (
    <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-bg-primary select-none">
      <div className="flex items-center gap-1">
        <button onClick={onNew} className="p-1.5 rounded hover:bg-black/5 transition-colors" title="New file (Cmd+N)">
          <Plus size={16} />
        </button>
        <button onClick={onOpen} className="p-1.5 rounded hover:bg-black/5 transition-colors" title="Open file (Cmd+O)">
          <FolderOpen size={16} />
        </button>
        <button onClick={onSave} className="p-1.5 rounded hover:bg-black/5 transition-colors" title="Save (Cmd+S)">
          <Save size={16} />
        </button>
        <div className="w-px h-4 bg-border mx-1" />
        <button
          onClick={onExportPdf}
          disabled={exporting}
          className={`p-1.5 rounded transition-colors ${exporting ? "opacity-40 cursor-not-allowed" : "hover:bg-black/5"}`}
          title={exporting ? "Exporting PDF…" : "Export PDF"}
        >
          <FileDown size={16} />
        </button>
        <div className="w-px h-4 bg-border mx-1" />
        <button
          onClick={onToggleSidebar}
          className={`p-1.5 rounded hover:bg-black/5 transition-colors ${sidebarVisible ? "bg-black/5" : ""}`}
          title="Toggle outline (Cmd+\)"
        >
          <PanelRightOpen size={16} />
        </button>
        <div className="w-px h-4 bg-border mx-1" />
        <button
          onClick={onToggleRawMode}
          className={`p-1.5 rounded hover:bg-black/5 transition-colors text-xs font-medium ${rawMode ? "bg-accent/10 text-accent" : ""}`}
          title="Toggle raw markdown (Cmd+Shift+M)"
        >
          <Code2 size={16} />
        </button>
      </div>

      <div className="flex items-center gap-2 text-sm text-text-muted">
        <FileText size={14} />
        <span>{fileName}</span>
        {isDirty && <span className="text-accent font-bold">●</span>}
        {rawMode && <span className="text-xs bg-accent/10 text-accent px-1.5 py-0.5 rounded">Source</span>}
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={onOpenAISettings}
          className={`p-1.5 rounded hover:bg-black/5 transition-colors ${aiModel ? "text-accent" : ""}`}
          title={aiModel ? `AI: ${aiModel}` : "AI Settings (Ollama)"}
        >
          <Sparkles size={16} />
        </button>
        <button
          onClick={onOpenHermes}
          className={`p-1.5 rounded hover:bg-black/5 transition-colors ${hermesConnected ? "text-hermes" : "text-text-muted"}`}
          title={hermesConnected ? "Hermes connected — click to open" : "Hermes disconnected — click to open"}
        >
          <Bot size={16} />
        </button>
        <button
          onClick={onOpenShortcutsHelp}
          className="p-1.5 rounded hover:bg-black/5 transition-colors text-text-muted"
          title="Keyboard shortcuts (Cmd+?)"
        >
          <HelpCircle size={16} />
        </button>
        <div className="w-px h-4 bg-border mx-1" />
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </div>
  );
}
