import { useRef, useEffect, useCallback, useState } from "react";
import type { Editor } from "@tiptap/react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import type { UnlistenFn } from "@tauri-apps/api/event";
import { useTheme } from "./hooks/useTheme";
import { useFileOps } from "./hooks/useFileOps";
import { useImagePaste } from "./hooks/useImagePaste";
import { useFileDrop } from "./hooks/useFileDrop";
import { TipTapEditor } from "./components/Editor";
import { RawProseMirrorEditor } from "./components/RawProseMirrorEditor";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { FindReplaceBar } from "./components/FindReplaceBar";
import { exportToPdf } from "./lib/pdf";

function App() {
  const { theme, toggleTheme } = useTheme();
  const { fileState, updateContent, openFile, saveFile, saveFileAs, newFile, loadFile } = useFileOps();
  const editorRef = useRef<Editor | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [findReplaceVisible, setFindReplaceVisible] = useState(false);
  const [rawMode, setRawMode] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Compute file directory for image path resolution
  const fileDir = fileState.path ? fileState.path.substring(0, fileState.path.lastIndexOf("/")) : null;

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

  // Image paste (only in WYSIWYG mode)
  useImagePaste({
    editor: rawMode ? null : editor,
    filePath: fileState.path,
    onError: (msg) => setError(msg),
    onNeedSave: () => setError("Save the file first to store images alongside it"),
  });

  // File drag-and-drop
  const handleDropOpen = useCallback(async (path: string) => {
    try {
      await loadFile(path);
    } catch (err) {
      setError(`Failed to open dropped file: ${err}`);
    }
  }, [loadFile]);

  useFileDrop({
    editor: rawMode ? null : editor,
    filePath: fileState.path,
    onOpenFile: handleDropOpen,
    onError: (msg) => setError(msg),
    onNeedSave: () => setError("Save the file first to store images alongside it"),
  });

  // Visual drag-over indicator
  useEffect(() => {
    let dragCounter = 0;
    const handleDragEnter = (e: DragEvent) => {
      dragCounter++;
      if (e.dataTransfer?.types.includes("Files")) {
        setIsDragOver(true);
      }
    };
    const handleDragLeave = () => {
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        setIsDragOver(false);
      }
    };
    const handleDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
      }
    };
    const handleDrop = () => {
      dragCounter = 0;
      setIsDragOver(false);
    };

    window.addEventListener("dragenter", handleDragEnter);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("drop", handleDrop);

    return () => {
      window.removeEventListener("dragenter", handleDragEnter);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("drop", handleDrop);
    };
  }, []);

  // Handle files opened with the app (double-click .md file)
  useEffect(() => {
    let unlisten: UnlistenFn | undefined;

    const setup = async () => {
      const { getCurrentWebview } = await import("@tauri-apps/api/webview");
      unlisten = await getCurrentWebview().listen("tauri://open-file", (event: any) => {
        const path = event.payload;
        if (path && typeof path === "string") {
          loadFile(path).catch((err) => setError(`Failed to open file: ${err}`));
        }
      });
    };

    setup();
    return () => { unlisten?.(); };
  }, [loadFile]);

  // PDF export
  const handleExportPdf = useCallback(async () => {
    if (!editorRef.current) return;
    setExporting(true);
    try {
      const html = editorRef.current.getHTML();
      const blob = await exportToPdf(html, {
        title: fileState.name.replace(/\.md$/, ""),
        pageNumbers: true,
      });
      const path = await save({
        filters: [{ name: "PDF", extensions: ["pdf"] }],
        defaultPath: fileState.name.replace(/\.md$/, "") + ".pdf",
      });
      if (!path) {
        setExporting(false);
        return;
      }
      const arrayBuffer = await blob.arrayBuffer();
      await writeFile(path, new Uint8Array(arrayBuffer));
      setError(null);
    } catch (err) {
      setError(`PDF export failed: ${err}`);
    } finally {
      setExporting(false);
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
        if (e.shiftKey) saveFileAs(); else saveFile();
      }
      else if (mod && e.key === "\\") { e.preventDefault(); setSidebarVisible((v) => !v); }
      else if (mod && e.key === "f") { e.preventDefault(); setFindReplaceVisible((v) => !v); }
      else if (mod && e.shiftKey && e.key === "M") { e.preventDefault(); setRawMode((v) => !v); }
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
        rawMode={rawMode}
        onToggleRawMode={() => setRawMode((v) => !v)}
        exporting={exporting}
      />
      {findReplaceVisible && (
        <FindReplaceBar
          editor={editor}
          onClose={() => setFindReplaceVisible(false)}
        />
      )}
      <div className="flex flex-1 overflow-hidden">
        {sidebarVisible && (
          <aside className="w-56 border-r border-border bg-bg-sidebar overflow-y-auto flex flex-col shrink-0">
            <div className="p-3 text-xs font-medium text-text-muted uppercase tracking-wider border-b border-border">
              Outline
            </div>
            <Sidebar editor={editor} />
          </aside>
        )}
        {rawMode ? (
          <RawProseMirrorEditor
            ref={editorRef}
            content={fileState.content}
            onUpdate={updateContent}
            onEditorReady={setEditor}
          />
        ) : (
          <TipTapEditor
            content={fileState.content}
            onUpdate={updateContent}
            editorRef={editorRef}
            fileDir={fileDir}
            onEditorReady={setEditor}
          />
        )}
      </div>
      {isDragOver && (
        <div className="fixed inset-0 z-40 pointer-events-none flex items-center justify-center">
          <div className="absolute inset-0 bg-accent/10 backdrop-blur-[2px]" />
          <div className="bg-surface border-2 border-dashed border-accent rounded-2xl px-8 py-6 shadow-lg">
            <p className="text-text-primary text-lg font-medium">Drop file to open</p>
            <p className="text-text-muted text-sm mt-1">.md files &middot; images</p>
          </div>
        </div>
      )}
      {exporting && (
        <div className="fixed bottom-4 right-4 bg-accent text-white px-4 py-2.5 rounded-lg shadow-lg text-sm z-50 flex items-center gap-2.5">
          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span>Exporting PDF…</span>
        </div>
      )}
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
