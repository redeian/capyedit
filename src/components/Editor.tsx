import { EditorContent, type Editor } from "@tiptap/react";
import { TableContextMenu } from "./TableContextMenu";
import { SlashCommandMenu } from "./SlashCommandMenu";
import { GrammarFixPopover } from "./GrammarFixPopover";
import { useEffect, useRef, useState, useCallback } from "react";
import { slugify } from "../lib/slug";
import type { CursorAnchor } from "../lib/cursor";
import type { GrammarSuggestion } from "../lib/grammarAssist";
import type { WysiwygEditorUIHandlers } from "../hooks/useWysiwygEditor";

interface EditorProps {
  editor: Editor | null;
  editorRef: React.MutableRefObject<Editor | null>;
  uiHandlersRef: React.MutableRefObject<WysiwygEditorUIHandlers>;
  onEditorReady?: (editor: Editor | null) => void;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  initialScrollTop?: number;
  slashMenuTrigger?: number;
  onOpenAI?: () => void;
  /** Cursor anchor being restored after a mode switch. */
  initialAnchor?: CursorAnchor | null;
  /** Editor zoom percentage (50 - 200). Defaults to 100. */
  zoom?: number;
  activeGrammarSuggestion?: GrammarSuggestion | null;
  grammarActiveIndex?: number;
  grammarTotalCount?: number;
  onApplyGrammarFix?: () => void;
  onApplyAllGrammarFixes?: () => void;
  onDismissGrammarFix?: () => void;
  onPrevGrammarFix?: () => void;
  onNextGrammarFix?: () => void;
}

// ── Internal anchor links (#slug → jump to heading) ─────────────────────────

/** Map heading slug → absolute document position (first occurrence wins). */
export function headingSlugIndex(editor: Editor): Map<string, number> {
  const index = new Map<string, number>();
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      const slug = slugify(node.textContent);
      if (slug && !index.has(slug)) index.set(slug, pos);
    }
  });
  return index;
}

/** Scroll the editor's outer scroll container so a document position is visible. */
function scrollEditorToPos(
  editor: Editor,
  scrollRef: React.RefObject<HTMLDivElement | null> | undefined,
  pos: number,
): void {
  const container = scrollRef?.current;
  if (!container) return;
  const coords = editor.view.coordsAtPos(pos);
  if (!coords) return;
  const containerTop = container.getBoundingClientRect().top;
  container.scrollTop += coords.top - containerTop - 24;
}

export function TipTapEditor({
  editor,
  editorRef,
  uiHandlersRef,
  onEditorReady,
  scrollRef,
  initialScrollTop,
  slashMenuTrigger,
  onOpenAI,
  initialAnchor,
  zoom = 100,
  activeGrammarSuggestion = null,
  grammarActiveIndex = 0,
  grammarTotalCount = 0,
  onApplyGrammarFix,
  onApplyAllGrammarFixes,
  onDismissGrammarFix,
  onPrevGrammarFix,
  onNextGrammarFix,
}: EditorProps) {
  // ── Slash command menu state ──
  const [slashMenuPos, setSlashMenuPos] = useState<{ top: number; left: number } | null>(null);
  const slashHadTriggerRef = useRef(false);
  const slashMenuOpenRef = useRef(false);
  slashMenuOpenRef.current = Boolean(slashMenuPos);
  // Track the last trigger value we processed. Without this, remounting
  // TipTapEditor (e.g. toggling between render and source modes) would see
  // the persisted counter value and reopen the slash menu.
  const lastSlashMenuTriggerRef = useRef(slashMenuTrigger);

  const closeSlashMenu = useCallback(() => {
    setSlashMenuPos(null);
  }, []);

  const positionSlashMenuRef = useRef<(selectionFrom: number) => { top: number; left: number } | null>(null);

  useEffect(() => {
    editorRef.current = editor;
    onEditorReady?.(editor);
    return () => {
      editorRef.current = null;
      onEditorReady?.(null);
    };
  }, [editor, editorRef, onEditorReady]);

  // Assign the positioning helper using the current `editor`.
  positionSlashMenuRef.current = (selectionFrom: number) => {
    const view = editor?.view;
    if (!view) return null;
    const coords = view.coordsAtPos(selectionFrom);
    const menuWidth = 280;
    const menuHeight = 320; // estimate: max-h-[280px] + search + padding
    const margin = 6;

    // Prefer below, flip above if not enough room
    const spaceBelow = window.innerHeight - coords.bottom;
    const top =
      spaceBelow >= menuHeight + margin
        ? coords.bottom + margin
        : Math.max(margin, coords.top - menuHeight - margin);

    // Clamp left so menu doesn't overflow right edge
    const left = Math.max(
      margin,
      Math.min(coords.left - 8, window.innerWidth - menuWidth - margin),
    );

    return { top, left };
  };

  // Register UI callbacks consumed by the persistent TipTap editor instance.
  useEffect(() => {
    uiHandlersRef.current = {
      onHeadingAnchorClick: (pos: number) => {
        if (editor && !editor.isDestroyed) {
          scrollEditorToPos(editor, scrollRef, pos);
        }
      },
      onSlashTrigger: (selectionFrom: number) => {
        const pos = positionSlashMenuRef.current?.(selectionFrom);
        if (pos) {
          slashHadTriggerRef.current = true;
          setSlashMenuPos(pos);
        }
      },
      onEscape: () => {
        if (slashMenuOpenRef.current) {
          closeSlashMenu();
          return true;
        }
        return false;
      },
      isSlashMenuOpen: () => slashMenuOpenRef.current,
    };
    return () => {
      uiHandlersRef.current = {};
    };
  }, [editor, scrollRef, uiHandlersRef, closeSlashMenu]);

  // Open the slash menu from an external trigger (e.g. Cmd+/).
  useEffect(() => {
    if (!editor || !slashMenuTrigger) return;
    // Ignore trigger values already processed, including the persisted counter
    // value present when this component remounts.
    if (slashMenuTrigger === lastSlashMenuTriggerRef.current) return;
    lastSlashMenuTriggerRef.current = slashMenuTrigger;

    editor.commands.focus();
    const pos = positionSlashMenuRef.current?.(editor.state.selection.from);
    if (pos) {
      slashHadTriggerRef.current = false;
      setSlashMenuPos(pos);
    }
  }, [editor, slashMenuTrigger]);

  // Restore scroll position after editor and content are ready (skip when
  // restoring a cursor anchor — scrolling to the cursor takes precedence).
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

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto bg-bg-editor relative"
    >
      <TableContextMenu editor={editor} />
      <div
        data-testid="tiptap-zoom-wrapper"
        style={{
          zoom: zoom / 100,
          minHeight: "100%",
        }}
      >
        <EditorContent editor={editor} />
      </div>

      {/* Slash command menu */}
      {slashMenuPos && (
        <SlashCommandMenu
          editor={editor}
          position={slashMenuPos}
          onClose={closeSlashMenu}
          deleteTriggerRef={slashHadTriggerRef}
          onOpenAI={onOpenAI}
        />
      )}

      {/* Grammar quick-fix pill */}
      {!slashMenuPos && activeGrammarSuggestion && onApplyGrammarFix && onDismissGrammarFix && (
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
}
