import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShortcutsHelp } from "./ShortcutsHelp";

describe("ShortcutsHelp", () => {
  it("renders nothing when closed", () => {
    const { container } = render(<ShortcutsHelp open={false} onClose={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });

  it("renders the dialog when open", () => {
    render(<ShortcutsHelp open={true} onClose={vi.fn()} />);
    expect(screen.getByText("Keyboard Shortcuts")).toBeInTheDocument();
  });

  it("renders all shortcut groups", () => {
    render(<ShortcutsHelp open={true} onClose={vi.fn()} />);
    expect(screen.getByText("Formatting")).toBeInTheDocument();
    expect(screen.getByText("Headings & Lists")).toBeInTheDocument();
    expect(screen.getByText("File")).toBeInTheDocument();
    expect(screen.getByText("View & Tools")).toBeInTheDocument();
  });

  it("renders specific shortcuts", () => {
    render(<ShortcutsHelp open={true} onClose={vi.fn()} />);
    expect(screen.getByText("Bold")).toBeInTheDocument();
    expect(screen.getByText("Italic")).toBeInTheDocument();
    expect(screen.getByText("Save")).toBeInTheDocument();
    expect(screen.getByText("Save as")).toBeInTheDocument();
    expect(screen.getByText("Close window")).toBeInTheDocument();
    expect(screen.getByText("Quit (close all windows)")).toBeInTheDocument();
    expect(screen.getByText("Open file")).toBeInTheDocument();
    expect(screen.getByText("Find & Replace")).toBeInTheDocument();
    expect(screen.getByText("Task list")).toBeInTheDocument();
    expect(screen.getByText("Toggle AI Assistant")).toBeInTheDocument();
    expect(screen.getByText("Open Hermes Agent in Sidebar")).toBeInTheDocument();
  });

  it("renders AI Assistant and Hermes Agent shortcut key bindings", () => {
    render(<ShortcutsHelp open={true} onClose={vi.fn()} />);
    expect(screen.getByText("⌘J / ⌘⇧/")).toBeInTheDocument();
    expect(screen.getByText("⌘⇧H")).toBeInTheDocument();
  });

  it("calls onClose when clicking the close button", async () => {
    const onClose = vi.fn();
    render(<ShortcutsHelp open={true} onClose={onClose} />);
    await userEvent.click(screen.getByTitle("Close (Esc)"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when pressing Escape", async () => {
    const onClose = vi.fn();
    render(<ShortcutsHelp open={true} onClose={onClose} />);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows footer hint text", () => {
    render(<ShortcutsHelp open={true} onClose={vi.fn()} />);
    expect(screen.getByText(/click outside to close/)).toBeInTheDocument();
  });
});
