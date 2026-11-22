import { useEffect, useRef, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { Theme } from "../hooks/useTheme";
import {
  DEFAULT_PROFILE_TINT,
  DIA_MOOD_PRESETS,
  tintSwatchColor,
  type ProfileTint,
} from "../lib/diaTint";
import type { WorkspaceProfile } from "../lib/workspaceFs";
import { AnimatedPresence } from "./AnimatedPresence";
import { ThemeDialPopover } from "./ThemeDialPopover";

export interface ProfileBarProps {
  profiles: WorkspaceProfile[];
  activeProfile: WorkspaceProfile | null;
  theme: Theme;
  onSelectTheme: (theme: Theme) => void;
  onSwitchProfile: (profileId: string) => void | Promise<void>;
  onCreateProfile: (input: { name: string; emoji?: string; tint?: ProfileTint }) => void | Promise<unknown>;
  onUpdateProfile: (profileId: string, patch: { name?: string; emoji?: string; tint?: ProfileTint }) => void | Promise<void>;
  onDeleteProfile: (profileId: string) => void | Promise<boolean | void>;
  onChangeTint: (tint: ProfileTint) => void;
}

const PROFILE_EMOJIS = ["✨", "🌿", "🔥", "🌊", "🦊", "🎨", "📚", "🚀"] as const;

type ProfilePopoverMode = "closed" | "create" | "manage";

/**
 * Pinned bottom sidebar dock for switching workspace profiles, creating/editing
 * profiles, and opening the Dia circular ThemeDialPopover.
 */
export function ProfileBar({
  profiles,
  activeProfile,
  theme,
  onSelectTheme,
  onSwitchProfile,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onChangeTint,
}: ProfileBarProps) {
  const [dialOpen, setDialOpen] = useState(false);
  const [profileMode, setProfileMode] = useState<ProfilePopoverMode>("closed");
  const [displayedProfileMode, setDisplayedProfileMode] = useState<"create" | "manage">("create");
  const [draftName, setDraftName] = useState("");
  const [draftEmoji, setDraftEmoji] = useState<string>(PROFILE_EMOJIS[0]);
  const [draftTint, setDraftTint] = useState<ProfileTint>(DEFAULT_PROFILE_TINT);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const profilePopoverRef = useRef<HTMLDivElement>(null);
  const submittingRef = useRef(false);

  const activeTint = activeProfile?.tint ?? DEFAULT_PROFILE_TINT;
  const activeSwatch = tintSwatchColor(activeTint, theme);
  const siblingProfiles = profiles.filter((p) => p.id !== activeProfile?.id);

  useEffect(() => {
    if (profileMode === "closed") return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest("[data-profile-trigger]")) {
        return;
      }
      if (profilePopoverRef.current && target instanceof Node && !profilePopoverRef.current.contains(target)) {
        setProfileMode("closed");
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProfileMode("closed");
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileMode]);

  const openCreatePopover = () => {
    setDialOpen(false);
    if (profileMode === "create") {
      setProfileMode("closed");
      return;
    }
    setDraftName("");
    setDraftEmoji(PROFILE_EMOJIS[0]);
    setDraftTint(DEFAULT_PROFILE_TINT);
    setDisplayedProfileMode("create");
    setProfileMode("create");
  };

  const openManagePopover = () => {
    if (!activeProfile) return;
    setDialOpen(false);
    if (profileMode === "manage") {
      setProfileMode("closed");
      return;
    }
    setDraftName(activeProfile.name);
    setDraftEmoji(activeProfile.emoji || PROFILE_EMOJIS[0]);
    setDraftTint(activeProfile.tint);
    setDisplayedProfileMode("manage");
    setProfileMode("manage");
  };

  const toggleDial = () => {
    setProfileMode("closed");
    setDialOpen((prev) => !prev);
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const trimmed = draftName.trim();
    if (!trimmed) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (profileMode === "create") {
        await onCreateProfile({
          name: trimmed,
          emoji: draftEmoji,
          tint: draftTint,
        });
      } else if (profileMode === "manage" && activeProfile) {
        await onUpdateProfile(activeProfile.id, {
          name: trimmed,
          emoji: draftEmoji,
          tint: draftTint,
        });
      }
      setProfileMode("closed");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleDeleteActiveProfile = async () => {
    if (submittingRef.current) return;
    if (!activeProfile || profiles.length <= 1) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onDeleteProfile(activeProfile.id);
      setProfileMode("closed");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="px-2.5 py-2 border-t border-border flex items-center gap-1.5 relative">
      {/* Active profile chip */}
      {activeProfile && (
        <button
          type="button"
          data-profile-trigger="true"
          onClick={openManagePopover}
          aria-label={`Manage profile ${activeProfile.name}`}
          title={`Manage ${activeProfile.name}`}
          className="flex items-center gap-1.5 min-w-0 max-w-[116px] px-2 py-1 rounded-full bg-accent-soft text-accent text-xs font-medium hover:opacity-90 hover:scale-[1.03] active:scale-95 transition-all duration-150 shrink-0"
        >
          <span className="leading-none shrink-0">{activeProfile.emoji}</span>
          <span className="truncate">{activeProfile.name}</span>
        </button>
      )}

      {/* Sibling profile dot buttons */}
      <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
        {siblingProfiles.map((profile) => {
          const swatch = tintSwatchColor(profile.tint, theme);
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => onSwitchProfile(profile.id)}
              title={profile.name}
              aria-label={`Switch to ${profile.name}`}
              className="w-6 h-6 rounded-full flex items-center justify-center text-xs border border-border hover:bg-hover-bg hover:scale-110 hover:-translate-y-0.5 active:scale-95 transition-all duration-150 ease-[var(--ease-bounce)] shrink-0"
              style={{
                boxShadow: `inset 0 0 0 1.5px color-mix(in srgb, ${swatch} 27%, transparent)`,
              }}
            >
              <span className="leading-none">{profile.emoji}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1" />

      {/* Create profile button */}
      <button
        type="button"
        data-profile-trigger="true"
        onClick={openCreatePopover}
        aria-label="Create profile"
        title="Create profile"
        className="w-6 h-6 rounded-full flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-hover-bg hover:rotate-90 active:scale-90 transition-all duration-200 ease-[var(--ease-spring)] shrink-0"
      >
        <Plus size={14} />
      </button>

      {/* Glowing circular Theme Dial orb */}
      <button
        type="button"
        data-dial-trigger="true"
        onClick={toggleDial}
        aria-label="Customize profile tint"
        title="Customize profile tint"
        aria-expanded={dialOpen}
        className={`w-6 h-6 rounded-full shrink-0 border border-white/70 transition-all duration-200 ease-[var(--ease-bounce)] hover:scale-110 active:scale-95 ${
          dialOpen ? "scale-110 rotate-45 ring-2 ring-accent/40" : ""
        }`}
        style={{
          background:
            activeTint.intensity > 0
              ? `radial-gradient(circle at 30% 30%, #ffffff99 0%, ${activeSwatch} 55%, ${activeSwatch} 100%)`
              : "conic-gradient(from 0deg, hsl(0,82%,64%), hsl(90,82%,60%), hsl(180,82%,58%), hsl(270,82%,64%), hsl(360,82%,64%))",
          boxShadow:
            activeTint.intensity > 0
              ? `0 0 10px color-mix(in srgb, ${activeSwatch} 40%, transparent), inset 0 1px 1px rgba(255,255,255,0.5)`
              : "0 1px 4px rgba(0,0,0,0.18), inset 0 1px 1px rgba(255,255,255,0.5)",
        }}
      />

      {/* New / Manage Profile Popover */}
      <AnimatedPresence open={profileMode !== "closed"} origin="bottom left">
        <div
          ref={profilePopoverRef}
          role="dialog"
          aria-label={displayedProfileMode === "manage" ? "Manage profile" : "New profile"}
          className="glass-pop absolute bottom-full left-2 mb-2 z-50 rounded-[20px] p-3.5 w-[240px]"
        >
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold text-text-primary">
              {displayedProfileMode === "manage" ? "Manage Profile" : "New Profile"}
            </span>
            <button
              type="button"
              onClick={() => setProfileMode("closed")}
              aria-label="Close profile popover"
              className="glass-pop-close"
            >
              <X size={13} />
            </button>
          </div>

          <form onSubmit={handleSubmitProfile} className="space-y-3">
            <input
              type="text"
              aria-label="Profile name"
              placeholder="Profile name"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="glass-pop-input"
              autoFocus
            />

            {/* 8 Emoji chips */}
            <div className="grid grid-cols-4 gap-1.5">
              {PROFILE_EMOJIS.map((emoji) => {
                const selected = draftEmoji === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setDraftEmoji(emoji)}
                    aria-pressed={selected}
                    className={`h-7 rounded-lg flex items-center justify-center text-sm border transition-all duration-150 hover:scale-110 active:scale-95 ${
                      selected
                        ? "bg-accent-soft border-accent/40 scale-105"
                        : "border-border hover:bg-hover-bg"
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>

            {/* Preset color dots */}
            <div className="flex items-center justify-between gap-1">
              {DIA_MOOD_PRESETS.map((preset) => {
                const isNeutral = preset.tint.intensity === 0;
                const dotColor = isNeutral
                  ? "linear-gradient(135deg, #d4d4d8, #71717a)"
                  : tintSwatchColor(preset.tint, theme);
                const selected = isNeutral
                  ? draftTint.intensity === 0
                  : draftTint.intensity > 0 && draftTint.hue === preset.tint.hue;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDraftTint(preset.tint)}
                    aria-label={`Select ${preset.name} tint`}
                    title={preset.name}
                    className={`w-5 h-5 rounded-full transition-transform duration-150 ease-[var(--ease-bounce)] ${
                      selected ? "scale-115 ring-2 ring-accent ring-offset-1" : "hover:scale-110 active:scale-95"
                    }`}
                    style={{ background: dotColor }}
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {displayedProfileMode === "manage" && profiles.length > 1 ? (
                <button
                  type="button"
                  onClick={handleDeleteActiveProfile}
                  disabled={isSubmitting}
                  aria-label="Delete profile"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-red-500 hover:bg-red-500/10 disabled:opacity-40 transition-colors"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={isSubmitting || !draftName.trim()}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-accent text-white disabled:opacity-40 transition-opacity"
              >
                {displayedProfileMode === "manage" ? "Save" : "Create"}
              </button>
            </div>
          </form>
        </div>
      </AnimatedPresence>

      {/* Dia circular Theme Dial Popover */}
      <ThemeDialPopover
        open={dialOpen}
        onClose={() => setDialOpen(false)}
        profileName={activeProfile?.name ?? "Default"}
        profileEmoji={activeProfile?.emoji ?? "✨"}
        tint={activeTint}
        onChangeTint={onChangeTint}
        theme={theme}
        onSelectTheme={onSelectTheme}
      />
    </div>
  );
}
