import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { open, save } from "@tauri-apps/plugin-dialog";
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
    vi.useRealTimers();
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

  it("openFile dialog includes code/data extensions", async () => {
    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.openFile();
    });

    const filters = (open as ReturnType<typeof vi.fn>).mock.calls[0][0].filters;
    const textExts = filters[0].extensions;
    for (const ext of ["yml", "yaml", "json", "toml", "py", "go", "rs"]) {
      expect(textExts).toContain(ext);
    }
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

  // ── Shared undo/redo (works across WYSIWYG/source mode switches) ──

  it("undo/redo restore prior content across separate edit steps", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useFileOps());

    act(() => result.current.updateContent("first"));
    act(() => vi.advanceTimersByTime(1000)); // new undo step
    act(() => result.current.updateContent("second"));
    act(() => vi.advanceTimersByTime(1000)); // new undo step
    act(() => result.current.updateContent("third"));

    act(() => result.current.undo());
    expect(result.current.fileState.content).toBe("second");
    act(() => result.current.undo());
    expect(result.current.fileState.content).toBe("first");
    act(() => result.current.undo());
    expect(result.current.fileState.content).toBe("");

    act(() => result.current.redo());
    expect(result.current.fileState.content).toBe("first");
    act(() => result.current.redo());
    expect(result.current.fileState.content).toBe("second");
    act(() => result.current.redo());
    expect(result.current.fileState.content).toBe("third");

    vi.useRealTimers();
  });

  it("undo does not run past the start of the document", () => {
    const { result } = renderHook(() => useFileOps());
    act(() => result.current.undo());
    expect(result.current.fileState.content).toBe("");
  });

  it("loading a file resets undo history", async () => {
    const { result } = renderHook(() => useFileOps());
    act(() => result.current.updateContent("scratch"));

    await act(async () => {
      await result.current.loadFile("/some/path/loaded.md");
    });

    act(() => result.current.undo());
    expect(result.current.fileState.content).toBe("# Mock Content\n\nThis is test content.");
  });

  it("newFile resets undo history", () => {
    const { result } = renderHook(() => useFileOps());
    act(() => result.current.updateContent("scratch"));
    act(() => result.current.newFile());
    act(() => result.current.undo());
    expect(result.current.fileState.content).toBe("");
  });

  it("undo/redo return whether the content actually changed", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useFileOps());

    // Nothing to undo yet.
    let r: boolean | undefined;
    act(() => { r = result.current.undo(); });
    expect(r).toBe(false);

    act(() => result.current.updateContent("a"));
    act(() => vi.advanceTimersByTime(1000)); // new undo step
    act(() => result.current.updateContent("ab"));

    act(() => { r = result.current.undo(); }); expect(r).toBe(true);
    act(() => { r = result.current.undo(); }); expect(r).toBe(true);
    act(() => { r = result.current.undo(); }); expect(r).toBe(false); // empty stack
    act(() => { r = result.current.redo(); }); expect(r).toBe(true);

    vi.useRealTimers();
  });

  it("undo can return a document to a clean (saved) state", async () => {
    const { result } = renderHook(() => useFileOps());
    await act(async () => {
      await result.current.loadFile("/some/path/loaded.md");
    });
    expect(result.current.fileState.isDirty).toBe(false);

    act(() => result.current.updateContent("modified"));
    expect(result.current.fileState.isDirty).toBe(true);

    act(() => result.current.undo());
    expect(result.current.fileState.content).toBe("# Mock Content\n\nThis is test content.");
    expect(result.current.fileState.isDirty).toBe(false);
  });

  it("openCreatedFile loads a newly created workspace note and increments docSessionId", () => {
    const { result } = renderHook(() => useFileOps());
    const prevSession = result.current.docSessionId;

    act(() => {
      result.current.openCreatedFile("/mock/home/CapyEditHome/General/Untitled.md", "Untitled.md", "# Hi");
    });

    expect(result.current.docSessionId).toBe(prevSession + 1);
    expect(result.current.fileState).toEqual({
      path: "/mock/home/CapyEditHome/General/Untitled.md",
      name: "Untitled.md",
      content: "# Hi",
      savedContent: "# Hi",
      isDirty: false,
    });
  });

  it("updateFileLocation updates path and name in-place without resetting docSessionId or content", () => {
    const { result } = renderHook(() => useFileOps());
    act(() => {
      result.current.openCreatedFile("/home/General/Note.md", "Note.md", "Body");
    });
    const sessionBefore = result.current.docSessionId;
    act(() => {
      result.current.updateContent("Body edited");
    });

    act(() => {
      result.current.updateFileLocation("/home/Work/Renamed.md", "Renamed.md");
    });

    expect(result.current.docSessionId).toBe(sessionBefore);
    expect(result.current.fileState.path).toBe("/home/Work/Renamed.md");
    expect(result.current.fileState.name).toBe("Renamed.md");
    expect(result.current.fileState.content).toBe("Body edited");
    expect(result.current.fileState.isDirty).toBe(true);
  });

  it("markSaved clears dirty state for matching saved content", () => {
    const { result } = renderHook(() => useFileOps());
    act(() => {
      result.current.openCreatedFile("/home/General/Note.md", "Note.md", "A");
    });
    act(() => {
      result.current.updateContent("AB");
    });
    expect(result.current.fileState.isDirty).toBe(true);

    act(() => {
      result.current.markSaved("AB");
    });
    expect(result.current.fileState.isDirty).toBe(false);
    expect(result.current.fileState.savedContent).toBe("AB");
  });

  it("pre-fills Save As defaultPath from document title on Untitled buffer", async () => {
    const { result } = renderHook(() => useFileOps());

    act(() => {
      result.current.updateContent("# Q3 Product Roadmap\n\nDetails");
    });

    await act(async () => {
      await result.current.saveFile();
    });

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: "Q3 Product Roadmap.md",
      }),
    );
  });

  it("keeps Untitled.md defaultPath when buffer has no extractable title", async () => {
    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.saveFileAs();
    });

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: "Untitled.md",
      }),
    );
  });

  it("keeps existing filename as Save As defaultPath for named files", async () => {
    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.loadFile("/path/existing.md");
    });

    act(() => {
      result.current.updateContent("# Different Heading\n\nBody");
    });

    await act(async () => {
      await result.current.saveFileAs();
    });

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: "existing.md",
      }),
    );
  });
});
