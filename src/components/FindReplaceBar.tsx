import { useState, useCallback, useEffect, useRef, memo } from "react";
import { X, ChevronUp, ChevronDown, Replace, CaseSensitive } from "lucide-react";
import type { Editor } from "@tiptap/react";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { AnimatedPresence } from "./AnimatedPresence";
import type { SourceCodeHandle, FindMatch } from "./SourceCodeEditor";

interface FindReplaceBarProps {
  editor: Editor | null;
  /** Current text content (used for the code/data source editor mode). */
  textContent: string;
  /** Called to replace text in the code/data source editor mode. */
  onTextChange: (text: string) => void;
  /** Imperative handle to the source editor (selection/scroll), when in code/data mode. */
  textSource: SourceCodeHandle | null;
  /** Reports the current matches so the source editor can highlight them. */
  onMatchesChange?: (matches: FindMatch[], currentIndex: number) => void;
  onClose: () => void;
  open: boolean;
}

const findKey = new PluginKey("find-replace");

interface Match {
  from: number;
  to: number;
}

// ── Search: ProseMirror editor ──

function searchDoc(editor: Editor, query: string, caseSensitive: boolean): Match[] {
  if (!query) return [];
  const matches: Match[] = [];
  const needle = caseSensitive ? query : query.toLowerCase();

  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const hay = caseSensitive ? node.text : node.text.toLowerCase();
    let from = 0;
    for (;;) {
      const idx = hay.indexOf(needle, from);
      if (idx === -1) break;
      matches.push({ from: pos + idx, to: pos + idx + query.length });
      from = idx + 1;
    }
  });
  return matches;
}

// ── Search: plain-text (code/data source editor) ──

function searchText(text: string, query: string, caseSensitive: boolean): Match[] {
  if (!query) return [];
  const needle = caseSensitive ? query : query.toLowerCase();
  const hay = caseSensitive ? text : text.toLowerCase();
  const matches: Match[] = [];
  let from = 0;
  for (;;) {
    const idx = hay.indexOf(needle, from);
    if (idx === -1) break;
    matches.push({ from: idx, to: idx + query.length });
    from = idx + 1;
  }
  return matches;
}

// ── Component ──

