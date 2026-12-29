import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type {
  GrammarSuggestion,
  ReviewDisplayMode,
} from "../lib/grammarAssist";

export interface GrammarAssistState {
  suggestions: GrammarSuggestion[];
  activeId: string | null;
  displayMode: ReviewDisplayMode;
}

interface ReorderShiftEntry {
  oldFrom: number;
  oldTo: number;
  delta: number;
}

type GrammarMetaAction =
  | {
      type: "merge";
      rangeFrom: number;
      rangeTo: number;
      suggestions: GrammarSuggestion[];
      activateFirst: boolean;
      displayMode?: ReviewDisplayMode;
    }
  | {
      type: "replaceAll";
      suggestions: GrammarSuggestion[];
      activateFirst: boolean;
      displayMode?: ReviewDisplayMode;
    }
  | { type: "setDisplayMode"; displayMode: ReviewDisplayMode }
  | { type: "setActive"; id: string | null }
  | {
      type: "remove";
      id: string;
      advanceNext?: boolean;
      reorderMap?: ReorderShiftEntry[];
    }
  | {
      type: "removeMany";
      ids: ReadonlySet<string>;
      reorderMap?: ReorderShiftEntry[];
    }
  | { type: "clear" };

export interface GrammarAssistOptions {
  onDismissRef: { current?: (suggestion: GrammarSuggestion) => void } | null;
  parseMarkdownRef?: {
    current?: ((markdown: string) => ProseMirrorNode | null) | null;
  } | null;
}

const EMPTY_STATE: GrammarAssistState = {
  suggestions: [],
  activeId: null,
  displayMode: "track",
};
const MAX_STORED_SUGGESTIONS = 120;

export const grammarAssistPluginKey = new PluginKey<GrammarAssistState>(
  "grammarAssist",
);

export function getGrammarState(state: EditorState): GrammarAssistState {
  return grammarAssistPluginKey.getState(state) ?? EMPTY_STATE;
}

export function getActiveGrammarSuggestion(
  state: EditorState,
): GrammarSuggestion | null {
  const { suggestions, activeId } = getGrammarState(state);
  if (!activeId) return null;
  return suggestions.find((s) => s.id === activeId) ?? null;
}

export function hasActiveGrammarPill(state: EditorState): boolean {
  return getActiveGrammarSuggestion(state) !== null;
}

export function mergeGrammarSuggestions(
  view: EditorView,
  rangeFrom: number,
  rangeTo: number,
  suggestions: GrammarSuggestion[],
  activateFirst: boolean,
  displayMode?: ReviewDisplayMode,
): void {
  const action: GrammarMetaAction = {
    type: "merge",
    rangeFrom,
    rangeTo,
    suggestions,
    activateFirst,
    displayMode,
  };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
}

export function replaceGrammarSuggestions(
  view: EditorView,
  suggestions: GrammarSuggestion[],
  displayMode?: ReviewDisplayMode,
  activateFirst = true,
): void {
  const action: GrammarMetaAction = {
    type: "replaceAll",
    suggestions,
    activateFirst,
    displayMode,
  };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
}

export function setGrammarDisplayMode(
  view: EditorView,
  displayMode: ReviewDisplayMode,
): void {
  const cur = getGrammarState(view.state);
  if (cur.displayMode === displayMode) return;
  const action: GrammarMetaAction = { type: "setDisplayMode", displayMode };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
}

export function setActiveGrammarId(
  view: EditorView,
  id: string | null,
): void {
  const action: GrammarMetaAction = { type: "setActive", id };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
}

export function navigateGrammarSuggestion(
  view: EditorView,
  direction: "next" | "prev",
): GrammarSuggestion | null {
  const { suggestions, activeId } = getGrammarState(view.state);
  if (suggestions.length === 0) return null;
  const curIdx = activeId ? suggestions.findIndex((s) => s.id === activeId) : -1;
  let nextIdx: number;
  if (curIdx === -1) {
    nextIdx = direction === "next" ? 0 : suggestions.length - 1;
  } else if (direction === "next") {
    nextIdx = (curIdx + 1) % suggestions.length;
  } else {
    nextIdx = (curIdx - 1 + suggestions.length) % suggestions.length;
  }
  const target = suggestions[nextIdx];
  setActiveGrammarId(view, target.id);
  return target;
}

