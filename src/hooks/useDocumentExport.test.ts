import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { useDocumentExport } from "./useDocumentExport";

vi.mock("../lib/pdf", () => ({
  exportToPdf: vi.fn().mockResolvedValue(new Blob(["%PDF"], { type: "application/pdf" })),
}));

describe("useDocumentExport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does nothing when editorRef is null", async () => {
    const onNotify = vi.fn();
    const { result } = renderHook(() =>
      useDocumentExport({
        editorRef: { current: null },
        fileName: "Draft.md",
        pdfTheme: "modern",
        pdfCustomSettings: {},
        onNotify,
      }),
    );

    await act(async () => {
      await result.current.handleExportPdf();
    });

    expect(save).not.toHaveBeenCalled();
    expect(writeFile).not.toHaveBeenCalled();
    expect(onNotify).not.toHaveBeenCalled();
  });

  it("exports PDF and writes bytes when user confirms save dialog", async () => {
    const onNotify = vi.fn();
    const mockEditor = {
      getHTML: vi.fn().mockReturnValue("<p>Hello</p>"),
    } as unknown as Editor;

    const { result } = renderHook(() =>
      useDocumentExport({
        editorRef: { current: mockEditor },
        fileName: "Report.md",
        pdfTheme: "modern",
        pdfCustomSettings: {},
        onNotify,
      }),
    );

    await act(async () => {
      await result.current.handleExportPdf();
    });

    expect(save).toHaveBeenCalledWith({
      filters: [{ name: "PDF", extensions: ["pdf"] }],
      defaultPath: "Report.pdf",
    });
    expect(writeFile).toHaveBeenCalledTimes(1);
    expect(onNotify).toHaveBeenCalledWith(null);
    expect(result.current.exporting).toBeNull();
  });

  it("skips writing when user cancels save dialog", async () => {
    vi.mocked(save).mockResolvedValueOnce(null);
    const onNotify = vi.fn();
    const mockEditor = {
      getHTML: vi.fn().mockReturnValue("<p>Hello</p>"),
    } as unknown as Editor;

    const { result } = renderHook(() =>
      useDocumentExport({
        editorRef: { current: mockEditor },
        fileName: "Report.md",
        pdfTheme: "modern",
        pdfCustomSettings: {},
        onNotify,
      }),
    );

    await act(async () => {
      await result.current.handleExportPdf();
    });

    expect(writeFile).not.toHaveBeenCalled();
    expect(result.current.exporting).toBeNull();
  });

  it("notifies error when export fails", async () => {
    const { exportToPdf } = await import("../lib/pdf");
    vi.mocked(exportToPdf).mockRejectedValueOnce(new Error("boom"));
    const onNotify = vi.fn();
    const mockEditor = {
      getHTML: vi.fn().mockReturnValue("<p>Hello</p>"),
    } as unknown as Editor;

    const { result } = renderHook(() =>
      useDocumentExport({
        editorRef: { current: mockEditor },
        fileName: "Report.md",
        pdfTheme: "modern",
        pdfCustomSettings: {},
        onNotify,
      }),
    );

    await act(async () => {
      await result.current.handleExportPdf();
    });

    expect(onNotify).toHaveBeenCalledWith({
      message: "PDF export failed: Error: boom",
      kind: "error",
    });
    expect(result.current.exporting).toBeNull();
  });
});
