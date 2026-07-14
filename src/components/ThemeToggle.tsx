import { memo } from "react";
import { Sun, Leaf } from "lucide-react";

interface ThemeToggleProps {
  theme: "light" | "green";
  onToggle: () => void;
}

export const ThemeToggle = memo(function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  return (
    <button
      onClick={onToggle}
      className="p-2 rounded-md hover:bg-black/5 transition-colors active:scale-[0.97]"
      title={`Switch to ${theme === "light" ? "green" : "light"} theme`}
    >
      {theme === "light" ? <Leaf size={18} /> : <Sun size={18} />}
    </button>
  );
});
