import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronRight,
  FileText,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  stripMdExtension,
  type WorkspaceNote,
  type WorkspaceProfile,
  type WorkspaceProject,
} from "../lib/workspaceFs";

const DRAG_THRESHOLD_PX = 5;
const AUTO_EXPAND_DELAY_MS = 400;

export interface ProjectTreeProps {
  activeProfile: WorkspaceProfile | null;
  projects: WorkspaceProject[];
  activeProjectName: string;
  collapsedProjects: string[];
  currentFilePath?: string | null;
  loading?: boolean;
  error?: string | null;
  onSelectProject: (projectName: string) => void | Promise<void>;
  onToggleProjectCollapsed: (projectName: string) => void | Promise<void>;
  onCreateProject: (name: string) => void | Promise<unknown>;
  onRenameProject: (oldName: string, newName: string) => void | Promise<unknown>;
  onDeleteProject: (projectName: string) => void | Promise<unknown>;
  onSelectNote: (note: WorkspaceNote) => void | Promise<void>;
  onCreateNote: (projectName?: string) => void | Promise<unknown>;
  onRenameNote: (notePath: string, newName: string) => void | Promise<unknown>;
  onDeleteNote: (notePath: string) => void | Promise<unknown>;
  onMoveNote: (note: WorkspaceNote, targetProjectName: string) => void | Promise<unknown>;
}

interface DragSession {
  note: WorkspaceNote;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  dropTarget: string | null;
}

interface DragPreviewState {
  note: WorkspaceNote;
  x: number;
  y: number;
}

interface WindowDragListeners {
  pointerMove: (e: PointerEvent) => void;
  pointerUp: (e: PointerEvent) => void;
  pointerCancel: () => void;
  blur: () => void;
  keyDown: (e: KeyboardEvent) => void;
}

function findDropTarget(
  clientX: number,
  clientY: number,
  sourceProjectName: string,
  container: HTMLElement | null,
): string | null {
  const root: ParentNode = container ?? document;
  const targets = root.querySelectorAll<HTMLElement>("[data-project-drop-target]");
  for (const el of targets) {
    const projectName = el.getAttribute("data-project-drop-target");
    if (!projectName) continue;
    const rect = el.getBoundingClientRect();
    if (rect.right <= rect.left || rect.bottom <= rect.top) continue;
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return projectName === sourceProjectName ? null : projectName;
    }
  }
  return null;
}

/**
 * Dia-inspired workspace project and note tree with inline create/rename,
 * two-step delete confirmation, and pointer-event cross-project drag & drop.
 */
