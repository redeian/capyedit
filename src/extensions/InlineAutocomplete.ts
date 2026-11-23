import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { MIN_AUTO_PREFIX_NON_WS, takeNextWord } from "../lib/writingAutocomplete";

export interface GhostTextState {
  text: string;
  pos: number;
  status: "idle" | "loading" | "showing";
}

type GhostMetaAction =
  | { type: "loading"; pos: number }
  | { type: "suggest"; text: string; pos: number }
  | { type: "clear" };

export interface InlineAutocompleteOptions {
  onManualTriggerRef: { current?: () => void } | null;
  onAbortRef: { current?: () => void } | null;
}

const IDLE_STATE: GhostTextState = { text: "", pos: 0, status: "idle" };

export const inlineAutocompletePluginKey = new PluginKey<GhostTextState>(
  "inlineAutocomplete",
);

export function getGhostState(state: EditorState): GhostTextState {
  return inlineAutocompletePluginKey.getState(state) ?? IDLE_STATE;
}

export function hasShowingGhost(state: EditorState): boolean {
  const ghost = getGhostState(state);
  return ghost.status === "showing" && ghost.text.length > 0;
}

export function hasActiveGhost(state: EditorState): boolean {
  return getGhostState(state).status !== "idle";
}

export function setGhostLoading(view: EditorView, pos: number): void {
  const action: GhostMetaAction = { type: "loading", pos };
  view.dispatch(view.state.tr.setMeta(inlineAutocompletePluginKey, action));
}

export function setGhostSuggestion(
  view: EditorView,
  text: string,
  pos: number,
): void {
  const action: GhostMetaAction = text
    ? { type: "suggest", text, pos }
    : { type: "clear" };
  view.dispatch(view.state.tr.setMeta(inlineAutocompletePluginKey, action));
}

export function clearGhostSuggestion(view: EditorView): boolean {
  if (!hasActiveGhost(view.state)) return false;
  const action: GhostMetaAction = { type: "clear" };
  view.dispatch(view.state.tr.setMeta(inlineAutocompletePluginKey, action));
  return true;
}

/**
 * Accept the entire active ghost suggestion into the document in one transaction.
 */
export function acceptFullGhost(view: EditorView): boolean {
  const ghost = getGhostState(view.state);
  if (ghost.status !== "showing" || !ghost.text) return false;
  const pos = Math.min(ghost.pos, view.state.doc.content.size);
  const action: GhostMetaAction = { type: "clear" };
  const tr = view.state.tr
    .insertText(ghost.text, pos)
    .setMeta(inlineAutocompletePluginKey, action);
  view.dispatch(tr);
  return true;
}

/**
 * Accept leading whitespace plus the next word/segment of the active ghost suggestion.
 */
export function acceptNextGhostWord(view: EditorView): boolean {
  const ghost = getGhostState(view.state);
  if (ghost.status !== "showing" || !ghost.text) return false;

  const { chunk, rest } = takeNextWord(ghost.text);
  if (!chunk) return false;

  const pos = Math.min(ghost.pos, view.state.doc.content.size);
  const nextMeta: GhostMetaAction = rest
    ? { type: "suggest", text: rest, pos: pos + chunk.length }
    : { type: "clear" };

  const tr = view.state.tr
    .insertText(chunk, pos)
    .setMeta(inlineAutocompletePluginKey, nextMeta);
  view.dispatch(tr);
  return true;
}

/**
 * Determine whether inline autocomplete is allowed to trigger at the current cursor state.
 */
export function canAutoTriggerAt(state: EditorState, manual = false): boolean {
  if (!state.selection.empty) return false;

  const { $from } = state.selection;
  if ($from.parent.type.name !== "paragraph") return false;

  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (name === "codeBlock" || name === "mermaidBlock") {
      return false;
    }
  }

  const textBefore = state.doc.textBetween(0, $from.pos, "\n");
  const nonWsCount = textBefore.replace(/\s/g, "").length;
  if (manual) {
    if (nonWsCount < 1) return false;
    return true;
  }

  if (nonWsCount < MIN_AUTO_PREFIX_NON_WS) return false;

  const textAfterInBlock = $from.parent.textContent.slice($from.parentOffset);
  if (
    textAfterInBlock.length > 0 &&
    !/^\s|^[.,;:!?)}\]"']/.test(textAfterInBlock)
  ) {
    return false;
  }

  return true;
}

