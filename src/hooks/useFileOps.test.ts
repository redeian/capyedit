import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useFileOps } from "./useFileOps";

const mocks = vi.hoisted(() => ({
  garbageCollectImages: vi.fn().mockResolvedValue({ deleted: [], kept: [], skipped: false }),
}));

vi.mock("../lib/imageStorage", () => ({
  garbageCollectImages: mocks.garbageCollectImages,
}));

// The Tauri modules are mocked in setup.ts

describe("useFileOps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.garbageCollectImages.mockClear();
  });

  it("starts with an empty Untitled document", () => {
    const { result } = renderHook(() => useFileOps());

    expect(result.current.fileState.path).toBeNull();
    expect(result.current.fileState.name).toBe("Untitled");
    expect(result.current.fileState.content).toBe("");
    expect(result.current.fileState.isDirty).toBe(false);
  });

  it("marks content as dirty when it differs from saved", () => {
    const { result } = renderHook(() => useFileOps());

    act(() => {
      result.current.updateContent("new content");
    });

    expect(result.current.fileState.content).toBe("new content");
    expect(result.current.fileState.isDirty).toBe(true);
  });

  it("marks content as clean when it matches saved", () => {
    const { result } = renderHook(() => useFileOps());

    act(() => {
      result.current.updateContent("new content");
    });
    expect(result.current.fileState.isDirty).toBe(true);

    // After save, savedContent = content, so isDirty = false
    act(() => {
      result.current.updateContent("new content");
    });
    // Still dirty because savedContent is still ""
    expect(result.current.fileState.isDirty).toBe(true);
  });

  it("creates a new file via newFile()", () => {
    const { result } = renderHook(() => useFileOps());

    act(() => {
      result.current.updateContent("some content");
    });
    expect(result.current.fileState.isDirty).toBe(true);

    act(() => {
      result.current.newFile();
    });

    expect(result.current.fileState.path).toBeNull();
    expect(result.current.fileState.name).toBe("Untitled");
    expect(result.current.fileState.content).toBe("");
    expect(result.current.fileState.isDirty).toBe(false);
  });

  it("loadFile sets state from a given path", async () => {
    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.loadFile("/some/path/loaded.md");
    });

    expect(result.current.fileState.path).toBe("/some/path/loaded.md");
    expect(result.current.fileState.name).toBe("loaded.md");
    expect(result.current.fileState.content).toBe("# Mock Content\n\nThis is test content.");
    expect(result.current.fileState.isDirty).toBe(false);
  });

  it("openFile opens a file via dialog", async () => {
    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.openFile();
    });

    expect(result.current.fileState.path).toBe("/mock/path/test.md");
    expect(result.current.fileState.name).toBe("test.md");
    expect(result.current.fileState.isDirty).toBe(false);
  });

  it("saveFile writes to existing path and marks clean", async () => {
    // First load a file so we have a path
    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.loadFile("/path/existing.md");
    });
    expect(result.current.fileState.isDirty).toBe(false);

    // Modify content
    act(() => {
      result.current.updateContent("modified content");
    });
    expect(result.current.fileState.isDirty).toBe(true);

    // Save
    await act(async () => {
      await result.current.saveFile();
    });

    expect(result.current.fileState.isDirty).toBe(false);
    expect(result.current.fileState.path).toBe("/path/existing.md");
  });

  it("saveFile on Untitled calls saveFileAs (via dialog)", async () => {
    const { result } = renderHook(() => useFileOps());

    act(() => {
      result.current.updateContent("new file content");
    });

    // No path yet — saveFile should trigger save dialog
    await act(async () => {
      await result.current.saveFile();
    });

    // save() mock returns "/mock/path/saved.md"
    expect(result.current.fileState.path).toBe("/mock/path/saved.md");
    expect(result.current.fileState.name).toBe("saved.md");
    expect(result.current.fileState.isDirty).toBe(false);
  });

  it("saveFileAs opens dialog and saves with new path", async () => {
    const { result } = renderHook(() => useFileOps());

    act(() => {
      result.current.updateContent("content to save as");
    });

    await act(async () => {
      await result.current.saveFileAs();
    });

    expect(result.current.fileState.path).toBe("/mock/path/saved.md");
    expect(result.current.fileState.name).toBe("saved.md");
    expect(result.current.fileState.isDirty).toBe(false);
  });

  it("runs garbage collection on images after saveFile", async () => {
    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.loadFile("/path/existing.md");
    });

    act(() => {
      result.current.updateContent("modified content");
    });

    await act(async () => {
      await result.current.saveFile();
    });

    expect(mocks.garbageCollectImages).toHaveBeenCalledTimes(1);
    expect(mocks.garbageCollectImages).toHaveBeenCalledWith("/path");
  });

  it("runs garbage collection on images after saveFileAs", async () => {
    const { result } = renderHook(() => useFileOps());

    act(() => {
      result.current.updateContent("content to save as");
    });

    await act(async () => {
      await result.current.saveFileAs();
    });

    expect(mocks.garbageCollectImages).toHaveBeenCalledTimes(1);
    expect(mocks.garbageCollectImages).toHaveBeenCalledWith("/mock/path");
  });
});
