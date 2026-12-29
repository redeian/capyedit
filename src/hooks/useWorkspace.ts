import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_PROFILE_TINT,
  DIA_MOOD_PRESETS,
  normalizeTint,
  type ProfileTint,
} from "../lib/diaTint";
import {
  compareNotesByName,
  createNoteInProject,
  createProjectFolder,
  DEFAULT_PROJECT_NAME,
  deleteProjectFolder,
  emptyTrashFolder,
  getDefaultFsDriver,
  joinPath,
  loadWorkspace,
  moveNoteToProject,
  permanentlyDeleteTrashedNote,
  readNoteContent,
  renameNoteFile,
  renameProjectFolder,
  resolveDefaultHomeFolder,
  restoreTrashedNote,
  saveWorkspaceMetadata,
  stripMdExtension,
  trashNoteFile,
  writeNoteContent,
  type CreatedNoteResult,
  type FsDriver,
  type MoveNoteResult,
  type RenameNoteResult,
  type RenameProjectResult,
  type RestoreNoteResult,
  type TrashedNote,
  type TrashedNoteMeta,
  type WorkspaceMetadata,
  type WorkspaceNote,
  type WorkspaceProfile,
  type WorkspaceProject,
} from "../lib/workspaceFs";

const TINT_SAVE_DEBOUNCE_MS = 250;

export interface UseWorkspaceOptions {
  customHomeFolder?: string | null;
  driver?: FsDriver;
}

export interface CreateProfileInput {
  name: string;
  emoji?: string;
  tint?: ProfileTint;
}

export interface UpdateProfileInput {
  name?: string;
  emoji?: string;
  tint?: ProfileTint;
}

export interface CreateNoteOptions {
  baseName?: string;
  content?: string;
}

export interface UseWorkspaceResult {
  homePath: string | null;
  loading: boolean;
  error: string | null;
  profiles: WorkspaceProfile[];
  activeProfile: WorkspaceProfile | null;
  activeProfileId: string;
  activeProjectName: string;
  collapsedProjects: string[];
  projects: WorkspaceProject[];
  visibleProjects: WorkspaceProject[];
  trashedNotes: TrashedNote[];
  totalProjectCount: number;
  totalNoteCount: number;
  refreshWorkspace: (options?: { silent?: boolean }) => Promise<void>;
  switchProfile: (profileId: string) => Promise<void>;
  createProfile: (input: CreateProfileInput) => Promise<WorkspaceProfile>;
  updateProfile: (profileId: string, patch: UpdateProfileInput) => Promise<void>;
  deleteProfile: (profileId: string) => Promise<boolean>;
  updateActiveProfileTint: (tint: ProfileTint) => void;
  setActiveProject: (projectName: string) => Promise<void>;
  toggleProjectCollapsed: (projectName: string) => Promise<void>;
  createProject: (rawName: string) => Promise<WorkspaceProject>;
  renameProject: (oldName: string, newRawName: string) => Promise<RenameProjectResult>;
  deleteProject: (projectName: string) => Promise<void>;
  createNote: (projectName?: string, options?: CreateNoteOptions) => Promise<CreatedNoteResult>;
  renameNote: (notePath: string, newRawName: string) => Promise<RenameNoteResult>;
  deleteNote: (notePath: string) => Promise<TrashedNote | null>;
  restoreNote: (trashNotePath: string) => Promise<RestoreNoteResult>;
  permanentlyDeleteNote: (trashNotePath: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  moveNote: (notePath: string, targetProjectName: string) => Promise<MoveNoteResult>;
  readNote: (notePath: string) => Promise<string>;
  writeNote: (notePath: string, content: string) => Promise<void>;
}

interface PendingMetadataSave {
  homePath: string;
  metadata: WorkspaceMetadata;
  driver: FsDriver;
  timerId: ReturnType<typeof setTimeout>;
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function normalizeComparablePath(rawPath: string): string {
  const slashed = rawPath.replace(/\\/g, "/").trim();
  if (slashed === "/" || /^[a-zA-Z]:\/$/.test(slashed)) return slashed;
  return slashed.replace(/\/+$/, "");
}

function sortNotes(notes: WorkspaceNote[]): WorkspaceNote[] {
  return [...notes].sort(compareNotesByName);
}

function toTrashedMetaList(notes: TrashedNote[]): TrashedNoteMeta[] {
  return notes.map((item) => ({
    trashName: item.trashName,
    originalName: item.name,
    originalProjectName: item.originalProjectName,
    deletedAt: item.deletedAt,
  }));
}

function sortProjects(projects: WorkspaceProject[]): WorkspaceProject[] {
  return [...projects].sort((a, b) => a.name.localeCompare(b.name));
}

function generateProfileId(name: string, existingIds: Set<string>): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "profile";
  if (!existingIds.has(slug)) return slug;

