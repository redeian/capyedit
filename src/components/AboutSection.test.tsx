import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AboutSection } from "./AboutSection";
import type { UseAutoUpdateReturn } from "../hooks/useAutoUpdate";
import { APP_VERSION, APP_URLS } from "../lib/appMeta";

function makeAutoUpdate(overrides: Partial<UseAutoUpdateReturn> = {}): UseAutoUpdateReturn {
  return {
    status: "idle",
    availableVersion: null,
    releaseNotes: null,
    releaseDate: null,
    error: null,
    progress: null,
    lastCheckedAt: null,
    checkForUpdates: vi.fn().mockResolvedValue(null),
    downloadAndInstall: vi.fn().mockResolvedValue(undefined),
    restartToApply: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("AboutSection", () => {
  it("renders app version, website, GitHub, and creator links", () => {
    const autoUpdate = makeAutoUpdate();
    render(<AboutSection autoUpdate={autoUpdate} />);

    expect(screen.getByText("CapyEdit")).toBeInTheDocument();
    expect(screen.getAllByText(`v${APP_VERSION}`).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /Official Website/i })).toHaveAttribute(
      "href",
      APP_URLS.website,
    );
    expect(screen.getByRole("link", { name: /GitHub Repository/i })).toHaveAttribute(
      "href",
      APP_URLS.repo,
    );
    expect(screen.getByRole("link", { name: "chatchaiwang.com" })).toHaveAttribute(
      "href",
      APP_URLS.author,
    );
    expect(screen.getByRole("link", { name: "markdigitalacademy.com" })).toHaveAttribute(
      "href",
      APP_URLS.academy,
    );
  });

  it("triggers checkForUpdates when Check for Updates is clicked", () => {
    const autoUpdate = makeAutoUpdate();
    render(<AboutSection autoUpdate={autoUpdate} />);

    fireEvent.click(screen.getByRole("button", { name: /Check for Updates/i }));
    expect(autoUpdate.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it("shows release notes and triggers downloadAndInstall when update is available", () => {
    const autoUpdate = makeAutoUpdate({
      status: "available",
      availableVersion: "0.7.0",
      releaseNotes: "Faster startup and bug fixes.",
    });
    render(<AboutSection autoUpdate={autoUpdate} />);

    expect(screen.getByText("Update available: v0.7.0")).toBeInTheDocument();
    expect(screen.getByText("Faster startup and bug fixes.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Download & Install/i }));
    expect(autoUpdate.downloadAndInstall).toHaveBeenCalledTimes(1);
  });

  it("triggers restartToApply when update is ready", () => {
    const autoUpdate = makeAutoUpdate({
      status: "ready",
      availableVersion: "0.7.0",
    });
    render(<AboutSection autoUpdate={autoUpdate} />);

    expect(screen.getByText(/Update v0\.7\.0 installed/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Restart Now/i }));
    expect(autoUpdate.restartToApply).toHaveBeenCalledTimes(1);
  });
});
