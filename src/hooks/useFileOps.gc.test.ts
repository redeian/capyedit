import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useFileOps } from "./useFileOps";

// Virtual in-memory file system for this integration test.
const files = new Map<string, Uint8Array>();
const dirs = new Map<string, string[]>();

function setFile(path: string, content: string) {
  files.set(path, new TextEncoder().encode(content));
}

function getFile(path: string): string {
  const data = files.get(path);
  if (!data) throw new Error(`File not found: ${path}`);
  return new TextDecoder().decode(data);
}

function setDir(path: string, entries: string[]) {
  dirs.set(path, entries);
}

const fsMocks = vi.hoisted(() => ({
  readTextFile: vi.fn(async (path: string) => {
    return getFile(path);
  }),
  writeTextFile: vi.fn(async (path: string, content: string) => {
    setFile(path, content);
  }),
  readDir: vi.fn(async (path: string) => {
    const entries = dirs.get(path) || [];
    return entries.map((name) => ({
      name,
      isFile: !name.endsWith("/"),
      isDirectory: name.endsWith("/"),
      isSymlink: false,
    }));
  }),
  remove: vi.fn(async (path: string) => {
    files.delete(path);
    for (const [dir, entries] of dirs) {
      const name = path.replace(`${dir}/`, "");
      if (entries.includes(name)) {
        dirs.set(
          dir,
          entries.filter((e) => e !== name),
        );
      }
    }
  }),
  exists: vi.fn(async (_path: string) => true),
  mkdir: vi.fn(async () => {}),
  writeFile: vi.fn(async (path: string, data: Uint8Array) => {
    files.set(path, data);
  }),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: fsMocks.readTextFile,
  writeTextFile: fsMocks.writeTextFile,
  readDir: fsMocks.readDir,
  remove: fsMocks.remove,
  exists: fsMocks.exists,
  mkdir: fsMocks.mkdir,
  writeFile: fsMocks.writeFile,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn().mockResolvedValue("/docs/doc.md"),
  save: vi.fn().mockResolvedValue("/docs/doc.md"),
}));

// Need createImageBitmap for imageStorage.optimizeImage in case any image is saved.
Object.defineProperty(globalThis, "createImageBitmap", {
  value: vi.fn().mockResolvedValue({
    width: 100,
    height: 100,
    close: vi.fn(),
  }),
  writable: true,
  configurable: true,
});

describe("useFileOps garbage collection integration", () => {
  beforeEach(() => {
    files.clear();
    dirs.clear();
    vi.clearAllMocks();
  });

  it("keeps an image that is still referenced by another document", async () => {
    setFile("/docs/doc.md", "![Photo](assets/abc123.png)\n\nHello.");
    setFile("/docs/other.md", "![Same photo](assets/abc123.png)");
    setDir("/docs", ["doc.md", "other.md", "assets/"]);
    setDir("/docs/assets", ["abc123.png"]);
    setFile("/docs/assets/abc123.png", "fake-image-data");

    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.loadFile("/docs/doc.md");
    });

    act(() => {
      result.current.updateContent("Hello.");
    });

    await act(async () => {
      await result.current.saveFile();
    });

    expect(getFile("/docs/doc.md")).toBe("Hello.");
    // The image is still used by other.md, so it must be kept.
    expect(files.has("/docs/assets/abc123.png")).toBe(true);
    expect(fsMocks.remove).not.toHaveBeenCalled();
  });

  it("deletes orphaned image assets after save", async () => {
    // Initial document references an image.
    setFile("/docs/doc.md", "![Photo](assets/abc123.png)\n\nHello.");
    setDir("/docs", ["doc.md", "assets/"]);
    setDir("/docs/assets", ["abc123.png"]);
    setFile("/docs/assets/abc123.png", "fake-image-data");

    const { result } = renderHook(() => useFileOps());

    await act(async () => {
      await result.current.loadFile("/docs/doc.md");
    });

    expect(result.current.fileState.content).toContain("assets/abc123.png");

    // User deletes the image reference.
    act(() => {
      result.current.updateContent("Hello.");
    });

    // Save the document.
    await act(async () => {
      await result.current.saveFile();
    });

    // The saved file should no longer reference the image.
    expect(getFile("/docs/doc.md")).toBe("Hello.");

    // The orphaned asset should have been removed by garbageCollectImages.
    expect(files.has("/docs/assets/abc123.png")).toBe(false);
    expect(fsMocks.remove).toHaveBeenCalledWith("/docs/assets/abc123.png");
  });
});
