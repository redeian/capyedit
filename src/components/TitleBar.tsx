import { FileText, Save, FolderOpen, Plus, FileDown, PanelRightOpen } from "lucide-react";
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
        <button onClick={onExportPdf} className="p-1.5 rounded hover:bg-black/5 transition-colors" title="Export PDF">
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

      <div className="flex items-center gap-2 text-sm text-text-muted">
        <FileText size={14} />
        <span>{fileName}</span>
        {isDirty && <span className="text-accent font-bold">●</span>}
      </div>

      <ThemeToggle theme={theme} onToggle={onToggleTheme} />
    </div>
  );
}
