import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeToggle } from "./ThemeToggle";

describe("ThemeToggle", () => {
  it("offers switch to dark when theme is light", () => {
    render(<ThemeToggle theme="light" onToggle={vi.fn()} />);
    expect(screen.getByTitle("Switch to dark theme")).toBeInTheDocument();
  });

  it("offers switch to green when theme is dark", () => {
    render(<ThemeToggle theme="dark" onToggle={vi.fn()} />);
    expect(screen.getByTitle("Switch to green theme")).toBeInTheDocument();
  });

  it("offers switch to light when theme is green", () => {
    render(<ThemeToggle theme="green" onToggle={vi.fn()} />);
    expect(screen.getByTitle("Switch to light theme")).toBeInTheDocument();
  });

  it("calls onToggle when clicked", async () => {
    const onToggle = vi.fn();
    render(<ThemeToggle theme="light" onToggle={onToggle} />);
    await userEvent.click(screen.getByRole("button"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
