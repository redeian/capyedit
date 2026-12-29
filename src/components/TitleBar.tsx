import { useState, useRef, useEffect, memo } from "react";
import {
  FileText,
  Save,
  FolderOpen,
  Plus,
  FileDown,
  PanelLeft,
  HelpCircle,
  Settings,
  Presentation,
  FileType2,
  Focus,
  Sparkles,
  Eye,
} from "lucide-react";
import { AnimatedPresence } from "./AnimatedPresence";
import { stripMdExtension } from "../lib/workspaceFs";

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
  showLatexPreviewToggle?: boolean;
  latexPreviewOpen?: boolean;
  onToggleLatexPreview?: () => void;
  exporting?: "pdf" | "word" | "pptx" | null;
  onOpenSettings: () => void;
  onOpenShortcutsHelp: () => void;
  onPresent: () => void;
  onToggleZenMode?: () => void;
  onRenameFile?: (newName: string) => void | Promise<unknown>;
}

const iconBtnClass =
  "w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 ease-[var(--ease-spring)] hover:scale-[1.06] active:scale-[0.92] text-text-muted hover:text-text-primary hover:bg-hover-bg";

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
  showLatexPreviewToggle = false,
  latexPreviewOpen = false,
  onToggleLatexPreview,
  exporting = null,
  onOpenSettings,
  onOpenShortcutsHelp,
  onPresent,
  onToggleZenMode,
  onRenameFile,
}: TitleBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);
  const renameHandledRef = useRef(false);

  useEffect(() => {
    if (isRenaming && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [isRenaming]);

  useEffect(() => {
    setIsRenaming(false);
  }, [fileName, onRenameFile]);

  const startRename = () => {
    if (!onRenameFile) return;
    setMenuOpen(false);
    setExportMenuOpen(false);
    renameHandledRef.current = false;
    setRenameDraft(stripMdExtension(fileName));
    setIsRenaming(true);
  };

  const cancelRename = () => {
    renameHandledRef.current = true;
    setIsRenaming(false);
  };

  const commitRename = () => {
    if (renameHandledRef.current) return;
    renameHandledRef.current = true;
    setIsRenaming(false);
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== stripMdExtension(fileName) && trimmed !== fileName) {
      void onRenameFile?.(trimmed);
    }
  };

  useEffect(() => {
    if (!menuOpen && !exportMenuOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuOpen && menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(target)) {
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

  const exportOptions = [
    { label: "PDF", ext: ".pdf", Icon: FileDown, action: onExportPdf },
    { label: "Word", ext: ".docx", Icon: FileType2, action: onExportWord },
    { label: "PowerPoint", ext: ".pptx", Icon: Presentation, action: onExportPptx },
  ];

  return (
    <div
      data-tauri-drag-region
      className="relative z-30 h-[52px] flex items-center justify-between px-3 bg-transparent select-none shrink-0"
    >
      {/* Left: traffic light clearance + Liquid Glass capsules */}
      <div className="macos-traffic-inset flex items-center gap-2 shrink-0">
        {/* Capsule 1: Sidebar toggle + file operations + export */}
        <div
          className={`relative ${exportMenuOpen ? "z-20" : ""} liquid-glass-capsule h-8 rounded-full px-1 flex items-center gap-0.5`}
        >
          <button
            onClick={onToggleSidebar}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 ease-[var(--ease-spring)] hover:scale-[1.06] active:scale-[0.92] ${
              sidebarVisible
                ? "bg-accent-soft text-accent"
                : "text-text-muted hover:text-text-primary hover:bg-hover-bg"
            }`}
            title="Toggle sidebar (Cmd+E / Cmd+\)"
          >
            <PanelLeft size={15} />
          </button>

          <div className="w-px h-3.5 bg-border mx-0.5" />

          <button onClick={onNew} className={iconBtnClass} title="New file (Cmd+N)">
            <Plus size={15} />
          </button>
          <button onClick={onOpen} className={iconBtnClass} title="Open file (Cmd+O)">
            <FolderOpen size={15} />
          </button>
          <button onClick={onSave} className={iconBtnClass} title="Save (Cmd+S)">
            <Save size={15} />
          </button>

          <div className="relative" ref={exportMenuRef}>
            <button
              onClick={() => {
                setMenuOpen(false);
                setExportMenuOpen((v) => !v);
              }}
              disabled={!!exporting}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 ease-[var(--ease-spring)] hover:scale-[1.06] active:scale-[0.92] ${
                exporting
                  ? "opacity-40 cursor-not-allowed text-text-muted"
                  : exportMenuOpen
                    ? "bg-hover-bg text-text-primary"
                    : "text-text-muted hover:text-text-primary hover:bg-hover-bg"
              }`}
              title={
                exporting
                  ? `Exporting ${exporting === "pdf" ? "PDF" : exporting === "word" ? "Word" : "PowerPoint"}…`
                  : "Export"
              }
            >
              <FileDown size={15} />
            </button>

            <AnimatedPresence open={exportMenuOpen} origin="top left">
              <div className="absolute left-0 top-full mt-1.5 w-44 glass-pop rounded-2xl py-1.5 px-1.5 z-50">
                {exportOptions.map(({ label, ext, Icon, action }) => (
                  <button
                    key={label}
                    onClick={() => {
                      setExportMenuOpen(false);
                      action();
                    }}
                    className="glass-pop-item text-xs"
                  >
                    <span className="glass-pop-icon">
                      <Icon size={14} />
                    </span>
                    <span>{label}</span>
                    <span className="ml-auto text-[10px] text-text-muted">{ext}</span>
                  </button>
                ))}
              </div>
            </AnimatedPresence>
          </div>
        </div>

        {/* Capsule 2: Present & Zen modes */}
        <div className="liquid-glass-capsule h-8 rounded-full px-1 flex items-center gap-0.5">
          <button
            onClick={onPresent}
            className={iconBtnClass}
            title="Present (Cmd+Shift+P)"
          >
            <Presentation size={15} />
          </button>
          <button
            onClick={onToggleZenMode}
            className={iconBtnClass}
            title="Zen mode"
          >
            <Focus size={15} />
          </button>
        </div>
      </div>

      {/* Center: draggable document title */}
      <div
        data-tauri-drag-region
        className="flex-1 flex items-center justify-center gap-1.5 min-w-0 px-3"
      >
        {onRenameFile ? (
          isRenaming ? (
            <input
              ref={renameInputRef}
              type="text"
              aria-label="Rename current file"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  commitRename();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  cancelRename();
                }
              }}
              className="w-56 max-w-full rounded-md border border-accent/60 bg-surface px-2 py-0.5 text-center text-[13px] font-semibold tracking-[-0.01em] text-text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            />
          ) : (
            <>
              <button
                type="button"
                onClick={startRename}
                title="Click to rename"
                aria-label={`Rename ${fileName}`}
                className="inline-flex items-center gap-1.5 min-w-0 max-w-full px-2 py-0.5 rounded-md hover:bg-hover-bg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent transition-colors cursor-text"
              >
                <FileText size={13} className="text-text-muted/70 shrink-0" />
                <span className="text-[13px] font-semibold tracking-[-0.01em] text-text-primary truncate">
                  {fileName}
                </span>
              </button>
              {isDirty && (
                <span className="text-accent text-[10px] leading-none shrink-0 pointer-events-none">●</span>
              )}
            </>
          )
        ) : (
          <>
            <FileText size={13} className="text-text-muted/70 shrink-0 pointer-events-none" />
            <span className="text-[13px] font-semibold tracking-[-0.01em] text-text-primary truncate pointer-events-none">
              {fileName}
            </span>
            {isDirty && (
              <span className="text-accent text-[10px] leading-none shrink-0 pointer-events-none">●</span>
            )}
          </>
        )}
      </div>

      {/* Right: Visual/Source segmented capsule + Tools capsule */}
      <div className="flex items-center gap-2 shrink-0">
        {canToggleSource && (
          <div className="liquid-glass-capsule h-8 rounded-full p-0.5 flex items-center">
            <button
              onClick={onToggleRawMode}
              className={`text-[11px] h-full px-2.5 rounded-full transition-all duration-200 ease-[var(--ease-spring)] active:scale-[0.95] ${
                !rawMode
                  ? "bg-surface text-text-primary shadow-xs font-medium"
                  : "text-text-muted hover:text-text-primary"
              }`}
              title="WYSIWYG view (Cmd+Shift+M)"
            >
              Visual
            </button>
            <button
              onClick={onToggleRawMode}
              className={`text-[11px] h-full px-2.5 rounded-full transition-all duration-200 ease-[var(--ease-spring)] active:scale-[0.95] ${
                rawMode
                  ? "bg-surface text-text-primary shadow-xs font-medium"
                  : "text-text-muted hover:text-text-primary"
              }`}
              title="Raw markdown view (Cmd+Shift+M)"
            >
              Source
            </button>
          </div>
        )}

        {showLatexPreviewToggle && onToggleLatexPreview && (
          <button
            type="button"
            data-testid="titlebar-latex-preview-btn"
            aria-pressed={latexPreviewOpen}
            onClick={onToggleLatexPreview}
            title="LaTeX PDF Preview (Cmd+Shift+L)"
            className={`liquid-glass-capsule h-8 rounded-full px-2.5 flex items-center gap-1.5 text-[11px] font-medium transition-all duration-150 ease-[var(--ease-spring)] active:scale-[0.95] cursor-pointer ${
              latexPreviewOpen ? "text-accent ring-1 ring-accent/30" : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Eye size={13} />
            <span>Preview</span>
          </button>
        )}

        <div
          className={`relative ${menuOpen ? "z-20" : ""} liquid-glass-capsule h-8 rounded-full px-1 flex items-center gap-0.5`}
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onToggleAiPanel}
            className={`group w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 ease-[var(--ease-spring)] hover:scale-[1.06] active:scale-[0.92] ${
              aiPanelOpen
                ? "bg-accent-soft text-accent"
                : "text-text-muted hover:text-text-primary hover:bg-hover-bg"
            }`}
            title="AI Assistant (Cmd+J)"
          >
            <Sparkles
              size={15}
              className={`transition-transform duration-200 ease-[var(--ease-spring)] ${
                aiPanelOpen ? "scale-110" : "group-hover:scale-110"
              }`}
            />
          </button>

          <div className="w-px h-3.5 bg-border mx-0.5" />

          <div className="relative" ref={menuRef}>
            <button
              onClick={() => {
                setExportMenuOpen(false);
                setMenuOpen((v) => !v);
              }}
              className={`group w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 ease-[var(--ease-spring)] hover:scale-[1.06] active:scale-[0.92] ${
                menuOpen
                  ? "bg-hover-bg text-text-primary"
                  : "text-text-muted hover:text-text-primary hover:bg-hover-bg"
              }`}
              title="Settings"
            >
              <Settings
                size={15}
                className={`transition-transform duration-200 ease-[var(--ease-spring)] ${
                  menuOpen ? "rotate-45" : "group-hover:rotate-[30deg]"
                }`}
              />
            </button>

            <AnimatedPresence open={menuOpen} origin="top right">
              <div className="absolute right-0 top-full mt-1.5 w-56 glass-pop rounded-2xl py-1.5 px-1.5 z-50">
                <button
                  onClick={() => {
                    closeMenu();
                    onOpenSettings();
                  }}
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
                  onClick={() => {
                    closeMenu();
                    onOpenShortcutsHelp();
                  }}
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
    </div>
  );
});
