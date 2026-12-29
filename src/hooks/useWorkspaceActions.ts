import { useCallback, type MutableRefObject } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  isPathInsideDir,
  joinPath,
  stripMdExtension,
  type TrashedNote,
  type WorkspaceNote,
  type WorkspaceProject,
} from "../lib/workspaceFs";
import type { ProfileTint } from "../lib/diaTint";

function normalizeComparablePath(rawPath: string): string {
  const slashed = rawPath.replace(/\\/g, "/").trim().replace(/\/{2,}/g, "/");
  if (slashed === "/" || /^[a-zA-Z]:\/$/.test(slashed)) return slashed;
  return slashed.replace(/\/+$/, "");
}

export interface WorkspaceActionsNotification {
  message: string;
  kind: "error" | "info";
  actionLabel?: string;
  onAction?: () => void;
}

export interface UseWorkspaceActionsOptions {
  workspace: {
    projects: WorkspaceProject[];
    createNote: (projectName?: string) => Promise<{ path: string; name: string; content: string }>;
    readNote: (path: string) => Promise<string>;
    renameNote: (notePath: string, newName: string) => Promise<{ oldPath: string; newPath: string; newName: string }>;
    deleteNote: (notePath: string) => Promise<TrashedNote | null>;
    restoreNote: (trashPath: string) => Promise<{ note: WorkspaceNote }>;
    permanentlyDeleteNote: (trashPath: string) => Promise<void>;
    emptyTrash: () => Promise<void>;
    moveNote: (notePath: string, targetProjectName: string) => Promise<{ oldPath: string; newPath: string; newName: string; targetProject: string }>;
    createProject: (name: string) => Promise<unknown>;
    renameProject: (oldName: string, newName: string) => Promise<{ oldName: string; newName: string; oldPath: string; newPath: string }>;
    deleteProject: (projectName: string) => Promise<void>;
    setActiveProject: (projectName: string) => Promise<void>;
    toggleProjectCollapsed: (projectName: string) => Promise<void>;
    switchProfile: (profileId: string) => Promise<void>;
    createProfile: (input: { name: string; emoji?: string; tint?: ProfileTint }) => Promise<unknown>;
    updateProfile: (profileId: string, patch: { name?: string; emoji?: string; tint?: ProfileTint }) => Promise<void>;
    deleteProfile: (profileId: string) => Promise<boolean>;
  };
  fileStateRef: MutableRefObject<{ path: string | null; name: string; isDirty: boolean }>;
  workspaceHomePathRef: MutableRefObject<string | null>;
  selectNoteRequestIdRef: MutableRefObject<number>;
  shouldFocusEditorRef: MutableRefObject<boolean>;
  docSessionIdRef: MutableRefObject<number>;
  autoRenameDoneSessionsRef: MutableRefObject<Set<number>>;
  inFlightWriteRef: MutableRefObject<Promise<void>>;
  flushInFlightRef: MutableRefObject<Promise<boolean> | null>;
  lastFlushedContentRef: MutableRefObject<{ path: string; content: string } | null>;
  deletingTargetRef: MutableRefObject<{ type: "note" | "project"; path: string } | null>;
  isWorkspaceNotePath: (filePath: string | null) => boolean;
  clearAutoSaveTimer: () => void;
  flushWorkspaceAutoSave: (opts?: { force?: boolean }) => Promise<boolean>;
  prepareForDocumentSwitch: (
    confirmMessage: string,
    opts?: { preserveSelectRequestId?: boolean },
  ) => Promise<boolean>;
  openCreatedFile: (path: string, name: string, content: string) => void;
  updateFileLocation: (path: string, name: string) => void;
  newFile: () => void;
  setHomeFolder: (folder: string | null) => void;
  setNotification: (notification: WorkspaceActionsNotification | null) => void;
}

/**
 * Cohesive CRUD and profile action handlers for the CapyEditHome workspace sidebar.
 */