export const FindReplaceBar = memo(function FindReplaceBar({
  editor,
  textContent,
  onTextChange,
  textSource,
  onMatchesChange,
  onClose,
  open,
}: FindReplaceBarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Focus the search box whenever the bar opens or the input mounts. A ref
  // callback re-runs on open changes (AnimatedPresence mounts the input
  // slightly after `open` flips), and requestAnimationFrame lets any pending
  // editor focus settle first so the search box reliably wins.
  const setSearchRef = useCallback((el: HTMLInputElement | null) => {
    searchInputRef.current = el;
    if (el) requestAnimationFrame(() => el.focus());
  }, []);

  const isEditorMode = !!editor && !editor.isDestroyed;

  // Publish matches up so the source editor can render its own highlight layer.
  useEffect(() => {
    onMatchesChange?.(open ? matches : [], open ? currentIndex : 0);
  }, [open, matches, currentIndex, onMatchesChange]);

  // Register the highlight plugin while the bar is open (ProseMirror only).
  useEffect(() => {
    if (!open || !isEditorMode || !editor) return;

    const plugin = new Plugin({
      key: findKey,
      state: {
        init() {
          return DecorationSet.empty;
        },
        apply(tr, set) {
          const meta = tr.getMeta(findKey);
          if (meta !== undefined) return meta as DecorationSet;
          if (tr.docChanged) return set.map(tr.mapping, tr.doc);
          return set;
        },
      },
      props: {
        decorations(state) {
          return this.getState(state);
        },
      },
    });

    editor.registerPlugin(plugin);

    return () => {
      if (!editor.isDestroyed) {
        try {
          editor.unregisterPlugin(findKey);
        } catch {
          // already removed
        }
      }
    };
  }, [editor, isEditorMode, open]);

  // Focus the search input when opened (ref callback above handles mount timing)
  useEffect(() => {
    if (open) searchInputRef.current?.focus();
  }, [open]);

  // Re-search when query, case sensitivity, or content changes.
  // `textContent` changes on every edit in both modes (markdown edits update
  // fileState.content too), so matches stay fresh without extra subscriptions.
  useEffect(() => {
    if (!open) {
      setMatches([]);
      setCurrentIndex(0);
      return;
    }
    const found = isEditorMode && editor
      ? searchDoc(editor, searchQuery, caseSensitive)
      : searchText(textContent, searchQuery, caseSensitive);
    setMatches(found);
    setCurrentIndex(0);
  }, [open, editor, isEditorMode, searchQuery, caseSensitive, textContent]);

  // ── Dispatch current match (selection + scroll) ──
  // Runs whenever matches or currentIndex change.
  useEffect(() => {
    if (!open) return;

    // ProseMirror mode: decorations + selection + scroll.
    if (isEditorMode && editor) {
      // Guard: stale matches (editor swapped) may be out of range; skip dispatch.
      const docSize = editor.state.doc.content.size;
      const allValid = matches.every(
        (m) => m.from >= 0 && m.to <= docSize && m.from < m.to,
      );
      if (!allValid) return;

      let decos: DecorationSet;
      if (matches.length === 0) {
        decos = DecorationSet.empty;
      } else {
        decos = DecorationSet.create(
          editor.state.doc,
          matches.map((m, i) =>
            Decoration.inline(m.from, m.to, {
              class: i === currentIndex ? "search-current" : "search-match",
            }),
          ),
        );
      }

      const tr = editor.state.tr.setMeta(findKey, decos);
      if (matches.length > 0) {
        const m = matches[currentIndex];
        if (m) {
          tr.setSelection(TextSelection.create(editor.state.doc, m.from, m.to));
        }
      }
      editor.view.dispatch(tr);

      if (matches.length > 0) {
        const m = matches[currentIndex];
        if (m) {
          const dom = editor.view.domAtPos(m.from);
          const el =
            dom.node.nodeType === Node.ELEMENT_NODE
              ? (dom.node as HTMLElement)
              : (dom.node.parentElement as HTMLElement | null);
          el?.scrollIntoView({ block: "center" });
        }
      }
      searchInputRef.current?.focus();
      return;
    }

    // Plain-text mode: select + scroll the current match in the source editor.
    if (matches.length > 0 && textSource) {
      const m = matches[currentIndex];
      if (m) {
        textSource.selectRange(m.from, m.to);
        textSource.scrollTo(m.from);
      }
      searchInputRef.current?.focus();
    }
  }, [open, editor, isEditorMode, matches, currentIndex, textSource]);

  // ── Navigation ──

  const goToMatch = useCallback(
    (index: number) => {
      if (matches.length === 0) return;
      const idx = ((index % matches.length) + matches.length) % matches.length;
      setCurrentIndex(idx);
      searchInputRef.current?.focus();
    },
    [matches],
  );

  // ── Replace ──

  const replaceCurrent = useCallback(() => {
    if (matches.length === 0) return;
    const match = matches[currentIndex];
    if (!match) return;

    if (isEditorMode && editor) {
      const tr = editor.state.tr;
      tr.insertText(replaceQuery, match.from, match.to);
      editor.view.dispatch(tr);

      const found = searchDoc(editor, searchQuery, caseSensitive);
      const newIndex = found.length === 0 ? 0 : Math.min(currentIndex, found.length - 1);
      setMatches(found);
      setCurrentIndex(newIndex);
    } else {
      const next = textContent.slice(0, match.from) + replaceQuery + textContent.slice(match.to);
      onTextChange(next);
      const found = searchText(next, searchQuery, caseSensitive);
      const newIndex = found.length === 0 ? 0 : Math.min(currentIndex, found.length - 1);
      setMatches(found);
      setCurrentIndex(newIndex);
    }
    searchInputRef.current?.focus();
  }, [
    isEditorMode,
    editor,
    matches,
    currentIndex,
    replaceQuery,
    searchQuery,
    caseSensitive,
    textContent,
    onTextChange,
  ]);

  const replaceAll = useCallback(() => {
    if (!searchQuery) return;

    if (isEditorMode && editor) {
      const all = searchDoc(editor, searchQuery, caseSensitive);
      if (all.length === 0) return;

      // Single atomic transaction; replace from end→start so positions stay valid.
      const tr = editor.state.tr;
      for (let i = all.length - 1; i >= 0; i--) {
        tr.insertText(replaceQuery, all[i].from, all[i].to);
      }
      editor.view.dispatch(tr);

      setMatches([]);
      setCurrentIndex(0);
    } else {
      const all = searchText(textContent, searchQuery, caseSensitive);
      if (all.length === 0) return;
      let next = textContent;
      for (let i = all.length - 1; i >= 0; i--) {
        next = next.slice(0, all[i].from) + replaceQuery + next.slice(all[i].to);
      }
      onTextChange(next);
      setMatches([]);
      setCurrentIndex(0);
    }
    searchInputRef.current?.focus();
  }, [
    isEditorMode,
    editor,
    searchQuery,
    replaceQuery,
    caseSensitive,
    textContent,
    onTextChange,
  ]);

  // ── Keyboard ──

  const handleSearchKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) goToMatch(currentIndex - 1);
        else goToMatch(currentIndex + 1);
      } else if (e.key === "Escape") {
        onClose();
      }
    },
    [currentIndex, goToMatch, onClose],
  );

  const handleReplaceKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        replaceCurrent();
      } else if (e.key === "Escape") {
        onClose();
      }
    },
    [replaceCurrent, onClose],
  );

  const matchLabel =
    searchQuery && matches.length > 0 ? `${currentIndex + 1}/${matches.length}` : searchQuery ? "0/0" : "";

  return (
    <AnimatedPresence open={open} origin="top center">
      {/* Fixed overlay so the bar floats above the editor instead of pushing
          it down. Centered horizontally; outer wrapper is click-through. */}
      <div className="fixed top-[58px] left-0 right-0 z-50 flex justify-center px-3 pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-2 rounded-2xl glass-pop px-3 py-2 text-sm">
      {/* Find */}
      <div className="flex items-center gap-1">
        <input
          ref={setSearchRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Find"
          className="w-48 px-2.5 py-1 rounded-lg border border-border bg-surface-subtle text-text-primary text-sm outline-none focus:border-accent"
        />
        <button
          onClick={() => setCaseSensitive((v) => !v)}
          className={`p-1 rounded-lg transition-colors active:scale-[0.97] ${
            caseSensitive ? "bg-accent text-white" : "hover:bg-hover-bg text-text-muted"
          }`}
          title="Match case"
        >
          <CaseSensitive size={14} />
        </button>
        <span className="text-xs text-text-muted min-w-[3rem] text-center">{matchLabel}</span>
        <button
          onClick={() => goToMatch(currentIndex - 1)}
          disabled={matches.length === 0}
          className="p-1 rounded-lg hover:bg-hover-bg disabled:opacity-30 transition-colors active:scale-[0.97]"
          title="Previous (Shift+Enter)"
        >
          <ChevronUp size={14} />
        </button>
        <button
          onClick={() => goToMatch(currentIndex + 1)}
          disabled={matches.length === 0}
          className="p-1 rounded-lg hover:bg-hover-bg disabled:opacity-30 transition-colors active:scale-[0.97]"
          title="Next (Enter)"
        >
          <ChevronDown size={14} />
        </button>
      </div>

      <div className="w-px h-5 bg-border mx-1" />

      {/* Replace */}
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={replaceQuery}
          onChange={(e) => setReplaceQuery(e.target.value)}
          onKeyDown={handleReplaceKeyDown}
          placeholder="Replace"
          className="w-40 px-2.5 py-1 rounded-lg border border-border bg-surface-subtle text-text-primary text-sm outline-none focus:border-accent"
        />
        <button
          onClick={replaceCurrent}
          disabled={matches.length === 0}
          className="p-1 rounded-lg hover:bg-hover-bg disabled:opacity-30 transition-colors active:scale-[0.97] text-xs"
          title="Replace current (Enter)"
        >
          <Replace size={14} />
        </button>
        <button
          onClick={replaceAll}
          disabled={!searchQuery}
          className="px-2 py-1 rounded-lg hover:bg-hover-bg disabled:opacity-30 transition-colors active:scale-[0.97] text-xs text-text-muted"
          title="Replace all"
        >
          All
        </button>
      </div>

      <div className="flex-1" />

      <button onClick={onClose} className="p-1 rounded-lg hover:bg-hover-bg transition-colors active:scale-[0.97]" title="Close (Esc)">
        <X size={14} />
      </button>
      </div>
      </div>
      </AnimatedPresence>
  );
});
