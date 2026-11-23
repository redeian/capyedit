import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  TRASH_FOLDER_NAME,
  sanitizeEntryName,
  generateUniqueFileName,
  isPathInsideDir,
  extractReferencedAssets,
  joinPath,
  dirName,
  resolveDefaultHomeFolder,
  loadWorkspace,
  saveWorkspaceMetadata,
  createProjectFolder,
  renameProjectFolder,
  deleteProjectFolder,
  createNoteInProject,
  renameNoteFile,
  deleteNoteFile,
  trashNoteFile,
  restoreTrashedNote,
  permanentlyDeleteTrashedNote,
  emptyTrashFolder,
  moveNoteToProject,
  readNoteContent,
  writeNoteContent,
  createMemoryVirtualFsDriver,
} from "./workspaceFs";

describe("workspaceFs", () => {
  const HOME = "/CapyEditHome";

  beforeEach(() => {
    localStorage.clear();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.restoreAllMocks();
  });

  describe("pure path and name utilities", () => {
    it("sanitizeEntryName strips slashes, colons, leading dots, '..', collapses spaces, and falls back on empty", () => {
      expect(sanitizeEntryName("  My   Project  ")).toBe("My Project");
      expect(sanitizeEntryName("foo/bar\\baz:qux")).toBe("foobarbazqux");
      expect(sanitizeEntryName("Work / Notes: 2026")).toBe("Work Notes 2026");
      expect(sanitizeEntryName("...hidden.md")).toBe("hidden.md");
      expect(sanitizeEntryName("../secret/..")).toBe("secret");
      expect(sanitizeEntryName("..\u0000\u001f..")).toBe("Untitled");
      expect(sanitizeEntryName("   ")).toBe("Untitled");
      expect(sanitizeEntryName("///:::\\\\", "Project")).toBe("Project");
    });

    it("generateUniqueFileName creates space-style and paren-style unique names without collisions", () => {
      expect(generateUniqueFileName([], "Untitled")).toBe("Untitled.md");
      expect(generateUniqueFileName(["Untitled.md"], "Untitled")).toBe("Untitled 2.md");
      expect(generateUniqueFileName(["Untitled.md", "Untitled 2.md"], "Untitled")).toBe(
        "Untitled 3.md",
      );
      expect(generateUniqueFileName(["Untitled.md", "Untitled 3.md"], "Untitled")).toBe(
        "Untitled 2.md",
      );

      expect(generateUniqueFileName([], "note.md", "paren")).toBe("note.md");
      expect(generateUniqueFileName(["note.md"], "note.md", "paren")).toBe("note (2).md");
      expect(generateUniqueFileName(["Note.md", "note (2).md"], "note", "paren")).toBe(
        "note (3).md",
      );
      expect(generateUniqueFileName(["readme.txt"], "readme.txt", "paren")).toBe("readme (2).txt");
    });

    it("isPathInsideDir matches nested paths and rejects sibling prefixes and traversal", () => {
      expect(isPathInsideDir("/Users/me/CapyEditHome/General/a.md", "/Users/me/CapyEditHome")).toBe(
        true,
      );
      expect(isPathInsideDir("/Users/me/CapyEditHome/General/a.md", "/Users/me/CapyEditHome/")).toBe(
        true,
      );
      expect(isPathInsideDir("/Users/me/CapyEditHome2/a.md", "/Users/me/CapyEditHome")).toBe(
        false,
      );
      expect(
        isPathInsideDir("/Users/me/CapyEditHome/../Secret/a.md", "/Users/me/CapyEditHome"),
      ).toBe(false);
      expect(isPathInsideDir("/Users/me/CapyEditHome", "/Users/me/CapyEditHome")).toBe(false);
      expect(isPathInsideDir("C:\\Users\\me\\CapyEditHome\\Work\\n.md", "C:\\Users\\me\\CapyEditHome")).toBe(
        true,
      );
    });

    it("joinPath normalizes separators cleanly", () => {
      expect(joinPath("/Users/me", "CapyEditHome/", "/General", "Welcome.md")).toBe(
        "/Users/me/CapyEditHome/General/Welcome.md",
      );
      expect(joinPath("C:\\Users\\me\\", "CapyEditHome")).toBe("C:/Users/me/CapyEditHome");
      expect(joinPath("C:\\")).toBe("C:/");
    });

    it("dirName handles POSIX roots and Windows drive roots cleanly", () => {
      expect(dirName("/")).toBe("/");
      expect(dirName("/Users")).toBe("/");
      expect(dirName("/Users/me/CapyEditHome")).toBe("/Users/me");
      expect(dirName("C:/")).toBe("C:/");
      expect(dirName("C:\\")).toBe("C:/");
      expect(dirName("C:/CapyEditHome")).toBe("C:/");
      expect(dirName("C:\\Users\\CapyEditHome")).toBe("C:/Users");
    });

    it("extractReferencedAssets extracts assets/ and ./assets/ references without duplicates", () => {
      const md = [
        "# Architecture",
        "![Diagram](assets/foo.png)",
        "![Chart](./assets/bar.jpg)",
        "![Again](assets/foo.png)",
        '<img src="./assets/bar.jpg" width="320" />',
        '<img src="assets/inline.webp" />',
        "![External](https://example.com/pic.png)",
        "![Escape](assets/../secret.txt)",
      ].join("\n");

      expect(extractReferencedAssets(md)).toEqual([
        "assets/foo.png",
        "assets/bar.jpg",
        "assets/inline.webp",
      ]);
    });
  });

  describe("loadWorkspace bootstrap and reconciliation", () => {
    it("bootstraps General/Welcome.md and .capyedit.json with Personal profile on empty home", async () => {
      const driver = createMemoryVirtualFsDriver("test-bootstrap");
      const snapshot = await loadWorkspace(HOME, driver);

      expect(snapshot.homePath).toBe(HOME);
      expect(snapshot.metadata.version).toBe(1);
      expect(snapshot.metadata.profiles).toHaveLength(1);
      expect(snapshot.metadata.profiles[0].name).toBe("Personal");
      expect(snapshot.metadata.profiles[0].projectNames).toEqual(["General"]);
      expect(snapshot.metadata.activeProfileId).toBe(snapshot.metadata.profiles[0].id);
      expect(snapshot.metadata.activeProjectName).toBe("General");

      expect(snapshot.projects).toHaveLength(1);
      expect(snapshot.projects[0].name).toBe("General");
      expect(snapshot.projects[0].notes).toHaveLength(1);
      expect(snapshot.projects[0].notes[0].name).toBe("Welcome.md");
      expect(snapshot.projects[0].notes[0].title).toBe("Welcome");

      expect(await driver.exists(`${HOME}/.capyedit.json`)).toBe(true);
      const welcome = await readNoteContent(`${HOME}/General/Welcome.md`, driver);
      expect(welcome.length).toBeGreaterThan(20);
    });

    it("auto-discovers external folders, ignores hidden/assets entries, and prunes deleted folders", async () => {
      const driver = createMemoryVirtualFsDriver("test-reconcile");
      await loadWorkspace(HOME, driver);

      // Externally add Research/paper.md, hidden dirs/files, and assets/
      await driver.mkdir(`${HOME}/Research`, { recursive: true });
      await driver.writeTextFile(`${HOME}/Research/paper.md`, "# Paper");
      await driver.writeTextFile(`${HOME}/Research/.DS_Store`, "junk");
      await driver.mkdir(`${HOME}/Research/assets`, { recursive: true });
      await driver.writeTextFile(`${HOME}/Research/assets/fig.png`, "png");
      await driver.mkdir(`${HOME}/.git`, { recursive: true });

      // Add a deleted folder reference into .capyedit.json to ensure pruning
      const rawMeta = JSON.parse(await driver.readTextFile(`${HOME}/.capyedit.json`));
      rawMeta.profiles[0].projectNames.push("DeletedFolder");
      rawMeta.collapsedProjects.push("DeletedFolder");
      await driver.writeTextFile(`${HOME}/.capyedit.json`, JSON.stringify(rawMeta));

      const snapshot = await loadWorkspace(HOME, driver);
      const profile = snapshot.metadata.profiles[0];

      expect(profile.projectNames).toContain("General");
      expect(profile.projectNames).toContain("Research");
      expect(profile.projectNames).not.toContain("DeletedFolder");
      expect(profile.projectNames).not.toContain(".git");
      expect(snapshot.metadata.collapsedProjects).not.toContain("DeletedFolder");

      const research = snapshot.projects.find((p) => p.name === "Research");
      expect(research).toBeDefined();
      expect(research?.notes.map((n) => n.name)).toEqual(["paper.md"]);
    });

    it("tolerates malformed .capyedit.json without crashing", async () => {
      const driver = createMemoryVirtualFsDriver("test-malformed");
      await driver.mkdir(`${HOME}/Notes`, { recursive: true });
      await driver.writeTextFile(`${HOME}/Notes/idea.md`, "hello");
      await driver.writeTextFile(`${HOME}/.capyedit.json`, "{ broken json");

      const snapshot = await loadWorkspace(HOME, driver);
      expect(snapshot.metadata.profiles).toHaveLength(1);
      expect(snapshot.metadata.profiles[0].projectNames).toEqual(["Notes"]);
      expect(snapshot.projects.map((p) => p.name)).toEqual(["Notes"]);
    });

    it("lists only .md/.markdown/.txt notes sorted naturally by name", async () => {
      const driver = createMemoryVirtualFsDriver("test-note-sort");
      await driver.mkdir(`${HOME}/Docs`, { recursive: true });
      await driver.writeTextFile(`${HOME}/Docs/zeta.markdown`, "z");
      await driver.writeTextFile(`${HOME}/Docs/Note 10.md`, "n10");
      await driver.writeTextFile(`${HOME}/Docs/alpha.txt`, "a");
      await driver.writeTextFile(`${HOME}/Docs/Note 2.md`, "n2");
      await driver.writeTextFile(`${HOME}/Docs/image.png`, "png");

      const baseStat = driver.stat.bind(driver);
      const spyDriver = {
        ...driver,
        stat: async (path: string) => {
          if (path.endsWith("alpha.txt")) {
            return { isFile: true, isDirectory: false, mtimeMs: 1000 };
          }
          if (path.endsWith("zeta.markdown")) {
            return { isFile: true, isDirectory: false, mtimeMs: 2000 };
          }
          return baseStat(path);
        },
      };

      const snapshot = await loadWorkspace(HOME, spyDriver);
      const docs = snapshot.projects.find((p) => p.name === "Docs");
      expect(docs?.notes.map((n) => n.name)).toEqual([
        "alpha.txt",
        "Note 2.md",
        "Note 10.md",
        "zeta.markdown",
      ]);
      expect(docs?.notes.map((n) => n.title)).toEqual(["alpha", "Note 2", "Note 10", "zeta"]);
    });

    it("reconciles activeProjectName to belong to the active profile", async () => {
      const driver = createMemoryVirtualFsDriver("test-profile-active-proj");
      await driver.mkdir(`${HOME}/General`, { recursive: true });
      await driver.mkdir(`${HOME}/Work`, { recursive: true });
      await saveWorkspaceMetadata(
        HOME,
        {
          version: 1,
          activeProfileId: "personal",
          activeProjectName: "Work",
          collapsedProjects: [],
          profiles: [
            {
              id: "personal",
              name: "Personal",
              emoji: "🌿",
              tint: { hue: 212, saturation: 82, intensity: 48 },
              projectNames: ["General"],
            },
            {
              id: "work",
              name: "Work",
              emoji: "💼",
              tint: { hue: 22, saturation: 84, intensity: 50 },
              projectNames: ["Work"],
            },
          ],
        },
        driver,
      );

      const snapshot = await loadWorkspace(HOME, driver);
      expect(snapshot.metadata.activeProfileId).toBe("personal");
      expect(snapshot.metadata.activeProjectName).toBe("General");
    });
  });

  describe("project and note CRUD operations", () => {
    it("creates, renames, and deletes project folders and notes safely", async () => {
      const driver = createMemoryVirtualFsDriver("test-crud");
      await loadWorkspace(HOME, driver);

      const work = await createProjectFolder(HOME, "Work", driver);
      expect(work.name).toBe("Work");
      expect(work.path).toBe(`${HOME}/Work`);
      expect(await driver.exists(`${HOME}/Work`)).toBe(true);

      const renamedProj = await renameProjectFolder(HOME, "Work", "Work / 2026", driver);
      expect(renamedProj.newName).toBe("Work 2026");
      expect(await driver.exists(`${HOME}/Work 2026`)).toBe(true);
      expect(await driver.exists(`${HOME}/Work`)).toBe(false);

      const note1 = await createNoteInProject(HOME, "Work 2026", undefined, driver);
      const note2 = await createNoteInProject(HOME, "Work 2026", undefined, driver);
      expect(note1.name).toBe("Untitled.md");
      expect(note2.name).toBe("Untitled 2.md");

      await writeNoteContent(note1.path, "# Updated", driver);
      expect(await readNoteContent(note1.path, driver)).toBe("# Updated");

      const renamedNote = await renameNoteFile(HOME, note1.path, "Roadmap", driver);
      expect(renamedNote.newName).toBe("Roadmap.md");
      expect(renamedNote.newPath).toBe(`${HOME}/Work 2026/Roadmap.md`);
      expect(await readNoteContent(renamedNote.newPath, driver)).toBe("# Updated");
      expect(await driver.exists(note1.path)).toBe(false);

      await deleteNoteFile(HOME, note2.path, driver);
      expect(await driver.exists(note2.path)).toBe(false);

      await deleteProjectFolder(HOME, "Work 2026", driver);
      expect(await driver.exists(`${HOME}/Work 2026`)).toBe(false);
    });

    it("rejects unsafe project deletion or outside-home note operations", async () => {
      const driver = createMemoryVirtualFsDriver("test-guards");
      await loadWorkspace(HOME, driver);

      await expect(deleteProjectFolder(HOME, "..", driver)).rejects.toThrow();
      await expect(deleteProjectFolder(HOME, "", driver)).rejects.toThrow();
      await expect(deleteNoteFile(HOME, "/Outside/secret.md", driver)).rejects.toThrow();
      await expect(renameNoteFile(HOME, "/Outside/secret.md", "x", driver)).rejects.toThrow();
    });

    it("enforces renameNoteFile metadata/non-file/direct-parent guards and falls back extension-only names to existing stem", async () => {
      const driver = createMemoryVirtualFsDriver("test-rename-guards");
      await loadWorkspace(HOME, driver);
      await driver.mkdir(`${HOME}/General/nested`, { recursive: true });
      await driver.writeTextFile(`${HOME}/General/Roadmap.md`, "# Roadmap");
      await driver.writeTextFile(`${HOME}/General/nested/deep.md`, "# Deep");
      await driver.writeTextFile(`${HOME}/root.md`, "# Root");

      await expect(renameNoteFile(HOME, `${HOME}/.capyedit.json`, "bad", driver)).rejects.toThrow(
        /metadata/i,
      );
      await expect(renameNoteFile(HOME, `${HOME}/General`, "bad", driver)).rejects.toThrow(
        /non-file/i,
      );
      await expect(renameNoteFile(HOME, `${HOME}/General/nested/deep.md`, "bad", driver)).rejects.toThrow(
        /project folder/i,
      );
      await expect(renameNoteFile(HOME, `${HOME}/root.md`, "bad", driver)).rejects.toThrow(
        /project folder/i,
      );

      // Extension-only inputs should fall back to stripMdExtension(oldName), not "Untitled.md"
      const extOnly = await renameNoteFile(HOME, `${HOME}/General/Roadmap.md`, ".md", driver);
      expect(extOnly.newName).toBe("Roadmap.md");
      expect(extOnly.title).toBe("Roadmap");

      const strippedExtOnly = await renameNoteFile(
        HOME,
        `${HOME}/General/Roadmap.md`,
        "///:::.md",
        driver,
      );
      expect(strippedExtOnly.newName).toBe("Roadmap.md");
      expect(await driver.exists(`${HOME}/General/Roadmap.md`)).toBe(true);
      expect(await driver.exists(`${HOME}/General/Untitled.md`)).toBe(false);
    });
  });

  describe("moveNoteToProject", () => {
    it("moves notes cleanly without suffix when target project has no filename collision", async () => {
      const driver = createMemoryVirtualFsDriver("test-move-nocollision");
      await loadWorkspace(HOME, driver);
      await createProjectFolder(HOME, "Work", driver);
      await driver.writeTextFile(`${HOME}/General/Plan.md`, "# Clean Plan");

      const moved = await moveNoteToProject(HOME, `${HOME}/General/Plan.md`, "Work", driver);
      expect(moved).toEqual({
        oldPath: `${HOME}/General/Plan.md`,
        newPath: `${HOME}/Work/Plan.md`,
        newName: "Plan.md",
        sourceProject: "General",
        targetProject: "Work",
      });
      expect(await driver.exists(`${HOME}/General/Plan.md`)).toBe(false);
      expect(await readNoteContent(`${HOME}/Work/Plan.md`, driver)).toBe("# Clean Plan");
    });

    it("moves notes across projects, resolves collisions with paren suffix, and copies referenced assets", async () => {
      const driver = createMemoryVirtualFsDriver("test-move");
      await loadWorkspace(HOME, driver);
      await createProjectFolder(HOME, "Work", driver);

      // Prepare General/Plan.md with referenced asset + collision in Work/Plan.md
      await driver.mkdir(`${HOME}/General/assets`, { recursive: true });
      await driver.writeTextFile(`${HOME}/General/assets/chart.png`, "binary-png-bytes");
      await driver.writeTextFile(
        `${HOME}/General/Plan.md`,
        "# Plan\n\n![Chart](assets/chart.png)\n",
      );
      await driver.writeTextFile(`${HOME}/Work/Plan.md`, "# Existing Work Plan");

      const moved = await moveNoteToProject(HOME, `${HOME}/General/Plan.md`, "Work", driver);

      expect(moved).toEqual({
        oldPath: `${HOME}/General/Plan.md`,
        newPath: `${HOME}/Work/Plan (2).md`,
        newName: "Plan (2).md",
        sourceProject: "General",
        targetProject: "Work",
      });
      expect(await driver.exists(`${HOME}/General/Plan.md`)).toBe(false);
      expect(await readNoteContent(`${HOME}/Work/Plan (2).md`, driver)).toContain(
        "assets/chart.png",
      );
      // Asset copied to target AND preserved in source
      expect(await driver.exists(`${HOME}/Work/assets/chart.png`)).toBe(true);
      expect(await driver.readTextFile(`${HOME}/Work/assets/chart.png`)).toBe("binary-png-bytes");
      expect(await driver.exists(`${HOME}/General/assets/chart.png`)).toBe(true);
    });
  });

  describe("virtual fallback persistence and default home resolution", () => {
    it("resolves /CapyEditHome in browser mode and persists virtual FS across reloads in localStorage", async () => {
      const defaultHome = await resolveDefaultHomeFolder();
      expect(defaultHome).toBe("/CapyEditHome");

      const firstLoad = await loadWorkspace(defaultHome);
      await createProjectFolder(defaultHome, "Study");
      const created = await createNoteInProject(defaultHome, "Study", {
        baseName: "Biology",
        content: "# Cell Structure",
      });
      firstLoad.metadata.activeProjectName = "Study";
      await saveWorkspaceMetadata(defaultHome, firstLoad.metadata);

      // Simulate reload using a fresh virtual driver backed by the same default storage key
      const reloadedDriver = createMemoryVirtualFsDriver();
      const secondLoad = await loadWorkspace(defaultHome, reloadedDriver);

      expect(secondLoad.metadata.activeProjectName).toBe("Study");
      const study = secondLoad.projects.find((p) => p.name === "Study");
      expect(study?.notes.map((n) => n.name)).toContain("Biology.md");
      expect(await readNoteContent(created.path, reloadedDriver)).toBe("# Cell Structure");
    });

    it("resolves ~/CapyEditHome when __TAURI_INTERNALS__ is present", async () => {
      (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
      const resolved = await resolveDefaultHomeFolder();
      expect(resolved).toBe("/mock/home/CapyEditHome");
    });
  });

  describe("Trash and restore", () => {
    it("moves trashed notes and referenced assets into Trash, excludes Trash from projects, and restores cleanly", async () => {
      const driver = createMemoryVirtualFsDriver("test-trash-restore");
      await loadWorkspace(HOME, driver);
      await createProjectFolder(HOME, "Work", driver);

      await driver.mkdir(`${HOME}/Work/assets`, { recursive: true });
      await driver.writeTextFile(`${HOME}/Work/assets/diagram.png`, "png-data");
      await driver.writeTextFile(
        `${HOME}/Work/Spec.md`,
        "# Spec\n\n![Diagram](assets/diagram.png)\n",
      );

      // Trash Spec.md
      const trashed = await trashNoteFile(HOME, `${HOME}/Work/Spec.md`, driver);
      expect(trashed.path).toBe(`${HOME}/${TRASH_FOLDER_NAME}/Spec.md`);
      expect(trashed.originalProjectName).toBe("Work");
      expect(trashed.name).toBe("Spec.md");
      expect(await driver.exists(`${HOME}/Work/Spec.md`)).toBe(false);
      expect(await driver.exists(trashed.path)).toBe(true);
      expect(await driver.exists(`${HOME}/${TRASH_FOLDER_NAME}/assets/diagram.png`)).toBe(true);

      // Collisions in Trash get deduplicated while keeping original name
      await driver.writeTextFile(`${HOME}/Work/Spec.md`, "# Second Spec");
      const trashed2 = await trashNoteFile(HOME, `${HOME}/Work/Spec.md`, driver);
      expect(trashed2.trashName).toBe("Spec (2).md");
      expect(trashed2.name).toBe("Spec.md");

      // Persist metadata & reload: Trash is excluded from projects and trashedNotes are listed
      const snap1 = await loadWorkspace(HOME, driver);
      expect(snap1.projects.map((p) => p.name)).not.toContain(TRASH_FOLDER_NAME);
      snap1.metadata.trashedNotes = [
        {
          trashName: trashed.trashName,
          originalName: trashed.name,
          originalProjectName: trashed.originalProjectName,
          deletedAt: trashed.deletedAt,
        },
        {
          trashName: trashed2.trashName,
          originalName: trashed2.name,
          originalProjectName: trashed2.originalProjectName,
          deletedAt: trashed2.deletedAt,
        },
      ];
      await saveWorkspaceMetadata(HOME, snap1.metadata, driver);

      const snap2 = await loadWorkspace(HOME, driver);
      expect(snap2.trashedNotes).toHaveLength(2);
      expect(snap2.trashedNotes.every((n) => n.originalProjectName === "Work")).toBe(true);

      // Creating a project named Trash avoids collision cleanly
      const collidedProj = await createProjectFolder(HOME, "Trash", driver);
      expect(collidedProj.name).toBe("Trash 2");

      // Delete original Work folder, then restore Spec.md -> recreates Work and restores assets
      await deleteProjectFolder(HOME, "Work", driver);
      const restored = await restoreTrashedNote(HOME, trashed, driver);
      expect(restored.createdProject).toBe(true);
      expect(restored.note.projectName).toBe("Work");
      expect(restored.note.path).toBe(`${HOME}/Work/Spec.md`);
      expect(await driver.exists(`${HOME}/Work/Spec.md`)).toBe(true);
      expect(await driver.exists(`${HOME}/Work/assets/diagram.png`)).toBe(true);
      expect(await driver.exists(trashed.path)).toBe(false);

      // Restoring Spec (2).md with existing Work/Spec.md resolves collision cleanly
      const restored2 = await restoreTrashedNote(HOME, trashed2, driver);
      expect(restored2.createdProject).toBe(false);
      expect(restored2.note.name).toBe("Spec (2).md");

      // Permanent delete & empty trash
      await driver.writeTextFile(`${HOME}/Work/Discard.md`, "gone");
      const trashed3 = await trashNoteFile(HOME, `${HOME}/Work/Discard.md`, driver);
      await permanentlyDeleteTrashedNote(HOME, trashed3.path, driver);
      expect(await driver.exists(trashed3.path)).toBe(false);

      await driver.writeTextFile(`${HOME}/Work/Discard2.md`, "gone2");
      const trashed4 = await trashNoteFile(HOME, `${HOME}/Work/Discard2.md`, driver);
      await emptyTrashFolder(HOME, driver);
      expect(await driver.exists(trashed4.path)).toBe(false);
      expect(await driver.exists(`${HOME}/${TRASH_FOLDER_NAME}/assets`)).toBe(false);
    });
  });
});
