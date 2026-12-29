import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AboutDialog } from "./AboutDialog";
import { APP_VERSION, APP_URLS } from "../lib/appMeta";

describe("AboutDialog", () => {
  it("shows the app name, version, author, links, and logo", () => {
    render(<AboutDialog open onClose={() => {}} />);
    expect(screen.getByText("CapyEdit")).toBeInTheDocument();
    expect(screen.getByText(`Version ${APP_VERSION}`)).toBeInTheDocument();
    expect(screen.getByText(/Chatchai Wangwiwattana \(หมาก ดิจิทัล\)/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "chatchaiwang.com" })).toHaveAttribute(
      "href",
      APP_URLS.author,
    );
    expect(screen.getByRole("link", { name: "markdigitalacademy.com" })).toHaveAttribute(
      "href",
      APP_URLS.academy,
    );
    expect(screen.getByAltText("CapyEdit logo")).toBeInTheDocument();
  });

  it("opens the full About & Updates page when button is clicked", () => {
    const onClose = vi.fn();
    const onOpenAboutPage = vi.fn();
    render(<AboutDialog open onClose={onClose} onOpenAboutPage={onOpenAboutPage} />);
    fireEvent.click(screen.getByRole("button", { name: /About & Check for Updates/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenAboutPage).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    render(<AboutDialog open onClose={onClose} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
