import { useRef, useEffect, useCallback, useState, useMemo, lazy, Suspense } from "react";
import { X, Loader2 } from "lucide-react";
import type { Editor } from "@tiptap/react";
import { closeHistory, undoNoScroll, redoNoScroll } from "@tiptap/pm/history";
import { confirm } from "@tauri-apps/plugin-dialog";
import { LogicalPosition } from "@tauri-apps/api/dpi";
import { WebviewWindow, getCurrentWebviewWindow, getAllWebviewWindows } from "@tauri-apps/api/webviewWindow";
import { useTheme } from "./hooks/useTheme";
import { useFileOps } from "./hooks/useFileOps";
import { useWorkspace } from "./hooks/useWorkspace";
import { usePanelPresence } from "./hooks/usePanelPresence";
import { useFocusMode } from "./hooks/useFocusMode";
import { useDocumentExport } from "./hooks/useDocumentExport";
import { useTauriMenuEvents } from "./hooks/useTauriMenuEvents";
import { useAppShortcuts } from "./hooks/useAppShortcuts";
import { useWorkspaceActions } from "./hooks/useWorkspaceActions";
import { applyProfileTint, clearProfileTint } from "./lib/diaTint";
import { isPathInsideDir } from "./lib/workspaceFs";
import { useWysiwygEditor, type WysiwygEditorUIHandlers, type AutocompleteUIHandlers } from "./hooks/useWysiwygEditor";
import { useInlineAutocomplete } from "./hooks/useInlineAutocomplete";
import { useGrammarAssist } from "./hooks/useGrammarAssist";
import { useRecentFiles } from "./hooks/useRecentFiles";
import { useImagePaste } from "./hooks/useImagePaste";
import { useFileDrop } from "./hooks/useFileDrop";
import { useImageCleanup } from "./hooks/useImageCleanup";
import {
  getOtherWindowFilePaths,
  registerWindowFilePath,
  shouldSkipGarbageCollection,
  unregisterWindowFilePath,
} from "./lib/gcSafety";
import { useOllama } from "./hooks/useOllama";
import { usePdfTheme } from "./hooks/usePdfTheme";
import { useGeneralSettings } from "./hooks/useGeneralSettings";
import { useEditorZoom } from "./hooks/useEditorZoom";
import { useAutoUpdate } from "./hooks/useAutoUpdate";
import { APP_VERSION } from "./lib/appMeta";
import { TipTapEditor } from "./components/Editor";
import { RawProseMirrorEditor } from "./components/RawProseMirrorEditor";
import type { SourceCodeHandle, FindMatch } from "./components/SourceCodeEditor";
const SourceCodeEditor = lazy(() =>
  import("./components/SourceCodeEditor").then((m) => ({
    default: m.SourceCodeEditor,
  })),
);
import { isMarkdownFile, isLatexFile, highlightLanguage, stripExtension } from "./lib/fileFormat";
import {
  extractDocumentTitle,
  hasSettledTitleLine,
  isUntitledFileName,
} from "./lib/documentTitle";
import { captureCursorAnchor, type CursorAnchor } from "./lib/cursor";
import { TitleBar } from "./components/TitleBar";
import { Sidebar, type SidebarWorkspaceProps } from "./components/Sidebar";
import { FindReplaceBar } from "./components/FindReplaceBar";
import { AIEditToolbar } from "./components/AIEditToolbar";
import { ShortcutsHelp } from "./components/ShortcutsHelp";
import { StatusBar } from "./components/StatusBar";
import { AboutDialog } from "./components/AboutDialog";
import { AnimatedPresence } from "./components/AnimatedPresence";
import { AIChatSidebar } from "./components/AIChatSidebar";
import { GrammarReviewPanel } from "./components/GrammarReviewPanel";
const AISettingsPanel = lazy(() =>
  import("./components/AISettingsPanel").then((m) => ({
    default: m.AISettingsPanel,
  })),
);
const PresentMode = lazy(() =>
  import("./components/PresentMode").then((m) => ({
    default: m.PresentMode,
  })),
);
const LatexPreviewPanel = lazy(() =>
  import("./components/LatexPreviewPanel").then((m) => ({
    default: m.LatexPreviewPanel,
  })),
);
import { useLatexBib } from "./hooks/useLatexBib";
import { useLatexImages } from "./hooks/useLatexImages";
import { compileLatexToPdf, type LatexEngineChoice } from "./lib/latexCompiler";
import { PanelResizeHandle } from "./components/PanelResizeHandle";
import {
  LEFT_PANEL_MIN_WIDTH,
  PANEL_OUTER_MARGIN,
  RIGHT_PANEL_MIN_WIDTH,
  useResizablePanels,
} from "./hooks/useResizablePanels";
import { UniversalSearch } from "./components/UniversalSearch";
import type { SettingSearchEntry, UniversalSearchNote } from "./lib/universalSearch";
// PDF export is lazy-loaded on demand to keep initial bundle small

function normalizeComparablePath(rawPath: string): string {
  const slashed = rawPath.replace(/\\/g, "/").trim().replace(/\/{2,}/g, "/");
  if (slashed === "/" || /^[a-zA-Z]:\/$/.test(slashed)) return slashed;
  return slashed.replace(/\/+$/, "");
}

