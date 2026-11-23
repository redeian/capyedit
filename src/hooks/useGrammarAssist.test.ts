import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { GrammarAssist, getGrammarState } from "../extensions/GrammarAssist";
import { useGrammarAssist } from "./useGrammarAssist";

function createTestEditor(
  content = "<p>The results shows gains. It work well.</p>",
) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const editor = new Editor({
    element: el,
    extensions: [StarterKit, GrammarAssist],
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

function makeGrammarResponse(
  edits: {
    category?: string;
    original: string;
    replacement: string;
    reason: string;
  }[],
) {
  return new Response(
    JSON.stringify({
      message: {
        content: JSON.stringify({ edits }),
      },
    }),
    { status: 200 },
  );
}

describe("useGrammarAssist (sentence-by-sentence on-demand)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("never interrupts typing automatically even after 5 seconds", async () => {
    const fetchMock = vi.fn().mockResolvedValue(makeGrammarResponse([]));
    vi.stubGlobal("fetch", fetchMock);

    const { editor, cleanup } = createTestEditor("<p>Drafting sentence</p>");
    const endPos = editor.state.doc.content.size - 1;

    renderHook(() =>
      useGrammarAssist({
        editor,
        active: true,
        docSessionId: 1,
        ollamaUrl: "http://localhost:11434",
        model: "qwen2.5:1.5b",
        ollamaConnected: true,
        writingMode: "academic",
      }),
    );

    act(() => {
      editor.commands.insertContentAt(endPos, ".");
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(getGrammarState(editor.state).suggestions).toHaveLength(0);

    cleanup();
  });

  it("reviews sentence by sentence with progress, category filtering, caching, and ignore", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        makeGrammarResponse([
          {
            category: "grammar",
            original: "shows",
            replacement: "show",
            reason: "agreement",
          },
        ]),
      )
      .mockResolvedValueOnce(
        makeGrammarResponse([
          {
            category: "style",
            original: "work",
            replacement: "performs",
            reason: "more formal",
          },
        ]),
      )
      .mockResolvedValueOnce(makeGrammarResponse([]));
    vi.stubGlobal("fetch", fetchMock);

    const { editor, cleanup } = createTestEditor();
    const onNotify = vi.fn();

    const { result } = renderHook(() =>
      useGrammarAssist({
        editor,
        active: true,
        docSessionId: 1,
        ollamaUrl: "http://localhost:11434",
        model: "qwen2.5:1.5b",
        ollamaConnected: true,
        writingMode: "academic",
        onNotify,
      }),
    );

    await act(async () => {
      await result.current.checkGrammar();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.hasChecked).toBe(true);
    expect(result.current.progress).toEqual({ checked: 2, total: 2 });
    expect(result.current.suggestionCount).toBe(2);
    expect(result.current.suggestions.map((s) => s.category)).toEqual([
      "grammar",
      "style",
    ]);

    // Select second suggestion
    const secondId = result.current.suggestions[1].id;
    act(() => {
      result.current.selectSuggestion(secondId);
    });
    expect(result.current.activeSuggestion?.id).toBe(secondId);

    // Apply only "style" category -> keeps "grammar" suggestion
    act(() => {
      const applied = result.current.applyAll("style");
      expect(applied).toBe(1);
    });
    expect(result.current.suggestionCount).toBe(1);
    expect(result.current.suggestions[0].category).toBe("grammar");

    // Ignore remaining suggestion, then re-check:
    // Sentence 1 is unchanged -> cache hit (no fetch); Sentence 2 changed -> re-checked (1 fetch)
    act(() => {
      result.current.dismissById(result.current.suggestions[0].id);
    });
    expect(result.current.suggestionCount).toBe(0);

    await act(async () => {
      await result.current.checkGrammar();
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.current.suggestionCount).toBe(0);

    cleanup();
  });

  it("notifies cleanly when Ollama is offline and marks hasChecked when clean", async () => {
    const fetchMock = vi.fn().mockResolvedValue(makeGrammarResponse([]));
    vi.stubGlobal("fetch", fetchMock);

    const { editor, cleanup } = createTestEditor("<p>This sentence is fine.</p>");
    const onNotify = vi.fn();

    const { result, rerender } = renderHook(
      ({ connected }: { connected: boolean }) =>
        useGrammarAssist({
          editor,
          active: true,
          docSessionId: 1,
          ollamaUrl: "http://localhost:11434",
          model: "llama3.2",
          ollamaConnected: connected,
          onNotify,
        }),
      { initialProps: { connected: false } },
    );

    await act(async () => {
      await result.current.checkGrammar();
    });
    expect(onNotify).toHaveBeenCalledWith(
      "Connect Ollama in Settings to review grammar and style.",
      "info",
    );

    rerender({ connected: true });

    await act(async () => {
      await result.current.checkGrammar();
    });
    expect(result.current.hasChecked).toBe(true);
    expect(result.current.suggestionCount).toBe(0);

    cleanup();
  });
});
