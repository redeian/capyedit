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
});
