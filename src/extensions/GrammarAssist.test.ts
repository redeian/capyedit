import { describe, it, expect, vi } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  GrammarAssist,
  applyAllGrammarSuggestions,
  getActiveGrammarSuggestion,
  getGrammarState,
  mergeGrammarSuggestions,
} from "./GrammarAssist";
import { extractRecentSentence, resolveGrammarEdits } from "../lib/grammarAssist";

function makeEditor(
  html: string,
  onDismiss?: (s: any) => void,
) {
  const onDismissRef = { current: onDismiss };
  const element = document.createElement("div");
  document.body.appendChild(element);

  const editor = new Editor({
    element,
    extensions: [
      StarterKit,
      GrammarAssist.configure({ onDismissRef }),
    ],
    content: html,
  });

  return {
    editor,
    element,
    cleanup: () => {
      editor.destroy();
      element.remove();
    },
  };
}

function dispatchKey(editor: Editor, init: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  editor.view.dom.dispatchEvent(event);
  return event;
}

describe("GrammarAssist extension", () => {
  it("renders inline underline decorations, applies on Option+Enter, advances to next fix, and undoes in one step", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>The results shows that it work well.</p>",
    );
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);

    const extracted = extractRecentSentence(editor.state.doc, endPos)!;
    const resolved = resolveGrammarEdits(extracted, [
      { original: "shows", replacement: "show", reason: "agreement" },
      { original: "work", replacement: "works", reason: "agreement" },
    ]);

    mergeGrammarSuggestions(
      editor.view,
      extracted.from,
      extracted.to,
      resolved,
      true,
    );

    const underlines = element.querySelectorAll('[data-testid="grammar-underline"]');
    expect(underlines).toHaveLength(2);
    expect(getActiveGrammarSuggestion(editor.state)?.original).toBe("shows");

    // Press Option+Enter to apply first fix ("shows" -> "show")
    const e1 = dispatchKey(editor, { key: "Enter", altKey: true });
    expect(e1.defaultPrevented).toBe(true);
    expect(editor.getText()).toBe("The results show that it work well.");
    // Advances straight to next suggestion ("work" -> "works")
    expect(getActiveGrammarSuggestion(editor.state)?.original).toBe("work");

    // Press Option+Enter again to apply second fix
    const e2 = dispatchKey(editor, { key: "Enter", altKey: true });
    expect(e2.defaultPrevented).toBe(true);
    expect(editor.getText()).toBe("The results show that it works well.");
    expect(getGrammarState(editor.state).suggestions).toHaveLength(0);

    // Undo reverts the last fix cleanly
    editor.commands.undo();
    expect(editor.getText()).toBe("The results show that it work well.");

    cleanup();
  });

  it("remaps suggestion positions on earlier edits and prunes when underlined text is edited manually", () => {
    const { editor, cleanup } = makeEditor(
      "<p>The results shows clear gains.</p>",
    );
    const endPos = editor.state.doc.content.size - 1;
    const extracted = extractRecentSentence(editor.state.doc, endPos)!;
    const resolved = resolveGrammarEdits(extracted, [
      { original: "shows", replacement: "show", reason: "agreement" },
    ]);

    mergeGrammarSuggestions(
      editor.view,
      extracted.from,
      extracted.to,
      resolved,
      true,
    );

    const initialFrom = getGrammarState(editor.state).suggestions[0].from;
    // Insert text before "shows"
    editor.view.dispatch(editor.state.tr.insertText("new ", 1));
    const remapped = getGrammarState(editor.state).suggestions[0];
    expect(remapped.from).toBe(initialFrom + 4);
    expect(editor.state.doc.textBetween(remapped.from, remapped.to, "\n")).toBe(
      "shows",
    );

    // Manually edit inside the underlined word -> prunes suggestion automatically
    editor.view.dispatch(editor.state.tr.insertText("x", remapped.from + 1));
    expect(getGrammarState(editor.state).suggestions).toHaveLength(0);

    cleanup();
  });

  it("dismisses active pill on Escape, invokes onDismiss, and ignores keys while IME composing", () => {
    const onDismiss = vi.fn();
    const { editor, cleanup } = makeEditor("<p>The results shows gains.</p>", onDismiss);
    const endPos = editor.state.doc.content.size - 1;
    const extracted = extractRecentSentence(editor.state.doc, endPos)!;
    const resolved = resolveGrammarEdits(extracted, [
      { original: "shows", replacement: "show", reason: "agreement" },
    ]);

    mergeGrammarSuggestions(
      editor.view,
      extracted.from,
      extracted.to,
      resolved,
      true,
    );

    // IME composing ignores Option+Enter and Escape
    Object.defineProperty(editor.view, "composing", {
      value: true,
      configurable: true,
    });
    expect(
      dispatchKey(editor, { key: "Enter", altKey: true }).defaultPrevented,
    ).toBe(false);
    expect(dispatchKey(editor, { key: "Escape" }).defaultPrevented).toBe(false);

    Object.defineProperty(editor.view, "composing", {
      value: false,
      configurable: true,
    });

    const esc = dispatchKey(editor, { key: "Escape" });
    expect(esc.defaultPrevented).toBe(true);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(getGrammarState(editor.state).suggestions).toHaveLength(0);

    cleanup();
  });

  it("adds category-specific underline classes and supports filtered Fix All", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>The results shows good gains.</p>",
    );
    const endPos = editor.state.doc.content.size - 1;
    const extracted = extractRecentSentence(editor.state.doc, endPos)!;
    const resolved = resolveGrammarEdits(extracted, [
      {
        category: "grammar",
        original: "shows",
        replacement: "show",
        reason: "agreement",
      },
      {
        category: "style",
        original: "good",
        replacement: "substantial",
        reason: "natural academic style",
      },
    ]);

    mergeGrammarSuggestions(
      editor.view,
      extracted.from,
      extracted.to,
      resolved,
      true,
    );

    const underlines = element.querySelectorAll('[data-testid="grammar-underline"]');
    expect(underlines[0]).toHaveClass("grammar-underline-grammar");
    expect(underlines[1]).toHaveClass("grammar-underline-style");

    // Apply only style fix
    const styleIds = new Set([resolved[1].id]);
    const applied = applyAllGrammarSuggestions(editor.view, styleIds);
    expect(applied).toBe(1);
    expect(editor.getText()).toBe("The results shows substantial gains.");
    expect(getGrammarState(editor.state).suggestions).toHaveLength(1);
    expect(getGrammarState(editor.state).suggestions[0].category).toBe("grammar");

    cleanup();
  });

  it("applies all suggestions in one atomic transaction with single-step undo", () => {
    const { editor, cleanup } = makeEditor(
      "<p>The results shows that it work well.</p>",
    );
    const endPos = editor.state.doc.content.size - 1;
    const extracted = extractRecentSentence(editor.state.doc, endPos)!;
    const resolved = resolveGrammarEdits(extracted, [
      { original: "shows", replacement: "show", reason: "agreement" },
      { original: "work", replacement: "works", reason: "agreement" },
    ]);

    mergeGrammarSuggestions(
      editor.view,
      extracted.from,
      extracted.to,
      resolved,
      true,
    );

    const count = applyAllGrammarSuggestions(editor.view);
    expect(count).toBe(2);
    expect(editor.getText()).toBe("The results show that it works well.");
    expect(getGrammarState(editor.state).suggestions).toHaveLength(0);

    // One undo reverts both fixes together
    editor.commands.undo();
    expect(editor.getText()).toBe("The results shows that it work well.");

    cleanup();
  });
});
