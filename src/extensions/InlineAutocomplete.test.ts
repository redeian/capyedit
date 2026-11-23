import { describe, it, expect, vi } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  InlineAutocomplete,
  canAutoTriggerAt,
  clearGhostSuggestion,
  getGhostState,
  setGhostLoading,
  setGhostSuggestion,
} from "./InlineAutocomplete";

function makeEditor(
  content: string,
  callbacks?: { onManualTrigger?: () => void; onAbort?: () => void },
) {
  const onManualTriggerRef = { current: callbacks?.onManualTrigger };
  const onAbortRef = { current: callbacks?.onAbort };
  const element = document.createElement("div");
  document.body.appendChild(element);

  const editor = new Editor({
    element,
    extensions: [
      StarterKit,
      InlineAutocomplete.configure({
        onManualTriggerRef,
        onAbortRef,
      }),
    ],
    content,
  });

  const cleanup = () => {
    editor.destroy();
    element.remove();
  };

  return { editor, element, cleanup };
}

function dispatchKey(
  editor: Editor,
  init: KeyboardEventInit,
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  editor.view.dom.dispatchEvent(event);
  return event;
}

describe("InlineAutocomplete extension", () => {
  it("renders a ghost widget decoration and accepts full text on Tab with single-step undo", () => {
    const { editor, element, cleanup } = makeEditor("<p>We evaluate the model</p>");
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);

    setGhostSuggestion(editor.view, " on standard benchmarks.", endPos);

    expect(getGhostState(editor.state)).toEqual({
      text: " on standard benchmarks.",
      pos: endPos,
      status: "showing",
    });

    const widget = element.querySelector('[data-testid="inline-ghost-text"]');
    expect(widget).not.toBeNull();
    expect(widget?.textContent).toBe(" on standard benchmarks.");
    expect(widget).toHaveClass("inline-ghost-text");

    const tabEvent = dispatchKey(editor, { key: "Tab" });
    expect(tabEvent.defaultPrevented).toBe(true);
    expect(editor.getText()).toBe("We evaluate the model on standard benchmarks.");
    expect(getGhostState(editor.state).status).toBe("idle");
    expect(element.querySelector('[data-testid="inline-ghost-text"]')).toBeNull();

    // Single-step undo reverts the accepted suggestion cleanly
    editor.commands.undo();
    expect(editor.getText()).toBe("We evaluate the model");

    cleanup();
  });

  it("accepts one word at a time on Option+ArrowRight", () => {
    const { editor, cleanup } = makeEditor("<p>Results show</p>");
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);

    setGhostSuggestion(editor.view, " significant gains overall.", endPos);

    const e1 = dispatchKey(editor, { key: "ArrowRight", altKey: true });
    expect(e1.defaultPrevented).toBe(true);
    expect(editor.getText()).toBe("Results show significant");
    expect(getGhostState(editor.state)).toEqual({
      text: " gains overall.",
      pos: endPos + " significant".length,
      status: "showing",
    });

    const e2 = dispatchKey(editor, { key: "ArrowRight", altKey: true });
    expect(e2.defaultPrevented).toBe(true);
    expect(editor.getText()).toBe("Results show significant gains");
    expect(getGhostState(editor.state).text).toBe(" overall.");

    cleanup();
  });

  it("consumes matching type-ahead characters smoothly and clears on mismatch", () => {
    const { editor, cleanup } = makeEditor("<p>Hello </p>");
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);

    setGhostSuggestion(editor.view, "world today", endPos);

    // Type matching prefix "wor"
    editor.view.dispatch(editor.state.tr.insertText("wor", endPos));
    expect(getGhostState(editor.state)).toEqual({
      text: "ld today",
      pos: endPos + 3,
      status: "showing",
    });

    // Type non-matching character "x" -> clears ghost text
    editor.view.dispatch(editor.state.tr.insertText("x", endPos + 3));
    expect(getGhostState(editor.state).status).toBe("idle");

    cleanup();
  });

  it("dismisses ghost text on Escape and invokes onAbort", () => {
    const onAbort = vi.fn();
    const { editor, cleanup } = makeEditor("<p>Drafting prose</p>", { onAbort });
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);

    setGhostLoading(editor.view, endPos);
    const esc = dispatchKey(editor, { key: "Escape" });

    expect(esc.defaultPrevented).toBe(true);
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(getGhostState(editor.state).status).toBe("idle");

    // Second Escape when idle does not swallow the event
    const escIdle = dispatchKey(editor, { key: "Escape" });
    expect(escIdle.defaultPrevented).toBe(false);

    cleanup();
  });

  it("triggers onManualTrigger on Option+Space using event.code", () => {
    const onManualTrigger = vi.fn();
    const { editor, cleanup } = makeEditor("<p>Drafting</p>", {
      onManualTrigger,
    });
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);

    // macOS emits NBSP ("\u00A0") for event.key on Option+Space
    const ev = dispatchKey(editor, {
      key: "\u00A0",
      code: "Space",
      altKey: true,
    });
    expect(ev.defaultPrevented).toBe(true);
    expect(onManualTrigger).toHaveBeenCalledTimes(1);

    cleanup();
  });

  it("ignores keys while IME composing is active", () => {
    const { editor, cleanup } = makeEditor("<p>Drafting</p>");
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);
    setGhostSuggestion(editor.view, " more text", endPos);

    Object.defineProperty(editor.view, "composing", {
      value: true,
      configurable: true,
    });

    const tabEv = dispatchKey(editor, { key: "Tab" });
    expect(tabEv.defaultPrevented).toBe(false);
    expect(getGhostState(editor.state).status).toBe("showing");

    cleanup();
  });

  it("enforces auto and manual trigger suppression rules", () => {
    const { editor, cleanup } = makeEditor(
      "<h1>Title</h1><p>ab</p><p>Hello world</p><pre><code>const x = 1;</code></pre>",
    );

    // Inside heading -> false
    editor.commands.setTextSelection(3);
    expect(canAutoTriggerAt(editor.state, false)).toBe(false);
    expect(canAutoTriggerAt(editor.state, true)).toBe(false);

    // Non-empty selection -> false
    editor.commands.setTextSelection({ from: 12, to: 15 });
    expect(canAutoTriggerAt(editor.state, false)).toBe(false);

    // Inside second paragraph "Hello world": at end -> true
    let helloEnd = 0;
    let helloMid = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "Hello world") {
        helloMid = pos + 2; // inside "He|llo"
        helloEnd = pos + node.text.length;
      }
      return true;
    });

    // Mid-word -> auto false, manual true
    editor.commands.setTextSelection(helloMid);
    expect(canAutoTriggerAt(editor.state, false)).toBe(false);
    expect(canAutoTriggerAt(editor.state, true)).toBe(true);

    // At end of paragraph -> both true
    editor.commands.setTextSelection(helloEnd);
    expect(canAutoTriggerAt(editor.state, false)).toBe(true);

    // Inside codeBlock -> false
    let codePos = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "codeBlock") {
        codePos = pos + 2;
      }
      return true;
    });
    editor.commands.setTextSelection(codePos);
    expect(canAutoTriggerAt(editor.state, false)).toBe(false);
    expect(canAutoTriggerAt(editor.state, true)).toBe(false);

    clearGhostSuggestion(editor.view);
    cleanup();
  });
});
