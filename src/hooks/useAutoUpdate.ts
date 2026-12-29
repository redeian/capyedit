import { useState, useCallback, useEffect, useRef } from "react";
import { isTauri } from "@tauri-apps/api/core";
import type { Update } from "@tauri-apps/plugin-updater";

export type UpdateStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "downloading"
  | "ready"
  | "error"
  | "unsupported";

export interface UpdateProgress {
  downloaded: number;
  total: number | null;
  percent: number | null;
}

export interface UseAutoUpdateOptions {
  onUpdateAvailable?: (version: string) => void;
  checkOnMount?: boolean;
}

export interface UseAutoUpdateReturn {
  status: UpdateStatus;
  availableVersion: string | null;
  releaseNotes: string | null;
  releaseDate: string | null;
  error: string | null;
  progress: UpdateProgress | null;
  lastCheckedAt: number | null;
  checkForUpdates: (opts?: { silent?: boolean }) => Promise<string | null>;
  downloadAndInstall: () => Promise<void>;
  restartToApply: () => Promise<void>;
}

const STARTUP_CHECK_DELAY_MS = 5000;

function isRealTauriRuntime(): boolean {
  return (
    isTauri() &&
    !(window as unknown as { __TAURI_MOCK__?: boolean }).__TAURI_MOCK__
  );
}

function formatError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err.trim()) return err;
  return "Unable to check for updates right now.";
}

export function useAutoUpdate(options: UseAutoUpdateOptions = {}): UseAutoUpdateReturn {
  const { onUpdateAvailable, checkOnMount = true } = options;
  const [status, setStatus] = useState<UpdateStatus>("idle");
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [releaseNotes, setReleaseNotes] = useState<string | null>(null);
  const [releaseDate, setReleaseDate] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);

  const pendingUpdateRef = useRef<Update | null>(null);
  const onUpdateAvailableRef = useRef(onUpdateAvailable);
  onUpdateAvailableRef.current = onUpdateAvailable;

  const checkForUpdates = useCallback(
    async (opts?: { silent?: boolean }): Promise<string | null> => {
      const silent = Boolean(opts?.silent);
      if (!isTauri()) {
        if (!silent) {
          setStatus("unsupported");
          setError(null);
        }
        return null;
      }

      if (!silent) {
        setStatus("checking");
        setError(null);
      }

      try {
        const { check } = await import("@tauri-apps/plugin-updater");
        const update = await check();
        setLastCheckedAt(Date.now());

        if (update) {
          pendingUpdateRef.current = update;
          setAvailableVersion(update.version);
          setReleaseNotes(update.body ?? null);
          setReleaseDate(update.date ?? null);
          setProgress(null);
          setError(null);
          setStatus("available");
          onUpdateAvailableRef.current?.(update.version);
          return update.version;
        }

        pendingUpdateRef.current = null;
        setAvailableVersion(null);
        setReleaseNotes(null);
        setReleaseDate(null);
        setProgress(null);
        setStatus("up-to-date");
        return null;
      } catch (err) {
        if (silent) {
          setStatus("idle");
        } else {
          setStatus("error");
          setError(formatError(err));
        }
        return null;
      }
    },
    [],
  );

  const downloadAndInstall = useCallback(async (): Promise<void> => {
    const update = pendingUpdateRef.current;
    if (!update) return;

    setStatus("downloading");
    setError(null);
    setProgress({ downloaded: 0, total: null, percent: 0 });

    let downloaded = 0;
    let total: number | null = null;

    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? null;
          setProgress({ downloaded: 0, total, percent: total ? 0 : null });
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          const percent =
            total && total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : null;
          setProgress({ downloaded, total, percent });
        } else if (event.event === "Finished") {
          setProgress({ downloaded, total, percent: 100 });
        }
      });
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setError(formatError(err));
    }
  }, []);

  const restartToApply = useCallback(async (): Promise<void> => {
    const { relaunch } = await import("@tauri-apps/plugin-process");
    await relaunch();
  }, []);

  useEffect(() => {
    if (!checkOnMount || !isRealTauriRuntime()) return;
    const timer = window.setTimeout(() => {
      void checkForUpdates({ silent: true });
    }, STARTUP_CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [checkOnMount, checkForUpdates]);

  return {
    status,
    availableVersion,
    releaseNotes,
    releaseDate,
    error,
    progress,
    lastCheckedAt,
    checkForUpdates,
    downloadAndInstall,
    restartToApply,
  };
}
