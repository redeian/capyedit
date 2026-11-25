import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { DecorationSet } from "@tiptap/pm/view";
import { buildRawMarkdownDecorations } from "../lib/syntaxHighlight";

export const rawMarkdownHighlightKey = new PluginKey<DecorationSet>("rawMarkdownHighlight");

/**
 * Live syntax highlighting extension for Markdown Source mode (`RawProseMirrorEditor`).
 * Highlights Markdown prose syntax and fenced code blocks (`` ```lang `` / `~~~lang`)
 * using ProseMirror decorations without altering document text.
 */
export const RawMarkdownHighlight = Extension.create({
  name: "rawMarkdownHighlight",

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: rawMarkdownHighlightKey,
        state: {
          init(_, state) {
            return buildRawMarkdownDecorations(state.doc);
          },
          apply(tr, oldSet) {
            return tr.docChanged ? buildRawMarkdownDecorations(tr.doc) : oldSet;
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