function createGhostSpan(text: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = "inline-ghost-text";
  span.setAttribute("data-testid", "inline-ghost-text");
  span.setAttribute("aria-hidden", "true");
  span.textContent = text;
  return span;
}

export const InlineAutocomplete = Extension.create<InlineAutocompleteOptions>({
  name: "inlineAutocomplete",

  addOptions() {
    return {
      onManualTriggerRef: null,
      onAbortRef: null,
    };
  },

  addProseMirrorPlugins() {
    const extensionOptions = this.options;

    return [
      new Plugin<GhostTextState>({
        key: inlineAutocompletePluginKey,

        state: {
          init: () => IDLE_STATE,

          apply(tr, value): GhostTextState {
            const meta = tr.getMeta(inlineAutocompletePluginKey) as
              | GhostMetaAction
              | undefined;
            if (meta) {
              if (meta.type === "loading") {
                return { text: "", pos: meta.pos, status: "loading" };
              }
              if (meta.type === "suggest") {
                return meta.text
                  ? { text: meta.text, pos: meta.pos, status: "showing" }
                  : IDLE_STATE;
              }
              return IDLE_STATE;
            }

            if (tr.docChanged) {
              // Type-ahead prefix matching: if the user inserts text at `value.pos`
              // that matches the start of the active ghost suggestion, consume that prefix.
              if (
                value.status === "showing" &&
                value.text.length > 0 &&
                tr.steps.length === 1 &&
                tr.steps[0] instanceof ReplaceStep
              ) {
                const step = tr.steps[0];
                if (
                  step.from === value.pos &&
                  step.to === value.pos &&
                  step.slice.openStart === 0 &&
                  step.slice.openEnd === 0
                ) {
                  const inserted = step.slice.content.textBetween(
                    0,
                    step.slice.content.size,
                    "\n",
                  );
                  if (inserted.length > 0 && value.text.startsWith(inserted)) {
                    const rest = value.text.slice(inserted.length);
                    return rest.length > 0
                      ? {
                          text: rest,
                          pos: value.pos + inserted.length,
                          status: "showing",
                        }
                      : IDLE_STATE;
                  }
                }
              }
              return IDLE_STATE;
            }

            if (tr.selectionSet && value.status !== "idle") {
              if (!tr.selection.empty || tr.selection.from !== value.pos) {
                return IDLE_STATE;
              }
            }

            return value;
          },
        },

        props: {
          decorations(state) {
            const ghost = inlineAutocompletePluginKey.getState(state);
            if (
              !ghost ||
              ghost.status !== "showing" ||
              !ghost.text ||
              ghost.pos < 0 ||
              ghost.pos > state.doc.content.size
            ) {
              return DecorationSet.empty;
            }

            const widget = Decoration.widget(
              ghost.pos,
              () => createGhostSpan(ghost.text),
              {
                side: 1,
                key: `ghost-${ghost.pos}-${ghost.text}`,
              },
            );
            return DecorationSet.create(state.doc, [widget]);
          },

          handleKeyDown(view, event) {
            if (view.composing) return false;

            // Tab (without modifiers): accept full ghost text when showing
            if (
              event.key === "Tab" &&
              !event.shiftKey &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.altKey
            ) {
              if (acceptFullGhost(view)) {
                event.preventDefault();
                return true;
              }
              return false;
            }

            // Option + Right Arrow: accept next word/segment
            if (
              event.altKey &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.shiftKey &&
              event.key === "ArrowRight"
            ) {
              if (acceptNextGhostWord(view)) {
                event.preventDefault();
                return true;
              }
              return false;
            }

            // Option + Space (use event.code because macOS produces NBSP in event.key)
            if (
              event.altKey &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.shiftKey &&
              event.code === "Space"
            ) {
              event.preventDefault();
              extensionOptions.onManualTriggerRef?.current?.();
              return true;
            }

            // Esc: dismiss active ghost suggestion or cancel loading
            if (event.key === "Escape") {
              if (clearGhostSuggestion(view)) {
                extensionOptions.onAbortRef?.current?.();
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

export default InlineAutocomplete;