export function ProjectTree({
  activeProfile,
  projects,
  activeProjectName,
  collapsedProjects,
  currentFilePath = null,
  loading = false,
  error = null,
  onSelectProject,
  onToggleProjectCollapsed,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onSelectNote,
  onCreateNote,
  onRenameNote,
  onDeleteNote,
  onMoveNote,
}: ProjectTreeProps) {
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");

  const [renamingProjectName, setRenamingProjectName] = useState<string | null>(null);
  const [renameProjectDraft, setRenameProjectDraft] = useState("");
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<string | null>(null);

  const [renamingNotePath, setRenamingNotePath] = useState<string | null>(null);
  const [renameNoteDraft, setRenameNoteDraft] = useState("");
  const [confirmDeleteNotePath, setConfirmDeleteNotePath] = useState<string | null>(null);

  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const treeRef = useRef<HTMLDivElement>(null);
  const newProjectInputRef = useRef<HTMLInputElement>(null);
  const renameProjectInputRef = useRef<HTMLInputElement>(null);
  const renameNoteInputRef = useRef<HTMLInputElement>(null);
  const createProjectHandledRef = useRef(false);
  const renameProjectHandledRef = useRef(false);
  const renameNoteHandledRef = useRef(false);

  const dragSessionRef = useRef<DragSession | null>(null);
  const listenersRef = useRef<WindowDragListeners | null>(null);
  const autoExpandTimerRef = useRef<{ projectName: string; timerId: number } | null>(null);
  const suppressClickRef = useRef(false);
  const suppressClickTimerRef = useRef<number | null>(null);
  const postEscapeCleanupRef = useRef<(() => void) | null>(null);

  const onMoveNoteRef = useRef(onMoveNote);
  onMoveNoteRef.current = onMoveNote;
  const onToggleProjectCollapsedRef = useRef(onToggleProjectCollapsed);
  onToggleProjectCollapsedRef.current = onToggleProjectCollapsed;
  const collapsedProjectsRef = useRef(collapsedProjects);
  collapsedProjectsRef.current = collapsedProjects;
  const expandingProjectsRef = useRef<Set<string>>(new Set());

  const clearAutoExpandTimer = useCallback(() => {
    if (autoExpandTimerRef.current !== null) {
      window.clearTimeout(autoExpandTimerRef.current.timerId);
      autoExpandTimerRef.current = null;
    }
  }, []);

  const cleanupDrag = useCallback(() => {
    clearAutoExpandTimer();
    const listeners = listenersRef.current;
    if (listeners) {
      window.removeEventListener("pointermove", listeners.pointerMove);
      window.removeEventListener("pointerup", listeners.pointerUp);
      window.removeEventListener("pointercancel", listeners.pointerCancel);
      window.removeEventListener("blur", listeners.blur);
      window.removeEventListener("keydown", listeners.keyDown);
      listenersRef.current = null;
    }
    dragSessionRef.current = null;
    setDragPreview(null);
    setDropTarget(null);
  }, [clearAutoExpandTimer]);

  const clearSuppressClickTimer = useCallback(() => {
    if (suppressClickTimerRef.current !== null) {
      window.clearTimeout(suppressClickTimerRef.current);
      suppressClickTimerRef.current = null;
    }
  }, []);

  const clearPostEscapeListeners = useCallback(() => {
    if (postEscapeCleanupRef.current) {
      postEscapeCleanupRef.current();
      postEscapeCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupDrag();
      clearPostEscapeListeners();
      clearSuppressClickTimer();
    };
  }, [cleanupDrag, clearPostEscapeListeners, clearSuppressClickTimer]);

  useEffect(() => {
    if (creatingProject) {
      newProjectInputRef.current?.focus();
    }
  }, [creatingProject]);

  useEffect(() => {
    if (renamingProjectName && renameProjectInputRef.current) {
      renameProjectInputRef.current.focus();
      renameProjectInputRef.current.select();
    }
  }, [renamingProjectName]);

  useEffect(() => {
    if (renamingNotePath && renameNoteInputRef.current) {
      renameNoteInputRef.current.focus();
      renameNoteInputRef.current.select();
    }
  }, [renamingNotePath]);

  const activeProfileId = activeProfile?.id ?? null;
  useEffect(() => {
    createProjectHandledRef.current = true;
    renameProjectHandledRef.current = true;
    renameNoteHandledRef.current = true;
    setCreatingProject(false);
    setNewProjectName("");
    setRenamingProjectName(null);
    setRenamingNotePath(null);
    setConfirmDeleteProject(null);
    setConfirmDeleteNotePath(null);
    clearPostEscapeListeners();
    clearSuppressClickTimer();
    suppressClickRef.current = false;
    cleanupDrag();
  }, [activeProfileId, cleanupDrag, clearPostEscapeListeners, clearSuppressClickTimer]);

  useEffect(() => {
    if (confirmDeleteProject === null && confirmDeleteNotePath === null) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest("[data-delete-confirm]")) {
        return;
      }
      setConfirmDeleteProject(null);
      setConfirmDeleteNotePath(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setConfirmDeleteProject(null);
        setConfirmDeleteNotePath(null);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [confirmDeleteProject, confirmDeleteNotePath]);

  const scheduleSuppressClickClear = useCallback(() => {
    suppressClickRef.current = true;
    clearSuppressClickTimer();
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 0);
  }, [clearSuppressClickTimer]);

  const handleNotePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    note: WorkspaceNote,
  ) => {
    if (e.button !== 0) return;
    if (renamingNotePath || renamingProjectName) return;
    const target = e.target;
    if (target instanceof Element && target.closest("input, textarea, [data-note-action]")) {
      return;
    }

    clearPostEscapeListeners();
    clearSuppressClickTimer();
    suppressClickRef.current = false;
    cleanupDrag();

    const session: DragSession = {
      note,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      dropTarget: null,
    };
    dragSessionRef.current = session;

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const current = dragSessionRef.current;
      if (!current) return;

      const dx = moveEvent.clientX - current.startX;
      const dy = moveEvent.clientY - current.startY;
      current.x = moveEvent.clientX;
      current.y = moveEvent.clientY;

      if (!current.active) {
        if (Math.hypot(dx, dy) <= DRAG_THRESHOLD_PX) {
          return;
        }
        current.active = true;
      }

      const nextTarget = findDropTarget(
        moveEvent.clientX,
        moveEvent.clientY,
        current.note.projectName,
        treeRef.current,
      );
      current.dropTarget = nextTarget;

      setDragPreview({ note: current.note, x: current.x, y: current.y });
      setDropTarget(nextTarget);

      if (
        autoExpandTimerRef.current &&
        autoExpandTimerRef.current.projectName !== nextTarget
      ) {
        clearAutoExpandTimer();
      }

      if (
        nextTarget &&
        collapsedProjectsRef.current.includes(nextTarget) &&
        autoExpandTimerRef.current?.projectName !== nextTarget
      ) {
        const targetToExpand = nextTarget;
        const timerId = window.setTimeout(() => {
          autoExpandTimerRef.current = null;
          if (
            dragSessionRef.current?.active &&
            dragSessionRef.current.dropTarget === targetToExpand &&
            collapsedProjectsRef.current.includes(targetToExpand)
          ) {
            void onToggleProjectCollapsedRef.current(targetToExpand);
          }
        }, AUTO_EXPAND_DELAY_MS);
        autoExpandTimerRef.current = { projectName: targetToExpand, timerId };
      }
    };

    const handlePointerUp = (upEvent: PointerEvent) => {
      const current = dragSessionRef.current;
      if (!current) {
        cleanupDrag();
        return;
      }

      const wasActive = current.active;
      const hasUpCoords = upEvent.clientX !== 0 || upEvent.clientY !== 0;
      const resolvedTarget = wasActive
        ? hasUpCoords
          ? findDropTarget(
              upEvent.clientX,
              upEvent.clientY,
              current.note.projectName,
              treeRef.current,
            )
          : current.dropTarget
        : null;
      const draggedNote = current.note;

      cleanupDrag();

      if (wasActive) {
        scheduleSuppressClickClear();
        if (resolvedTarget && resolvedTarget !== draggedNote.projectName) {
          void onMoveNoteRef.current(draggedNote, resolvedTarget);
        }
      }
    };

    const handlePointerCancel = () => {
      if (dragSessionRef.current?.active) {
        scheduleSuppressClickClear();
      }
      cleanupDrag();
    };

    const handleBlur = () => {
      cleanupDrag();
    };

    const handleKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        const wasActiveDrag = Boolean(dragSessionRef.current?.active);
        cleanupDrag();
        if (wasActiveDrag) {
          suppressClickRef.current = true;
          clearPostEscapeListeners();

          const handlePostEscapeRelease = () => {
            clearPostEscapeListeners();
            scheduleSuppressClickClear();
          };

          window.addEventListener("pointerup", handlePostEscapeRelease);
          window.addEventListener("pointercancel", handlePostEscapeRelease);
          window.addEventListener("blur", handlePostEscapeRelease);

          postEscapeCleanupRef.current = () => {
            window.removeEventListener("pointerup", handlePostEscapeRelease);
            window.removeEventListener("pointercancel", handlePostEscapeRelease);
            window.removeEventListener("blur", handlePostEscapeRelease);
          };
        }
      }
    };

    const listeners: WindowDragListeners = {
      pointerMove: handlePointerMove,
      pointerUp: handlePointerUp,
      pointerCancel: handlePointerCancel,
      blur: handleBlur,
      keyDown: handleKeyDown,
    };
    listenersRef.current = listeners;

    window.addEventListener("pointermove", listeners.pointerMove);
    window.addEventListener("pointerup", listeners.pointerUp);
    window.addEventListener("pointercancel", listeners.pointerCancel);
    window.addEventListener("blur", listeners.blur);
    window.addEventListener("keydown", listeners.keyDown);
  };

  const handleNoteClick = (note: WorkspaceNote) => {
    if (suppressClickRef.current) {
      clearSuppressClickTimer();
      suppressClickRef.current = false;
      return;
    }
    void onSelectNote(note);
  };

  const expandProjectIfCollapsed = async (projectName: string) => {
    if (
      !collapsedProjectsRef.current.includes(projectName) ||
      expandingProjectsRef.current.has(projectName)
    ) {
      return;
    }
    expandingProjectsRef.current.add(projectName);
    try {
      await onToggleProjectCollapsed(projectName);
    } catch {
      // Parent handler surfaces/logs toggle errors
    } finally {
      expandingProjectsRef.current.delete(projectName);
    }
  };

  const handleProjectClick = async (projectName: string, isCollapsed: boolean) => {
    try {
      await onSelectProject(projectName);
    } catch {
      return;
    }
    if (isCollapsed) {
      await expandProjectIfCollapsed(projectName);
    }
  };

  const handleCreateNoteInProject = async (projectName?: string) => {
    try {
      await onCreateNote(projectName);
    } catch {
      return;
    }
    const targetProject = projectName?.trim();
    if (targetProject) {
      await expandProjectIfCollapsed(targetProject);
    }
  };

  const openCreateProject = () => {
    createProjectHandledRef.current = false;
    setCreatingProject(true);
    setNewProjectName("");
  };

  const cancelCreateProject = () => {
    createProjectHandledRef.current = true;
    setCreatingProject(false);
    setNewProjectName("");
  };

  const handleSubmitCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (createProjectHandledRef.current) return;
    const trimmed = newProjectName.trim();
    if (!trimmed) {
      cancelCreateProject();
      return;
    }
    createProjectHandledRef.current = true;
    setCreatingProject(false);
    setNewProjectName("");
    void onCreateProject(trimmed);
  };

  const startRenameProject = (projectName: string) => {
    renameProjectHandledRef.current = false;
    setRenamingProjectName(projectName);
    setRenameProjectDraft(projectName);
    setConfirmDeleteProject(null);
    setConfirmDeleteNotePath(null);
  };

  const cancelRenameProject = () => {
    renameProjectHandledRef.current = true;
    setRenamingProjectName(null);
  };

  const commitRenameProject = () => {
    if (renameProjectHandledRef.current) return;
    const targetName = renamingProjectName;
    if (!targetName) return;
    renameProjectHandledRef.current = true;
    const trimmed = renameProjectDraft.trim();
    setRenamingProjectName(null);
    if (trimmed && trimmed !== targetName) {
      void onRenameProject(targetName, trimmed);
    }
  };

  const startRenameNote = (note: WorkspaceNote) => {
    renameNoteHandledRef.current = false;
    setRenamingNotePath(note.path);
    setRenameNoteDraft(stripMdExtension(note.title || note.name));
    setConfirmDeleteProject(null);
    setConfirmDeleteNotePath(null);
  };

  const cancelRenameNote = () => {
    renameNoteHandledRef.current = true;
    setRenamingNotePath(null);
  };

  const commitRenameNote = (note: WorkspaceNote) => {
    if (renameNoteHandledRef.current) return;
    if (renamingNotePath !== note.path) return;
    renameNoteHandledRef.current = true;
    const currentDisplay = stripMdExtension(note.title || note.name);
    const trimmed = renameNoteDraft.trim();
    setRenamingNotePath(null);
    if (trimmed && trimmed !== currentDisplay) {
      void onRenameNote(note.path, trimmed);
    }
  };

  return (
    <div ref={treeRef} className="py-2.5 px-2 select-none">
      {/* Header row */}
      <div className="flex items-center justify-between gap-1.5 px-2 pb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-sm leading-none shrink-0">
            {activeProfile?.emoji ?? "✨"}
          </span>
          <span className="text-[12px] font-semibold text-text-primary truncate">
            {activeProfile?.name ?? "Workspace"}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCreateNoteInProject(activeProjectName || undefined)}
            title="New note in active project"
            aria-label="New note in active project"
            className="p-1 rounded-[7px] text-text-muted hover:text-text-primary hover:bg-hover-bg hover:scale-105 active:scale-90 transition-all duration-150"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            onClick={openCreateProject}
            title="New project"
            aria-label="New project"
            className="p-1 rounded-[7px] text-text-muted hover:text-text-primary hover:bg-hover-bg hover:scale-105 active:scale-90 transition-all duration-150"
          >
            <FolderPlus size={14} />
          </button>
        </div>
      </div>

      {/* Inline New Project form */}
      {creatingProject && (
        <form
          onSubmit={handleSubmitCreateProject}
          className="animate-pop-enter flex items-center gap-1 px-1.5 pb-2"
        >
          <input
            ref={newProjectInputRef}
            type="text"
            aria-label="New project name"
            placeholder="Project name..."
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                cancelCreateProject();
              }
            }}
            onBlur={() => {
              if (createProjectHandledRef.current) return;
              if (!newProjectName.trim()) {
                cancelCreateProject();
              }
            }}
            className="glass-pop-input flex-1 min-w-0"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={cancelCreateProject}
            aria-label="Cancel new project"
            className="p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-hover-bg transition-colors shrink-0"
          >
            <X size={12} />
          </button>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="mx-1.5 mb-2 px-2.5 py-1.5 rounded-[8px] bg-red-500/10 text-red-500 text-[11px] leading-snug break-words [overflow-wrap:anywhere]"
        >
          {error}
        </div>
      )}

      {loading && projects.length === 0 ? (
        <div className="px-2.5 py-4 text-[12px] text-text-muted/70 text-center">
          Loading workspace...
        </div>
      ) : projects.length === 0 ? (
        <div className="px-2.5 py-4 text-[12px] text-text-muted/60 text-center">
          No projects yet
        </div>
      ) : (
        <div className="space-y-1.5">
          {projects.map((project) => {
            const isCollapsed = collapsedProjects.includes(project.name);
            const isActiveProject = project.name === activeProjectName;
            const isDropTarget = dropTarget === project.name;
            const isConfirmingDeleteProject = confirmDeleteProject === project.name;
            const isRenamingProject = renamingProjectName === project.name;

            return (
              <div
                key={project.name}
                data-project-drop-target={project.name}
                data-drop-active={isDropTarget ? "true" : undefined}
                className={`rounded-[11px] px-1 py-1 transition-all duration-150 ${
                  isDropTarget ? "ring-2 ring-accent bg-accent-soft/70 scale-[1.01]" : ""
                }`}
              >
                {/* Project folder header */}
                <div className="group flex items-center gap-1 px-1 py-1 rounded-[8px] hover:bg-hover-bg/70 transition-colors">
                  <button
                    type="button"
                    aria-label={
                      isCollapsed ? `Expand ${project.name}` : `Collapse ${project.name}`
                    }
                    aria-expanded={!isCollapsed}
                    onClick={() => void onToggleProjectCollapsed(project.name)}
                    className="p-0.5 rounded-[5px] text-text-muted hover:text-text-primary active:scale-90 transition-all duration-150 shrink-0"
                  >
                    <ChevronRight
                      size={13}
                      className={`transition-transform duration-200 ease-[var(--ease-spring)] ${
                        isCollapsed ? "" : "rotate-90"
                      }`}
                    />
                  </button>

                  {isRenamingProject ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRenameProject();
                      }}
                      className="animate-pop-enter flex-1 min-w-0"
                    >
                      <input
                        ref={renameProjectInputRef}
                        type="text"
                        aria-label={`Rename project ${project.name}`}
                        value={renameProjectDraft}
                        onChange={(e) => setRenameProjectDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            e.stopPropagation();
                            cancelRenameProject();
                          }
                        }}
                        onBlur={commitRenameProject}
                        className="glass-pop-input py-0.5 text-[12px]"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleProjectClick(project.name, isCollapsed)}
                      onDoubleClick={() => startRenameProject(project.name)}
                      className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full shrink-0 transition-all duration-200 ${
                          isActiveProject
                            ? "bg-accent scale-125 shadow-[0_0_0_3px_var(--accent-soft)]"
                            : "bg-text-muted/35"
                        }`}
                      />
                      <span
                        className={`text-[12.5px] font-semibold truncate ${
                          isActiveProject ? "text-text-primary" : "text-text-secondary"
                        }`}
                      >
                        {project.name}
                      </span>
                      <span className="text-[10.5px] tabular-nums px-1.5 py-0.5 rounded-full bg-surface-subtle text-text-muted shrink-0">
                        {project.notes.length}
                      </span>
                    </button>
                  )}

                  {!isRenamingProject && (
                    <div
                      className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                        isConfirmingDeleteProject
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleCreateNoteInProject(project.name)}
                        title={`New note in ${project.name}`}
                        aria-label={`New note in ${project.name}`}
                        className="p-1 rounded-[5px] text-text-muted hover:text-text-primary hover:bg-hover-bg hover:scale-105 active:scale-90 transition-all duration-150"
                      >
                        <Plus size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => startRenameProject(project.name)}
                        title={`Rename project ${project.name}`}
                        aria-label={`Rename project ${project.name}`}
                        className="p-1 rounded-[5px] text-text-muted hover:text-text-primary hover:bg-hover-bg hover:scale-105 active:scale-90 transition-all duration-150"
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        type="button"
                        data-delete-confirm="true"
                        onClick={() => {
                          if (isConfirmingDeleteProject) {
                            setConfirmDeleteProject(null);
                            void onDeleteProject(project.name);
                          } else {
                            setConfirmDeleteNotePath(null);
                            setConfirmDeleteProject(project.name);
                          }
                        }}
                        onBlur={() => setConfirmDeleteProject(null)}
                        title={
                          isConfirmingDeleteProject
                            ? "Click again to confirm"
                            : `Delete project ${project.name}`
                        }
                        aria-label={
                          isConfirmingDeleteProject
                            ? `Confirm delete project ${project.name}`
                            : `Delete project ${project.name}`
                        }
                        className={`px-1 py-0.5 rounded-[5px] text-[10px] transition-all duration-150 active:scale-90 ${
                          isConfirmingDeleteProject
                            ? "animate-confirm-pop text-red-500 bg-red-500/10 hover:bg-red-500/20 font-medium"
                            : "text-text-muted hover:text-red-500 hover:bg-hover-bg"
                        }`}
                      >
                        {isConfirmingDeleteProject ? "Delete?" : <Trash2 size={11} />}
                      </button>
                    </div>
                  )}
                </div>

                {/* Notes list (smooth CSS grid accordion) */}
                <div
                  className={`dia-accordion ${isCollapsed ? "pointer-events-none" : ""}`}
                  data-open={!isCollapsed ? "true" : "false"}
                  aria-hidden={isCollapsed || undefined}
                >
                  <div className="dia-accordion-inner">
                    <div className="mt-0.5 pl-3 space-y-0.5">
                      {project.notes.length === 0 ? (
                        <div className="px-2 py-1 text-[11px] text-text-muted/55 italic">
                          No notes
                        </div>
                      ) : (
                        project.notes.map((note) => {
                          const displayTitle = stripMdExtension(note.title || note.name);
                          const isActiveNote = Boolean(
                            currentFilePath && note.path === currentFilePath,
                          );
                          const isRenamingNote = renamingNotePath === note.path;
                          const isConfirmingDeleteNote = confirmDeleteNotePath === note.path;
                          const isDraggingThisNote = dragPreview?.note.path === note.path;

                          if (isRenamingNote) {
                            return (
                              <form
                                key={note.path}
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  commitRenameNote(note);
                                }}
                                onPointerDown={(e) => e.stopPropagation()}
                                className="animate-pop-enter px-1 py-0.5"
                              >
                                <input
                                  ref={renameNoteInputRef}
                                  type="text"
                                  aria-label={`Rename note ${displayTitle}`}
                                  value={renameNoteDraft}
                                  onChange={(e) => setRenameNoteDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Escape") {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      cancelRenameNote();
                                    }
                                  }}
                                  onBlur={() => commitRenameNote(note)}
                                  className="glass-pop-input py-0.5 text-[12px]"
                                />
                              </form>
                            );
                          }

                          return (
                            <div
                              key={note.path}
                              className="group relative flex items-center"
                            >
                              <button
                                type="button"
                                onClick={() => handleNoteClick(note)}
                                onDoubleClick={() => startRenameNote(note)}
                                onPointerDown={(e) => handleNotePointerDown(e, note)}
                                aria-current={isActiveNote ? "page" : undefined}
                                title={displayTitle}
                                className={`flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 pr-7 rounded-[8px] text-left text-[12.5px] transition-all duration-150 ease-[var(--ease-spring)] hover:translate-x-[2px] active:scale-[0.98] cursor-grab active:cursor-grabbing ${
                                  isActiveNote
                                    ? "bg-accent-soft text-accent font-medium"
                                    : "text-text-secondary hover:text-text-primary hover:bg-hover-bg active:bg-active-bg"
                                } ${isDraggingThisNote ? "opacity-45" : ""}`}
                              >
                                <FileText size={13} className="shrink-0 opacity-75" />
                                <span className="truncate">{displayTitle}</span>
                              </button>

                              <button
                                type="button"
                                data-note-action="true"
                                data-delete-confirm="true"
                                onClick={() => {
                                  if (isConfirmingDeleteNote) {
                                    setConfirmDeleteNotePath(null);
                                    void onDeleteNote(note.path);
                                  } else {
                                    setConfirmDeleteProject(null);
                                    setConfirmDeleteNotePath(note.path);
                                  }
                                }}
                                onBlur={() => setConfirmDeleteNotePath(null)}
                                title={
                                  isConfirmingDeleteNote
                                    ? "Click again to confirm"
                                    : `Delete ${displayTitle}`
                                }
                                aria-label={
                                  isConfirmingDeleteNote
                                    ? `Confirm delete ${displayTitle}`
                                    : `Delete ${displayTitle}`
                                }
                                className={`absolute right-1 top-1/2 -translate-y-1/2 px-1 py-0.5 rounded-[5px] text-[10px] transition-all duration-150 active:scale-90 ${
                                  isConfirmingDeleteNote
                                    ? "animate-confirm-pop opacity-100 text-red-500 bg-red-500/10 hover:bg-red-500/20 font-medium"
                                    : "opacity-0 group-hover:opacity-100 focus:opacity-100 text-text-muted hover:text-red-500 hover:bg-hover-bg"
                                }`}
                              >
                                {isConfirmingDeleteNote ? "Delete?" : <Trash2 size={11} />}
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Liquid Glass pointer-drag preview chip */}
      {dragPreview &&
        (() => {
          const chip = (
            <div
              data-testid="drag-note-chip"
              className="glass-pop animate-drag-chip rounded-xl px-3 py-1.5 shadow-xl pointer-events-none fixed z-[90] flex items-center gap-2 text-xs font-medium text-text-primary max-w-[200px]"
              style={{ left: dragPreview.x + 12, top: dragPreview.y - 12 }}
            >
              <FileText size={13} className="text-accent shrink-0" />
              <span className="truncate">
                {stripMdExtension(dragPreview.note.title || dragPreview.note.name)}
              </span>
            </div>
          );
          return typeof document !== "undefined" ? createPortal(chip, document.body) : chip;
        })()}
    </div>
  );
}
