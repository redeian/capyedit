import { useState, useRef, useEffect, memo } from "react";
import { FileText, Save, FolderOpen, Plus, FileDown, PanelRightOpen, HelpCircle, Bot, Settings, Presentation, FileType2, Focus, Sparkles } from "lucide-react";
import { AnimatedPresence } from "./AnimatedPresence";

interface TitleBarProps {
  fileName: string;
  isDirty: boolean;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onExportPdf: () => void;
  onExportWord: () => void;
  onExportPptx: () => void;
  onToggleSidebar: () => void;
  sidebarVisible: boolean;
  onToggleAiPanel?: () => void;
  aiPanelOpen?: boolean;
  rawMode: boolean;
  onToggleRawMode: () => void;
  /** Show the Visual/Source toggle. Hidden for non-markdown (code/data) files. */
  canToggleSource?: boolean;
  exporting?: "pdf" | "word" | "pptx" | null;
  onOpenSettings: () => void;
  onOpenShortcutsHelp: () => void;
  hermesConnected: boolean;
  onOpenHermes: () => void;
  onPresent: () => void;
  onToggleZenMode?: () => void;
}

export const TitleBar = memo(function TitleBar({
  fileName,
  isDirty,
  onNew,
  onOpen,
  onSave,
  onExportPdf,
  onExportWord,
  onExportPptx,
  onToggleSidebar,
  sidebarVisible,
  onToggleAiPanel,
  aiPanelOpen = false,
  rawMode,
  onToggleRawMode,
  canToggleSource = true,
  exporting = null,
  onOpenSettings,
  onOpenShortcutsHelp,
  hermesConnected,
  onOpenHermes,
  onPresent,
  onToggleZenMode,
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
            title={exporting ? `Exporting ${exporting === "pdf" ? "PDF" : exporting === "word" ? "Word" : "PowerPoint"}…` : "Export"}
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
              <button
                onClick={() => { setExportMenuOpen(false); onExportPptx(); }}
                className="glass-pop-item text-xs"
              >
                <span className="glass-pop-icon">
                  <Presentation size={14} />
                </span>
                <span>PowerPoint</span>
                <span className="ml-auto text-[10px] text-text-muted">.pptx</span>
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
        <button
          onClick={onToggleZenMode}
          className="p-1.5 rounded hover:bg-black/5 transition-colors"
          title="Zen mode"
        >
          <Focus size={16} />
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
        {canToggleSource && (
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
        )}

        <button
          onClick={onToggleAiPanel}
          className={`p-1.5 rounded hover:bg-black/5 transition-colors ${aiPanelOpen ? "bg-black/5 text-accent" : "text-text-muted"}`}
          title="AI Assistant (Cmd+J)"
        >
          <Sparkles size={16} />
        </button>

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
                onClick={() => { closeMenu(); onOpenSettings(); }}
                className="glass-pop-item text-xs"
              >
                <span className="glass-pop-icon">
                  <Settings size={14} />
                </span>
                <span>Settings</span>
                <span className="ml-auto text-[10px] text-text-muted font-mono">⌘,</span>
              </button>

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
            </div>
          </AnimatedPresence>
        </div>
      </div>
    </div>
  );
});
