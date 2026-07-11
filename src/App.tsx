import { useRef, useEffect, useCallback, useState } from "react";
import type { Editor } from "@tiptap/react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { useTheme } from "./hooks/useTheme";
import { useFileOps } from "./hooks/useFileOps";
import { useImagePaste } from "./hooks/useImagePaste";
import { TipTapEditor } from "./components/Editor";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { exportToPdf } from "./lib/pdf";

function App() {
  const { theme, toggleTheme } = useTheme();
  const { fileState, updateContent, openFile, saveFile, saveFileAs, newFile } = useFileOps();
  const editorRef = useRef<Editor | null>(null);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auto-dismiss error toasts
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Close confirmation for unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (fileState.isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [fileState.isDirty]);

  // Image paste
  useImagePaste({
    editor: editorRef.current,
    filePath: fileState.path,
    onError: (msg) => setError(msg),
    onNeedSave: () => setError("Save the file first to store images alongside it"),
  });

  // PDF export
  const handleExportPdf = useCallback(async () => {
    if (!editorRef.current) return;
    try {
      const editorElement = editorRef.current.view.dom;
      const blob = await exportToPdf(editorElement);
      const path = await save({
        filters: [{ name: "PDF", extensions: ["pdf"] }],
        defaultPath: fileState.name.replace(/\.md$/, "") + ".pdf",
      });
      if (!path) return;
      const arrayBuffer = await blob.arrayBuffer();
      await writeFile(path, new Uint8Array(arrayBuffer));
    } catch (err) {
      setError(`PDF export failed: ${err}`);
    }
  }, [fileState.name]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === "n") { e.preventDefault(); newFile(); }
      else if (mod && e.key === "o") { e.preventDefault(); openFile(); }
      else if (mod && e.key === "s") {
        e.preventDefault();
        e.shiftKey ? saveFileAs() : saveFile();
      }
      else if (mod && e.key === "\\") { e.preventDefault(); setSidebarVisible((v) => !v); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [newFile, openFile, saveFile, saveFileAs]);

  return (
    <div className="h-screen flex flex-col">
      <TitleBar
        fileName={fileState.name}
        isDirty={fileState.isDirty}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNew={newFile}
        onOpen={openFile}
        onSave={saveFile}
        onExportPdf={handleExportPdf}
        onToggleSidebar={() => setSidebarVisible((v) => !v)}
        sidebarVisible={sidebarVisible}
      />
      <div className="flex flex-1 overflow-hidden">
        {sidebarVisible && (
          <aside className="w-56 border-r border-border bg-bg-sidebar overflow-y-auto flex flex-col shrink-0">
            <div className="p-3 text-xs font-medium text-text-muted uppercase tracking-wider border-b border-border">
              Outline
            </div>
            <Sidebar editor={editorRef.current} />
          </aside>
        )}
        <TipTapEditor
          content={fileState.content}
          onUpdate={updateContent}
          editorRef={editorRef}
        />
      </div>
      {error && (
        <div className="fixed bottom-4 right-4 bg-red-500 text-white px-4 py-2 rounded-lg shadow-lg text-sm z-50 flex items-center gap-3">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold hover:opacity-80">&times;</button>
        </div>
      )}
    </div>
  );
}

export default App;
