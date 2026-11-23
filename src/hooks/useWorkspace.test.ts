import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import {
  createMemoryVirtualFsDriver,
  type FsDriver,
  type WorkspaceMetadata,
} from "../lib/workspaceFs";
import { DIA_MOOD_PRESETS } from "../lib/diaTint";
import { useWorkspace } from "./useWorkspace";

describe("useWorkspace", () => {
  beforeEach(() => {
    localStorage.clear();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it("initializes workspace on mount with default Personal profile and General project containing Welcome.md", async () => {
    const driver = createMemoryVirtualFsDriver("ws-init");
    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.homePath).toBe("/CapyEditHome");
    expect(result.current.profiles).toHaveLength(1);
    expect(result.current.activeProfile?.name).toBe("Personal");
    expect(result.current.activeProfileId).toBe(result.current.profiles[0].id);
    expect(result.current.activeProjectName).toBe("General");
    expect(result.current.projects).toHaveLength(1);
    expect(result.current.visibleProjects).toHaveLength(1);
    expect(result.current.visibleProjects[0].name).toBe("General");
    expect(result.current.visibleProjects[0].notes.map((n) => n.name)).toEqual([
      "Welcome.md",
    ]);
    expect(result.current.totalProjectCount).toBe(1);
    expect(result.current.totalNoteCount).toBe(1);
  });

  it("createProfile activates a new profile with custom emoji & tint and updateActiveProfileTint debounces and persists changes", async () => {
    vi.useFakeTimers();
    const driver = createMemoryVirtualFsDriver("ws-profiles");
    const writeSpy = vi.spyOn(driver, "writeTextFile");

    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.loading).toBe(false);

    const peachTint = DIA_MOOD_PRESETS.find((p) => p.id === "peach")!.tint;
    await act(async () => {
      await result.current.createProfile({
        name: "Work",
        emoji: "💼",
        tint: peachTint,
      });
    });

    expect(result.current.profiles).toHaveLength(2);
    expect(result.current.activeProfile?.name).toBe("Work");
    expect(result.current.activeProfile?.emoji).toBe("💼");
    expect(result.current.activeProfile?.tint).toEqual(peachTint);
    expect(result.current.visibleProjects).toEqual([]);

    // Update profile metadata directly
    await act(async () => {
      await result.current.updateProfile(result.current.activeProfileId, {
        name: "Studio",
        emoji: "🎨",
      });
    });
    expect(result.current.activeProfile?.name).toBe("Studio");
    expect(result.current.activeProfile?.emoji).toBe("🎨");

    writeSpy.mockClear();

    // Simulate rapid 60fps Theme Dial drags
    act(() => {
      result.current.updateActiveProfileTint({ hue: 100, saturation: 70, intensity: 40 });
      result.current.updateActiveProfileTint({ hue: 140, saturation: 75, intensity: 50 });
      result.current.updateActiveProfileTint({ hue: 264, saturation: 74, intensity: 48 });
    });

    // React state updates immediately while disk write is debounced
    expect(result.current.activeProfile?.tint).toEqual({
      hue: 264,
      saturation: 74,
      intensity: 48,
    });
    expect(writeSpy).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(writeSpy).toHaveBeenCalledTimes(1);
    const saved = JSON.parse(
      await driver.readTextFile("/CapyEditHome/.capyedit.json"),
    ) as WorkspaceMetadata;
    const savedStudio = saved.profiles.find((p) => p.id === result.current.activeProfileId);
    expect(savedStudio?.tint).toEqual({ hue: 264, saturation: 74, intensity: 48 });
    expect(savedStudio?.name).toBe("Studio");
  });

  it("deleteProfile removes non-last profile, reassigns its projects safely without deleting disk files, and refuses to delete last profile", async () => {
    const driver = createMemoryVirtualFsDriver("ws-delete-profile");
    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Cannot delete the last remaining profile
    const defaultProfileId = result.current.activeProfileId;
    let deletedLast = true;
    await act(async () => {
      deletedLast = await result.current.deleteProfile(defaultProfileId);
    });
    expect(deletedLast).toBe(false);
    expect(result.current.profiles).toHaveLength(1);

    // Create a second profile with a project and a note
    let workId = "";
    await act(async () => {
      const created = await result.current.createProfile({ name: "Work", emoji: "💼" });
      workId = created.id;
      await result.current.createProject("Client Alpha");
      await result.current.createNote("Client Alpha", {
        baseName: "Brief",
        content: "# Client Brief",
      });
    });

    expect(result.current.activeProfileId).toBe(workId);
    expect(result.current.visibleProjects.map((p) => p.name)).toEqual(["Client Alpha"]);

    // Switching back to Personal updates activeProfileId and activeProjectName
    await act(async () => {
      await result.current.switchProfile(defaultProfileId);
    });
    expect(result.current.activeProfileId).toBe(defaultProfileId);
    expect(result.current.activeProjectName).toBe("General");

    // Delete Work profile while Personal is active
    let deletedWork = false;
    await act(async () => {
      deletedWork = await result.current.deleteProfile(workId);
    });

    expect(deletedWork).toBe(true);
    expect(result.current.profiles).toHaveLength(1);
    expect(result.current.activeProfileId).toBe(defaultProfileId);
    // Project was safely reassigned back to Personal and files remain on disk
    expect(result.current.visibleProjects.map((p) => p.name)).toContain("Client Alpha");
    expect(await driver.exists("/CapyEditHome/Client Alpha/Brief.md")).toBe(true);
    expect(await driver.readTextFile("/CapyEditHome/Client Alpha/Brief.md")).toBe(
      "# Client Brief",
    );
  });

  it("createProject, renameProject, toggleProjectCollapsed, setActiveProject, and deleteProject update state and metadata cleanly", async () => {
    const driver = createMemoryVirtualFsDriver("ws-projects");
    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      const proj = await result.current.createProject("Design");
      expect(proj.name).toBe("Design");
    });

    expect(result.current.activeProjectName).toBe("Design");
    expect(result.current.visibleProjects.map((p) => p.name)).toEqual([
      "General",
      "Design",
    ]);

    // Collapse Design, create a note in it, then rename Design -> Design Lab
    await act(async () => {
      await result.current.toggleProjectCollapsed("Design");
      await result.current.createNote("Design", { baseName: "Specs", content: "v1" });
    });
    expect(result.current.collapsedProjects).toContain("Design");

    await act(async () => {
      const renamed = await result.current.renameProject("Design", "Design Lab");
      expect(renamed.newName).toBe("Design Lab");
    });

    expect(result.current.activeProjectName).toBe("Design Lab");
    expect(result.current.collapsedProjects).toContain("Design Lab");
    expect(result.current.collapsedProjects).not.toContain("Design");
    const designLab = result.current.visibleProjects.find((p) => p.name === "Design Lab");
    expect(designLab?.notes[0].path).toBe("/CapyEditHome/Design Lab/Specs.md");
    expect(designLab?.notes[0].projectName).toBe("Design Lab");

    await act(async () => {
      await result.current.setActiveProject("General");
    });
    expect(result.current.activeProjectName).toBe("General");

    await act(async () => {
      await result.current.setActiveProject("Design Lab");
      await result.current.deleteProject("Design Lab");
    });

    expect(result.current.visibleProjects.map((p) => p.name)).toEqual(["General"]);
    expect(result.current.activeProjectName).toBe("General");
    expect(result.current.collapsedProjects).not.toContain("Design Lab");
    expect(await driver.exists("/CapyEditHome/Design Lab")).toBe(false);
  });

  it("createNote, renameNote, readNote, writeNote, and deleteNote manage project notes accurately", async () => {
    const driver = createMemoryVirtualFsDriver("ws-notes");
    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    let note1Path = "";
    let note2Path = "";
    await act(async () => {
      const created1 = await result.current.createNote();
      note1Path = created1.path;
      expect(created1).toMatchObject({
        path: "/CapyEditHome/General/Untitled.md",
        name: "Untitled.md",
        content: "",
        projectName: "General",
      });

      const created2 = await result.current.createNote("General", {
        content: "# Second",
      });
      note2Path = created2.path;
      expect(created2).toMatchObject({
        path: "/CapyEditHome/General/Untitled 2.md",
        name: "Untitled 2.md",
        content: "# Second",
        projectName: "General",
      });
    });

    expect(result.current.totalNoteCount).toBe(3);

    await act(async () => {
      await result.current.writeNote(note1Path, "# Updated Note 1");
    });
    expect(await result.current.readNote(note1Path)).toBe("# Updated Note 1");

    let renamedPath = "";
    await act(async () => {
      const renamed = await result.current.renameNote(note1Path, "Architecture");
      renamedPath = renamed.newPath;
      expect(renamed.newName).toBe("Architecture.md");
      expect(renamed.title).toBe("Architecture");
    });

    const general = result.current.projects.find((p) => p.name === "General");
    expect(general?.notes.map((n) => n.name)).toContain("Architecture.md");
    expect(general?.notes.map((n) => n.name)).not.toContain("Untitled.md");

    await act(async () => {
      await result.current.deleteNote(note2Path);
    });

    expect(result.current.totalNoteCount).toBe(2);
    expect(await driver.exists(note2Path)).toBe(false);
    expect(await driver.exists(renamedPath)).toBe(true);

    // Creating a note in a newly created profile with no projects auto-creates a starter project
    await act(async () => {
      await result.current.createProfile({ name: "Scratch", emoji: "📝" });
      const createdInEmptyProfile = await result.current.createNote();
      expect(createdInEmptyProfile.projectName).toBe("General 2");
      expect(createdInEmptyProfile.name).toBe("Untitled.md");
    });
    expect(result.current.activeProjectName).toBe("General 2");
    expect(result.current.visibleProjects.map((p) => p.name)).toEqual(["General 2"]);
  });

  it("moveNote moves a note between projects, updates both projects' note lists, and returns MoveNoteResult", async () => {
    const driver = createMemoryVirtualFsDriver("ws-move");
    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.createProject("Archive");
      await result.current.setActiveProject("General");
    });

    let movedResult: Awaited<ReturnType<typeof result.current.moveNote>> | null = null;
    await act(async () => {
      movedResult = await result.current.moveNote(
        "/CapyEditHome/General/Welcome.md",
        "Archive",
      );
    });

    expect(movedResult).toEqual({
      oldPath: "/CapyEditHome/General/Welcome.md",
      newPath: "/CapyEditHome/Archive/Welcome.md",
      newName: "Welcome.md",
      sourceProject: "General",
      targetProject: "Archive",
    });

    const general = result.current.projects.find((p) => p.name === "General");
    const archive = result.current.projects.find((p) => p.name === "Archive");
    expect(general?.notes).toEqual([]);
    expect(archive?.notes.map((n) => n.name)).toEqual(["Welcome.md"]);
    expect(archive?.notes[0].path).toBe("/CapyEditHome/Archive/Welcome.md");
    expect(archive?.notes[0].projectName).toBe("Archive");
  });

  it("reloads workspace when customHomeFolder changes and cancels pending tint timers cleanly without writing stale metadata to new folder", async () => {
    const driver = createMemoryVirtualFsDriver("ws-switch-home");
    await driver.mkdir("/CustomHome", { recursive: true });
    await driver.mkdir("/CustomHome/Research", { recursive: true });
    await driver.writeTextFile("/CustomHome/Research/Paper.md", "# Research Paper");

    const { result, rerender } = renderHook(
      ({ customHomeFolder }: { customHomeFolder: string | null }) =>
        useWorkspace({ customHomeFolder, driver }),
      { initialProps: { customHomeFolder: null as string | null } },
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.homePath).toBe("/CapyEditHome");

    // Schedule a debounced tint update in /CapyEditHome right before switching home folder
    const roseTint = DIA_MOOD_PRESETS.find((p) => p.id === "rose")!.tint;
    act(() => {
      result.current.updateActiveProfileTint(roseTint);
    });

    rerender({ customHomeFolder: "/CustomHome" });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.homePath).toBe("/CustomHome");
    });

    expect(result.current.projects.map((p) => p.name)).toEqual(["Research"]);
    expect(result.current.projects[0].notes.map((n) => n.name)).toEqual(["Paper.md"]);

    // Wait longer than the 250ms debounce to verify /CustomHome did NOT receive /CapyEditHome's rose tint
    await new Promise((resolve) => setTimeout(resolve, 320));
    const customMeta = JSON.parse(
      await driver.readTextFile("/CustomHome/.capyedit.json"),
    ) as WorkspaceMetadata;
    expect(customMeta.profiles[0].tint).not.toEqual(roseTint);

    // /CapyEditHome should have flushed its rose tint cleanly before switching
    const defaultMeta = JSON.parse(
      await driver.readTextFile("/CapyEditHome/.capyedit.json"),
    ) as WorkspaceMetadata;
    expect(defaultMeta.profiles[0].tint).toEqual(roseTint);
  });

  it("ignores stale load results when customHomeFolder changes rapidly and cleans up timers on unmount", async () => {
    vi.useFakeTimers();
    const baseDriver = createMemoryVirtualFsDriver("ws-race");
    let resolveSlowReadDir: (() => void) | null = null;
    let slowedOnce = false;

    const racyDriver: FsDriver = {
      ...baseDriver,
      async readDir(path) {
        if (path === "/SlowHome" && !slowedOnce) {
          slowedOnce = true;
          await new Promise<void>((resolve) => {
            resolveSlowReadDir = resolve;
          });
        }
        return baseDriver.readDir(path);
      },
    };

    await baseDriver.mkdir("/SlowHome/OldProj", { recursive: true });
    await baseDriver.mkdir("/FastHome/NewProj", { recursive: true });

    const { result, rerender, unmount } = renderHook(
      ({ customHomeFolder }: { customHomeFolder: string | null }) =>
        useWorkspace({ customHomeFolder, driver: racyDriver }),
      { initialProps: { customHomeFolder: "/SlowHome" as string | null } },
    );

    // Let async mkdir/exists finish up to readDir
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    // Switch rapidly to /FastHome before /SlowHome finishes
    rerender({ customHomeFolder: "/FastHome" });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.homePath).toBe("/FastHome");
    expect(result.current.projects.map((p) => p.name)).toEqual(["NewProj"]);
    expect(result.current.loading).toBe(false);

    // Window focus should trigger a refresh immediately rather than being blocked by the stale /SlowHome load
    await baseDriver.mkdir("/FastHome/ExternalProj", { recursive: true });
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.projects.map((p) => p.name)).toEqual(["ExternalProj", "NewProj"]);

    // Now resolve the stale /SlowHome load — it must NOT clobber /FastHome
    await act(async () => {
      resolveSlowReadDir?.();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.homePath).toBe("/FastHome");
    expect(result.current.projects.map((p) => p.name)).toEqual(["ExternalProj", "NewProj"]);
    expect(result.current.loading).toBe(false);

    // Schedule tint update and unmount before debounce expires; advancing timers should stay clean
    act(() => {
      result.current.updateActiveProfileTint({ hue: 120, saturation: 70, intensity: 45 });
    });
    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
  });

  it("refreshes workspace silently on window focus without clobbering active profile or project selection", async () => {
    const driver = createMemoryVirtualFsDriver("ws-focus");
    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Create second profile with two projects and select the second project
    let studyId = "";
    await act(async () => {
      const created = await result.current.createProfile({ name: "Study", emoji: "📚" });
      studyId = created.id;
      await result.current.createProject("Physics");
      await result.current.createProject("Biology");
      await result.current.setActiveProject("Biology");
    });

    expect(result.current.activeProfileId).toBe(studyId);
    expect(result.current.activeProjectName).toBe("Biology");

    // Simulate external folder & note added in Finder
    await driver.mkdir("/CapyEditHome/ExternalInbox", { recursive: true });
    await driver.writeTextFile("/CapyEditHome/ExternalInbox/Idea.md", "# Idea");

    act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    // Silent refresh should not flip loading back to true and should discover ExternalInbox
    expect(result.current.loading).toBe(false);

    await waitFor(() => {
      expect(result.current.projects.map((p) => p.name)).toContain("ExternalInbox");
    });

    expect(result.current.activeProfileId).toBe(studyId);
    expect(result.current.activeProjectName).toBe("Biology");
    const inbox = result.current.projects.find((p) => p.name === "ExternalInbox");
    expect(inbox?.notes.map((n) => n.name)).toEqual(["Idea.md"]);
  });

  it("does not clobber concurrent createProfile or updateActiveProfileTint when an in-flight focus refresh resolves", async () => {
    vi.useFakeTimers();
    const baseDriver = createMemoryVirtualFsDriver("ws-focus-clobber");
    let pauseNextProjectReadDir = false;
    let focusReadDirPaused = false;
    let resolveFocusReadDir: (() => void) | null = null;

    const racyDriver: FsDriver = {
      ...baseDriver,
      async readDir(path) {
        // Pause after `.capyedit.json` has already been read during loadWorkspace
        if (pauseNextProjectReadDir && path === "/CapyEditHome/General") {
          pauseNextProjectReadDir = false;
          focusReadDirPaused = true;
          await new Promise<void>((resolve) => {
            resolveFocusReadDir = resolve;
          });
        }
        return baseDriver.readDir(path);
      },
    };

    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver: racyDriver }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.profiles).toHaveLength(1);

    // Trigger silent focus refresh and pause it while scanning General after stale metadata was read
    pauseNextProjectReadDir = true;
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(focusReadDirPaused).toBe(true);

    // Concurrently create a profile and update its tint while the focus refresh is in flight
    const customTint = { hue: 312, saturation: 82, intensity: 64 };
    await act(async () => {
      await result.current.createProfile({ name: "Focus Safe", emoji: "🛡️" });
      result.current.updateActiveProfileTint(customTint);
    });

    expect(result.current.profiles).toHaveLength(2);
    expect(result.current.activeProfile?.name).toBe("Focus Safe");
    expect(result.current.activeProfile?.tint).toEqual(customTint);

    // Resolving the stale in-flight focus refresh must NOT overwrite the newly created profile or tint
    await act(async () => {
      resolveFocusReadDir?.();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.profiles).toHaveLength(2);
    expect(result.current.activeProfile?.name).toBe("Focus Safe");
    expect(result.current.activeProfile?.tint).toEqual(customTint);

    // Flush debounced tint save and confirm disk state stays intact too
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    const saved = JSON.parse(
      await baseDriver.readTextFile("/CapyEditHome/.capyedit.json"),
    ) as WorkspaceMetadata;
    expect(saved.profiles).toHaveLength(2);
    expect(saved.profiles.find((p) => p.name === "Focus Safe")?.tint).toEqual(customTint);
  });

  it("clears loading state when a non-silent refreshWorkspace is invalidated by a concurrent metadata mutation", async () => {
    const baseDriver = createMemoryVirtualFsDriver("ws-loading-leak");
    let pauseNextReadDir = false;
    let readDirPaused = false;
    let resolvePausedReadDir: (() => void) | null = null;

    const racyDriver: FsDriver = {
      ...baseDriver,
      async readDir(path) {
        if (pauseNextReadDir && path === "/CapyEditHome/General") {
          pauseNextReadDir = false;
          readDirPaused = true;
          await new Promise<void>((resolve) => {
            resolvePausedReadDir = resolve;
          });
        }
        return baseDriver.readDir(path);
      },
    };

    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver: racyDriver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    pauseNextReadDir = true;
    let refreshPromise: Promise<void> | null = null;
    act(() => {
      refreshPromise = result.current.refreshWorkspace({ silent: false });
    });

    await waitFor(() => {
      expect(readDirPaused).toBe(true);
    });
    expect(result.current.loading).toBe(true);

    // Invalidate the in-flight non-silent load via a metadata mutation
    await act(async () => {
      await result.current.createProfile({ name: "Concurrent", emoji: "⚡" });
    });

    // Finish the superseded refresh and verify loading does not leak as true
    await act(async () => {
      resolvePausedReadDir?.();
      await refreshPromise;
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.profiles).toHaveLength(2);
    expect(result.current.activeProfile?.name).toBe("Concurrent");
  });

  it("clears loading state when a non-silent refreshWorkspace is invalidated while flushPendingMetadataSave awaits writeTextFile", async () => {
    const baseDriver = createMemoryVirtualFsDriver("ws-flush-loading-leak");
    let pauseNextMetadataWrite = false;
    let writePaused = false;
    let resolvePausedWrite: (() => void) | null = null;

    const racyDriver: FsDriver = {
      ...baseDriver,
      async writeTextFile(path, content) {
        if (pauseNextMetadataWrite && path === "/CapyEditHome/.capyedit.json") {
          pauseNextMetadataWrite = false;
          writePaused = true;
          await new Promise<void>((resolve) => {
            resolvePausedWrite = resolve;
          });
        }
        return baseDriver.writeTextFile(path, content);
      },
    };

    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver: racyDriver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Queue a debounced tint mutation so refreshWorkspace must flush `.capyedit.json` before loading
    pauseNextMetadataWrite = true;
    act(() => {
      result.current.updateActiveProfileTint({ hue: 120, saturation: 70, intensity: 60 });
    });

    let refreshPromise: Promise<void> | null = null;
    act(() => {
      refreshPromise = result.current.refreshWorkspace({ silent: false });
    });

    await waitFor(() => {
      expect(writePaused).toBe(true);
    });
    expect(result.current.loading).toBe(true);

    // Invalidate the in-flight non-silent load while flushPendingMetadataSave is still awaiting writeTextFile
    const invalidatedTint = { hue: 240, saturation: 80, intensity: 50 };
    act(() => {
      result.current.updateActiveProfileTint(invalidatedTint);
    });

    // Resolve the paused flush write and await the superseded refresh
    await act(async () => {
      resolvePausedWrite?.();
      await refreshPromise;
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.activeProfile?.tint).toEqual(invalidatedTint);
  });

  it("surfaces initialization errors cleanly when workspace folder fails to load", async () => {
    const baseDriver = createMemoryVirtualFsDriver("ws-error");
    const failingDriver: FsDriver = {
      ...baseDriver,
      async readDir() {
        throw new Error("Permission denied");
      },
    };

    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: "/LockedFolder", driver: failingDriver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe("Permission denied");
    expect(result.current.projects).toEqual([]);
  });

  it("ignores silent focus refresh and silent refreshWorkspace while a customHomeFolder switch is awaiting readDir", async () => {
    const baseDriver = createMemoryVirtualFsDriver("ws-focus-switch-race");
    await baseDriver.mkdir("/CustomHome/NextProject", { recursive: true });
    await baseDriver.writeTextFile("/CustomHome/NextProject/Note.md", "# Next");

    const pendingCustomReadDirs: Array<() => void> = [];
    const racyDriver: FsDriver = {
      ...baseDriver,
      async readDir(path) {
        if (path === "/CustomHome") {
          await new Promise<void>((resolve) => {
            pendingCustomReadDirs.push(resolve);
          });
        }
        return baseDriver.readDir(path);
      },
    };

    const { result, rerender } = renderHook(
      ({ customHomeFolder }: { customHomeFolder: string | null }) =>
        useWorkspace({ customHomeFolder, driver: racyDriver }),
      { initialProps: { customHomeFolder: null as string | null } },
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.homePath).toBe("/CapyEditHome");
    expect(result.current.projects.map((p) => p.name)).toEqual(["General"]);

    rerender({ customHomeFolder: "/CustomHome" });

    await waitFor(() => {
      expect(pendingCustomReadDirs).toHaveLength(1);
    });
    expect(result.current.loading).toBe(true);

    // Simulate window regaining focus (e.g. closing native folder picker) and a silent refresh
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      void result.current.refreshWorkspace({ silent: true });
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    // Neither focus nor silent refresh should cancel the non-silent switch or drop loading early
    expect(pendingCustomReadDirs).toHaveLength(1);
    expect(result.current.loading).toBe(true);

    await act(async () => {
      pendingCustomReadDirs[0]?.();
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.homePath).toBe("/CustomHome");
    expect(result.current.projects.map((p) => p.name)).toEqual(["NextProject"]);
    expect(result.current.projects[0].notes.map((n) => n.name)).toEqual(["Note.md"]);
  });

  it("clears stale projects and surfaces error if customHomeFolder switch fails after a concurrent focus event", async () => {
    const baseDriver = createMemoryVirtualFsDriver("ws-focus-switch-error");
    const pendingBrokenReadDirs: Array<(err: Error) => void> = [];

    const racyDriver: FsDriver = {
      ...baseDriver,
      async readDir(path) {
        if (path === "/BrokenHome") {
          await new Promise<void>((_, reject) => {
            pendingBrokenReadDirs.push(reject);
          });
        }
        return baseDriver.readDir(path);
      },
    };

    const { result, rerender } = renderHook(
      ({ customHomeFolder }: { customHomeFolder: string | null }) =>
        useWorkspace({ customHomeFolder, driver: racyDriver }),
      { initialProps: { customHomeFolder: null as string | null } },
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.projects.map((p) => p.name)).toEqual(["General"]);

    rerender({ customHomeFolder: "/BrokenHome" });

    await waitFor(() => {
      expect(pendingBrokenReadDirs).toHaveLength(1);
    });
    expect(result.current.loading).toBe(true);

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    expect(pendingBrokenReadDirs).toHaveLength(1);
    expect(result.current.loading).toBe(true);

    await act(async () => {
      pendingBrokenReadDirs[0]?.(new Error("Permission denied"));
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe("Permission denied");
    expect(result.current.homePath).toBe("/BrokenHome");
    expect(result.current.projects).toEqual([]);
  });

  it("coalesces concurrent createNote() calls on an empty profile into one starter project and distinct notes", async () => {
    const baseDriver = createMemoryVirtualFsDriver("ws-concurrent-empty-profile-create");
    let holdStarterMkdir = false;
    let starterMkdirPaused = false;
    let releaseStarterMkdir!: () => void;
    const mkdirPaths: string[] = [];

    const racyDriver: FsDriver = {
      ...baseDriver,
      async mkdir(path, opts) {
        mkdirPaths.push(path);
        await baseDriver.mkdir(path, opts);
        if (holdStarterMkdir && path.startsWith("/CapyEditHome/General")) {
          holdStarterMkdir = false;
          starterMkdirPaused = true;
          await new Promise<void>((resolve) => {
            releaseStarterMkdir = resolve;
          });
        }
      },
    };

    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver: racyDriver }),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Create an empty second profile with 0 projects
    await act(async () => {
      await result.current.createProfile({ name: "Empty", emoji: "🚀" });
    });

    expect(result.current.activeProfile?.name).toBe("Empty");
    expect(result.current.visibleProjects).toEqual([]);

    mkdirPaths.length = 0;
    holdStarterMkdir = true;
    let notePromise1!: ReturnType<typeof result.current.createNote>;
    let notePromise2!: ReturnType<typeof result.current.createNote>;

    act(() => {
      notePromise1 = result.current.createNote();
    });

    await waitFor(() => {
      expect(starterMkdirPaused).toBe(true);
    });

    // Second concurrent createNote arrives while first starter project creation is still in flight
    act(() => {
      notePromise2 = result.current.createNote();
    });
    // Yield a couple microtasks so uncoalesced second createNote would run readDir/mkdir
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    let createdNotes: Array<{ path: string; name: string; projectName: string }> = [];
    await act(async () => {
      releaseStarterMkdir();
      createdNotes = await Promise.all([notePromise1, notePromise2]);
    });

    expect(mkdirPaths).toEqual(["/CapyEditHome/General 2"]);
    expect(result.current.visibleProjects).toHaveLength(1);
    expect(createdNotes[0].projectName).toBe("General 2");
    expect(createdNotes[1].projectName).toBe("General 2");
    expect(createdNotes[0].name).not.toBe(createdNotes[1].name);
    expect(result.current.visibleProjects[0].notes.map((n) => n.name).sort()).toEqual([
      "Untitled 2.md",
      "Untitled.md",
    ]);
  });

  it("keeps notes sorted alphabetically by name when notes are created and renamed", async () => {
    const driver = createMemoryVirtualFsDriver("test-workspace-alpha-sort");
    await driver.mkdir("/CapyEditHome/General", { recursive: true });
    await driver.writeTextFile("/CapyEditHome/General/Beta.md", "beta");

    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    let firstNotePath = "";
    let secondNotePath = "";
    await act(async () => {
      const n1 = await result.current.createNote("General");
      const n2 = await result.current.createNote("General");
      firstNotePath = n1.path;
      secondNotePath = n2.path;
    });

    await act(async () => {
      await result.current.renameNote(firstNotePath, "Gamma");
      await result.current.renameNote(secondNotePath, "Alpha");
    });

    expect(result.current.visibleProjects[0].notes.map((n) => n.name)).toEqual([
      "Alpha.md",
      "Beta.md",
      "Gamma.md",
    ]);
  });

  it("moves deleted notes to Trash, restores them into original or recreated projects, permanently deletes, and empties Trash", async () => {
    const driver = createMemoryVirtualFsDriver("test-workspace-trash-hook");
    const { result } = renderHook(() =>
      useWorkspace({ customHomeFolder: null, driver }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    let notePath = "";
    await act(async () => {
      await result.current.createProject("Ideas");
      const created = await result.current.createNote("Ideas", {
        baseName: "Brainstorm",
        content: "# Great Idea",
      });
      notePath = created.path;
    });

    // Delete moves note to Trash folder instead of unlinking permanently
    await act(async () => {
      await result.current.deleteNote(notePath);
    });

    expect(await driver.exists(notePath)).toBe(false);
    expect(result.current.trashedNotes).toHaveLength(1);
    const trashed = result.current.trashedNotes[0];
    expect(trashed.path).toBe("/CapyEditHome/Trash/Brainstorm.md");
    expect(trashed.originalProjectName).toBe("Ideas");
    expect(await driver.exists(trashed.path)).toBe(true);

    // Delete original Ideas project, then restore Brainstorm -> recreates Ideas cleanly
    await act(async () => {
      await result.current.deleteProject("Ideas");
    });
    expect(result.current.projects.map((p) => p.name)).not.toContain("Ideas");

    await act(async () => {
      const restored = await result.current.restoreNote(trashed.path);
      expect(restored.createdProject).toBe(true);
    });

    expect(result.current.trashedNotes).toHaveLength(0);
    const ideas = result.current.visibleProjects.find((p) => p.name === "Ideas");
    expect(ideas?.notes.map((n) => n.name)).toContain("Brainstorm.md");
    expect(await driver.exists("/CapyEditHome/Ideas/Brainstorm.md")).toBe(true);

    // Trash two notes, permanently delete one, empty the other
    let n1Path = "";
    let n2Path = "";
    await act(async () => {
      n1Path = "/CapyEditHome/Ideas/Brainstorm.md";
      const second = await result.current.createNote("Ideas", { baseName: "Second" });
      n2Path = second.path;
      await result.current.deleteNote(n1Path);
      await result.current.deleteNote(n2Path);
    });
    expect(result.current.trashedNotes).toHaveLength(2);

    const firstTrashPath = result.current.trashedNotes[0].path;
    await act(async () => {
      await result.current.permanentlyDeleteNote(firstTrashPath);
    });
    expect(await driver.exists(firstTrashPath)).toBe(false);
    expect(result.current.trashedNotes).toHaveLength(1);

    const remainingTrashPath = result.current.trashedNotes[0].path;
    await act(async () => {
      await result.current.emptyTrash();
    });
    expect(result.current.trashedNotes).toHaveLength(0);
    expect(await driver.exists(remainingTrashPath)).toBe(false);
  });
});
