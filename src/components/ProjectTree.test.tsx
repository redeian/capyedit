import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectTree, type ProjectTreeProps } from "./ProjectTree";
import type {
  WorkspaceNote,
  WorkspaceProfile,
  WorkspaceProject,
} from "../lib/workspaceFs";

const PROFILE: WorkspaceProfile = {
  id: "personal",
  name: "Personal",
  emoji: "✨",
  tint: { hue: 212, saturation: 82, intensity: 48 },
  projectNames: ["General", "Work"],
};

const WELCOME_NOTE: WorkspaceNote = {
  path: "/home/General/Welcome.md",
  name: "Welcome.md",
  title: "Welcome",
  projectName: "General",
  updatedAt: 1700000000000,
};

const NOTES_NOTE: WorkspaceNote = {
  path: "/home/Work/Sprint.md",
  name: "Sprint.md",
  title: "Sprint",
  projectName: "Work",
  updatedAt: 1700000001000,
};

const PROJECTS: WorkspaceProject[] = [
  {
    name: "General",
    path: "/home/General",
    notes: [WELCOME_NOTE],
  },
  {
    name: "Work",
    path: "/home/Work",
    notes: [NOTES_NOTE],
  },
];

function renderTree(overrides: Partial<ProjectTreeProps> = {}) {
  const props: ProjectTreeProps = {
    activeProfile: PROFILE,
    projects: PROJECTS,
    activeProjectName: "General",
    collapsedProjects: [],
    currentFilePath: null,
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
    ...overrides,
  };
  const result = render(<ProjectTree {...props} />);
  return { ...result, props };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("ProjectTree", () => {
  it("renders projects and notes without .md extension and highlights currentFilePath", () => {
    renderTree({ currentFilePath: WELCOME_NOTE.path });

    expect(screen.getByText("Personal")).toBeInTheDocument();
    expect(screen.getByText("General")).toBeInTheDocument();
    expect(screen.getByText("Work")).toBeInTheDocument();
    expect(screen.getByText("Welcome")).toBeInTheDocument();
    expect(screen.queryByText("Welcome.md")).not.toBeInTheDocument();

    const activeBtn = screen.getByRole("button", { name: "Welcome" });
    expect(activeBtn.className).toContain("bg-accent-soft");
    expect(document.querySelector("[draggable='true']")).toBeNull();
  });

  it("reveals inline New Project input on '+' click and calls onCreateProject on Enter", async () => {
    const user = userEvent.setup();
    const { props } = renderTree();

    await user.click(screen.getByRole("button", { name: "New project" }));
    const input = screen.getByLabelText("New project name");
    await user.type(input, "Design{Enter}");

    expect(props.onCreateProject).toHaveBeenCalledWith("Design");
    expect(screen.queryByLabelText("New project name")).not.toBeInTheDocument();
  });

  it("cancels inline New Project input when pressing Escape", async () => {
    const user = userEvent.setup();
    const { props } = renderTree();

    await user.click(screen.getByRole("button", { name: "New project" }));
    const input = screen.getByLabelText("New project name");
    await user.type(input, "Temp{Escape}");

    expect(props.onCreateProject).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("New project name")).not.toBeInTheDocument();
  });

  it("calls onCreateNote(project.name) when clicking a project's '+' button", async () => {
    const user = userEvent.setup();
    const { props } = renderTree();

    await user.click(screen.getByRole("button", { name: "New note in Work" }));
    expect(props.onCreateNote).toHaveBeenCalledWith("Work");
  });

  it("opens inline rename on note double-click and calls onRenameNote on Enter", async () => {
    const user = userEvent.setup();
    const { props } = renderTree();

    fireEvent.dblClick(screen.getByText("Welcome"));
    const input = screen.getByLabelText("Rename note Welcome");
    await user.clear(input);
    await user.type(input, "Roadmap{Enter}");

    expect(props.onRenameNote).toHaveBeenCalledWith(WELCOME_NOTE.path, "Roadmap");
  });

  it("requires two-step confirmation before deleting a note or project", async () => {
    const user = userEvent.setup();
    const { props } = renderTree();

    await user.click(screen.getByRole("button", { name: "Delete Welcome" }));
    expect(props.onDeleteNote).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm delete Welcome" }));
    expect(props.onDeleteNote).toHaveBeenCalledWith(WELCOME_NOTE.path);

    await user.click(screen.getByRole("button", { name: "Delete project Work" }));
    expect(props.onDeleteProject).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm delete project Work" }));
    expect(props.onDeleteProject).toHaveBeenCalledWith("Work");
  });

  it("drags a note with pointer events to another project, shows floating chip, and calls onMoveNote", () => {
    const { container, props } = renderTree();

    const generalTarget = container.querySelector('[data-project-drop-target="General"]') as HTMLElement;
    const workTarget = container.querySelector('[data-project-drop-target="Work"]') as HTMLElement;

    generalTarget.getBoundingClientRect = () =>
      ({ left: 0, right: 220, top: 20, bottom: 100, width: 220, height: 80, x: 0, y: 20, toJSON: () => ({}) });
    workTarget.getBoundingClientRect = () =>
      ({ left: 0, right: 220, top: 120, bottom: 220, width: 220, height: 100, x: 0, y: 120, toJSON: () => ({}) });

    const welcomeBtn = screen.getByRole("button", { name: "Welcome" });
    fireEvent.pointerDown(welcomeBtn, { clientX: 40, clientY: 60, button: 0 });
    expect(screen.queryByTestId("drag-note-chip")).not.toBeInTheDocument();

    fireEvent.pointerMove(window, { clientX: 45, clientY: 160 });

    const chip = screen.getByTestId("drag-note-chip");
    expect(chip).toHaveTextContent("Welcome");
    expect(chip.parentElement).toBe(document.body);
    expect(workTarget).toHaveAttribute("data-drop-active", "true");
    expect(generalTarget).not.toHaveAttribute("data-drop-active");

    fireEvent.pointerUp(window, { clientX: 45, clientY: 160 });
    fireEvent.click(welcomeBtn);

    expect(props.onMoveNote).toHaveBeenCalledWith(WELCOME_NOTE, "Work");
    expect(props.onSelectNote).not.toHaveBeenCalled();
    expect(screen.queryByTestId("drag-note-chip")).not.toBeInTheDocument();
    expect(workTarget).not.toHaveAttribute("data-drop-active");
  });

  it("cancels an active pointer drag on Escape without calling onMoveNote", () => {
    const { container, props } = renderTree();

    const workTarget = container.querySelector('[data-project-drop-target="Work"]') as HTMLElement;
    workTarget.getBoundingClientRect = () =>
      ({ left: 0, right: 220, top: 120, bottom: 220, width: 220, height: 100, x: 0, y: 120, toJSON: () => ({}) });

    const welcomeBtn = screen.getByRole("button", { name: "Welcome" });
    fireEvent.pointerDown(welcomeBtn, {
      clientX: 40,
      clientY: 60,
      button: 0,
    });
    fireEvent.pointerMove(window, { clientX: 45, clientY: 160 });

    expect(screen.getByTestId("drag-note-chip")).toBeInTheDocument();
    expect(workTarget).toHaveAttribute("data-drop-active", "true");

    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByTestId("drag-note-chip")).not.toBeInTheDocument();
    expect(workTarget).not.toHaveAttribute("data-drop-active");

    fireEvent.pointerUp(window, { clientX: 45, clientY: 160 });
    fireEvent.click(welcomeBtn);
    expect(props.onMoveNote).not.toHaveBeenCalled();
    expect(props.onSelectNote).not.toHaveBeenCalled();

    // Subsequent normal click still selects the note
    fireEvent.pointerDown(welcomeBtn, { clientX: 40, clientY: 60, button: 0 });
    fireEvent.pointerUp(window, { clientX: 40, clientY: 60 });
    fireEvent.click(welcomeBtn);
    expect(props.onSelectNote).toHaveBeenCalledWith(WELCOME_NOTE);
  });

  it("cleans up post-Escape release listeners if unmounted before pointerup", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const { container, unmount } = renderTree();

    const workTarget = container.querySelector('[data-project-drop-target="Work"]') as HTMLElement;
    workTarget.getBoundingClientRect = () =>
      ({ left: 0, right: 220, top: 120, bottom: 220, width: 220, height: 100, x: 0, y: 120, toJSON: () => ({}) });

    fireEvent.pointerDown(screen.getByRole("button", { name: "Welcome" }), {
      clientX: 40,
      clientY: 60,
      button: 0,
    });
    fireEvent.pointerMove(window, { clientX: 45, clientY: 160 });
    fireEvent.keyDown(window, { key: "Escape" });

    removeSpy.mockClear();
    unmount();
    expect(removeSpy).toHaveBeenCalledWith("pointerup", expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith("pointercancel", expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith("blur", expect.any(Function));
    removeSpy.mockRestore();
  });

  it("disarms two-step delete confirmation on outside pointerdown or Escape without relying on blur", () => {
    const { props } = renderTree();

    fireEvent.click(screen.getByRole("button", { name: "Delete Welcome" }));
    const confirmNoteBtn = screen.getByRole("button", { name: "Confirm delete Welcome" });
    expect(confirmNoteBtn).toHaveAttribute("data-delete-confirm", "true");

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("button", { name: "Confirm delete Welcome" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete Welcome" })).toBeInTheDocument();
    expect(props.onDeleteNote).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete project Work" }));
    const confirmProjectBtn = screen.getByRole("button", { name: "Confirm delete project Work" });
    expect(confirmProjectBtn).toHaveAttribute("data-delete-confirm", "true");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Confirm delete project Work" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete project Work" })).toBeInTheDocument();
    expect(props.onDeleteProject).not.toHaveBeenCalled();
  });

  it("awaits onSelectProject before expanding a collapsed project on name click", async () => {
    let resolveSelect!: () => void;
    const selectPromise = new Promise<void>((resolve) => {
      resolveSelect = resolve;
    });
    const onSelectProject = vi.fn(() => selectPromise);
    const onToggleProjectCollapsed = vi.fn();

    renderTree({
      collapsedProjects: ["Work"],
      onSelectProject,
      onToggleProjectCollapsed,
    });

    fireEvent.click(screen.getByRole("button", { name: /Work\s*1/ }));
    expect(onSelectProject).toHaveBeenCalledWith("Work");
    expect(onToggleProjectCollapsed).not.toHaveBeenCalled();

    await act(async () => {
      resolveSelect();
      await selectPromise;
    });
    expect(onToggleProjectCollapsed).toHaveBeenCalledWith("Work");
  });

  it("does not double-fire rename callbacks when onSubmit and onBlur occur in the same tick", () => {
    const { props } = renderTree();

    fireEvent.click(screen.getByRole("button", { name: "Rename project Work" }));
    const projectInput = screen.getByLabelText("Rename project Work");
    fireEvent.change(projectInput, { target: { value: "Client Work" } });
    const projectForm = projectInput.closest("form")!;
    act(() => {
      fireEvent.submit(projectForm);
      fireEvent.blur(projectInput);
    });
    expect(props.onRenameProject).toHaveBeenCalledTimes(1);
    expect(props.onRenameProject).toHaveBeenCalledWith("Work", "Client Work");

    fireEvent.dblClick(screen.getByText("Welcome"));
    const noteInput = screen.getByLabelText("Rename note Welcome");
    fireEvent.change(noteInput, { target: { value: "Roadmap" } });
    const noteForm = noteInput.closest("form")!;
    act(() => {
      fireEvent.submit(noteForm);
      fireEvent.blur(noteInput);
    });
    expect(props.onRenameNote).toHaveBeenCalledTimes(1);
    expect(props.onRenameNote).toHaveBeenCalledWith(WELCOME_NOTE.path, "Roadmap");
  });

  it("auto-expands a collapsed drop target after hovering for 400ms during drag", () => {
    vi.useFakeTimers();
    const { container, props } = renderTree({ collapsedProjects: ["Work"] });

    const workTarget = container.querySelector('[data-project-drop-target="Work"]') as HTMLElement;
    workTarget.getBoundingClientRect = () =>
      ({ left: 0, right: 220, top: 120, bottom: 220, width: 220, height: 100, x: 0, y: 120, toJSON: () => ({}) });

    fireEvent.pointerDown(screen.getByRole("button", { name: "Welcome" }), {
      clientX: 40,
      clientY: 60,
      button: 0,
    });
    fireEvent.pointerMove(window, { clientX: 45, clientY: 160 });

    expect(props.onToggleProjectCollapsed).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(props.onToggleProjectCollapsed).toHaveBeenCalledWith("Work");

    fireEvent.keyDown(window, { key: "Escape" });
  });

  it("supports inline project rename, Escape cancel, and header quick new note", async () => {
    const user = userEvent.setup();
    const { props } = renderTree();

    await user.click(screen.getByRole("button", { name: "New note in active project" }));
    expect(props.onCreateNote).toHaveBeenCalledWith("General");

    await user.click(screen.getByRole("button", { name: "Rename project Work" }));
    const projectInput = screen.getByLabelText("Rename project Work");
    await user.clear(projectInput);
    await user.type(projectInput, "Client Work{Enter}");
    expect(props.onRenameProject).toHaveBeenCalledWith("Work", "Client Work");

    fireEvent.dblClick(screen.getByText("Welcome"));
    const noteInput = screen.getByLabelText("Rename note Welcome");
    await user.clear(noteInput);
    await user.type(noteInput, "Changed{Escape}");
    expect(props.onRenameNote).not.toHaveBeenCalled();
  });

  it("does not activate drag under 5px threshold and cleans up listeners on cancel/unmount", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const { container, props, unmount } = renderTree();

    const workTarget = container.querySelector('[data-project-drop-target="Work"]') as HTMLElement;
    workTarget.getBoundingClientRect = () =>
      ({ left: 0, right: 220, top: 120, bottom: 220, width: 220, height: 100, x: 0, y: 120, toJSON: () => ({}) });

    const welcomeBtn = screen.getByRole("button", { name: "Welcome" });
    fireEvent.pointerDown(welcomeBtn, { clientX: 40, clientY: 60, button: 0 });
    fireEvent.pointerMove(window, { clientX: 42, clientY: 62 });
    expect(screen.queryByTestId("drag-note-chip")).not.toBeInTheDocument();

    fireEvent.pointerUp(window, { clientX: 42, clientY: 62 });
    fireEvent.click(welcomeBtn);
    expect(props.onMoveNote).not.toHaveBeenCalled();
    expect(props.onSelectNote).toHaveBeenCalledWith(WELCOME_NOTE);

    // Start active drag, then cancel via pointercancel
    fireEvent.pointerDown(welcomeBtn, { clientX: 40, clientY: 60, button: 0 });
    fireEvent.pointerMove(window, { clientX: 45, clientY: 160 });
    expect(screen.getByTestId("drag-note-chip")).toBeInTheDocument();
    fireEvent.pointerCancel(window);
    expect(screen.queryByTestId("drag-note-chip")).not.toBeInTheDocument();
    expect(props.onMoveNote).not.toHaveBeenCalled();

    // Unmount mid-drag detaches window listeners cleanly
    fireEvent.pointerDown(welcomeBtn, { clientX: 40, clientY: 60, button: 0 });
    fireEvent.pointerMove(window, { clientX: 45, clientY: 160 });
    removeSpy.mockClear();
    unmount();
    expect(removeSpy).toHaveBeenCalledWith("pointermove", expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith("pointerup", expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith("pointercancel", expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith("blur", expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith("keydown", expect.any(Function));
    removeSpy.mockRestore();
  });

  it("auto-expands a collapsed project when creating a note via row '+' or header '+'", async () => {
    const user = userEvent.setup();
    const onCreateNote = vi.fn().mockResolvedValue(undefined);
    const onToggleProjectCollapsed = vi.fn().mockResolvedValue(undefined);

    renderTree({
      activeProjectName: "General",
      collapsedProjects: ["General", "Work"],
      onCreateNote,
      onToggleProjectCollapsed,
    });

    await user.click(screen.getByRole("button", { name: "New note in Work" }));
    expect(onCreateNote).toHaveBeenCalledWith("Work");
    expect(onToggleProjectCollapsed).toHaveBeenCalledWith("Work");

    onCreateNote.mockClear();
    onToggleProjectCollapsed.mockClear();

    await user.click(screen.getByRole("button", { name: "New note in active project" }));
    expect(onCreateNote).toHaveBeenCalledWith("General");
    expect(onToggleProjectCollapsed).toHaveBeenCalledWith("General");
  });

  it("does not expand then immediately re-collapse on rapid double-click during async onSelectProject", async () => {
    let resolveFirst!: () => void;
    let resolveSecond!: () => void;
    const onSelectProject = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((r) => { resolveFirst = r; }))
      .mockImplementationOnce(() => new Promise<void>((r) => { resolveSecond = r; }));
    const onToggleProjectCollapsed = vi.fn();

    renderTree({
      collapsedProjects: ["Work"],
      onSelectProject,
      onToggleProjectCollapsed,
    });

    const workBtn = screen.getByRole("button", { name: /Work\s*1/ });
    fireEvent.click(workBtn);
    fireEvent.click(workBtn);

    expect(onSelectProject).toHaveBeenCalledTimes(2);
    expect(onToggleProjectCollapsed).not.toHaveBeenCalled();

    await act(async () => {
      resolveFirst();
      resolveSecond();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onToggleProjectCollapsed).toHaveBeenCalledTimes(1);
    expect(onToggleProjectCollapsed).toHaveBeenCalledWith("Work");
  });

  it("wraps long filesystem error paths cleanly inside the sidebar alert", () => {
    renderTree({
      error: "forbidden path: /Users/chatchaiwangwiwattana/CapyEditHome/.capyedit.json",
    });

    const alert = screen.getByRole("alert");
    expect(alert).toHaveClass("break-words");
    expect(alert.className).toContain("[overflow-wrap:anywhere]");
  });
});
