import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  FileDown,
  FileText,
  Focus,
  FolderOpen,
  Keyboard,
  Leaf,
  Moon,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { usePanelPresence } from "../hooks/usePanelPresence";
import {
  runUniversalSearch,
  type SettingIconId,
  type SettingSearchEntry,
  type UniversalSearchNote,
  type UniversalSearchResult,
  type UniversalSearchScope,
} from "../lib/universalSearch";

export interface UniversalSearchProps {
  open: boolean;
  onClose: () => void;
  notes: UniversalSearchNote[];
  currentFilePath: string | null;
  currentContent: string;
  readNoteContent: (path: string) => Promise<string>;
  settings: SettingSearchEntry[];
  onSelectNote: (
    note: UniversalSearchNote,
    options?: { query?: string; profileId?: string },
  ) => void | Promise<void>;
  onOpenFindInDocument: (initialQuery?: string) => void;
}

const SCOPE_TABS: ReadonlyArray<{ id: UniversalSearchScope; label: string }> = [
  { id: "all", label: "All" },
  { id: "notes", label: "Notes" },
  { id: "content", label: "Content" },
  { id: "settings", label: "Settings" },
];

const INDEX_BATCH_SIZE = 8;

function normalizePathKey(rawPath: string): string {
  return rawPath.replace(/\\/g, "/").trim().replace(/\/+$/, "");
}

function SettingIcon({ icon }: { icon: SettingIconId }) {
  const props = { size: 14, className: "shrink-0" };
  switch (icon) {
    case "folder":
      return <FolderOpen {...props} />;
    case "sun":
      return <Sun {...props} />;
    case "moon":
      return <Moon {...props} />;
    case "leaf":
      return <Leaf {...props} />;
    case "sparkles":
      return <Sparkles {...props} />;
    case "bot":
      return <Bot {...props} />;
    case "export":
      return <FileDown {...props} />;
    case "keyboard":
      return <Keyboard {...props} />;
    case "zen":
      return <Focus {...props} />;
    case "status":
      return <SlidersHorizontal {...props} />;
    case "search":
      return <Search {...props} />;
    default:
      return <Settings {...props} />;
  }
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  if (!needle) return <>{text}</>;

  const lowerText = text.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  if (!lowerText.includes(lowerNeedle)) {
    return <>{text}</>;
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let keyIdx = 0;

  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerNeedle, cursor);
    if (idx === -1) {
      parts.push(text.slice(cursor));
      break;
    }
    if (idx > cursor) {
      parts.push(text.slice(cursor, idx));
    }
    parts.push(
      <mark
        key={`m-${keyIdx++}`}
        className="bg-accent/18 text-accent font-medium rounded-[4px] px-0.5 not-italic"
      >
        {text.slice(idx, idx + needle.length)}
      </mark>,
    );
    cursor = idx + needle.length;
  }

  return <>{parts}</>;
}

