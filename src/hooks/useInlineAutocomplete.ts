import { useState, useEffect, useCallback, useRef } from "react";
import type { Editor } from "@tiptap/react";
import {
  canAutoTriggerAt,
  clearGhostSuggestion,
  getGhostState,
  setGhostLoading,
  setGhostSuggestion,
} from "../extensions/InlineAutocomplete";
import { isLatexNonProseAtPos } from "../lib/latex";
import {
  extractCompletionContext,
  fetchInlineCompletion,
  type WritingMode,
} from "../lib/writingAutocomplete";

export const INLINE_AUTOCOMPLETE_SETTINGS_KEY =
  "capyedit-inline-autocomplete-settings";

export const MIN_AUTOCOMPLETE_DELAY_MS = 300;
export const MAX_AUTOCOMPLETE_DELAY_MS = 5000;
export const DEFAULT_AUTOCOMPLETE_DELAY_MS = 600;

export interface InlineAutocompleteSettings {
  enabled: boolean;
  model: string;
  writingMode: WritingMode;
  delayMs: number;
}

const VALID_WRITING_MODES: ReadonlySet<string> = new Set([
  "auto",
  "academic",
  "concise",
  "creative",
]);

function clampDelay(val: unknown): number {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num)) return DEFAULT_AUTOCOMPLETE_DELAY_MS;
  return Math.max(
    MIN_AUTOCOMPLETE_DELAY_MS,
    Math.min(MAX_AUTOCOMPLETE_DELAY_MS, Math.round(num)),
  );
}

function loadSettings(): InlineAutocompleteSettings {
  const defaults: InlineAutocompleteSettings = {
    enabled: false,
    model: "",
    writingMode: "auto",
    delayMs: DEFAULT_AUTOCOMPLETE_DELAY_MS,
  };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(INLINE_AUTOCOMPLETE_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : defaults.enabled,
      model: typeof parsed.model === "string" ? parsed.model : defaults.model,
      writingMode: VALID_WRITING_MODES.has(parsed.writingMode)
        ? (parsed.writingMode as WritingMode)
        : defaults.writingMode,
      delayMs: clampDelay(parsed.delayMs),
    };
  } catch {
    return defaults;
  }
}

function saveSettings(settings: InlineAutocompleteSettings): void {
  try {
    localStorage.setItem(
      INLINE_AUTOCOMPLETE_SETTINGS_KEY,
      JSON.stringify(settings),
    );
  } catch {
    // Ignore storage quota / privacy-mode failures
  }
}

export interface UseInlineAutocompleteOptions {
  editor: Editor | null;
  active: boolean;
  docSessionId: number;
  ollamaUrl: string;
  ollamaDefaultModel: string;
  ollamaConnected: boolean;
  isLatex?: boolean;
  isSlashMenuOpen?: () => boolean;
  onNotify?: (message: string, kind: "info" | "error") => void;
}

