import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeToggle } from "./ThemeToggle";

describe("ThemeToggle", () => {
  it("renders Leaf icon for light theme", () => {
    const onToggle = vi.fn();
    render(<ThemeToggle theme="light" onToggle={onToggle} />);
    // Leaf icon should be visible
    expect(screen.getByRole("button")).toBeInTheDocument();
    expect(screen.getByTitle("Switch to green theme")).toBeInTheDocument();
  });

  it("renders Sun icon for green theme", () => {
    const onToggle = vi.fn();
    render(<ThemeToggle theme="green" onToggle={onToggle} />);
    expect(screen.getByTitle("Switch to light theme")).toBeInTheDocument();
  });

  it("calls onToggle when clicked", async () => {
    const onToggle = vi.fn();
    render(<ThemeToggle theme="light" onToggle={onToggle} />);

    await userEvent.click(screen.getByRole("button"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
