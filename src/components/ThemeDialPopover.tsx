import { useEffect, useRef, useCallback } from "react";
import { Sun, Moon, Leaf, X } from "lucide-react";
import type { Theme } from "../hooks/useTheme";
import {
  DEFAULT_PROFILE_TINT,
  DIA_MOOD_PRESETS,
  tintSwatchColor,
  type ProfileTint,
} from "../lib/diaTint";
import { AnimatedPresence } from "./AnimatedPresence";

export interface ThemeDialPopoverProps {
  open: boolean;
  onClose: () => void;
  profileName: string;
  profileEmoji: string;
  tint: ProfileTint;
  onChangeTint: (next: ProfileTint) => void;
  theme: Theme;
  onSelectTheme: (theme: Theme) => void;
}

const WHEEL_SIZE = 144;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const PUCK_RADIUS = 58;

const THEME_OPTIONS: ReadonlyArray<{
  value: Theme;
  label: string;
  Icon: typeof Sun;
}> = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "green", label: "Sage", Icon: Leaf },
];

function wrapHue(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

/**
 * Interactive Dia-inspired circular hue dial & appearance popover.
 * Anchors above the sidebar's pinned ProfileBar via AnimatedPresence.
 */
export function ThemeDialPopover({
  open,
  onClose,
  profileName,
  profileEmoji,
  tint,
  onChangeTint,
  theme,
  onSelectTheme,
}: ThemeDialPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!open) {
      draggingRef.current = false;
      return;
    }

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest("[data-dial-trigger]")) {
        return;
      }
      if (popoverRef.current && target instanceof Node && !popoverRef.current.contains(target)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      draggingRef.current = false;
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const commitHue = useCallback(
    (nextHue: number) => {
      const fromNeutral = tint.intensity === 0 && tint.saturation === 0;
      onChangeTint({
        hue: wrapHue(nextHue),
        saturation: fromNeutral ? DEFAULT_PROFILE_TINT.saturation : tint.saturation,
        intensity: tint.intensity === 0 ? 45 : tint.intensity,
      });
    },
    [onChangeTint, tint],
  );

  const updateHueFromClientPoint = useCallback(
    (clientX: number, clientY: number, wheelEl: HTMLElement) => {
      const rect = wheelEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
      commitHue(angle);
    },
    [commitHue],
  );

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateHueFromClientPoint(e.clientX, e.clientY, e.currentTarget);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateHueFromClientPoint(e.clientX, e.clientY, e.currentTarget);
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handleWheelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      delta = 5;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      delta = -5;
    } else {
      return;
    }
    e.preventDefault();
    commitHue(tint.hue + delta);
  };

  const swatchColor = tintSwatchColor(tint, theme);
  const puckAngleRad = ((tint.hue - 90) * Math.PI) / 180;
  const puckX = WHEEL_CENTER + PUCK_RADIUS * Math.cos(puckAngleRad);
  const puckY = WHEEL_CENTER + PUCK_RADIUS * Math.sin(puckAngleRad);
  const puckColor = tint.intensity === 0 ? swatchColor : `hsl(${tint.hue}, 82%, 58%)`;

  return (
    <AnimatedPresence open={open} origin="bottom left">
      <div
        ref={popoverRef}
        role="dialog"
        aria-label="Customize profile tint"
        className="glass-pop absolute bottom-full left-2 mb-2 z-50 rounded-[22px] p-4 w-[248px] select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-sm leading-none">{profileEmoji}</span>
            <span className="text-xs font-semibold text-text-primary truncate">
              {profileName}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme dial"
            className="glass-pop-close"
          >
            <X size={13} />
          </button>
        </div>

        {/* Circular 144px Hue Wheel */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Profile tint hue"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={tint.hue}
          onPointerDown={handleWheelPointerDown}
          onPointerMove={handleWheelPointerMove}
          onPointerUp={handleWheelPointerUp}
          onPointerCancel={handleWheelPointerUp}
          onKeyDown={handleWheelKeyDown}
          className="relative mx-auto my-2 w-[144px] h-[144px] rounded-full cursor-crosshair touch-none outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {/* Conic gradient ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                "conic-gradient(from 0deg, hsl(0,82%,58%), hsl(60,82%,58%), hsl(120,82%,58%), hsl(180,82%,58%), hsl(240,82%,58%), hsl(300,82%,58%), hsl(360,82%,58%))",
              maskImage: "radial-gradient(circle, transparent 43px, black 44px)",
              WebkitMaskImage: "radial-gradient(circle, transparent 43px, black 44px)",
            }}
          />

          {/* Center glowing medallion */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[72px] h-[72px] rounded-full flex items-center justify-center border border-border"
            style={{
              background:
                tint.intensity > 0
                  ? `radial-gradient(circle, color-mix(in srgb, ${swatchColor} 20%, transparent) 0%, transparent 72%)`
                  : "var(--surface-subtle)",
              boxShadow:
                tint.intensity > 0
                  ? `0 0 22px color-mix(in srgb, ${swatchColor} 27%, transparent), inset 0 1px 0 rgba(255,255,255,0.45)`
                  : "inset 0 1px 0 rgba(255,255,255,0.35)",
            }}
          >
            <span className="text-2xl leading-none">{profileEmoji}</span>
          </div>

          {/* Floating glass puck */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-5 h-5 rounded-full border-2 border-white shadow-md transition-[background-color] duration-150"
            style={{
              left: `${puckX}px`,
              top: `${puckY}px`,
              transform: "translate(-50%, -50%)",
              backgroundColor: puckColor,
              boxShadow: `0 2px 6px rgba(0,0,0,0.28), 0 0 0 1px rgba(0,0,0,0.08)`,
            }}
          />
        </div>

        {/* Intensity slider */}
        <div className="mt-3 mb-3">
          <div className="flex items-center justify-between text-[11px] text-text-muted mb-1">
            <span>Wash intensity</span>
            <span className="tabular-nums font-medium text-text-secondary">
              {tint.intensity}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={tint.intensity}
            aria-label="Tint wash intensity"
            onChange={(e) => {
              const nextIntensity = Number(e.target.value);
              const fromNeutral =
                tint.intensity === 0 && tint.saturation === 0 && nextIntensity > 0;
              onChangeTint({
                ...tint,
                saturation: fromNeutral ? DEFAULT_PROFILE_TINT.saturation : tint.saturation,
                intensity: nextIntensity,
              });
            }}
            className="macos-range w-full"
          />
        </div>

        {/* 7 Mood Presets */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {DIA_MOOD_PRESETS.map((preset) => {
            const isNeutral = preset.tint.intensity === 0;
            const isActive = isNeutral
              ? tint.intensity === 0
              : tint.intensity > 0 &&
                tint.hue === preset.tint.hue &&
                tint.saturation === preset.tint.saturation;
            const dotBg = isNeutral
              ? "linear-gradient(135deg, #d4d4d8, #71717a)"
              : tintSwatchColor(preset.tint, theme);

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChangeTint(preset.tint)}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-medium border transition-all duration-150 hover:-translate-y-px active:scale-95 ${
                  isActive
                    ? "bg-accent-soft text-accent border-accent/30 shadow-2xs"
                    : "border-border text-text-secondary hover:bg-hover-bg"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{
                    background: dotBg,
                    boxShadow: isNeutral
                      ? undefined
                      : `0 0 6px color-mix(in srgb, ${dotBg} 40%, transparent)`,
                  }}
                />
                <span>{preset.name}</span>
              </button>
            );
          })}
        </div>

        {/* Compact 3-way Light / Dark / Sage row */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-surface-subtle border border-border">
          {THEME_OPTIONS.map(({ value, label, Icon }) => {
            const active = theme === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onSelectTheme(value)}
                aria-pressed={active}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-[10px] text-[11px] font-medium transition-all duration-150 active:scale-95 ${
                  active
                    ? "bg-surface text-text-primary shadow-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <Icon size={12} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </AnimatedPresence>
  );
}