export function useInlineAutocomplete({
  editor,
  active,
  docSessionId,
  ollamaUrl,
  ollamaDefaultModel,
  ollamaConnected,
  isLatex = false,
  isSlashMenuOpen,
  onNotify,
}: UseInlineAutocompleteOptions) {
  const [settings, setSettings] = useState<InlineAutocompleteSettings>(loadSettings);
  const [isGenerating, setIsGenerating] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeRef = useRef(active);
  activeRef.current = active;
  const isLatexRef = useRef(isLatex);
  isLatexRef.current = isLatex;
  const ollamaUrlRef = useRef(ollamaUrl);
  ollamaUrlRef.current = ollamaUrl;
  const ollamaDefaultModelRef = useRef(ollamaDefaultModel);
  ollamaDefaultModelRef.current = ollamaDefaultModel;
  const ollamaConnectedRef = useRef(ollamaConnected);
  ollamaConnectedRef.current = ollamaConnected;
  const isSlashMenuOpenRef = useRef(isSlashMenuOpen);
  isSlashMenuOpenRef.current = isSlashMenuOpen;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const editorRef = useRef(editor);
  editorRef.current = editor;

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const effectiveModel = settings.model || ollamaDefaultModel;

  const setEnabled = useCallback((enabled: boolean) => {
    setSettings((prev) => ({ ...prev, enabled: Boolean(enabled) }));
  }, []);

  const toggleEnabled = useCallback(() => {
    setSettings((prev) => ({ ...prev, enabled: !prev.enabled }));
  }, []);

  const setModel = useCallback((model: string) => {
    setSettings((prev) => ({ ...prev, model }));
  }, []);

  const setWritingMode = useCallback((writingMode: WritingMode) => {
    setSettings((prev) => ({ ...prev, writingMode }));
  }, []);

  const setDelayMs = useCallback((delayMs: number) => {
    setSettings((prev) => ({ ...prev, delayMs: clampDelay(delayMs) }));
  }, []);

  const abortInFlight = useCallback((clearPlugin: boolean) => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    requestIdRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);

    const ed = editorRef.current;
    if (clearPlugin && ed && !ed.isDestroyed) {
      clearGhostSuggestion(ed.view);
    }
  }, []);

  const triggerCompletion = useCallback(
    async (manual: boolean) => {
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed || !activeRef.current) return;
      if (ed.view.composing) return;
      if (isSlashMenuOpenRef.current?.()) return;

      const curSettings = settingsRef.current;
      if (!manual && !curSettings.enabled) return;

      const modelToUse = curSettings.model || ollamaDefaultModelRef.current;
      if (!ollamaConnectedRef.current || !modelToUse) {
        if (manual) {
          onNotifyRef.current?.(
            "Connect Ollama in Settings to use Inline Writing Assist.",
            "info",
          );
        }
        return;
      }

      if (!canAutoTriggerAt(ed.state, manual)) return;

      // Cancel any previous timer or in-flight request before starting a new one
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const myRequestId = ++requestIdRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const triggerPos = ed.state.selection.from;
      if (isLatexRef.current && !manual && isLatexNonProseAtPos(ed.state.doc, triggerPos)) {
        return;
      }
      const context = extractCompletionContext(
        ed.state.doc,
        triggerPos,
        isLatexRef.current,
      );

      setGhostLoading(ed.view, triggerPos);
      setIsGenerating(true);

      try {
        const finalText = await fetchInlineCompletion({
          url: ollamaUrlRef.current,
          model: modelToUse,
          context,
          writingMode: curSettings.writingMode,
          isLatex: isLatexRef.current,
          signal: controller.signal,
          onUpdate: (partialText) => {
            if (requestIdRef.current !== myRequestId) return;
            if (ed.isDestroyed || ed.view.composing) return;
            const sel = ed.state.selection;
            if (!sel.empty || sel.from !== triggerPos) return;
            if (partialText) {
              setGhostSuggestion(ed.view, partialText, triggerPos);
            }
          },
        });

        if (requestIdRef.current !== myRequestId) return;
        if (!ed.isDestroyed) {
          const sel = ed.state.selection;
          if (finalText && sel.empty && sel.from === triggerPos) {
            setGhostSuggestion(ed.view, finalText, triggerPos);
          } else {
            clearGhostSuggestion(ed.view);
          }
        }
      } catch {
        // Silently ignore auto/background failures so typing is never interrupted
        if (requestIdRef.current === myRequestId && !ed.isDestroyed) {
          clearGhostSuggestion(ed.view);
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (requestIdRef.current === myRequestId) {
          setIsGenerating(false);
        }
      }
    },
    [],
  );

  const triggerManual = useCallback(() => {
    void triggerCompletion(true);
  }, [triggerCompletion]);

  const abort = useCallback(() => {
    abortInFlight(false);
  }, [abortInFlight]);

  // Subscribe to editor lifecycle events only when Inline Writing Assist is active & enabled
  useEffect(() => {
    if (!editor || editor.isDestroyed || !active || !settings.enabled) return;

    const handleUpdate = ({
      transaction,
    }: {
      transaction: { docChanged: boolean };
    }) => {
      if (!transaction.docChanged) return;

      // If type-ahead matched and kept a remaining ghost suggestion, leave it active
      if (getGhostState(editor.state).status === "showing") {
        return;
      }

      abortInFlight(false);

      const curSettings = settingsRef.current;
      const modelToUse = curSettings.model || ollamaDefaultModelRef.current;
      if (
        !curSettings.enabled ||
        !activeRef.current ||
        !ollamaConnectedRef.current ||
        !modelToUse
      ) {
        return;
      }

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void triggerCompletion(false);
      }, curSettings.delayMs);
    };

    const handleSelectionUpdate = () => {
      const ghost = getGhostState(editor.state);
      if (ghost.status === "idle" && (abortControllerRef.current || debounceTimerRef.current !== null)) {
        abortInFlight(false);
      }
    };

    const handleBlur = () => {
      abortInFlight(true);
    };

    editor.on("update", handleUpdate);
    editor.on("selectionUpdate", handleSelectionUpdate);
    editor.on("blur", handleBlur);

    return () => {
      editor.off("update", handleUpdate);
      editor.off("selectionUpdate", handleSelectionUpdate);
      editor.off("blur", handleBlur);
    };
  }, [editor, active, settings.enabled, abortInFlight, triggerCompletion]);

  // Abort & clear on doc session switch, deactivation, disable, or unmount
  useEffect(() => {
    if (!active || !settings.enabled) {
      abortInFlight(true);
    }
  }, [active, settings.enabled, abortInFlight]);

  useEffect(() => {
    abortInFlight(true);
    return () => {
      abortInFlight(true);
    };
  }, [docSessionId, abortInFlight]);

  return {
    settings,
    effectiveModel,
    isGenerating,
    setEnabled,
    toggleEnabled,
    setModel,
    setWritingMode,
    setDelayMs,
    triggerManual,
    abort,
  };
}
