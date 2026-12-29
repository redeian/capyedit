import { useEffect } from "react";
import type { Editor } from "@tiptap/react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { readFile } from "@tauri-apps/plugin-fs";
import { saveImage } from "../lib/imageStorage";
import { resolveImageToBlobUrl } from "../lib/imageManager";
import { SUPPORTED_TEXT_EXTENSIONS } from "../lib/fileFormat";

interface UseFileDropOptions {
  editor: Editor | null;
  filePath: string | null;
  onOpenFile: (path: string) => Promise<void>;
  onError: (message: string) => void;
  onNeedSave: () => void;
}

interface DragDropPayload {
  paths: string[];
  position: { x: number; y: number };
}

async function saveImageFromPath(
  imagePath: string,
  docPath: string,
  editor: Editor,
  onError: (msg: string) => void,
) {
  try {
    const dir = docPath.substring(0, docPath.lastIndexOf("/"));
    const data = await readFile(imagePath);

    const result = await saveImage(data, dir);

    // Resolve to a blob URL for display and register it in the shared
    // cache so relativizeMarkdownImages() can convert it back to a
    // relative path when saving.
    const blobUrl = await resolveImageToBlobUrl(result.relativePath, dir);
    editor.chain().focus().setImage({ src: blobUrl }).run();
  } catch (err) {
    onError(`Failed to save image: ${err}`);
  }
}

export function useFileDrop({ editor, filePath, onOpenFile, onError, onNeedSave }: UseFileDropOptions) {
  useEffect(() => {
    let unlisten: UnlistenFn | undefined;

    const setup = async () => {
      unlisten = await listen<DragDropPayload>("tauri://drag-drop", async (event) => {
        const { paths } = event.payload;
        if (!paths || paths.length === 0) return;

        const firstPath = paths[0];
        const ext = firstPath.split(".").pop()?.toLowerCase();

        const textExts = SUPPORTED_TEXT_EXTENSIONS;
        if (textExts.includes(ext || "")) {
          await onOpenFile(firstPath);
          return;
        }

        const imageExts = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"];
        if (imageExts.includes(ext || "")) {
          if (!filePath) {
            onNeedSave();
            return;
          }
          if (!editor) return;
          await saveImageFromPath(firstPath, filePath, editor, onError);
          return;
        }
      });
    };

    setup();

    return () => {
      unlisten?.();
    };
  }, [editor, filePath, onOpenFile, onError, onNeedSave]);

  // Also handle browser-native drag-drop on the editor for images
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    const editorElement = editor.view.dom;

    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      e.dataTransfer!.dropEffect = "copy";
    };

    const handleDrop = async (e: DragEvent) => {
      const files = e.dataTransfer?.files;
      if (!files || files.length === 0) return;

      e.preventDefault();

      const file = files[0];
      const isImage = file.type.startsWith("image/");

      if (!isImage) return;

      if (!filePath) {
        onNeedSave();
        return;
      }

      try {
        const buffer = await file.arrayBuffer();
        const uint8Array = new Uint8Array(buffer);

        const dir = filePath.substring(0, filePath.lastIndexOf("/"));
        const result = await saveImage(uint8Array, dir);

        // Resolve to a blob URL for display and register it in the shared
        // cache so relativizeMarkdownImages() can convert it back to a
        // relative path when saving.
        const blobUrl = await resolveImageToBlobUrl(result.relativePath, dir);
        editor.chain().focus().setImage({ src: blobUrl }).run();
      } catch (err) {
        onError(`Failed to save image: ${err}`);
      }
    };

    editorElement.addEventListener("dragover", handleDragOver);
    editorElement.addEventListener("drop", handleDrop);

    return () => {
      editorElement.removeEventListener("dragover", handleDragOver);
      editorElement.removeEventListener("drop", handleDrop);
    };
  }, [editor, filePath, onError, onNeedSave]);
}