  let index = 2;
  while (existingIds.has(`${slug}-${index}`)) {
    index += 1;
  }
  return `${slug}-${index}`;
}

/** Keep valid in-memory active profile/project selection across silent refreshes of the same home folder. */
function preserveSelectionOnRefresh(
  snapshotMeta: WorkspaceMetadata,
  prevMeta: WorkspaceMetadata | null,
): WorkspaceMetadata {
  if (!prevMeta) return snapshotMeta;

  const preservedProfile = snapshotMeta.profiles.find(
    (p) => p.id === prevMeta.activeProfileId,
  );
  const activeProfile =
    preservedProfile ??
    snapshotMeta.profiles.find((p) => p.id === snapshotMeta.activeProfileId) ??
    snapshotMeta.profiles[0];

  if (!activeProfile) return snapshotMeta;

  const projectSet = new Set(activeProfile.projectNames);
  const activeProjectName = projectSet.has(prevMeta.activeProjectName)
    ? prevMeta.activeProjectName
    : projectSet.has(snapshotMeta.activeProjectName)
      ? snapshotMeta.activeProjectName
      : activeProfile.projectNames[0] ?? "";

  return {
    ...snapshotMeta,
    activeProfileId: activeProfile.id,
    activeProjectName,
  };
}

/**
 * Reactive workspace hook managing CapyEditHome profiles, Dia tints, projects, notes,
 * debounced metadata persistence, and silent focus synchronization.
 */
export function useWorkspace(options: UseWorkspaceOptions = {}): UseWorkspaceResult {
  const customHomeFolder = options.customHomeFolder ?? null;
  const driver = useMemo(
    () => options.driver ?? getDefaultFsDriver(),
    [options.driver],
  );

  const [homePath, setHomePath] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<WorkspaceMetadata | null>(null);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [trashedNotes, setTrashedNotes] = useState<TrashedNote[]>([]);

  const homePathRef = useRef<string | null>(null);
  const metadataRef = useRef<WorkspaceMetadata | null>(null);
  const projectsRef = useRef<WorkspaceProject[]>([]);
  const trashedNotesRef = useRef<TrashedNote[]>([]);
  const mountedRef = useRef<boolean>(true);
  const loadIdRef = useRef<number>(0);
  const latestNonSilentLoadIdRef = useRef<number>(0);
  const activeNonSilentLoadIdRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<PendingMetadataSave | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingDefaultProjectRef = useRef<{
    key: string;
    promise: Promise<WorkspaceProject>;
  } | null>(null);
  const noteCreateQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const commitMetadata = useCallback(
    (updater: (prev: WorkspaceMetadata) => WorkspaceMetadata): WorkspaceMetadata => {
      const current = metadataRef.current;
      if (!current) {
        throw new Error("Workspace metadata is not initialized");
      }
      const next = updater(current);
      // Invalidate any in-flight load so stale disk snapshots cannot clobber metadata mutations.
      loadIdRef.current += 1;
      metadataRef.current = next;
      setMetadata(next);
      return next;
    },
    [],
  );

  const commitProjects = useCallback(
    (updater: (prev: WorkspaceProject[]) => WorkspaceProject[]): WorkspaceProject[] => {
      const next = updater(projectsRef.current);
      projectsRef.current = next;
      setProjects(next);
      return next;
    },
    [],
  );

  const commitTrashedNotes = useCallback(
    (updater: (prev: TrashedNote[]) => TrashedNote[]): TrashedNote[] => {
      const next = updater(trashedNotesRef.current);
      trashedNotesRef.current = next;
      setTrashedNotes(next);
      return next;
    },
    [],
  );

  const enqueueMetadataWrite = useCallback(
    (targetHome: string, nextMeta: WorkspaceMetadata, targetDriver: FsDriver): Promise<void> => {
      const run = saveQueueRef.current
        .catch(() => {})
        .then(() => saveWorkspaceMetadata(targetHome, nextMeta, targetDriver));
      saveQueueRef.current = run;
      return run;
    },
    [],
  );

  const flushPendingMetadataSave = useCallback((): Promise<void> => {
    const pending = pendingSaveRef.current;
    if (!pending) {
      return saveQueueRef.current.catch(() => {});
    }
    clearTimeout(pending.timerId);
    pendingSaveRef.current = null;
    return enqueueMetadataWrite(pending.homePath, pending.metadata, pending.driver).catch(() => {});
  }, [enqueueMetadataWrite]);

  const saveMetadataImmediate = useCallback(
    (targetHome: string, nextMeta: WorkspaceMetadata): Promise<void> => {
      if (pendingSaveRef.current && pendingSaveRef.current.homePath === targetHome) {
        clearTimeout(pendingSaveRef.current.timerId);
        pendingSaveRef.current = null;
      }
      return enqueueMetadataWrite(targetHome, nextMeta, driver);
    },
    [driver, enqueueMetadataWrite],
  );

  const scheduleMetadataSave = useCallback(
    (targetHome: string, nextMeta: WorkspaceMetadata): void => {
      if (pendingSaveRef.current) {
        clearTimeout(pendingSaveRef.current.timerId);
      }
      const timerId = setTimeout(() => {
        const current = pendingSaveRef.current;
        if (!current || current.timerId !== timerId) return;
        pendingSaveRef.current = null;
        void enqueueMetadataWrite(current.homePath, current.metadata, current.driver).catch(
          (err) => {
            if (mountedRef.current && homePathRef.current === current.homePath) {
              setError(toErrorMessage(err));
            }
          },
        );
      }, TINT_SAVE_DEBOUNCE_MS);

      pendingSaveRef.current = {
        homePath: targetHome,
        metadata: nextMeta,
        driver,
        timerId,
      };
    },
    [driver, enqueueMetadataWrite],
  );

  const loadWorkspaceInternal = useCallback(
    async (opts?: { silent?: boolean; targetCustomHome?: string | null }): Promise<void> => {
      const silent = opts?.silent ?? false;
      if (silent && activeNonSilentLoadIdRef.current !== null) {
        return;
      }
      const requestedCustomHome =
        opts?.targetCustomHome !== undefined ? opts.targetCustomHome : customHomeFolder;
      loadIdRef.current += 1;
      const loadId = loadIdRef.current;

      let targetHome = "";
      if (!silent) {
        latestNonSilentLoadIdRef.current = loadId;
        activeNonSilentLoadIdRef.current = loadId;
        setLoading(true);
        setError(null);
      }

      try {
        // Flush any debounced tint write before reading `.capyedit.json` from disk
        await flushPendingMetadataSave();
        if (!mountedRef.current || loadId !== loadIdRef.current) return;

        const trimmedCustom = requestedCustomHome?.trim() || "";
        targetHome = trimmedCustom || (await resolveDefaultHomeFolder());
        if (!mountedRef.current || loadId !== loadIdRef.current) return;

        const snapshot = await loadWorkspace(targetHome, driver);
        if (!mountedRef.current || loadId !== loadIdRef.current) return;

        const isSameHome = homePathRef.current === snapshot.homePath;
        const nextMetadata = isSameHome
          ? preserveSelectionOnRefresh(snapshot.metadata, metadataRef.current)
          : snapshot.metadata;

        homePathRef.current = snapshot.homePath;
        metadataRef.current = nextMetadata;
        projectsRef.current = snapshot.projects;
        trashedNotesRef.current = snapshot.trashedNotes;

        setHomePath(snapshot.homePath);
        setMetadata(nextMetadata);
        setProjects(snapshot.projects);
        setTrashedNotes(snapshot.trashedNotes);
        setError(null);
      } catch (err) {
        if (!mountedRef.current || loadId !== loadIdRef.current) return;
        setError(toErrorMessage(err));
        if (!silent) {
          if (targetHome) {
            homePathRef.current = targetHome;
            setHomePath(targetHome);
          }
          metadataRef.current = null;
          projectsRef.current = [];
          trashedNotesRef.current = [];
          setMetadata(null);
          setProjects([]);
          setTrashedNotes([]);
        }
      } finally {
        if (!silent) {
          if (activeNonSilentLoadIdRef.current === loadId) {
            activeNonSilentLoadIdRef.current = null;
          }
          if (mountedRef.current && latestNonSilentLoadIdRef.current === loadId) {
            setLoading(false);
          }
        }
      }
    },
    [customHomeFolder, driver, flushPendingMetadataSave],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void flushPendingMetadataSave();
    };
  }, [flushPendingMetadataSave]);

  useEffect(() => {
    void loadWorkspaceInternal({ silent: false, targetCustomHome: customHomeFolder });
    return () => {
      loadIdRef.current += 1;
      void flushPendingMetadataSave();
    };
  }, [customHomeFolder, loadWorkspaceInternal, flushPendingMetadataSave]);

  useEffect(() => {
    const handleFocus = () => {
      if (!homePathRef.current || activeNonSilentLoadIdRef.current !== null) return;
      void loadWorkspaceInternal({ silent: true });
    };
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadWorkspaceInternal]);

  const refreshWorkspace = useCallback(
    async (opts?: { silent?: boolean }): Promise<void> => {
      await loadWorkspaceInternal({ silent: opts?.silent });
    },
    [loadWorkspaceInternal],
  );

  const switchProfile = useCallback(
    async (profileId: string): Promise<void> => {
      const opHomePath = homePathRef.current;
      const currentMeta = metadataRef.current;
      if (!opHomePath || !currentMeta) return;

      const target = currentMeta.profiles.find((p) => p.id === profileId);
      if (!target) return;

      const nextActiveProjectName = target.projectNames.includes(currentMeta.activeProjectName)
        ? currentMeta.activeProjectName
        : target.projectNames[0] ?? "";

      if (
        currentMeta.activeProfileId === profileId &&
        currentMeta.activeProjectName === nextActiveProjectName
      ) {
        return;
      }

      const nextMeta = commitMetadata((prev) => ({
        ...prev,
        activeProfileId: target.id,
        activeProjectName: nextActiveProjectName,
      }));
      await saveMetadataImmediate(opHomePath, nextMeta);
    },
    [commitMetadata, saveMetadataImmediate],
  );

  const createProfile = useCallback(
    async (input: CreateProfileInput): Promise<WorkspaceProfile> => {
      const opHomePath = homePathRef.current;
      const currentMeta = metadataRef.current;
      if (!opHomePath || !currentMeta) {
        throw new Error("Workspace is not initialized");
      }

      const trimmedName = input.name.trim() || "Profile";
      const emoji = input.emoji?.trim() || "✨";
      const colorfulPresets = DIA_MOOD_PRESETS.filter((p) => p.tint.intensity > 0);
      const fallbackTint =
        colorfulPresets[currentMeta.profiles.length % Math.max(1, colorfulPresets.length)]?.tint ??
        DEFAULT_PROFILE_TINT;
      const tint = normalizeTint(input.tint ?? fallbackTint);

      const existingIds = new Set(currentMeta.profiles.map((p) => p.id));
      const newProfile: WorkspaceProfile = {
        id: generateProfileId(trimmedName, existingIds),
        name: trimmedName,
        emoji,
        tint,
        projectNames: [],
      };

      const nextMeta = commitMetadata((prev) => ({
        ...prev,
        activeProfileId: newProfile.id,
        activeProjectName: "",
        profiles: [...prev.profiles, newProfile],
      }));
      await saveMetadataImmediate(opHomePath, nextMeta);
      return newProfile;
    },
    [commitMetadata, saveMetadataImmediate],
  );

  const updateProfile = useCallback(
    async (profileId: string, patch: UpdateProfileInput): Promise<void> => {
      const opHomePath = homePathRef.current;
      const currentMeta = metadataRef.current;
      if (!opHomePath || !currentMeta) return;
      if (!currentMeta.profiles.some((p) => p.id === profileId)) return;

      const nextMeta = commitMetadata((prev) => ({
        ...prev,
        profiles: prev.profiles.map((profile) => {
          if (profile.id !== profileId) return profile;
          const nextName =
            typeof patch.name === "string" && patch.name.trim()
              ? patch.name.trim()
              : profile.name;
          const nextEmoji =
            typeof patch.emoji === "string" && patch.emoji.trim()
              ? patch.emoji.trim()
              : profile.emoji;
          const nextTint = patch.tint ? normalizeTint(patch.tint) : profile.tint;
          return {
            ...profile,
            name: nextName,
            emoji: nextEmoji,
            tint: nextTint,
          };
        }),
      }));
      await saveMetadataImmediate(opHomePath, nextMeta);
    },
    [commitMetadata, saveMetadataImmediate],
  );

  const deleteProfile = useCallback(
    async (profileId: string): Promise<boolean> => {
      const opHomePath = homePathRef.current;
      const currentMeta = metadataRef.current;
      if (!opHomePath || !currentMeta) return false;
      if (currentMeta.profiles.length <= 1) return false;

      const target = currentMeta.profiles.find((p) => p.id === profileId);
      if (!target) return false;

      const nextMeta = commitMetadata((prev) => {
        if (prev.profiles.length <= 1) return prev;
        const deleted = prev.profiles.find((p) => p.id === profileId);
        if (!deleted) return prev;

        const remaining = prev.profiles.filter((p) => p.id !== profileId);
        const fallback = remaining[0];
        const mergedProjects = Array.from(
          new Set([...fallback.projectNames, ...deleted.projectNames]),
        );

        const updatedProfiles = remaining.map((profile, idx) =>
          idx === 0 ? { ...profile, projectNames: mergedProjects } : profile,
        );

        const nextActiveId =
          prev.activeProfileId === profileId ? fallback.id : prev.activeProfileId;
        const nextActiveProfile =
          updatedProfiles.find((p) => p.id === nextActiveId) ?? updatedProfiles[0];
        const nextActiveProjectName = nextActiveProfile.projectNames.includes(
          prev.activeProjectName,
        )
          ? prev.activeProjectName
          : nextActiveProfile.projectNames[0] ?? "";

        return {
          ...prev,
          activeProfileId: nextActiveProfile.id,
          activeProjectName: nextActiveProjectName,
          profiles: updatedProfiles,
        };
      });

      await saveMetadataImmediate(opHomePath, nextMeta);
      return true;
    },
    [commitMetadata, saveMetadataImmediate],
  );

  const updateActiveProfileTint = useCallback(
    (tint: ProfileTint): void => {
      const opHomePath = homePathRef.current;
      const currentMeta = metadataRef.current;
      if (!opHomePath || !currentMeta) return;

      const normalized = normalizeTint(tint);
      const nextMeta = commitMetadata((prev) => {
        const targetId =
          prev.profiles.find((p) => p.id === prev.activeProfileId)?.id ?? prev.profiles[0]?.id;
        return {
          ...prev,
          profiles: prev.profiles.map((profile) =>
            profile.id === targetId ? { ...profile, tint: normalized } : profile,
          ),
        };
      });
      scheduleMetadataSave(opHomePath, nextMeta);
    },
    [commitMetadata, scheduleMetadataSave],
  );

  const setActiveProject = useCallback(
    async (projectName: string): Promise<void> => {
      const opHomePath = homePathRef.current;
      const currentMeta = metadataRef.current;
      if (!opHomePath || !currentMeta) return;

      const owner = currentMeta.profiles.find((p) => p.projectNames.includes(projectName));
      if (!owner) return;

      if (
        currentMeta.activeProfileId === owner.id &&
        currentMeta.activeProjectName === projectName
      ) {
        return;
      }

      const nextMeta = commitMetadata((prev) => ({
        ...prev,
        activeProfileId: owner.id,
        activeProjectName: projectName,
      }));
      await saveMetadataImmediate(opHomePath, nextMeta);
    },
    [commitMetadata, saveMetadataImmediate],
  );

  const toggleProjectCollapsed = useCallback(
    async (projectName: string): Promise<void> => {
      const opHomePath = homePathRef.current;
      const currentMeta = metadataRef.current;
      if (!opHomePath || !currentMeta) return;

      const nextMeta = commitMetadata((prev) => {
        const exists = prev.collapsedProjects.includes(projectName);
        const nextCollapsed = exists
          ? prev.collapsedProjects.filter((name) => name !== projectName)
          : [...prev.collapsedProjects, projectName];
        return {
          ...prev,
          collapsedProjects: nextCollapsed,
        };
      });
      await saveMetadataImmediate(opHomePath, nextMeta);
    },
    [commitMetadata, saveMetadataImmediate],
  );

  const createProject = useCallback(
    async (rawName: string): Promise<WorkspaceProject> => {
      const opHomePath = homePathRef.current;
      if (!opHomePath || !metadataRef.current) {
        throw new Error("Workspace is not initialized");
      }

      const created = await createProjectFolder(opHomePath, rawName, driver);
      if (!mountedRef.current || homePathRef.current !== opHomePath) {
        return created;
      }

      loadIdRef.current += 1;
      commitProjects((prev) => {
        if (prev.some((p) => p.name === created.name)) return prev;
        return sortProjects([...prev, created]);
      });

      const nextMeta = commitMetadata((prev) => {
        const activeId =
          prev.profiles.find((p) => p.id === prev.activeProfileId)?.id ?? prev.profiles[0]?.id;
        return {
          ...prev,
          activeProjectName: created.name,
          collapsedProjects: prev.collapsedProjects.filter((n) => n !== created.name),
          profiles: prev.profiles.map((profile) => {
            if (profile.id !== activeId) return profile;
            return {
              ...profile,
              projectNames: Array.from(new Set([...profile.projectNames, created.name])),
            };
          }),
        };
      });

      await saveMetadataImmediate(opHomePath, nextMeta);
      return created;
    },
    [commitMetadata, commitProjects, driver, saveMetadataImmediate],
  );

  const renameProject = useCallback(
    async (oldName: string, newRawName: string): Promise<RenameProjectResult> => {
      const opHomePath = homePathRef.current;
      if (!opHomePath || !metadataRef.current) {
        throw new Error("Workspace is not initialized");
      }

      const result = await renameProjectFolder(opHomePath, oldName, newRawName, driver);
      if (!mountedRef.current || homePathRef.current !== opHomePath) {
        return result;
      }
      if (result.oldName === result.newName) {
        return result;
      }

      loadIdRef.current += 1;
      commitProjects((prev) =>
        sortProjects(
          prev.map((proj) => {
            if (proj.name !== result.oldName) return proj;
            return {
              ...proj,
              name: result.newName,
              path: result.newPath,
              notes: proj.notes.map((note) => ({
                ...note,
                projectName: result.newName,
                path: joinPath(result.newPath, note.name),
              })),
            };
          }),
        ),
      );

      const nextMeta = commitMetadata((prev) => ({
        ...prev,
        activeProjectName:
          prev.activeProjectName === result.oldName ? result.newName : prev.activeProjectName,
        collapsedProjects: Array.from(
          new Set(
            prev.collapsedProjects.map((name) =>
              name === result.oldName ? result.newName : name,
            ),
          ),
        ),
        profiles: prev.profiles.map((profile) => ({
          ...profile,
          projectNames: Array.from(
            new Set(
              profile.projectNames.map((name) =>
                name === result.oldName ? result.newName : name,
              ),
            ),
          ),
        })),
      }));

      await saveMetadataImmediate(opHomePath, nextMeta);
      return result;
    },
    [commitMetadata, commitProjects, driver, saveMetadataImmediate],
  );

  const deleteProject = useCallback(
    async (projectName: string): Promise<void> => {
      const opHomePath = homePathRef.current;
      if (!opHomePath || !metadataRef.current) {
        throw new Error("Workspace is not initialized");
      }

      await deleteProjectFolder(opHomePath, projectName, driver);
      if (!mountedRef.current || homePathRef.current !== opHomePath) return;

      loadIdRef.current += 1;
      commitProjects((prev) => prev.filter((proj) => proj.name !== projectName));

      const nextMeta = commitMetadata((prev) => {
        const nextProfiles = prev.profiles.map((profile) => ({
          ...profile,
          projectNames: profile.projectNames.filter((name) => name !== projectName),
        }));
        const currentActive =
          nextProfiles.find((p) => p.id === prev.activeProfileId) ?? nextProfiles[0];
        const nextActiveProjectName =
          prev.activeProjectName === projectName
            ? currentActive?.projectNames[0] ?? ""
            : prev.activeProjectName;

        return {
          ...prev,
          activeProjectName: nextActiveProjectName,
          collapsedProjects: prev.collapsedProjects.filter((name) => name !== projectName),
          profiles: nextProfiles,
        };
      });

      await saveMetadataImmediate(opHomePath, nextMeta);
    },
    [commitMetadata, commitProjects, driver, saveMetadataImmediate],
  );

  const createNote = useCallback(
    async (projectName?: string, noteOptions?: CreateNoteOptions): Promise<CreatedNoteResult> => {
      const opHomePath = homePathRef.current;
      const currentMeta = metadataRef.current;
      if (!opHomePath || !currentMeta) {
        throw new Error("Workspace is not initialized");
      }

      const currentActiveProfile =
        currentMeta.profiles.find((p) => p.id === currentMeta.activeProfileId) ??
        currentMeta.profiles[0];

      let targetProject =
        projectName?.trim() ||
        currentMeta.activeProjectName ||
        currentActiveProfile?.projectNames[0] ||
        "";

      if (!targetProject) {
        const profileKey = `${opHomePath}::${currentActiveProfile?.id ?? ""}`;
        let pending = pendingDefaultProjectRef.current;
        if (!pending || pending.key !== profileKey) {
          const promise = createProject(DEFAULT_PROJECT_NAME).finally(() => {
            if (pendingDefaultProjectRef.current?.promise === promise) {
              pendingDefaultProjectRef.current = null;
            }
          });
          pending = { key: profileKey, promise };
          pendingDefaultProjectRef.current = pending;
        }
        const createdProject = await pending.promise;
        if (!mountedRef.current || homePathRef.current !== opHomePath) {
          return createNoteInProject(opHomePath, createdProject.name, noteOptions, driver);
        }
        targetProject = createdProject.name;
      }

      const createTask = noteCreateQueueRef.current
        .catch(() => {})
        .then(() => createNoteInProject(opHomePath, targetProject, noteOptions, driver));
      noteCreateQueueRef.current = createTask;
      const created = await createTask;
      if (!mountedRef.current || homePathRef.current !== opHomePath) {
        return created;
      }

      loadIdRef.current += 1;
      const newNote: WorkspaceNote = {
        path: created.path,
        name: created.name,
        title: created.title,
        projectName: created.projectName,
        updatedAt: created.updatedAt,
      };

      let projectMissingFromMeta = false;
      commitProjects((prev) => {
        const exists = prev.some((p) => p.name === created.projectName);
        if (!exists) {
          projectMissingFromMeta = true;
          return sortProjects([
            ...prev,
            {
              name: created.projectName,
              path: joinPath(opHomePath, created.projectName),
              notes: [newNote],
            },
          ]);
        }
        return prev.map((proj) => {
          if (proj.name !== created.projectName) return proj;
          if (proj.notes.some((n) => n.path === newNote.path)) return proj;
          return { ...proj, notes: sortNotes([...proj.notes, newNote]) };
        });
      });

      if (projectMissingFromMeta) {
        const nextMeta = commitMetadata((prev) => {
          const activeId =
            prev.profiles.find((p) => p.id === prev.activeProfileId)?.id ?? prev.profiles[0]?.id;
          return {
            ...prev,
            activeProjectName: prev.activeProjectName || created.projectName,
            profiles: prev.profiles.map((profile) =>
              profile.id === activeId
                ? {
                    ...profile,
                    projectNames: Array.from(
                      new Set([...profile.projectNames, created.projectName]),
                    ),
                  }
                : profile,
            ),
          };
        });
        await saveMetadataImmediate(opHomePath, nextMeta);
      }

      return created;
    },
    [commitMetadata, commitProjects, createProject, driver, saveMetadataImmediate],
  );

  const renameNote = useCallback(
    async (notePath: string, newRawName: string): Promise<RenameNoteResult> => {
      const opHomePath = homePathRef.current;
      if (!opHomePath) {
        throw new Error("Workspace is not initialized");
      }

      const result = await renameNoteFile(opHomePath, notePath, newRawName, driver);
      if (!mountedRef.current || homePathRef.current !== opHomePath) {
        return result;
      }
      if (normalizeComparablePath(result.oldPath) === normalizeComparablePath(result.newPath)) {
        return result;
      }

      loadIdRef.current += 1;
      const targetOld = normalizeComparablePath(result.oldPath);
      const now = Date.now();

      commitProjects((prev) =>
        prev.map((proj) => {
          const hasNote = proj.notes.some(
            (n) => normalizeComparablePath(n.path) === targetOld,
          );
          if (!hasNote) return proj;
          const updatedNotes = proj.notes.map((n) =>
            normalizeComparablePath(n.path) === targetOld
              ? {
                  ...n,
                  path: result.newPath,
                  name: result.newName,
                  title: result.title,
                  updatedAt: now,
                }
              : n,
          );
          return { ...proj, notes: sortNotes(updatedNotes) };
        }),
      );

      return result;
    },
    [commitProjects, driver],
  );

  const deleteNote = useCallback(
    async (notePath: string): Promise<TrashedNote | null> => {
      const opHomePath = homePathRef.current;
      if (!opHomePath) {
        throw new Error("Workspace is not initialized");
      }

      const trashed = await trashNoteFile(opHomePath, notePath, driver);
      if (!mountedRef.current || homePathRef.current !== opHomePath) return null;

      loadIdRef.current += 1;
      const targetPath = normalizeComparablePath(notePath);
      commitProjects((prev) =>
        prev.map((proj) => ({
          ...proj,
          notes: proj.notes.filter((n) => normalizeComparablePath(n.path) !== targetPath),
        })),
      );

      const nextTrashed = commitTrashedNotes((prev) => [trashed, ...prev]);
      const nextMeta = commitMetadata((prev) => ({
        ...prev,
        trashedNotes: toTrashedMetaList(nextTrashed),
      }));
      await saveMetadataImmediate(opHomePath, nextMeta);

      return trashed;
    },
    [commitMetadata, commitProjects, commitTrashedNotes, driver, saveMetadataImmediate],
  );

  const restoreNote = useCallback(
    async (trashNotePath: string): Promise<RestoreNoteResult> => {
      const opHomePath = homePathRef.current;
      if (!opHomePath) {
        throw new Error("Workspace is not initialized");
      }

      const normalizedTrash = normalizeComparablePath(trashNotePath);
      const existingEntry = trashedNotesRef.current.find(
        (n) => normalizeComparablePath(n.path) === normalizedTrash,
      );
      const fallbackName = trashNotePath.split(/[\\/]/).pop() || "Untitled.md";
      const target = existingEntry ?? {
        path: trashNotePath,
        name: fallbackName,
        originalProjectName: DEFAULT_PROJECT_NAME,
      };

      const result = await restoreTrashedNote(opHomePath, target, driver);
      if (!mountedRef.current || homePathRef.current !== opHomePath) return result;

      loadIdRef.current += 1;
      const nextTrashed = commitTrashedNotes((prev) =>
        prev.filter((n) => normalizeComparablePath(n.path) !== normalizedTrash),
      );

      commitProjects((prev) => {
        const hasProject = prev.some((p) => p.name === result.note.projectName);
        if (hasProject) {
          return prev.map((proj) =>
            proj.name === result.note.projectName
              ? { ...proj, notes: sortNotes([...proj.notes, result.note]) }
              : proj,
          );
        }
        return sortProjects([
          ...prev,
          {
            name: result.note.projectName,
            path: joinPath(opHomePath, result.note.projectName),
            notes: [result.note],
          },
        ]);
      });

      const nextMeta = commitMetadata((prev) => {
        const owned = prev.profiles.some((p) =>
          p.projectNames.includes(result.note.projectName),
        );
        const profiles = owned
          ? prev.profiles
          : prev.profiles.map((p) =>
              p.id === prev.activeProfileId
                ? { ...p, projectNames: [...p.projectNames, result.note.projectName] }
                : p,
            );
        const next: WorkspaceMetadata = {
          ...prev,
          profiles,
          activeProjectName: owned ? prev.activeProjectName : result.note.projectName,
        };
        if (nextTrashed.length > 0) {
          next.trashedNotes = toTrashedMetaList(nextTrashed);
        } else {
          delete next.trashedNotes;
        }
        return next;
      });
      await saveMetadataImmediate(opHomePath, nextMeta);

      return result;
    },
    [commitMetadata, commitProjects, commitTrashedNotes, driver, saveMetadataImmediate],
  );

  const permanentlyDeleteNote = useCallback(
    async (trashNotePath: string): Promise<void> => {
      const opHomePath = homePathRef.current;
      if (!opHomePath) {
        throw new Error("Workspace is not initialized");
      }

      await permanentlyDeleteTrashedNote(opHomePath, trashNotePath, driver);
      if (!mountedRef.current || homePathRef.current !== opHomePath) return;

      loadIdRef.current += 1;
      const normalizedTrash = normalizeComparablePath(trashNotePath);
      const nextTrashed = commitTrashedNotes((prev) =>
        prev.filter((n) => normalizeComparablePath(n.path) !== normalizedTrash),
      );
      const nextMeta = commitMetadata((prev) => {
        const next = { ...prev };
        if (nextTrashed.length > 0) {
          next.trashedNotes = toTrashedMetaList(nextTrashed);
        } else {
          delete next.trashedNotes;
        }
        return next;
      });
      await saveMetadataImmediate(opHomePath, nextMeta);
    },
    [commitMetadata, commitTrashedNotes, driver, saveMetadataImmediate],
  );

  const emptyTrash = useCallback(async (): Promise<void> => {
    const opHomePath = homePathRef.current;
    if (!opHomePath) {
      throw new Error("Workspace is not initialized");
    }

    await emptyTrashFolder(opHomePath, driver);
    if (!mountedRef.current || homePathRef.current !== opHomePath) return;

    loadIdRef.current += 1;
    commitTrashedNotes(() => []);
    const nextMeta = commitMetadata((prev) => {
      const next = { ...prev };
      delete next.trashedNotes;
      return next;
    });
    await saveMetadataImmediate(opHomePath, nextMeta);
  }, [commitMetadata, commitTrashedNotes, driver, saveMetadataImmediate]);

  const moveNote = useCallback(
    async (notePath: string, targetProjectName: string): Promise<MoveNoteResult> => {
      const opHomePath = homePathRef.current;
      if (!opHomePath) {
        throw new Error("Workspace is not initialized");
      }

      const result = await moveNoteToProject(opHomePath, notePath, targetProjectName, driver);
      if (!mountedRef.current || homePathRef.current !== opHomePath) {
        return result;
      }

      loadIdRef.current += 1;
      const oldComparable = normalizeComparablePath(result.oldPath);

      commitProjects((prev) => {
        const sourceProj = prev.find((p) => p.name === result.sourceProject);
        const existingNote = sourceProj?.notes.find(
          (n) => normalizeComparablePath(n.path) === oldComparable,
        );

        const nextNote: WorkspaceNote = {
          path: result.newPath,
          name: result.newName,
          title: stripMdExtension(result.newName),
          projectName: result.targetProject,
          updatedAt: existingNote?.updatedAt ?? Date.now(),
        };

        return prev.map((proj) => {
          if (proj.name === result.sourceProject) {
            return {
              ...proj,
              notes: proj.notes.filter(
                (n) => normalizeComparablePath(n.path) !== oldComparable,
              ),
            };
          }
          if (proj.name === result.targetProject) {
            return {
              ...proj,
              notes: sortNotes([...proj.notes, nextNote]),
            };
          }
          return proj;
        });
      });

      return result;
    },
    [commitProjects, driver],
  );

  const readNote = useCallback(
    (notePath: string): Promise<string> => readNoteContent(notePath, driver),
    [driver],
  );

  const writeNote = useCallback(
    async (notePath: string, content: string): Promise<void> => {
      const opHomePath = homePathRef.current;
      await writeNoteContent(notePath, content, driver);
      if (!mountedRef.current || !opHomePath || homePathRef.current !== opHomePath) return;

      const targetPath = normalizeComparablePath(notePath);
      const now = Date.now();
      loadIdRef.current += 1;
      commitProjects((prev) =>
        prev.map((proj) => {
          const hasNote = proj.notes.some(
            (n) => normalizeComparablePath(n.path) === targetPath,
          );
          if (!hasNote) return proj;
          return {
            ...proj,
            notes: sortNotes(
              proj.notes.map((n) =>
                normalizeComparablePath(n.path) === targetPath
                  ? { ...n, updatedAt: now }
                  : n,
              ),
            ),
          };
        }),
      );
    },
    [commitProjects, driver],
  );

  const profiles = metadata?.profiles ?? [];
  const activeProfile = useMemo(() => {
    if (!metadata || metadata.profiles.length === 0) return null;
    return (
      metadata.profiles.find((p) => p.id === metadata.activeProfileId) ??
      metadata.profiles[0] ??
      null
    );
  }, [metadata]);

  const activeProfileId = activeProfile?.id ?? "";
  const activeProjectName = metadata?.activeProjectName ?? "";
  const collapsedProjects = metadata?.collapsedProjects ?? [];

  const visibleProjects = useMemo(() => {
    if (!activeProfile) return [];
    const byName = new Map(projects.map((p) => [p.name, p]));
    const ordered: WorkspaceProject[] = [];
    for (const name of activeProfile.projectNames) {
      const match = byName.get(name);
      if (match) {
        ordered.push(match);
      }
    }
    return ordered;
  }, [activeProfile, projects]);

  const totalProjectCount = projects.length;
  const totalNoteCount = useMemo(
    () => projects.reduce((sum, proj) => sum + proj.notes.length, 0),
    [projects],
  );

  return {
    homePath,
    loading,
    error,
    profiles,
    activeProfile,
    activeProfileId,
    activeProjectName,
    collapsedProjects,
    projects,
    visibleProjects,
    trashedNotes,
    totalProjectCount,
    totalNoteCount,
    refreshWorkspace,
    switchProfile,
    createProfile,
    updateProfile,
    deleteProfile,
    updateActiveProfileTint,
    setActiveProject,
    toggleProjectCollapsed,
    createProject,
    renameProject,
    deleteProject,
    createNote,
    renameNote,
    deleteNote,
    restoreNote,
    permanentlyDeleteNote,
    emptyTrash,
    moveNote,
    readNote,
    writeNote,
  };
}
