import { describe, it, expect, beforeAll } from "vitest";
import { render, fireEvent, waitFor } from "@testing-library/react";
import App from "./App";

beforeAll(() => {
  // jsdom lacks getClientRects; ProseMirror needs it for scrollToSelection
  // when a cursor selection is placed.
  Object.defineProperty(window.HTMLElement.prototype, "getClientRects", {
    configurable: true,
    value: () => [{ width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }],
  });
});

// The raw source editor carries `font-mono`; the rich WYSIWYG editor does not.
const inMarkdownEditor = (): boolean => {
  const editable = document.querySelector<HTMLElement>(".ProseMirror");
  return editable ? !editable.className.includes("font-mono") : false;
};

describe("App mode toggle (Cmd+Shift+M)", () => {
  it("toggles WYSIWYG ↔ source on a default (Untitled/markdown) document", async () => {
    render(<App />);

    // Untitled defaults to the rich WYSIWYG editor.
    expect(inMarkdownEditor()).toBe(true);

    // Toggle to source mode.
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(false));

    // Toggle back to WYSIWYG.
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(true));
  });
});
