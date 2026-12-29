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
  navigateGrammarSuggestion,
  replaceGrammarSuggestions,
  setActiveGrammarId,
  setGrammarDisplayMode,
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
  type ReviewDisplayMode,
} from "../lib/grammarAssist";
import {
  chunkParagraphs,
  fetchAiRefinement,
  REFINE_PRESETS,
  type RefinePresetId,
} from "../lib/aiRefine";
import {
  extractLatexParagraphBlocks,
  extractLatexSentences,
} from "../lib/latex";
import {
  computeRevisionsFromParagraphs,
  computeRevisionsFromSelectionRewrite,
  extractTrackableParagraphs,
} from "../lib/revisionDiff";
import type { WritingMode } from "../lib/writingAutocomplete";

export interface RefineRequest {
  preset?: RefinePresetId;
  instruction?: string;
}

export interface UseGrammarAssistOptions {
  editor: Editor | null;
  active: boolean;
  docSessionId: number;
  ollamaUrl: string;
  model: string;
  ollamaConnected: boolean;
  writingMode?: WritingMode;
  isLatex?: boolean;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  onNotify?: (message: string, kind: "info" | "error") => void;
}

/**
 * Unified on-demand Grammar, Style & Broad AI Refinement (Track Changes) hook.
 * Never runs automatically while typing so the user's writing flow is never interrupted.
 */