export function clearGrammarSuggestions(view: EditorView): void {
  const cur = getGrammarState(view.state);
  if (cur.suggestions.length === 0 && cur.activeId === null) return;
  const action: GrammarMetaAction = { type: "clear" };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
}

function getSuggestionKind(s: GrammarSuggestion): "inline" | "block" | "reorder" {
  return s.kind ?? "inline";
}

function isPureInsertion(s: GrammarSuggestion): boolean {
  return getSuggestionKind(s) === "inline" && s.original === "" && s.from === s.to;
}

function findParagraphBounds(state: EditorState): { from: number; to: number } | null {
  const { $from } = state.selection;
  if ($from.parent.type.name !== "paragraph") return null;
  return {
    from: $from.start($from.depth),
    to: $from.end($from.depth),
  };
}

function mapSuggestionThroughTr(
  s: GrammarSuggestion,
  tr: Transaction,
  reorderMap?: ReorderShiftEntry[],
): GrammarSuggestion {
  if (!tr.docChanged) return s;

  const kind = getSuggestionKind(s);

  // If a paragraph reorder ran, translate inner suggestions directly by their
  // paragraph's exact delta so bold/italic marks and offsets stay intact.
  if (reorderMap && reorderMap.length > 0 && kind !== "reorder") {
    const entry = reorderMap.find(
      (r) => s.from >= r.oldFrom && s.to <= r.oldTo,
    );
    if (entry) {
      return {
        ...s,
        from: s.from + entry.delta,
        to: s.to + entry.delta,
      };
    }
  }

  if (isPureInsertion(s)) {
    const mapped = tr.mapping.map(s.from, 1);
    return { ...s, from: mapped, to: mapped };
  }

  const from = tr.mapping.map(s.from, 1);
  const to = tr.mapping.map(s.to, -1);

  if (kind === "reorder" && s.reorderItems) {
    return {
      ...s,
      from,
      to,
      reorderItems: s.reorderItems.map((item) => ({
        ...item,
        from: tr.mapping.map(item.from, 1),
        to: tr.mapping.map(item.to, -1),
      })),
    };
  }

  return { ...s, from, to };
}

function isSuggestionStillValid(
  s: GrammarSuggestion,
  doc: ProseMirrorNode,
): boolean {
  const size = doc.content.size;
  if (s.from < 0 || s.to > size) return false;

  const kind = getSuggestionKind(s);
  if (kind === "reorder") {
    if (!s.reorderItems || s.reorderItems.length < 2) return false;
    return s.reorderItems.every(
      (item) =>
        item.from >= s.from &&
        item.to <= s.to &&
        item.from < item.to &&
        doc.nodeAt(item.from) !== null,
    );
  }

  if (isPureInsertion(s)) {
    return s.from === s.to && s.replacement.length > 0;
  }

  if (s.from >= s.to) return false;

  if (kind === "block") {
    if (s.isMarkdownBlock) {
      return doc.textBetween(s.from, s.to, "\n\n").trim() === s.original.trim();
    }
    return doc.textBetween(s.from, s.to, "\n") === s.original;
  }

  return doc.textBetween(s.from, s.to, "\n") === s.original;
}

function getParseMarkdownFn(
  view: EditorView,
): ((markdown: string) => ProseMirrorNode | null) | undefined {
  const extPlugin = view.state.plugins.find(
    (p) => p.spec.key === grammarAssistPluginKey,
  ) as (Plugin<GrammarAssistState> & { __parseMarkdownRef?: GrammarAssistOptions["parseMarkdownRef"] }) | undefined;
  return extPlugin?.__parseMarkdownRef?.current ?? undefined;
}

