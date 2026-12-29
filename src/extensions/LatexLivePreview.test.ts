import { describe, it, expect, afterEach } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  LatexLivePreview,
  latexLivePreviewKey,
  syncLatexLivePreview,
} from "./LatexLivePreview";

describe("LatexLivePreview extension", () => {
  let editor: Editor | null = null;

  afterEach(() => {
    editor?.destroy();
    editor = null;
  });

  it("keeps decorations empty when disabled", () => {
    const enabledRef = { current: false };
    editor = new Editor({
      extensions: [StarterKit, LatexLivePreview.configure({ enabledRef })],
      content: "<p>\\section{Intro}</p><p>Body text</p>",
    });

    const pluginState = latexLivePreviewKey.getState(editor.state);
    expect(pluginState?.enabled).toBe(false);
    expect(pluginState?.decorations.find()).toHaveLength(0);
  });

  it("builds decorations when enabled and toggles cleanly via syncLatexLivePreview", () => {
    const enabledRef = { current: true };
    editor = new Editor({
      extensions: [StarterKit, LatexLivePreview.configure({ enabledRef })],
      content: "<p>\\section{Intro}</p><p>Body with \\textbf{bold}</p>",
    });

    // Move selection to paragraph 2 so paragraph 1 (\section{Intro}) is unfocused & rendered.
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);

    const enabledState = latexLivePreviewKey.getState(editor.state);
    expect(enabledState?.enabled).toBe(true);
    expect(enabledState?.decorations.find().length).toBeGreaterThan(0);

    enabledRef.current = false;
    syncLatexLivePreview(editor.view, false);

    const disabledState = latexLivePreviewKey.getState(editor.state);
    expect(disabledState?.enabled).toBe(false);
    expect(disabledState?.decorations.find()).toHaveLength(0);

    enabledRef.current = true;
    syncLatexLivePreview(editor.view, true);
    expect(latexLivePreviewKey.getState(editor.state)?.enabled).toBe(true);
  });
});
