import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  InlineAutocomplete,
  getGhostState,
} from "../extensions/InlineAutocomplete";
import {
  useInlineAutocomplete,
  INLINE_AUTOCOMPLETE_SETTINGS_KEY,
} from "./useInlineAutocomplete";

function createTestEditor(content = "<p>Initial prose</p>") {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const editor = new Editor({
    element: el,
    extensions: [StarterKit, InlineAutocomplete],
    content,
  });
  return {
    editor,
    cleanup: () => {
      editor.destroy();
      el.remove();
    },
  };
}

function makeStreamResponse(text: string) {
  const encoder = new TextEncoder();
  const line = JSON.stringify({ message: { content: text } }) + "\n";
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(line));
      controller.close();
    },
  });
  return new Response(stream, { status: 200 });
}

describe("useInlineAutocomplete", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("persists settings to localStorage and clamps delayMs", () => {
    const { editor, cleanup } = createTestEditor();
    const { result } = renderHook(() =>
      useInlineAutocomplete({
        editor,
        active: true,
        docSessionId: 1,
        ollamaUrl: "http://localhost:11434",
        ollamaDefaultModel: "llama3.2",
        ollamaConnected: true,
      }),
    );

    expect(result.current.settings).toEqual({
      enabled: false,
      model: "",
      writingMode: "auto",
      delayMs: 600,
    });
    expect(result.current.effectiveModel).toBe("llama3.2");

    act(() => {
      result.current.setEnabled(true);
      result.current.setWritingMode("academic");
      result.current.setModel("qwen2.5:1.5b");
      result.current.setDelayMs(50); // clamped to 300
    });

    expect(result.current.settings.enabled).toBe(true);

    expect(result.current.settings.writingMode).toBe("academic");
    expect(result.current.settings.model).toBe("qwen2.5:1.5b");
    expect(result.current.settings.delayMs).toBe(300);
    expect(result.current.effectiveModel).toBe("qwen2.5:1.5b");

    act(() => {
      result.current.setDelayMs(4500);
    });
    expect(result.current.settings.delayMs).toBe(4500);

    act(() => {
      result.current.setDelayMs(9000); // clamped to 5000
    });
    expect(result.current.settings.delayMs).toBe(5000);

    const stored = JSON.parse(
      localStorage.getItem(INLINE_AUTOCOMPLETE_SETTINGS_KEY) || "{}",
    );
    expect(stored.writingMode).toBe("academic");
    expect(stored.delayMs).toBe(5000);

    cleanup();
  });

  it("does not trigger or call fetch when disabled by default, and debounces once enabled", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(makeStreamResponse(" with clear results."));
    vi.stubGlobal("fetch", fetchMock);

    const { editor, cleanup } = createTestEditor("<p>We test the system</p>");
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);

    const { result } = renderHook(() =>
      useInlineAutocomplete({
        editor,
        active: true,
        docSessionId: 1,
        ollamaUrl: "http://localhost:11434",
        ollamaDefaultModel: "llama3.2",
        ollamaConnected: true,
      }),
    );

    // Disabled by default: typing does nothing
    act(() => {
      editor.commands.insertContentAt(endPos, " ");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(fetchMock).not.toHaveBeenCalled();

    // Enable Inline Writing Assist
    act(() => {
      result.current.setEnabled(true);
    });

    // Simulate user typing at end of paragraph
    act(() => {
      editor.commands.insertContentAt(endPos + 1, " ");
    });

    // Before 600ms delay, fetch should not have been called
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getGhostState(editor.state)).toMatchObject({
      status: "showing",
      text: "with clear results.",
    });

    cleanup();
  });

  it("cancels stale in-flight request when user types again", async () => {
    let abortCount = 0;
    let callIndex = 0;

    const fetchMock = vi.fn().mockImplementation((_url, init?: RequestInit) => {
      const idx = ++callIndex;
      if (idx === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            abortCount += 1;
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      }
      return Promise.resolve(makeStreamResponse("second completion."));
    });
    vi.stubGlobal("fetch", fetchMock);

    const { editor, cleanup } = createTestEditor("<p>First draft</p>");
    const endPos = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(endPos);

    const { result } = renderHook(() =>
      useInlineAutocomplete({
        editor,
        active: true,
        docSessionId: 1,
        ollamaUrl: "http://localhost:11434",
        ollamaDefaultModel: "llama3.2",
        ollamaConnected: true,
      }),
    );

    act(() => {
      result.current.setEnabled(true);
    });

    // First edit -> triggers first request
    act(() => {
      editor.commands.insertContentAt(endPos, " ");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second edit before first resolves -> aborts first and starts second
    act(() => {
      editor.commands.insertContentAt(endPos + 1, "more ");
    });
    expect(abortCount).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getGhostState(editor.state).text).toBe("second completion.");

    cleanup();
  });

  it("notifies cleanly on manual trigger when Ollama is offline", () => {
    const onNotify = vi.fn();
    const { editor, cleanup } = createTestEditor("<p>Some prose</p>");

    const { result } = renderHook(() =>
      useInlineAutocomplete({
        editor,
        active: true,
        docSessionId: 1,
        ollamaUrl: "http://localhost:11434",
        ollamaDefaultModel: "",
        ollamaConnected: false,
        onNotify,
      }),
    );

    act(() => {
      result.current.triggerManual();
    });

    expect(onNotify).toHaveBeenCalledWith(
      "Connect Ollama in Settings to use Inline Writing Assist.",
      "info",
    );

    cleanup();
  });
});
