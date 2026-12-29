import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import Document from "@tiptap/extension-document";
import Text from "@tiptap/extension-text";
import Paragraph from "@tiptap/extension-paragraph";
import History from "@tiptap/extension-history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { forwardRef, useEffect, useRef } from "react";
import { RawMarkdownHighlight, refreshRawHighlight } from "../extensions/RawMarkdownHighlight";
import { LatexLivePreview, syncLatexLivePreview } from "../extensions/LatexLivePreview";
import { InlineAutocomplete, hasShowingGhost } from "../extensions/InlineAutocomplete";
import { GrammarAssist } from "../extensions/GrammarAssist";
import { SelectionHighlight } from "../extensions/SelectionHighlight";
import { GrammarFixPopover } from "./GrammarFixPopover";
import { applySurgicalContent } from "../lib/surgicalDiff";
import { applyCursorAnchor, scrollToCursor, type CursorAnchor } from "../lib/cursor";
import type { GrammarSuggestion } from "../lib/grammarAssist";
import type { BibEntry } from "../lib/latexCitations";
import type { ResolvedLatexImage } from "../lib/latexImages";
import type { AutocompleteUIHandlers } from "../hooks/useWysiwygEditor";

interface RawProseMirrorEditorProps {
  content: string;
  onUpdate: (text: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onEditorReady?: (editor: Editor | null) => void;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  initialScrollTop?: number;
  /** Cursor anchor to restore after a mode switch. */
  initialAnchor?: CursorAnchor | null;
  onAnchorApplied?: () => void;
  zoom?: number;
  /** Soft-wrap long lines without altering source text. Defaults to true. */
  wordWrap?: boolean;
  /** Syntax highlighting language ("markdown" by default, "latex" for `.tex`). */
  language?: "markdown" | "latex";
  /** Obsidian/Typora-style live preview rendering for `.tex` Visual mode. */
  livePreview?: boolean;
  /** Resolved BibTeX / `\bibitem` entries for live citations and References. */
  bibEntries?: ReadonlyMap<string, BibEntry>;
  /** Resolved local/remote `\includegraphics` assets for live figure previews. */
  latexImages?: ReadonlyMap<string, ResolvedLatexImage>;
  /** Enables inline autocomplete and Track Changes / Grammar extensions (used for `.tex`). */
  enableAssist?: boolean;
  autocompleteHandlersRef?: React.MutableRefObject<AutocompleteUIHandlers>;
  activeGrammarSuggestion?: GrammarSuggestion | null;
  grammarActiveIndex?: number;
  grammarTotalCount?: number;
  onApplyGrammarFix?: () => void;
  onApplyAllGrammarFixes?: () => void;
  onDismissGrammarFix?: () => void;
  onPrevGrammarFix?: () => void;
  onNextGrammarFix?: () => void;
}

function textToDoc(text: string): object {
  const lines = text.split("\n");
  return {
    type: "doc",
    content: lines.map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    })),
  };
}

function docToText(editor: Editor): string {
  return editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n");
}

