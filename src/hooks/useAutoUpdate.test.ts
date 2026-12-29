import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { isTauri } from "@tauri-apps/api/core";
import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { useAutoUpdate } from "./useAutoUpdate";

describe("useAutoUpdate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(check).mockResolvedValue(null);
    vi.mocked(relaunch).mockResolvedValue(undefined);
  });

  it("reports unsupported when checked manually outside Tauri", async () => {
    const { result } = renderHook(() => useAutoUpdate({ checkOnMount: false }));

    await act(async () => {
      const version = await result.current.checkForUpdates();
      expect(version).toBeNull();
    });

    expect(result.current.status).toBe("unsupported");
    expect(check).not.toHaveBeenCalled();
  });

  it("sets up-to-date when no update is returned", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(check).mockResolvedValue(null);

    const { result } = renderHook(() => useAutoUpdate({ checkOnMount: false }));

    await act(async () => {
      await result.current.checkForUpdates();
    });

    expect(result.current.status).toBe("up-to-date");
    expect(result.current.lastCheckedAt).not.toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("handles available update, download progress, ready state, and restart", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    const onUpdateAvailable = vi.fn();

    const downloadAndInstall = vi.fn(async (onEvent?: (event: DownloadEvent) => void) => {
      onEvent?.({ event: "Started", data: { contentLength: 100 } });
      onEvent?.({ event: "Progress", data: { chunkLength: 45 } });
      onEvent?.({ event: "Progress", data: { chunkLength: 55 } });
      onEvent?.({ event: "Finished" });
    });

    const mockUpdate = {
      version: "0.7.0",
      body: "Performance improvements",
      date: "2026-12-30",
      downloadAndInstall,
    } as unknown as Update;

    vi.mocked(check).mockResolvedValue(mockUpdate);

    const { result } = renderHook(() =>
      useAutoUpdate({ onUpdateAvailable, checkOnMount: false }),
    );

    await act(async () => {
      const found = await result.current.checkForUpdates();
      expect(found).toBe("0.7.0");
    });

    expect(result.current.status).toBe("available");
    expect(result.current.availableVersion).toBe("0.7.0");
    expect(result.current.releaseNotes).toBe("Performance improvements");
    expect(result.current.releaseDate).toBe("2026-12-30");
    expect(onUpdateAvailable).toHaveBeenCalledWith("0.7.0");

    await act(async () => {
      await result.current.downloadAndInstall();
    });

    expect(downloadAndInstall).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("ready");
    expect(result.current.progress?.percent).toBe(100);

    await act(async () => {
      await result.current.restartToApply();
    });

    expect(relaunch).toHaveBeenCalledTimes(1);
  });

  it("suppresses errors on silent checks and surfaces them on manual checks", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(check).mockRejectedValue(new Error("Network offline"));

    const { result } = renderHook(() => useAutoUpdate({ checkOnMount: false }));

    await act(async () => {
      await result.current.checkForUpdates({ silent: true });
    });

    expect(result.current.status).toBe("idle");
    expect(result.current.error).toBeNull();

    await act(async () => {
      await result.current.checkForUpdates();
    });

    expect(result.current.status).toBe("error");
    expect(result.current.error).toBe("Network offline");
  });
});