export const UniversalSearch = memo(function UniversalSearch({
  open,
  onClose,
  notes,
  currentFilePath,
  currentContent,
  readNoteContent,
  settings,
  onSelectNote,
  onOpenFindInDocument,
}: UniversalSearchProps) {
  const { mounted, phase } = usePanelPresence(open, { durationMs: 180 });
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<UniversalSearchScope>("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexVersion, setIndexVersion] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const contentCacheRef = useRef<Map<string, { updatedAt: number; content: string }>>(new Map());
  const prevOpenRef = useRef(false);

  const setInputRef = useCallback((el: HTMLInputElement | null) => {
    inputRef.current = el;
    if (el) {
      el.focus();
      requestAnimationFrame(() => el.focus());
    }
  }, []);

  // Reset state cleanly when opening
  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;

    setQuery("");
    setScope("all");
    setActiveIndex(0);
  }, [open]);

  // Ensure the input receives cursor focus once usePanelPresence mounts the dialog
  useEffect(() => {
    if (!open || !mounted) return;
    inputRef.current?.focus();
    const rafId = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(rafId);
  }, [open, mounted]);

  // Incrementally index uncached or modified workspace notes while modal is open
  useEffect(() => {
    if (!open) {
      setIsIndexing(false);
      return;
    }

    const normalizedCurrent = currentFilePath ? normalizePathKey(currentFilePath) : null;
    const staleNotes = notes.filter((note) => {
      if (normalizedCurrent !== null && normalizePathKey(note.path) === normalizedCurrent) {
        return false;
      }
      const cached = contentCacheRef.current.get(note.path);
      return !cached || cached.updatedAt !== note.updatedAt;
    });

    if (staleNotes.length === 0) {
      setIsIndexing(false);
      return;
    }

    let cancelled = false;
    setIsIndexing(true);

    (async () => {
      for (let i = 0; i < staleNotes.length; i += INDEX_BATCH_SIZE) {
        if (cancelled) return;
        const batch = staleNotes.slice(i, i + INDEX_BATCH_SIZE);
        await Promise.all(
          batch.map(async (note) => {
            try {
              const text = await readNoteContent(note.path);
              if (!cancelled) {
                contentCacheRef.current.set(note.path, {
                  updatedAt: note.updatedAt,
                  content: text,
                });
              }
            } catch {
              if (!cancelled && !contentCacheRef.current.has(note.path)) {
                contentCacheRef.current.set(note.path, {
                  updatedAt: note.updatedAt,
                  content: "",
                });
              }
            }
          }),
        );
        if (!cancelled) {
          setIndexVersion((v) => v + 1);
        }
      }
      if (!cancelled) {
        setIsIndexing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, notes, currentFilePath, readNoteContent]);

  // Merge cached disk contents with live editor buffer for current note
  const contentByPath = useMemo(() => {
    const map = new Map<string, string>();
    for (const [path, entry] of contentCacheRef.current.entries()) {
      map.set(path, entry.content);
    }
    if (currentFilePath) {
      map.set(currentFilePath, currentContent);
      const normalizedCurrent = normalizePathKey(currentFilePath);
      for (const note of notes) {
        if (normalizePathKey(note.path) === normalizedCurrent) {
          map.set(note.path, currentContent);
        }
      }
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexVersion, currentFilePath, currentContent, notes]);

  const searchResponse = useMemo(
    () =>
      runUniversalSearch({
        query,
        scope,
        notes,
        contentByPath,
        settings,
        currentFilePath,
      }),
    [query, scope, notes, contentByPath, settings, currentFilePath],
  );

  const safeActiveIndex =
    searchResponse.flat.length === 0
      ? 0
      : Math.max(0, Math.min(activeIndex, searchResponse.flat.length - 1));
  const activeItem = searchResponse.flat[safeActiveIndex] ?? null;

  useEffect(() => {
    if (!open || !activeItem) return;
    optionRefs.current.get(activeItem.id)?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeItem]);

  const activateResult = useCallback(
    (item: UniversalSearchResult) => {
      if (item.kind === "setting") {
        onClose();
        item.entry.onSelect();
        return;
      }

      const highlightQuery =
        item.kind === "content" ? item.snippet.query : query.trim() || undefined;
      onClose();
      void onSelectNote(item.note, {
        query: highlightQuery,
        profileId: item.note.profileId,
      });
    },
    [onClose, onSelectNote, query],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const idx = SCOPE_TABS.findIndex((t) => t.id === scope);
      const delta = e.shiftKey ? -1 : 1;
      const nextTab = SCOPE_TABS[(idx + delta + SCOPE_TABS.length) % SCOPE_TABS.length];
      setScope(nextTab.id);
      setActiveIndex(0);
      return;
    }

    if (searchResponse.flat.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % searchResponse.flat.length);
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + searchResponse.flat.length) % searchResponse.flat.length,
      );
      return;
    }

    if (e.key === "Enter" && activeItem) {
      e.preventDefault();
      activateResult(activeItem);
    }
  };

  if (!mounted) return null;

  const trimmedQuery = query.trim();
  const normalizedCurrent = currentFilePath ? normalizePathKey(currentFilePath) : null;
  const flatIndexMap = new Map<string, number>();
  searchResponse.flat.forEach((item, idx) => {
    flatIndexMap.set(item.id, idx);
  });

  const registerOptionRef = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) optionRefs.current.set(id, el);
    else optionRefs.current.delete(id);
  };

  const renderNoteItem = (item: UniversalSearchResult & { kind: "note" | "content" }, staggerIdx: number) => {
    const flatIdx = flatIndexMap.get(item.id) ?? -1;
    const isActive = flatIdx === safeActiveIndex;
    const isOpenNote =
      normalizedCurrent !== null && normalizePathKey(item.note.path) === normalizedCurrent;

    return (
      <button
        key={item.id}
        ref={registerOptionRef(item.id)}
        type="button"
        role="option"
        aria-selected={isActive}
        onMouseEnter={() => {
          if (flatIdx >= 0) setActiveIndex(flatIdx);
        }}
        onClick={() => activateResult(item)}
        style={{ animationDelay: `${Math.min(staggerIdx, 8) * 18}ms` }}
        className={`animate-result-in w-full text-left px-2.5 py-2 rounded-[12px] flex items-start gap-2.5 transition-all duration-150 ease-[var(--ease-spring)] cursor-pointer ${
          isActive
            ? "bg-accent-soft/90 text-text-primary ring-1 ring-accent/25 translate-x-[2px]"
            : "hover:bg-hover-bg text-text-primary"
        }`}
      >
        <div
          className={`w-7 h-7 rounded-[9px] shrink-0 flex items-center justify-center mt-0.5 ${
            isActive ? "bg-accent text-white shadow-2xs" : "bg-surface-subtle text-text-muted"
          }`}
        >
          <FileText size={14} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[13px] font-medium truncate">
              <HighlightText text={item.note.title} query={trimmedQuery} />
            </span>
            {isOpenNote && (
              <span className="shrink-0 px-1.5 py-0.2 rounded-full text-[9.5px] font-medium bg-accent-soft text-accent">
                Open
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-text-muted mt-0.5 truncate">
            {item.note.profileEmoji && <span>{item.note.profileEmoji}</span>}
            {item.note.profileName && (
              <>
                <span className="truncate">{item.note.profileName}</span>
                <span aria-hidden="true">/</span>
              </>
            )}
            <span className="truncate">{item.note.projectName}</span>
            {item.kind === "content" && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  L{item.snippet.lineNumber} ({item.matchCount}{" "}
                  {item.matchCount === 1 ? "match" : "matches"})
                </span>
              </>
            )}
          </div>

          {item.snippet && (
            <div className="mt-1 text-[11.5px] text-text-secondary bg-surface-subtle/70 border border-border/50 rounded-[8px] px-2 py-1 truncate font-normal">
              {item.snippet.before}
              <mark className="bg-accent/18 text-accent font-medium rounded-[4px] px-0.5 not-italic">
                {item.snippet.match}
              </mark>
              {item.snippet.after}
            </div>
          )}
        </div>

        {isActive && (
          <span className="animate-pop-enter shrink-0 self-center text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-surface/90 border border-border/70 text-text-muted">
            ↵
          </span>
        )}
      </button>
    );
  };

  const renderSettingItem = (item: UniversalSearchResult & { kind: "setting" }, staggerIdx: number) => {
    const flatIdx = flatIndexMap.get(item.id) ?? -1;
    const isActive = flatIdx === safeActiveIndex;

    return (
      <button
        key={item.id}
        ref={registerOptionRef(item.id)}
        type="button"
        role="option"
        aria-selected={isActive}
        onMouseEnter={() => {
          if (flatIdx >= 0) setActiveIndex(flatIdx);
        }}
        onClick={() => activateResult(item)}
        style={{ animationDelay: `${Math.min(staggerIdx, 8) * 18}ms` }}
        className={`animate-result-in w-full text-left px-2.5 py-2 rounded-[12px] flex items-center gap-2.5 transition-all duration-150 ease-[var(--ease-spring)] cursor-pointer ${
          isActive
            ? "bg-accent-soft/90 text-text-primary ring-1 ring-accent/25 translate-x-[2px]"
            : "hover:bg-hover-bg text-text-primary"
        }`}
      >
        <div
          className={`w-7 h-7 rounded-[9px] shrink-0 flex items-center justify-center ${
            isActive ? "bg-accent text-white shadow-2xs" : "bg-surface-subtle text-text-muted"
          }`}
        >
          <SettingIcon icon={item.entry.icon} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[13px] font-medium truncate">
              <HighlightText text={item.entry.title} query={trimmedQuery} />
            </span>
            {item.entry.badge && (
              <span className="shrink-0 px-1.5 py-0.2 rounded-full text-[9.5px] font-medium bg-surface-subtle border border-border/70 text-text-secondary">
                {item.entry.badge}
              </span>
            )}
          </div>
          <div className="text-[11px] text-text-muted truncate mt-0.5">
            <span>{item.entry.categoryLabel}</span>
            <span aria-hidden="true"> · </span>
            <HighlightText text={item.entry.subtitle} query={trimmedQuery} />
          </div>
        </div>

        {isActive && (
          <span className="animate-pop-enter shrink-0 text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-surface/90 border border-border/70 text-text-muted">
            ↵
          </span>
        )}
      </button>
    );
  };

  let runningIdx = 0;

  return (
    <div
      data-phase={phase}
      onClick={onClose}
      onKeyDown={handleKeyDown}
      className="dia-spotlight-backdrop fixed inset-0 z-[70] flex items-start justify-center bg-black/25 backdrop-blur-[6px] px-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Universal Search"
        data-phase={phase}
        onClick={(e) => e.stopPropagation()}
        className="dia-spotlight-dialog glass-pop rounded-[22px] w-[calc(100%-2rem)] max-w-[580px] mt-[10vh] overflow-hidden flex flex-col"
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border/70">
          <Search
            size={17}
            className={`shrink-0 transition-all duration-200 ease-[var(--ease-spring)] ${
              trimmedQuery ? "scale-110 text-accent" : "text-text-muted"
            }`}
          />
          <input
            ref={setInputRef}
            autoFocus
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="universal-search-listbox"
            aria-activedescendant={activeItem ? activeItem.id : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search notes, content, or settings…"
            className="flex-1 min-w-0 bg-transparent text-[15px] text-text-primary placeholder:text-text-muted outline-none"
          />

          {isIndexing && (
            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-accent-soft text-accent animate-pulse">
              Indexing…
            </span>
          )}

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="animate-confirm-pop p-1 rounded-full text-text-muted hover:text-text-primary hover:bg-hover-bg transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          )}

          <kbd className="shrink-0 px-1.5 py-0.5 rounded-md bg-surface-subtle border border-border/70 text-[10px] font-mono text-text-muted select-none">
            ESC
          </kbd>
        </div>

        {/* Scope Filter Pills */}
        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border/50 bg-surface-subtle/35">
          {SCOPE_TABS.map((tab) => {
            const active = scope === tab.id;
            const count = searchResponse.counts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setScope(tab.id);
                  setActiveIndex(0);
                  inputRef.current?.focus();
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] leading-none transition-all duration-150 ease-[var(--ease-spring)] active:scale-95 cursor-pointer ${
                  active
                    ? "bg-accent-soft text-accent font-medium shadow-2xs"
                    : "text-text-muted hover:text-text-primary hover:bg-hover-bg"
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[10px] tabular-nums opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Results List */}
        <div
          id="universal-search-listbox"
          role="listbox"
          className="max-h-[min(56vh,420px)] overflow-y-auto p-2 space-y-2.5"
        >
          {searchResponse.flat.length === 0 ? (
            <div className="py-10 px-4 flex flex-col items-center text-center">
              <div className="w-10 h-10 rounded-[14px] bg-surface-subtle text-text-muted flex items-center justify-center mb-2.5">
                <Search size={18} />
              </div>
              <p className="text-[13px] font-medium text-text-primary">
                {trimmedQuery ? `No matches for “${trimmedQuery}”` : "No items in this view"}
              </p>
              <p className="text-[11.5px] text-text-muted mt-1">
                {trimmedQuery
                  ? "Try another keyword or switch scope tabs with Tab."
                  : "Start typing to search across notes, content, and settings."}
              </p>
              {trimmedQuery && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFindInDocument(trimmedQuery);
                  }}
                  className="mt-3 px-3 py-1.5 rounded-full text-[11.5px] font-medium bg-accent-soft text-accent hover:bg-accent/18 transition-all active:scale-95 cursor-pointer"
                >
                  Search inside current document (⌘F)
                </button>
              )}
            </div>
          ) : (
            <>
              {searchResponse.notes.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    {trimmedQuery ? "Notes" : "Quick Notes"}
                  </div>
                  {searchResponse.notes.map((item) => renderNoteItem(item, runningIdx++))}
                </div>
              )}

              {searchResponse.content.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    Note Content
                  </div>
                  {searchResponse.content.map((item) => renderNoteItem(item, runningIdx++))}
                </div>
              )}

              {searchResponse.settings.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    {trimmedQuery ? "Settings" : "Quick Settings"}
                  </div>
                  {searchResponse.settings.map((item) => renderSettingItem(item, runningIdx++))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-3.5 py-2 border-t border-border/60 bg-surface-subtle/40 flex items-center justify-between gap-2 text-[11px] text-text-muted">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono">↑↓</kbd> Navigate
            </span>
            <span>
              <kbd className="font-mono">↵</kbd> Open
            </span>
            <span>
              <kbd className="font-mono">Tab</kbd> Scope
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFindInDocument(trimmedQuery || undefined);
            }}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full hover:bg-hover-bg hover:text-text-primary transition-colors active:scale-95 cursor-pointer"
          >
            <span>Find in document</span>
            <kbd className="font-mono text-[10px] opacity-80">⌘F</kbd>
          </button>
        </div>
      </div>
    </div>
  );
});
