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

import { initMermaid, reinitMermaid, renderMermaid, renderMermaidForExport, __resetMermaidInit } from "./mermaid";

describe("mermaid", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetMermaidInit();
  });

  describe("initMermaid", () => {
    it("initializes mermaid with light theme", async () => {
      await initMermaid("light");
      expect(mockInitialize).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: "base",
          themeVariables: expect.objectContaining({
            primaryColor: "#EAF2FF",
            lineColor: "#94A3B8",
          }),
        }),
      );
    });

    it("initializes mermaid with green theme", async () => {
      await initMermaid("green");
      expect(mockInitialize).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: "base",
          themeVariables: expect.objectContaining({
            primaryColor: "#E3F5E9",
            lineColor: "#7FA98E",
          }),
        }),
      );
    });

    it("initializes mermaid with dark theme", async () => {
      await initMermaid("dark");
      expect(mockInitialize).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: "base",
          themeVariables: expect.objectContaining({
            background: "#1C1C1F",
            primaryColor: "#1E2B3C",
            textColor: "#F2F2F5",
          }),
        }),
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
        expect.objectContaining({
          theme: "base",
          themeVariables: expect.objectContaining({ primaryColor: "#E3F5E9" }),
        }),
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

    it("re-initializes mermaid automatically when theme changes", async () => {
      mockRender.mockResolvedValue({ svg: "<svg>...</svg>" });

      await renderMermaid("flow-4", "graph TD; A-->B;", "light");
      await renderMermaid("flow-5", "graph TD; A-->B;", "dark");
      expect(mockInitialize).toHaveBeenCalledTimes(2);
      expect(mockInitialize).toHaveBeenLastCalledWith(
        expect.objectContaining({
          theme: "base",
          themeVariables: expect.objectContaining({
            background: "#1C1C1F",
            primaryColor: "#1E2B3C",
            textColor: "#F2F2F5",
          }),
        }),
      );
    });
  });

  describe("renderMermaidForExport", () => {
    it("renders with htmlLabels:false then restores the interactive config", async () => {
      mockRender.mockResolvedValue({ svg: "<svg>export</svg>" });

      const result = await renderMermaidForExport("exp-1", "graph TD; A-->B", "light");

      expect(result).toEqual({ svg: "<svg>export</svg>", error: null });
      expect(mockRender).toHaveBeenCalledTimes(1);
      // First initialize disables html labels (canvas-safe), second restores them.
      expect(mockInitialize).toHaveBeenNthCalledWith(1, expect.objectContaining({ htmlLabels: false }));
      expect(mockInitialize).toHaveBeenNthCalledWith(2, expect.objectContaining({ htmlLabels: true }));
    });

    it("returns an error and still restores config when rendering fails", async () => {
      mockRender.mockRejectedValue(new Error("boom"));

      const result = await renderMermaidForExport("exp-2", "bad", "green");

      expect(result).toEqual({ svg: null, error: "boom" });
      expect(mockInitialize).toHaveBeenNthCalledWith(1, expect.objectContaining({ htmlLabels: false, theme: "base", themeVariables: expect.objectContaining({ primaryColor: "#E3F5E9" }) }));
      expect(mockInitialize).toHaveBeenNthCalledWith(2, expect.objectContaining({ htmlLabels: true }));
    });
  });
});