function buildReorderTransaction(
  tr: Transaction,
  target: GrammarSuggestion,
  from: number,
  to: number,
): ReorderShiftEntry[] | null {
  if (!target.reorderItems || target.reorderItems.length < 2) return null;

  const doc = tr.doc;
  const sortedByOrig = [...target.reorderItems].sort((a, b) => a.from - b.from);
  const sortedByNew = [...target.reorderItems].sort((a, b) => a.newIndex - b.newIndex);

  // Verify every item lies inside [from, to], is non-overlapping, and gaps
  // between items contain only empty whitespace-only paragraph separators.
  const slicesByOrigIndex = new Map<number, Fragment>();
  const gapFragments: Fragment[] = [];

  let cursorCheck = from;
  for (let i = 0; i < sortedByOrig.length; i += 1) {
    const item = sortedByOrig[i];
    if (item.from < cursorCheck || item.to > to || item.from >= item.to) {
      return null;
    }
    if (item.from > cursorCheck) {
      const gapFrag = doc.slice(cursorCheck, item.from).content;
      if (gapFrag.textBetween(0, gapFrag.size, "").trim().length > 0) {
        return null;
      }
      gapFragments.push(gapFrag);
    } else if (i > 0) {
      gapFragments.push(Fragment.empty);
    }
    const content = doc.slice(item.from, item.to).content;
    if (content.size === 0) return null;
    slicesByOrigIndex.set(item.originalIndex, content);
    cursorCheck = item.to;
  }
  if (cursorCheck !== to) return null;

  // Assemble reordered slices interleaved with the original gap separators.
  const mergedFragments: Fragment[] = [];
  const reorderMap: ReorderShiftEntry[] = [];
  let cursor = from;

  for (let i = 0; i < sortedByNew.length; i += 1) {
    const item = sortedByNew[i];
    const frag = slicesByOrigIndex.get(item.originalIndex);
    if (!frag) return null;
    reorderMap.push({
      oldFrom: item.from,
      oldTo: item.to,
      delta: cursor - item.from,
    });
    mergedFragments.push(frag);
    cursor += frag.size;

    if (i < gapFragments.length) {
      const gap = gapFragments[i];
      if (gap.size > 0) {
        mergedFragments.push(gap);
        cursor += gap.size;
      }
    }
  }

  let combined = Fragment.empty;
  for (const f of mergedFragments) {
    combined = combined.append(f);
  }
  tr.replaceWith(from, to, combined);
  return reorderMap;
}

function applySingleOnTransaction(
  tr: Transaction,
  target: GrammarSuggestion,
  parseMarkdown?: (markdown: string) => ProseMirrorNode | null,
): { applied: boolean; reorderMap?: ReorderShiftEntry[] } {
  const kind = getSuggestionKind(target);
  const size = tr.doc.content.size;
  if (target.from < 0 || target.to > size) return { applied: false };

  if (kind === "reorder") {
    const reorderMap = buildReorderTransaction(
      tr,
      target,
      target.from,
      target.to,
    );
    return reorderMap ? { applied: true, reorderMap } : { applied: false };
  }

  if (kind === "block") {
    if ((target.isMarkdownBlock || target.replacement.includes("\n")) && parseMarkdown) {
      try {
        const parsed = parseMarkdown(target.replacement);
        if (parsed && parsed.content.size > 0) {
          tr.replaceWith(target.from, target.to, parsed.content);
          return { applied: true };
        }
      } catch {
        // Fallback to plain text replacement below
      }
    }
    tr.insertText(target.replacement, target.from, target.to);
    return { applied: true };
  }

  // Inline edit (replace, pure delete, pure insert)
  if (target.replacement === "") {
    if (target.from < target.to) {
      tr.delete(target.from, target.to);
      return { applied: true };
    }
    return { applied: false };
  }

  tr.insertText(target.replacement, target.from, target.to);
  return { applied: true };
}

/**
 * Apply the specified or active suggestion (or first suggestion in the
 * current paragraph) as a single undoable ProseMirror transaction.
 */
