import { memo } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Download,
  RotateCcw,
  ExternalLink,
  Globe,
  Code2,
  FileText,
  Bug,
  Heart,
} from "lucide-react";
import type { UseAutoUpdateReturn } from "../hooks/useAutoUpdate";
import {
  APP_NAME,
  APP_VERSION,
  APP_TAGLINE,
  APP_AUTHOR,
  APP_LICENSE,
  APP_URLS,
} from "../lib/appMeta";

interface AboutSectionProps {
  autoUpdate?: UseAutoUpdateReturn;
}

const RESOURCE_LINKS: ReadonlyArray<{
  label: string;
  description: string;
  href: string;
  icon: typeof Globe;
}> = [
  {
    label: "Official Website",
    description: "redeian.github.io/capyedit",
    href: APP_URLS.website,
    icon: Globe,
  },
  {
    label: "GitHub Repository",
    description: "Source code & documentation",
    href: APP_URLS.repo,
    icon: Code2,
  },
  {
    label: "Releases & Changelog",
    description: "Version history & downloads",
    href: APP_URLS.releases,
    icon: FileText,
  },
  {
    label: "Report an Issue",
    description: "Bugs & feature requests",
    href: APP_URLS.issues,
    icon: Bug,
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AboutSection = memo(function AboutSection({ autoUpdate }: AboutSectionProps) {
  const status = autoUpdate?.status ?? "unsupported";
  const availableVersion = autoUpdate?.availableVersion ?? null;
  const releaseNotes = autoUpdate?.releaseNotes ?? null;
  const error = autoUpdate?.error ?? null;
  const progress = autoUpdate?.progress ?? null;
  const lastCheckedAt = autoUpdate?.lastCheckedAt ?? null;

  const isChecking = status === "checking";
  const isDownloading = status === "downloading";

  return (
    <section className="space-y-6">
      {/* App Header Card */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="p-6 flex items-center gap-5">
          <img
            src="/app-icon.png"
            alt={`${APP_NAME} logo`}
            className="w-16 h-16 rounded-2xl shadow-md shadow-black/15 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-text-primary tracking-tight">
                {APP_NAME}
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-soft text-accent tabular-nums">
                v{APP_VERSION}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium border border-border bg-surface-subtle text-text-muted">
                {APP_LICENSE} License
              </span>
            </div>
            <p className="text-sm text-text-muted mt-1.5 leading-relaxed">
              {APP_TAGLINE}
            </p>
          </div>
        </div>
      </div>

      {/* Software Updates Card */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-4">
          <div>
            <h4 className="text-sm font-semibold text-text-primary">Software Updates</h4>
            <p className="text-xs text-text-muted mt-0.5">
              Installed version: <span className="font-mono text-text-primary">v{APP_VERSION}</span>
              {lastCheckedAt && status !== "checking" && (
                <span className="ml-2">
                  · Checked {new Date(lastCheckedAt).toLocaleTimeString()}
                </span>
              )}
            </p>
          </div>

          <div className="shrink-0">
            {status === "ready" ? (
              <button
                type="button"
                onClick={() => void autoUpdate?.restartToApply()}
                className="px-3.5 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 active:scale-[0.97] cursor-pointer"
              >
                <RotateCcw size={14} />
                <span>Restart Now</span>
              </button>
            ) : status === "available" ? (
              <button
                type="button"
                onClick={() => void autoUpdate?.downloadAndInstall()}
                className="px-3.5 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 active:scale-[0.97] cursor-pointer"
              >
                <Download size={14} />
                <span>Download &amp; Install</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isChecking || isDownloading || !autoUpdate}
                onClick={() => void autoUpdate?.checkForUpdates()}
                className="px-3.5 py-2 rounded-lg border border-border bg-surface-subtle text-text-primary text-xs font-medium hover:bg-hover-bg transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.97] cursor-pointer"
              >
                <RefreshCw size={14} className={isChecking ? "animate-spin" : ""} />
                <span>{isChecking ? "Checking…" : "Check for Updates"}</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-5 space-y-3">
          {status === "up-to-date" && (
            <div className="flex items-center gap-2 text-xs text-green-600 font-medium">
              <CheckCircle2 size={15} />
              <span>You’re up to date (v{APP_VERSION}).</span>
            </div>
          )}

          {status === "checking" && (
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <Loader2 size={15} className="animate-spin text-accent" />
              <span>Checking GitHub Releases for updates…</span>
            </div>
          )}

          {status === "available" && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                <Download size={15} />
                <span>Update available: v{availableVersion}</span>
              </div>
              {releaseNotes && (
                <div className="rounded-xl border border-border bg-surface-subtle p-3 max-h-36 overflow-y-auto">
                  <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wide mb-1">
                    Release notes
                  </p>
                  <p className="text-xs text-text-primary whitespace-pre-wrap leading-relaxed">
                    {releaseNotes}
                  </p>
                </div>
              )}
            </div>
          )}

          {status === "downloading" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-text-muted">
                <span className="flex items-center gap-1.5">
                  <Loader2 size={14} className="animate-spin text-accent" />
                  <span>Downloading v{availableVersion ?? "update"}…</span>
                </span>
                <span className="tabular-nums font-medium text-text-primary">
                  {progress?.percent !== null && progress?.percent !== undefined
                    ? `${progress.percent}%`
                    : progress
                      ? formatBytes(progress.downloaded)
                      : "0%"}
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-subtle overflow-hidden border border-border">
                <div
                  className="h-full bg-accent transition-all duration-150"
                  style={{ width: `${progress?.percent ?? 15}%` }}
                />
              </div>
            </div>
          )}

          {status === "ready" && (
            <div className="flex items-center gap-2 text-xs font-medium text-green-600">
              <CheckCircle2 size={15} />
              <span>
                Update v{availableVersion} installed. Restart {APP_NAME} to apply.
              </span>
            </div>
          )}

          {status === "error" && (
            <div className="flex items-start gap-2 rounded-xl bg-red-500/10 border border-red-500/25 p-3">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-500" />
              <p className="text-xs text-red-500 break-words">
                {error ?? "Failed to check for updates."}
              </p>
            </div>
          )}

          {status === "unsupported" && (
            <p className="text-xs text-text-muted">
              In-app auto-updates are available in the native desktop app. View the latest builds on{" "}
              <a
                href={APP_URLS.releases}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                GitHub Releases
              </a>
              .
            </p>
          )}

          {status === "idle" && (
            <p className="text-xs text-text-muted">
              Updates are signed and delivered via GitHub Releases. Click{" "}
              <strong className="text-text-primary font-medium">Check for Updates</strong> to check manually.
            </p>
          )}
        </div>
      </div>

      {/* Links & Resources Grid */}
      <div className="space-y-3">
        <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wide px-1">
          Links &amp; Resources
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {RESOURCE_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="group rounded-xl border border-border bg-surface p-3.5 flex items-center gap-3 hover:border-accent/50 hover:bg-hover-bg transition-colors"
              >
                <div className="w-9 h-9 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <Icon size={17} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-text-primary flex items-center gap-1">
                    <span className="truncate">{item.label}</span>
                    <ExternalLink
                      size={12}
                      className="text-text-muted opacity-60 group-hover:opacity-100 shrink-0"
                    />
                  </div>
                  <div className="text-xs text-text-muted truncate">{item.description}</div>
                </div>
              </a>
            );
          })}
        </div>
      </div>

      {/* Creator & Credits Card */}
      <div className="rounded-2xl border border-border bg-surface p-5 space-y-3 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold text-text-muted uppercase tracking-wide">
          <Heart size={13} className="text-accent" />
          <span>Creator &amp; Credits</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-text-primary">{APP_AUTHOR}</div>
            <div className="text-xs text-text-muted mt-0.5">
              © 2026 · Tauri 2 · React 19 · TipTap · Local Ollama
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={APP_URLS.author}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg border border-border bg-surface-subtle text-xs font-medium text-accent hover:bg-hover-bg transition-colors"
            >
              chatchaiwang.com
            </a>
            <a
              href={APP_URLS.academy}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg border border-border bg-surface-subtle text-xs font-medium text-accent hover:bg-hover-bg transition-colors"
            >
              markdigitalacademy.com
            </a>
          </div>
        </div>
      </div>
    </section>
  );
});
