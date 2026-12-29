import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useOllama } from "./useOllama";

describe("useOllama hook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("initializes with default settings", () => {
    const { result } = renderHook(() => useOllama());
    expect(result.current.settings.url).toBe("http://localhost:11434");
    expect(["idle", "connecting"]).toContain(result.current.connectionStatus);
  });

  it("calls /api/chat when messages array is provided", async () => {
    const mockResponseText = JSON.stringify({
      model: "llama3.2",
      message: { role: "assistant", content: "Chat response" },
      done: true,
    }) + "\n";

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => {
          let readCount = 0;
          return {
            read: async () => {
              if (readCount === 0) {
                readCount++;
                return { done: false, value: new TextEncoder().encode(mockResponseText) };
              }
              return { done: true, value: undefined };
            },
          };
        },
      },
    });

    global.fetch = mockFetch;

    const { result } = renderHook(() => useOllama());

    act(() => {
      result.current.selectModel("llama3.2");
    });

    let tokenResult = "";
    let finalResult = "";
    await act(async () => {
      finalResult = await result.current.generate({
        prompt: "Current query",
        messages: [
          { role: "user", content: "Previous question" },
          { role: "assistant", content: "Previous answer" },
          { role: "user", content: "Current query" },
        ],
        onToken: (tok) => {
          tokenResult += tok;
        },
      });
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:11434/api/chat",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"messages":[{"role":"user","content":"Previous question"},{"role":"assistant","content":"Previous answer"},{"role":"user","content":"Current query"}]'),
      }),
    );
    expect(finalResult).toBe("Chat response");
    expect(tokenResult).toBe("Chat response");
  });
});
