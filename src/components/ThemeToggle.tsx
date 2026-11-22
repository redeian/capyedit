import { memo } from "react";
import { Sun, Moon, Leaf } from "lucide-react";
import type { Theme } from "../hooks/useTheme";

interface ThemeToggleProps {
  theme: Theme;
  onToggle: () => void;
}

const NEXT_THEME: Record<Theme, Theme> = {
  light: "dark",
  dark: "green",
  green: "light",
};

export const ThemeToggle = memo(function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const next = NEXT_THEME[theme];
  return (
    <button
      onClick={onToggle}
      className="p-2 rounded-lg hover:bg-hover-bg transition-colors active:scale-[0.97]"
      title={`Switch to ${next} theme`}
    >
      {theme === "light" ? <Moon size={16} /> : theme === "dark" ? <Leaf size={16} /> : <Sun size={16} />}
    </button>
  );
});
