import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { DecorationSet, type EditorView } from "@tiptap/pm/view";
import {
  buildRawLatexDecorations,
  buildRawMarkdownDecorations,
} from "../lib/syntaxHighlight";

export const rawMarkdownHighlightKey = new PluginKey<DecorationSet>("rawMarkdownHighlight");

export interface RawMarkdownHighlightOptions {
  language: "markdown" | "latex";
  disabledRef?: { current: boolean } | null;
}

export function refreshRawHighlight(view: EditorView): void {
  view.dispatch(
    view.state.tr.setMeta(rawMarkdownHighlightKey, { type: "refresh" }),
  );
}

/**
 * Live syntax highlighting extension for `RawProseMirrorEditor`.
 * Highlights Markdown (including fenced code blocks) or LaTeX (`.tex`)
 * using ProseMirror decorations without altering document text.
 */
export const RawMarkdownHighlight = Extension.create<RawMarkdownHighlightOptions>({
  name: "rawMarkdownHighlight",

  addOptions() {
    return {
      language: "markdown",
      disabledRef: null,
    };
  },

  addProseMirrorPlugins() {
    const extensionOptions = this.options;
    const buildDecorations =
      extensionOptions.language === "latex"
        ? buildRawLatexDecorations
        : buildRawMarkdownDecorations;

    return [
      new Plugin<DecorationSet>({
        key: rawMarkdownHighlightKey,
        state: {
          init(_, state) {
            if (extensionOptions.disabledRef?.current) {
              return DecorationSet.empty;
            }
            return buildDecorations(state.doc);
          },
          apply(tr, oldSet) {
            const refreshed = Boolean(tr.getMeta(rawMarkdownHighlightKey));
            if (extensionOptions.disabledRef?.current) {
              return DecorationSet.empty;
            }
            return tr.docChanged || refreshed
              ? buildDecorations(tr.doc)
              : oldSet;
          },
        },
        props: {
          decorations(state) {
            return rawMarkdownHighlightKey.getState(state);
          },
        },
      }),
    ];
  },
});
