import React from "react";

export interface SkyrimFiligreeProps {
  className?: string;
}

/**
 * Authentic Elder Scrolls Nordic filigree corner bracket ornament.
 * Detailed iron/bronze flourishes with Celtic/Nordic interlocking knots and diamond rivets.
 */
export const SkyrimFiligreeCorner: React.FC<{
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  className?: string;
}> = ({ position, className = "" }) => {
  const rotationClasses = {
    "top-left": "",
    "top-right": "rotate-90 origin-top-right",
    "bottom-right": "rotate-180 origin-bottom-right",
    "bottom-left": "-rotate-90 origin-bottom-left",
  }[position];

  const positionClasses = {
    "top-left": "top-2.5 left-2.5",
    "top-right": "top-2.5 right-2.5",
    "bottom-right": "bottom-2.5 right-2.5",
    "bottom-left": "bottom-2.5 left-2.5",
  }[position];

  return (
    <div
      aria-hidden="true"
      className={`absolute pointer-events-none z-20 text-[#6a563f] select-none ${positionClasses} ${rotationClasses} ${className}`}
    >
      <svg
        width="44"
        height="44"
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="opacity-75 drop-shadow-[0_1px_1px_rgba(255,255,255,0.4)]"
      >
        {/* Outer Corner Angle Lines */}
        <path
          d="M 2 42 L 2 6 C 2 3.79 3.79 2 6 2 L 42 2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Inner parallel accent */}
        <path
          d="M 6 36 L 6 9 C 6 7.34 7.34 6 9 6 L 36 6"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="2 2"
          strokeOpacity="0.7"
        />
        {/* Corner Diamond Medallion */}
        <rect
          x="12"
          y="12"
          width="7"
          height="7"
          transform="rotate(45 15.5 15.5)"
          fill="#3d3023"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="15.5" cy="15.5" r="1.5" fill="#c4ad8b" />
        {/* Celtic knot scroll flourish */}
        <path
          d="M 2 24 C 8 22 14 20 18 16 C 20 14 22 8 24 2"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <circle cx="6" cy="2" r="1.5" fill="currentColor" />
        <circle cx="2" cy="6" r="1.5" fill="currentColor" />
        <path
          d="M 28 4 C 25 10 21 15 15 21 C 10 25 4 28 2 28"
          stroke="currentColor"
          strokeWidth="0.8"
          strokeOpacity="0.6"
        />
      </svg>
    </div>
  );
};

export default SkyrimFiligreeCorner;
