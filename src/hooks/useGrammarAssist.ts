import { useState, useEffect, useCallback, useRef } from "react";
import type { Editor } from "@tiptap/react";
import {
  applyAllGrammarSuggestions,
  applyGrammarSuggestion,
  clearGrammarSuggestions,
  dismissGrammarSuggestion,
  getActiveGrammarSuggestion,
  getGrammarState,
  mergeGrammarSuggestions,
  setActiveGrammarId,
} from "../extensions/GrammarAssist";
import {
  extractDocumentSentences,
  fetchGrammarFixes,
  makeIgnoreKey,
  MAX_GRAMMAR_CACHE,
  resolveGrammarEdits,
  type GrammarEdit,
  type GrammarSuggestion,
  type ReviewCategory,
} from "../lib/grammarAssist";
import type { WritingMode } from "../lib/writingAutocomplete";

export interface UseGrammarAssistOptions {
  editor: Editor | null;
  active: boolean;
  docSessionId: number;
  ollamaUrl: string;
  model: string;
  ollamaConnected: boolean;
  writingMode?: WritingMode;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  onNotify?: (message: string, kind: "info" | "error") => void;
}

/**
 * Pure on-demand Grammar & Style reviewer. Never runs automatically while
 * typing so the user's writing flow is never interrupted.
 */
