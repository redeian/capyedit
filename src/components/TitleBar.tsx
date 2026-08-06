import { useState, useRef, useEffect, memo } from "react";
import { FileText, Save, FolderOpen, Plus, FileDown, PanelRightOpen, Sparkles, HelpCircle, Bot, Settings, Sun, Presentation, FileType2 } from "lucide-react";
import { AnimatedPresence } from "./AnimatedPresence";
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
  onExportWord: () => void;
  onToggleSidebar: () => void;
  sidebarVisible: boolean;
  rawMode: boolean;
  onToggleRawMode: () => void;
  exporting?: "pdf" | "word" | null;
  onOpenAISettings: () => void;
  onOpenPdfSettings?: () => void;
  onOpenShortcutsHelp: () => void;
  aiModel: string;
  hermesConnected: boolean;
  onOpenHermes: () => void;
  onPresent: () => void;
}

export const TitleBar = memo(function TitleBar({
  fileName,
  isDirty,
  theme,
  onToggleTheme,
  onNew,
  onOpen,
  onSave,
  onExportPdf,
  onExportWord,
  onToggleSidebar,
  sidebarVisible,
  rawMode,
  onToggleRawMode,
  exporting = null,
  onOpenAISettings,
  onOpenPdfSettings,
  onOpenShortcutsHelp,
  aiModel,
  hermesConnected,
  onOpenHermes,
  onPresent,
}: TitleBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen && !exportMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
        setExportMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [menuOpen, exportMenuOpen]);

  useEffect(() => {
    if (!menuOpen && !exportMenuOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setExportMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [menuOpen, exportMenuOpen]);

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
        <div className="relative" ref={exportMenuRef}>
          <button
            onClick={() => setExportMenuOpen((v) => !v)}
            disabled={!!exporting}
            className={`p-1.5 rounded transition-colors ${exporting ? "opacity-40 cursor-not-allowed" : "hover:bg-black/5"}`}
            title={exporting ? `Exporting ${exporting === "pdf" ? "PDF" : "Word"}…` : "Export"}
          >
            <FileDown size={16} />
          </button>

          <AnimatedPresence open={exportMenuOpen} origin="top left">
            <div className="absolute left-0 top-full mt-1 w-44 glass-pop rounded-xl py-1.5 z-50">
              <button
                onClick={() => { setExportMenuOpen(false); onExportPdf(); }}
                className="glass-pop-item text-xs"
              >
                <span className="glass-pop-icon">
                  <FileDown size={14} />
                </span>
                <span>PDF</span>
                <span className="ml-auto text-[10px] text-text-muted">.pdf</span>
              </button>
              <button
                onClick={() => { setExportMenuOpen(false); onExportWord(); }}
                className="glass-pop-item text-xs"
              >
                <span className="glass-pop-icon">
                  <FileType2 size={14} />
                </span>
                <span>Word</span>
                <span className="ml-auto text-[10px] text-text-muted">.docx</span>
              </button>
            </div>
          </AnimatedPresence>
        </div>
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
          onClick={onPresent}
          className="p-1.5 rounded hover:bg-black/5 transition-colors"
          title="Present (Cmd+Shift+P)"
        >
          <Presentation size={16} />
        </button>
      </div>

      {/* Center: file name */}
      <div className="flex items-center gap-2 text-sm text-text-muted">
        <FileText size={14} />
        <span>{fileName}</span>
        {isDirty && <span className="text-accent font-bold">●</span>}
      </div>

      {/* Right: Visual/Source toggle + Hermes + settings menu */}
      <div className="flex items-center gap-1">
        <div className="flex items-center bg-black/5 rounded-md p-0.5">
          <button
            onClick={onToggleRawMode}
            className={`text-[11px] px-2 py-1 rounded transition-colors active:scale-[0.97] ${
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
            className={`text-[11px] px-2 py-1 rounded transition-colors active:scale-[0.97] ${
              rawMode
                ? "bg-surface text-text-primary shadow-sm font-medium"
                : "text-text-muted hover:text-text-primary"
            }`}
            title="Raw markdown view (Cmd+Shift+M)"
          >
            Source
          </button>
        </div>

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

          <AnimatedPresence open={menuOpen} origin="top right">
            <div className="absolute right-0 top-full mt-1 w-56 glass-pop rounded-xl py-1.5 z-50">
              <button
                onClick={() => { closeMenu(); onOpenAISettings(); }}
                className="glass-pop-item text-xs"
              >
                <span className="glass-pop-icon">
                  <Sparkles size={14} className={aiModel ? "text-accent" : ""} />
                </span>
                <span>AI Settings</span>
                <span className="flex items-center gap-2 ml-auto">
                  {aiModel && (
                    <span className="text-[10px] text-text-muted truncate max-w-[80px]">{aiModel}</span>
                  )}
                  <span className="text-[10px] text-text-muted font-mono">⌘J</span>
                </span>
              </button>

              {onOpenPdfSettings && (
                <button
                  onClick={() => { closeMenu(); onOpenPdfSettings(); }}
                  className="glass-pop-item text-xs"
                >
                  <span className="glass-pop-icon">
                    <FileDown size={14} />
                  </span>
                  <span>Export Settings</span>
                </button>
              )}

              <div className="glass-pop-divider" />

              <button
                onClick={() => { closeMenu(); onOpenShortcutsHelp(); }}
                className="glass-pop-item text-xs"
              >
                <span className="glass-pop-icon">
                  <HelpCircle size={14} />
                </span>
                <span>Keyboard Shortcuts</span>
                <span className="ml-auto text-[10px] text-text-muted font-mono">⌘?</span>
              </button>

              <div className="glass-pop-divider" />

              <div className="glass-pop-item text-xs cursor-default">
                <span className="glass-pop-icon">
                  <Sun size={14} />
                </span>
                <span className="flex-1">Theme</span>
                <span onClick={(e) => e.stopPropagation()}>
                  <ThemeToggle theme={theme} onToggle={onToggleTheme} />
                </span>
              </div>
            </div>
          </AnimatedPresence>
        </div>
      </div>
    </div>
  );
});
