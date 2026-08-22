import { useState, useCallback } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { garbageCollectImages } from "../lib/imageStorage";
import { useHistory } from "./useHistory";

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

  // Shared, mode-independent undo/redo history. Every edit flows through
  // updateContent below, which records a snapshot into this single stack — so
  // undo/redo works seamlessly across WYSIWYG / source mode switches (the two
  // editors no longer keep their own, incompatible histories).
  const { record, undo: historyUndo, redo: historyRedo, reset } = useHistory(fileState.content);

  const updateContent = useCallback((newContent: string) => {
    record(newContent);
    setFileState((prev) => ({
      ...prev,
      content: newContent,
      isDirty: newContent !== prev.savedContent,
    }));
  }, [record]);

  // Undo / redo replace the whole document content. The editor's external-sync
  // path loads it without adding to its own history, so there is no feedback
  // loop and no duplicate history entry.
  const undo = useCallback(() => {
    const content = historyUndo();
    if (content === null) return;
    setFileState((prev) => ({
      ...prev,
      content,
      isDirty: content !== prev.savedContent,
    }));
  }, [historyUndo]);

  const redo = useCallback(() => {
    const content = historyRedo();
    if (content === null) return;
    setFileState((prev) => ({
      ...prev,
      content,
      isDirty: content !== prev.savedContent,
    }));
  }, [historyRedo]);

  const openFile = useCallback(async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [
          { name: "Text Files", extensions: ["md", "markdown", "txt", "typ", "csv", "tsv", "yml", "yaml"] },
          { name: "All Files", extensions: ["*"] },
        ],
      });

      if (!selected) return;

      const path = selected as string;
      const content = await readTextFile(path);
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";

      reset(content);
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
  }, [reset]);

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
          { name: "Text Files", extensions: ["md", "txt", "typ", "csv", "tsv", "yml", "yaml"] },
        ],
        defaultPath: fileState.name.endsWith(".md") || fileState.name.endsWith(".txt") || fileState.name.endsWith(".typ") || fileState.name.endsWith(".csv") || fileState.name.endsWith(".tsv") || fileState.name.endsWith(".yml") || fileState.name.endsWith(".yaml")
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
    reset("");
    setFileState({
      path: null,
      name: "Untitled",
      content: "",
      savedContent: "",
      isDirty: false,
    });
  }, [reset]);

  const loadFile = useCallback(async (path: string) => {
    try {
      const content = await readTextFile(path);
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";
      reset(content);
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
  }, [reset]);

  return {
    fileState,
    updateContent,
    undo,
    redo,
    openFile,
    saveFile,
    saveFileAs,
    newFile,
    loadFile,
  };
}