export function applyGrammarSuggestion(
  view: EditorView,
  id?: string,
): GrammarSuggestion | null {
  const cur = getGrammarState(view.state);
  let target = id
    ? cur.suggestions.find((s) => s.id === id) ?? null
    : getActiveGrammarSuggestion(view.state);

  if (!target && cur.suggestions.length > 0) {
    const para = findParagraphBounds(view.state);
    if (para) {
      target =
        cur.suggestions.find(
          (s) => s.from >= para.from && s.to <= para.to,
        ) ?? null;
    }
  }

  if (!target) return null;
  if (!isSuggestionStillValid(target, view.state.doc)) return null;

  const tr = view.state.tr;
  closeHistory(tr);
  const parseMarkdown = getParseMarkdownFn(view);
  const { applied, reorderMap } = applySingleOnTransaction(
    tr,
    target,
    parseMarkdown,
  );
  if (!applied) return null;

  const action: GrammarMetaAction = {
    type: "remove",
    id: target.id,
    advanceNext: true,
    reorderMap,
  };
  tr.setMeta(grammarAssistPluginKey, action);
  view.dispatch(tr);
  view.dispatch(closeHistory(view.state.tr));
  return target;
}

/**
 * Dismiss the specified or active suggestion without altering document text.
 */
export function dismissGrammarSuggestion(
  view: EditorView,
  id?: string,
): GrammarSuggestion | null {
  const cur = getGrammarState(view.state);
  const target = id
    ? cur.suggestions.find((s) => s.id === id) ?? null
    : getActiveGrammarSuggestion(view.state);
  if (!target) return null;

  const action: GrammarMetaAction = {
    type: "remove",
    id: target.id,
    advanceNext: false,
  };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
  return target;
}

/**
 * Apply pending non-overlapping suggestions (all or filtered by `filterIds`)
 * in a single atomic, undoable ProseMirror transaction. Reorder operations
 * execute after inline/block edits on the same transaction using mapped ranges.
 */
export function applyAllGrammarSuggestions(
  view: EditorView,
  filterIds?: ReadonlySet<string>,
): number {
  const cur = getGrammarState(view.state);
  if (cur.suggestions.length === 0) return 0;

  const selected = cur.suggestions.filter(
    (s) =>
      (!filterIds || filterIds.has(s.id)) &&
      isSuggestionStillValid(s, view.state.doc),
  );
  if (selected.length === 0) return 0;

  const reorders = selected.filter((s) => getSuggestionKind(s) === "reorder");
  const edits = selected
    .filter((s) => getSuggestionKind(s) !== "reorder")
    .sort((a, b) => b.from - a.from || b.to - a.to);

  let tr = view.state.tr;
  closeHistory(tr);
  const parseMarkdown = getParseMarkdownFn(view);
  let lastFrom = Infinity;
  const appliedIds = new Set<string>();

  for (const s of edits) {
    if (s.to > lastFrom) continue;
    const { applied } = applySingleOnTransaction(tr, s, parseMarkdown);
    if (applied) {
      lastFrom = s.from;
      appliedIds.add(s.id);
    }
  }

  let lastReorderMap: ReorderShiftEntry[] | undefined;
  const sortedReorders = [...reorders].sort((a, b) => b.from - a.from);
  for (const r of sortedReorders) {
    const mapped = mapSuggestionThroughTr(r, tr);
    if (!isSuggestionStillValid(mapped, tr.doc)) continue;
    const { applied, reorderMap } = applySingleOnTransaction(
      tr,
      mapped,
      parseMarkdown,
    );
    if (applied) {
      appliedIds.add(r.id);
      lastReorderMap = reorderMap;
    }
  }

  if (appliedIds.size === 0) return 0;

  const action: GrammarMetaAction =
    appliedIds.size === cur.suggestions.length
      ? { type: "clear" }
      : { type: "removeMany", ids: appliedIds, reorderMap: lastReorderMap };
  tr.setMeta(grammarAssistPluginKey, action);
  view.dispatch(tr);
  view.dispatch(closeHistory(view.state.tr));
  return appliedIds.size;
}

