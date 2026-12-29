import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useFileDrop } from "./useFileDrop";

const mocks = vi.hoisted(() => ({
  saveImage: vi.fn(),
  resolveImageToBlobUrl: vi.fn(),
  registerBlobUrl: vi.fn(),
  clearBlobUrlCache: vi.fn(),
  listen: vi.fn(),
  readFile: vi.fn().mockResolvedValue(new Uint8Array([0x89, 0x50, 0x4e, 0x47])),
}));

vi.mock("../lib/imageStorage", () => ({
  saveImage: mocks.saveImage,
}));

vi.mock("../lib/imageManager", () => ({
  resolveImageToBlobUrl: mocks.resolveImageToBlobUrl,
  registerBlobUrl: mocks.registerBlobUrl,
  clearBlobUrlCache: mocks.clearBlobUrlCache,
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: mocks.listen.mockResolvedValue(() => {}),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  readFile: mocks.readFile,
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

function createDropEventWithFile(file: File) {
  const event = new Event("drop", { bubbles: true, cancelable: true }) as DragEvent;
  Object.defineProperty(event, "dataTransfer", {
    value: {
      files: [file],
      types: ["Files"],
    },
  });
  return event;
}

describe("useFileDrop", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveImage.mockResolvedValue({
      relativePath: "assets/drop123.png",
      filename: "drop123.png",
      hash: "drop123",
      fullPath: "/docs/mydoc/assets/drop123.png",
    });
    mocks.resolveImageToBlobUrl.mockResolvedValue("blob:drop-url");
  });

  it("saves browser-dropped images using content-addressable storage", async () => {
    const { editor, element } = createFakeEditor();
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "drop.png", {
      type: "image/png",
    });

    renderHook(() =>
      useFileDrop({
        editor,
        filePath: "/docs/mydoc/doc.md",
        onOpenFile: vi.fn(),
        onError: vi.fn(),
        onNeedSave: vi.fn(),
      }),
    );

    const event = createDropEventWithFile(file);
    element.dispatchEvent(event);

    await new Promise((r) => setTimeout(r, 10));

    expect(mocks.saveImage).toHaveBeenCalledTimes(1);
    expect(mocks.saveImage).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      "/docs/mydoc",
    );
    expect(mocks.resolveImageToBlobUrl).toHaveBeenCalledWith(
      "assets/drop123.png",
      "/docs/mydoc",
    );
  });

  it("saves Tauri drag-dropped image files using content-addressable storage", async () => {
    const { editor } = createFakeEditor();
    let handler: ((event: { payload: { paths: string[] } }) => void) | undefined;
    mocks.listen.mockImplementation((_event, cb) => {
      handler = cb as any;
      return Promise.resolve(() => {});
    });

    renderHook(() =>
      useFileDrop({
        editor,
        filePath: "/docs/mydoc/doc.md",
        onOpenFile: vi.fn(),
        onError: vi.fn(),
        onNeedSave: vi.fn(),
      }),
    );

    // Wait for listen setup
    await new Promise((r) => setTimeout(r, 10));

    expect(handler).toBeDefined();
    handler!({ payload: { paths: ["/incoming/drop.png"] } });

    await new Promise((r) => setTimeout(r, 10));

    expect(mocks.saveImage).toHaveBeenCalledTimes(1);
    expect(mocks.saveImage).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      "/docs/mydoc",
    );
  });

  it("calls onNeedSave when dropping an image without a file path", async () => {
    const { editor, element } = createFakeEditor();
    const onNeedSave = vi.fn();
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "drop.png", {
      type: "image/png",
    });

    renderHook(() =>
      useFileDrop({
        editor,
        filePath: null,
        onOpenFile: vi.fn(),
        onError: vi.fn(),
        onNeedSave,
      }),
    );

    const event = createDropEventWithFile(file);
    element.dispatchEvent(event);

    await new Promise((r) => setTimeout(r, 10));

    expect(onNeedSave).toHaveBeenCalledTimes(1);
    expect(mocks.saveImage).not.toHaveBeenCalled();
  });
});
