import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Sidebar } from "./Sidebar";
import type { RecentFile } from "../hooks/useRecentFiles";

function makeFiles(n: number): RecentFile[] {
  return Array.from({ length: n }, (_, i) => ({
    path: `/path/file-${i}.md`,
    name: `File ${i}.md`,
    openedAt: 1700000000000 + i,
  }));
}

const baseProps = {
  editor: null,
  onOpenRecent: vi.fn(),
  onRemoveRecent: vi.fn(),
  onClearRecent: vi.fn(),
};

describe("Sidebar recent files", () => {
  it("shows only the latest 5 files by default", () => {
    render(<Sidebar {...baseProps} recentFiles={makeFiles(8)} />);
    expect(screen.getByText("File 0")).toBeInTheDocument();
    expect(screen.getByText("File 4")).toBeInTheDocument();
    // The 6th file should be hidden until expanded
    expect(screen.queryByText("File 5")).not.toBeInTheDocument();
  });

  it("shows a 'Show all (N more)' toggle when there are more than 5", () => {
    render(<Sidebar {...baseProps} recentFiles={makeFiles(8)} />);
    expect(screen.getByText("Show all (3 more)")).toBeInTheDocument();
  });

  it("expands to show all files and collapses back", () => {
    render(<Sidebar {...baseProps} recentFiles={makeFiles(8)} />);
    fireEvent.click(screen.getByText("Show all (3 more)"));
    expect(screen.getByText("File 5")).toBeInTheDocument();
    expect(screen.getByText("File 7")).toBeInTheDocument();
    expect(screen.getByText("Show less")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Show less"));
    expect(screen.queryByText("File 5")).not.toBeInTheDocument();
  });

  it("does not show a toggle when there are 5 or fewer files", () => {
    render(<Sidebar {...baseProps} recentFiles={makeFiles(5)} />);
    expect(screen.queryByText(/Show all/)).not.toBeInTheDocument();
    expect(screen.queryByText("Show less")).not.toBeInTheDocument();
  });

  it("respects a custom maxVisibleRecent count", () => {
    render(<Sidebar {...baseProps} recentFiles={makeFiles(8)} maxVisibleRecent={3} />);
    expect(screen.getByText("File 0")).toBeInTheDocument();
    expect(screen.getByText("File 2")).toBeInTheDocument();
    expect(screen.queryByText("File 3")).not.toBeInTheDocument();
    expect(screen.getByText("Show all (5 more)")).toBeInTheDocument();
  });

  it("highlights the currently open file in recent files", () => {
    render(
      <Sidebar
        {...baseProps}
        recentFiles={makeFiles(3)}
        currentFilePath="/path/file-1.md"
      />,
    );
    const activeRow = screen.getByTitle("/path/file-1.md");
    expect(activeRow.className).toContain("bg-accent-soft");
  });

  it("scrolls the editor overflow container smoothly when clicking an outline heading", () => {
    const scrollContainer = document.createElement("div");
    scrollContainer.className = "flex-1 overflow-y-auto";
    scrollContainer.scrollTop = 100;
    scrollContainer.getBoundingClientRect = () =>
      ({ top: 50, left: 0, right: 500, bottom: 600, width: 500, height: 550, x: 0, y: 50, toJSON: () => ({}) });
    const scrollToSpy = vi.fn();
    scrollContainer.scrollTo = scrollToSpy;

    const editorDom = document.createElement("div");
    scrollContainer.appendChild(editorDom);
    document.body.appendChild(scrollContainer);

    const mockEditor = {
      isDestroyed: false,
      state: {
        doc: {
          descendants: (cb: (node: any, pos: number) => void) => {
            cb({ type: { name: "heading" }, attrs: { level: 1 }, textContent: "Intro" }, 10);
          },
        },
      },
      commands: {
        focus: vi.fn(),
        setTextSelection: vi.fn(),
      },
      view: {
        dom: editorDom,
        coordsAtPos: vi.fn().mockReturnValue({ top: 250, bottom: 270, left: 0, right: 0 }),
      },
      on: vi.fn(),
      off: vi.fn(),
    } as any;

    render(<Sidebar {...baseProps} recentFiles={[]} editor={mockEditor} />);
    fireEvent.click(screen.getByText("Intro"));

    expect(scrollToSpy).toHaveBeenCalledWith({ top: 276, behavior: "smooth" });
    scrollContainer.remove();
  });
});

describe("Sidebar with Dia workspace", () => {
  it("renders ProjectTree, collapsible Outline drawer, and ProfileBar together cleanly", () => {
    const mockEditor = {
      isDestroyed: false,
      state: {
        doc: {
          descendants: (cb: (node: any, pos: number) => void) => {
            cb({ type: { name: "heading" }, attrs: { level: 1 }, textContent: "Overview" }, 4);
          },
        },
      },
      commands: { focus: vi.fn(), setTextSelection: vi.fn() },
      view: { dom: document.createElement("div") },
      on: vi.fn(),
      off: vi.fn(),
    } as any;

    const { container } = render(
      <Sidebar
        {...baseProps}
        editor={mockEditor}
        recentFiles={makeFiles(2)}
        currentFilePath="/home/General/Welcome.md"
        workspace={{
          homePath: "/home",
          loading: false,
          error: null,
          profiles: [
            {
              id: "personal",
              name: "Personal",
              emoji: "✨",
              tint: { hue: 212, saturation: 82, intensity: 48 },
              projectNames: ["General"],
            },
            {
              id: "work",
              name: "Work",
              emoji: "🚀",
              tint: { hue: 22, saturation: 84, intensity: 50 },
              projectNames: [],
            },
          ],
          activeProfile: {
            id: "personal",
            name: "Personal",
            emoji: "✨",
            tint: { hue: 212, saturation: 82, intensity: 48 },
            projectNames: ["General"],
          },
          activeProjectName: "General",
          projects: [
            {
              name: "General",
              path: "/home/General",
              notes: [
                {
                  path: "/home/General/Welcome.md",
                  name: "Welcome.md",
                  title: "Welcome",
                  projectName: "General",
                  updatedAt: 1700000000000,
                },
              ],
            },
          ],
          collapsedProjects: [],
          theme: "light",
          onSelectTheme: vi.fn(),
          onSwitchProfile: vi.fn(),
          onCreateProfile: vi.fn(),
          onUpdateProfile: vi.fn(),
          onDeleteProfile: vi.fn(),
          onChangeTint: vi.fn(),
          onSelectProject: vi.fn(),
          onToggleProjectCollapsed: vi.fn(),
          onCreateProject: vi.fn(),
          onRenameProject: vi.fn(),
          onDeleteProject: vi.fn(),
          onSelectNote: vi.fn(),
          onCreateNote: vi.fn(),
          onRenameNote: vi.fn(),
          onDeleteNote: vi.fn(),
          onMoveNote: vi.fn(),
        }}
      />,
    );

    // Outer container must not clip upward-opening ProfileBar popovers
    const rootEl = container.firstElementChild as HTMLElement;
    expect(rootEl.className).not.toContain("overflow-hidden");

    // ProjectTree renders projects and notes
    expect(screen.getByText("General")).toBeInTheDocument();
    expect(screen.getByText("Welcome")).toBeInTheDocument();

    // Collapsible Outline & Recent drawer renders and toggles
    expect(screen.getByText("Overview")).toBeInTheDocument();
    const outlineToggle = screen.getByRole("button", { name: /Outline/i });
    expect(outlineToggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(outlineToggle);
    expect(outlineToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Overview")).not.toBeInTheDocument();

    // Recent tab reveals external recent files when clicked
    fireEvent.click(screen.getByRole("button", { name: /Recent/i }));
    expect(screen.getByText("File 0")).toBeInTheDocument();

    // ProfileBar renders at the bottom
    expect(screen.getByRole("button", { name: "Customize profile tint" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Switch to Work" })).toBeInTheDocument();
  });

  it("resets drawerTab back to outline when clearing recent files", () => {
    const onClearRecent = vi.fn();
    const workspace = {
      homePath: "/home",
      loading: false,
      error: null,
      profiles: [
        {
          id: "personal",
          name: "Personal",
          emoji: "✨",
          tint: { hue: 212, saturation: 82, intensity: 48 },
          projectNames: ["General"],
        },
      ],
      activeProfile: {
        id: "personal",
        name: "Personal",
        emoji: "✨",
        tint: { hue: 212, saturation: 82, intensity: 48 },
        projectNames: ["General"],
      },
      activeProjectName: "General",
      projects: [],
      collapsedProjects: [],
      theme: "light" as const,
      onSelectTheme: vi.fn(),
      onSwitchProfile: vi.fn(),
      onCreateProfile: vi.fn(),
      onUpdateProfile: vi.fn(),
      onDeleteProfile: vi.fn(),
      onChangeTint: vi.fn(),
      onSelectProject: vi.fn(),
      onToggleProjectCollapsed: vi.fn(),
      onCreateProject: vi.fn(),
      onRenameProject: vi.fn(),
      onDeleteProject: vi.fn(),
      onSelectNote: vi.fn(),
      onCreateNote: vi.fn(),
      onRenameNote: vi.fn(),
      onDeleteNote: vi.fn(),
      onMoveNote: vi.fn(),
    };

    const { rerender } = render(
      <Sidebar
        {...baseProps}
        onClearRecent={onClearRecent}
        recentFiles={makeFiles(2)}
        workspace={workspace}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Recent/i }));
    expect(screen.getByText("File 0")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear?" }));
    expect(onClearRecent).toHaveBeenCalledTimes(1);

    rerender(
      <Sidebar
        {...baseProps}
        onClearRecent={onClearRecent}
        recentFiles={[]}
        workspace={workspace}
      />,
    );

    rerender(
      <Sidebar
        {...baseProps}
        onClearRecent={onClearRecent}
        recentFiles={makeFiles(1)}
        workspace={workspace}
      />,
    );

    expect(screen.getByRole("button", { name: /Outline/i })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /Recent/i })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("File 0")).not.toBeInTheDocument();
  });

  it("resets drawerTab to outline when removing last individual recent file, uses type=button, and disarms Clear? on pointerdown/Escape", () => {
    const onRemoveRecent = vi.fn();
    const workspace = {
      homePath: "/home",
      loading: false,
      error: null,
      profiles: [
        {
          id: "personal",
          name: "Personal",
          emoji: "✨",
          tint: { hue: 212, saturation: 82, intensity: 48 },
          projectNames: ["General"],
        },
      ],
      activeProfile: {
        id: "personal",
        name: "Personal",
        emoji: "✨",
        tint: { hue: 212, saturation: 82, intensity: 48 },
        projectNames: ["General"],
      },
      activeProjectName: "General",
      projects: [],
      collapsedProjects: [],
      theme: "light" as const,
      onSelectTheme: vi.fn(),
      onSwitchProfile: vi.fn(),
      onCreateProfile: vi.fn(),
      onUpdateProfile: vi.fn(),
      onDeleteProfile: vi.fn(),
      onChangeTint: vi.fn(),
      onSelectProject: vi.fn(),
      onToggleProjectCollapsed: vi.fn(),
      onCreateProject: vi.fn(),
      onRenameProject: vi.fn(),
      onDeleteProject: vi.fn(),
      onSelectNote: vi.fn(),
      onCreateNote: vi.fn(),
      onRenameNote: vi.fn(),
      onDeleteNote: vi.fn(),
      onMoveNote: vi.fn(),
    };

    const { rerender } = render(
      <Sidebar
        {...baseProps}
        onRemoveRecent={onRemoveRecent}
        recentFiles={makeFiles(1)}
        workspace={workspace}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Recent/i }));
    const clearBtn = screen.getByRole("button", { name: "Clear all" });
    expect(clearBtn).toHaveAttribute("type", "button");

    // Arm Clear?, verify Escape and outside pointerdown disarm it cleanly
    fireEvent.click(clearBtn);
    expect(screen.getByRole("button", { name: "Clear?" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Clear all" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(screen.getByRole("button", { name: "Clear?" })).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.getByRole("button", { name: "Clear all" })).toBeInTheDocument();

    // Remove the last individual recent file
    fireEvent.click(screen.getByTitle("Remove"));
    expect(onRemoveRecent).toHaveBeenCalledWith("/path/file-0.md");

    rerender(
      <Sidebar
        {...baseProps}
        onRemoveRecent={onRemoveRecent}
        recentFiles={[]}
        workspace={workspace}
      />,
    );

    rerender(
      <Sidebar
        {...baseProps}
        onRemoveRecent={onRemoveRecent}
        recentFiles={makeFiles(1)}
        workspace={workspace}
      />,
    );

    expect(screen.getByRole("button", { name: /Outline/i })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /Recent/i })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("File 0")).not.toBeInTheDocument();
  });

  it("renders Clear all in a dedicated footer outside the tab header and toggles the drawer via Collapse/Expand drawer", () => {
    const workspace = {
      homePath: "/home",
      loading: false,
      error: null,
      profiles: [
        {
          id: "personal",
          name: "Personal",
          emoji: "✨",
          tint: { hue: 212, saturation: 82, intensity: 48 },
          projectNames: ["General"],
        },
      ],
      activeProfile: {
        id: "personal",
        name: "Personal",
        emoji: "✨",
        tint: { hue: 212, saturation: 82, intensity: 48 },
        projectNames: ["General"],
      },
      activeProjectName: "General",
      projects: [],
      collapsedProjects: [],
      theme: "light" as const,
      onSelectTheme: vi.fn(),
      onSwitchProfile: vi.fn(),
      onCreateProfile: vi.fn(),
      onUpdateProfile: vi.fn(),
      onDeleteProfile: vi.fn(),
      onChangeTint: vi.fn(),
      onSelectProject: vi.fn(),
      onToggleProjectCollapsed: vi.fn(),
      onCreateProject: vi.fn(),
      onRenameProject: vi.fn(),
      onDeleteProject: vi.fn(),
      onSelectNote: vi.fn(),
      onCreateNote: vi.fn(),
      onRenameNote: vi.fn(),
      onDeleteNote: vi.fn(),
      onMoveNote: vi.fn(),
    };

    render(<Sidebar {...baseProps} recentFiles={makeFiles(7)} workspace={workspace} />);

    // Collapse / Expand drawer button works cleanly
    const collapseBtn = screen.getByRole("button", { name: "Collapse drawer" });
    fireEvent.click(collapseBtn);
    const expandBtn = screen.getByRole("button", { name: "Expand drawer" });
    expect(screen.queryByText("No headings yet")).not.toBeInTheDocument();
    fireEvent.click(expandBtn);
    expect(screen.getByText("No headings yet")).toBeInTheDocument();

    // Switch to Recent tab: Clear all & Show all live inside recent-drawer-footer
    const recentTab = screen.getByRole("button", { name: /Recent/i });
    fireEvent.click(recentTab);
    const footer = screen.getByTestId("recent-drawer-footer");
    const clearBtn = screen.getByRole("button", { name: "Clear all" });
    const showAllBtn = screen.getByRole("button", { name: "Show all (2 more)" });

    expect(footer).toContainElement(clearBtn);
    expect(footer).toContainElement(showAllBtn);
    expect(recentTab.closest("div")).not.toContainElement(clearBtn);
  });

  it("displays collapsible Trash section and supports restore, permanent delete, and empty Trash", () => {
    const onRestoreTrashedNote = vi.fn();
    const onDeleteTrashedNotePermanently = vi.fn();
    const onEmptyTrash = vi.fn();

    render(
      <Sidebar
        {...baseProps}
        recentFiles={[]}
        workspace={{
          homePath: "/home",
          loading: false,
          error: null,
          profiles: [
            {
              id: "personal",
              name: "Personal",
              emoji: "✨",
              tint: { hue: 212, saturation: 82, intensity: 48 },
              projectNames: ["General"],
            },
          ],
          activeProfile: {
            id: "personal",
            name: "Personal",
            emoji: "✨",
            tint: { hue: 212, saturation: 82, intensity: 48 },
            projectNames: ["General"],
          },
          activeProjectName: "General",
          projects: [],
          collapsedProjects: [],
          trashedNotes: [
            {
              path: "/home/Trash/Old Note.md",
              trashName: "Old Note.md",
              name: "Old Note.md",
              title: "Old Note",
              originalProjectName: "General",
              deletedAt: Date.now(),
            },
          ],
          theme: "light",
          onSelectTheme: vi.fn(),
          onSwitchProfile: vi.fn(),
          onCreateProfile: vi.fn(),
          onUpdateProfile: vi.fn(),
          onDeleteProfile: vi.fn(),
          onChangeTint: vi.fn(),
          onSelectProject: vi.fn(),
          onToggleProjectCollapsed: vi.fn(),
          onCreateProject: vi.fn(),
          onRenameProject: vi.fn(),
          onDeleteProject: vi.fn(),
          onSelectNote: vi.fn(),
          onCreateNote: vi.fn(),
          onRenameNote: vi.fn(),
          onDeleteNote: vi.fn(),
          onMoveNote: vi.fn(),
          onRestoreTrashedNote,
          onDeleteTrashedNotePermanently,
          onEmptyTrash,
        }}
      />,
    );

    const trashToggle = screen.getByRole("button", { name: /Trash/i });
    expect(trashToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trashToggle);
    expect(trashToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Old Note")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Restore Old Note" }));
    expect(onRestoreTrashedNote).toHaveBeenCalledWith(
      expect.objectContaining({ path: "/home/Trash/Old Note.md" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete Old Note permanently" }));
    expect(onDeleteTrashedNotePermanently).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm permanent delete Old Note" }));
    expect(onDeleteTrashedNotePermanently).toHaveBeenCalledWith("/home/Trash/Old Note.md");

    fireEvent.click(screen.getByRole("button", { name: "Empty" }));
    expect(onEmptyTrash).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Empty?" }));
    expect(onEmptyTrash).toHaveBeenCalledTimes(1);
  });
});