function createWidgetActionButtons(id: string, acceptLabel = "Accept") {
  const actions = document.createElement("span");
  actions.className = "track-widget-actions";

  const acceptBtn = document.createElement("button");
  acceptBtn.type = "button";
  acceptBtn.className = "track-widget-btn track-widget-btn-accept";
  acceptBtn.textContent = `✓ ${acceptLabel}`;
  acceptBtn.setAttribute("data-track-action", "accept");
  acceptBtn.setAttribute("data-grammar-id", id);
  acceptBtn.setAttribute("data-testid", "track-widget-accept");
  acceptBtn.addEventListener("mousedown", (e) => e.preventDefault());

  const rejectBtn = document.createElement("button");
  rejectBtn.type = "button";
  rejectBtn.className = "track-widget-btn track-widget-btn-reject";
  rejectBtn.textContent = "✕ Reject";
  rejectBtn.setAttribute("data-track-action", "reject");
  rejectBtn.setAttribute("data-grammar-id", id);
  rejectBtn.setAttribute("data-testid", "track-widget-reject");
  rejectBtn.addEventListener("mousedown", (e) => e.preventDefault());

  actions.append(acceptBtn, rejectBtn);
  return actions;
}

function createInlineInsWidget(s: GrammarSuggestion, isActive: boolean): HTMLElement {
  const span = document.createElement("span");
  span.className = [
    "track-change-ins",
    isActive ? "track-change-ins-active" : "",
  ]
    .filter(Boolean)
    .join(" ");
  span.setAttribute("contenteditable", "false");
  span.setAttribute("data-grammar-id", s.id);
  span.setAttribute("data-grammar-category", s.category);
  span.setAttribute("data-testid", "track-change-ins");
  span.textContent = s.replacement;
  span.addEventListener("mousedown", (e) => e.preventDefault());
  return span;
}

function createBlockWidget(s: GrammarSuggestion, isActive: boolean): HTMLElement {
  const card = document.createElement("div");
  card.className = [
    "track-block-widget",
    isActive ? "track-block-widget-active" : "",
  ]
    .filter(Boolean)
    .join(" ");
  card.setAttribute("contenteditable", "false");
  card.setAttribute("data-grammar-id", s.id);
  card.setAttribute("data-testid", "track-block-widget");
  card.addEventListener("mousedown", (e) => e.preventDefault());

  const header = document.createElement("div");
  header.className = "track-widget-header";

  const badge = document.createElement("span");
  badge.className = "track-widget-badge track-widget-badge-rewrite";
  badge.textContent = s.presetLabel ? `Rewrite · ${s.presetLabel}` : "Rewrite";

  header.append(badge, createWidgetActionButtons(s.id, "Accept"));

  const body = document.createElement("div");
  body.className = "track-block-widget-body";
  body.textContent = s.replacement;

  card.append(header, body);
  return card;
}

function createReorderBadgeWidget(
  id: string,
  originalIndex: number,
  newIndex: number,
): HTMLElement {
  const badge = document.createElement("span");
  badge.className = "track-reorder-badge";
  badge.setAttribute("contenteditable", "false");
  badge.setAttribute("data-grammar-id", id);
  const arrow = newIndex < originalIndex ? "↑" : "↓";
  badge.textContent = `${arrow} #${newIndex + 1}`;
  badge.addEventListener("mousedown", (e) => e.preventDefault());
  return badge;
}

function createReorderWidget(s: GrammarSuggestion, isActive: boolean): HTMLElement {
  const card = document.createElement("div");
  card.className = [
    "track-reorder-widget",
    isActive ? "track-reorder-widget-active" : "",
  ]
    .filter(Boolean)
    .join(" ");
  card.setAttribute("contenteditable", "false");
  card.setAttribute("data-grammar-id", s.id);
  card.setAttribute("data-testid", "track-reorder-widget");
  card.addEventListener("mousedown", (e) => e.preventDefault());

  const header = document.createElement("div");
  header.className = "track-widget-header";

  const badge = document.createElement("span");
  badge.className = "track-widget-badge track-widget-badge-reorder";
  badge.textContent = `Reorder · ${s.original} → ${s.replacement}`;

  header.append(badge, createWidgetActionButtons(s.id, "Accept Reorder"));

  const list = document.createElement("div");
  list.className = "track-reorder-widget-list";
  const items = [...(s.reorderItems ?? [])].sort((a, b) => a.newIndex - b.newIndex);
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "track-reorder-widget-row";
    const moved = item.originalIndex !== item.newIndex;
    const tag = document.createElement("span");
    tag.className = "track-reorder-row-tag";
    tag.textContent = moved
      ? `#${item.originalIndex + 1}→#${item.newIndex + 1}`
      : `#${item.newIndex + 1}`;
    const preview = document.createElement("span");
    preview.className = "track-reorder-row-preview";
    preview.textContent = item.preview;
    row.append(tag, preview);
    list.append(row);
  }

  card.append(header, list);
  return card;
}

