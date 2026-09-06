import { useEffect, useState, forwardRef, Children, cloneElement } from "react";

interface AnimatedPresenceProps extends React.HTMLAttributes<HTMLElement> {
  open: boolean;
  origin?: string;
  duration?: number;
}

/**
 * Apple-style popover presence wrapper.
 *
 * - Enter: scales from 0.92 → 1 with an ease-out-expo curve (snappy, reliable).
 * - Exit: scales from 1 → 0.96 with an ease-in curve.
 * - `origin` sets the transform-origin so the popup appears to zoom from its
 *   trigger location (e.g. "top right" for a dropdown from a top-right button).
 *
 * The animation class is applied directly to the child element rather than to
 * an extra wrapper div, so the child's own positioning (fixed/absolute) and
 * z-index stay intact.
 */
export const AnimatedPresence = forwardRef<HTMLElement, AnimatedPresenceProps>(
  function AnimatedPresence(
    { open, origin = "center", duration = 180, className = "", style, children, ...rest },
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
    const animatedClass = exiting ? "animate-pop-exit" : "animate-pop-enter";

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
      style: { ...child.props.style, ...style, transformOrigin: origin },
      ...rest,
    });
  },
);
