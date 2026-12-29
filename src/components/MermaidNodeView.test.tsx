import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { writeImage } from "@tauri-apps/plugin-clipboard-manager";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { MermaidNodeView } from "./MermaidNodeView";

// Stub the mermaid renderer so the node view resolves a simple SVG synchronously.
vi.mock("../lib/mermaid", () => {
  const MOCK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" width="100" height="50"><rect width="100" height="50" fill="#ffffff"/><text x="50" y="25">A --&gt; B</text></svg>`;
  return {
    renderMermaid: vi.fn().mockResolvedValue({ svg: MOCK_SVG, error: null }),
    renderMermaidForExport: vi.fn().mockResolvedValue({ svg: MOCK_SVG, error: null }),
    svgToPngBlob: vi.fn().mockResolvedValue(new Blob(["png"], { type: "image/png" })),
  };
});

// jsdom has no canvas toBlob/2d drawing for SVG rasterisation. Stub canvas so
// svgToPngBlob produces a real Blob without touching a real 2d context.
beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  const noop = () => {};
  const ctx = {
    fillStyle: "",
    fillRect: noop,
    drawImage: noop,
  };
  const originalCreateElement = Document.prototype.createElement;
  vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
    const el = originalCreateElement.call(document, tag) as HTMLCanvasElement & {
      getContext: () => typeof ctx;
    };
    if (tag === "canvas") {
      (el as any).getContext = () => ctx;
      (el as any).toBlob = (cb: (b: Blob | null) => void) =>
        cb(new Blob(["png"], { type: "image/png" }));
    }
    return el as unknown as HTMLElement;
  });
  // Stub object-URL APIs jsdom lacks.
  (URL as any).createObjectURL = vi.fn(() => "blob:mock");
  (URL as any).revokeObjectURL = vi.fn();
  // A fake Image that resolves immediately once a src is assigned.
  class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    _src = "";
    set src(v: string) {
      this._src = v;
      if (this.onload) setTimeout(() => this.onload?.(), 0);
    }
    get src() {
      return this._src;
    }
  }
  (global as any).Image = FakeImage;
});

const baseProps: any = {
  selected: false,
  getPos: () => 0,
  node: {
    attrs: { source: "graph TD; A-->B" },
    nodeSize: 1,
    type: { create: (attrs: any) => ({ attrs }) },
  },
  editor: {
    state: { tr: {} },
    view: { dispatch: vi.fn() },
  },
};

describe("MermaidNodeView copy/download", () => {
  it("renders Copy and Download buttons when a diagram is rendered", async () => {
    render(<MermaidNodeView {...baseProps} />);
    await waitFor(() =>
      expect(document.querySelector("svg")).toBeTruthy(),
    );
    expect(screen.getByRole("button", { name: /Copy/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Download/ })).toBeInTheDocument();
  });

  it("copies the rendered diagram as a PNG via the clipboard plugin", async () => {
    render(<MermaidNodeView {...baseProps} />);
    await waitFor(() =>
      expect(document.querySelector("svg")).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: /Copy/ }));
    await waitFor(() => expect(writeImage).toHaveBeenCalled());
    const arg = (writeImage as any).mock.calls[0][0];
    expect(arg).toBeInstanceOf(Uint8Array);
  });

  it("downloads the rendered diagram via the save dialog and writeFile", async () => {
    render(<MermaidNodeView {...baseProps} />);
    await waitFor(() =>
      expect(document.querySelector("svg")).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: /Download/ }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    await waitFor(() => expect(writeFile).toHaveBeenCalled());
    expect(writeFile).toHaveBeenCalledWith(
      "/mock/path/saved.md",
      expect.any(Uint8Array),
    );
  });
});