export const GrammarAssist = Extension.create<GrammarAssistOptions>({
  name: "grammarAssist",

  addOptions() {
    return {
      onDismissRef: null,
      parseMarkdownRef: null,
    };
  },

  addProseMirrorPlugins() {
    const extensionOptions = this.options;

    const plugin = new Plugin<GrammarAssistState>({
      key: grammarAssistPluginKey,

      state: {
        init: () => EMPTY_STATE,

        apply(tr, value): GrammarAssistState {
          const meta = tr.getMeta(grammarAssistPluginKey) as
            | GrammarMetaAction
            | undefined;

          if (meta) {
            if (meta.type === "clear") {
              return {
                suggestions: [],
                activeId: null,
                displayMode: value.displayMode,
              };
            }

            if (meta.type === "setDisplayMode") {
              return { ...value, displayMode: meta.displayMode };
            }

            if (meta.type === "setActive") {
              const exists =
                meta.id !== null &&
                value.suggestions.some((s) => s.id === meta.id);
              return {
                ...value,
                activeId: exists ? meta.id : null,
              };
            }

            if (meta.type === "replaceAll") {
              const limited = meta.suggestions
                .slice()
                .sort((a, b) => a.from - b.from)
                .slice(0, MAX_STORED_SUGGESTIONS);
              return {
                suggestions: limited,
                activeId:
                  meta.activateFirst && limited.length > 0
                    ? limited[0].id
                    : null,
                displayMode: meta.displayMode ?? value.displayMode,
              };
            }

            if (meta.type === "remove") {
              const removed = value.suggestions.find((s) => s.id === meta.id);
              const remaining = value.suggestions
                .filter((s) => s.id !== meta.id)
                .map((s) => mapSuggestionThroughTr(s, tr, meta.reorderMap))
                .filter((s) => isSuggestionStillValid(s, tr.doc));

              let nextActive: string | null = null;
              if (meta.advanceNext && removed && remaining.length > 0) {
                const nearby =
                  remaining.find(
                    (s) =>
                      s.from >= removed.from &&
                      s.from - removed.from <= 250,
                  ) ??
                  remaining.find(
                    (s) => Math.abs(s.from - removed.from) <= 250,
                  );
                nextActive = nearby ? nearby.id : null;
              } else if (
                value.activeId &&
                value.activeId !== meta.id &&
                remaining.some((s) => s.id === value.activeId)
              ) {
                nextActive = value.activeId;
              }

              return {
                ...value,
                suggestions: remaining,
                activeId: nextActive,
              };
            }

            if (meta.type === "removeMany") {
              const remaining = value.suggestions
                .filter((s) => !meta.ids.has(s.id))
                .map((s) => mapSuggestionThroughTr(s, tr, meta.reorderMap))
                .filter((s) => isSuggestionStillValid(s, tr.doc));

              const nextActive =
                value.activeId && remaining.some((s) => s.id === value.activeId)
                  ? value.activeId
                  : remaining[0]?.id ?? null;

              return {
                ...value,
                suggestions: remaining,
                activeId: nextActive,
              };
            }

            if (meta.type === "merge") {
              const kept = value.suggestions.filter(
                (s) => s.to <= meta.rangeFrom || s.from >= meta.rangeTo,
              );
              const merged = [...kept, ...meta.suggestions]
                .sort((a, b) => a.from - b.from)
                .slice(-MAX_STORED_SUGGESTIONS);

              let nextActive = value.activeId;
              if (meta.activateFirst && meta.suggestions.length > 0) {
                nextActive = meta.suggestions[0].id;
              } else if (
                nextActive &&
                !merged.some((s) => s.id === nextActive)
              ) {
                nextActive = null;
              }

              return {
                suggestions: merged,
                activeId: nextActive,
                displayMode: meta.displayMode ?? value.displayMode,
              };
            }
          }

          let nextSuggestions = value.suggestions;
          let nextActiveId = value.activeId;

          if (tr.docChanged && nextSuggestions.length > 0) {
            nextSuggestions = nextSuggestions
              .map((s) => mapSuggestionThroughTr(s, tr))
              .filter((s) => isSuggestionStillValid(s, tr.doc));

            if (
              nextActiveId &&
              !nextSuggestions.some((s) => s.id === nextActiveId)
            ) {
              nextActiveId = null;
            }
          }

          if (tr.selectionSet && nextSuggestions.length > 0) {
            if (!tr.selection.empty) {
              nextActiveId = null;
            } else {
              const pos = tr.selection.from;
              const inside = nextSuggestions.find(
                (s) => pos >= s.from && pos <= s.to,
              );
              if (inside) {
                nextActiveId = inside.id;
              } else if (nextActiveId) {
                const active = nextSuggestions.find(
                  (s) => s.id === nextActiveId,
                );
                if (!active || Math.abs(pos - active.to) > 220) {
                  nextActiveId = null;
                }
              }
            }
          }

          if (
            nextSuggestions === value.suggestions &&
            nextActiveId === value.activeId
          ) {
            return value;
          }

          return {
            ...value,
            suggestions: nextSuggestions,
            activeId: nextActiveId,
          };
        },
      },

      props: {
        decorations(state) {
          const cur = grammarAssistPluginKey.getState(state);
          if (!cur || cur.suggestions.length === 0) {
            return DecorationSet.empty;
          }

          const isTrackMode = cur.displayMode === "track";
          const decos: Decoration[] = [];
          const docSize = state.doc.content.size;

          for (const s of cur.suggestions) {
            if (s.from < 0 || s.to > docSize) continue;
            const isActive = s.id === cur.activeId;
            const kind = getSuggestionKind(s);

            if (kind === "reorder") {
              if (s.from >= s.to) continue;
              const items = s.reorderItems ?? [];
              for (const item of items) {
                if (item.from < 0 || item.to > docSize || item.from >= item.to) {
                  continue;
                }
                const moved = item.originalIndex !== item.newIndex;
                if (moved) {
                  decos.push(
                    Decoration.node(item.from, item.to, {
                      class: [
                        "track-reorder-node",
                        isActive ? "track-reorder-node-active" : "",
                      ]
                        .filter(Boolean)
                        .join(" "),
                      "data-grammar-id": s.id,
                      "data-grammar-category": s.category,
                    }),
                  );
                  if (item.from + 1 <= item.to) {
                    decos.push(
                      Decoration.widget(
                        item.from + 1,
                        () =>
                          createReorderBadgeWidget(
                            s.id,
                            item.originalIndex,
                            item.newIndex,
                          ),
                        { side: -1, key: `rbadge:${s.id}:${item.originalIndex}` },
                      ),
                    );
                  }
                }
              }

              decos.push(
                Decoration.widget(
                  s.from,
                  () => createReorderWidget(s, isActive),
                  { side: -1, key: `reo:${s.id}:${isActive ? 1 : 0}` },
                ),
              );
              continue;
            }

            if (kind === "block") {
              if (s.from >= s.to) continue;
              let markedBlockNode = false;
              state.doc.nodesBetween(s.from, s.to, (node, pos) => {
                if (
                  node.isBlock &&
                  pos >= s.from &&
                  pos + node.nodeSize <= s.to
                ) {
                  markedBlockNode = true;
                  decos.push(
                    Decoration.node(pos, pos + node.nodeSize, {
                      class: [
                        "track-block-original",
                        isActive ? "track-block-original-active" : "",
                      ]
                        .filter(Boolean)
                        .join(" "),
                      "data-grammar-id": s.id,
                      "data-grammar-category": s.category,
                    }),
                  );
                  return false;
                }
                return true;
              });
              if (!markedBlockNode) {
                decos.push(
                  Decoration.inline(s.from, s.to, {
                    class: [
                      "grammar-error-underline",
                      "grammar-underline-rewrite",
                      isTrackMode ? "track-change-del" : "",
                      isActive ? "grammar-error-underline-active" : "",
                    ]
                      .filter(Boolean)
                      .join(" "),
                    "data-grammar-id": s.id,
                    "data-grammar-category": s.category,
                    "data-testid": "grammar-underline",
                  }),
                );
              }
              decos.push(
                Decoration.widget(
                  s.to,
                  () => createBlockWidget(s, isActive),
                  { side: 1, key: `blk:${s.id}:${isActive ? 1 : 0}` },
                ),
              );
              continue;
            }

            // Inline suggestion: pure insertion
            if (isPureInsertion(s)) {
              if (isTrackMode) {
                decos.push(
                  Decoration.widget(
                    s.from,
                    () => createInlineInsWidget(s, isActive),
                    { side: 1, key: `ins:${s.id}:${isActive ? 1 : 0}` },
                  ),
                );
              }
              continue;
            }

            if (s.from >= s.to) continue;

            // Inline replace / delete
            decos.push(
              Decoration.inline(s.from, s.to, {
                class: [
                  "grammar-error-underline",
                  `grammar-underline-${s.category}`,
                  isTrackMode ? "track-change-del" : "",
                  isActive ? "grammar-error-underline-active" : "",
                ]
                  .filter(Boolean)
                  .join(" "),
                "data-grammar-id": s.id,
                "data-grammar-category": s.category,
                "data-testid": "grammar-underline",
              }),
            );

            if (isTrackMode && s.replacement.length > 0) {
              decos.push(
                Decoration.widget(
                  s.to,
                  () => createInlineInsWidget(s, isActive),
                  { side: 1, key: `ins:${s.id}:${isActive ? 1 : 0}` },
                ),
              );
            }
          }

          return DecorationSet.create(state.doc, decos);
        },

        handleDOMEvents: {
          click(view, event) {
            const target = event.target as HTMLElement | null;
            const actionEl = target?.closest?.("[data-track-action]");
            if (actionEl) {
              const id = actionEl.getAttribute("data-grammar-id") ?? undefined;
              const action = actionEl.getAttribute("data-track-action");
              if (action === "accept") {
                applyGrammarSuggestion(view, id);
                event.preventDefault();
                return true;
              }
              if (action === "reject") {
                const dismissed = dismissGrammarSuggestion(view, id);
                if (dismissed) {
                  extensionOptions.onDismissRef?.current?.(dismissed);
                }
                event.preventDefault();
                return true;
              }
            }

            const el = target?.closest?.("[data-grammar-id]");
            const id = el?.getAttribute("data-grammar-id");
            if (id) {
              setActiveGrammarId(view, id);
            }
            return false;
          },
        },

        handleKeyDown(view, event) {
          if (view.composing) return false;

          // Option + Enter: apply active (or current-paragraph) suggestion
          if (
            event.altKey &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.shiftKey &&
            event.key === "Enter"
          ) {
            if (applyGrammarSuggestion(view)) {
              event.preventDefault();
              return true;
            }
            return false;
          }

          // Option + ] / [: navigate between suggestions
          if (
            event.altKey &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.shiftKey &&
            (event.key === "]" || event.key === "[")
          ) {
            if (getGrammarState(view.state).suggestions.length > 0) {
              navigateGrammarSuggestion(
                view,
                event.key === "]" ? "next" : "prev",
              );
              event.preventDefault();
              return true;
            }
          }

          // Esc: dismiss active pill
          if (event.key === "Escape") {
            if (hasActiveGrammarPill(view.state)) {
              const dismissed = dismissGrammarSuggestion(view);
              if (dismissed) {
                extensionOptions.onDismissRef?.current?.(dismissed);
              }
              event.preventDefault();
              return true;
            }
            return false;
          }

          return false;
        },
      },
    }) as Plugin<GrammarAssistState> & {
      __parseMarkdownRef?: GrammarAssistOptions["parseMarkdownRef"];
    };
    plugin.__parseMarkdownRef = extensionOptions.parseMarkdownRef;

    return [plugin];
  },
});

export default GrammarAssist;
