import { describe, it, expect, beforeEach, vi } from "vitest";

const { mockInitialize, mockRender } = vi.hoisted(() => ({
  mockInitialize: vi.fn(),
  mockRender: vi.fn(),
}));

vi.mock("mermaid", () => ({
  default: {
    initialize: mockInitialize,
    render: mockRender,
  },
}));

import { initMermaid, reinitMermaid, renderMermaid, __resetMermaidInit } from "./mermaid";

describe("mermaid", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetMermaidInit();
  });

  describe("initMermaid", () => {
    it("initializes mermaid with default theme", async () => {
      await initMermaid("light");
      expect(mockInitialize).toHaveBeenCalledWith(
        expect.objectContaining({ theme: "default" }),
      );
    });

    it("initializes mermaid with green theme", async () => {
      await initMermaid("green");
      expect(mockInitialize).toHaveBeenCalledWith(
        expect.objectContaining({ theme: "forest" }),
      );
    });

    it("does not re-initialize if already initialized", async () => {
      await initMermaid("light");
      const callCount = mockInitialize.mock.calls.length;

      await initMermaid("green"); // should be no-op
      expect(mockInitialize).toHaveBeenCalledTimes(callCount);
    });
  });

  describe("reinitMermaid", () => {
    it("resets and re-initializes with new theme", async () => {
      await initMermaid("light");
      await reinitMermaid("green");
      expect(mockInitialize).toHaveBeenCalledTimes(2);
      expect(mockInitialize).toHaveBeenLastCalledWith(
        expect.objectContaining({ theme: "forest" }),
      );
    });
  });

  describe("renderMermaid", () => {
    it("returns SVG on successful render", async () => {
      mockRender.mockResolvedValue({ svg: "<svg>...</svg>" });

      const result = await renderMermaid("flow-1", "graph TD; A-->B;", "light");
      expect(result).toEqual({ svg: "<svg>...</svg>", error: null });
    });

    it("returns error on render failure", async () => {
      mockRender.mockRejectedValue(new Error("Syntax error"));

      const result = await renderMermaid("flow-2", "invalid", "light");
      expect(result).toEqual({ svg: null, error: "Syntax error" });
    });

    it("handles non-Error rejection", async () => {
      mockRender.mockRejectedValue("string error");

      const result = await renderMermaid("flow-3", "invalid", "light");
      expect(result).toEqual({ svg: null, error: "string error" });
    });
  });
});