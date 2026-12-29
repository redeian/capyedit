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

  it("refines document with reorder and inline Track Changes via refineDocument", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: {
            content:
              "[P2] Second paragraph nicely concludes.\n\n[P1] First paragraph introduces clearly.",
          },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { editor, cleanup } = createTestEditor(
      "<p>First paragraph introduces clearly.</p><p>Second paragraph concludes.</p>",
    );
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
      await result.current.refineDocument({ preset: "restructure" });
    });

    expect(result.current.hasChecked).toBe(true);
    expect(result.current.displayMode).toBe("track");
    expect(result.current.suggestions.some((s) => s.kind === "reorder")).toBe(true);
    expect(
      result.current.suggestions.some(
        (s) => s.kind === "inline" && s.replacement.includes("nicely"),
      ),
    ).toBe(true);

    // Toggle Clean / Track mode
    act(() => {
      result.current.setDisplayMode("clean");
    });
    expect(result.current.displayMode).toBe("clean");
    expect(getGrammarState(editor.state).displayMode).toBe("clean");

    cleanup();
  });

  it("converts external rewrite into Track Changes via reviewExternalRewrite", () => {
    const { editor, cleanup } = createTestEditor("<p>The system produce errors.</p>");
    editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
    const onNotify = vi.fn();

    const { result } = renderHook(() =>
      useGrammarAssist({
        editor,
        active: true,
        docSessionId: 1,
        ollamaUrl: "http://localhost:11434",
        model: "qwen2.5:1.5b",
        ollamaConnected: true,
        onNotify,
      }),
    );

    let count = 0;
    act(() => {
      count = result.current.reviewExternalRewrite(
        "The system produces fewer errors.",
        "Improve",
      );
    });
    expect(count).toBeGreaterThanOrEqual(1);
    expect(result.current.hasChecked).toBe(true);
    expect(result.current.displayMode).toBe("track");

    // Identical text reports cleanly
    let zeroCount = -1;
    act(() => {
      zeroCount = result.current.reviewExternalRewrite(
        "The system produce errors.",
        "Improve",
      );
    });
    expect(zeroCount).toBe(0);
    expect(onNotify).toHaveBeenCalledWith("No changes suggested.", "info");

    cleanup();
  });

  it("applies all suggestions when applyAll receives an unexpected non-string event object", () => {
    const { editor, cleanup } = createTestEditor("<p>She go home. He like apples.</p>");
    const { result } = renderHook(() =>
      useGrammarAssist({
        editor,
        active: true,
        docSessionId: 1,
        ollamaUrl: "http://localhost:11434",
        model: "qwen2.5:1.5b",
        ollamaConnected: true,
      }),
    );

    act(() => {
      result.current.reviewExternalRewrite(
        "She goes home. He likes apples.",
        "Polish",
      );
    });
    expect(result.current.suggestionCount).toBeGreaterThanOrEqual(2);

    let applied = 0;
    act(() => {
      applied = result.current.applyAll({} as unknown as "all");
    });
    expect(applied).toBeGreaterThanOrEqual(2);
    expect(result.current.suggestionCount).toBe(0);
    expect(editor.state.doc.textContent).toBe("She goes home. He likes apples.");

    cleanup();
  });
});