export function useWorkspaceActions({
  workspace,
  fileStateRef,
  workspaceHomePathRef,
  selectNoteRequestIdRef,
  shouldFocusEditorRef,
  docSessionIdRef,
  autoRenameDoneSessionsRef,
  inFlightWriteRef,
  flushInFlightRef,
  lastFlushedContentRef,
  deletingTargetRef,
  isWorkspaceNotePath,
  clearAutoSaveTimer,
  flushWorkspaceAutoSave,
  prepareForDocumentSwitch,
  openCreatedFile,
  updateFileLocation,
  newFile,
  setHomeFolder,
  setNotification,
}: UseWorkspaceActionsOptions) {
  const handleCreateWorkspaceNote = useCallback(
    async (projectName?: string) => {
      const requestId = ++selectNoteRequestIdRef.current;
      const ok = await prepareForDocumentSwitch(
        "You have unsaved changes. Create a new note anyway?",
        { preserveSelectRequestId: true },
      );
      if (!ok || selectNoteRequestIdRef.current !== requestId) return;

      if (workspaceHomePathRef.current) {
        try {
          const created = await workspace.createNote(projectName);
          if (selectNoteRequestIdRef.current !== requestId) return;
          shouldFocusEditorRef.current = true;
          openCreatedFile(created.path, created.name, created.content);
          return;
        } catch (err) {
          if (selectNoteRequestIdRef.current === requestId) {
            setNotification({ message: `Failed to create note: ${err}`, kind: "error" });
          }
          return;
        }
      }

      shouldFocusEditorRef.current = true;
      newFile();
    },
    [
      newFile,
      openCreatedFile,
      prepareForDocumentSwitch,
      selectNoteRequestIdRef,
      setNotification,
      shouldFocusEditorRef,
      workspace.createNote,
      workspaceHomePathRef,
    ],
  );

  const handleNewFile = useCallback(() => {
    return handleCreateWorkspaceNote();
  }, [handleCreateWorkspaceNote]);

  const handleSelectWorkspaceNote = useCallback(
    async (note: WorkspaceNote) => {
      const requestId = ++selectNoteRequestIdRef.current;
      const currentPath = fileStateRef.current.path;
      if (
        currentPath &&
        normalizeComparablePath(currentPath) === normalizeComparablePath(note.path)
      ) {
        try {
          await workspace.setActiveProject(note.projectName);
        } catch (err) {
          setNotification({ message: `Failed to select project: ${err}`, kind: "error" });
        }
        return;
      }
      const ok = await prepareForDocumentSwitch(
        "You have unsaved changes. Open another note anyway?",
        { preserveSelectRequestId: true },
      );
      if (!ok || selectNoteRequestIdRef.current !== requestId) return;

      try {
        const content = await workspace.readNote(note.path);
        if (selectNoteRequestIdRef.current !== requestId) return;
        openCreatedFile(note.path, note.name, content);
        await workspace.setActiveProject(note.projectName);
      } catch (err) {
        if (selectNoteRequestIdRef.current === requestId) {
          setNotification({ message: `Failed to open note: ${err}`, kind: "error" });
        }
      }
    },
    [
      fileStateRef,
      openCreatedFile,
      prepareForDocumentSwitch,
      selectNoteRequestIdRef,
      setNotification,
      workspace.readNote,
      workspace.setActiveProject,
    ],
  );

  const handleRenameWorkspaceNote = useCallback(
    async (notePath: string, newName: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      await inFlightWriteRef.current.catch(() => {});
      try {
        const res = await workspace.renameNote(notePath, newName);
        const currentPath = fileStateRef.current.path;
        if (
          currentPath &&
          (normalizeComparablePath(currentPath) === normalizeComparablePath(notePath) ||
            normalizeComparablePath(currentPath) === normalizeComparablePath(res.oldPath))
        ) {
          autoRenameDoneSessionsRef.current.add(docSessionIdRef.current);
          updateFileLocation(res.newPath, res.newName);
          if (
            lastFlushedContentRef.current &&
            normalizeComparablePath(lastFlushedContentRef.current.path) ===
              normalizeComparablePath(res.oldPath)
          ) {
            lastFlushedContentRef.current = {
              path: res.newPath,
              content: lastFlushedContentRef.current.content,
            };
          }
        }
      } catch (err) {
        setNotification({ message: `Failed to rename note: ${err}`, kind: "error" });
      }
    },
    [
      autoRenameDoneSessionsRef,
      docSessionIdRef,
      fileStateRef,
      flushWorkspaceAutoSave,
      inFlightWriteRef,
      lastFlushedContentRef,
      setNotification,
      updateFileLocation,
      workspace.renameNote,
    ],
  );

  const handleRenameCurrentNote = useCallback(
    (newName: string) => {
      const currentPath = fileStateRef.current.path;
      if (!currentPath || !isWorkspaceNotePath(currentPath)) return;
      return handleRenameWorkspaceNote(currentPath, newName);
    },
    [fileStateRef, handleRenameWorkspaceNote, isWorkspaceNotePath],
  );

  const handleRestoreTrashedNote = useCallback(
    async (trashed: TrashedNote) => {
      try {
        const restored = await workspace.restoreNote(trashed.path);
        await handleSelectWorkspaceNote(restored.note);
        setNotification({
          message: `Restored "${restored.note.title}" to ${restored.note.projectName}`,
          kind: "info",
        });
      } catch (err) {
        setNotification({ message: `Failed to restore note: ${err}`, kind: "error" });
      }
    },
    [handleSelectWorkspaceNote, setNotification, workspace.restoreNote],
  );

  const handleDeleteTrashedNotePermanently = useCallback(
    async (trashPath: string) => {
      try {
        await workspace.permanentlyDeleteNote(trashPath);
      } catch (err) {
        setNotification({ message: `Failed to delete trashed note: ${err}`, kind: "error" });
      }
    },
    [setNotification, workspace.permanentlyDeleteNote],
  );

  const handleEmptyTrash = useCallback(async () => {
    try {
      await workspace.emptyTrash();
      setNotification({ message: "Emptied Trash", kind: "info" });
    } catch (err) {
      setNotification({ message: `Failed to empty Trash: ${err}`, kind: "error" });
    }
  }, [setNotification, workspace.emptyTrash]);

  const handleDeleteWorkspaceNote = useCallback(
    async (notePath: string) => {
      const normalizedTarget = normalizeComparablePath(notePath);
      const currentPath = fileStateRef.current.path;
      const isCurrentOpen = Boolean(
        currentPath && normalizeComparablePath(currentPath) === normalizedTarget,
      );

      let nextNote: WorkspaceNote | null = null;
      if (isCurrentOpen) {
        clearAutoSaveTimer();
        deletingTargetRef.current = { type: "note", path: normalizedTarget };
        selectNoteRequestIdRef.current += 1;
        await inFlightWriteRef.current.catch(() => {});
        if (flushInFlightRef.current) {
          await flushInFlightRef.current.catch(() => false);
        }

        for (const proj of workspace.projects) {
          const idx = proj.notes.findIndex(
            (n) => normalizeComparablePath(n.path) === normalizedTarget,
          );
          if (idx !== -1) {
            const remaining = proj.notes.filter(
              (n) => normalizeComparablePath(n.path) !== normalizedTarget,
            );
            if (remaining.length > 0) {
              nextNote = remaining[Math.min(idx, remaining.length - 1)];
            }
            break;
          }
        }
      } else {
        const flushed = await flushWorkspaceAutoSave();
        if (!flushed) return;
      }

      let openNextFailed = false;
      try {
        const trashed = await workspace.deleteNote(notePath);
        if (isCurrentOpen) {
          if (nextNote) {
            const requestId = ++selectNoteRequestIdRef.current;
            try {
              const content = await workspace.readNote(nextNote.path);
              if (selectNoteRequestIdRef.current === requestId) {
                openCreatedFile(nextNote.path, nextNote.name, content);
              }
            } catch (readErr) {
              openNextFailed = true;
              if (selectNoteRequestIdRef.current === requestId) {
                newFile();
                setNotification({ message: `Failed to open note: ${readErr}`, kind: "error" });
              }
            }
          } else {
            newFile();
          }
        }
        if (!openNextFailed && trashed) {
          setNotification({
            message: `Moved "${trashed.title}" to Trash`,
            kind: "info",
            actionLabel: "Undo",
            onAction: () => {
              setNotification(null);
              void handleRestoreTrashedNote(trashed);
            },
          });
        }
      } catch (err) {
        setNotification({ message: `Failed to delete note: ${err}`, kind: "error" });
      } finally {
        if (isCurrentOpen && deletingTargetRef.current?.path === normalizedTarget) {
          deletingTargetRef.current = null;
        }
      }
    },
    [
      clearAutoSaveTimer,
      deletingTargetRef,
      fileStateRef,
      flushInFlightRef,
      flushWorkspaceAutoSave,
      handleRestoreTrashedNote,
      inFlightWriteRef,
      newFile,
      openCreatedFile,
      selectNoteRequestIdRef,
      setNotification,
      workspace.deleteNote,
      workspace.projects,
      workspace.readNote,
    ],
  );

  const handleMoveWorkspaceNote = useCallback(
    async (note: WorkspaceNote, targetProjectName: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      await inFlightWriteRef.current.catch(() => {});
      try {
        const res = await workspace.moveNote(note.path, targetProjectName);
        const currentPath = fileStateRef.current.path;
        if (
          currentPath &&
          (normalizeComparablePath(currentPath) === normalizeComparablePath(note.path) ||
            normalizeComparablePath(currentPath) === normalizeComparablePath(res.oldPath))
        ) {
          updateFileLocation(res.newPath, res.newName);
        }
        setNotification({
          message: `Moved "${stripMdExtension(note.name)}" to ${res.targetProject}`,
          kind: "info",
        });
      } catch (err) {
        setNotification({ message: `Failed to move note: ${err}`, kind: "error" });
      }
    },
    [
      fileStateRef,
      flushWorkspaceAutoSave,
      inFlightWriteRef,
      setNotification,
      updateFileLocation,
      workspace.moveNote,
    ],
  );

  const handleCreateWorkspaceProject = useCallback(
    async (name: string) => {
      try {
        await workspace.createProject(name);
      } catch (err) {
        setNotification({ message: `Failed to create project: ${err}`, kind: "error" });
      }
    },
    [setNotification, workspace.createProject],
  );

  const handleRenameWorkspaceProject = useCallback(
    async (oldName: string, newName: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      await inFlightWriteRef.current.catch(() => {});
      try {
        const res = await workspace.renameProject(oldName, newName);
        const currentPath = fileStateRef.current.path;
        if (
          currentPath &&
          res.oldName !== res.newName &&
          isPathInsideDir(currentPath, res.oldPath)
        ) {
          const normCurrent = normalizeComparablePath(currentPath);
          const normOldDir = normalizeComparablePath(res.oldPath);
          const relativeSuffix = normCurrent.slice(normOldDir.length).replace(/^\/+/, "");
          const updatedPath = relativeSuffix
            ? joinPath(res.newPath, relativeSuffix)
            : joinPath(res.newPath, fileStateRef.current.name);
          updateFileLocation(updatedPath, fileStateRef.current.name);
        }
      } catch (err) {
        setNotification({ message: `Failed to rename project: ${err}`, kind: "error" });
      }
    },
    [
      fileStateRef,
      flushWorkspaceAutoSave,
      inFlightWriteRef,
      setNotification,
      updateFileLocation,
      workspace.renameProject,
    ],
  );

  const handleDeleteWorkspaceProject = useCallback(
    async (projectName: string) => {
      const targetProj = workspace.projects.find((p) => p.name === projectName);
      const targetProjPath =
        targetProj?.path ??
        (workspaceHomePathRef.current ? joinPath(workspaceHomePathRef.current, projectName) : null);
      const currentPath = fileStateRef.current.path;
      const isInsideDeletedProject = Boolean(
        currentPath && targetProjPath && isPathInsideDir(currentPath, targetProjPath),
      );
      const normalizedProjPath = targetProjPath ? normalizeComparablePath(targetProjPath) : null;

      if (isInsideDeletedProject && normalizedProjPath) {
        clearAutoSaveTimer();
        deletingTargetRef.current = { type: "project", path: normalizedProjPath };
        selectNoteRequestIdRef.current += 1;
        await inFlightWriteRef.current.catch(() => {});
        if (flushInFlightRef.current) {
          await flushInFlightRef.current.catch(() => false);
        }
      } else {
        const flushed = await flushWorkspaceAutoSave();
        if (!flushed) return;
      }

      try {
        await workspace.deleteProject(projectName);
        if (isInsideDeletedProject) {
          newFile();
        }
      } catch (err) {
        setNotification({ message: `Failed to delete project: ${err}`, kind: "error" });
      } finally {
        if (isInsideDeletedProject && deletingTargetRef.current?.path === normalizedProjPath) {
          deletingTargetRef.current = null;
        }
      }
    },
    [
      clearAutoSaveTimer,
      deletingTargetRef,
      fileStateRef,
      flushInFlightRef,
      flushWorkspaceAutoSave,
      inFlightWriteRef,
      newFile,
      selectNoteRequestIdRef,
      setNotification,
      workspace.deleteProject,
      workspace.projects,
      workspaceHomePathRef,
    ],
  );

  const handleSelectProject = useCallback(
    async (projectName: string) => {
      try {
        await workspace.setActiveProject(projectName);
      } catch (err) {
        setNotification({ message: `Failed to select project: ${err}`, kind: "error" });
      }
    },
    [setNotification, workspace.setActiveProject],
  );

  const handleToggleProjectCollapsed = useCallback(
    async (projectName: string) => {
      try {
        await workspace.toggleProjectCollapsed(projectName);
      } catch (err) {
        setNotification({ message: `Failed to toggle project: ${err}`, kind: "error" });
      }
    },
    [setNotification, workspace.toggleProjectCollapsed],
  );

  const handleSwitchProfile = useCallback(
    async (profileId: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      try {
        await workspace.switchProfile(profileId);
      } catch (err) {
        setNotification({ message: `Failed to switch profile: ${err}`, kind: "error" });
      }
    },
    [flushWorkspaceAutoSave, setNotification, workspace.switchProfile],
  );

  const handleCreateProfile = useCallback(
    async (input: { name: string; emoji?: string; tint?: ProfileTint }) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return;
      try {
        await workspace.createProfile(input);
      } catch (err) {
        setNotification({ message: `Failed to create profile: ${err}`, kind: "error" });
      }
    },
    [flushWorkspaceAutoSave, setNotification, workspace.createProfile],
  );

  const handleUpdateProfile = useCallback(
    async (profileId: string, patch: { name?: string; emoji?: string; tint?: ProfileTint }) => {
      try {
        await workspace.updateProfile(profileId, patch);
      } catch (err) {
        setNotification({ message: `Failed to update profile: ${err}`, kind: "error" });
      }
    },
    [setNotification, workspace.updateProfile],
  );

  const handleDeleteProfile = useCallback(
    async (profileId: string) => {
      const flushed = await flushWorkspaceAutoSave();
      if (!flushed) return false;
      try {
        return await workspace.deleteProfile(profileId);
      } catch (err) {
        setNotification({ message: `Failed to delete profile: ${err}`, kind: "error" });
        return false;
      }
    },
    [flushWorkspaceAutoSave, setNotification, workspace.deleteProfile],
  );

  const prepareForHomeFolderChange = useCallback(
    async (confirmMessage: string): Promise<boolean> => {
      selectNoteRequestIdRef.current += 1;
      const current = fileStateRef.current;
      if (isWorkspaceNotePath(current.path)) {
        const flushed = await flushWorkspaceAutoSave();
        if (!flushed) return false;
        selectNoteRequestIdRef.current += 1;
        newFile();
        return true;
      }
      if (current.isDirty) {
        return prepareForDocumentSwitch(confirmMessage);
      }
      return true;
    },
    [
      fileStateRef,
      flushWorkspaceAutoSave,
      isWorkspaceNotePath,
      newFile,
      prepareForDocumentSwitch,
      selectNoteRequestIdRef,
    ],
  );

  const handleChooseHomeFolder = useCallback(async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        defaultPath: workspaceHomePathRef.current || undefined,
      });
      if (typeof selected === "string" && selected.trim()) {
        const nextHome = selected.trim();
        const ready = await prepareForHomeFolderChange(
          "You have unsaved changes. Switch workspace home folder anyway?",
        );
        if (!ready) return;
        setHomeFolder(nextHome);
      }
    } catch (err) {
      setNotification({ message: `Failed to choose home folder: ${err}`, kind: "error" });
    }
  }, [prepareForHomeFolderChange, setHomeFolder, setNotification, workspaceHomePathRef]);

  const handleResetHomeFolder = useCallback(async () => {
    try {
      const ready = await prepareForHomeFolderChange(
        "You have unsaved changes. Reset workspace home folder anyway?",
      );
      if (!ready) return;
      setHomeFolder(null);
    } catch (err) {
      setNotification({ message: `Failed to reset home folder: ${err}`, kind: "error" });
    }
  }, [prepareForHomeFolderChange, setHomeFolder, setNotification]);

  return {
    handleCreateWorkspaceNote,
    handleNewFile,
    handleSelectWorkspaceNote,
    handleRenameWorkspaceNote,
    handleRenameCurrentNote,
    handleRestoreTrashedNote,
    handleDeleteTrashedNotePermanently,
    handleEmptyTrash,
    handleDeleteWorkspaceNote,
    handleMoveWorkspaceNote,
    handleCreateWorkspaceProject,
    handleRenameWorkspaceProject,
    handleDeleteWorkspaceProject,
    handleSelectProject,
    handleToggleProjectCollapsed,
    handleSwitchProfile,
    handleCreateProfile,
    handleUpdateProfile,
    handleDeleteProfile,
    handleChooseHomeFolder,
    handleResetHomeFolder,
  };
}
