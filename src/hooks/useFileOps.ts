import { useState, useCallback } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";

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
          { name: "Markdown", extensions: ["md", "markdown"] },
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

  const saveFile = useCallback(async () => {
    try {
      if (fileState.path) {
        await writeTextFile(fileState.path, fileState.content);
        setFileState((prev) => ({
          ...prev,
          savedContent: prev.content,
          isDirty: false,
        }));
      } else {
        await saveFileAs();
      }
    } catch (err) {
      console.error("Failed to save file:", err);
      throw err;
    }
  }, [fileState]);

  const saveFileAs = useCallback(async () => {
    try {
      const path = await save({
        filters: [{ name: "Markdown", extensions: ["md"] }],
        defaultPath: fileState.name.endsWith(".md")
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

  return {
    fileState,
    updateContent,
    openFile,
    saveFile,
    saveFileAs,
    newFile,
  };
}
