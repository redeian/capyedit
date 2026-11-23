import { useEffect, useState, forwardRef, Children, cloneElement } from "react";

interface AnimatedPresenceProps extends React.HTMLAttributes<HTMLElement> {
  open: boolean;
  origin?: string;
  duration?: number;
  variant?: "pop" | "fade";
}

/**
 * Apple-style popover presence wrapper.
 *
 * - `"pop"` (default): scales from 0.92 → 1 on enter and 1 → 0.96 on exit from `origin`.
 * - `"fade"`: pure opacity crossfade (used by larger centered panels like Settings).
 *
 * The animation class is applied directly to the child element rather than to
 * an extra wrapper div, so the child's own positioning (fixed/absolute) and
 * z-index stay intact.
 */
export const AnimatedPresence = forwardRef<HTMLElement, AnimatedPresenceProps>(
  function AnimatedPresence(
    { open, origin = "center", duration = 180, variant = "pop", className = "", style, children, ...rest },
    ref,
  ) {
    const [mounted, setMounted] = useState(open);
    const [exiting, setExiting] = useState(false);

    useEffect(() => {
      let t: ReturnType<typeof setTimeout>;
      if (open) {
        setMounted(true);
        setExiting(false);
      } else {
        setExiting(true);
        t = setTimeout(() => setMounted(false), duration);
      }
      return () => clearTimeout(t);
    }, [open, duration]);

    if (!mounted) return null;

    const child = Children.only(children) as React.ReactElement<any>;
    const animatedClass =
      variant === "fade"
        ? exiting
          ? "animate-fade-exit"
          : "animate-fade-enter"
        : exiting
          ? "animate-pop-exit"
          : "animate-pop-enter";

    return cloneElement(child, {
      ref: (node: any) => {
        // Assign to AnimatedPresence ref if provided
        if (typeof ref === "function") {
          ref(node);
        } else if (ref && "current" in ref) {
          (ref as any).current = node;
        }
        // Assign to child's own ref if provided
        const childRef = child.props.ref ?? (child as any).ref;
        if (typeof childRef === "function") {
          childRef(node);
        } else if (childRef && "current" in childRef) {
          (childRef as any).current = node;
        }
      },
      className: [animatedClass, className, child.props.className].filter(Boolean).join(" "),
      style:
        variant === "fade"
          ? { ...child.props.style, ...style }
          : { ...child.props.style, ...style, transformOrigin: origin },
      ...rest,
    });
  },
);
