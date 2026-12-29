import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

interface SelectionHighlightState {
  focused: boolean;
  decorations: DecorationSet;
}

interface SelectionHighlightMeta {
  focused: boolean;
}

export const selectionHighlightPluginKey = new PluginKey<SelectionHighlightState>(
  "selectionHighlight",
);

function buildInactiveSelectionDecorations(
  state: EditorState,
  focused: boolean,
): DecorationSet {
  if (focused || state.selection.empty || state.selection instanceof NodeSelection) {
    return DecorationSet.empty;
  }

  return DecorationSet.create(state.doc, [
    Decoration.inline(state.selection.from, state.selection.to, {
      class: "editor-inactive-selection",
      "data-testid": "editor-inactive-selection",
    }),
  ]);
}

/**
 * Keeps the active ProseMirror text selection visibly highlighted when the
 * editor loses DOM focus (for example while typing in the AI Assistant sidebar
 * or clicking controls in the Review & Refine panel).
 */
export const SelectionHighlight = Extension.create({
  name: "selectionHighlight",

  addProseMirrorPlugins() {
    return [
      new Plugin<SelectionHighlightState>({
        key: selectionHighlightPluginKey,

        state: {
          init: () => ({
            focused: false,
            decorations: DecorationSet.empty,
          }),

          apply(tr, value, _oldState, newState) {
            const meta = tr.getMeta(selectionHighlightPluginKey) as
              | SelectionHighlightMeta
              | undefined;
            const nextFocused = meta ? meta.focused : value.focused;

            if (!meta && !tr.selectionSet && !tr.docChanged) {
              return value;
            }

            return {
              focused: nextFocused,
              decorations: buildInactiveSelectionDecorations(newState, nextFocused),
            };
          },
        },

        view(editorView) {
          const initialFocused = editorView.hasFocus();
          const cur = selectionHighlightPluginKey.getState(editorView.state);
          if (cur && cur.focused !== initialFocused) {
            editorView.dispatch(
              editorView.state.tr
                .setMeta(selectionHighlightPluginKey, { focused: initialFocused })
                .setMeta("addToHistory", false),
            );
          }
          return {};
        },

        props: {
          decorations(state) {
            return (
              selectionHighlightPluginKey.getState(state)?.decorations ??
              DecorationSet.empty
            );
          },

          handleDOMEvents: {
            focus(view) {
              const cur = selectionHighlightPluginKey.getState(view.state);
              if (cur && !cur.focused) {
                view.dispatch(
                  view.state.tr
                    .setMeta(selectionHighlightPluginKey, { focused: true })
                    .setMeta("addToHistory", false),
                );
              }
              return false;
            },

            blur(view) {
              const cur = selectionHighlightPluginKey.getState(view.state);
              if (cur && cur.focused) {
                view.dispatch(
                  view.state.tr
                    .setMeta(selectionHighlightPluginKey, { focused: false })
                    .setMeta("addToHistory", false),
                );
              }
              return false;
            },
          },
        },
      }),
    ];
  },
});
