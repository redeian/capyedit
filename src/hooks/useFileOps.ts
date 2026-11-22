import { useState, useCallback } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { garbageCollectImages } from "../lib/imageStorage";
import { SUPPORTED_TEXT_EXTENSIONS } from "../lib/fileFormat";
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
  const [docSessionId, setDocSessionId] = useState(0);

  // Shared plain-text undo/redo history (used by SourceCodeEditor for code/data
  // files; Markdown WYSIWYG and Raw ProseMirror views use native prosemirror-history).
  const { record, undo: historyUndo, redo: historyRedo, reset } = useHistory(fileState.content);

  const updateContent = useCallback((newContent: string) => {
    record(newContent);
    setFileState((prev) => ({
      ...prev,
      content: newContent,
      isDirty: newContent !== prev.savedContent,
    }));
  }, [record]);

  /** Update document content without recording into the plain-text useHistory stack
   *  (used by ProseMirror-backed Markdown editors which own native prosemirror-history). */
  const syncContent = useCallback((newContent: string) => {
    setFileState((prev) => ({
      ...prev,
      content: newContent,
      isDirty: newContent !== prev.savedContent,
    }));
  }, []);

  // Undo / redo replace the whole document content. The editor's external-sync
  // path loads it without adding to its own history, so there is no feedback
  // loop and no duplicate history entry. Returns true when the document
  // actually changed (so the caller knows whether to restore the cursor).
  const undo = useCallback((): boolean => {
    const content = historyUndo();
    if (content === null) return false;
    setFileState((prev) => ({
      ...prev,
      content,
      isDirty: content !== prev.savedContent,
    }));
    return true;
  }, [historyUndo]);

  const redo = useCallback((): boolean => {
    const content = historyRedo();
    if (content === null) return false;
    setFileState((prev) => ({
      ...prev,
      content,
      isDirty: content !== prev.savedContent,
    }));
    return true;
  }, [historyRedo]);

  const openFile = useCallback(async (opts?: { shouldCommit?: () => boolean }) => {
    try {
      const selected = await open({
        multiple: false,
        filters: [
          { name: "Text Files", extensions: SUPPORTED_TEXT_EXTENSIONS },
          { name: "All Files", extensions: ["*"] },
        ],
      });

      if (!selected) return;

      const path = selected as string;
      const content = await readTextFile(path);
      if (opts?.shouldCommit && !opts.shouldCommit()) return;
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";

      reset(content);
      setDocSessionId((n) => n + 1);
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
          { name: "Text Files", extensions: SUPPORTED_TEXT_EXTENSIONS },
        ],
        defaultPath: SUPPORTED_TEXT_EXTENSIONS.some((ext) =>
          fileState.name.toLowerCase().endsWith("." + ext)
        )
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
    setDocSessionId((n) => n + 1);
    setFileState({
      path: null,
      name: "Untitled",
      content: "",
      savedContent: "",
      isDirty: false,
    });
  }, [reset]);

  const loadFile = useCallback(async (path: string, opts?: { shouldCommit?: () => boolean }) => {
    try {
      const content = await readTextFile(path);
      if (opts?.shouldCommit && !opts.shouldCommit()) return;
      const name = path.split("/").pop() || path.split("\\").pop() || "Untitled";
      reset(content);
      setDocSessionId((n) => n + 1);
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

  const openCreatedFile = useCallback((path: string, name: string, content = "") => {
    reset(content);
    setDocSessionId((n) => n + 1);
    setFileState({
      path,
      name,
      content,
      savedContent: content,
      isDirty: false,
    });
  }, [reset]);

  const updateFileLocation = useCallback((path: string, name: string) => {
    setFileState((prev) => ({
      ...prev,
      path,
      name,
    }));
  }, []);

  const markSaved = useCallback((savedText?: string) => {
    setFileState((prev) => {
      const nextSaved = savedText !== undefined ? savedText : prev.content;
      return {
        ...prev,
        savedContent: nextSaved,
        isDirty: prev.content !== nextSaved,
      };
    });
  }, []);

  return {
    fileState,
    docSessionId,
    updateContent,
    syncContent,
    undo,
    redo,
    openFile,
    saveFile,
    saveFileAs,
    newFile,
    loadFile,
    openCreatedFile,
    updateFileLocation,
    markSaved,
  };
}
