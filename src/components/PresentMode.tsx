import { useState, useEffect, useCallback, useRef } from "react";
import { parseSlides, type Slide } from "../lib/present";
import { markdownToHtml } from "../lib/markdown";

interface PresentModeProps {
  content: string;
  theme: "light" | "green";
  onExit: () => void;
}

export function PresentMode({ content, theme, onExit }: PresentModeProps) {
  const [slides] = useState<Slide[]>(() => parseSlides(content));
  const [currentSlide, setCurrentSlide] = useState(0);
  const [transitionDirection, setTransitionDirection] = useState<"left" | "right" | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [showSlideNumber, setShowSlideNumber] = useState(true);
  const slideNumberTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const totalSlides = slides.length;

  // Request fullscreen on mount
  useEffect(() => {
    const el = containerRef.current;
    if (el && document.fullscreenEnabled) {
      el.requestFullscreen().catch(() => {
        // Fullscreen may be denied — overlay still works
      });
    }
  }, []);

  // Exit fullscreen on unmount
  useEffect(() => {
    return () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  // Show slide number briefly on mount and on slide change
  useEffect(() => {
    setShowSlideNumber(true);
    if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
    slideNumberTimerRef.current = setTimeout(() => setShowSlideNumber(false), 3000);
    return () => {
      if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
    };
  }, [currentSlide]);

  const goToSlide = useCallback(
    (index: number, direction: "left" | "right") => {
      if (isTransitioning) return;
      // Wrap around
      const total = slides.length;
      const target = ((index % total) + total) % total;
      if (target === currentSlide) return;
      setTransitionDirection(direction);
      setIsTransitioning(true);
      setCurrentSlide(target);
      setTimeout(() => {
        setIsTransitioning(false);
        setTransitionDirection(null);
      }, 300);
    },
    [currentSlide, isTransitioning, slides.length],
  );

  const nextSlide = useCallback(() => {
    goToSlide(currentSlide + 1, "left");
  }, [currentSlide, goToSlide]);

  const prevSlide = useCallback(() => {
    goToSlide(currentSlide - 1, "right");
  }, [currentSlide, goToSlide]);

  // Keyboard handler
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      switch (e.key) {
        case "ArrowRight":
        case "ArrowDown":
          e.preventDefault();
          nextSlide();
          break;
        case "ArrowLeft":
        case "ArrowUp":
          e.preventDefault();
          prevSlide();
          break;
        case "Home":
          e.preventDefault();
          goToSlide(0, "left");
          break;
        case "End":
          e.preventDefault();
          goToSlide(slides.length - 1, "right");
          break;
        case "Escape":
          e.preventDefault();
          e.stopImmediatePropagation();
          onExit();
          break;
        default:
          // Cmd+Shift+P to exit
          if ((e.key === "p" || e.key === "P") && e.metaKey && e.shiftKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
            onExit();
          }
          break;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [nextSlide, prevSlide, goToSlide, slides.length, onExit]);

  // Empty state
  if (totalSlides === 0) {
    return (
      <div
        ref={containerRef}
        className="fixed inset-0 z-50 flex items-center justify-center"
        style={{ backgroundColor: "var(--bg, #ffffff)" }}
      >
        <div className="text-center">
          <p className="text-2xl mb-4" style={{ color: "var(--text-muted, #888)" }}>
            No content to present
          </p>
          <button
            onClick={onExit}
            className="px-6 py-2 rounded-lg text-sm"
            style={{
              backgroundColor: "var(--accent, #3b82f6)",
              color: "#fff",
            }}
          >
            Exit
          </button>
        </div>
      </div>
    );
  }

  const slide = slides[currentSlide];
  const html = markdownToHtml(slide.markdown);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      style={{ backgroundColor: "var(--bg, #ffffff)" }}
    >
      {/* Slide container — 16:9 aspect ratio */}
      <div
        className="relative"
        style={{
          width: "90vw",
          maxWidth: "1280px",
          aspectRatio: "16 / 9",
          maxHeight: "90vh",
        }}
      >
        {/* Slide content */}
        <div
          className="absolute inset-0 flex flex-col"
          style={{
            transform: isTransitioning && transitionDirection === "left"
              ? "translateX(0)"
              : "translateX(0)",
            transition: isTransitioning ? "transform 0.3s ease" : "none",
          }}
        >
          <div
            className="flex-1 overflow-y-auto px-16 py-12"
            style={{ color: "var(--text, #1a1a1a)" }}
          >
            <div
              className="present-content"
              style={{ fontSize: "1.3rem", lineHeight: "1.6" }}
              dangerouslySetInnerHTML={{ __html: html }}
            />
            <style>{`
              .present-content h1 { font-size: 3rem; font-weight: 700; margin: 0 0 0.5em; line-height: 1.2; }
              .present-content h2 { font-size: 2.25rem; font-weight: 600; margin: 0 0 0.4em; line-height: 1.25; }
              .present-content h3 { font-size: 1.75rem; font-weight: 600; margin: 0 0 0.3em; line-height: 1.3; }
              .present-content h4 { font-size: 1.4rem; font-weight: 600; margin: 0 0 0.3em; }
              .present-content h5 { font-size: 1.2rem; font-weight: 600; margin: 0 0 0.3em; }
              .present-content h6 { font-size: 1.1rem; font-weight: 600; margin: 0 0 0.3em; }
              .present-content p { margin: 0 0 0.6em; }
              .present-content ul, .present-content ol { margin: 0 0 0.6em; padding-left: 1.5em; }
              .present-content li { margin: 0 0 0.2em; }
              .present-content blockquote {
                margin: 0 0 0.6em;
                padding-left: 1em;
                border-left: 4px solid var(--accent, #3b82f6);
                opacity: 0.85;
                font-style: italic;
              }
              .present-content code {
                font-family: ui-monospace, monospace;
                font-size: 0.9em;
                padding: 0.1em 0.3em;
                border-radius: 4px;
                background: rgba(0,0,0,0.06);
              }
              .present-content pre {
                margin: 0 0 0.6em;
                padding: 1em;
                border-radius: 8px;
                background: rgba(0,0,0,0.04);
                overflow-x: auto;
              }
              .present-content pre code {
                padding: 0;
                background: none;
                font-size: 0.85em;
              }
              .present-content img {
                max-width: 100%;
                max-height: 60vh;
                display: block;
                margin: 0.6em auto;
                border-radius: 8px;
              }
              .present-content table {
                width: 100%;
                border-collapse: collapse;
                margin: 0 0 0.6em;
              }
              .present-content th, .present-content td {
                padding: 0.5em 0.75em;
                border: 1px solid rgba(0,0,0,0.1);
                text-align: left;
              }
              .present-content th {
                font-weight: 600;
                background: rgba(0,0,0,0.03);
              }
              .present-content hr {
                border: none;
                border-top: 2px solid rgba(0,0,0,0.1);
                margin: 1em 0;
              }
              .present-content a {
                color: var(--accent, #3b82f6);
                text-decoration: underline;
              }
              .present-content strong { font-weight: 600; }
              .present-content em { font-style: italic; }
            `}</style>
          </div>
        </div>

        {/* Slide number indicator */}
        <div
          className="absolute bottom-4 right-6 text-sm transition-opacity duration-500"
          style={{
            color: "var(--text-muted, #888)",
            opacity: showSlideNumber ? 0.6 : 0,
          }}
        >
          {currentSlide + 1} / {totalSlides}
        </div>

        {/* Scroll indicator gradient for long slides */}
        <div
          className="absolute bottom-0 left-0 right-0 h-16 pointer-events-none"
          style={{
            background: "linear-gradient(transparent, var(--bg, #ffffff))",
          }}
        />
      </div>
    </div>
  );
}
