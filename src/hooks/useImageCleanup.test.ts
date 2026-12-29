import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useImageCleanup } from "./useImageCleanup";

const mocks = vi.hoisted(() => ({
  garbageCollectImages: vi.fn(),
}));

vi.mock("../lib/imageStorage", () => ({
  garbageCollectImages: mocks.garbageCollectImages,
}));

describe("useImageCleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("notifies info when no file path is set", async () => {
    const onNotify = vi.fn();
    const { result } = renderHook(() =>
      useImageCleanup({ filePath: null, onNotify }),
    );

    await act(async () => {
      await result.current();
    });

    expect(onNotify).toHaveBeenCalledWith(
      "Save the file first to clean up its images",
      "info",
    );
    expect(mocks.garbageCollectImages).not.toHaveBeenCalled();
  });

  it("runs garbage collection and notifies success when images are deleted", async () => {
    mocks.garbageCollectImages.mockResolvedValue({
      deleted: ["orphan.png"],
      kept: [],
      skipped: false,
    });
    const onNotify = vi.fn();
    const { result } = renderHook(() =>
      useImageCleanup({ filePath: "/docs/doc.md", onNotify }),
    );

    await act(async () => {
      await result.current();
    });

    expect(mocks.garbageCollectImages).toHaveBeenCalledWith("/docs");
    expect(onNotify).toHaveBeenCalledWith("Cleaned up 1 unused image", "info");
  });

  it("notifies info when no unused images are found", async () => {
    mocks.garbageCollectImages.mockResolvedValue({
      deleted: [],
      kept: [],
      skipped: false,
    });
    const onNotify = vi.fn();
    const { result } = renderHook(() =>
      useImageCleanup({ filePath: "/docs/doc.md", onNotify }),
    );

    await act(async () => {
      await result.current();
    });

    expect(onNotify).toHaveBeenCalledWith("No unused images found", "info");
  });

  it("notifies error when garbage collection fails", async () => {
    mocks.garbageCollectImages.mockRejectedValue(new Error("read failed"));
    const onNotify = vi.fn();
    const { result } = renderHook(() =>
      useImageCleanup({ filePath: "/docs/doc.md", onNotify }),
    );

    await act(async () => {
      await result.current();
    });

    expect(onNotify).toHaveBeenCalledWith(
      "Failed to clean up images: Error: read failed",
      "error",
    );
  });

  it("uses plural form when multiple images are deleted", async () => {
    mocks.garbageCollectImages.mockResolvedValue({
      deleted: ["a.png", "b.png"],
      kept: [],
      skipped: false,
    });
    const onNotify = vi.fn();
    const { result } = renderHook(() =>
      useImageCleanup({ filePath: "/docs/doc.md", onNotify }),
    );

    await act(async () => {
      await result.current();
    });

    expect(onNotify).toHaveBeenCalledWith("Cleaned up 2 unused images", "info");
  });

  it("skips garbage collection when shouldSkipGc returns true", async () => {
    const onNotify = vi.fn();
    const { result } = renderHook(() =>
      useImageCleanup({
        filePath: "/docs/doc.md",
        shouldSkipGc: () => true,
        onNotify,
      }),
    );

    await act(async () => {
      await result.current();
    });

    expect(mocks.garbageCollectImages).not.toHaveBeenCalled();
    expect(onNotify).toHaveBeenCalledWith(
      "Skipped image cleanup because another window is open in this folder",
      "info",
    );
  });
});
