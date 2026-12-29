import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useImagePaste } from "./useImagePaste";

const mocks = vi.hoisted(() => ({
  saveImage: vi.fn(),
  resolveImageToBlobUrl: vi.fn(),
  registerBlobUrl: vi.fn(),
  clearBlobUrlCache: vi.fn(),
}));

vi.mock("../lib/imageStorage", () => ({
  saveImage: mocks.saveImage,
}));

vi.mock("../lib/imageManager", () => ({
  resolveImageToBlobUrl: mocks.resolveImageToBlobUrl,
  registerBlobUrl: mocks.registerBlobUrl,
  clearBlobUrlCache: mocks.clearBlobUrlCache,
}));

function createFakeEditor() {
  const element = document.createElement("div");
  element.contentEditable = "true";
  const run = vi.fn().mockReturnValue(true);
  const setImage = vi.fn().mockReturnValue({ run });
  const focus = vi.fn().mockReturnValue({ setImage });
  const chain = vi.fn().mockReturnValue({ focus });
  return {
    editor: {
      isDestroyed: false,
      view: { dom: element },
      chain,
    } as any,
    element,
    run,
    setImage,
  };
}

function createPasteEventWithPng(files: File[]) {
  const event = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(event, "clipboardData", {
    value: {
      items: files.map((file) => ({
        type: file.type,
        getAsFile: () => file,
        kind: "file",
      })),
      files,
    },
  });
  return event;
}

describe("useImagePaste", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveImage.mockResolvedValue({
      relativePath: "assets/abc123.png",
      filename: "abc123.png",
      hash: "abc123",
      fullPath: "/docs/mydoc/assets/abc123.png",
    });
    mocks.resolveImageToBlobUrl.mockResolvedValue("blob:test-url");
  });

  it("saves pasted images using content-addressable storage", async () => {
    const { editor, element } = createFakeEditor();
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "paste.png", {
      type: "image/png",
    });

    renderHook(() =>
      useImagePaste({
        editor,
        filePath: "/docs/mydoc/doc.md",
        onError: vi.fn(),
        onNeedSave: vi.fn(),
      }),
    );

    const event = createPasteEventWithPng([file]);
    element.dispatchEvent(event);

    // Wait for async paste handler
    await new Promise((r) => setTimeout(r, 10));

    expect(mocks.saveImage).toHaveBeenCalledTimes(1);
    expect(mocks.saveImage).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      "/docs/mydoc",
    );
  });

  it("inserts the resolved blob URL into the editor", async () => {
    const { editor, element, setImage } = createFakeEditor();
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "paste.png", {
      type: "image/png",
    });

    renderHook(() =>
      useImagePaste({
        editor,
        filePath: "/docs/mydoc/doc.md",
        onError: vi.fn(),
        onNeedSave: vi.fn(),
      }),
    );

    const event = createPasteEventWithPng([file]);
    element.dispatchEvent(event);

    await new Promise((r) => setTimeout(r, 10));

    expect(mocks.resolveImageToBlobUrl).toHaveBeenCalledWith(
      "assets/abc123.png",
      "/docs/mydoc",
    );
    expect(setImage).toHaveBeenCalledWith({ src: "blob:test-url" });
  });

  it("calls onNeedSave when no file path is set", async () => {
    const { editor, element } = createFakeEditor();
    const onNeedSave = vi.fn();
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "paste.png", {
      type: "image/png",
    });

    renderHook(() =>
      useImagePaste({
        editor,
        filePath: null,
        onError: vi.fn(),
        onNeedSave,
      }),
    );

    const event = createPasteEventWithPng([file]);
    element.dispatchEvent(event);

    await new Promise((r) => setTimeout(r, 10));

    expect(onNeedSave).toHaveBeenCalledTimes(1);
    expect(mocks.saveImage).not.toHaveBeenCalled();
  });
});