export const RawProseMirrorEditor = forwardRef<Editor | null, RawProseMirrorEditorProps>(
  function RawProseMirrorEditor(
    {
      content,
      onUpdate,
      onUndo,
      onRedo,
      onEditorReady,
      scrollRef,
      initialScrollTop,
      initialAnchor,
      onAnchorApplied,
      zoom = 100,
      wordWrap = true,
      language = "markdown",
      livePreview = false,
      bibEntries,
      latexImages,
      enableAssist = false,
      autocompleteHandlersRef,
      activeGrammarSuggestion = null,
      grammarActiveIndex = 0,
      grammarTotalCount = 0,
      onApplyGrammarFix,
      onApplyAllGrammarFixes,
      onDismissGrammarFix,
      onPrevGrammarFix,
      onNextGrammarFix,
    },
    editorRef,
  ) {
    const isExternalChange = useRef(false);
    const onUndoRef = useRef(onUndo);
    onUndoRef.current = onUndo;
    const onRedoRef = useRef(onRedo);
    onRedoRef.current = onRedo;

    const autocompleteManualTriggerRef = useRef<() => void>(() => {});
    const autocompleteAbortRef = useRef<() => void>(() => {});
    const grammarDismissRef = useRef<(s: GrammarSuggestion) => void>(() => {});
    const parsePlainBlocksRef = useRef<((text: string) => ProseMirrorNode | null) | null>(null);
    const editorInstanceRef = useRef<Editor | null>(null);
    const livePreviewRef = useRef(Boolean(language === "latex" && livePreview));
    livePreviewRef.current = Boolean(language === "latex" && livePreview);
    const bibEntriesRef = useRef<ReadonlyMap<string, BibEntry> | undefined>(bibEntries);
    bibEntriesRef.current = bibEntries;
    const latexImagesRef = useRef<ReadonlyMap<string, ResolvedLatexImage> | undefined>(latexImages);
    latexImagesRef.current = latexImages;
    const bibVersionRef = useRef(0);

    autocompleteManualTriggerRef.current = () => {
      autocompleteHandlersRef?.current?.onManualTrigger?.();
    };
    autocompleteAbortRef.current = () => {
      autocompleteHandlersRef?.current?.onAbort?.();
    };
    grammarDismissRef.current = (s: GrammarSuggestion) => {
      autocompleteHandlersRef?.current?.onGrammarDismiss?.(s);
    };

    const editor = useEditor({
      extensions: [
        Document,
        Text,
        Paragraph,
        History.configure({ depth: 200, newGroupDelay: 500 }),
        SelectionHighlight,
        RawMarkdownHighlight.configure({
          language,
          disabledRef: language === "latex" ? livePreviewRef : null,
        }),
        ...(language === "latex"
          ? [
              LatexLivePreview.configure({
                enabledRef: livePreviewRef,
                bibEntriesRef,
                imagesRef: latexImagesRef,
              }),
            ]
          : []),
        ...(enableAssist
          ? [
              InlineAutocomplete.configure({
                onManualTriggerRef: autocompleteManualTriggerRef,
                onAbortRef: autocompleteAbortRef,
              }),
              GrammarAssist.configure({
                onDismissRef: grammarDismissRef,
                parseMarkdownRef: parsePlainBlocksRef,
              }),
            ]
          : []),
      ],
      content: textToDoc(content),
      onUpdate: ({ editor: ed }) => {
        if (isExternalChange.current) {
          isExternalChange.current = false;
          return;
        }
        onUpdate(docToText(ed));
      },
      editorProps: {
        attributes: {
          class:
            "prose prose-sm max-w-[820px] mx-auto w-full focus:outline-none min-h-full px-10 pt-8 pb-24 font-mono text-[13.5px] leading-[1.7]",
        },
        handleKeyDown: (view, event) => {
          const mod = event.metaKey || event.ctrlKey;
          const key = event.key.toLowerCase();
          if (mod && (key === "z" || key === "y")) {
            const isRedo = (key === "z" && event.shiftKey) || key === "y";
            if (isRedo && onRedoRef.current) {
              event.preventDefault();
              onRedoRef.current();
              return true;
            }
            if (!isRedo && onUndoRef.current) {
              event.preventDefault();
              onUndoRef.current();
              return true;
            }
            // No external handler supplied (standalone usage) — let History keymap run.
            return false;
          }

          // Let InlineAutocomplete accept active ghost text on Tab.
          if (
            enableAssist &&
            event.key === "Tab" &&
            !event.shiftKey &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.altKey &&
            !view.composing &&
            hasShowingGhost(view.state)
          ) {
            return false;
          }

          // Tab inserts two spaces (indent); Shift-Tab removes up to two
          // leading spaces from the current line (outdent). Matches the
          // markdown indent size used by the editor.
          if (event.key === "Tab") {
            event.preventDefault();
            const { state, dispatch } = view;
            const { from, to } = state.selection;
            if (event.shiftKey) {
              const $from = state.doc.resolve(from);
              const lineStart = $from.start();
              const text = $from.parent.textContent;
              let n = 0;
              while (n < text.length && n < 2 && text[n] === " ") n++;
              if (n > 0) {
                dispatch(state.tr.delete(lineStart, lineStart + n));
              }
            } else {
              dispatch(state.tr.insertText("  ", from, to));
            }
            return true;
          }
          return false;
        },
      },
    });

    editorInstanceRef.current = editor;
    parsePlainBlocksRef.current = (rawText: string) => {
      const ed = editorInstanceRef.current;
      if (!ed || ed.isDestroyed) return null;
      return ed.schema.nodeFromJSON(textToDoc(rawText));
    };

    // Sync live preview / raw highlight mode instantaneously without remounting
    useEffect(() => {
      if (!editor || editor.isDestroyed || language !== "latex") return;
      bibVersionRef.current += 1;
      syncLatexLivePreview(editor.view, Boolean(livePreview), bibVersionRef.current);
      refreshRawHighlight(editor.view);
    }, [editor, language, livePreview, bibEntries, latexImages]);

    // Expose editor ref
    useEffect(() => {
      if (editorRef && "current" in editorRef) {
        (editorRef as React.MutableRefObject<Editor | null>).current = editor;
      }
      onEditorReady?.(editor);
      return () => {
        if (editorRef && "current" in editorRef) {
          (editorRef as React.MutableRefObject<Editor | null>).current = null;
        }
        onEditorReady?.(null);
      };
    }, [editor, editorRef, onEditorReady]);

    // Sync external content changes (without adding to undo history). Applied
    // surgically so undo/redo and cross-mode syncs only rewrite the changed
    // region instead of replacing the whole document.
    useEffect(() => {
      if (!editor) return;
      const currentText = docToText(editor);
      if (content !== currentText) {
        isExternalChange.current = true;
        try {
          applySurgicalContent(editor, content, { addToHistory: false, preventUpdate: true });
        } finally {
          isExternalChange.current = false;
        }
      }
    }, [content, editor]);

    // Restore the cursor after a mode switch.
    useEffect(() => {
      if (!editor || !initialAnchor) return;
      const applied = applyCursorAnchor(editor, initialAnchor);
      if (applied) scrollToCursor(editor, scrollRef);
      onAnchorApplied?.();
    }, [editor, initialAnchor, content, onAnchorApplied, scrollRef]);

    // Restore scroll position after editor is ready (skip when restoring a
    // cursor anchor — scrolling to the cursor takes precedence).
    const hadInitialAnchorRef = useRef(Boolean(initialAnchor));
    useEffect(() => {
      if (!editor || !scrollRef?.current || !initialScrollTop) return;
      if (initialAnchor || hadInitialAnchorRef.current) return;
      const raf = requestAnimationFrame(() => {
        if (scrollRef.current && initialScrollTop > 0) {
          scrollRef.current.scrollTop = initialScrollTop;
        }
      });
      return () => cancelAnimationFrame(raf);
    }, [editor, initialScrollTop, scrollRef, initialAnchor]);

    if (!editor) {
      return null;
    }

    const isLatexLive = language === "latex" && livePreview;

    return (
      <div
        ref={scrollRef}
        className={`flex-1 overflow-y-auto bg-bg-editor relative ${
          wordWrap ? "overflow-x-hidden" : "overflow-x-auto"
        }`}
      >
        <div
          data-testid="raw-zoom-wrapper"
          data-word-wrap={wordWrap ? "true" : "false"}
          data-latex-live={isLatexLive ? "true" : "false"}
          className={[
            wordWrap ? "raw-editor-wrap-on" : "raw-editor-wrap-off",
            isLatexLive ? "latex-live-mode" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          style={{
            zoom: zoom / 100,
            minHeight: "100%",
          }}
        >
          <EditorContent editor={editor} />
        </div>

        {enableAssist && activeGrammarSuggestion && onApplyGrammarFix && onDismissGrammarFix && (
          <GrammarFixPopover
            editor={editor}
            suggestion={activeGrammarSuggestion}
            activeIndex={grammarActiveIndex}
            totalCount={grammarTotalCount}
            scrollRef={scrollRef}
            onApply={onApplyGrammarFix}
            onApplyAll={onApplyAllGrammarFixes}
            onDismiss={onDismissGrammarFix}
            onPrev={onPrevGrammarFix}
            onNext={onNextGrammarFix}
          />
        )}
      </div>
    );
  },
);
