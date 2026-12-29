import { describe, it, expect } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { SelectionHighlight } from "./SelectionHighlight";

function makeEditor(html: string) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const editor = new Editor({
    element,
    extensions: [StarterKit, SelectionHighlight],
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

describe("SelectionHighlight", () => {
  it("shows inactive selection highlight on blur and clears it on focus", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>First paragraph selected text.</p><p>Second paragraph.</p>",
    );

    editor.view.dom.dispatchEvent(new FocusEvent("focus"));
    editor.commands.setTextSelection({ from: 7, to: 30 });

    // Focused editor relies on native ::selection
    expect(element.querySelectorAll(".editor-inactive-selection")).toHaveLength(0);

    // Blurring preserves visible highlight across the selected text
    editor.view.dom.dispatchEvent(new FocusEvent("blur"));
    const highlights = element.querySelectorAll('[data-testid="editor-inactive-selection"]');
    expect(highlights.length).toBeGreaterThanOrEqual(1);
    expect(
      Array.from(highlights)
        .map((el) => el.textContent)
        .join(""),
    ).toBe("paragraph selected text");

    // Re-focusing removes the synthetic decoration
    editor.view.dom.dispatchEvent(new FocusEvent("focus"));
    expect(element.querySelectorAll(".editor-inactive-selection")).toHaveLength(0);

    cleanup();
  });

  it("highlights across multiple paragraphs when blurred", () => {
    const { editor, element, cleanup } = makeEditor(
      "<p>Alpha beta</p><p>Gamma delta</p>",
    );

    editor.view.dom.dispatchEvent(new FocusEvent("focus"));
    editor.commands.setTextSelection({ from: 7, to: 18 });
    editor.view.dom.dispatchEvent(new FocusEvent("blur"));

    const highlights = Array.from(
      element.querySelectorAll('[data-testid="editor-inactive-selection"]'),
    );
    expect(highlights.length).toBe(2);
    expect(highlights[0].textContent).toBe("beta");
    expect(highlights[1].textContent).toBe("Gamma");

    cleanup();
  });

  it("renders no highlight when cursor is collapsed on blur", () => {
    const { editor, element, cleanup } = makeEditor("<p>Hello world</p>");

    editor.view.dom.dispatchEvent(new FocusEvent("focus"));
    editor.commands.setTextSelection(4);
    editor.view.dom.dispatchEvent(new FocusEvent("blur"));

    expect(element.querySelectorAll(".editor-inactive-selection")).toHaveLength(0);

    cleanup();
  });
});
