import { useState, useRef, useEffect } from "react";
import { FileText, Save, FolderOpen, Plus, FileDown, PanelRightOpen, Sparkles, HelpCircle, Bot, Settings, Sun } from "lucide-react";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-bg-primary select-none">
      {/* Left: file operations */}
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
      </div>

      {/* Center: file name + Visual/Source toggle */}
      <div className="flex items-center gap-3 text-sm text-text-muted">
        <div className="flex items-center gap-2">
          <FileText size={14} />
          <span>{fileName}</span>
          {isDirty && <span className="text-accent font-bold">●</span>}
        </div>
        <div className="w-px h-4 bg-border" />
        <div className="flex items-center bg-black/5 rounded-md p-0.5">
          <button
            onClick={onToggleRawMode}
            className={`text-[11px] px-2 py-1 rounded transition-colors ${
              !rawMode
                ? "bg-surface text-text-primary shadow-sm font-medium"
                : "text-text-muted hover:text-text-primary"
            }`}
            title="WYSIWYG view (Cmd+Shift+M)"
          >
            Visual
          </button>
          <button
            onClick={onToggleRawMode}
            className={`text-[11px] px-2 py-1 rounded transition-colors ${
              rawMode
                ? "bg-surface text-text-primary shadow-sm font-medium"
                : "text-text-muted hover:text-text-primary"
            }`}
            title="Raw markdown view (Cmd+Shift+M)"
          >
            Source
          </button>
        </div>
      </div>

      {/* Right: Hermes + settings menu */}
      <div className="flex items-center gap-1">
        <button
          onClick={onOpenHermes}
          className={`p-1.5 rounded hover:bg-black/5 transition-colors ${hermesConnected ? "text-hermes" : "text-text-muted"}`}
          title={hermesConnected ? "Hermes connected — click to open" : "Hermes — click to open"}
        >
          <Bot size={16} />
        </button>

        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="p-1.5 rounded hover:bg-black/5 transition-colors"
            title="Settings"
          >
            <Settings size={16} className="text-text-muted" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 bg-surface border border-border rounded-lg shadow-xl py-1 min-w-[180px] z-50">
              <button
                onClick={() => { closeMenu(); onNew(); }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-text-primary hover:bg-black/5 transition-colors"
              >
                <Plus size={14} className="text-text-muted" />
                <span>New</span>
                <span className="ml-auto text-[10px] text-text-muted font-mono">⌘N</span>
              </button>
              <button
                onClick={() => { closeMenu(); onOpen(); }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-text-primary hover:bg-black/5 transition-colors"
              >
                <FolderOpen size={14} className="text-text-muted" />
                <span>Open</span>
                <span className="ml-auto text-[10px] text-text-muted font-mono">⌘O</span>
              </button>
              <button
                onClick={() => { closeMenu(); onSave(); }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-text-primary hover:bg-black/5 transition-colors"
              >
                <Save size={14} className="text-text-muted" />
                <span>Save</span>
                <span className="ml-auto text-[10px] text-text-muted font-mono">⌘S</span>
              </button>

              <div className="h-px bg-border my-1" />

              <button
                onClick={() => { closeMenu(); onOpenAISettings(); }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-text-primary hover:bg-black/5 transition-colors"
              >
                <Sparkles size={14} className={aiModel ? "text-accent" : "text-text-muted"} />
                <span>AI Settings</span>
                {aiModel && <span className="ml-auto text-[10px] text-text-muted truncate max-w-[80px]">{aiModel}</span>}
              </button>

              <div className="h-px bg-border my-1" />

              <button
                onClick={() => { closeMenu(); onOpenShortcutsHelp(); }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-text-primary hover:bg-black/5 transition-colors"
              >
                <HelpCircle size={14} className="text-text-muted" />
                <span>Keyboard Shortcuts</span>
                <span className="ml-auto text-[10px] text-text-muted font-mono">⌘?</span>
              </button>

              <div className="h-px bg-border my-1" />

              <div className="flex items-center gap-2.5 w-full px-3 py-2 text-xs text-text-primary">
                <Sun size={14} className="text-text-muted" />
                <span className="flex-1">Theme</span>
                <ThemeToggle theme={theme} onToggle={onToggleTheme} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