export function useGrammarAssist({
  editor,
  active,
  docSessionId,
  ollamaUrl,
  model,
  ollamaConnected,
  writingMode = "auto",
  scrollRef,
  onNotify,
}: UseGrammarAssistOptions) {
  const [isChecking, setIsChecking] = useState(false);
  const [hasChecked, setHasChecked] = useState(false);
  const [progress, setProgress] = useState<{ checked: number; total: number }>({
    checked: 0,
    total: 0,
  });
  const [activeSuggestion, setActiveSuggestion] =
    useState<GrammarSuggestion | null>(null);
  const [suggestions, setSuggestions] = useState<GrammarSuggestion[]>([]);

  const activeRef = useRef(active);
  activeRef.current = active;
  const ollamaUrlRef = useRef(ollamaUrl);
  ollamaUrlRef.current = ollamaUrl;
  const modelRef = useRef(model);
  modelRef.current = model;
  const ollamaConnectedRef = useRef(ollamaConnected);
  ollamaConnectedRef.current = ollamaConnected;
  const writingModeRef = useRef(writingMode);
  writingModeRef.current = writingMode;
  const scrollRefLatest = useRef(scrollRef);
  scrollRefLatest.current = scrollRef;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const editorRef = useRef(editor);
  editorRef.current = editor;

  const cacheRef = useRef<Map<string, GrammarEdit[]>>(new Map());
  const ignoredRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const syncFromEditor = useCallback((ed: Editor | null) => {
    if (!ed || ed.isDestroyed) {
      setSuggestions([]);
      setActiveSuggestion(null);
      return;
    }
    const state = getGrammarState(ed.state);
    setSuggestions(state.suggestions);
    setActiveSuggestion(getActiveGrammarSuggestion(ed.state));
  }, []);

  const abortAndReset = useCallback((clearDecorations: boolean) => {
    requestIdRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsChecking(false);
    setProgress({ checked: 0, total: 0 });

    const ed = editorRef.current;
    if (clearDecorations && ed && !ed.isDestroyed) {
      clearGrammarSuggestions(ed.view);
      setSuggestions([]);
      setActiveSuggestion(null);
      setHasChecked(false);
    }
  }, []);

  const checkGrammar = useCallback(async () => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed || !activeRef.current) return;
    if (ed.view.composing) return;

    const currentModel = modelRef.current;
    const currentMode = writingModeRef.current;
    if (!ollamaConnectedRef.current || !currentModel) {
      onNotifyRef.current?.(
        "Connect Ollama in Settings to review grammar and style.",
        "info",
      );
      return;
    }

    const sel = ed.state.selection;
    const selectionRange = !sel.empty
      ? { from: sel.from, to: sel.to }
      : null;
    const sentences = extractDocumentSentences(ed.state.doc, selectionRange);

    if (sentences.length === 0) {
      onNotifyRef.current?.(
        "Write at least a sentence before running Grammar & Style.",
        "info",
      );
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const myRequestId = ++requestIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsChecking(true);
    setHasChecked(false);
    setProgress({ checked: 0, total: sentences.length });
    clearGrammarSuggestions(ed.view);

    let activatedAny = false;

    try {
      for (let i = 0; i < sentences.length; i += 1) {
        const block = sentences[i];
        if (
          requestIdRef.current !== myRequestId ||
          ed.isDestroyed ||
          controller.signal.aborted
        ) {
          return;
        }

        const cacheKey = `${currentModel}::${currentMode}::${block.sentence.trim()}`;
        let edits = cacheRef.current.get(cacheKey);
        if (!edits) {
          edits = await fetchGrammarFixes({
            url: ollamaUrlRef.current,
            model: currentModel,
            sentence: block.sentence,
            writingMode: currentMode,
            signal: controller.signal,
          });

          if (
            requestIdRef.current !== myRequestId ||
            ed.isDestroyed ||
            controller.signal.aborted
          ) {
            return;
          }

          if (cacheRef.current.size >= MAX_GRAMMAR_CACHE) {
            const oldestKey = cacheRef.current.keys().next().value;
            if (oldestKey !== undefined) {
              cacheRef.current.delete(oldestKey);
            }
          }
          cacheRef.current.set(cacheKey, edits);
        }

        setProgress({ checked: i + 1, total: sentences.length });

        if (
          block.to > ed.state.doc.content.size ||
          ed.state.doc.textBetween(block.from, block.to, "\n") !==
            block.sentence
        ) {
          continue;
        }

        const resolved = resolveGrammarEdits(block, edits, ignoredRef.current);
        if (resolved.length > 0) {
          mergeGrammarSuggestions(
            ed.view,
            block.from,
            block.to,
            resolved,
            !activatedAny,
          );
          activatedAny = true;
        }
      }

      if (requestIdRef.current === myRequestId && !controller.signal.aborted) {
        setHasChecked(true);
      }
    } catch {
      if (
        requestIdRef.current === myRequestId &&
        !controller.signal.aborted
      ) {
        onNotifyRef.current?.(
          "Grammar & style review failed. Make sure Ollama is running.",
          "error",
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (requestIdRef.current === myRequestId) {
        setIsChecking(false);
      }
    }
  }, []);

  const cancelCheck = useCallback(() => {
    abortAndReset(false);
  }, [abortAndReset]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) {
      setSuggestions([]);
      setActiveSuggestion(null);
      return;
    }

    syncFromEditor(editor);

    const handleTransaction = () => {
      syncFromEditor(editor);
    };

    editor.on("transaction", handleTransaction);
    return () => {
      editor.off("transaction", handleTransaction);
    };
  }, [editor, syncFromEditor]);

  useEffect(() => {
    if (!active) {
      abortAndReset(true);
    }
  }, [active, abortAndReset]);

  useEffect(() => {
    cacheRef.current.clear();
    ignoredRef.current.clear();
    abortAndReset(true);
    return () => {
      abortAndReset(true);
    };
  }, [docSessionId, abortAndReset]);

  const selectSuggestion = useCallback((id: string) => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    const target = getGrammarState(ed.state).suggestions.find((s) => s.id === id);
    if (!target) return;

    setActiveGrammarId(ed.view, id);
    const container = scrollRefLatest.current?.current;
    if (container) {
      try {
        const coords = ed.view.coordsAtPos(target.from);
        const containerTop = container.getBoundingClientRect().top;
        container.scrollTop += coords.top - containerTop - 64;
      } catch {
        // Ignore in headless/non-layout environments
      }
    }
  }, []);

  const applyActive = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    applyGrammarSuggestion(ed.view);
  }, []);

  const applyById = useCallback((id: string) => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    applyGrammarSuggestion(ed.view, id);
  }, []);

  const applyAll = useCallback((category: ReviewCategory | "all" = "all") => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return 0;
    if (category === "all") {
      return applyAllGrammarSuggestions(ed.view);
    }
    const matchingIds = new Set(
      getGrammarState(ed.state)
        .suggestions.filter((s) => s.category === category)
        .map((s) => s.id),
    );
    return applyAllGrammarSuggestions(ed.view, matchingIds);
  }, []);

  const clearAll = useCallback(() => {
    abortAndReset(true);
  }, [abortAndReset]);

  const onPluginDismiss = useCallback((s: GrammarSuggestion) => {
    ignoredRef.current.add(makeIgnoreKey(s.original, s.replacement));
  }, []);

  const dismissActive = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    const dismissed = dismissGrammarSuggestion(ed.view);
    if (dismissed) {
      ignoredRef.current.add(
        makeIgnoreKey(dismissed.original, dismissed.replacement),
      );
    }
  }, []);

  const dismissById = useCallback((id: string) => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    const dismissed = dismissGrammarSuggestion(ed.view, id);
    if (dismissed) {
      ignoredRef.current.add(
        makeIgnoreKey(dismissed.original, dismissed.replacement),
      );
    }
  }, []);

  const activeIndex = activeSuggestion
    ? suggestions.findIndex((s) => s.id === activeSuggestion.id)
    : -1;

  return {
    isChecking,
    hasChecked,
    progress,
    suggestions,
    activeSuggestion,
    suggestionCount: suggestions.length,
    activeIndex: activeIndex >= 0 ? activeIndex : 0,
    checkGrammar,
    cancelCheck,
    selectSuggestion,
    applyActive,
    applyById,
    applyAll,
    dismissActive,
    dismissById,
    clearAll,
    onPluginDismiss,
  };
}
