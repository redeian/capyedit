import { X, FileText, Heart } from "lucide-react";
import { memo, useEffect } from "react";
import { AnimatedPresence } from "./AnimatedPresence";

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

const APP_NAME = "CapyEdit";
const APP_VERSION = "0.4.0";
const AUTHOR = "Chatchai Wangwiwattana";
const AUTHOR_NICK = "หมาก ดิจิทัล";
const REPO_URL = "https://github.com/redeian/capyedit";

const TECH: string[] = [
  "Tauri 2",
  "React 19",
  "TipTap / ProseMirror",
  "highlight.js",
  "Tailwind CSS",
  "Mermaid",
];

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
        <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />

        {/* Modal */}
        <div
          className="relative glass-pop rounded-2xl w-[380px] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="glass-pop-header">
            <h2 className="glass-pop-title">About {APP_NAME}</h2>
            <button onClick={onClose} className="glass-pop-close" title="Close (Esc)">
              <X size={16} />
            </button>
          </div>

          <div className="p-6 flex flex-col items-center text-center">
            {/* App icon */}
            <div className="w-16 h-16 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center mb-4">
              <FileText size={32} className="text-accent" />
            </div>

            <h3 className="text-xl font-semibold text-text-primary">{APP_NAME}</h3>
            <p className="text-xs text-text-muted mt-0.5">Version {APP_VERSION}</p>

            <p className="text-[13px] text-text-primary leading-relaxed mt-4">
              A native, fast Markdown editor that feels like writing in a rich text
              document — with highlighted code/data support, AI assistance, and
              presentation mode.
            </p>

            {/* Author */}
            <div className="w-full mt-5 rounded-xl bg-black/5 border border-border p-3 text-left">
              <div className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">Author</div>
              <div className="text-sm font-medium text-text-primary mt-1">{AUTHOR}</div>
              <div className="text-xs text-text-muted">{AUTHOR_NICK}</div>
            </div>

            {/* Built with */}
            <div className="w-full mt-3 rounded-xl bg-black/5 border border-border p-3">
              <div className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">Built with</div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {TECH.map((t) => (
                  <span key={t} className="text-[11px] px-2 py-0.5 rounded-full bg-accent/10 text-accent font-medium">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Repository */}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-accent hover:underline mt-4 flex items-center gap-1"
            >
              <Heart size={12} /> GitHub · redeian/capyedit
            </a>
          </div>

          <div className="px-6 py-3 border-t border-border text-[11px] text-text-muted text-center">
            © 2026 {AUTHOR} ({AUTHOR_NICK})
          </div>
        </div>
      </div>
    </AnimatedPresence>
  );
});