export function useGrammarAssist({
  editor,
  active,
  docSessionId,
  ollamaUrl,
  model,
  ollamaConnected,
  writingMode = "auto",
  isLatex = false,
  scrollRef,
  onNotify,
}: UseGrammarAssistOptions) {
  const [isChecking, setIsChecking] = useState(false);
  const [hasChecked, setHasChecked] = useState(false);
  const [reviewTaskLabel, setReviewTaskLabel] = useState("Checking sentence");
  const [displayMode, setDisplayModeState] = useState<ReviewDisplayMode>("track");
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
  const isLatexRef = useRef(isLatex);
  isLatexRef.current = isLatex;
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
    setDisplayModeState(state.displayMode);
  }, []);

  const scrollToPos = useCallback((ed: Editor, pos: number) => {
    const container = scrollRefLatest.current?.current;
    if (!container) return;
    try {
      const coords = ed.view.coordsAtPos(pos);
      const containerTop = container.getBoundingClientRect().top;
      container.scrollTop += coords.top - containerTop - 64;
    } catch {
      // Ignore in headless/non-layout environments
    }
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
    const usingLatex = isLatexRef.current;
    const sentences = usingLatex
      ? extractLatexSentences(ed.state.doc, selectionRange)
      : extractDocumentSentences(ed.state.doc, selectionRange);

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

    setReviewTaskLabel("Checking sentence");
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

        const cacheKey = `${usingLatex ? "tex" : "md"}::${currentModel}::${currentMode}::${block.sentence.trim()}`;
        let edits = cacheRef.current.get(cacheKey);
        if (!edits) {
          edits = await fetchGrammarFixes({
            url: ollamaUrlRef.current,
            model: currentModel,
            sentence: block.sentence,
            writingMode: currentMode,
            isLatex: usingLatex,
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

        const resolved = resolveGrammarEdits(
          block,
          edits,
          ignoredRef.current,
          usingLatex,
        );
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

  const refineDocument = useCallback(async ({ preset, instruction }: RefineRequest) => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed || !activeRef.current) return;
    if (ed.view.composing) return;

    const currentModel = modelRef.current;
    const currentMode = writingModeRef.current;
    if (!ollamaConnectedRef.current || !currentModel) {
      onNotifyRef.current?.(
        "Connect Ollama in Settings to run AI Refine.",
        "info",
      );
      return;
    }

    const presetObj = preset
      ? REFINE_PRESETS.find((p) => p.id === preset)
      : undefined;
    const effectiveInstruction = (
      instruction?.trim() ||
      presetObj?.instruction ||
      REFINE_PRESETS[0].instruction
    );
    const presetLabel = presetObj?.label ?? "Refine";
    const allowReorder = Boolean(
      presetObj?.allowReorder ||
        /reorder|rearrange|move paragraph|สลับ|จัดเรียง|เรียงลำดับ/i.test(
          effectiveInstruction,
        ),
    );

    const sel = ed.state.selection;
    const selectionRange = !sel.empty ? { from: sel.from, to: sel.to } : null;
    const usingLatex = isLatexRef.current;
    const paragraphs = usingLatex
      ? extractLatexParagraphBlocks(ed.state.doc, selectionRange)
      : extractTrackableParagraphs(ed.state.doc, selectionRange);

    if (paragraphs.length === 0) {
      onNotifyRef.current?.(
        "Write at least a paragraph before running AI Refine.",
        "info",
      );
      return;
    }

    const chunks = chunkParagraphs(paragraphs);
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const myRequestId = ++requestIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setReviewTaskLabel("Refining section");
    setIsChecking(true);
    setHasChecked(false);
    setProgress({ checked: 0, total: chunks.length });
    clearGrammarSuggestions(ed.view);

    let activatedAny = false;
    let totalFound = 0;

    try {
      for (let i = 0; i < chunks.length; i += 1) {
        const chunk = chunks[i];
        if (
          requestIdRef.current !== myRequestId ||
          ed.isDestroyed ||
          controller.signal.aborted
        ) {
          return;
        }

        const revisedRaw = await fetchAiRefinement({
          url: ollamaUrlRef.current,
          model: currentModel,
          paragraphs: chunk,
          instruction: effectiveInstruction,
          writingMode: currentMode,
          allowReorder,
          isLatex: usingLatex,
          signal: controller.signal,
        });

        if (
          requestIdRef.current !== myRequestId ||
          ed.isDestroyed ||
          controller.signal.aborted
        ) {
          return;
        }

        setProgress({ checked: i + 1, total: chunks.length });

        const rangeFrom = chunk[0].nodeFrom;
        const rangeTo = chunk[chunk.length - 1].nodeTo;
        if (rangeTo > ed.state.doc.content.size) continue;

        const revisions = computeRevisionsFromParagraphs(chunk, revisedRaw, {
          category: "style",
          presetLabel,
          detectReorder: allowReorder,
          isLatex: usingLatex,
          allowBlankLineSeparators: usingLatex,
          doc: ed.state.doc,
        });

        if (revisions.length > 0) {
          mergeGrammarSuggestions(
            ed.view,
            rangeFrom,
            rangeTo,
            revisions,
            !activatedAny,
            "track",
          );
          activatedAny = true;
          totalFound += revisions.length;
        }
      }

      if (requestIdRef.current === myRequestId && !controller.signal.aborted) {
        setHasChecked(true);
        if (totalFound === 0) {
          onNotifyRef.current?.("No changes suggested.", "info");
        }
      }
    } catch {
      if (
        requestIdRef.current === myRequestId &&
        !controller.signal.aborted
      ) {
        onNotifyRef.current?.(
          "AI Refine failed. Make sure Ollama is running.",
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

  const reviewExternalRewrite = useCallback(
    (rewrittenText: string, label = "AI Edit"): number => {
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed || !activeRef.current) return 0;

      const sel = ed.state.selection;
      const selectionRange = !sel.empty ? { from: sel.from, to: sel.to } : null;
      const usingLatex = isLatexRef.current;
      let revisions: GrammarSuggestion[];

      if (usingLatex && selectionRange) {
        const $from = ed.state.doc.resolve(selectionRange.from);
        const $to = ed.state.doc.resolve(selectionRange.to);
        if ($from.sameParent($to)) {
          revisions = computeRevisionsFromSelectionRewrite(
            ed.state.doc,
            selectionRange,
            rewrittenText,
            { category: "style", presetLabel: label, isLatex: true },
          );
        } else {
          const blocks = extractLatexParagraphBlocks(ed.state.doc, selectionRange);
          revisions = computeRevisionsFromParagraphs(blocks, rewrittenText, {
            category: "style",
            presetLabel: label,
            isLatex: true,
            allowBlankLineSeparators: true,
            doc: ed.state.doc,
          });
        }
      } else if (usingLatex) {
        const blocks = extractLatexParagraphBlocks(ed.state.doc, null);
        revisions = computeRevisionsFromParagraphs(blocks, rewrittenText, {
          category: "style",
          presetLabel: label,
          isLatex: true,
          allowBlankLineSeparators: true,
          doc: ed.state.doc,
        });
      } else {
        revisions = computeRevisionsFromSelectionRewrite(
          ed.state.doc,
          selectionRange,
          rewrittenText,
          { category: "style", presetLabel: label },
        );
      }

      if (revisions.length === 0) {
        onNotifyRef.current?.("No changes suggested.", "info");
        return 0;
      }

      replaceGrammarSuggestions(ed.view, revisions, "track", true);
      setHasChecked(true);
      setIsChecking(false);
      return revisions.length;
    },
    [],
  );

  const setDisplayMode = useCallback((mode: ReviewDisplayMode) => {
    setDisplayModeState(mode);
    const ed = editorRef.current;
    if (ed && !ed.isDestroyed) {
      setGrammarDisplayMode(ed.view, mode);
    }
  }, []);

  const navigateSuggestion = useCallback(
    (direction: "next" | "prev") => {
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed) return;
      const target = navigateGrammarSuggestion(ed.view, direction);
      if (target) {
        scrollToPos(ed, target.from);
      }
    },
    [scrollToPos],
  );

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

  const selectSuggestion = useCallback(
    (id: string) => {
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed) return;
      const target = getGrammarState(ed.state).suggestions.find(
        (s) => s.id === id,
      );
      if (!target) return;

      setActiveGrammarId(ed.view, id);
      scrollToPos(ed, target.from);
    },
    [scrollToPos],
  );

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

  const applyAll = useCallback((category?: ReviewCategory | "all") => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return 0;
    if (!category || typeof category !== "string" || category === "all") {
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
    reviewTaskLabel,
    displayMode,
    progress,
    suggestions,
    activeSuggestion,
    suggestionCount: suggestions.length,
    activeIndex: activeIndex >= 0 ? activeIndex : 0,
    checkGrammar,
    refineDocument,
    reviewExternalRewrite,
    setDisplayMode,
    navigateSuggestion,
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
