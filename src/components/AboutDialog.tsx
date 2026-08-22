import { FileText } from "lucide-react";
import { memo, useEffect } from "react";
import { AnimatedPresence } from "./AnimatedPresence";

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

const APP_NAME = "CapyEdit";
const APP_VERSION = "0.4.0";
const AUTHOR = "Chatchai Wangwiwattana (หมาก ดิจิทัล)";
const REPO_URL = "https://github.com/redeian/capyedit";
const TAGLINE = "A native, fast Markdown editor built with Tauri.";

export const AboutDialog = memo(function AboutDialog({ open, onClose }: AboutDialogProps) {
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
        <div className="absolute inset-0 bg-black/40 backdrop-blur-md" />

        {/* Apple-style About panel */}
        <div
          className="relative w-[340px] rounded-[22px] bg-[color:var(--surface)] shadow-2xl shadow-black/30 border border-black/10 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top: icon + name + version */}
          <div className="flex flex-col items-center pt-10 pb-4 px-6">
            <div className="w-[76px] h-[76px] rounded-[17px] shadow-lg shadow-accent/20 overflow-hidden">
              <div className="w-full h-full bg-gradient-to-br from-accent to-accent/60 flex items-center justify-center">
                <FileText size={38} className="text-white" strokeWidth={1.6} />
              </div>
            </div>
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
              {TAGLINE}
            </p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="text-[12px] text-accent hover:underline mt-3"
            >
              github.com/redeian/capyedit
            </a>
          </div>

          {/* Footer / copyright */}
          <div className="px-6 pb-4 text-center">
            <p className="text-[10.5px] text-[var(--text-muted)] leading-relaxed">
              {AUTHOR}
              <br />
              2026
            </p>
          </div>
        </div>
      </div>
    </AnimatedPresence>
  );
});
