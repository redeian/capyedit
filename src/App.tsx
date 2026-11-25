import { useRef, useEffect, useCallback, useState, useMemo, lazy, Suspense } from "react";
import { X, Volume2, VolumeX, Trees, Waves, SlidersHorizontal, Settings, Loader2 } from "lucide-react";
import type { Editor } from "@tiptap/react";
import { closeHistory, undoNoScroll, redoNoScroll } from "@tiptap/pm/history";
import { open, save, confirm } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { LogicalPosition } from "@tauri-apps/api/dpi";
import { WebviewWindow, getCurrentWebviewWindow, getAllWebviewWindows } from "@tauri-apps/api/webviewWindow";
import { useTheme } from "./hooks/useTheme";
import { useFileOps } from "./hooks/useFileOps";
import { useWorkspace } from "./hooks/useWorkspace";
import { usePanelPresence } from "./hooks/usePanelPresence";
import { applyProfileTint, clearProfileTint, type ProfileTint } from "./lib/diaTint";
import {
  isPathInsideDir,
  joinPath,
  stripMdExtension,
  type TrashedNote,
  type WorkspaceNote,
} from "./lib/workspaceFs";
import { useWysiwygEditor, type WysiwygEditorUIHandlers, type AutocompleteUIHandlers } from "./hooks/useWysiwygEditor";
import { useInlineAutocomplete } from "./hooks/useInlineAutocomplete";
import { useGrammarAssist } from "./hooks/useGrammarAssist";
import { useRecentFiles } from "./hooks/useRecentFiles";
import { useImagePaste } from "./hooks/useImagePaste";
import { useFileDrop } from "./hooks/useFileDrop";
import { useImageCleanup } from "./hooks/useImageCleanup";
import { useOllama } from "./hooks/useOllama";
import { useHermes } from "./hooks/useHermes";
import { usePdfTheme } from "./hooks/usePdfTheme";
import { useGeneralSettings } from "./hooks/useGeneralSettings";
import { useEditorZoom } from "./hooks/useEditorZoom";
import { useTypingSound } from "./hooks/useTypingSound";
import { type TypingSoundStyle } from "./lib/typingSound";
import { useAmbientSound } from "./hooks/useAmbientSound";
import { useSkyrimAudio } from "./hooks/useSkyrimAudio";
import { skyrimAudioEngine } from "./lib/skyrimAudio";
import { SkyrimCompass } from "./components/SkyrimCompass";
import { SkyrimFiligreeCorner } from "./components/SkyrimFiligreeCorner";
import { ZEN_SCENES, DEFAULT_ZEN_SCENE_ID, getZenScene } from "./lib/zenScenes";
import { TipTapEditor } from "./components/Editor";
import { RawProseMirrorEditor } from "./components/RawProseMirrorEditor";
import type { SourceCodeHandle, FindMatch } from "./components/SourceCodeEditor";
const SourceCodeEditor = lazy(() =>
  import("./components/SourceCodeEditor").then((m) => ({
    default: m.SourceCodeEditor,
  })),
);
import { isMarkdownFile, highlightLanguage, stripExtension } from "./lib/fileFormat";
import { captureCursorAnchor, type CursorAnchor } from "./lib/cursor";
import { TitleBar } from "./components/TitleBar";
import { Sidebar, type SidebarWorkspaceProps } from "./components/Sidebar";
import { FindReplaceBar } from "./components/FindReplaceBar";
import { AISettingsPanel } from "./components/AISettingsPanel";
import { AIEditToolbar } from "./components/AIEditToolbar";
import { ShortcutsHelp } from "./components/ShortcutsHelp";
import { StatusBar } from "./components/StatusBar";
import { AboutDialog } from "./components/AboutDialog";
import { PresentMode } from "./components/PresentMode";
import { AnimatedPresence } from "./components/AnimatedPresence";
import { AIChatSidebar, type AIBackend } from "./components/AIChatSidebar";
import { GrammarReviewPanel } from "./components/GrammarReviewPanel";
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
  const [exporting, setExporting] = useState<"pdf" | "word" | "pptx" | null>(null);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] = useState<"general" | "ollama" | "hermes" | "pdf">("general");
  const [universalSearchOpen, setUniversalSearchOpen] = useState(false);
  const pendingSearchJumpRef = useRef<{ path: string; query: string } | null>(null);
  const [aiToolbarVisible, setAiToolbarVisible] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [aiExpanded, setAiExpanded] = useState(false);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [slashMenuTrigger, setSlashMenuTrigger] = useState(0);
  const [presentMode, setPresentMode] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [showZenExit, setShowZenExit] = useState(false);
  const zenExitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [aiPanelVisible, setAiPanelVisible] = useState<boolean>(() => {
    return localStorage.getItem("capyedit_ai_panel_visible") === "true";
  });
  const [grammarPanelVisible, setGrammarPanelVisible] = useState<boolean>(false);
  const grammarPanelVisibleRef = useRef(grammarPanelVisible);
  grammarPanelVisibleRef.current = grammarPanelVisible;
  const [aiBackend, setAiBackend] = useState<AIBackend>(() => {
    return (localStorage.getItem("capyedit_ai_panel_backend") as AIBackend) || "ollama";
  });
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
        setAiPanelFocusTrigger((c) => c + 1);
      }
      return next;
    });
  }, []);



  const handleCloseAiPanel = useCallback(() => {
    setAiPanelVisible(false);
    localStorage.setItem("capyedit_ai_panel_visible", "false");
  }, []);

  const handleOpenHermesInSidebar = useCallback(() => {
    setGrammarPanelVisible(false);
    setAiBackend("hermes");
    localStorage.setItem("capyedit_ai_panel_backend", "hermes");
    setAiPanelVisible(true);
    setAiPanelFocusTrigger((c) => c + 1);
    localStorage.setItem("capyedit_ai_panel_visible", "true");
  }, []);

  const {
    soundEnabled: typingSoundEnabled,
    toggleSound: toggleTypingSound,
    soundStyle: typingSoundStyle,
    updateSoundStyle: setTypingSoundStyle,
  } = useTypingSound();

  const [zenSceneId, setZenSceneId] = useState<string>(() => {
    return localStorage.getItem("capyedit_zen_scene") || DEFAULT_ZEN_SCENE_ID;
  });

  const {
    ambientEnabled,
    toggleAmbient,
    ambientPreset,
    updateAmbientPreset,
  } = useAmbientSound(false); // Ambience in Zen mode is handled by useSkyrimAudio

  const handleSelectZenScene = useCallback((sceneId: string) => {
    setZenSceneId(sceneId);
    localStorage.setItem("capyedit_zen_scene", sceneId);
  }, []);

  const handleCycleZenScene = useCallback(() => {
    setZenSceneId((curr) => {
      const idx = ZEN_SCENES.findIndex((s) => s.id === curr);
      const nextScene = ZEN_SCENES[(idx + 1) % ZEN_SCENES.length];
      localStorage.setItem("capyedit_zen_scene", nextScene.id);
      return nextScene.id;
    });
  }, []);

  const currentZenScene = useMemo(() => {
    return getZenScene(zenSceneId);
  }, [zenSceneId]);

  // Preload all Zen wallpapers so switching scenes is instant with zero paint lag
  useEffect(() => {
    ZEN_SCENES.forEach((scene) => {
      const img = new Image();
      img.src = scene.imageSrc;
    });
  }, []);

  const [zenOverlayDim, setZenOverlayDim] = useState<number>(() => {
    const saved = localStorage.getItem("capyedit_zen_overlay_dim");
    return saved !== null ? parseInt(saved, 10) : 35;
  });

  const [zenPaperOpacity, setZenPaperOpacity] = useState<number>(() => {
    const saved = localStorage.getItem("capyedit_zen_paper_opacity");
    return saved !== null ? parseInt(saved, 10) : 95;
  });

  const [zenAdjustOpen, setZenAdjustOpen] = useState(false);
  const [zenSettingsOpen, setZenSettingsOpen] = useState(false);

  const handleUpdateZenOverlayDim = useCallback((val: number) => {
    setZenOverlayDim(val);
    localStorage.setItem("capyedit_zen_overlay_dim", String(val));
  }, []);

  const handleUpdateZenPaperOpacity = useCallback((val: number) => {
    setZenPaperOpacity(val);
    localStorage.setItem("capyedit_zen_paper_opacity", String(val));
  }, []);

  const {
    skyrimAudioEnabled,
    toggleSkyrimAudio,
    soundscape,
    cycleSoundscape,
    volume: skyrimAudioVolume,
    updateVolume: updateSkyrimAudioVolume,
  } = useSkyrimAudio(zenMode);

  const handleToggleZenMode = useCallback(() => {
    setZenSettingsOpen(false);
    setZenMode((prev) => {
      const next = !prev;
      if (next) {
        skyrimAudioEngine.playEnterChime();
      } else {
        skyrimAudioEngine.playExitSwoosh();
      }
      return next;
    });
  }, []);

  const handleExitZenMode = useCallback(() => {
    setZenSettingsOpen(false);
    skyrimAudioEngine.playExitSwoosh();
    setZenMode(false);
  }, []);

  // Sync fullscreen state with Tauri window API and HTML5 fallback
  useEffect(() => {
    const applyFullscreen = async () => {
      try {
        const appWindow = getCurrentWebviewWindow();
        await appWindow.setFullscreen(zenMode);
      } catch {
        // Fallback for browser / non-Tauri test environments
        if (zenMode) {
          if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {});
          }
        } else {
          if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          }
        }
      }
    };
    applyFullscreen();
  }, [zenMode]);

  // Listen for fullscreenchange to keep state in sync if exited via OS
  useEffect(() => {
    const handler = () => {
      if (!document.fullscreenElement && zenMode) {
        setZenMode(false);
      }
    };
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, [zenMode]);

  // Auto-fade timeout for Zen mode exit button
  const handleZenMouseMove = useCallback(() => {
    if (!zenMode) return;
    setShowZenExit(true);
    if (zenExitTimerRef.current) clearTimeout(zenExitTimerRef.current);
    zenExitTimerRef.current = setTimeout(() => setShowZenExit(false), 2500);
  }, [zenMode]);

  useEffect(() => {
    if (!zenMode) {
      setShowZenExit(false);
      if (zenExitTimerRef.current) {
        clearTimeout(zenExitTimerRef.current);
        zenExitTimerRef.current = null;
      }
    }
  }, [zenMode]);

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
  const grammarPanelOpen = !zenMode && isMarkdown && !rawMode && grammarPanelVisible;
  const grammarPanel = usePanelPresence(grammarPanelOpen, { durationMs: 260, immediate: zenMode });
  const sourceLanguage = useMemo(
    () => highlightLanguage(fileState.name || "Untitled") ?? "plaintext",
    [fileState.name],
  );

  const ollama = useOllama();
  const hermes = useHermes();
  const {
    recentFilesCount,
    setRecentFilesCount,
    showStatusBar,
    setShowStatusBar,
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
          return true;
        }
        return flushWorkspaceAutoSave();
      }
      if (!current.isDirty) return true;
      return confirm(confirmMessage, { title: "Unsaved Changes", kind: "warning" });
    },
    [flushWorkspaceAutoSave, isWorkspaceNotePath],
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
      void flushWorkspaceAutoSave();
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
  ]);

  // Compute file directory for image path resolution (memoized)
  const fileDir = useMemo(
    () => fileState.path ? fileState.path.substring(0, fileState.path.lastIndexOf("/")) : null,
    [fileState.path],
  );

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
  const inlineAutocomplete = useInlineAutocomplete({
    editor: wysiwygEditor,
    active: isMarkdown && !rawMode,
    docSessionId,
    ollamaUrl: ollama.settings.url,
    ollamaDefaultModel: ollama.settings.model,
    ollamaConnected: ollama.connectionStatus === "connected",
    isSlashMenuOpen,
    onNotify: handleAutocompleteNotify,
  });
  const grammarAssist = useGrammarAssist({
    editor: wysiwygEditor,
    active: isMarkdown && !rawMode,
    docSessionId,
    ollamaUrl: ollama.settings.url,
    model: inlineAutocomplete.effectiveModel,
    ollamaConnected: ollama.connectionStatus === "connected",
    writingMode: inlineAutocomplete.settings.writingMode,
    scrollRef: scrollContainerRef,
    onNotify: handleAutocompleteNotify,
  });
  const grammarAssistRef = useRef(grammarAssist);
  grammarAssistRef.current = grammarAssist;

  const handleOpenGrammarPanel = useCallback((runCheckIfEmpty = true) => {
    setAiPanelVisible(false);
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
  }, [flushWorkspaceAutoSave, isWorkspaceNotePath]);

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
    if (!isMarkdown) {
      editorRef.current = null;
      setEditor(null);
    }
  }, [isMarkdown]);

  // Capture the cursor before toggling raw/source mode so it can be restored
  // in the other editor (strip Markdown block markers when leaving source).
  const handleToggleRawMode = useCallback(() => {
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

  // ── Safe save wrappers (skip GC when other windows share the directory) ──
  //
  // garbageCollectImages(dir) reads only on-disk files to determine which
  // images are orphaned. If another window has a file in the same directory
  // with unsaved changes that reference images, those images would be deleted
  // as "orphaned." To prevent this, we skip GC when multiple windows are open.
  const handleSaveFile = useCallback(async () => {
    const latest = fileStateRef.current;
    const currentHome = workspaceHomePathRef.current;
    if (latest.path && currentHome && isPathInsideDir(latest.path, currentHome)) {
      await flushWorkspaceAutoSave({ force: true });
      return;
    }

    let skipGC = false;
    try {
      const windows = await getAllWebviewWindows();
      skipGC = windows.length > 1;
    } catch {
      // If we can't query windows, skip GC to be safe
      skipGC = true;
    }
    await saveFile({ skipGC });
  }, [flushWorkspaceAutoSave, saveFile]);

  const handleSaveFileAs = useCallback(async () => {
    let skipGC = false;
    try {
      const windows = await getAllWebviewWindows();
      skipGC = windows.length > 1;
    } catch {
      skipGC = true;
    }
    await saveFileAs({ skipGC });
  }, [saveFileAs]);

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
  const runExport = useCallback(
    async (format: "pdf" | "word" | "pptx") => {
      if (!editorRef.current) return;
      setExporting(format);
      try {
        const html = editorRef.current.getHTML();
        const markdown =
          format === "pptx"
            ? (editorRef.current as any).getMarkdown?.() || ""
            : "";
        const baseName = stripExtension(fileState.name);
        const options = {
          title: baseName,
          pageNumbers: true,
          theme: pdfTheme,
          custom: pdfCustomSettings,
        };
        let blob: Blob;
        let filter: { name: string; extensions: string[] };
        if (format === "pdf") {
          const { exportToPdf } = await import("./lib/pdf");
          blob = await exportToPdf(html, options);
          filter = { name: "PDF", extensions: ["pdf"] };
        } else if (format === "word") {
          const { exportToWord } = await import("./lib/word");
          blob = await exportToWord(html, options);
          filter = { name: "Word Document", extensions: ["docx"] };
        } else {
          const { exportToPptx } = await import("./lib/pptx");
          blob = await exportToPptx(markdown, options);
          filter = { name: "PowerPoint Presentation", extensions: ["pptx"] };
        }
        const path = await save({
          filters: [filter],
          defaultPath: `${baseName}.${filter.extensions[0]}`,
        });
        if (!path) {
          setExporting(null);
          return;
        }
        const arrayBuffer = await blob.arrayBuffer();
        await writeFile(path, new Uint8Array(arrayBuffer));
        setNotification(null);
      } catch (err) {
        setNotification({
          message: `${format === "pdf" ? "PDF" : format === "word" ? "Word" : "PowerPoint"} export failed: ${err}`,
          kind: "error",
        });
      } finally {
        setExporting(null);
      }
    },
    [fileState.name, pdfTheme, pdfCustomSettings],
  );

  const handleExportPdf = useCallback(() => runExport("pdf"), [runExport]);
  const handleExportWord = useCallback(() => runExport("word"), [runExport]);
  const handleExportPptx = useCallback(() => runExport("pptx"), [runExport]);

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
      editor
        .chain()
        .focus()
        .insertContentAt({ from, to }, newText, { contentType: "markdown" })
        .run();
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
      editor
        .chain()
        .focus()
        .insertContentAt(from, newText, { contentType: "markdown" })
        .run();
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

  // Create a new Markdown note inside the active project (falling back to blank document)
  const handleCreateWorkspaceNote = useCallback(
    async (projectName?: string) => {
      const requestId = ++selectNoteRequestIdRef.current;
      const ok = await prepareForDocumentSwitch(
        "You have unsaved changes. Create a new note anyway?",
        { preserveSelectRequestId: true },
      );
      if (!ok || selectNoteRequestIdRef.current !== requestId) return;

      if (workspaceHomePathRef.current) {
        try {
          const created = await workspace.createNote(projectName);
          if (selectNoteRequestIdRef.current !== requestId) return;
          shouldFocusEditorRef.current = true;
          openCreatedFile(created.path, created.name, created.content);
          return;
        } catch (err) {
          if (selectNoteRequestIdRef.current === requestId) {
            setNotification({ message: `Failed to create note: ${err}`, kind: "error" });
          }
          return;
        }
      }

      shouldFocusEditorRef.current = true;
      newFile();
    },
    [newFile, openCreatedFile, prepareForDocumentSwitch, workspace.createNote],
  );

  const handleNewFile = useCallback(() => {
    return handleCreateWorkspaceNote();
  }, [handleCreateWorkspaceNote]);

  // ── Dia CapyEditHome workspace sidebar handlers ──
  const handleSelectWorkspaceNote = useCallback(
    async (note: WorkspaceNote) => {
      const requestId = ++selectNoteRequestIdRef.current;
      const currentPath = fileStateRef.current.path;
      if (
        currentPath &&
        normalizeComparablePath(currentPath) === normalizeComparablePath(note.path)
      ) {
        try {
          await workspace.setActiveProject(note.projectName);
        } catch (err) {
          setNotification({ message: `Failed to select project: ${err}`, kind: "error" });
        }
        return;
      }
      const ok = await prepareForDocumentSwitch(
        "You have unsaved changes. Open another note anyway?",
        { preserveSelectRequestId: true },
      );
      if (!ok || selectNoteRequestIdRef.current !== requestId) return;

      try {
        const content = await workspace.readNote(note.path);
        if (selectNoteRequestIdRef.current !== requestId) return;
        openCreatedFile(note.path, note.name, content);
        await workspace.setActiveProject(note.projectName);
      } catch (err) {
        if (selectNoteRequestIdRef.current === requestId) {
          setNotification({ message: `Failed to open note: ${err}`, kind: "error" });
        }
      }
    },
    [openCreatedFile, prepareForDocumentSwitch, workspace.readNote, workspace.setActiveProject],
  );

  const handleRenameWorkspaceNote = useCallback(
    async (notePath: string, newName: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      await inFlightWriteRef.current.catch(() => {});
      try {
        const res = await workspace.renameNote(notePath, newName);
        const currentPath = fileStateRef.current.path;
        if (
          currentPath &&
          (normalizeComparablePath(currentPath) === normalizeComparablePath(notePath) ||
            normalizeComparablePath(currentPath) === normalizeComparablePath(res.oldPath))
        ) {
          updateFileLocation(res.newPath, res.newName);
        }
      } catch (err) {
        setNotification({ message: `Failed to rename note: ${err}`, kind: "error" });
      }
    },
    [flushWorkspaceAutoSave, updateFileLocation, workspace.renameNote],
  );

  const handleRestoreTrashedNote = useCallback(
    async (trashed: TrashedNote) => {
      try {
        const restored = await workspace.restoreNote(trashed.path);
        await handleSelectWorkspaceNote(restored.note);
        setNotification({
          message: `Restored "${restored.note.title}" to ${restored.note.projectName}`,
          kind: "info",
        });
      } catch (err) {
        setNotification({ message: `Failed to restore note: ${err}`, kind: "error" });
      }
    },
    [handleSelectWorkspaceNote, workspace.restoreNote],
  );

  const handleDeleteTrashedNotePermanently = useCallback(
    async (trashPath: string) => {
      try {
        await workspace.permanentlyDeleteNote(trashPath);
      } catch (err) {
        setNotification({ message: `Failed to delete trashed note: ${err}`, kind: "error" });
      }
    },
    [workspace.permanentlyDeleteNote],
  );

  const handleEmptyTrash = useCallback(async () => {
    try {
      await workspace.emptyTrash();
      setNotification({ message: "Emptied Trash", kind: "info" });
    } catch (err) {
      setNotification({ message: `Failed to empty Trash: ${err}`, kind: "error" });
    }
  }, [workspace.emptyTrash]);

  const handleDeleteWorkspaceNote = useCallback(
    async (notePath: string) => {
      const normalizedTarget = normalizeComparablePath(notePath);
      const currentPath = fileStateRef.current.path;
      const isCurrentOpen = Boolean(
        currentPath && normalizeComparablePath(currentPath) === normalizedTarget,
      );

      let nextNote: WorkspaceNote | null = null;
      if (isCurrentOpen) {
        clearAutoSaveTimer();
        deletingTargetRef.current = { type: "note", path: normalizedTarget };
        selectNoteRequestIdRef.current += 1;
        await inFlightWriteRef.current.catch(() => {});
        if (flushInFlightRef.current) {
          await flushInFlightRef.current.catch(() => false);
        }

        for (const proj of workspace.projects) {
          const idx = proj.notes.findIndex(
            (n) => normalizeComparablePath(n.path) === normalizedTarget,
          );
          if (idx !== -1) {
            const remaining = proj.notes.filter(
              (n) => normalizeComparablePath(n.path) !== normalizedTarget,
            );
            if (remaining.length > 0) {
              nextNote = remaining[Math.min(idx, remaining.length - 1)];
            }
            break;
          }
        }
      } else {
        const flushed = await flushWorkspaceAutoSave();
        if (!flushed) return;
      }

      let openNextFailed = false;
      try {
        const trashed = await workspace.deleteNote(notePath);
        if (isCurrentOpen) {
          if (nextNote) {
            const requestId = ++selectNoteRequestIdRef.current;
            try {
              const content = await workspace.readNote(nextNote.path);
              if (selectNoteRequestIdRef.current === requestId) {
                openCreatedFile(nextNote.path, nextNote.name, content);
              }
            } catch (readErr) {
              openNextFailed = true;
              if (selectNoteRequestIdRef.current === requestId) {
                newFile();
                setNotification({ message: `Failed to open note: ${readErr}`, kind: "error" });
              }
            }
          } else {
            newFile();
          }
        }
        if (!openNextFailed && trashed) {
          setNotification({
            message: `Moved "${trashed.title}" to Trash`,
            kind: "info",
            actionLabel: "Undo",
            onAction: () => {
              setNotification(null);
              void handleRestoreTrashedNote(trashed);
            },
          });
        }
      } catch (err) {
        setNotification({ message: `Failed to delete note: ${err}`, kind: "error" });
      } finally {
        if (isCurrentOpen && deletingTargetRef.current?.path === normalizedTarget) {
          deletingTargetRef.current = null;
        }
      }
    },
    [
      clearAutoSaveTimer,
      flushWorkspaceAutoSave,
      handleRestoreTrashedNote,
      newFile,
      openCreatedFile,
      workspace.deleteNote,
      workspace.projects,
      workspace.readNote,
    ],
  );

  const handleMoveWorkspaceNote = useCallback(
    async (note: WorkspaceNote, targetProjectName: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      await inFlightWriteRef.current.catch(() => {});
      try {
        const res = await workspace.moveNote(note.path, targetProjectName);
        const currentPath = fileStateRef.current.path;
        if (
          currentPath &&
          (normalizeComparablePath(currentPath) === normalizeComparablePath(note.path) ||
            normalizeComparablePath(currentPath) === normalizeComparablePath(res.oldPath))
        ) {
          updateFileLocation(res.newPath, res.newName);
        }
        setNotification({
          message: `Moved "${stripMdExtension(note.name)}" to ${res.targetProject}`,
          kind: "info",
        });
      } catch (err) {
        setNotification({ message: `Failed to move note: ${err}`, kind: "error" });
      }
    },
    [flushWorkspaceAutoSave, updateFileLocation, workspace.moveNote],
  );

  const handleCreateWorkspaceProject = useCallback(
    async (name: string) => {
      try {
        await workspace.createProject(name);
      } catch (err) {
        setNotification({ message: `Failed to create project: ${err}`, kind: "error" });
      }
    },
    [workspace.createProject],
  );

  const handleRenameWorkspaceProject = useCallback(
    async (oldName: string, newName: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      await inFlightWriteRef.current.catch(() => {});
      try {
        const res = await workspace.renameProject(oldName, newName);
        const currentPath = fileStateRef.current.path;
        if (
          currentPath &&
          res.oldName !== res.newName &&
          isPathInsideDir(currentPath, res.oldPath)
        ) {
          const normCurrent = normalizeComparablePath(currentPath);
          const normOldDir = normalizeComparablePath(res.oldPath);
          const relativeSuffix = normCurrent.slice(normOldDir.length).replace(/^\/+/, "");
          const updatedPath = relativeSuffix
            ? joinPath(res.newPath, relativeSuffix)
            : joinPath(res.newPath, fileStateRef.current.name);
          updateFileLocation(updatedPath, fileStateRef.current.name);
        }
      } catch (err) {
        setNotification({ message: `Failed to rename project: ${err}`, kind: "error" });
      }
    },
    [flushWorkspaceAutoSave, updateFileLocation, workspace.renameProject],
  );

  const handleDeleteWorkspaceProject = useCallback(
    async (projectName: string) => {
      const targetProj = workspace.projects.find((p) => p.name === projectName);
      const targetProjPath =
        targetProj?.path ??
        (workspaceHomePathRef.current ? joinPath(workspaceHomePathRef.current, projectName) : null);
      const currentPath = fileStateRef.current.path;
      const isInsideDeletedProject = Boolean(
        currentPath && targetProjPath && isPathInsideDir(currentPath, targetProjPath),
      );
      const normalizedProjPath = targetProjPath ? normalizeComparablePath(targetProjPath) : null;

      if (isInsideDeletedProject && normalizedProjPath) {
        clearAutoSaveTimer();
        deletingTargetRef.current = { type: "project", path: normalizedProjPath };
        selectNoteRequestIdRef.current += 1;
        await inFlightWriteRef.current.catch(() => {});
        if (flushInFlightRef.current) {
          await flushInFlightRef.current.catch(() => false);
        }
      } else {
        const flushed = await flushWorkspaceAutoSave();
        if (!flushed) return;
      }

      try {
        await workspace.deleteProject(projectName);
        if (isInsideDeletedProject) {
          newFile();
        }
      } catch (err) {
        setNotification({ message: `Failed to delete project: ${err}`, kind: "error" });
      } finally {
        if (isInsideDeletedProject && deletingTargetRef.current?.path === normalizedProjPath) {
          deletingTargetRef.current = null;
        }
      }
    },
    [clearAutoSaveTimer, flushWorkspaceAutoSave, newFile, workspace.deleteProject, workspace.projects],
  );

  const handleSelectProject = useCallback(
    async (projectName: string) => {
      try {
        await workspace.setActiveProject(projectName);
      } catch (err) {
        setNotification({ message: `Failed to select project: ${err}`, kind: "error" });
      }
    },
    [workspace.setActiveProject],
  );

  const handleToggleProjectCollapsed = useCallback(
    async (projectName: string) => {
      try {
        await workspace.toggleProjectCollapsed(projectName);
      } catch (err) {
        setNotification({ message: `Failed to toggle project: ${err}`, kind: "error" });
      }
    },
    [workspace.toggleProjectCollapsed],
  );

  const handleSwitchProfile = useCallback(
    async (profileId: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      try {
        await workspace.switchProfile(profileId);
      } catch (err) {
        setNotification({ message: `Failed to switch profile: ${err}`, kind: "error" });
      }
    },
    [flushWorkspaceAutoSave, workspace.switchProfile],
  );

  const handleCreateProfile = useCallback(
    async (input: { name: string; emoji?: string; tint?: ProfileTint }) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      try {
        await workspace.createProfile(input);
      } catch (err) {
        setNotification({ message: `Failed to create profile: ${err}`, kind: "error" });
      }
    },
    [flushWorkspaceAutoSave, workspace.createProfile],
  );

  const handleUpdateProfile = useCallback(
    async (profileId: string, patch: { name?: string; emoji?: string; tint?: ProfileTint }) => {
      try {
        await workspace.updateProfile(profileId, patch);
      } catch (err) {
        setNotification({ message: `Failed to update profile: ${err}`, kind: "error" });
      }
    },
    [workspace.updateProfile],
  );

  const handleDeleteProfile = useCallback(
    async (profileId: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return false;
      try {
        return await workspace.deleteProfile(profileId);
      } catch (err) {
        setNotification({ message: `Failed to delete profile: ${err}`, kind: "error" });
        return false;
      }
    },
    [flushWorkspaceAutoSave, workspace.deleteProfile],
  );

  const prepareForHomeFolderChange = useCallback(
    async (confirmMessage: string): Promise<boolean> => {
      selectNoteRequestIdRef.current += 1;
      const current = fileStateRef.current;
      if (isWorkspaceNotePath(current.path)) {
        const flushed = await flushWorkspaceAutoSave();
        if (!flushed) return false;
        selectNoteRequestIdRef.current += 1;
        newFile();
        return true;
      }
      if (current.isDirty) {
        return prepareForDocumentSwitch(confirmMessage);
      }
      return true;
    },
    [flushWorkspaceAutoSave, isWorkspaceNotePath, newFile, prepareForDocumentSwitch],
  );

  const handleChooseHomeFolder = useCallback(async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        defaultPath: workspaceHomePathRef.current || undefined,
      });
      if (typeof selected === "string" && selected.trim()) {
        const nextHome = selected.trim();
        const ready = await prepareForHomeFolderChange(
          "You have unsaved changes. Switch workspace home folder anyway?",
        );
        if (!ready) return;
        setHomeFolder(nextHome);
      }
    } catch (err) {
      setNotification({ message: `Failed to choose home folder: ${err}`, kind: "error" });
    }
  }, [prepareForHomeFolderChange, setHomeFolder]);

  const handleResetHomeFolder = useCallback(async () => {
    try {
      const ready = await prepareForHomeFolderChange(
        "You have unsaved changes. Reset workspace home folder anyway?",
      );
      if (!ready) return;
      setHomeFolder(null);
    } catch (err) {
      setNotification({ message: `Failed to reset home folder: ${err}`, kind: "error" });
    }
  }, [prepareForHomeFolderChange, setHomeFolder]);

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
        id: "zen-mode-settings",
        title: "Zen Mode & Ambient Sound",
        subtitle: "Configure wallpaper scenes, ambient rain/fire sound, and typing clicks",
        categoryLabel: "General",
        keywords: ["zen", "ambient", "sound", "typing", "wallpaper", "skyrim", "focus"],
        icon: "zen",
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
        title: "Ollama AI & Web Search",
        subtitle: "Configure local Ollama server URL, model selection, and web search API",
        categoryLabel: "Ollama",
        keywords: ["ai", "llm", "model", "ollama", "web search", "duckduckgo", "api"],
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
        id: "hermes-settings",
        title: "Hermes Agent",
        subtitle: "Configure Hermes API endpoint, CLI binary path, and agent model",
        categoryLabel: "Hermes Agent",
        keywords: ["agent", "hermes", "cli", "api", "assistant"],
        icon: "bot",
        onSelect: () => {
          setSettingsCategory("hermes");
          setAiSettingsOpen(true);
        },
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
    ],
    [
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
    onNotify: (message, kind) => setNotification({ message, kind }),
  });

  // Keyboard shortcuts
  useEffect(() => {
    // Resolve the list-item node type name ("listItem" for bullet/ordered,
    // "taskItem" for task lists) at the current selection, or null when the
    // cursor is not inside a list. Used by the Cmd+[ / Cmd+] indent/outdent
    // shortcuts.
    const listItemTypeAt = (ed: Editor): "listItem" | "taskItem" | null => {
      const { $from } = ed.state.selection;
      for (let d = $from.depth; d > 0; d--) {
        const name = $from.node(d).type.name;
        if (name === "listItem" || name === "taskItem") return name;
      }
      return null;
    };

    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      // Undo / redo — driven by the shared document-level history so they work
      // seamlessly across WYSIWYG and source modes (both editors' native
      // histories are disabled). We skip form fields (search/replace box, AI
      // inputs, etc.) so their own native undo keeps working.
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inFormField = tag === "INPUT" || tag === "TEXTAREA";
      if (zenMode && e.key === "Escape") {
        e.preventDefault();
        handleExitZenMode();
        return;
      }
      // Zoom controls (Cmd/Ctrl + '=', '-', '0')
      if (e.metaKey || e.ctrlKey) {
        if (e.key === "=" || e.key === "+") {
          e.preventDefault();
          zoomIn();
          return;
        }
        if (e.key === "-") {
          e.preventDefault();
          zoomOut();
          return;
        }
        if (e.key === "0") {
          e.preventDefault();
          resetZoom();
          return;
        }
      }
      if (!inFormField && !e.defaultPrevented && mod && !e.shiftKey && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        handleUndo();
      }
      else if (!inFormField && !e.defaultPrevented && mod && ((e.shiftKey && (e.key === "z" || e.key === "Z")) || e.key === "y" || e.key === "Y")) {
        e.preventDefault();
        handleRedo();
      }
      else if (mod && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        handleNewWindow();
      }
      else if (mod && !e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        void handleNewFile();
      }
      else if (mod && e.key === "o") { e.preventDefault(); handleOpenFile(); }
      else if (mod && e.key === "s") {
        e.preventDefault();
        if (e.shiftKey) handleSaveFileAs(); else handleSaveFile();
      }
      else if (mod && !e.shiftKey && (e.key === "w" || e.key === "W")) { e.preventDefault(); handleCloseWindow(); }
      else if (mod && !e.shiftKey && (e.key === "q" || e.key === "Q")) { e.preventDefault(); handleCloseAllWindows(); }
      else if (mod && !e.shiftKey && !e.altKey && (e.key === "\\" || e.key.toLowerCase() === "e")) {
        e.preventDefault();
        setSidebarVisible((v) => !v);
      }
      else if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setUniversalSearchOpen(false);
        setFindReplaceVisible((v) => !v);
      }
      else if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setFindReplaceVisible(false);
        setUniversalSearchOpen((v) => !v);
      }
      else if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "g") {
        if (isMarkdownRef.current && !rawModeRef.current) {
          e.preventDefault();
          handleToggleGrammarPanel();
        }
      }
      else if (mod && e.shiftKey && e.key === "M") { e.preventDefault(); handleToggleRawMode(); }
      else if (mod && (e.key === "j" || e.key === "J")) { e.preventDefault(); handleToggleAiPanel(); }
      else if (mod && e.shiftKey && (e.key === "/" || e.key === "?")) {
        e.preventDefault();
        handleToggleAiPanel();
      }
      else if (mod && e.key === "/") {
        e.preventDefault();
        editorRef.current?.commands.focus();
        setSlashMenuTrigger((v) => v + 1);
      }
      else if (mod && e.shiftKey && e.key === "?") {
        e.preventDefault();
        setShortcutsHelpOpen(true);
      }
      else if (mod && e.shiftKey && (e.key === "h" || e.key === "H")) {
        e.preventDefault();
        handleOpenHermesInSidebar();
      }
      else if (mod && e.shiftKey && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        setPresentMode((v) => !v);
      }
      // ── Formatting shortcuts (WYSIWYG mode only) ──
      // Note: Bold (Ctrl+B), Italic (Ctrl+I), and Numbered list (Ctrl+Shift+7)
      // are handled natively by TipTap's StarterKit — don't duplicate them here
      // or they'll double-toggle. Inline code uses Cmd+Shift+E so Cmd+E toggles the sidebar.
      if (mod && !rawMode && editor) {
        if (!e.shiftKey) {
          if (e.key === "0") { e.preventDefault(); editor.chain().focus().setParagraph().run(); }
          else if (e.key === "1") { e.preventDefault(); editor.chain().focus().toggleHeading({ level: 1 }).run(); }
          else if (e.key === "2") { e.preventDefault(); editor.chain().focus().toggleHeading({ level: 2 }).run(); }
          else if (e.key === "3") { e.preventDefault(); editor.chain().focus().toggleHeading({ level: 3 }).run(); }
          else if (e.key === "4") { e.preventDefault(); editor.chain().focus().toggleHeading({ level: 4 }).run(); }
          else if (e.key === ".") { e.preventDefault(); editor.chain().focus().toggleBulletList().run(); }
          // Indent / outdent list items (bullet, numbered, and task lists)
          else if (e.key === "]") {
            const itemType = listItemTypeAt(editor);
            if (itemType) {
              e.preventDefault();
              editor.chain().focus().sinkListItem(itemType).run();
            }
          }
          else if (e.key === "[") {
            const itemType = listItemTypeAt(editor);
            if (itemType) {
              e.preventDefault();
              editor.chain().focus().liftListItem(itemType).run();
            }
          }
        } else {
          // Shift combos
          if (e.key === "X" || e.key === "x") { e.preventDefault(); editor.chain().focus().toggleStrike().run(); }
          else if (e.key === "E" || e.key === "e") { e.preventDefault(); editor.chain().focus().toggleCode().run(); }
          else if (e.key === "Q" || e.key === "q") { e.preventDefault(); editor.chain().focus().toggleBlockquote().run(); }
          else if (e.key === "K" || e.key === "k") { e.preventDefault(); editor.chain().focus().toggleCodeBlock().run(); }
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleNewFile, handleNewWindow, handleOpenFile, handleSaveFile, handleSaveFileAs, editor, rawMode, handleUndo, handleRedo, handleCloseWindow, handleCloseAllWindows, zenMode, handleToggleZenMode, handleExitZenMode, handleToggleAiPanel, zoomIn, zoomOut, resetZoom]);

  // Handle macOS menu bar events (stabilized with refs to avoid re-subscribing)
  const menuHandlersRef = useRef({ handleNewFile, handleNewWindow, handleOpenFile, handleSaveFile, handleSaveFileAs, handleExportPdf, handleExportWord, handleExportPptx, handleToggleRawMode, handleCloseWindow, handleCloseAllWindows, handleCleanupImages, handleUndo, handleRedo, handleToggleZenMode });
  menuHandlersRef.current = { handleNewFile, handleNewWindow, handleOpenFile, handleSaveFile, handleSaveFileAs, handleExportPdf, handleExportWord, handleExportPptx, handleToggleRawMode, handleCloseWindow, handleCloseAllWindows, handleCleanupImages, handleUndo, handleRedo, handleToggleZenMode };

  useEffect(() => {
    let unlistenNew: UnlistenFn | undefined;
    let unlistenNewWindow: UnlistenFn | undefined;
    let unlistenOpen: UnlistenFn | undefined;
    let unlistenSave: UnlistenFn | undefined;
    let unlistenSaveAs: UnlistenFn | undefined;
    let unlistenExportPdf: UnlistenFn | undefined;
    let unlistenExportWord: UnlistenFn | undefined;
    let unlistenExportPptx: UnlistenFn | undefined;
    let unlistenCloseWindow: UnlistenFn | undefined;
    let unlistenQuit: UnlistenFn | undefined;
    let unlistenSidebar: UnlistenFn | undefined;
    let unlistenSource: UnlistenFn | undefined;
    let unlistenHermes: UnlistenFn | undefined;
    let unlistenAISettings: UnlistenFn | undefined;
    let unlistenShortcuts: UnlistenFn | undefined;
    let unlistenAbout: UnlistenFn | undefined;
    let unlistenPresent: UnlistenFn | undefined;
    let unlistenCleanupImages: UnlistenFn | undefined;
    let unlistenUndo: UnlistenFn | undefined;
    let unlistenRedo: UnlistenFn | undefined;

    const setup = async () => {
      const h = menuHandlersRef.current;

      // Use window-scoped listeners for per-window actions.
      // The Rust backend emits these via `emit_to(EventTarget::webview_window(label), ...)`
      // so only the focused window receives them. Using `getCurrentWebviewWindow().listen()`
      // provides defense in depth — even if the backend accidentally broadcasts,
      // only this window's listener fires.
      const win = getCurrentWebviewWindow();
      unlistenNew = await win.listen("menu-new", () => h.handleNewFile());
      unlistenNewWindow = await win.listen("menu-new-window", () => h.handleNewWindow());
      unlistenOpen = await win.listen("menu-open", () => h.handleOpenFile());
      unlistenSave = await win.listen("menu-save", () => h.handleSaveFile());
      unlistenSaveAs = await win.listen("menu-save-as", () => h.handleSaveFileAs());
      unlistenExportPdf = await win.listen("menu-export-pdf", () => h.handleExportPdf());
      unlistenExportWord = await win.listen("menu-export-word", () => h.handleExportWord());
      unlistenExportPptx = await win.listen("menu-export-pptx", () => h.handleExportPptx());
      unlistenCloseWindow = await win.listen("menu-close-window", () => h.handleCloseWindow());
      unlistenSidebar = await win.listen("menu-toggle-sidebar", () => setSidebarVisible((v) => !v));
      unlistenSource = await win.listen("menu-toggle-source", () => h.handleToggleRawMode());
      unlistenHermes = await win.listen("menu-hermes", () => handleOpenHermesInSidebar());
      unlistenAISettings = await win.listen("menu-ai-settings", () => setAiSettingsOpen(true));
      unlistenShortcuts = await win.listen("menu-shortcuts", () => setShortcutsHelpOpen(true));
      unlistenAbout = await win.listen("menu-about", () => setAboutOpen(true));
      unlistenPresent = await win.listen("menu-present", () => setPresentMode(true));
      unlistenCleanupImages = await win.listen("menu-cleanup-images", () => h.handleCleanupImages());
      unlistenUndo = await win.listen("menu-undo", () => h.handleUndo());
      unlistenRedo = await win.listen("menu-redo", () => h.handleRedo());

      // "quit" is the only event that should reach ALL windows — keep it global.
      unlistenQuit = await listen("menu-quit", () => h.handleCloseAllWindows());
    };

    setup();
    return () => {
      unlistenNew?.();
      unlistenNewWindow?.();
      unlistenOpen?.();
      unlistenSave?.();
      unlistenSaveAs?.();
      unlistenExportPdf?.();
      unlistenExportWord?.();
      unlistenExportPptx?.();
      unlistenCloseWindow?.();
      unlistenQuit?.();
      unlistenSidebar?.();
      unlistenSource?.();
      unlistenHermes?.();
      unlistenAISettings?.();
      unlistenShortcuts?.();
      unlistenAbout?.();
      unlistenPresent?.();
      unlistenCleanupImages?.();
      unlistenUndo?.();
      unlistenRedo?.();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          canToggleSource={isMarkdown}
          exporting={exporting}
          onOpenSettings={() => {
            setSettingsCategory("general");
            setAiSettingsOpen(true);
          }}
          onOpenShortcutsHelp={() => setShortcutsHelpOpen(true)}
          hermesConnected={hermes.connectionStatus === "connected"}
          onOpenHermes={handleOpenHermesInSidebar}
          onPresent={() => setPresentMode(true)}
          onToggleZenMode={handleToggleZenMode}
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
        style={
          zenMode
            ? ({
                "--zen-overlay-opacity": zenOverlayDim / 100,
                "--zen-paper-opacity": zenPaperOpacity / 100,
                "--zen-paper-blur":
                  zenPaperOpacity < 100
                    ? `${Math.round((100 - zenPaperOpacity) * 0.35 + 8)}px`
                    : "0px",
              } as React.CSSProperties)
            : undefined
        }
      >
        {zenMode && (
          <>
            <img
              key={currentZenScene.id}
              src={currentZenScene.imageSrc}
              alt={currentZenScene.name}
              className="zen-bg-image"
              loading="eager"
              decoding="sync"
            />
            <div className="zen-bg-overlay" />

            {/* Skyrim Top Compass HUD */}
            <SkyrimCompass
              documentTitle={fileState.name || "Untitled"}
              locationName={currentZenScene.name}
              realm={currentZenScene.realm}
              visible={showZenExit}
            />

            {/* Quick action buttons in top right */}
            <div className={`zen-top-actions ${showZenExit ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
              <button
                data-testid="zen-settings-toggle"
                onClick={() => setZenSettingsOpen((prev) => !prev)}
                className={`zen-ambient-btn ${zenSettingsOpen ? "active" : ""}`}
                title="Zen Mode Settings"
              >
                <Settings size={13} />
                <span>Settings</span>
              </button>
              <button
                data-testid="zen-mode-exit-btn"
                onClick={handleExitZenMode}
                className="zen-ambient-btn text-[#e2a878] hover:text-[#fff]"
                title="Exit Zen Mode (Esc)"
              >
                <X size={13} />
                <span>[ESC] Journal</span>
              </button>
            </div>

            {/* Skyrim Bottom HUD bar: Skills & Inventory aesthetic */}
            <div
              data-testid="skyrim-hud-bar"
              className={`zen-ambient-bar ${showZenExit && zenSettingsOpen ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-2 pointer-events-none"}`}
            >
              {/* Realm / Scene cycling selector */}
              <button
                data-testid="skyrim-scene-btn"
                onClick={handleCycleZenScene}
                className="zen-ambient-btn"
                title={`Realm: ${currentZenScene.name} (${currentZenScene.realm || "Skyrim"}). Click to cycle.`}
              >
                <Trees size={13} />
                <span>{currentZenScene.name}</span>
              </button>

              <div className="zen-ambient-divider" />

              {/* Music / Atmosphere toggle & cycling */}
              <button
                data-testid="skyrim-soundscape-toggle"
                onClick={toggleSkyrimAudio}
                className={`zen-ambient-btn ${skyrimAudioEnabled ? "active" : ""}`}
                title={`Music & Ambience: ${skyrimAudioEnabled ? "On" : "Off"}`}
              >
                <Waves size={13} />
                <span>Music: {skyrimAudioEnabled ? "On" : "Off"}</span>
              </button>

              {skyrimAudioEnabled && (
                <button
                  data-testid="skyrim-soundscape-cycle"
                  onClick={cycleSoundscape}
                  className="zen-ambient-btn capitalize"
                  title="Click to cycle track / atmosphere"
                >
                  <span>{soundscape.replace(/-/g, " ")}</span>
                </button>
              )}

              <div className="zen-ambient-divider" />

              {/* Typing sound toggle with quill featured */}
              <button
                data-testid="skyrim-typing-toggle"
                onClick={toggleTypingSound}
                className={`zen-ambient-btn ${typingSoundEnabled ? "active" : ""}`}
                title={`Typing Sound: ${typingSoundEnabled ? "On" : "Off"}`}
              >
                {typingSoundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                <span>Quill: {typingSoundEnabled ? "On" : "Off"}</span>
              </button>

              {typingSoundEnabled && (
                <button
                  data-testid="skyrim-typing-style"
                  onClick={() => {
                    const styles: TypingSoundStyle[] = [
                      "quill",
                      "typewriter",
                      "mechanical",
                      "soft",
                    ];
                    const next = styles[(styles.indexOf(typingSoundStyle) + 1) % styles.length];
                    setTypingSoundStyle(next);
                  }}
                  className="zen-ambient-btn capitalize"
                  title="Click to cycle typing style"
                >
                  <span>{typingSoundStyle}</span>
                </button>
              )}

              <div className="zen-ambient-divider" />

              {/* Adjust Darkness & Parchment Opacity */}
              <div className="relative">
                <button
                  onClick={() => setZenAdjustOpen((prev) => !prev)}
                  className={`zen-ambient-btn ${zenAdjustOpen ? "active" : ""}`}
                  title="Adjust background darkness & parchment"
                >
                  <SlidersHorizontal size={13} />
                  <span>Adjust</span>
                </button>

                {zenAdjustOpen && (
                  <div
                    className="zen-adjust-popover"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs tracking-wider uppercase">
                        <span className="font-semibold text-[#dfcfb0]">Darkness</span>
                        <span className="font-mono text-[#c2b294]">{zenOverlayDim}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={85}
                        step={5}
                        value={zenOverlayDim}
                        onChange={(e) => handleUpdateZenOverlayDim(Number(e.target.value))}
                        className="w-full h-1.5 bg-black/40 rounded-lg appearance-none cursor-pointer accent-[#dfcfb0]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs tracking-wider uppercase">
                        <span className="font-semibold text-[#dfcfb0]">Parchment Opacity</span>
                        <span className="font-mono text-[#c2b294]">{zenPaperOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={100}
                        step={5}
                        value={zenPaperOpacity}
                        onChange={(e) => handleUpdateZenPaperOpacity(Number(e.target.value))}
                        className="w-full h-1.5 bg-black/40 rounded-lg appearance-none cursor-pointer accent-[#dfcfb0]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs tracking-wider uppercase">
                        <span className="font-semibold text-[#dfcfb0]">Volume</span>
                        <span className="font-mono text-[#c2b294]">{Math.round(skyrimAudioVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(skyrimAudioVolume * 100)}
                        onChange={(e) => updateSkyrimAudioVolume(Number(e.target.value) / 100)}
                        className="w-full h-1.5 bg-black/40 rounded-lg appearance-none cursor-pointer accent-[#dfcfb0]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="zen-ambient-divider" />

              {/* Skyrim styled exit button */}
              <button
                onClick={handleExitZenMode}
                className="zen-ambient-btn text-[#e2a878] hover:text-[#fff]"
                title="Exit Zen Mode (Esc)"
              >
                <span>[ESC]</span>
              </button>
            </div>
          </>
        )}
        {leftPanel.mounted && (
          <div
            data-testid="left-sidebar-shell"
            data-phase={leftPanel.phase}
            className="dia-panel-shell dia-panel-shell-left relative z-20"
          >
            <aside
              aria-hidden={!leftSidebarOpen || undefined}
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
                workspace={sidebarWorkspaceProps}
              />
            </aside>
          </div>
        )}
        <main className={zenMode ? "editor-container w-full" : "flex-1 flex overflow-hidden min-w-0 mx-2.5 mb-2 rounded-[16px] editor-sheet relative"}>
          {zenMode && (
            <>
              <SkyrimFiligreeCorner position="top-left" />
              <SkyrimFiligreeCorner position="top-right" />
              <SkyrimFiligreeCorner position="bottom-left" />
              <SkyrimFiligreeCorner position="bottom-right" />
            </>
          )}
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
                onOpenHermes={handleOpenHermesInSidebar}
                initialAnchor={modeAnchor}
                zoom={zoom}
                activeGrammarSuggestion={
                  grammarPanelOpen ? null : grammarAssist.activeSuggestion
                }
                grammarActiveIndex={grammarAssist.activeIndex}
                grammarTotalCount={grammarAssist.suggestionCount}
                onApplyGrammarFix={grammarAssist.applyActive}
                onApplyAllGrammarFixes={grammarAssist.applyAll}
                onDismissGrammarFix={grammarAssist.dismissActive}
              />
            )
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
              />
            </Suspense>
          )}
        </main>
        {rightPanel.mounted && (
          <div
            data-testid="right-sidebar-shell"
            data-phase={rightPanel.phase}
            className="dia-panel-shell dia-panel-shell-right"
          >
            <aside
              data-testid={rightPanelOpen ? "ai-chat-sidebar-container" : undefined}
              aria-hidden={!rightPanelOpen || undefined}
              className="w-80 lg:w-96 mr-2.5 mb-2 rounded-[16px] liquid-glass-panel border-l animate-chat-panel-in flex flex-col shrink-0 overflow-hidden"
            >
              <AIChatSidebar
                backend={aiBackend}
                onSelectBackend={(b) => {
                  setAiBackend(b);
                  localStorage.setItem("capyedit_ai_panel_backend", b);
                }}
                ollamaModel={ollama.settings.model}
                ollamaModels={ollama.models}
                onSelectOllamaModel={ollama.selectModel}
                ollamaStatus={ollama.connectionStatus}
                ollamaError={ollama.connectionError}
                webSearchEnabled={ollama.settings.webSearchEnabled}
                onToggleWebSearch={ollama.toggleWebSearch}
                onOllamaGenerate={ollama.generate}
                hermesModel={hermes.settings.model}
                hermesModels={hermes.models}
                onSelectHermesModel={hermes.selectModel}
                hermesStatus={hermes.connectionStatus}
                hermesError={hermes.connectionError}
                onHermesGenerate={hermes.generate}
                isGenerating={ollama.isGenerating || hermes.isGenerating}
                onCancel={() => {
                  ollama.cancel();
                  hermes.cancel();
                }}
                selectedText={selectedText}
                documentContent={fileState.content}
                onInsertAtCursor={handleInsertAtCursor}
                onReplaceSelection={handleReplaceSelection}
                onOpenSettings={() => {
                  setSettingsCategory(aiBackend === "hermes" ? "hermes" : "ollama");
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
            className="dia-panel-shell dia-panel-shell-right"
          >
            <aside
              data-testid={
                grammarPanelOpen ? "grammar-review-sidebar-container" : undefined
              }
              aria-hidden={!grammarPanelOpen || undefined}
              className="w-80 lg:w-96 mr-2.5 mb-2 rounded-[16px] liquid-glass-panel border-l animate-chat-panel-in flex flex-col shrink-0 overflow-hidden"
            >
              <GrammarReviewPanel
                suggestions={grammarAssist.suggestions}
                activeSuggestionId={grammarAssist.activeSuggestion?.id ?? null}
                isChecking={grammarAssist.isChecking}
                hasChecked={grammarAssist.hasChecked}
                progress={grammarAssist.progress}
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
      </div>
      {!zenMode && showStatusBar && (
        <StatusBar
          content={fileState.content}
          isMarkdown={isMarkdown}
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
          onApplyAllGrammarFixes={grammarAssist.applyAll}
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
      {/* AI Edit Toolbar — floating on selection (markdown files only) */}
      {isMarkdown && !rawMode && (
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
          webSearchEnabled={ollama.settings.webSearchEnabled}
          onToggleWebSearch={ollama.toggleWebSearch}
          onWebSearch={ollama.searchWeb}
          onGenerate={ollama.generate}
          onReplaceSelection={handleReplaceSelection}
          onInsertAtCursor={handleInsertAtCursor}
          onCancel={ollama.cancel}
          onClose={() => setAiExpanded(false)}
          onOpenSidebar={handleToggleAiPanel}
          isZenMode={zenMode}
        />
      )}

      {/* AI Settings Panel */}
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
        apiKey={ollama.settings.apiKey}
        webSearchProvider={ollama.settings.webSearchProvider}
        onUpdateApiKey={ollama.updateApiKey}
        onSetWebSearchProvider={ollama.setWebSearchProvider}
        autocompleteEnabled={inlineAutocomplete.settings.enabled}
        autocompleteModel={inlineAutocomplete.settings.model}
        autocompleteMode={inlineAutocomplete.settings.writingMode}
        autocompleteDelayMs={inlineAutocomplete.settings.delayMs}
        onToggleAutocomplete={inlineAutocomplete.toggleEnabled}
        onSelectAutocompleteModel={inlineAutocomplete.setModel}
        onSelectAutocompleteMode={inlineAutocomplete.setWritingMode}
        onChangeAutocompleteDelayMs={inlineAutocomplete.setDelayMs}
        hermesUrl={hermes.settings.apiUrl}
        hermesModels={hermes.models}
        hermesSelectedModel={hermes.settings.model}
        hermesConnectionStatus={hermes.connectionStatus}
        hermesConnectionError={hermes.connectionError}
        hermesCliPath={hermes.settings.cliPath}
        hermesApiKey={hermes.settings.apiKey}
        hermesMode={hermes.settings.mode}
        onHermesUpdateUrl={hermes.updateUrl}
        onHermesSelectModel={hermes.selectModel}
        onHermesUpdateCliPath={hermes.updateCliPath}
        onHermesUpdateApiKey={hermes.updateApiKey}
        onHermesConnect={hermes.connect}
        onHermesUpdateMode={hermes.updateMode}
        onHermesDetectPath={hermes.detectCliPath}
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
        zenSceneId={zenSceneId}
        onSelectZenScene={handleSelectZenScene}
        ambientSoundEnabled={ambientEnabled}
        onToggleAmbientSound={toggleAmbient}
        ambientPreset={ambientPreset}
        onSelectAmbientPreset={updateAmbientPreset}
        typingSoundEnabled={typingSoundEnabled}
        onToggleTypingSound={toggleTypingSound}
        typingSoundStyle={typingSoundStyle}
        onUpdateTypingSoundStyle={setTypingSoundStyle}
        zenOverlayDim={zenOverlayDim}
        onUpdateZenOverlayDim={handleUpdateZenOverlayDim}
        zenPaperOpacity={zenPaperOpacity}
        onUpdateZenPaperOpacity={handleUpdateZenPaperOpacity}
      />

      {/* Keyboard Shortcuts Help */}
      <ShortcutsHelp
        open={shortcutsHelpOpen}
        onClose={() => setShortcutsHelpOpen(false)}
      />

      {/* About dialog */}
      <AboutDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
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
        <PresentMode
          content={fileState.content}
          theme={theme}
          onExit={() => setPresentMode(false)}
          fileDir={fileDir}
        />
      </AnimatedPresence>
    </div>
  );
}

export default App;
