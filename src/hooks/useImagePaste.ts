import { useEffect } from "react";
import type { Editor } from "@tiptap/react";
import { writeFile, mkdir } from "@tauri-apps/plugin-fs";
import { resolveImageToBlobUrl } from "../components/Editor";

interface UseImagePasteOptions {
  editor: Editor | null;
  filePath: string | null;
  onError: (message: string) => void;
  onNeedSave: () => void;
}

export function useImagePaste({ editor, filePath, onError, onNeedSave }: UseImagePasteOptions) {
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    const handlePaste = async (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      let imageItem: DataTransferItem | null = null;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          imageItem = items[i];
          break;
        }
      }

      if (!imageItem) return;

      event.preventDefault();

      if (!filePath) {
        onNeedSave();
        return;
      }

      try {
        const file = imageItem.getAsFile();
        if (!file) {
          onError("Could not read image from clipboard");
          return;
        }

        const buffer = await file.arrayBuffer();
        const uint8Array = new Uint8Array(buffer);

        const ext = imageItem.type.split("/")[1] || "png";
        const timestamp = Date.now();
        const filename = `${timestamp}.${ext}`;

        const dir = filePath.substring(0, filePath.lastIndexOf("/"));
        const assetsDir = `${dir}/assets`;

        try {
          await mkdir(assetsDir, { recursive: true });
        } catch {
          // Directory may already exist
        }

        const fullPath = `${assetsDir}/${filename}`;
        await writeFile(fullPath, uint8Array);

        // Use the cached resolver so the blob URL is registered in
        // blobUrlCache — this lets relativizeMarkdownImages() convert it
        // back to a relative path (assets/…) when saving.
        const blobUrl = await resolveImageToBlobUrl(`assets/${filename}`, dir);
        editor.chain().focus().setImage({ src: blobUrl }).run();
      } catch (err) {
        onError(`Failed to save image: ${err}`);
      }
    };

    const editorElement = editor.view.dom;
    editorElement.addEventListener("paste", handlePaste);
    return () => editorElement.removeEventListener("paste", handlePaste);
  }, [editor, filePath, onError, onNeedSave]);
}
