import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { GrammarSuggestion } from "../lib/grammarAssist";

export interface GrammarAssistState {
  suggestions: GrammarSuggestion[];
  activeId: string | null;
}

type GrammarMetaAction =
  | {
      type: "merge";
      rangeFrom: number;
      rangeTo: number;
      suggestions: GrammarSuggestion[];
      activateFirst: boolean;
    }
  | { type: "setActive"; id: string | null }
  | { type: "remove"; id: string; advanceNext?: boolean }
  | { type: "removeMany"; ids: ReadonlySet<string> }
  | { type: "clear" };

export interface GrammarAssistOptions {
  onDismissRef: { current?: (suggestion: GrammarSuggestion) => void } | null;
}

const EMPTY_STATE: GrammarAssistState = { suggestions: [], activeId: null };
const MAX_STORED_SUGGESTIONS = 80;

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
): void {
  const action: GrammarMetaAction = {
    type: "merge",
    rangeFrom,
    rangeTo,
    suggestions,
    activateFirst,
  };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
}

export function setActiveGrammarId(
  view: EditorView,
  id: string | null,
): void {
  const action: GrammarMetaAction = { type: "setActive", id };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
}

export function clearGrammarSuggestions(view: EditorView): void {
  const cur = getGrammarState(view.state);
  if (cur.suggestions.length === 0 && cur.activeId === null) return;
  const action: GrammarMetaAction = { type: "clear" };
  view.dispatch(view.state.tr.setMeta(grammarAssistPluginKey, action));
}

function findParagraphBounds(state: EditorState): { from: number; to: number } | null {
  const { $from } = state.selection;
  if ($from.parent.type.name !== "paragraph") return null;
  return {
    from: $from.start($from.depth),
    to: $from.end($from.depth),
  };
}

/**
 * Apply the specified or active grammar suggestion (or first suggestion in the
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
  if (target.from < 0 || target.to > view.state.doc.content.size) return null;

  const action: GrammarMetaAction = {
    type: "remove",
    id: target.id,
    advanceNext: true,
  };
  const tr = view.state.tr
    .insertText(target.replacement, target.from, target.to)
    .setMeta(grammarAssistPluginKey, action);
  view.dispatch(tr);
  return target;
}

/**
 * Dismiss the specified or active grammar suggestion without altering document text.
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
 * Apply pending non-overlapping grammar/style suggestions (all or filtered by `filterIds`)
 * in a single atomic, undoable ProseMirror transaction.
 */
export function applyAllGrammarSuggestions(
  view: EditorView,
  filterIds?: ReadonlySet<string>,
): number {
  const cur = getGrammarState(view.state);
  if (cur.suggestions.length === 0) return 0;

  const valid = cur.suggestions
    .filter(
      (s) =>
        (!filterIds || filterIds.has(s.id)) &&
        s.from >= 0 &&
        s.to <= view.state.doc.content.size &&
        s.from < s.to &&
        view.state.doc.textBetween(s.from, s.to, "\n") === s.original,
    )
    .sort((a, b) => b.from - a.from);

  if (valid.length === 0) return 0;

  let tr = view.state.tr;
  let lastFrom = Infinity;
  const appliedIds = new Set<string>();

  for (const s of valid) {
    if (s.to > lastFrom) continue;
    tr = tr.insertText(s.replacement, s.from, s.to);
    lastFrom = s.from;
    appliedIds.add(s.id);
  }

  if (appliedIds.size === 0) return 0;

  const action: GrammarMetaAction =
    appliedIds.size === cur.suggestions.length
      ? { type: "clear" }
      : { type: "removeMany", ids: appliedIds };
  tr.setMeta(grammarAssistPluginKey, action);
  view.dispatch(tr);
  return appliedIds.size;
}

export const GrammarAssist = Extension.create<GrammarAssistOptions>({
  name: "grammarAssist",

  addOptions() {
    return {
      onDismissRef: null,
    };
  },

  addProseMirrorPlugins() {
    const extensionOptions = this.options;

    return [
      new Plugin<GrammarAssistState>({
        key: grammarAssistPluginKey,

        state: {
          init: () => EMPTY_STATE,

          apply(tr, value): GrammarAssistState {
            const meta = tr.getMeta(grammarAssistPluginKey) as
              | GrammarMetaAction
              | undefined;

            if (meta) {
              if (meta.type === "clear") {
                return EMPTY_STATE;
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

              if (meta.type === "remove") {
                const removed = value.suggestions.find((s) => s.id === meta.id);
                const remaining = value.suggestions
                  .filter((s) => s.id !== meta.id)
                  .map((s) => {
                    if (!tr.docChanged) return s;
                    const from = tr.mapping.map(s.from, 1);
                    const to = tr.mapping.map(s.to, -1);
                    return { ...s, from, to };
                  })
                  .filter(
                    (s) =>
                      s.from < s.to &&
                      s.to <= tr.doc.content.size &&
                      tr.doc.textBetween(s.from, s.to, "\n") === s.original,
                  );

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
                  suggestions: remaining,
                  activeId: nextActive,
                };
              }

              if (meta.type === "removeMany") {
                const remaining = value.suggestions
                  .filter((s) => !meta.ids.has(s.id))
                  .map((s) => {
                    if (!tr.docChanged) return s;
                    const from = tr.mapping.map(s.from, 1);
                    const to = tr.mapping.map(s.to, -1);
                    return { ...s, from, to };
                  })
                  .filter(
                    (s) =>
                      s.from < s.to &&
                      s.to <= tr.doc.content.size &&
                      tr.doc.textBetween(s.from, s.to, "\n") === s.original,
                  );

                const nextActive =
                  value.activeId && remaining.some((s) => s.id === value.activeId)
                    ? value.activeId
                    : remaining[0]?.id ?? null;

                return {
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
                };
              }
            }

            let nextSuggestions = value.suggestions;
            let nextActiveId = value.activeId;

            if (tr.docChanged && nextSuggestions.length > 0) {
              nextSuggestions = nextSuggestions
                .map((s) => ({
                  ...s,
                  from: tr.mapping.map(s.from, 1),
                  to: tr.mapping.map(s.to, -1),
                }))
                .filter(
                  (s) =>
                    s.from < s.to &&
                    s.to <= tr.doc.content.size &&
                    tr.doc.textBetween(s.from, s.to, "\n") === s.original,
                );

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

            const decos: Decoration[] = [];
            for (const s of cur.suggestions) {
              if (s.from < 0 || s.to > state.doc.content.size || s.from >= s.to) {
                continue;
              }
              const isActive = s.id === cur.activeId;
              decos.push(
                Decoration.inline(s.from, s.to, {
                  class: [
                    "grammar-error-underline",
                    `grammar-underline-${s.category}`,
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
            return DecorationSet.create(state.doc, decos);
          },

          handleDOMEvents: {
            click(view, event) {
              const target = event.target as HTMLElement | null;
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

            // Option + Enter: apply active (or current-paragraph) grammar fix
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

            // Esc: dismiss active grammar pill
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
      }),
    ];
  },
});

export default GrammarAssist;
