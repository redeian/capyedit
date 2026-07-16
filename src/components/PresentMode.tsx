import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { parseSlides } from "../lib/present";
import { resolveMarkdownImages } from "./Editor";

interface PresentModeProps {
  content: string;
  theme: "light" | "green";
  onExit: () => void;
  fileDir?: string | null;
}

export function PresentMode({ content, theme, onExit, fileDir }: PresentModeProps) {
  const [resolvedContent, setResolvedContent] = useState(content);

  // Resolve relative image paths (assets/…) to blob URLs for display
  useEffect(() => {
    let cancelled = false;
    const resolve = async () => {
      if (fileDir) {
        const resolved = await resolveMarkdownImages(content, fileDir);
        if (!cancelled) setResolvedContent(resolved);
      } else {
        setResolvedContent(content);
      }
    };
    resolve();
    return () => { cancelled = true; };
  }, [content, fileDir]);

  const slides = useMemo(() => parseSlides(resolvedContent), [resolvedContent]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [transitionDirection, setTransitionDirection] = useState<"left" | "right">("right");
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [hasNavigated, setHasNavigated] = useState(false);
  const [showSlideNumber, setShowSlideNumber] = useState(true);
  const [entered, setEntered] = useState(false);

  const slideNumberTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Entry: trigger fade-in after first paint
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Request fullscreen on mount, exit on unmount
  useEffect(() => {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {
        // Fullscreen failed — overlay works without it
      });
    }
    return () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  // Slide number indicator: show on slide change, fade out after 3s
  useEffect(() => {
    setShowSlideNumber(true);
    if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
    slideNumberTimerRef.current = setTimeout(() => setShowSlideNumber(false), 3000);
    return () => {
      if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
    };
  }, [currentSlide]);

  // Clamp current slide if content changes reduce slide count
  useEffect(() => {
    if (currentSlide >= slides.length) {
      setCurrentSlide(Math.max(0, slides.length - 1));
    }
  }, [slides.length, currentSlide]);

  const navigate = useCallback(
    (direction: "next" | "prev") => {
      if (isTransitioning || slides.length <= 1) return;

      // Long slide: scroll content first, advance only when at edge
      if (scrollRef.current) {
        const el = scrollRef.current;
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (direction === "next") {
          // Not at bottom yet — scroll down by one viewport, don't advance
          if (el.scrollTop < maxScroll - 10) {
            el.scrollTop = Math.min(el.scrollTop + el.clientHeight, maxScroll);
            return;
          }
        } else {
          // Not at top yet — scroll up by one viewport, don't go to previous
          if (el.scrollTop > 0) {
            el.scrollTop = Math.max(el.scrollTop - el.clientHeight, 0);
            return;
          }
        }
      }

      setIsTransitioning(true);
      setHasNavigated(true);
      setTransitionDirection(direction === "next" ? "right" : "left");

      setCurrentSlide((prev) => {
        if (direction === "next") {
          return (prev + 1) % slides.length;
        }
        return (prev - 1 + slides.length) % slides.length;
      });

      transitionTimerRef.current = setTimeout(() => {
        setIsTransitioning(false);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
      }, 300);
    },
    [isTransitioning, slides.length],
  );

  const goToSlide = useCallback(
    (index: number) => {
      if (isTransitioning || index === currentSlide) return;
      setIsTransitioning(true);
      setHasNavigated(true);
      setTransitionDirection(index > currentSlide ? "right" : "left");
      setCurrentSlide(index);
      transitionTimerRef.current = setTimeout(() => {
        setIsTransitioning(false);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
      }, 300);
    },
    [isTransitioning, currentSlide],
  );

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      if (e.key === "Escape") {
        e.preventDefault();
        onExit();
      } else if (mod && e.shiftKey && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        onExit();
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        navigate("next");
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        navigate("prev");
      } else if (e.key === "Home") {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goToSlide(slides.length - 1);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigate, goToSlide, onExit, slides.length]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  // Empty content state
  const isEmpty = slides.length === 1 && slides[0].html.includes("No content to present");

  if (isEmpty) {
    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg-primary theme-${theme}`}
      >
        <p className="text-text-muted text-xl mb-6">No content to present</p>
        <button
          onClick={onExit}
          className="px-4 py-2 rounded-lg bg-accent text-white text-sm hover:opacity-90 transition-opacity"
        >
          Exit (Esc)
        </button>
      </div>
    );
  }

  const slide = slides[currentSlide];
  const animationClass = hasNavigated
    ? transitionDirection === "right"
      ? "present-slide-in-right"
      : "present-slide-in-left"
    : "present-fade-in";

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg-primary theme-${theme} present-mode ${entered ? "present-mode-entered" : ""}`}
      data-testid="present-mode-overlay"
    >
      <div className="relative w-full h-full flex items-center justify-center p-8">
        <div
          ref={scrollRef}
          className="present-slide-scroll overflow-y-auto max-w-[90vw] max-h-[90vh] w-full flex flex-col items-center px-16 py-12"
        >
          <div
            key={currentSlide}
            className={`prose-present my-auto ${animationClass}`}
            dangerouslySetInnerHTML={{ __html: slide.html }}
          />
        </div>
      </div>

      {/* Slide number indicator */}
      {slides.length > 1 && (
        <div
          className={`present-slide-number ${showSlideNumber ? "present-slide-number-visible" : "present-slide-number-hidden"}`}
          data-testid="present-slide-number"
        >
          {currentSlide + 1} / {slides.length}
        </div>
      )}

      {/* Bottom fade for long slides */}
      <div className="present-scroll-fade" />
    </div>
  );
}