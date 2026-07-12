import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useRecentFiles } from "./useRecentFiles";

describe("useRecentFiles", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts with an empty list", () => {
    const { result } = renderHook(() => useRecentFiles());
    expect(result.current.recentFiles).toEqual([]);
  });

  it("adds a file to the recent list", () => {
    const { result } = renderHook(() => useRecentFiles());

    act(() => {
      result.current.addRecentFile("/path/to/file.md", "file.md");
    });

    expect(result.current.recentFiles).toHaveLength(1);
    expect(result.current.recentFiles[0].path).toBe("/path/to/file.md");
    expect(result.current.recentFiles[0].name).toBe("file.md");
    expect(result.current.recentFiles[0].openedAt).toBeGreaterThan(0);
  });

  it("adds new files to the front of the list", () => {
    const { result } = renderHook(() => useRecentFiles());

    act(() => {
      result.current.addRecentFile("/path/first.md", "first.md");
    });
    act(() => {
      result.current.addRecentFile("/path/second.md", "second.md");
    });

    expect(result.current.recentFiles).toHaveLength(2);
    expect(result.current.recentFiles[0].name).toBe("second.md");
    expect(result.current.recentFiles[1].name).toBe("first.md");
  });

  it("deduplicates when re-adding an existing file", () => {
    const { result } = renderHook(() => useRecentFiles());

    act(() => {
      result.current.addRecentFile("/path/a.md", "a.md");
    });
    act(() => {
      result.current.addRecentFile("/path/b.md", "b.md");
    });
    act(() => {
      result.current.addRecentFile("/path/a.md", "a.md");
    });

    // Should be 2 entries, with a.md at the front
    expect(result.current.recentFiles).toHaveLength(2);
    expect(result.current.recentFiles[0].name).toBe("a.md");
    expect(result.current.recentFiles[1].name).toBe("b.md");
  });

  it("caps at 10 recent files", () => {
    const { result } = renderHook(() => useRecentFiles());

    for (let i = 0; i < 12; i++) {
      act(() => {
        result.current.addRecentFile(`/path/file${i}.md`, `file${i}.md`);
      });
    }

    expect(result.current.recentFiles).toHaveLength(10);
    // The oldest (file0, file1) should be dropped
    expect(result.current.recentFiles[0].name).toBe("file11.md");
    expect(result.current.recentFiles[9].name).toBe("file2.md");
  });

  it("removes a file from the recent list", () => {
    const { result } = renderHook(() => useRecentFiles());

    act(() => {
      result.current.addRecentFile("/path/file.md", "file.md");
    });
    expect(result.current.recentFiles).toHaveLength(1);

    act(() => {
      result.current.removeRecentFile("/path/file.md");
    });

    expect(result.current.recentFiles).toHaveLength(0);
  });

  it("clears all recent files", () => {
    const { result } = renderHook(() => useRecentFiles());

    act(() => {
      result.current.addRecentFile("/path/a.md", "a.md");
      result.current.addRecentFile("/path/b.md", "b.md");
    });
    expect(result.current.recentFiles).toHaveLength(2);

    act(() => {
      result.current.clearRecentFiles();
    });

    expect(result.current.recentFiles).toHaveLength(0);
  });

  it("persists to localStorage", () => {
    const { result } = renderHook(() => useRecentFiles());

    act(() => {
      result.current.addRecentFile("/path/file.md", "file.md");
    });

    // Re-render a new instance — should load from localStorage
    const { result: result2 } = renderHook(() => useRecentFiles());
    expect(result2.current.recentFiles).toHaveLength(1);
    expect(result2.current.recentFiles[0].path).toBe("/path/file.md");
  });

  it("handles corrupted localStorage gracefully", () => {
    localStorage.setItem("capyedit-recent-files", "not-valid-json");

    const { result } = renderHook(() => useRecentFiles());
    expect(result.current.recentFiles).toEqual([]);
  });
});
