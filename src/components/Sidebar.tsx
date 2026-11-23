import { memo, useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { ChevronDown, FileText, RotateCcw, Trash2, X } from "lucide-react";
import type { RecentFile } from "../hooks/useRecentFiles";
import type { Theme } from "../hooks/useTheme";
import type { ProfileTint } from "../lib/diaTint";
import { stripExtension } from "../lib/fileFormat";
import type {
  TrashedNote,
  WorkspaceNote,
  WorkspaceProfile,
  WorkspaceProject,
} from "../lib/workspaceFs";
import { ProfileBar } from "./ProfileBar";
import { ProjectTree } from "./ProjectTree";

interface HeadingItem {
  level: number;
  text: string;
  pos: number;
}

export interface SidebarWorkspaceProps {
  homePath: string | null;
  loading: boolean;
  error: string | null;
  profiles: WorkspaceProfile[];
  activeProfile: WorkspaceProfile | null;
  activeProjectName: string;
  projects: WorkspaceProject[];
  collapsedProjects: string[];
  theme: Theme;
  onSelectTheme: (theme: Theme) => void;
  onSwitchProfile: (profileId: string) => void | Promise<void>;
  onCreateProfile: (input: { name: string; emoji?: string; tint?: ProfileTint }) => void | Promise<unknown>;
  onUpdateProfile: (profileId: string, patch: { name?: string; emoji?: string; tint?: ProfileTint }) => void | Promise<void>;
  onDeleteProfile: (profileId: string) => void | Promise<boolean | void>;
  onChangeTint: (tint: ProfileTint) => void;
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
  trashedNotes?: TrashedNote[];
  onRestoreTrashedNote?: (note: TrashedNote) => void | Promise<void>;
  onDeleteTrashedNotePermanently?: (trashNotePath: string) => void | Promise<void>;
  onEmptyTrash?: () => void | Promise<void>;
}

export interface SidebarProps {
  editor: Editor | null;
  recentFiles: RecentFile[];
  onOpenRecent: (path: string) => void;
  onRemoveRecent: (path: string) => void;
  onClearRecent: () => void;
  /** How many recent files to show before collapsing the rest. */
  maxVisibleRecent?: number;
  currentFilePath?: string | null;
  workspace?: SidebarWorkspaceProps;
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const Sidebar = memo(function Sidebar({
  editor,
  recentFiles,
  onOpenRecent,
  onRemoveRecent,
  onClearRecent,
  maxVisibleRecent = 5,
  currentFilePath = null,
  workspace,
}: SidebarProps) {
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [confirmPermDeletePath, setConfirmPermDeletePath] = useState<string | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<"outline" | "recent">("outline");

  // Show the most recent files first, collapsing the rest behind a toggle.
  const MAX_VISIBLE_RECENT = Math.max(1, maxVisibleRecent);
  const recentCount = recentFiles.length;
  const hiddenRecentCount = Math.max(0, recentCount - MAX_VISIBLE_RECENT);
  const visibleRecent = recentFiles.slice(0, MAX_VISIBLE_RECENT);
  const activeDrawerTab =
    drawerTab === "recent" && recentFiles.length > 0 ? "recent" : "outline";

  useEffect(() => {
    if (recentFiles.length === 0) {
      setDrawerTab("outline");
      setConfirmClear(false);
    }
  }, [recentFiles.length]);

  useEffect(() => {
    if (!confirmClear && confirmPermDeletePath === null && !confirmEmptyTrash) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (
        target instanceof Element &&
        (target.closest("[data-clear-recent-confirm]") || target.closest("[data-trash-confirm]"))
      ) {
        return;
      }
      setConfirmClear(false);
      setConfirmPermDeletePath(null);
      setConfirmEmptyTrash(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setConfirmClear(false);
        setConfirmPermDeletePath(null);
        setConfirmEmptyTrash(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [confirmClear, confirmPermDeletePath, confirmEmptyTrash]);

  const renderFileItem = (file: RecentFile, compact = false) => {
    const isActive = Boolean(currentFilePath && file.path === currentFilePath);
    return (
      <div
        key={file.path}
        className={`group relative flex items-center gap-2.5 rounded-[10px] cursor-pointer transition-all duration-150 ease-[var(--ease-spring)] hover:translate-x-[2px] active:scale-[0.98] ${
          compact ? "mx-0 px-2 py-1.5 pr-7" : "mx-2 px-2.5 py-2 pr-7"
        } ${
          isActive
            ? "bg-accent-soft text-accent"
            : "hover:bg-hover-bg active:bg-active-bg"
        }`}
        onClick={() => onOpenRecent(file.path)}
        title={file.path}
      >
        <div
          className={`shrink-0 w-7 h-7 rounded-[8px] flex items-center justify-center ${
            isActive
              ? "bg-accent/15 text-accent"
              : "bg-surface-subtle text-text-muted"
          }`}
        >
          <FileText size={13} />
        </div>
        <div className="flex-1 min-w-0">
          <div
            className={`text-[13px] font-semibold leading-tight truncate ${
              isActive ? "text-accent" : "text-text-primary"
            }`}
          >
            {stripExtension(file.name)}
          </div>
          <div
            className={`text-[11px] mt-0.5 ${
              isActive ? "text-accent/75" : "text-text-muted"
            }`}
          >
            {formatDate(file.openedAt)}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemoveRecent(file.path);
          }}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-1.5 top-1/2 -translate-y-1/2 p-1 btn-danger-icon"
          title="Remove"
        >
          <X size={12} />
        </button>
      </div>
    );
  };

  useEffect(() => {
    if (!editor || editor.isDestroyed) {
      setHeadings([]);
      return;
    }

    const updateHeadings = () => {
      const items: HeadingItem[] = [];
      editor.state.doc.descendants((node: any, pos: number) => {
        if (node.type.name === "heading") {
          const text = node.textContent;
          if (text) {
            items.push({ level: node.attrs.level, text, pos });
          }
        }
      });
      setHeadings(items);
    };

    updateHeadings();
    const handleTransaction = ({ transaction }: { transaction: any }) => {
      if (transaction.docChanged) {
        updateHeadings();
      }
    };
    editor.on("transaction", handleTransaction);
    return () => {
      editor.off("transaction", handleTransaction);
    };
  }, [editor]);

  const scrollToHeading = (pos: number) => {
    if (!editor || editor.isDestroyed) return;
    editor.commands.focus();
    editor.commands.setTextSelection({ from: pos, to: pos });

    const { view } = editor;
    const container = view?.dom?.closest?.(".overflow-y-auto") as HTMLElement | null;
    const coords = view?.coordsAtPos?.(pos);

    if (container && coords) {
      const containerTop = container.getBoundingClientRect().top;
      const targetTop = Math.max(0, container.scrollTop + coords.top - containerTop - 24);
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top: targetTop, behavior: "smooth" });
      } else {
        container.scrollTop = targetTop;
      }
      return;
    }

    const domAtPos = view?.domAtPos?.(pos)?.node;
    const targetEl =
      domAtPos instanceof HTMLElement
        ? domAtPos
        : domAtPos?.parentElement ?? null;
    targetEl?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };

  const renderRecentList = (compact = false, showToggleInList = true) => (
    <div className="space-y-0.5">
      {visibleRecent.map((file) => renderFileItem(file, compact))}

      {/* Older files, revealed when expanded */}
      {showAllRecent && hiddenRecentCount > 0 && (
        <div className="animate-fade-in space-y-0.5">
          {recentFiles.slice(MAX_VISIBLE_RECENT).map((file) => renderFileItem(file, compact))}
        </div>
      )}

      {/* Toggle: show all / show less */}
      {showToggleInList && hiddenRecentCount > 0 && (
        <button
          type="button"
          onClick={() => setShowAllRecent((v) => !v)}
          className="block w-[calc(100%-1rem)] mx-2 text-left px-2.5 py-1.5 text-[11px] font-medium text-text-muted hover:text-accent hover:bg-hover-bg transition-colors rounded-[8px]"
        >
          {showAllRecent
            ? "Show less"
            : `Show all (${hiddenRecentCount} more)`}
        </button>
      )}
    </div>
  );

  const renderClearRecentButton = (alwaysVisible = true) => (
    <button
      type="button"
      data-clear-recent-confirm="true"
      onClick={() => {
        if (confirmClear) {
          onClearRecent();
          setConfirmClear(false);
          setDrawerTab("outline");
        } else {
          setConfirmClear(true);
        }
      }}
      onBlur={() => setConfirmClear(false)}
      className={
        confirmClear
          ? "btn-danger-confirm animate-confirm-pop opacity-100 px-2.5 py-0.5 text-[10.5px]"
          : `btn-danger-ghost px-2 py-0.5 text-[11px] font-medium ${
              alwaysVisible ? "" : "opacity-80 group-hover:opacity-100 focus:opacity-100"
            }`
      }
      title={confirmClear ? "Click again to clear recent" : "Clear recent files"}
    >
      {confirmClear ? (
        "Clear?"
      ) : (
        <>
          <Trash2 size={11} aria-hidden="true" />
          <span>Clear all</span>
        </>
      )}
    </button>
  );

  const renderOutlineContent = () =>
    headings.length === 0 ? (
      <div className="px-2 pt-3 pb-2 text-[12.5px] text-text-muted/50 text-center leading-relaxed">
        No headings yet
      </div>
    ) : (
      <nav className="space-y-0.5">
        {headings.map((h, i) => (
          <button
            key={`${h.pos}-${i}`}
            onClick={() => scrollToHeading(h.pos)}
            className={`w-full text-left px-2.5 py-1.5 rounded-[8px] hover:text-text-primary hover:bg-hover-bg hover:translate-x-[2px] active:bg-active-bg transition-all duration-150 ease-[var(--ease-spring)] active:scale-[0.98] flex items-center ${
              h.level === 1
                ? "text-[13px] font-semibold text-text-primary"
                : h.level === 2
                  ? "text-[13px] font-medium text-text-secondary"
                  : "text-text-muted text-[12.5px]"
            }`}
            style={{ paddingLeft: `${10 + (h.level - 1) * 12}px` }}
          >
            {h.level > 1 && (
              <span
                aria-hidden="true"
                className="w-px h-3.5 bg-border mr-2 shrink-0"
              />
            )}
            <span className="truncate">{h.text}</span>
          </button>
        ))}
      </nav>
    );

  if (workspace) {
    return (
      <div className="flex flex-col h-full min-h-0">
        {/* Scrollable Dia project & note tree */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div
            key={workspace.activeProfile?.id ?? "default"}
            className="animate-profile-switch"
          >
            <ProjectTree
              activeProfile={workspace.activeProfile}
              projects={workspace.projects}
              activeProjectName={workspace.activeProjectName}
              collapsedProjects={workspace.collapsedProjects}
              currentFilePath={currentFilePath}
              loading={workspace.loading}
              error={workspace.error}
              onSelectProject={workspace.onSelectProject}
              onToggleProjectCollapsed={workspace.onToggleProjectCollapsed}
              onCreateProject={workspace.onCreateProject}
              onRenameProject={workspace.onRenameProject}
              onDeleteProject={workspace.onDeleteProject}
              onSelectNote={workspace.onSelectNote}
              onCreateNote={workspace.onCreateNote}
              onRenameNote={workspace.onRenameNote}
              onDeleteNote={workspace.onDeleteNote}
              onMoveNote={workspace.onMoveNote}
            />
          </div>
        </div>

        {/* Collapsible Trash section */}
        {workspace.onRestoreTrashedNote && (
          <div className="border-t border-border/60 shrink-0 flex flex-col">
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setTrashOpen((prev) => !prev)}
                aria-expanded={trashOpen}
                className="flex-1 min-w-0 flex items-center gap-1.5 text-left px-1.5 py-0.5 rounded-[7px] text-[11px] font-medium text-text-muted hover:text-text-primary hover:bg-hover-bg transition-colors cursor-pointer"
              >
                <Trash2
                  size={12}
                  className={(workspace.trashedNotes?.length ?? 0) > 0 ? "text-danger" : ""}
                />
                <span>Trash</span>
                {(workspace.trashedNotes?.length ?? 0) > 0 && (
                  <span className="text-[10px] tabular-nums px-1.5 rounded-full bg-danger-soft text-danger font-medium">
                    {workspace.trashedNotes!.length}
                  </span>
                )}
                <ChevronDown
                  size={12}
                  className={`ml-auto transition-transform duration-200 ease-[var(--ease-spring)] ${
                    trashOpen ? "rotate-0" : "-rotate-90"
                  }`}
                />
              </button>

              {trashOpen &&
                (workspace.trashedNotes?.length ?? 0) > 0 &&
                workspace.onEmptyTrash && (
                  <button
                    type="button"
                    data-trash-confirm="true"
                    onClick={() => {
                      if (confirmEmptyTrash) {
                        setConfirmEmptyTrash(false);
                        void workspace.onEmptyTrash?.();
                      } else {
                        setConfirmPermDeletePath(null);
                        setConfirmEmptyTrash(true);
                      }
                    }}
                    onBlur={() => setConfirmEmptyTrash(false)}
                    title={confirmEmptyTrash ? "Click again to empty Trash" : "Empty Trash"}
                    className={
                      confirmEmptyTrash
                        ? "btn-danger-confirm animate-confirm-pop px-2 py-0.5 text-[10px] shrink-0"
                        : "btn-danger-ghost px-2 py-0.5 text-[10.5px] font-medium shrink-0"
                    }
                  >
                    {confirmEmptyTrash ? "Empty?" : "Empty"}
                  </button>
                )}
            </div>

            {trashOpen && (
              <div className="animate-drawer-in max-h-[168px] overflow-y-auto px-2 pb-2 space-y-0.5">
                {(workspace.trashedNotes?.length ?? 0) === 0 ? (
                  <div className="px-2 py-2 text-[11.5px] text-text-muted/60 text-center">
                    Trash is empty
                  </div>
                ) : (
                  workspace.trashedNotes!.map((note) => {
                    const isConfirmingPerm = confirmPermDeletePath === note.path;
                    return (
                      <div
                        key={note.path}
                        className="group flex items-center gap-1.5 px-2 py-1.5 rounded-[9px] hover:bg-hover-bg transition-colors"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-[12px] font-medium text-text-primary truncate">
                            {note.title}
                          </div>
                          <div className="text-[10.5px] text-text-muted truncate">
                            {note.originalProjectName} · {formatDate(note.deletedAt)}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void workspace.onRestoreTrashedNote?.(note)}
                            aria-label={`Restore ${note.title}`}
                            title={`Restore to ${note.originalProjectName}`}
                            className="p-1 rounded-full text-text-muted hover:text-accent hover:bg-accent-soft transition-all duration-150 ease-[var(--ease-spring)] active:scale-90 cursor-pointer"
                          >
                            <RotateCcw size={12} />
                          </button>

                          {workspace.onDeleteTrashedNotePermanently && (
                            <button
                              type="button"
                              data-trash-confirm="true"
                              onClick={() => {
                                if (isConfirmingPerm) {
                                  setConfirmPermDeletePath(null);
                                  void workspace.onDeleteTrashedNotePermanently?.(note.path);
                                } else {
                                  setConfirmEmptyTrash(false);
                                  setConfirmPermDeletePath(note.path);
                                }
                              }}
                              onBlur={() => setConfirmPermDeletePath(null)}
                              title={
                                isConfirmingPerm
                                  ? "Click again to delete permanently"
                                  : `Delete ${note.title} permanently`
                              }
                              aria-label={
                                isConfirmingPerm
                                  ? `Confirm permanent delete ${note.title}`
                                  : `Delete ${note.title} permanently`
                              }
                              className={
                                isConfirmingPerm
                                  ? "btn-danger-confirm animate-confirm-pop px-2 py-0.5 text-[10px]"
                                  : "btn-danger-icon p-1 opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                              }
                            >
                              {isConfirmingPerm ? "Delete?" : <Trash2 size={11} />}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* Collapsible compact Outline & external Recent drawer */}
        <div
          className={`border-t border-border/60 shrink-0 flex flex-col ${
            drawerOpen ? "max-h-[38%]" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 shrink-0">
            <div className="inline-flex items-center p-0.5 rounded-full bg-surface-subtle/90 border border-border/60 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (activeDrawerTab !== "outline") {
                    setDrawerTab("outline");
                    setDrawerOpen(true);
                  } else {
                    setDrawerOpen((prev) => !prev);
                  }
                }}
                aria-expanded={drawerOpen && activeDrawerTab === "outline"}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] transition-all duration-150 ease-[var(--ease-spring)] active:scale-95 ${
                  drawerOpen && activeDrawerTab === "outline"
                    ? "bg-surface text-text-primary shadow-xs font-medium"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <span>Outline</span>
                <span className="text-[10px] tabular-nums opacity-70">
                  {headings.length}
                </span>
              </button>

              {recentFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeDrawerTab !== "recent") {
                      setDrawerTab("recent");
                      setDrawerOpen(true);
                    } else {
                      setDrawerOpen((prev) => !prev);
                    }
                  }}
                  aria-expanded={drawerOpen && activeDrawerTab === "recent"}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] transition-all duration-150 ease-[var(--ease-spring)] active:scale-95 ${
                    drawerOpen && activeDrawerTab === "recent"
                      ? "bg-surface text-text-primary shadow-xs font-medium"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  <span>Recent</span>
                  <span className="text-[10px] tabular-nums opacity-70">
                    {recentFiles.length}
                  </span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label={drawerOpen ? "Collapse drawer" : "Expand drawer"}
              title={drawerOpen ? "Collapse drawer" : "Expand drawer"}
              className="w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-hover-bg transition-all duration-150 ease-[var(--ease-spring)] active:scale-90"
            >
              <ChevronDown
                size={13}
                className={`transition-transform duration-200 ease-[var(--ease-spring)] ${
                  drawerOpen ? "rotate-0" : "-rotate-90"
                }`}
              />
            </button>
          </div>

          {drawerOpen && (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-1.5">
                <div key={activeDrawerTab} className="animate-drawer-in">
                  {activeDrawerTab === "recent" && recentFiles.length > 0
                    ? renderRecentList(true, false)
                    : renderOutlineContent()}
                </div>
              </div>

              {activeDrawerTab === "recent" && recentFiles.length > 0 && (
                <div
                  data-testid="recent-drawer-footer"
                  className="shrink-0 flex items-center justify-between gap-2 px-2.5 py-1.5 border-t border-border/45"
                >
                  {hiddenRecentCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllRecent((v) => !v)}
                      className="text-[11px] font-medium text-text-muted hover:text-accent transition-colors px-1.5 py-0.5 rounded-full hover:bg-hover-bg active:scale-95"
                    >
                      {showAllRecent
                        ? "Show less"
                        : `Show all (${hiddenRecentCount} more)`}
                    </button>
                  ) : (
                    <span />
                  )}
                  {renderClearRecentButton(true)}
                </div>
              )}
            </>
          )}
        </div>

        {/* Pinned bottom ProfileBar */}
        <div className="shrink-0">
          <ProfileBar
            profiles={workspace.profiles}
            activeProfile={workspace.activeProfile}
            theme={workspace.theme}
            onSelectTheme={workspace.onSelectTheme}
            onSwitchProfile={workspace.onSwitchProfile}
            onCreateProfile={workspace.onCreateProfile}
            onUpdateProfile={workspace.onUpdateProfile}
            onDeleteProfile={workspace.onDeleteProfile}
            onChangeTint={workspace.onChangeTint}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Recent Files — Floating Liquid Glass list */}
      {recentFiles.length > 0 && (
        <div className="pt-3 pb-1.5 shrink-0 max-h-[50%] overflow-y-auto">
          <div className="group flex items-center justify-between px-4 pb-1.5">
            <span className="text-[11px] font-medium text-text-muted/70 tracking-normal select-none">
              Recent
            </span>
            {renderClearRecentButton()}
          </div>
          {renderRecentList()}
        </div>
      )}

      {/* Divider */}
      <div className="mx-3.5 h-px bg-border/70 shrink-0" />

      {/* Outline */}
      <div className="px-4 pt-3 pb-1.5 text-[11px] font-medium text-text-muted/70 tracking-normal select-none shrink-0">
        Outline
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3">
        {renderOutlineContent()}
      </div>
    </div>
  );
});