function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const {
    fileState,
    docSessionId,
    updateContent,
    syncContent,
    undo,
    redo,
    openFile,
    saveFile,
    saveFileAs,
    newFile,
    loadFile,
    openCreatedFile,
    updateFileLocation,
    markSaved,
  } = useFileOps();
  const { recentFiles, addRecentFile, removeRecentFile, clearRecentFiles } = useRecentFiles();
  const editorRef = useRef<Editor | null>(null);
  const wysiwygEditorRef = useRef<Editor | null>(null);
  const wysiwygUIHandlersRef = useRef<WysiwygEditorUIHandlers>({});
  const autocompleteHandlersRef = useRef<AutocompleteUIHandlers>({});
  const isMarkdownRef = useRef(true);
  const isLatexRef = useRef(false);
  const rawModeRef = useRef(false);
  const crossModeUndoneRef = useRef(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [sidebarVisible, setSidebarVisible] = useState(false);
  const [notification, setNotification] = useState<{
    message: string;
    kind: "error" | "info";
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [findReplaceVisible, setFindReplaceVisible] = useState(false);
  const [findMatches, setFindMatches] = useState<FindMatch[]>([]);
  const [findCurrentIndex, setFindCurrentIndex] = useState(0);
  const [modeAnchor, setModeAnchor] = useState<CursorAnchor | null>(null);

  // Stable callbacks so effects depending on them don't re-fire on every
  // render (an inline arrow gets a new identity each render, which previously
  // caused an infinite re-render/freeze via the find bar's onMatchesChange).
  const handleMatchesChange = useCallback((matches: FindMatch[], currentIndex: number) => {
    setFindMatches(matches);
    setFindCurrentIndex(currentIndex);
  }, []);
  const handleAnchorApplied = useCallback(() => setModeAnchor(null), []);

  const [rawMode, setRawMode] = useState(false);
  rawModeRef.current = rawMode;
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sourceCodeRef = useRef<SourceCodeHandle>(null);

  const handleRawUpdate = useCallback((text: string) => {
    crossModeUndoneRef.current = 0;
    syncContent(text);
  }, [syncContent]);

  useEffect(() => {
    crossModeUndoneRef.current = 0;
  }, [docSessionId]);

  // Unified undo/redo routing:
  // - Plain inputs / non-code textareas: preserve native form-field undo/redo (important for menu clicks)
  // - Non-markdown files (SourceCodeEditor): shared plain-text history via sourceCodeRef
  // - Markdown WYSIWYG: persistent TipTap editor's native prosemirror-history
  // - Markdown Source (RawProseMirrorEditor): undo local Source edits first, then fall back
  //   to the kept-alive WYSIWYG editor's history (and redo in reverse order)
  const handleUndo = useCallback(() => {
    const activeEl = document.activeElement as HTMLElement | null;
    const tag = activeEl?.tagName;
    const inPlainFormField =
      (tag === "INPUT" || tag === "TEXTAREA") &&
      !activeEl?.classList.contains("source-code-textarea");
    if (inPlainFormField) {
      document.execCommand?.("undo");
      return;
    }

    if (!isMarkdownRef.current) {
      if (isLatexRef.current) {
        const ed = editorRef.current;
        if (ed && !ed.isDestroyed && ed.can().undo()) {
          ed.chain().focus().undo().run();
        }
        return;
      }
      if (sourceCodeRef.current) sourceCodeRef.current.undo();
      else undo();
      return;
    }

    if (!rawModeRef.current) {
      const ed = wysiwygEditorRef.current;
      if (ed && !ed.isDestroyed && ed.can().undo()) {
        ed.chain().focus().undo().run();
      }
      return;
    }

    const rawEd = editorRef.current;
    if (rawEd && !rawEd.isDestroyed && rawEd.can().undo()) {
      rawEd.chain().focus().undo().run();
      return;
    }
    const wysEd = wysiwygEditorRef.current;
    if (wysEd && !wysEd.isDestroyed && wysEd.can().undo()) {
      if (undoNoScroll(wysEd.state, wysEd.view.dispatch)) {
        crossModeUndoneRef.current += 1;
      }
    }
  }, [undo]);

  const handleRedo = useCallback(() => {
    const activeEl = document.activeElement as HTMLElement | null;
    const tag = activeEl?.tagName;
    const inPlainFormField =
      (tag === "INPUT" || tag === "TEXTAREA") &&
      !activeEl?.classList.contains("source-code-textarea");
    if (inPlainFormField) {
      document.execCommand?.("redo");
      return;
    }

    if (!isMarkdownRef.current) {
      if (isLatexRef.current) {
        const ed = editorRef.current;
        if (ed && !ed.isDestroyed && ed.can().redo()) {
          ed.chain().focus().redo().run();
        }
        return;
      }
      if (sourceCodeRef.current) sourceCodeRef.current.redo();
      else redo();
      return;
    }

    if (!rawModeRef.current) {
      const ed = wysiwygEditorRef.current;
      if (ed && !ed.isDestroyed && ed.can().redo()) {
        ed.chain().focus().redo().run();
      }
      return;
    }

    const wysEd = wysiwygEditorRef.current;
    if (crossModeUndoneRef.current > 0 && wysEd && !wysEd.isDestroyed && wysEd.can().redo()) {
      if (redoNoScroll(wysEd.state, wysEd.view.dispatch)) {
        crossModeUndoneRef.current -= 1;
      }
      return;
    }
    const rawEd = editorRef.current;
    if (rawEd && !rawEd.isDestroyed && rawEd.can().redo()) {
      rawEd.chain().focus().redo().run();
    }
  }, [redo]);
  const [savedScrollTop, setSavedScrollTop] = useState(0);
  // Cursor anchor to restore when toggling between WYSIWYG and source mode.
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  useEffect(() => {
    if (aiSettingsOpen && !settingsLoaded) {
      setSettingsLoaded(true);
    }
  }, [aiSettingsOpen, settingsLoaded]);
  const [settingsCategory, setSettingsCategory] = useState<"general" | "ollama" | "pdf" | "about">("general");
  const autoUpdate = useAutoUpdate({
    onUpdateAvailable: (version) => {
      setNotification({
        message: `CapyEdit v${version} is available`,
        kind: "info",
        actionLabel: "Update",
        onAction: () => {
          setSettingsCategory("about");
          setAiSettingsOpen(true);
        },
      });
    },
  });
  const [universalSearchOpen, setUniversalSearchOpen] = useState(false);
  const pendingSearchJumpRef = useRef<{ path: string; query: string } | null>(null);
  const [aiToolbarVisible, setAiToolbarVisible] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [aiExpanded, setAiExpanded] = useState(false);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [slashMenuTrigger, setSlashMenuTrigger] = useState(0);
  const [presentMode, setPresentMode] = useState(false);
  const {
    zenMode,
    showZenExit,
    handleToggleZenMode,
    handleExitZenMode,
    handleZenMouseMove,
  } = useFocusMode();

  const [aiPanelVisible, setAiPanelVisible] = useState<boolean>(() => {
    return localStorage.getItem("capyedit_ai_panel_visible") === "true";
  });
  const [grammarPanelVisible, setGrammarPanelVisible] = useState<boolean>(false);
  const grammarPanelVisibleRef = useRef(grammarPanelVisible);
  grammarPanelVisibleRef.current = grammarPanelVisible;
  const [latexPreviewVisible, setLatexPreviewVisible] = useState<boolean>(false);
  const latexPreviewVisibleRef = useRef(latexPreviewVisible);
  latexPreviewVisibleRef.current = latexPreviewVisible;
  const [latexCompileTrigger, setLatexCompileTrigger] = useState<number>(0);
  const [aiPanelFocusTrigger, setAiPanelFocusTrigger] = useState<number>(0);

  const leftSidebarOpen = !zenMode && sidebarVisible;
  const leftPanel = usePanelPresence(leftSidebarOpen, { durationMs: 260, immediate: zenMode });
  const rightPanelOpen = !zenMode && aiPanelVisible;
  const rightPanel = usePanelPresence(rightPanelOpen, { durationMs: 260, immediate: zenMode });

  const handleToggleAiPanel = useCallback(() => {
    setAiPanelVisible((prev) => {
      const next = !prev;
      localStorage.setItem("capyedit_ai_panel_visible", String(next));
      if (next) {
        setGrammarPanelVisible(false);
        setLatexPreviewVisible(false);
        setAiPanelFocusTrigger((c) => c + 1);
      }
      return next;
    });
  }, []);



  const handleCloseAiPanel = useCallback(() => {
    setAiPanelVisible(false);
    localStorage.setItem("capyedit_ai_panel_visible", "false");
  }, []);

  // Document format: markdown-family files use the rich WYSIWYG editor (with
  // the Visual/Source toggle); code/data files (YAML, JSON, ...) use a single
  // syntax-highlighted source view and are never run through the Markdown
  // parser (which would mangle them).
  const isMarkdown = useMemo(() => {
    const name = fileState.name || "Untitled";
    const base = name.slice(name.lastIndexOf("/") + 1);
    // New / extension-less documents default to the rich Markdown editor.
    const noExtension = !base.includes(".");
    return noExtension || isMarkdownFile(name);
  }, [fileState.name]);
  isMarkdownRef.current = isMarkdown;
  const isLatex = useMemo(
    () => isLatexFile(fileState.name || ""),
    [fileState.name],
  );
  isLatexRef.current = isLatex;
  const assistActive = (isMarkdown && !rawMode) || isLatex;
  const grammarPanelOpen = !zenMode && assistActive && grammarPanelVisible;
  const grammarPanel = usePanelPresence(grammarPanelOpen, { durationMs: 260, immediate: zenMode });
  const latexPreviewOpen = !zenMode && isLatex && latexPreviewVisible;
  const latexPreviewPanel = usePanelPresence(latexPreviewOpen, { durationMs: 260, immediate: zenMode });
  const panelResize = useResizablePanels({
    leftOpen: leftSidebarOpen,
    rightOpen: rightPanelOpen || grammarPanelOpen || latexPreviewOpen,
  });
  const sourceLanguage = useMemo(
    () => highlightLanguage(fileState.name || "Untitled") ?? "plaintext",
    [fileState.name],
  );

  const ollama = useOllama();
  const {
    recentFilesCount,
    setRecentFilesCount,
    showStatusBar,
    setShowStatusBar,
    wordWrap,
    toggleWordWrap,
    homeFolder,
    setHomeFolder,
  } = useGeneralSettings();
  const workspace = useWorkspace({ customHomeFolder: homeFolder });
  const { zoom, setZoom, zoomIn, zoomOut, resetZoom } = useEditorZoom();
  const { pdfTheme, applyPdfTheme, pdfCustomSettings, updatePdfCustomSetting, resetPdfCustomSettings, clearPdfCustomSettings } = usePdfTheme();

  // Sync Dia profile tint via CSS custom properties without altering documentElement.className
  useEffect(() => {
    if (workspace.activeProfile) {
      applyProfileTint(workspace.activeProfile.tint, theme);
    } else {
      clearProfileTint();
    }
    return () => {
      clearProfileTint();
    };
  }, [workspace.activeProfile, theme]);

  // Keep latest fileState & workspace refs for stale-closure-safe auto-save and flushing
  const fileStateRef = useRef(fileState);
  fileStateRef.current = fileState;
  const workspaceHomePathRef = useRef(workspace.homePath);
  workspaceHomePathRef.current = workspace.homePath;
  const writeNoteRef = useRef(workspace.writeNote);
  writeNoteRef.current = workspace.writeNote;
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightWriteRef = useRef<Promise<void>>(Promise.resolve());
  const flushInFlightRef = useRef<Promise<boolean> | null>(null);
  const flushPendingForceRef = useRef(false);
  const lastFlushedContentRef = useRef<{ path: string; content: string } | null>(null);
  const deletingTargetRef = useRef<{ type: "note" | "project"; path: string } | null>(null);
  const selectNoteRequestIdRef = useRef(0);
  const shouldFocusEditorRef = useRef(false);
  const docSessionIdRef = useRef(docSessionId);
  docSessionIdRef.current = docSessionId;
  const autoRenameDoneSessionsRef = useRef<Set<number>>(new Set());
  const renameWorkspaceNoteRef = useRef(workspace.renameNote);
  renameWorkspaceNoteRef.current = workspace.renameNote;

  const isWorkspaceNotePath = useCallback(
    (
      targetPath: string | null | undefined,
      homeDirPath: string | null = workspaceHomePathRef.current,
    ): boolean => {
      return Boolean(targetPath && homeDirPath && isPathInsideDir(targetPath, homeDirPath));
    },
    [],
  );

  const isPathBlockedByDelete = useCallback((targetPath: string | null | undefined): boolean => {
    const target = deletingTargetRef.current;
    if (!target || !targetPath) return false;
    if (target.type === "note") {
      return normalizeComparablePath(targetPath) === target.path;
    }
    return isPathInsideDir(targetPath, target.path);
  }, []);

  const clearAutoSaveTimer = useCallback(() => {
    if (autoSaveTimerRef.current !== null) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, []);

  const runSerializedWrite = useCallback((notePath: string, content: string): Promise<void> => {
    const nextWrite = inFlightWriteRef.current
      .catch(() => {})
      .then(() => writeNoteRef.current(notePath, content));
    inFlightWriteRef.current = nextWrite;
    return nextWrite;
  }, []);

  const maybeAutoRenameUntitledNote = useCallback(
    async (options?: { force?: boolean }): Promise<boolean> => {
      const sessionId = docSessionIdRef.current;
      const latest = fileStateRef.current;
      if (
        !latest.path ||
        !isWorkspaceNotePath(latest.path) ||
        isPathBlockedByDelete(latest.path) ||
        !isUntitledFileName(latest.name) ||
        autoRenameDoneSessionsRef.current.has(sessionId)
      ) {
        return false;
      }

      if (!options?.force && !hasSettledTitleLine(latest.content)) {
        return false;
      }

      const candidateTitle = extractDocumentTitle(latest.content);
      if (!candidateTitle) {
        return false;
      }

      autoRenameDoneSessionsRef.current.add(sessionId);
      const targetPath = latest.path;
      let renamed = false;

      const nextOp = inFlightWriteRef.current
        .catch(() => {})
        .then(async () => {
          const current = fileStateRef.current;
          if (
            docSessionIdRef.current !== sessionId ||
            !current.path ||
            normalizeComparablePath(current.path) !== normalizeComparablePath(targetPath) ||
            !isWorkspaceNotePath(current.path) ||
            isPathBlockedByDelete(current.path) ||
            !isUntitledFileName(current.name)
          ) {
            return;
          }

          const freshTitle = extractDocumentTitle(current.content);
          if (!freshTitle) return;

          try {
            const res = await renameWorkspaceNoteRef.current(current.path, freshTitle);
            if (
              docSessionIdRef.current === sessionId &&
              fileStateRef.current.path &&
              normalizeComparablePath(fileStateRef.current.path) ===
                normalizeComparablePath(current.path)
            ) {
              updateFileLocation(res.newPath, res.newName);
              if (
                lastFlushedContentRef.current &&
                normalizeComparablePath(lastFlushedContentRef.current.path) ===
                  normalizeComparablePath(res.oldPath)
              ) {
                lastFlushedContentRef.current = {
                  path: res.newPath,
                  content: lastFlushedContentRef.current.content,
                };
              }
              renamed = true;
            }
          } catch {
            // Auto-rename is best-effort; keep the saved Untitled file intact.
          }
        });

      inFlightWriteRef.current = nextOp;
      await nextOp;
      return renamed;
    },
    [isPathBlockedByDelete, isWorkspaceNotePath, updateFileLocation],
  );

  const flushWorkspaceAutoSave = useCallback(
    (options?: { force?: boolean }): Promise<boolean> => {
      clearAutoSaveTimer();
      if (options?.force) {
        flushPendingForceRef.current = true;
      }

      if (flushInFlightRef.current) {
        return flushInFlightRef.current;
      }

      const initial = fileStateRef.current;
      const initialHome = workspaceHomePathRef.current;
      const inWorkspace = Boolean(
        initial.path &&
          initialHome &&
          isPathInsideDir(initial.path, initialHome) &&
          !isPathBlockedByDelete(initial.path),
      );
      if (!inWorkspace || (!initial.isDirty && !flushPendingForceRef.current)) {
        flushPendingForceRef.current = false;
        return Promise.resolve(true);
      }

      let settledSynchronously = false;
      let run: Promise<boolean> | null = null;
      run = (async (): Promise<boolean> => {
        try {
          while (true) {
            const force = flushPendingForceRef.current;
            flushPendingForceRef.current = false;

            const { path, content, isDirty } = fileStateRef.current;
            const currentHome = workspaceHomePathRef.current;
            if (
              !path ||
              !currentHome ||
              !isPathInsideDir(path, currentHome) ||
              isPathBlockedByDelete(path)
            ) {
              return true;
            }
            if (!isDirty && !force) {
              return true;
            }

            try {
              await runSerializedWrite(path, content);
              lastFlushedContentRef.current = { path, content };
              if (
                fileStateRef.current.path &&
                normalizeComparablePath(fileStateRef.current.path) === normalizeComparablePath(path)
              ) {
                markSaved(content);
              }
            } catch (err) {
              setNotification({ message: `Failed to save note: ${err}`, kind: "error" });
              return false;
            }

            const after = fileStateRef.current;
            const afterHome = workspaceHomePathRef.current;
            const stillSameNote = Boolean(
              after.path &&
                normalizeComparablePath(after.path) === normalizeComparablePath(path) &&
                afterHome &&
                isPathInsideDir(after.path, afterHome) &&
                !isPathBlockedByDelete(after.path),
            );
            const hasMoreEdits = stillSameNote && after.content !== content;
            if (!hasMoreEdits && !flushPendingForceRef.current) {
              return true;
            }
          }
        } finally {
          settledSynchronously = true;
          if (flushInFlightRef.current === run) {
            flushInFlightRef.current = null;
          }
          flushPendingForceRef.current = false;
        }
      })();

      if (!settledSynchronously) {
        flushInFlightRef.current = run;
      }
      return run;
    },
    [clearAutoSaveTimer, isPathBlockedByDelete, markSaved, runSerializedWrite],
  );

  const prepareForDocumentSwitch = useCallback(
    async (
      confirmMessage: string,
      options?: { preserveSelectRequestId?: boolean },
    ): Promise<boolean> => {
      if (!options?.preserveSelectRequestId) {
        selectNoteRequestIdRef.current += 1;
      }
      const current = fileStateRef.current;
      if (isWorkspaceNotePath(current.path)) {
        if (!current.isDirty && !flushInFlightRef.current && autoSaveTimerRef.current === null) {
          await inFlightWriteRef.current.catch(() => {});
          await maybeAutoRenameUntitledNote({ force: true });
          return true;
        }
        const ok = await flushWorkspaceAutoSave();
        if (ok) {
          await maybeAutoRenameUntitledNote({ force: true });
        }
        return ok;
      }
      if (!current.isDirty) return true;
      return confirm(confirmMessage, { title: "Unsaved Changes", kind: "warning" });
    },
    [flushWorkspaceAutoSave, isWorkspaceNotePath, maybeAutoRenameUntitledNote],
  );

  // Gentle 800ms debounced auto-save for notes inside CapyEditHome
  useEffect(() => {
    clearAutoSaveTimer();
    if (
      !fileState.path ||
      !fileState.isDirty ||
      !workspace.homePath ||
      !isPathInsideDir(fileState.path, workspace.homePath) ||
      isPathBlockedByDelete(fileState.path)
    ) {
      return;
    }

    const targetPath = fileState.path;
    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      const latest = fileStateRef.current;
      const currentHome = workspaceHomePathRef.current;
      if (
        !latest.path ||
        normalizeComparablePath(latest.path) !== normalizeComparablePath(targetPath) ||
        !latest.isDirty ||
        !currentHome ||
        !isPathInsideDir(latest.path, currentHome) ||
        isPathBlockedByDelete(latest.path)
      ) {
        return;
      }
      void flushWorkspaceAutoSave().then((ok) => {
        if (ok) {
          void maybeAutoRenameUntitledNote({ force: false });
        }
      });
    }, 800);

    return () => {
      clearAutoSaveTimer();
    };
  }, [
    fileState.path,
    fileState.content,
    fileState.isDirty,
    workspace.homePath,
    clearAutoSaveTimer,
    flushWorkspaceAutoSave,
    isPathBlockedByDelete,
    maybeAutoRenameUntitledNote,
  ]);

  // Compute file directory for image path resolution (memoized)
  const fileDir = useMemo(
    () => fileState.path ? fileState.path.substring(0, fileState.path.lastIndexOf("/")) : null,
    [fileState.path],
  );
  const latexBibEntries = useLatexBib(fileState.content, fileDir, isLatex);
  const latexImages = useLatexImages(fileState.content, fileDir, isLatex && !rawMode);

  const wysiwygEditor = useWysiwygEditor({
    enabled: isMarkdown,
    docSessionId,
    content: fileState.content,
    fileDir,
    active: isMarkdown && !rawMode,
    onUpdate: syncContent,
    uiHandlersRef: wysiwygUIHandlersRef,
    autocompleteHandlersRef,
    scrollRef: scrollContainerRef,
    initialAnchor: rawMode ? null : modeAnchor,
    onAnchorApplied: handleAnchorApplied,
  });
  wysiwygEditorRef.current = wysiwygEditor;

  const handleAutocompleteNotify = useCallback(
    (message: string, kind: "info" | "error") => {
      setNotification({ message, kind });
    },
    [],
  );
  const isSlashMenuOpen = useCallback(
    () => wysiwygUIHandlersRef.current.isSlashMenuOpen?.() ?? false,
    [],
  );
  const activeAssistEditor = isMarkdown
    ? !rawMode
      ? wysiwygEditor
      : null
    : isLatex
      ? editor
      : null;
  const inlineAutocomplete = useInlineAutocomplete({
    editor: activeAssistEditor,
    active: assistActive,
    docSessionId,
    ollamaUrl: ollama.settings.url,
    ollamaDefaultModel: ollama.settings.model,
    ollamaConnected: ollama.connectionStatus === "connected",
    isLatex,
    isSlashMenuOpen,
    onNotify: handleAutocompleteNotify,
  });
  const grammarAssist = useGrammarAssist({
    editor: activeAssistEditor,
    active: assistActive,
    docSessionId,
    ollamaUrl: ollama.settings.url,
    model: inlineAutocomplete.effectiveModel,
    ollamaConnected: ollama.connectionStatus === "connected",
    writingMode: inlineAutocomplete.settings.writingMode,
    isLatex,
    scrollRef: scrollContainerRef,
    onNotify: handleAutocompleteNotify,
  });
  const grammarAssistRef = useRef(grammarAssist);
  grammarAssistRef.current = grammarAssist;

  const handleOpenGrammarPanel = useCallback((runCheckIfEmpty = true) => {
    setAiPanelVisible(false);
    setLatexPreviewVisible(false);
    localStorage.setItem("capyedit_ai_panel_visible", "false");
    setGrammarPanelVisible(true);
    if (
      runCheckIfEmpty &&
      grammarAssistRef.current.suggestionCount === 0 &&
      !grammarAssistRef.current.isChecking
    ) {
      void grammarAssistRef.current.checkGrammar();
    }
  }, []);

  const handleToggleGrammarPanel = useCallback(() => {
    if (grammarPanelVisibleRef.current) {
      setGrammarPanelVisible(false);
    } else {
      handleOpenGrammarPanel(true);
    }
  }, [handleOpenGrammarPanel]);

  const handleReviewExternalChanges = useCallback((rewrittenText: string) => {
    const count = grammarAssistRef.current.reviewExternalRewrite(rewrittenText);
    if (count > 0) {
      setAiExpanded(false);
      setAiPanelVisible(false);
      setLatexPreviewVisible(false);
      localStorage.setItem("capyedit_ai_panel_visible", "false");
      setGrammarPanelVisible(true);
    }
  }, []);

  const handleToggleLatexPreview = useCallback(() => {
    setLatexPreviewVisible((prev) => {
      const next = !prev;
      if (next) {
        setAiPanelVisible(false);
        setGrammarPanelVisible(false);
        localStorage.setItem("capyedit_ai_panel_visible", "false");
      }
      return next;
    });
  }, []);

  const handleCompileLatexPdf = useCallback(
    async (engineChoice: LatexEngineChoice) => {
      if (fileStateRef.current.path && fileStateRef.current.isDirty) {
        await saveFile({ skipGC: true }).catch(() => {});
      }
      return compileLatexToPdf({
        filePath: fileStateRef.current.path || "",
        source: fileStateRef.current.content,
        engineChoice,
      });
    },
    [saveFile],
  );
  autocompleteHandlersRef.current = {
    onManualTrigger: inlineAutocomplete.triggerManual,
    onAbort: inlineAutocomplete.abort,
    onGrammarDismiss: grammarAssist.onPluginDismiss,
  };

  const handleSelectStatusBarOllamaModel = useCallback(
    (model: string) => {
      ollama.selectModel(model);
      if (inlineAutocomplete.settings.model) {
        inlineAutocomplete.setModel("");
      }
    },
    [
      ollama.selectModel,
      inlineAutocomplete.settings.model,
      inlineAutocomplete.setModel,
    ],
  );

  // Focus newly created notes cleanly once the active editor instance for docSessionId mounts
  useEffect(() => {
    if (!shouldFocusEditorRef.current) return;
    if (editor && !editor.isDestroyed) {
      shouldFocusEditorRef.current = false;
      editor.commands.focus();
    }
  }, [editor, docSessionId]);

  // Update window title to show the file name
  useEffect(() => {
    const appWindow = getCurrentWebviewWindow();
    const displayName = stripExtension(fileState.name);
    appWindow.setTitle(`${displayName} \u2014 CapyEdit`);
  }, [fileState.name]);

  // Flush dirty workspace notes or confirm external unsaved changes before closing window
  useEffect(() => {
    const appWindow = getCurrentWebviewWindow();
    const unlisten = appWindow.onCloseRequested(async (event) => {
      const snapshot = fileStateRef.current;
      if (isWorkspaceNotePath(snapshot.path)) {
        if (!snapshot.isDirty && !flushInFlightRef.current && autoSaveTimerRef.current === null) {
          await inFlightWriteRef.current.catch(() => {});
          await maybeAutoRenameUntitledNote({ force: true });
          return;
        }
        const flushed = await flushWorkspaceAutoSave();
        const latest = fileStateRef.current;
        const lastFlushed = lastFlushedContentRef.current;
        const matchesSnapshotOrFlushed = Boolean(
          latest.path &&
            snapshot.path &&
            normalizeComparablePath(latest.path) === normalizeComparablePath(snapshot.path) &&
            (latest.content === snapshot.content ||
              (lastFlushed &&
                normalizeComparablePath(lastFlushed.path) === normalizeComparablePath(latest.path) &&
                lastFlushed.content === latest.content)),
        );
        if (flushed && matchesSnapshotOrFlushed) {
          await maybeAutoRenameUntitledNote({ force: true });
          return;
        }
      } else if (!snapshot.isDirty) {
        return;
      }

      const confirmed = await confirm(
        "You have unsaved changes. Close anyway?",
        { title: "Unsaved Changes", kind: "warning" },
      );
      if (!confirmed) {
        event?.preventDefault();
      }
      // If confirmed, don't prevent default — Tauri auto-destroys the window
    });
    return () => { void unlisten.then((fn) => fn()); };
  }, [flushWorkspaceAutoSave, isWorkspaceNotePath, maybeAutoRenameUntitledNote]);

  // Auto-dismiss notification toasts
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // When viewing a code/data file there is no ProseMirror editor, so clear any
  // stale editor reference (e.g. after switching from a markdown file).
  useEffect(() => {
    if (!isMarkdown && !isLatex) {
      editorRef.current = null;
      setEditor(null);
    }
    if (!isLatex) {
      setLatexPreviewVisible(false);
    }
  }, [isMarkdown, isLatex]);

  // Capture the cursor before toggling raw/source mode so it can be restored
  // in the other editor (strip Markdown block markers when leaving source).
  const handleToggleRawMode = useCallback(() => {
    if (isLatexRef.current) {
      setRawMode((v) => !v);
      return;
    }
    if (scrollContainerRef.current) {
      setSavedScrollTop(scrollContainerRef.current.scrollTop);
    }
    crossModeUndoneRef.current = 0;
    const ed = editorRef.current;
    setModeAnchor(ed ? captureCursorAnchor(ed, rawModeRef.current) : null);
    setRawMode((v) => !v);
  }, []);

  // ── File open/load wrappers (defined before use) ──

  const handleLoadFile = useCallback(
    async (path: string) => {
      const requestId = ++selectNoteRequestIdRef.current;
      const ok = await prepareForDocumentSwitch(
        "You have unsaved changes. Open another file anyway?",
        { preserveSelectRequestId: true },
      );
      if (!ok || selectNoteRequestIdRef.current !== requestId) return;
      try {
        await loadFile(path, {
          shouldCommit: () => selectNoteRequestIdRef.current === requestId,
        });
      } catch (err) {
        if (selectNoteRequestIdRef.current === requestId) {
          setNotification({ message: `Failed to open file: ${err}`, kind: "error" });
        }
      }
    },
    [loadFile, prepareForDocumentSwitch],
  );

  const handleOpenFile = useCallback(async () => {
    const requestId = ++selectNoteRequestIdRef.current;
    const ok = await prepareForDocumentSwitch(
      "You have unsaved changes. Open another file anyway?",
      { preserveSelectRequestId: true },
    );
    if (!ok || selectNoteRequestIdRef.current !== requestId) return;
    try {
      await openFile({
        shouldCommit: () => selectNoteRequestIdRef.current === requestId,
      });
    } catch (err) {
      if (selectNoteRequestIdRef.current === requestId) {
        setNotification({ message: `Failed to open file: ${err}`, kind: "error" });
      }
    }
  }, [openFile, prepareForDocumentSwitch]);

  // ── Safe save & GC wrappers (skip GC when another window shares the directory) ──
  //
  // garbageCollectImages(dir) reads only on-disk files to determine which
  // images are orphaned. If another window has a file in the same directory
  // with unsaved changes that reference images, those images would be deleted
  // as "orphaned." Track active window paths and defer GC when they overlap.
  const windowIdRef = useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `win-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  useEffect(() => {
    registerWindowFilePath(windowIdRef.current, fileState.path);
  }, [fileState.path]);

  useEffect(() => {
    const id = windowIdRef.current;
    const handleUnload = () => unregisterWindowFilePath(id);
    window.addEventListener("beforeunload", handleUnload);
    return () => {
      window.removeEventListener("beforeunload", handleUnload);
      unregisterWindowFilePath(id);
    };
  }, []);

  const shouldSkipGcForPath = useCallback(async (targetPath: string | null): Promise<boolean> => {
    try {
      const windows = await getAllWebviewWindows();
      if (windows.length <= 1) return false;
      const otherPaths = getOtherWindowFilePaths(windowIdRef.current);
      if (otherPaths.length === 0 || !targetPath) return true;
      return shouldSkipGarbageCollection(targetPath, otherPaths);
    } catch {
      // If we can't query windows, skip GC to be safe
      return true;
    }
  }, []);

  const handleSaveFile = useCallback(async () => {
    const latest = fileStateRef.current;
    const currentHome = workspaceHomePathRef.current;
    if (latest.path && currentHome && isPathInsideDir(latest.path, currentHome)) {
      const ok = await flushWorkspaceAutoSave({ force: true });
      if (ok) {
        await maybeAutoRenameUntitledNote({ force: true });
      }
      return;
    }

    const skipGC = await shouldSkipGcForPath(latest.path);
    await saveFile({ skipGC });
  }, [flushWorkspaceAutoSave, maybeAutoRenameUntitledNote, saveFile, shouldSkipGcForPath]);

  const handleSaveFileAs = useCallback(async () => {
    const skipGC = await shouldSkipGcForPath(fileStateRef.current.path);
    await saveFileAs({ skipGC });
  }, [saveFileAs, shouldSkipGcForPath]);

  const externalRecentFiles = useMemo(() => {
    if (!workspace.homePath) return recentFiles;
    return recentFiles.filter((file) => !isPathInsideDir(file.path, workspace.homePath!));
  }, [recentFiles, workspace.homePath]);

  // Track external files in recent files whenever fileState.path changes (excluding workspace notes)
  useEffect(() => {
    if (
      fileState.path &&
      fileState.name &&
      !workspace.loading &&
      !(workspace.homePath && isPathInsideDir(fileState.path, workspace.homePath))
    ) {
      addRecentFile(fileState.path, fileState.name);
    }
  }, [fileState.path, fileState.name, workspace.homePath, workspace.loading, addRecentFile]);

  // Image paste (only in WYSIWYG mode)
  useImagePaste({
    editor: rawMode ? null : editor,
    filePath: fileState.path,
    onError: (msg) => setNotification({ message: msg, kind: "error" }),
    onNeedSave: () => setNotification({ message: "Save the file first to store images alongside it", kind: "info" }),
  });

  // File drag-and-drop
  const handleDropOpen = useCallback(async (path: string) => {
    try {
      await handleLoadFile(path);
    } catch (err) {
      setNotification({ message: `Failed to open dropped file: ${err}`, kind: "error" });
    }
  }, [handleLoadFile]);

  useFileDrop({
    editor: rawMode ? null : editor,
    filePath: fileState.path,
    onOpenFile: handleDropOpen,
    onError: (msg) => setNotification({ message: msg, kind: "error" }),
    onNeedSave: () => setNotification({ message: "Save the file first to store images alongside it", kind: "info" }),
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

  // Handle files opened in a new window via ?file= URL parameter
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const filePath = params.get("file");
    if (filePath) {
      handleLoadFile(filePath);
    }
  }, [handleLoadFile]);

  // PDF / Word / PowerPoint export (lazy-loaded)
  const {
    exporting,
    handleExportPdf,
    handleExportWord,
    handleExportPptx,
  } = useDocumentExport({
    editorRef,
    fileName: fileState.name,
    pdfTheme,
    pdfCustomSettings,
    onNotify: setNotification,
  });

  // Track editor selection for AI toolbar
  useEffect(() => {
    if (!editor) return;

    const handleSelectionUpdate = () => {
      const { from, to } = editor.state.selection;
      if (from !== to) {
        const text = editor.state.doc.textBetween(from, to, "\n");
        setSelectedText(text);
        setAiToolbarVisible(text.trim().length > 0);
      } else {
        setAiToolbarVisible(false);
        setSelectedText("");
      }
    };

    editor.on("selectionUpdate", handleSelectionUpdate);
    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate);
    };
  }, [editor]);

  // Replace selection with new text (AI result)
  const handleReplaceSelection = useCallback(
    (newText: string) => {
      if (!editor || editor.isDestroyed) return;
      const { from, to } = editor.state.selection;
      if (from === to) return;

      editor.view.dispatch(closeHistory(editor.state.tr));
      if (isLatexRef.current || rawModeRef.current) {
        const lines = newText.split("\n");
        const nodes = lines.map((line) =>
          editor.schema.nodes.paragraph.create(
            null,
            line ? editor.schema.text(line) : undefined,
          ),
        );
        const tr = editor.state.tr;
        if (nodes.length === 1) {
          tr.insertText(newText, from, to);
        } else {
          tr.replaceWith(from, to, nodes);
        }
        editor.view.dispatch(tr);
        editor.commands.focus();
      } else {
        editor
          .chain()
          .focus()
          .insertContentAt({ from, to }, newText, { contentType: "markdown" })
          .run();
      }
      if (!editor.isDestroyed) {
        editor.view.dispatch(closeHistory(editor.state.tr));
      }
    },
    [editor],
  );

  // Insert text at cursor position (AI generate mode — no selection)
  const handleInsertAtCursor = useCallback(
    (newText: string) => {
      if (!editor || editor.isDestroyed) return;
      const { from } = editor.state.selection;

      editor.view.dispatch(closeHistory(editor.state.tr));
      if (isLatexRef.current || rawModeRef.current) {
        const lines = newText.split("\n");
        const tr = editor.state.tr;
        if (lines.length === 1) {
          tr.insertText(newText, from, from);
        } else {
          const nodes = lines.map((line) =>
            editor.schema.nodes.paragraph.create(
              null,
              line ? editor.schema.text(line) : undefined,
            ),
          );
          tr.replaceWith(from, from, nodes);
        }
        editor.view.dispatch(tr);
        editor.commands.focus();
      } else {
        editor
          .chain()
          .focus()
          .insertContentAt(from, newText, { contentType: "markdown" })
          .run();
      }
      if (!editor.isDestroyed) {
        editor.view.dispatch(closeHistory(editor.state.tr));
      }
    },
    [editor],
  );

  // Close the active window — onCloseRequested handler checks isDirty
  const handleCloseWindow = useCallback(async () => {
    const appWindow = getCurrentWebviewWindow();
    await appWindow.close();
  }, []);

  // Close all windows — each window's onCloseRequested handler checks isDirty
  const handleCloseAllWindows = useCallback(async () => {
    const windows = await getAllWebviewWindows();
    await Promise.all(windows.map((w) => w.close()));
  }, []);

  // Open a new blank window (Cmd+Shift+N / File -> New Window)
  const handleNewWindow = useCallback(async () => {
    const label = `editor-${Date.now()}`;
    try {
      await new WebviewWindow(label, {
        url: "/?blank=true",
        title: "CapyEdit",
        width: 1000,
        height: 700,
        minWidth: 600,
        minHeight: 400,
        resizable: true,
        titleBarStyle: "overlay",
        hiddenTitle: true,
        trafficLightPosition: new LogicalPosition(16, 20),
      });
    } catch (err) {
      setNotification({ message: `Failed to open new window: ${err}`, kind: "error" });
    }
  }, []);

  const {
    handleCreateWorkspaceNote,
    handleNewFile,
    handleSelectWorkspaceNote,
    handleRenameWorkspaceNote,
    handleRenameCurrentNote,
    handleRestoreTrashedNote,
    handleDeleteTrashedNotePermanently,
    handleEmptyTrash,
    handleDeleteWorkspaceNote,
    handleMoveWorkspaceNote,
    handleCreateWorkspaceProject,
    handleRenameWorkspaceProject,
    handleDeleteWorkspaceProject,
    handleSelectProject,
    handleToggleProjectCollapsed,
    handleSwitchProfile,
    handleCreateProfile,
    handleUpdateProfile,
    handleDeleteProfile,
    handleChooseHomeFolder,
    handleResetHomeFolder,
  } = useWorkspaceActions({
    workspace,
    fileStateRef,
    workspaceHomePathRef,
    selectNoteRequestIdRef,
    shouldFocusEditorRef,
    docSessionIdRef,
    autoRenameDoneSessionsRef,
    inFlightWriteRef,
    flushInFlightRef,
    lastFlushedContentRef,
    deletingTargetRef,
    isWorkspaceNotePath,
    clearAutoSaveTimer,
    flushWorkspaceAutoSave,
    prepareForDocumentSwitch,
    openCreatedFile,
    updateFileLocation,
    newFile,
    setHomeFolder,
    setNotification,
  });

  const sidebarWorkspaceProps = useMemo<SidebarWorkspaceProps>(
    () => ({
      homePath: workspace.homePath,
      loading: workspace.loading,
      error: workspace.error,
      profiles: workspace.profiles,
      activeProfile: workspace.activeProfile,
      activeProjectName: workspace.activeProjectName,
      projects: workspace.visibleProjects,
      collapsedProjects: workspace.collapsedProjects,
      theme,
      onSelectTheme: setTheme,
      onSwitchProfile: handleSwitchProfile,
      onCreateProfile: handleCreateProfile,
      onUpdateProfile: handleUpdateProfile,
      onDeleteProfile: handleDeleteProfile,
      onChangeTint: workspace.updateActiveProfileTint,
      onSelectProject: handleSelectProject,
      onToggleProjectCollapsed: handleToggleProjectCollapsed,
      onCreateProject: handleCreateWorkspaceProject,
      onRenameProject: handleRenameWorkspaceProject,
      onDeleteProject: handleDeleteWorkspaceProject,
      onSelectNote: handleSelectWorkspaceNote,
      onCreateNote: handleCreateWorkspaceNote,
      onRenameNote: handleRenameWorkspaceNote,
      onDeleteNote: handleDeleteWorkspaceNote,
      onMoveNote: handleMoveWorkspaceNote,
      trashedNotes: workspace.trashedNotes,
      onRestoreTrashedNote: handleRestoreTrashedNote,
      onDeleteTrashedNotePermanently: handleDeleteTrashedNotePermanently,
      onEmptyTrash: handleEmptyTrash,
    }),
    [
      workspace.homePath,
      workspace.loading,
      workspace.error,
      workspace.profiles,
      workspace.activeProfile,
      workspace.activeProjectName,
      workspace.visibleProjects,
      workspace.collapsedProjects,
      workspace.trashedNotes,
      workspace.updateActiveProfileTint,
      theme,
      setTheme,
      handleSwitchProfile,
      handleCreateProfile,
      handleUpdateProfile,
      handleDeleteProfile,
      handleSelectProject,
      handleToggleProjectCollapsed,
      handleCreateWorkspaceProject,
      handleRenameWorkspaceProject,
      handleDeleteWorkspaceProject,
      handleSelectWorkspaceNote,
      handleCreateWorkspaceNote,
      handleRenameWorkspaceNote,
      handleDeleteWorkspaceNote,
      handleMoveWorkspaceNote,
      handleRestoreTrashedNote,
      handleDeleteTrashedNotePermanently,
      handleEmptyTrash,
    ],
  );

  const focusTextMatchInEditor = useCallback((rawQuery: string) => {
    const trimmed = rawQuery.trim();
    const activeEd = wysiwygEditorRef.current ?? editorRef.current;
    if (!trimmed || !activeEd || activeEd.isDestroyed || rawModeRef.current) return;

    const lowerNeedle = trimmed.toLowerCase();
    let matchRange: { from: number; to: number } | null = null;
    activeEd.state.doc.descendants((node, pos) => {
      if (matchRange || !node.isText || !node.text) return;
      const idx = node.text.toLowerCase().indexOf(lowerNeedle);
      if (idx !== -1) {
        matchRange = { from: pos + idx, to: pos + idx + trimmed.length };
      }
    });
    if (!matchRange) return;

    const { from, to } = matchRange as { from: number; to: number };
    try {
      activeEd.commands.focus();
      activeEd.commands.setTextSelection({ from, to });
      const coords = activeEd.view?.coordsAtPos?.(from);
      const container = scrollContainerRef.current;
      if (container && coords) {
        const containerTop = container.getBoundingClientRect().top;
        const targetTop = Math.max(0, container.scrollTop + coords.top - containerTop - 80);
        if (typeof container.scrollTo === "function") {
          container.scrollTo({ top: targetTop, behavior: "smooth" });
        } else {
          container.scrollTop = targetTop;
        }
      }
    } catch {
      // Ignore selection/scroll errors if editor view unmounts mid-transition
    }
  }, []);

  useEffect(() => {
    const pending = pendingSearchJumpRef.current;
    if (!pending || !fileState.path || !editor || editor.isDestroyed || rawMode) return;
    if (normalizeComparablePath(fileState.path) !== pending.path) return;
    pendingSearchJumpRef.current = null;
    const rafId = requestAnimationFrame(() => {
      focusTextMatchInEditor(pending.query);
    });
    return () => cancelAnimationFrame(rafId);
  }, [editor, fileState.path, rawMode, focusTextMatchInEditor]);

  const handleUniversalSelectNote = useCallback(
    async (
      note: UniversalSearchNote,
      options?: { query?: string; profileId?: string },
    ) => {
      const targetKey = normalizeComparablePath(note.path);
      const alreadyOpen =
        Boolean(fileStateRef.current.path) &&
        normalizeComparablePath(fileStateRef.current.path!) === targetKey;

      if (options?.query) {
        pendingSearchJumpRef.current = { path: targetKey, query: options.query };
      } else {
        pendingSearchJumpRef.current = null;
      }

      if (options?.profileId && options.profileId !== workspace.activeProfileId) {
        await handleSwitchProfile(options.profileId);
      }

      await handleSelectWorkspaceNote(note);

      if (alreadyOpen && options?.query) {
        pendingSearchJumpRef.current = null;
        requestAnimationFrame(() => focusTextMatchInEditor(options.query!));
      } else if (
        fileStateRef.current.path &&
        normalizeComparablePath(fileStateRef.current.path) !== targetKey
      ) {
        pendingSearchJumpRef.current = null;
      }
    },
    [
      focusTextMatchInEditor,
      handleSelectWorkspaceNote,
      handleSwitchProfile,
      workspace.activeProfileId,
    ],
  );

  const universalSearchNotes = useMemo<UniversalSearchNote[]>(() => {
    const profileByProject = new Map<string, (typeof workspace.profiles)[number]>();
    for (const profile of workspace.profiles) {
      for (const projName of profile.projectNames) {
        if (!profileByProject.has(projName)) {
          profileByProject.set(projName, profile);
        }
      }
    }

    const list: UniversalSearchNote[] = [];
    for (const proj of workspace.projects) {
      const owner = profileByProject.get(proj.name) ?? workspace.activeProfile ?? undefined;
      for (const note of proj.notes) {
        list.push({
          ...note,
          profileId: owner?.id,
          profileName: owner?.name,
          profileEmoji: owner?.emoji,
        });
      }
    }
    return list;
  }, [workspace.projects, workspace.profiles, workspace.activeProfile]);

  const universalSettingsEntries = useMemo<SettingSearchEntry[]>(
    () => [
      {
        id: "home-folder",
        title: "Workspace Home Folder",
        subtitle:
          workspace.homePath ?? homeFolder ?? "Choose where CapyEditHome stores projects & notes",
        categoryLabel: "General",
        keywords: ["directory", "folder", "storage", "path", "capyedithome", "project"],
        icon: "folder",
        onSelect: () => {
          setSettingsCategory("general");
          setAiSettingsOpen(true);
        },
      },
      {
        id: "theme-light",
        title: "Light Theme",
        subtitle: "Switch appearance to crisp macOS Light glass",
        categoryLabel: "Appearance",
        keywords: ["appearance", "theme", "light", "bright", "day"],
        icon: "sun",
        badge: theme === "light" ? "Active" : undefined,
        onSelect: () => setTheme("light"),
      },
      {
        id: "theme-dark",
        title: "Dark Theme",
        subtitle: "Switch appearance to Obsidian Graphite dark mode",
        categoryLabel: "Appearance",
        keywords: ["appearance", "theme", "dark", "night", "obsidian"],
        icon: "moon",
        badge: theme === "dark" ? "Active" : undefined,
        onSelect: () => setTheme("dark"),
      },
      {
        id: "theme-sage",
        title: "Sage Theme",
        subtitle: "Switch appearance to botanical Sage green glass",
        categoryLabel: "Appearance",
        keywords: ["appearance", "theme", "sage", "green", "botanical"],
        icon: "leaf",
        badge: theme === "green" ? "Active" : undefined,
        onSelect: () => setTheme("green"),
      },
      {
        id: "status-bar",
        title: "Status Bar",
        subtitle: "Toggle bottom word count and zoom slider bar",
        categoryLabel: "General",
        keywords: ["word count", "zoom", "footer", "status", "toggle"],
        icon: "status",
        badge: showStatusBar ? "On" : "Off",
        onSelect: () => setShowStatusBar(!showStatusBar),
      },
      {
        id: "recent-files-count",
        title: "Recent Files Shown",
        subtitle: "Configure how many recent files appear in the sidebar",
        categoryLabel: "General",
        keywords: ["recent", "history", "sidebar", "count", "limit"],
        icon: "settings",
        badge: String(recentFilesCount),
        onSelect: () => {
          setSettingsCategory("general");
          setAiSettingsOpen(true);
        },
      },
      {
        id: "toggle-zen-mode",
        title: "Toggle Zen Mode",
        subtitle: "Enter or exit distraction-free full-canvas writing mode",
        categoryLabel: "View",
        keywords: ["focus", "zen", "distraction", "fullscreen", "hide ui"],
        icon: "zen",
        badge: zenMode ? "Active" : undefined,
        onSelect: () => handleToggleZenMode(),
      },
      {
        id: "keyboard-shortcuts",
        title: "Keyboard Shortcuts",
        subtitle: "View all formatting, navigation, and tool shortcuts",
        categoryLabel: "Help",
        keywords: ["hotkeys", "keybindings", "cmd", "shortcuts", "help"],
        icon: "keyboard",
        onSelect: () => setShortcutsHelpOpen(true),
      },
      {
        id: "ollama-settings",
        title: "Ollama AI",
        subtitle: "Configure local Ollama server URL and model selection",
        categoryLabel: "Ollama",
        keywords: ["ai", "llm", "model", "ollama", "local"],
        icon: "sparkles",
        onSelect: () => {
          setSettingsCategory("ollama");
          setAiSettingsOpen(true);
        },
      },
      {
        id: "inline-writing-assist",
        title: "Inline Writing Assist",
        subtitle: "Toggle Copilot-style ghost text autocomplete while writing",
        categoryLabel: "Ollama",
        keywords: ["autocomplete", "ghost", "writing", "assist", "intellisense", "academic"],
        icon: "sparkles",
        badge: inlineAutocomplete.settings.enabled ? "On" : "Off",
        onSelect: () => inlineAutocomplete.toggleEnabled(),
      },
      {
        id: "grammar-assist",
        title: "Grammar & Style Review",
        subtitle: "Open Grammarly-style review panel and check draft sentence by sentence (Cmd+Shift+G)",
        categoryLabel: "Ollama",
        keywords: ["grammar", "spelling", "style", "natural", "academic", "proofread", "fix"],
        icon: "sparkles",
        onSelect: () => handleOpenGrammarPanel(true),
      },
      {
        id: "export-pdf-theme",
        title: "Export & PDF Theme",
        subtitle: "Customize PDF preset themes, typography, colors, and table styles",
        categoryLabel: "Export",
        keywords: ["pdf", "word", "pptx", "export", "print", "font", "theme", "colors"],
        icon: "export",
        onSelect: () => {
          setSettingsCategory("pdf");
          setAiSettingsOpen(true);
        },
      },
      {
        id: "find-in-document",
        title: "Find & Replace in Current Document",
        subtitle: "Search and replace text inside the active editor (Cmd+F)",
        categoryLabel: "Editor",
        keywords: ["find", "replace", "search", "document", "text"],
        icon: "search",
        onSelect: () => setFindReplaceVisible(true),
      },
      {
        id: "about-capyedit",
        title: "About CapyEdit",
        subtitle: `Version ${APP_VERSION} — license, website, and creator credits`,
        categoryLabel: "Help",
        keywords: ["about", "version", "info", "license", "author", "website"],
        icon: "settings",
        badge: `v${APP_VERSION}`,
        onSelect: () => {
          setSettingsCategory("about");
          setAiSettingsOpen(true);
        },
      },
      {
        id: "check-for-updates",
        title: "Check for Updates",
        subtitle: "Check GitHub Releases for a newer version of CapyEdit",
        categoryLabel: "Help",
        keywords: ["update", "upgrade", "release", "new version", "autoupdate"],
        icon: "settings",
        onSelect: () => {
          setSettingsCategory("about");
          setAiSettingsOpen(true);
          void autoUpdate.checkForUpdates();
        },
      },
    ],
    [
      autoUpdate,
      handleOpenGrammarPanel,
      handleToggleZenMode,
      homeFolder,
      inlineAutocomplete.settings.enabled,
      inlineAutocomplete.toggleEnabled,
      recentFilesCount,
      setShowStatusBar,
      setTheme,
      showStatusBar,
      theme,
      workspace.homePath,
      zenMode,
    ],
  );

  // Clean up image assets no longer referenced by any document in the
  // current file's directory. Shows a notification with the result.
  const handleCleanupImages = useImageCleanup({
    filePath: fileState.path,
    shouldSkipGc: () => shouldSkipGcForPath(fileStateRef.current.path),
    onNotify: (message, kind) => setNotification({ message, kind }),
  });

  useAppShortcuts({
    editor,
    editorRef,
    isMarkdownRef,
    isLatexRef,
    rawModeRef,
    rawMode,
    zenMode,
    onExitZenMode: handleExitZenMode,
    onZoomIn: zoomIn,
    onZoomOut: zoomOut,
    onResetZoom: resetZoom,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onNewWindow: handleNewWindow,
    onNewFile: handleNewFile,
    onOpenFile: handleOpenFile,
    onSaveFile: handleSaveFile,
    onSaveFileAs: handleSaveFileAs,
    onCloseWindow: handleCloseWindow,
    onCloseAllWindows: handleCloseAllWindows,
    onToggleSidebar: () => setSidebarVisible((v) => !v),
    onToggleFindReplace: () => {
      setUniversalSearchOpen(false);
      setFindReplaceVisible((v) => !v);
    },
    onToggleUniversalSearch: () => {
      setFindReplaceVisible(false);
      setUniversalSearchOpen((v) => !v);
    },
    onToggleGrammarPanel: handleToggleGrammarPanel,
    onToggleLatexPreview: handleToggleLatexPreview,
    onCompileLatex: () => {
      setAiPanelVisible(false);
      setGrammarPanelVisible(false);
      setLatexPreviewVisible(true);
      setLatexCompileTrigger((c) => c + 1);
    },
    onToggleRawMode: handleToggleRawMode,
    onToggleAiPanel: handleToggleAiPanel,
    onToggleShortcutsHelp: () => setShortcutsHelpOpen((v) => !v),
    onOpenSlashMenu: () => setSlashMenuTrigger((v) => v + 1),
    onToggleWordWrap: toggleWordWrap,
    onTogglePresentMode: () => setPresentMode((v) => !v),
  });

  useTauriMenuEvents({
    onNew: handleNewFile,
    onNewWindow: handleNewWindow,
    onOpen: handleOpenFile,
    onSave: handleSaveFile,
    onSaveAs: handleSaveFileAs,
    onExportPdf: handleExportPdf,
    onExportWord: handleExportWord,
    onExportPptx: handleExportPptx,
    onCloseWindow: handleCloseWindow,
    onCloseAllWindows: handleCloseAllWindows,
    onToggleSidebar: () => setSidebarVisible((v) => !v),
    onToggleRawMode: handleToggleRawMode,
    onOpenSettings: () => setAiSettingsOpen(true),
    onOpenShortcuts: () => setShortcutsHelpOpen(true),
    onOpenAbout: () => setAboutOpen(true),
    onCheckUpdates: () => {
      setSettingsCategory("about");
      setAiSettingsOpen(true);
      void autoUpdate.checkForUpdates();
    },
    onOpenPresent: () => setPresentMode(true),
    onCleanupImages: handleCleanupImages,
    onUndo: handleUndo,
    onRedo: handleRedo,
  });

  return (
    <div className="h-screen flex flex-col dia-chrome-backdrop text-text-primary">
      {!zenMode && (
        <TitleBar
          fileName={fileState.name}
          isDirty={fileState.isDirty}
          onNew={handleNewFile}
          onOpen={handleOpenFile}
          onSave={handleSaveFile}
          onExportPdf={handleExportPdf}
          onExportWord={handleExportWord}
          onExportPptx={handleExportPptx}
          onToggleSidebar={() => setSidebarVisible((v) => !v)}
          sidebarVisible={sidebarVisible}
          onToggleAiPanel={handleToggleAiPanel}
          aiPanelOpen={aiPanelVisible}
          rawMode={rawMode}
          onToggleRawMode={handleToggleRawMode}
          canToggleSource={isMarkdown || isLatex}
          showLatexPreviewToggle={isLatex}
          latexPreviewOpen={latexPreviewOpen}
          onToggleLatexPreview={handleToggleLatexPreview}
          exporting={exporting}
          onOpenSettings={() => {
            setSettingsCategory("general");
            setAiSettingsOpen(true);
          }}
          onOpenShortcutsHelp={() => setShortcutsHelpOpen(true)}
          onPresent={() => setPresentMode(true)}
          onToggleZenMode={handleToggleZenMode}
          onRenameFile={
            fileState.path && isWorkspaceNotePath(fileState.path)
              ? handleRenameCurrentNote
              : undefined
          }
        />
      )}
      <FindReplaceBar
        open={findReplaceVisible}
        editor={editor}
        textContent={fileState.content}
        onTextChange={updateContent}
        textSource={sourceCodeRef.current}
        onMatchesChange={handleMatchesChange}
        onClose={() => setFindReplaceVisible(false)}
      />
      <div
        className={zenMode ? "zen-mode-layout flex-1" : "flex flex-1 overflow-hidden"}
        data-testid={zenMode ? "zen-mode-layout" : undefined}
        onMouseMove={zenMode ? handleZenMouseMove : undefined}
      >
        {zenMode && (
          <div className={`zen-top-actions ${showZenExit ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
            <button
              data-testid="zen-mode-exit-btn"
              onClick={handleExitZenMode}
              className="zen-exit-btn"
              title="Exit Focus Mode (Esc)"
            >
              <X size={13} />
              <span>Exit Focus</span>
            </button>
          </div>
        )}
        {leftPanel.mounted && (
          <div
            data-testid="left-sidebar-shell"
            data-phase={leftPanel.phase}
            data-resizing={panelResize.resizingSide === "left" ? "true" : undefined}
            style={{ "--dia-left-panel-w": `${panelResize.leftWidth + PANEL_OUTER_MARGIN}px` } as React.CSSProperties}
            className="dia-panel-shell dia-panel-shell-left relative z-20"
          >
            <aside
              aria-hidden={!leftSidebarOpen || undefined}
              style={{ width: `${panelResize.leftWidth}px` }}
              className="relative z-20 w-[244px] ml-2.5 mb-2 rounded-[16px] liquid-glass-panel flex flex-col shrink-0"
            >
              <Sidebar
                editor={editor}
                recentFiles={externalRecentFiles}
                onOpenRecent={handleLoadFile}
                onRemoveRecent={removeRecentFile}
                onClearRecent={clearRecentFiles}
                maxVisibleRecent={recentFilesCount}
                currentFilePath={fileState.path}
                isLatex={isLatex}
                workspace={sidebarWorkspaceProps}
              />
            </aside>
          </div>
        )}
        {leftSidebarOpen && (
          <PanelResizeHandle
            side="left"
            testId="left-panel-resize-handle"
            width={panelResize.leftWidth}
            minWidth={LEFT_PANEL_MIN_WIDTH}
            maxWidth={panelResize.leftMaxWidth}
            isResizing={panelResize.resizingSide === "left"}
            onResizeStart={panelResize.startLeftResize}
            onResize={panelResize.setLeftWidth}
            onResizeEnd={panelResize.endResize}
            onReset={panelResize.resetLeftWidth}
          />
        )}
        <main className={zenMode ? "editor-container w-full" : "flex-1 flex overflow-hidden min-w-0 mx-2.5 mb-2 rounded-[16px] editor-sheet relative"}>
          {isMarkdown ? (
            rawMode ? (
              <RawProseMirrorEditor
                key={docSessionId}
                ref={editorRef}
                content={fileState.content}
                onUpdate={handleRawUpdate}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onEditorReady={setEditor}
                scrollRef={scrollContainerRef}
                initialScrollTop={savedScrollTop}
                initialAnchor={modeAnchor}
                onAnchorApplied={handleAnchorApplied}
                zoom={zoom}
                wordWrap={wordWrap}
              />
            ) : (
              <TipTapEditor
                editor={wysiwygEditor}
                editorRef={editorRef}
                uiHandlersRef={wysiwygUIHandlersRef}
                onEditorReady={setEditor}
                scrollRef={scrollContainerRef}
                initialScrollTop={savedScrollTop}
                slashMenuTrigger={slashMenuTrigger}
                onOpenAI={handleToggleAiPanel}
                initialAnchor={modeAnchor}
                zoom={zoom}
                activeGrammarSuggestion={
                  grammarPanelOpen ? null : grammarAssist.activeSuggestion
                }
                grammarActiveIndex={grammarAssist.activeIndex}
                grammarTotalCount={grammarAssist.suggestionCount}
                onApplyGrammarFix={grammarAssist.applyActive}
                onApplyAllGrammarFixes={() => {
                  grammarAssist.applyAll();
                }}
                onDismissGrammarFix={grammarAssist.dismissActive}
                onPrevGrammarFix={() => grammarAssist.navigateSuggestion("prev")}
                onNextGrammarFix={() => grammarAssist.navigateSuggestion("next")}
              />
            )
          ) : isLatex ? (
            <RawProseMirrorEditor
              key={`latex:${docSessionId}`}
              ref={editorRef}
              content={fileState.content}
              onUpdate={syncContent}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onEditorReady={setEditor}
              scrollRef={scrollContainerRef}
              initialScrollTop={savedScrollTop}
              zoom={zoom}
              wordWrap={wordWrap}
              language="latex"
              livePreview={!rawMode}
              bibEntries={latexBibEntries}
              latexImages={latexImages}
              enableAssist={true}
              autocompleteHandlersRef={autocompleteHandlersRef}
              activeGrammarSuggestion={
                grammarPanelOpen ? null : grammarAssist.activeSuggestion
              }
              grammarActiveIndex={grammarAssist.activeIndex}
              grammarTotalCount={grammarAssist.suggestionCount}
              onApplyGrammarFix={grammarAssist.applyActive}
              onApplyAllGrammarFixes={() => {
                grammarAssist.applyAll();
              }}
              onDismissGrammarFix={grammarAssist.dismissActive}
              onPrevGrammarFix={() => grammarAssist.navigateSuggestion("prev")}
              onNextGrammarFix={() => grammarAssist.navigateSuggestion("next")}
            />
          ) : (
            <Suspense fallback={<div className="flex-1 bg-bg-editor" />}>
              <SourceCodeEditor
                ref={sourceCodeRef}
                content={fileState.content}
                onUpdate={updateContent}
                onUndo={undo}
                onRedo={redo}
                language={sourceLanguage}
                findMatches={findMatches}
                findCurrentIndex={findCurrentIndex}
                zoom={zoom}
                wordWrap={wordWrap}
              />
            </Suspense>
          )}
        </main>
        {(rightPanelOpen || grammarPanelOpen || latexPreviewOpen) && (
          <PanelResizeHandle
            side="right"
            testId="right-panel-resize-handle"
            width={panelResize.rightWidth}
            minWidth={RIGHT_PANEL_MIN_WIDTH}
            maxWidth={panelResize.rightMaxWidth}
            isResizing={panelResize.resizingSide === "right"}
            onResizeStart={panelResize.startRightResize}
            onResize={panelResize.setRightWidth}
            onResizeEnd={panelResize.endResize}
            onReset={panelResize.resetRightWidth}
          />
        )}
        {rightPanel.mounted && (
          <div
            data-testid="right-sidebar-shell"
            data-phase={rightPanel.phase}
            data-resizing={panelResize.resizingSide === "right" ? "true" : undefined}
            style={{ "--dia-right-panel-w": `${panelResize.rightWidth + PANEL_OUTER_MARGIN}px` } as React.CSSProperties}
            className="dia-panel-shell dia-panel-shell-right"
          >
            <aside
              data-testid={rightPanelOpen ? "ai-chat-sidebar-container" : undefined}
              aria-hidden={!rightPanelOpen || undefined}
              style={{ width: `${panelResize.rightWidth}px` }}
              className="w-80 lg:w-96 mr-2.5 mb-2 rounded-[16px] liquid-glass-panel border-l animate-chat-panel-in flex flex-col shrink-0 overflow-hidden"
            >
              <AIChatSidebar
                ollamaModel={ollama.settings.model}
                ollamaModels={ollama.models}
                onSelectOllamaModel={ollama.selectModel}
                ollamaStatus={ollama.connectionStatus}
                ollamaError={ollama.connectionError}
                onOllamaGenerate={ollama.generate}
                isGenerating={ollama.isGenerating}
                onCancel={() => {
                  ollama.cancel();
                }}
                selectedText={selectedText}
                documentContent={fileState.content}
                isLatex={isLatex}
                onInsertAtCursor={handleInsertAtCursor}
                onReplaceSelection={handleReplaceSelection}
                onReviewChanges={handleReviewExternalChanges}
                onOpenSettings={() => {
                  setSettingsCategory("ollama");
                  setAiSettingsOpen(true);
                }}
                focusTrigger={aiPanelFocusTrigger}
                onClose={handleCloseAiPanel}
              />
            </aside>
          </div>
        )}
        {grammarPanel.mounted && (
          <div
            data-testid="grammar-sidebar-shell"
            data-phase={grammarPanel.phase}
            data-resizing={panelResize.resizingSide === "right" ? "true" : undefined}
            style={{ "--dia-right-panel-w": `${panelResize.rightWidth + PANEL_OUTER_MARGIN}px` } as React.CSSProperties}
            className="dia-panel-shell dia-panel-shell-right"
          >
            <aside
              data-testid={
                grammarPanelOpen ? "grammar-review-sidebar-container" : undefined
              }
              aria-hidden={!grammarPanelOpen || undefined}
              style={{ width: `${panelResize.rightWidth}px` }}
              className="w-80 lg:w-96 mr-2.5 mb-2 rounded-[16px] liquid-glass-panel border-l animate-chat-panel-in flex flex-col shrink-0 overflow-hidden"
            >
              <GrammarReviewPanel
                suggestions={grammarAssist.suggestions}
                activeSuggestionId={grammarAssist.activeSuggestion?.id ?? null}
                isChecking={grammarAssist.isChecking}
                hasChecked={grammarAssist.hasChecked}
                progress={grammarAssist.progress}
                reviewTaskLabel={grammarAssist.reviewTaskLabel}
                hasSelection={Boolean(selectedText.trim())}
                displayMode={grammarAssist.displayMode}
                onChangeDisplayMode={grammarAssist.setDisplayMode}
                onRefine={(req) => {
                  void grammarAssist.refineDocument(req);
                }}
                ollamaConnected={ollama.connectionStatus === "connected"}
                ollamaModel={
                  inlineAutocomplete.effectiveModel || ollama.settings.model
                }
                ollamaModels={ollama.models}
                onSelectOllamaModel={handleSelectStatusBarOllamaModel}
                writingMode={inlineAutocomplete.settings.writingMode}
                onChangeWritingMode={inlineAutocomplete.setWritingMode}
                onCheck={() => {
                  void grammarAssist.checkGrammar();
                }}
                onCancel={grammarAssist.cancelCheck}
                onSelectSuggestion={grammarAssist.selectSuggestion}
                onApplySuggestion={grammarAssist.applyById}
                onDismissSuggestion={grammarAssist.dismissById}
                onApplyAll={grammarAssist.applyAll}
                onClearAll={grammarAssist.clearAll}
                onOpenSettings={() => {
                  setSettingsCategory("ollama");
                  setAiSettingsOpen(true);
                }}
                onClose={() => setGrammarPanelVisible(false)}
              />
            </aside>
          </div>
        )}
        {latexPreviewPanel.mounted && (
          <div
            data-testid="latex-preview-shell"
            data-phase={latexPreviewPanel.phase}
            data-resizing={panelResize.resizingSide === "right" ? "true" : undefined}
            style={{ "--dia-right-panel-w": `${panelResize.rightWidth + PANEL_OUTER_MARGIN}px` } as React.CSSProperties}
            className="dia-panel-shell dia-panel-shell-right"
          >
            <aside
              data-testid={latexPreviewOpen ? "latex-preview-sidebar-container" : undefined}
              aria-hidden={!latexPreviewOpen || undefined}
              style={{ width: `${panelResize.rightWidth}px` }}
              className="w-80 lg:w-96 mr-2.5 mb-2 rounded-[16px] liquid-glass-panel border-l animate-chat-panel-in flex flex-col shrink-0 overflow-hidden"
            >
              <Suspense fallback={null}>
                <LatexPreviewPanel
                  filePath={fileState.path}
                  onCompilePdf={handleCompileLatexPdf}
                  onClose={() => setLatexPreviewVisible(false)}
                  compileTrigger={latexCompileTrigger}
                />
              </Suspense>
            </aside>
          </div>
        )}
      </div>
      {!zenMode && showStatusBar && (
        <StatusBar
          content={fileState.content}
          isMarkdown={isMarkdown}
          isLatex={isLatex}
          wordWrap={wordWrap}
          onToggleWordWrap={toggleWordWrap}
          showWordWrapToggle={!isMarkdown || rawMode}
          zoom={zoom}
          onZoomChange={setZoom}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onResetZoom={resetZoom}
          autocompleteEnabled={inlineAutocomplete.settings.enabled}
          autocompleteMode={inlineAutocomplete.settings.writingMode}
          autocompleteDelayMs={inlineAutocomplete.settings.delayMs}
          autocompleteGenerating={inlineAutocomplete.isGenerating}
          ollamaConnected={ollama.connectionStatus === "connected"}
          onToggleAutocomplete={inlineAutocomplete.toggleEnabled}
          onChangeAutocompleteMode={inlineAutocomplete.setWritingMode}
          onChangeAutocompleteDelayMs={inlineAutocomplete.setDelayMs}
          grammarChecking={grammarAssist.isChecking}
          grammarSuggestionCount={grammarAssist.suggestionCount}
          onCheckGrammar={() => handleOpenGrammarPanel(true)}
          onCancelGrammarCheck={grammarAssist.cancelCheck}
          onApplyAllGrammarFixes={() => {
            grammarAssist.applyAll();
          }}
          onClearGrammarSuggestions={grammarAssist.clearAll}
          ollamaModels={ollama.models}
          selectedOllamaModel={
            inlineAutocomplete.effectiveModel || ollama.settings.model
          }
          onSelectOllamaModel={handleSelectStatusBarOllamaModel}
          onOpenOllamaSettings={() => {
            setSettingsCategory("ollama");
            setAiSettingsOpen(true);
          }}
        />
      )}
      {isDragOver && (
        <div className="fixed inset-0 z-40 pointer-events-none flex items-center justify-center">
          <div className="absolute inset-0 bg-accent/10 backdrop-blur-[2px]" />
          <div className="relative glass-pop border-2 border-dashed border-accent rounded-2xl px-8 py-6">
            <p className="text-text-primary text-lg font-medium">Drop file to open</p>
            <p className="text-text-muted text-sm mt-1">.md / .txt / code &amp; data files &middot; images</p>
          </div>
        </div>
      )}
      {exporting && (
        <div className="fixed bottom-4 right-4 glass-pop text-text-primary px-4 py-2 rounded-full text-xs font-medium z-50 flex items-center gap-2.5">
          <Loader2 size={14} className="animate-spin text-accent" />
          <span>Exporting {exporting === "pdf" ? "PDF" : exporting === "word" ? "Word" : "PowerPoint"}…</span>
        </div>
      )}
      {/* AI Edit Toolbar — floating on selection (markdown Visual & LaTeX modes) */}
      {((isMarkdown && !rawMode) || isLatex) && (
        <AIEditToolbar
          editor={editor}
          isVisible={aiToolbarVisible}
          expanded={aiExpanded}
          onSetExpanded={setAiExpanded}
          selectedText={selectedText}
          model={ollama.settings.model}
          models={ollama.models}
          onSelectModel={ollama.selectModel}
          isGenerating={ollama.isGenerating}
          onGenerate={ollama.generate}
          onReplaceSelection={handleReplaceSelection}
          onInsertAtCursor={handleInsertAtCursor}
          onReviewChanges={handleReviewExternalChanges}
          onCancel={ollama.cancel}
          onClose={() => setAiExpanded(false)}
          onOpenSidebar={handleToggleAiPanel}
          isLatex={isLatex}
        />
      )}

      {/* AI Settings Panel (lazy-loaded on first open) */}
      {(settingsLoaded || aiSettingsOpen) && (
        <Suspense fallback={null}>
          <AISettingsPanel
            open={aiSettingsOpen}
            onClose={() => setAiSettingsOpen(false)}
            initialCategory={settingsCategory}
            url={ollama.settings.url}
            models={ollama.models}
            selectedModel={ollama.settings.model}
            connectionStatus={ollama.connectionStatus}
            connectionError={ollama.connectionError}
            onUpdateUrl={ollama.updateUrl}
            onSelectModel={ollama.selectModel}
            onConnect={ollama.connect}
            autocompleteEnabled={inlineAutocomplete.settings.enabled}
            autocompleteModel={inlineAutocomplete.settings.model}
            autocompleteMode={inlineAutocomplete.settings.writingMode}
            autocompleteDelayMs={inlineAutocomplete.settings.delayMs}
            onToggleAutocomplete={inlineAutocomplete.toggleEnabled}
            onSelectAutocompleteModel={inlineAutocomplete.setModel}
            onSelectAutocompleteMode={inlineAutocomplete.setWritingMode}
            onChangeAutocompleteDelayMs={inlineAutocomplete.setDelayMs}
            pdfTheme={pdfTheme}
            onApplyPdfTheme={applyPdfTheme}
            pdfCustomSettings={pdfCustomSettings}
            onUpdatePdfCustomSetting={updatePdfCustomSetting}
            onResetPdfCustomSettings={resetPdfCustomSettings}
            onClearPdfCustomSettings={clearPdfCustomSettings}
            recentFilesCount={recentFilesCount}
            onSetRecentFilesCount={setRecentFilesCount}
            showStatusBar={showStatusBar}
            onToggleShowStatusBar={() => setShowStatusBar(!showStatusBar)}
            homeFolderPath={workspace.homePath ?? homeFolder ?? ""}
            isCustomHomeFolder={Boolean(homeFolder)}
            projectCount={workspace.totalProjectCount}
            noteCount={workspace.totalNoteCount}
            workspaceError={workspace.error}
            onChooseHomeFolder={handleChooseHomeFolder}
            onResetHomeFolder={handleResetHomeFolder}
            theme={theme}
            onToggleTheme={toggleTheme}
            onSelectTheme={setTheme}
            onOpenShortcutsHelp={() => setShortcutsHelpOpen(true)}
            autoUpdate={autoUpdate}
          />
        </Suspense>
      )}

      {/* Keyboard Shortcuts Help */}
      <ShortcutsHelp
        open={shortcutsHelpOpen}
        onClose={() => setShortcutsHelpOpen(false)}
      />

      {/* About dialog */}
      <AboutDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onOpenAboutPage={() => {
          setSettingsCategory("about");
          setAiSettingsOpen(true);
        }}
      />

      {/* Cmd+F Universal Search across notes, content, and settings */}
      <UniversalSearch
        open={universalSearchOpen}
        onClose={() => setUniversalSearchOpen(false)}
        notes={universalSearchNotes}
        currentFilePath={fileState.path}
        currentContent={fileState.content}
        readNoteContent={workspace.readNote}
        settings={universalSettingsEntries}
        onSelectNote={handleUniversalSelectNote}
        onOpenFindInDocument={() => setFindReplaceVisible(true)}
      />

      {notification && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 glass-pop px-4 py-2 rounded-full text-xs font-medium z-50 flex items-center gap-2.5 animate-toast-in ${
            notification.kind === "error"
              ? "text-red-500"
              : "text-text-primary"
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              notification.kind === "error" ? "bg-red-500" : "bg-accent"
            }`}
          />
          <span>{notification.message}</span>
          {notification.actionLabel && notification.onAction && (
            <button
              type="button"
              onClick={notification.onAction}
              className="px-2 py-0.5 rounded-full bg-accent-soft text-accent hover:bg-accent/18 font-semibold transition-colors active:scale-95 cursor-pointer"
            >
              {notification.actionLabel}
            </button>
          )}
          <button
            onClick={() => setNotification(null)}
            className="text-text-muted hover:text-text-primary font-bold leading-none ml-1"
            aria-label="Dismiss notification"
          >
            &times;
          </button>
        </div>
      )}
      <AnimatedPresence open={presentMode} origin="center">
        <Suspense fallback={null}>
          <PresentMode
            content={fileState.content}
            theme={theme}
            onExit={() => setPresentMode(false)}
            fileDir={fileDir}
          />
        </Suspense>
      </AnimatedPresence>
    </div>
  );
}

export default App;
