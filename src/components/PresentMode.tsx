import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { ChevronLeft, ChevronRight, X, MousePointer } from "lucide-react";
import { parseSlides } from "../lib/present";
import { resolveMarkdownImages } from "./Editor";
import { renderMermaid, reinitMermaid } from "../lib/mermaid";
import { IMAGE_SIZE_OPTIONS } from "./ImageView";

interface PresentModeProps {
  content: string;
  theme: "light" | "green";
  onExit: () => void;
  fileDir?: string | null;
  className?: string;
  style?: React.CSSProperties;
}

export function PresentMode({ content, theme, onExit, fileDir, className = "", style }: PresentModeProps) {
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
  const [entered, setEntered] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [pointerActive, setPointerActive] = useState(false);

  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pointerPosRef = useRef({ x: 0, y: 0 });
  const [pointerPos, setPointerPos] = useState({ x: 0, y: 0 });

  // ── Entry ──
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── Fullscreen ──
  useEffect(() => {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
    return () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  // ── Clamp slide index if content shrinks ──
  useEffect(() => {
    if (currentSlide >= slides.length) {
      setCurrentSlide(Math.max(0, slides.length - 1));
    }
  }, [slides.length, currentSlide]);

  // ── Navigation (no wrap-around) ──
  const navigate = useCallback(
    (direction: "next" | "prev") => {
      if (isTransitioning || slides.length <= 1) return;

      // Long slide: scroll content first, advance only when at edge
      if (scrollRef.current) {
        const el = scrollRef.current;
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (direction === "next") {
          if (el.scrollTop < maxScroll - 10) {
            el.scrollTop = Math.min(el.scrollTop + el.clientHeight, maxScroll);
            return;
          }
        } else {
          if (el.scrollTop > 0) {
            el.scrollTop = Math.max(el.scrollTop - el.clientHeight, 0);
            return;
          }
        }
      }

      // Stop at boundaries — no wrap-around
      if (direction === "next" && currentSlide >= slides.length - 1) return;
      if (direction === "prev" && currentSlide <= 0) return;

      setIsTransitioning(true);
      setHasNavigated(true);
      setTransitionDirection(direction === "next" ? "right" : "left");
      setCurrentSlide((prev) => (direction === "next" ? prev + 1 : prev - 1));

      transitionTimerRef.current = setTimeout(() => {
        setIsTransitioning(false);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
      }, 300);
    },
    [isTransitioning, slides.length, currentSlide],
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

  // ── Show controls on mouse move, auto-hide ──
  const handleMouseMove = useCallback(() => {
    if (pointerActive) return; // keep cursor visible in pointer mode
    setShowControls(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => setShowControls(false), 2500);
  }, [pointerActive]);

  // ── Pointer mode: follow mouse ──
  useEffect(() => {
    if (!pointerActive) return;
    const handler = (e: MouseEvent) => {
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
      setPointerPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, [pointerActive]);

  // ── Keyboard ──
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
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        setPointerActive((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigate, goToSlide, onExit, slides.length]);

  // ── Cleanup ──
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    };
  }, []);

  // ── Image size selector for present mode ──
  // After each slide renders, wrap images with a hover size selector.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    const sizeWidthMap: Record<string, string> = {
      small: "200px",
      mid: "400px",
      large: "800px",
      full: "100%",
    };

    const images = container.querySelectorAll("img");
    const cleanupFns: Array<() => void> = [];

    images.forEach((img) => {
      const el = img as HTMLImageElement;

      // Create wrapper if not already wrapped
      if (el.parentElement?.classList.contains("present-image-wrapper")) return;

      const wrapper = document.createElement("div");
      wrapper.className = "present-image-wrapper";
      el.parentNode?.insertBefore(wrapper, el);
      wrapper.appendChild(el);

      // Apply initial size from data-size attribute
      const dataSize = el.getAttribute("data-size");
      if (dataSize && sizeWidthMap[dataSize]) {
        el.style.width = sizeWidthMap[dataSize];
      }

      // Create size selector overlay
      const selector = document.createElement("div");
      selector.className = "present-image-size-selector glass-pop-faint";
      selector.style.display = "none";

      IMAGE_SIZE_OPTIONS.forEach((opt) => {
        const btn = document.createElement("button");
        btn.className = `present-image-size-btn ${dataSize === opt.value ? "active" : ""}`;
        btn.textContent = opt.label;
        btn.title = opt.title;
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          el.setAttribute("data-size", opt.value);
          el.style.width = opt.width;
          // Update active state
          selector.querySelectorAll(".present-image-size-btn").forEach((b) => {
            b.classList.remove("active");
          });
          btn.classList.add("active");
        });
        selector.appendChild(btn);
      });

      wrapper.appendChild(selector);

      // Hover handlers
      const showSelector = () => { selector.style.display = "flex"; };
      const hideSelector = () => { selector.style.display = "none"; };
      wrapper.addEventListener("mouseenter", showSelector);
      wrapper.addEventListener("mouseleave", hideSelector);

      cleanupFns.push(() => {
        wrapper.removeEventListener("mouseenter", showSelector);
        wrapper.removeEventListener("mouseleave", hideSelector);
      });
    });

    return () => {
      cleanupFns.forEach((fn) => fn());
    };
  }, [currentSlide, slides]);

  // ── Render mermaid diagrams in slides ──
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    let cancelled = false;

    const renderDiagrams = async () => {
      await reinitMermaid(theme);
      const placeholders = container.querySelectorAll("div[data-language='mermaid']");

      for (const placeholder of placeholders) {
        const source = placeholder.getAttribute("data-source") || "";
        if (!source.trim()) continue;

        const id = `present-mermaid-${currentSlide}-${Math.random().toString(36).slice(2)}`;
        const result = await renderMermaid(id, source, theme);

        if (cancelled) return;

        if (result.svg) {
          const wrapper = document.createElement("div");
          wrapper.className = "present-mermaid";
          wrapper.innerHTML = result.svg;
          placeholder.replaceWith(wrapper);
        } else {
          const error = document.createElement("div");
          error.className = "present-mermaid-error";
          error.textContent = `Mermaid error: ${result.error}`;
          placeholder.replaceWith(error);
        }
      }
    };

    renderDiagrams();

    return () => {
      cancelled = true;
    };
  }, [currentSlide, slides, theme]);

  // ── Empty state ──
  const isEmpty = slides.length === 1 && slides[0].html.includes("No content to present");

  if (isEmpty) {
    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg-primary theme-${theme} ${className}`}
        style={style}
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
  const isFirst = currentSlide === 0;
  const isLast = currentSlide === slides.length - 1;
  const animationClass = hasNavigated
    ? transitionDirection === "right"
      ? "present-slide-in-right"
      : "present-slide-in-left"
    : "present-fade-in";

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg-primary theme-${theme} present-mode ${entered ? "present-mode-entered" : ""} ${pointerActive ? "cursor-none" : ""} ${className}`}
      style={style}
      data-testid="present-mode-overlay"
      onMouseMove={handleMouseMove}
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

      {/* ── Pointer indicator ── */}
      {pointerActive && (
        <div
          className="pointer-events-none fixed z-[60] rounded-full border-2 border-accent"
          style={{
            left: pointerPos.x - 12,
            top: pointerPos.y - 12,
            width: 24,
            height: 24,
            boxShadow: "0 0 12px rgba(0,0,0,0.15)",
          }}
        />
      )}

      {/* ── Exit button (top-right, always visible briefly) ── */}
      <button
        onClick={onExit}
        className={`fixed top-4 right-4 z-[60] p-2 rounded-lg text-text-muted hover:bg-black/10 hover:text-text-primary transition-opacity duration-300 ${showControls || pointerActive ? "opacity-100" : "opacity-0"}`}
        title="Exit (Esc)"
      >
        <X size={20} />
      </button>

      {/* ── Minimal control bar (bottom center) ── */}
      <div
        className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 px-3 py-2 rounded-full glass-pop transition-opacity duration-300 ${showControls ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      >
        {/* Previous */}
        <button
          onClick={() => navigate("prev")}
          disabled={isFirst}
          className="p-1.5 rounded-full text-text-primary hover:bg-black/10 disabled:opacity-20 disabled:cursor-default transition-colors active:scale-95"
          title="Previous (←)"
        >
          <ChevronLeft size={20} />
        </button>

        {/* Slide counter */}
        {slides.length > 1 && (
          <span
            data-testid="present-slide-number"
            className="text-sm text-text-muted tabular-nums min-w-[3.5rem] text-center select-none"
          >
            {currentSlide + 1} / {slides.length}
          </span>
        )}

        {/* Next */}
        <button
          onClick={() => navigate("next")}
          disabled={isLast}
          className="p-1.5 rounded-full text-text-primary hover:bg-black/10 disabled:opacity-20 disabled:cursor-default transition-colors active:scale-95"
          title="Next (→)"
        >
          <ChevronRight size={20} />
        </button>

        <div className="w-px h-5 bg-border mx-0.5" />

        {/* Pointer toggle */}
        <button
          onClick={() => setPointerActive((v) => !v)}
          className={`p-1.5 rounded-full transition-colors active:scale-95 ${pointerActive ? "text-accent" : "text-text-muted hover:bg-black/10"}`}
          title="Pointer (P)"
        >
          <MousePointer size={18} />
        </button>
      </div>

      {/* Bottom fade for long slides */}
      <div className="present-scroll-fade" />
    </div>
  );
}