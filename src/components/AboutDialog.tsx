import { memo, useEffect } from "react";
import { AnimatedPresence } from "./AnimatedPresence";
import { APP_NAME, APP_VERSION, APP_AUTHOR, APP_TAGLINE, APP_URLS } from "../lib/appMeta";

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenAboutPage?: () => void;
}

export const AboutDialog = memo(function AboutDialog({
  open,
  onClose,
  onOpenAboutPage,
}: AboutDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  return (
    <AnimatedPresence open={open} origin="center">
      <div className="fixed inset-0 z-[60] flex items-center justify-center" onClick={onClose}>
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/30 backdrop-blur-md" />

        {/* Apple-style About panel */}
        <div
          className="relative w-[340px] rounded-[22px] glass-pop overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top: app logo + name + version */}
          <div className="flex flex-col items-center pt-9 pb-4 px-6">
            <img
              src="/app-icon.png"
              alt={`${APP_NAME} logo`}
              className="w-[80px] h-[80px] rounded-[18px] shadow-lg shadow-black/20"
            />
            <h3 className="text-[21px] font-semibold text-[var(--text-primary)] mt-4 tracking-tight">
              {APP_NAME}
            </h3>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">Version {APP_VERSION}</p>
          </div>

          {/* Divider */}
          <div className="mx-6 border-t border-[var(--border)]" />

          {/* Info */}
          <div className="flex flex-col items-center px-6 py-5">
            <p className="text-[13px] leading-relaxed text-[var(--text-primary)] text-center">
              {APP_TAGLINE}
            </p>
            <a
              href={APP_URLS.repo}
              target="_blank"
              rel="noreferrer"
              className="text-[12px] text-accent hover:underline mt-3"
            >
              github.com/redeian/capyedit
            </a>
            <div className="flex items-center justify-center gap-2 mt-2 text-[11.5px] text-[var(--text-muted)]">
              <a
                href={APP_URLS.author}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                chatchaiwang.com
              </a>
              <span aria-hidden="true">·</span>
              <a
                href={APP_URLS.academy}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                markdigitalacademy.com
              </a>
            </div>
            {onOpenAboutPage && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAboutPage();
                }}
                className="mt-4 px-3.5 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--hover-bg)] transition-colors cursor-pointer"
              >
                About &amp; Check for Updates…
              </button>
            )}
          </div>

          {/* Footer / copyright */}
          <div className="px-6 pb-4 text-center">
            <p className="text-[10.5px] text-[var(--text-muted)] leading-relaxed">
              {APP_AUTHOR}
              <br />
              2026
            </p>
          </div>
        </div>
      </div>
    </AnimatedPresence>
  );
});
