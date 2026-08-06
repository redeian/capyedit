import { useState, useCallback, useEffect, useRef, memo } from "react";
import { X, ChevronUp, ChevronDown, Replace, CaseSensitive } from "lucide-react";
import type { Editor } from "@tiptap/react";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { AnimatedPresence } from "./AnimatedPresence";

interface FindReplaceBarProps {
  editor: Editor | null;
  onClose: () => void;
  open: boolean;
}

const findKey = new PluginKey("find-replace");

interface Match {
  from: number;
  to: number;
}

// ── Search ──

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

// ── Component ──

export const FindReplaceBar = memo(function FindReplaceBar({ editor, onClose, open }: FindReplaceBarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keep latest matches in a ref so dispatch logic can read it synchronously
  const matchesRef = useRef<Match[]>([]);
  const currentIndexRef = useRef(0);
  matchesRef.current = matches;
  currentIndexRef.current = currentIndex;
  // Set while we dispatch our own selection/decorations transaction, so the
  // update listener below doesn't re-search in response to our own dispatch.
  const suppressRescanRef = useRef(false);

  // Register the highlight plugin while the bar is open.
  useEffect(() => {
    if (!open || !editor || editor.isDestroyed) return;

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
  }, [editor, open]);

  // Focus the search input when opened
  useEffect(() => {
    if (open) searchInputRef.current?.focus();
  }, [open]);

  // Re-search when query or case sensitivity changes.
  // Only updates React state — the dispatch effect below handles the editor.
  useEffect(() => {
    if (!open || !editor || editor.isDestroyed) {
      setMatches([]);
      setCurrentIndex(0);
      return;
    }
    const found = searchDoc(editor, searchQuery, caseSensitive);
    setMatches(found);
    setCurrentIndex(0);
  }, [open, editor, searchQuery, caseSensitive]);

  // Re-search whenever the document changes (e.g. the user edits text directly
  // in the editor). Without this, `matches` holds stale positions after an edit
  // and the highlight/selection drift off by the amount edited.
  useEffect(() => {
    if (!open || !editor || editor.isDestroyed) return;
    const onUpdate = () => {
      if (suppressRescanRef.current) return;
      const found = searchDoc(editor, searchQuery, caseSensitive);
      setMatches(found);
      setCurrentIndex((prev) =>
        found.length === 0 ? 0 : Math.min(prev, found.length - 1),
      );
    };
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [open, editor, searchQuery, caseSensitive]);

  // ── Single atomic dispatch: decorations + selection + scroll ──
  // Runs whenever matches or currentIndex change.
  useEffect(() => {
    if (!open || !editor || editor.isDestroyed) return;

    // Guard: if matches are stale (editor was swapped, e.g. raw→render mode),
    // positions may be out of range for the current document. Skip dispatch;
    // the re-search effect will produce fresh matches on the next render.
    const docSize = editor.state.doc.content.size;
    const allValid = matches.every((m) => m.from >= 0 && m.to <= docSize && m.from < m.to);
    if (!allValid) return;

    // Build decoration set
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

    // One transaction: update decorations + select current match
    const tr = editor.state.tr.setMeta(findKey, decos);
    if (matches.length > 0) {
      const m = matches[currentIndex];
      if (m) {
        tr.setSelection(TextSelection.create(editor.state.doc, m.from, m.to));
      }
    }
    suppressRescanRef.current = true;
    editor.view.dispatch(tr);
    suppressRescanRef.current = false;

    // Manually scroll the outer container so the match is centered in view.
    // ProseMirror's built-in scrollIntoView only scrolls its own editable div,
    // but the real scroll container is the parent <div class="overflow-y-auto">.
    if (matches.length > 0) {
      const m = matches[currentIndex];
      if (m) {
        const dom = editor.view.domAtPos(m.from);
        const el = dom.node.nodeType === Node.ELEMENT_NODE
          ? (dom.node as HTMLElement)
          : (dom.node.parentElement as HTMLElement | null);
        el?.scrollIntoView({ block: "center" });
      }
    }
    searchInputRef.current?.focus();
  }, [open, editor, matches, currentIndex]);

  // ── Navigation ──

  const goToMatch = useCallback(
    (index: number) => {
      if (matches.length === 0) return;
      const idx = ((index % matches.length) + matches.length) % matches.length;
      setCurrentIndex(idx);
      // The dispatch effect above will handle selection + scroll atomically
      searchInputRef.current?.focus();
    },
    [matches],
  );

  // ── Replace ──

  const replaceCurrent = useCallback(() => {
    if (!editor || editor.isDestroyed || matches.length === 0) return;
    const match = matches[currentIndex];
    if (!match) return;

    // Single transaction: delete range + insert replacement text
    const tr = editor.state.tr;
    tr.insertText(replaceQuery, match.from, match.to);
    editor.view.dispatch(tr);

    // Re-search the updated document
    const found = searchDoc(editor, searchQuery, caseSensitive);
    const newIndex = found.length === 0 ? 0 : Math.min(currentIndex, found.length - 1);
    setMatches(found);
    setCurrentIndex(newIndex);
    // The dispatch effect above will handle selection + scroll atomically
    searchInputRef.current?.focus();
  }, [editor, matches, currentIndex, replaceQuery, searchQuery, caseSensitive]);

  const replaceAll = useCallback(() => {
    if (!editor || editor.isDestroyed || !searchQuery) return;

    const all = searchDoc(editor, searchQuery, caseSensitive);
    if (all.length === 0) return;

    // Single atomic transaction; replace from end→start so earlier positions stay valid
    const tr = editor.state.tr;
    for (let i = all.length - 1; i >= 0; i--) {
      tr.insertText(replaceQuery, all[i].from, all[i].to);
    }
    editor.view.dispatch(tr);

    setMatches([]);
    setCurrentIndex(0);
    searchInputRef.current?.focus();
  }, [editor, searchQuery, replaceQuery, caseSensitive]);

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
      <div className="relative z-50 flex items-center gap-2 px-3 py-2 glass-pop text-sm">
      {/* Find */}
      <div className="flex items-center gap-1">
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Find"
          className="w-48 px-2 py-1 rounded border border-border bg-surface text-text-primary text-sm outline-none focus:border-accent"
        />
        <button
          onClick={() => setCaseSensitive((v) => !v)}
          className={`p-1 rounded transition-colors active:scale-[0.97] ${
            caseSensitive ? "bg-accent text-white" : "hover:bg-black/5 text-text-muted"
          }`}
          title="Match case"
        >
          <CaseSensitive size={14} />
        </button>
        <span className="text-xs text-text-muted min-w-[3rem] text-center">{matchLabel}</span>
        <button
          onClick={() => goToMatch(currentIndex - 1)}
          disabled={matches.length === 0}
          className="p-1 rounded hover:bg-black/5 disabled:opacity-30 transition-colors active:scale-[0.97]"
          title="Previous (Shift+Enter)"
        >
          <ChevronUp size={14} />
        </button>
        <button
          onClick={() => goToMatch(currentIndex + 1)}
          disabled={matches.length === 0}
          className="p-1 rounded hover:bg-black/5 disabled:opacity-30 transition-colors active:scale-[0.97]"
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
          className="w-40 px-2 py-1 rounded border border-border bg-surface text-text-primary text-sm outline-none focus:border-accent"
        />
        <button
          onClick={replaceCurrent}
          disabled={matches.length === 0}
          className="p-1 rounded hover:bg-black/5 disabled:opacity-30 transition-colors active:scale-[0.97] text-xs"
          title="Replace current (Enter)"
        >
          <Replace size={14} />
        </button>
        <button
          onClick={replaceAll}
          disabled={!searchQuery}
          className="px-2 py-1 rounded hover:bg-black/5 disabled:opacity-30 transition-colors active:scale-[0.97] text-xs text-text-muted"
          title="Replace all"
        >
          All
        </button>
      </div>

      <div className="flex-1" />

      <button onClick={onClose} className="p-1 rounded hover:bg-black/5 transition-colors active:scale-[0.97]" title="Close (Esc)">
        <X size={14} />
      </button>
    </div>
    </AnimatedPresence>
  );
});