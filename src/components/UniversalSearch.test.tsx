import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UniversalSearch } from "./UniversalSearch";
import type { SettingSearchEntry, UniversalSearchNote } from "../lib/universalSearch";

const notes: UniversalSearchNote[] = [
  {
    path: "/CapyEditHome/General/Alpha.md",
    name: "Alpha.md",
    title: "Alpha",
    projectName: "General",
    updatedAt: 100,
    profileId: "personal",
    profileName: "Personal",
    profileEmoji: "🌿",
  },
  {
    path: "/CapyEditHome/Work/Meeting Notes.md",
    name: "Meeting Notes.md",
    title: "Meeting Notes",
    projectName: "Work",
    updatedAt: 200,
    profileId: "personal",
    profileName: "Personal",
    profileEmoji: "🌿",
  },
];

describe("UniversalSearch", () => {
  it("focuses search input on open and displays quick notes and settings when query is empty", async () => {
    const readNoteContent = vi.fn().mockResolvedValue("Disk body");
    const settings: SettingSearchEntry[] = [
      {
        id: "ollama",
        title: "Ollama AI",
        subtitle: "Configure local AI model",
        categoryLabel: "Ollama",
        keywords: ["llm"],
        icon: "sparkles",
        onSelect: vi.fn(),
      },
    ];

    render(
      <UniversalSearch
        open={true}
        onClose={vi.fn()}
        notes={notes}
        currentFilePath="/CapyEditHome/General/Alpha.md"
        currentContent="Unsaved live alpha text"
        readNoteContent={readNoteContent}
        settings={settings}
        onSelectNote={vi.fn()}
        onOpenFindInDocument={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText("Search notes, content, or settings…");
    expect(input).toHaveFocus();
    expect(screen.getByText("Quick Notes")).toBeInTheDocument();
    expect(screen.getByText("Quick Settings")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Ollama AI")).toBeInTheDocument();

    // Only uncached non-current note is fetched from disk
    await waitFor(() => {
      expect(readNoteContent).toHaveBeenCalledTimes(1);
      expect(readNoteContent).toHaveBeenCalledWith("/CapyEditHome/Work/Meeting Notes.md");
    });
  });

  it("filters notes, live note content, async note content, and settings in real time", async () => {
    const user = userEvent.setup();
    const readNoteContent = vi
      .fn()
      .mockResolvedValue("Discuss Capybara roadmap in Q4 planning.");
    const onSelectOllama = vi.fn();
    const onSelectNote = vi.fn();
    const onClose = vi.fn();

    const settings: SettingSearchEntry[] = [
      {
        id: "capy-setting",
        title: "Workspace Home Folder",
        subtitle: "Store Capybara notes locally",
        categoryLabel: "General",
        keywords: ["capybara"],
        icon: "folder",
        onSelect: onSelectOllama,
      },
    ];

    render(
      <UniversalSearch
        open={true}
        onClose={onClose}
        notes={notes}
        currentFilePath="/CapyEditHome/General/Alpha.md"
        currentContent="Unsaved draft mentioning dragonfruit smoothies"
        readNoteContent={readNoteContent}
        settings={settings}
        onSelectNote={onSelectNote}
        onOpenFindInDocument={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(readNoteContent).toHaveBeenCalledTimes(1);
    });

    const input = screen.getByPlaceholderText("Search notes, content, or settings…");

    // 1. Live unsaved content in currently open note matches immediately
    await user.type(input, "dragonfruit");
    expect(screen.getByText("Note Content")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();

    // 2. Indexed disk note content + setting keyword match simultaneously
    await user.clear(input);
    await user.type(input, "Capybara");
    expect(screen.getByText("Meeting Notes")).toBeInTheDocument();
    expect(screen.getByText("Workspace Home Folder")).toBeInTheDocument();

    // Pressing ArrowDown once selects Setting (2nd item), Enter opens it
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectOllama).toHaveBeenCalledTimes(1);
  });

  it("cycles scopes with Tab, selects note on Enter, opens Find in document, and closes on Escape", async () => {
    const user = userEvent.setup();
    const readNoteContent = vi.fn().mockResolvedValue("Body text here");
    const onClose = vi.fn();
    const onSelectNote = vi.fn();
    const onOpenFindInDocument = vi.fn();

    render(
      <UniversalSearch
        open={true}
        onClose={onClose}
        notes={notes}
        currentFilePath="/CapyEditHome/General/Alpha.md"
        currentContent="Alpha live text"
        readNoteContent={readNoteContent}
        settings={[
          {
            id: "dark",
            title: "Dark Theme",
            subtitle: "Obsidian look",
            categoryLabel: "Appearance",
            keywords: ["dark"],
            icon: "moon",
            onSelect: vi.fn(),
          },
        ]}
        onSelectNote={onSelectNote}
        onOpenFindInDocument={onOpenFindInDocument}
      />,
    );

    const input = screen.getByPlaceholderText("Search notes, content, or settings…");
    await user.type(input, "Meeting");

    // Tab cycles from All -> Notes
    fireEvent.keyDown(input, { key: "Tab" });
    expect(screen.getByRole("button", { name: /^Notes/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onClose).toHaveBeenCalled();
    expect(onSelectNote).toHaveBeenCalledWith(
      notes[1],
      expect.objectContaining({ query: "Meeting", profileId: "personal" }),
    );

    fireEvent.click(screen.getByRole("button", { name: /Find in document/i }));
    expect(onOpenFindInDocument).toHaveBeenCalledWith("Meeting");

    fireEvent.keyDown(input, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("focuses the search textbox when transitioning from closed to open", async () => {
    const readNoteContent = vi.fn().mockResolvedValue("Body text");
    const props = {
      onClose: vi.fn(),
      notes,
      currentFilePath: "/CapyEditHome/General/Alpha.md",
      currentContent: "Alpha body",
      readNoteContent,
      settings: [],
      onSelectNote: vi.fn(),
      onOpenFindInDocument: vi.fn(),
    };

    const { rerender } = render(<UniversalSearch {...props} open={false} />);
    expect(
      screen.queryByPlaceholderText("Search notes, content, or settings…"),
    ).not.toBeInTheDocument();

    rerender(<UniversalSearch {...props} open={true} />);
    const input = await screen.findByPlaceholderText(
      "Search notes, content, or settings…",
    );
    expect(input).toHaveFocus();
  });

  it("ignores mouse hover on results while preserving click activation and keyboard selection", async () => {
    const user = userEvent.setup();
    const readNoteContent = vi.fn().mockResolvedValue("Body text");
    const onSelectNote = vi.fn();
    const onSelectSetting = vi.fn();

    render(
      <UniversalSearch
        open={true}
        onClose={vi.fn()}
        notes={notes}
        currentFilePath="/CapyEditHome/General/Alpha.md"
        currentContent="Alpha body"
        readNoteContent={readNoteContent}
        settings={[
          {
            id: "dark",
            title: "Dark Theme",
            subtitle: "Obsidian look",
            categoryLabel: "Appearance",
            keywords: ["dark"],
            icon: "moon",
            onSelect: onSelectSetting,
          },
        ]}
        onSelectNote={onSelectNote}
        onOpenFindInDocument={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText("Search notes, content, or settings…");
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveAttribute("aria-selected", "false");
    expect(options[2]).toHaveAttribute("aria-selected", "false");

    // Hovering over a non-active note or setting does not move active selection or add hover highlight classes
    fireEvent.mouseEnter(options[1]);
    await user.hover(options[1]);
    fireEvent.mouseEnter(options[2]);
    await user.hover(options[2]);

    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveAttribute("aria-selected", "false");
    expect(options[2]).toHaveAttribute("aria-selected", "false");
    expect(options[1].className).not.toContain("hover:bg-hover-bg");
    expect(options[2].className).not.toContain("hover:bg-hover-bg");

    // Pressing Enter still activates the originally active first option
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectNote).toHaveBeenCalledTimes(1);
    expect(onSelectNote).toHaveBeenCalledWith(
      notes[0],
      expect.objectContaining({ profileId: "personal" }),
    );

    // Clicking a non-active option still activates that clicked option
    fireEvent.click(options[2]);
    expect(onSelectSetting).toHaveBeenCalledTimes(1);
  });
});
