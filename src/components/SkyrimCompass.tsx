import React from "react";

export interface SkyrimCompassProps {
  documentTitle?: string;
  locationName?: string;
  realm?: string;
  visible?: boolean;
}

/**
 * Skyrim Compass & Location HUD Component
 *
 * Recreates the iconic Skyrim navigation compass bar and discovery banner:
 * - Horizontal compass bar with ticks and cardinal points (N, NE, E, SE, S, SW, W, NW)
 * - Centered glowing Skyrim diamond quest objective marker
 * - Location title and document quest banner with Elder Scrolls aesthetic
 *   (small-caps, letter-spacing, subtle Nordic ornament dividers, atmospheric glow)
 * - Smooth fade transition when visible
 */
export const SkyrimCompass: React.FC<SkyrimCompassProps> = ({
  documentTitle = "Untitled",
  locationName = "Skyrim",
  realm,
  visible = true,
}) => {
  // Heading marks across the 360 compass ribbon
  const headings = [
    { label: "W", angle: 0, isMajor: true },
    { label: "NW", angle: 45, isMajor: false },
    { label: "N", angle: 90, isMajor: true },
    { label: "NE", angle: 135, isMajor: false },
    { label: "E", angle: 180, isMajor: true },
    { label: "SE", angle: 225, isMajor: false },
    { label: "S", angle: 270, isMajor: true },
    { label: "SW", angle: 315, isMajor: false },
  ];

  // Generate intermediate minor ticks between headings
  // We place 4 small ticks between each 45-degree heading mark
  const ticks = Array.from({ length: 32 }, (_, i) => i * (360 / 32));

  return (
    <div
      data-testid="skyrim-compass-hud"
      className={`fixed top-4 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center select-none pointer-events-none transition-all duration-700 ease-out ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-3 pointer-events-none"
      }`}
      style={{
        fontFamily: "'Cinzel', 'Trajan Pro', 'Palatino Linotype', 'Book Antiqua', Georgia, serif",
      }}
    >
      {/* ── Main Compass Bar Container ── */}
      <div className="relative w-[28rem] max-w-[88vw] h-8 flex flex-col items-center justify-center">
        {/* Ambient Dark Gradient Vignette Backing */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(10, 15, 24, 0.85) 0%, rgba(10, 15, 24, 0.5) 60%, transparent 100%)",
            backdropFilter: "blur(4px)",
            WebkitBackdropFilter: "blur(4px)",
          }}
        />

        {/* Top Nordic Border line with tapered ends */}
        <div
          className="absolute top-0 left-3 right-3 h-[1px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(212, 197, 169, 0.25) 20%, rgba(240, 230, 210, 0.7) 50%, rgba(212, 197, 169, 0.25) 80%, transparent 100%)",
          }}
        />

        {/* Compass Horizon Marks Container */}
        <div className="relative w-full h-6 flex items-center justify-center overflow-hidden px-4">
          {/* Subtle center marker triangle on top rail */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[3px] border-x-transparent border-t-[4px] border-t-[#dfcfb0] drop-shadow-[0_0_3px_rgba(230,215,185,0.7)] z-10" />

          {/* Compass Ribbon viewport */}
          <div className="relative w-full h-full flex items-center justify-between text-[#dfcfb0]">
            {/* Intermediate ticks */}
            {ticks.map((deg) => (
              <div
                key={`tick-${deg}`}
                className="skyrim-compass-tick w-[1px] bg-[#dfcfb0]/30 shrink-0"
                style={{
                  height: deg % 45 === 0 ? "8px" : "4px",
                  opacity: deg % 90 === 0 ? 0.75 : deg % 45 === 0 ? 0.45 : 0.2,
                }}
              />
            ))}

            {/* Cardinal and Intercardinal Direction Labels */}
            <div className="absolute inset-0 flex items-center justify-between px-2 text-[10px] font-bold tracking-wider">
              {headings.map((h) => (
                <span
                  key={h.label}
                  className={`transition-colors drop-shadow-[0_0_4px_rgba(0,0,0,0.9)] ${
                    h.isMajor
                      ? "text-[#f3e8d2] text-[11px] font-semibold drop-shadow-[0_0_3px_rgba(240,230,210,0.5)]"
                      : "text-[#c2b294]/70 text-[9px]"
                  }`}
                >
                  {h.label}
                </span>
              ))}
            </div>

            {/* Active Quest Marker: Skyrim Glowing Diamond */}
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center"
              aria-label={`Current Objective: ${documentTitle}`}
              title={`Current Objective: ${documentTitle}`}
            >
              <div className="relative w-3 h-3 flex items-center justify-center animate-pulse">
                {/* Outer glowing diamond aura */}
                <div
                  className="absolute w-2.5 h-2.5 rotate-45 border border-[#e6d7b9]/90"
                  style={{
                    backgroundColor: "rgba(230, 215, 185, 0.25)",
                    boxShadow: "0 0 6px rgba(240, 230, 200, 0.8), inset 0 0 3px rgba(240, 230, 200, 0.4)",
                  }}
                />
                {/* Center solid core */}
                <div className="w-1 h-1 bg-[#fff8e7] rotate-45 shadow-[0_0_4px_#fff]" />
                {/* Skyrim quest pip arrow indicator */}
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[2px] border-x-transparent border-t-[3px] border-t-[#fff8e7]" />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Nordic Border line with tapered ends */}
        <div
          className="absolute bottom-0 left-3 right-3 h-[1px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(212, 197, 169, 0.25) 20%, rgba(240, 230, 210, 0.7) 50%, rgba(212, 197, 169, 0.25) 80%, transparent 100%)",
          }}
        />
      </div>

      {/* ── Location Discovery Title Banner ── */}
      <div className="mt-0.5 flex flex-col items-center gap-0 max-w-[24rem] px-3">
        {/* Discovery location text */}
        <div className="flex items-center gap-2">
          {/* Left Nordic Wing Divider */}
          <div
            className="skyrim-nordic-divider w-8 h-[1px]"
            style={{
              background:
                "linear-gradient(90deg, transparent 0%, rgba(223, 207, 176, 0.65) 100%)",
            }}
          />
          <span
            className="text-[11px] tracking-[0.22em] font-medium uppercase text-[#eedcb8] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
            style={{
              letterSpacing: "0.22em",
              textShadow: "0 0 8px rgba(240, 225, 190, 0.35), 0 1px 3px rgba(0, 0, 0, 0.9)",
            }}
          >
            {locationName}{realm ? ` — ${realm}` : ""}
          </span>
          {/* Right Nordic Wing Divider */}
          <div
            className="skyrim-nordic-divider w-8 h-[1px]"
            style={{
              background:
                "linear-gradient(90deg, rgba(223, 207, 176, 0.65) 0%, transparent 100%)",
            }}
          />
        </div>

        {/* Active Quest / Document Subtitle */}
        {documentTitle && (
          <div className="flex items-center gap-1 text-[9.5px] text-[#c2b294]/75 tracking-[0.14em] uppercase">
            <span className="inline-block w-1 h-1 rotate-45 bg-[#d4c5a9]/60" />
            <span className="truncate max-w-[16rem] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {documentTitle}
            </span>
            <span className="inline-block w-1 h-1 rotate-45 bg-[#d4c5a9]/60" />
          </div>
        )}
      </div>
    </div>
  );
};

export default SkyrimCompass;
