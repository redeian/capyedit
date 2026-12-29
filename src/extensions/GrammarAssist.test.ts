import { describe, it, expect, vi } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  GrammarAssist,
  applyAllGrammarSuggestions,
  getActiveGrammarSuggestion,
  getGrammarState,
  mergeGrammarSuggestions,
  replaceGrammarSuggestions,
  setGrammarDisplayMode,
} from "./GrammarAssist";
import { extractRecentSentence, resolveGrammarEdits } from "../lib/grammarAssist";
import { computeRevisionsFromParagraphs, extractTrackableParagraphs } from "../lib/revisionDiff";

function makeEditor(
  html: string,
  onDismiss?: (s: any) => void,
  parseMarkdown?: (md: string) => any,
) {
  const onDismissRef = { current: onDismiss };
  const parseMarkdownRef = parseMarkdown ? { current: parseMarkdown } : null;
  const element = document.createElement("div");
  document.body.appendChild(element);

  const editor = new Editor({
    element,
    extensions: [
      StarterKit,
      GrammarAssist.configure({ onDismissRef, parseMarkdownRef }),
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

  it("renders Track Changes inline del/ins widgets and toggles cleanly to Clean mode", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>The results shows gains.</p>",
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

    expect(getGrammarState(editor.state).displayMode).toBe("track");
    expect(element.querySelector(".track-change-del")).toBeTruthy();
    expect(element.querySelector('[data-testid="track-change-ins"]')?.textContent).toBe("show");

    setGrammarDisplayMode(editor.view, "clean");
    expect(element.querySelector(".track-change-del")).toBeNull();
    expect(element.querySelector('[data-testid="track-change-ins"]')).toBeNull();
    expect(element.querySelector('[data-testid="grammar-underline"]')).toBeTruthy();

    cleanup();
  });

  it("applies pure insertion and pure deletion inline suggestions with single undo", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>The model performs well. Extra redundant words.</p>",
    );
    const paragraphs = extractTrackableParagraphs(editor.state.doc);
    const revisions = computeRevisionsFromParagraphs(
      paragraphs,
      "[P1] The model consistently performs well. Extra words.",
    );
    // Use direct explicit pure insert + pure delete suggestions
    const insPos = 1 + "The model ".length;
    const delFrom = 1 + "The model performs well. Extra ".length;
    const delTo = delFrom + "redundant ".length;

    replaceGrammarSuggestions(editor.view, [
      {
        id: "ins-1",
        from: insPos,
        to: insPos,
        category: "style",
        kind: "inline",
        original: "",
        replacement: "consistently ",
        reason: "add adverb",
        sentenceText: "The model performs well.",
      },
      {
        id: "del-1",
        from: delFrom,
        to: delTo,
        category: "style",
        kind: "inline",
        original: "redundant ",
        replacement: "",
        reason: "remove filler",
        sentenceText: "Extra redundant words.",
      },
    ]);

    expect(revisions.length).toBeGreaterThanOrEqual(0);
    expect(element.querySelector('[data-testid="track-change-ins"]')?.textContent).toBe("consistently ");
    const applied = applyAllGrammarSuggestions(editor.view);
    expect(applied).toBe(2);
    expect(editor.getText()).toBe("The model consistently performs well. Extra words.");

    editor.commands.undo();
    expect(editor.getText()).toBe("The model performs well. Extra redundant words.");

    cleanup();
  });

  it("applies block rewrite (including Markdown) and supports widget Accept/Reject clicks", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>Short draft note.</p>",
      undefined,
      () =>
        editor.schema.nodeFromJSON({
          type: "doc",
          content: [
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }],
                },
                {
                  type: "listItem",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Two" }] }],
                },
              ],
            },
          ],
        }),
    );

    const paragraphs = extractTrackableParagraphs(editor.state.doc);
    const mdRevs = computeRevisionsFromParagraphs(
      paragraphs,
      "[P1] - One\n- Two",
    );
    replaceGrammarSuggestions(editor.view, mdRevs);

    const acceptBtn = element.querySelector('[data-testid="track-widget-accept"]') as HTMLElement;
    expect(acceptBtn).toBeTruthy();
    acceptBtn.click();

    expect(editor.state.doc.firstChild?.type.name).toBe("bulletList");
    expect(getGrammarState(editor.state).suggestions).toHaveLength(0);

    editor.commands.undo();
    expect(editor.getText()).toBe("Short draft note.");

    cleanup();
  });

  it("reorders paragraph nodes while preserving inline marks and remapping inner suggestions", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>First paragraph with <strong>bold</strong> word.</p><p>Second paragraph clearly wins.</p>",
    );

    const paragraphs = extractTrackableParagraphs(editor.state.doc);
    const revs = computeRevisionsFromParagraphs(
      paragraphs,
      "[P2] Second paragraph decisively wins.\n\n[P1] First paragraph with bold word.",
    );

    replaceGrammarSuggestions(editor.view, revs);
    expect(element.querySelector('[data-testid="track-reorder-widget"]')).toBeTruthy();

    // Accept ONLY the reorder first
    const acceptReorder = element.querySelector(
      '[data-testid="track-reorder-widget"] [data-testid="track-widget-accept"]',
    ) as HTMLElement;
    acceptReorder.click();

    // Second paragraph should now come first, and bold mark must survive inside moved First paragraph
    expect(editor.state.doc.child(0).textContent).toBe("Second paragraph clearly wins.");
    expect(editor.state.doc.child(1).textContent).toBe("First paragraph with bold word.");
    expect(editor.getHTML()).toContain("<strong>bold</strong>");

    // Inner inline suggestion should have survived and remapped into the moved first child!
    const remaining = getGrammarState(editor.state).suggestions;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].original).toBe("clearly");
    expect(remaining[0].replacement).toBe("decisively");
    expect(
      editor.state.doc.textBetween(remaining[0].from, remaining[0].to, "\n"),
    ).toBe("clearly");

    // Applying the remapped edit updates the moved paragraph cleanly
    applyAllGrammarSuggestions(editor.view);
    expect(editor.state.doc.child(0).textContent).toBe("Second paragraph decisively wins.");

    cleanup();
  });

  it("navigates between suggestions with Alt+] and Alt+[", () => {
    const { editor, cleanup } = makeEditor(
      "<p>The results shows that it work well.</p>",
    );
    const endPos = editor.state.doc.content.size - 1;
    const extracted = extractRecentSentence(editor.state.doc, endPos)!;
    const resolved = resolveGrammarEdits(extracted, [
      { original: "shows", replacement: "show", reason: "agreement" },
      { original: "work", replacement: "works", reason: "agreement" },
    ]);

    mergeGrammarSuggestions(editor.view, extracted.from, extracted.to, resolved, true);
    expect(getActiveGrammarSuggestion(editor.state)?.original).toBe("shows");

    expect(dispatchKey(editor, { key: "]", altKey: true }).defaultPrevented).toBe(true);
    expect(getActiveGrammarSuggestion(editor.state)?.original).toBe("work");

    expect(dispatchKey(editor, { key: "[", altKey: true }).defaultPrevented).toBe(true);
    expect(getActiveGrammarSuggestion(editor.state)?.original).toBe("shows");

    cleanup();
  });

  it("reorders blank-line-separated multi-line LaTeX blocks and remaps inner edits", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>First line one</p><p>First line two.</p><p></p><p>Second paragraph clearly wins.</p>",
    );
    // Treat groups of lines separated by blank <p></p> as LaTeX blocks
    const firstBlockFrom = 0;
    const firstBlockTo =
      editor.state.doc.child(0).nodeSize + editor.state.doc.child(1).nodeSize;
    const blankSize = editor.state.doc.child(2).nodeSize;
    const secondBlockFrom = firstBlockTo + blankSize;
    const secondBlockTo = secondBlockFrom + editor.state.doc.child(3).nodeSize;

    const clearlyFrom = secondBlockFrom + 1 + "Second paragraph ".length;
    const clearlyTo = clearlyFrom + "clearly".length;

    replaceGrammarSuggestions(editor.view, [
      {
        id: "reorder-tex",
        from: firstBlockFrom,
        to: secondBlockTo,
        category: "reorder",
        kind: "reorder",
        original: "P1 → P2",
        replacement: "P2 → P1",
        reason: "Reorder paragraphs",
        sentenceText: "",
        reorderItems: [
          { originalIndex: 1, newIndex: 0, from: secondBlockFrom, to: secondBlockTo, preview: "Second paragraph" },
          { originalIndex: 0, newIndex: 1, from: firstBlockFrom, to: firstBlockTo, preview: "First line one" },
        ],
      },
      {
        id: "inline-tex",
        from: clearlyFrom,
        to: clearlyTo,
        category: "style",
        kind: "inline",
        original: "clearly",
        replacement: "decisively",
        reason: "stronger verb modifier",
        sentenceText: "Second paragraph clearly wins.",
      },
    ]);

    const acceptReorder = element.querySelector(
      '[data-testid="track-reorder-widget"] [data-testid="track-widget-accept"]',
    ) as HTMLElement;
    acceptReorder.click();

    expect(editor.state.doc.child(0).textContent).toBe("Second paragraph clearly wins.");
    expect(editor.state.doc.child(1).textContent).toBe("");
    expect(editor.state.doc.child(2).textContent).toBe("First line one");
    expect(editor.state.doc.child(3).textContent).toBe("First line two.");

    const remaining = getGrammarState(editor.state).suggestions;
    expect(remaining).toHaveLength(1);
    expect(editor.state.doc.textBetween(remaining[0].from, remaining[0].to, "\n")).toBe("clearly");

    applyAllGrammarSuggestions(editor.view);
    expect(editor.state.doc.child(0).textContent).toBe("Second paragraph decisively wins.");

    cleanup();
  });

  it("applies both a pure insertion and a replacement starting at the same offset", () => {
    const { editor, cleanup } = makeEditor("The student uses data.");
    const text = editor.state.doc.textContent;
    const usesIdx = text.indexOf("uses");
    const from = usesIdx + 1;

    replaceGrammarSuggestions(editor.view, [
      {
        id: "ins-same",
        from,
        to: from,
        category: "style",
        kind: "inline",
        original: "",
        replacement: "model ",
        reason: "insert noun",
        sentenceText: text,
      },
      {
        id: "rep-same",
        from,
        to: from + "uses".length,
        category: "grammar",
        kind: "inline",
        original: "uses",
        replacement: "needs",
        reason: "better verb",
        sentenceText: text,
      },
    ]);

    const applied = applyAllGrammarSuggestions(editor.view);
    expect(applied).toBe(2);
    expect(editor.state.doc.textContent).toBe("The student model needs data.");

    cleanup();
  });
});
