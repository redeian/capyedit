import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AboutDialog } from "./AboutDialog";

describe("AboutDialog", () => {
  it("shows the app name, version, and author", () => {
    render(<AboutDialog open onClose={() => {}} />);
    expect(screen.getByText("CapyEdit")).toBeInTheDocument();
    expect(screen.getByText(/Version 0\.4\.0/)).toBeInTheDocument();
    expect(screen.getByText("Chatchai Wangwiwattana")).toBeInTheDocument();
    expect(screen.getByText("หมาก ดิจิทัล")).toBeInTheDocument();
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    render(<AboutDialog open onClose={onClose} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
