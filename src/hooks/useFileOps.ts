import { useState, useCallback } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { garbageCollectImages } from "../lib/imageStorage";

export interface FileState {
  path: string | null;
  name: string;
  content: string;
  savedContent: string;
  isDirty: boolean;
}

export function useFileOps() {
  const [fileState, setFileState] = useState<FileState>({
    path: null,
    name: "Untitled",
    content: "",
    savedContent: "",
    isDirty: false,
  });

  const updateContent = useCallback((newContent: string) => {
    setFileState((prev) => ({
      ...prev,
      content: newContent,
      isDirty: newContent !== prev.savedContent,
    }));
  }, []);

  const openFile = useCallback(async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [
          { name: "Text Files", extensions: ["md", "markdown", "txt", "typ", "csv", "tsv"] },
          { name: "All Files", extensions: ["*"] },
        ],
      });

      if (!selected) return;

      const path = selected as string;
      const content = await readTextFile(path);
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";

      setFileState({
        path,
        name,
        content,
        savedContent: content,
        isDirty: false,
      });
    } catch (err) {
      console.error("Failed to open file:", err);
      throw err;
    }
  }, []);

  const saveFile = useCallback(async (opts?: { skipGC?: boolean }) => {
    try {
      if (fileState.path) {
        await writeTextFile(fileState.path, fileState.content);
        setFileState((prev) => ({
          ...prev,
          savedContent: prev.content,
          isDirty: false,
        }));
        // Clean up image assets that are no longer referenced by any
        // document in this directory — unless skipped (e.g. when another
        // window has a file in the same directory with unsaved changes).
        if (!opts?.skipGC) {
          const dir = fileState.path.substring(0, fileState.path.lastIndexOf("/"));
          try {
            const gcResult = await garbageCollectImages(dir);
            console.log("Garbage collected images:", gcResult);
          } catch (err) {
            console.error("Failed to garbage collect images:", err);
          }
        }
      } else {
        await saveFileAs(opts);
      }
    } catch (err) {
      console.error("Failed to save file:", err);
      throw err;
    }
  }, [fileState]);

  const saveFileAs = useCallback(async (opts?: { skipGC?: boolean }) => {
    try {
      const path = await save({
        filters: [
          { name: "Text Files", extensions: ["md", "txt", "typ", "csv", "tsv"] },
        ],
        defaultPath: fileState.name.endsWith(".md") || fileState.name.endsWith(".txt") || fileState.name.endsWith(".typ") || fileState.name.endsWith(".csv") || fileState.name.endsWith(".tsv")
          ? fileState.name
          : `${fileState.name}.md`,
      });

      if (!path) return;

      await writeTextFile(path, fileState.content);
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";

      setFileState((prev) => ({
        ...prev,
        path,
        name,
        savedContent: prev.content,
        isDirty: false,
      }));

      // Clean up image assets that are no longer referenced by any
      // document in this directory — unless skipped (e.g. when another
      // window has a file in the same directory with unsaved changes).
      if (!opts?.skipGC) {
        const dir = path.substring(0, path.lastIndexOf("/"));
        try {
          const gcResult = await garbageCollectImages(dir);
          console.log("Garbage collected images:", gcResult);
        } catch (err) {
          console.error("Failed to garbage collect images:", err);
        }
      }
    } catch (err) {
      console.error("Failed to save file as:", err);
      throw err;
    }
  }, [fileState]);

  const newFile = useCallback(() => {
    setFileState({
      path: null,
      name: "Untitled",
      content: "",
      savedContent: "",
      isDirty: false,
    });
  }, []);

  const loadFile = useCallback(async (path: string) => {
    try {
      const content = await readTextFile(path);
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";
      setFileState({
        path,
        name,
        content,
        savedContent: content,
        isDirty: false,
      });
    } catch (err) {
      console.error("Failed to load file:", err);
      throw err;
    }
  }, []);

  return {
    fileState,
    updateContent,
    openFile,
    saveFile,
    saveFileAs,
    newFile,
    loadFile,
  };
}
