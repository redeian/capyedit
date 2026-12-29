import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { DecorationSet as EmptyDecoSet, type DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { BibEntry } from "../lib/latexCitations";
import type { ResolvedLatexImage } from "../lib/latexImages";
import {
  buildLatexLiveDecorations,
  ensureKatexLoaded,
  getLoadedKatexRender,
} from "../lib/latexLivePreview";

interface LatexLivePluginState {
  enabled: boolean;
  katexReady: boolean;
  bibVersion: number;
  decorations: DecorationSet;
}

interface LatexLiveMeta {
  type: "sync";
  enabled?: boolean;
  katexReady?: boolean;
  bibVersion?: number;
}

export const latexLivePreviewKey = new PluginKey<LatexLivePluginState>(
  "latexLivePreview",
);

export interface LatexLivePreviewOptions {
  enabledRef: { current: boolean } | null;
  bibEntriesRef?: { current?: ReadonlyMap<string, BibEntry> } | null;
  imagesRef?: { current?: ReadonlyMap<string, ResolvedLatexImage> } | null;
}

export function syncLatexLivePreview(
  view: EditorView,
  enabled: boolean,
  bibVersion?: number,
): void {
  const meta: LatexLiveMeta = { type: "sync", enabled, bibVersion };
  view.dispatch(view.state.tr.setMeta(latexLivePreviewKey, meta));
}

/**
 * Obsidian/Typora-style Live Preview for `.tex` files inside `RawProseMirrorEditor`.
 * Keeps 100% lossless raw LaTeX text underneath while rendering headings,
 * formatting, tables, resolved citations, and KaTeX math on unfocused lines.
 */
export const LatexLivePreview = Extension.create<LatexLivePreviewOptions>({
  name: "latexLivePreview",

  addOptions() {
    return {
      enabledRef: null,
      bibEntriesRef: null,
      imagesRef: null,
    };
  },

  addProseMirrorPlugins() {
    const extensionOptions = this.options;

    return [
      new Plugin<LatexLivePluginState>({
        key: latexLivePreviewKey,

        state: {
          init(_, state) {
            const enabled = Boolean(extensionOptions.enabledRef?.current);
            const katexRender = getLoadedKatexRender();
            const bibEntries = extensionOptions.bibEntriesRef?.current;
            const images = extensionOptions.imagesRef?.current;
            return {
              enabled,
              katexReady: Boolean(katexRender),
              bibVersion: 0,
              decorations: enabled
                ? buildLatexLiveDecorations(state, katexRender, bibEntries, images)
                : EmptyDecoSet.empty,
            };
          },

          apply(tr, value, _oldState, newState) {
            const meta = tr.getMeta(latexLivePreviewKey) as
              | LatexLiveMeta
              | undefined;
            const nextEnabled =
              meta?.enabled !== undefined ? meta.enabled : value.enabled;
            const nextKatexReady =
              meta?.katexReady !== undefined
                ? meta.katexReady
                : value.katexReady;
            const nextBibVersion =
              meta?.bibVersion !== undefined
                ? meta.bibVersion
                : value.bibVersion;

            const needsRebuild =
              Boolean(meta) ||
              (nextEnabled && (tr.docChanged || tr.selectionSet));

            if (!needsRebuild) {
              return value;
            }

            if (!nextEnabled) {
              return {
                enabled: false,
                katexReady: nextKatexReady,
                bibVersion: nextBibVersion,
                decorations: EmptyDecoSet.empty,
              };
            }

            return {
              enabled: true,
              katexReady: nextKatexReady,
              bibVersion: nextBibVersion,
              decorations: buildLatexLiveDecorations(
                newState,
                getLoadedKatexRender(),
                extensionOptions.bibEntriesRef?.current,
                extensionOptions.imagesRef?.current,
              ),
            };
          },
        },

        view(editorView) {
          let destroyed = false;
          const kickKatex = () => {
            if (!getLoadedKatexRender()) {
              void ensureKatexLoaded().then((fn) => {
                if (destroyed || !fn || editorView.isDestroyed) return;
                const meta: LatexLiveMeta = { type: "sync", katexReady: true };
                editorView.dispatch(
                  editorView.state.tr.setMeta(latexLivePreviewKey, meta),
                );
              });
            }
          };

          if (extensionOptions.enabledRef?.current) {
            kickKatex();
          }

          return {
            update(view) {
              const st = latexLivePreviewKey.getState(view.state);
              if (st?.enabled && !st.katexReady) {
                kickKatex();
              }
            },
            destroy() {
              destroyed = true;
            },
          };
        },

        props: {
          decorations(state) {
            return (
              latexLivePreviewKey.getState(state)?.decorations ??
              EmptyDecoSet.empty
            );
          },

          handleDOMEvents: {
            click(view, event) {
              const target = event.target as HTMLElement | null;
              const mathEl = target?.closest?.("[data-latex-jump-pos]");
              if (!mathEl) return false;
              const rawPos = Number.parseInt(
                mathEl.getAttribute("data-latex-jump-pos") || "",
                10,
              );
              if (!Number.isFinite(rawPos)) return false;
              const clamped = Math.max(
                0,
                Math.min(rawPos, view.state.doc.content.size),
              );
              view.dispatch(
                view.state.tr.setSelection(
                  TextSelection.create(view.state.doc, clamped),
                ),
              );
              view.focus();
              event.preventDefault();
              return true;
            },
          },
        },
      }),
    ];
  },
});
