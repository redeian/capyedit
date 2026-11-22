import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { ChevronLeft, ChevronRight, X, MousePointer } from "lucide-react";
import { parseSlides } from "../lib/present";
import { resolveMarkdownImages } from "../lib/imageManager";
import { renderMermaid, reinitMermaid } from "../lib/mermaid";
import type { Theme } from "../hooks/useTheme";


interface PresentModeProps {
  content: string;
  theme: Theme;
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
  const [showExit, setShowExit] = useState(false);
  const [pointerActive, setPointerActive] = useState(false);
  const [fontScale, setFontScale] = useState(1);
  const [trail, setTrail] = useState<{ id: number; x: number; y: number; t: number }[]>([]);

  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const trailRef = useRef<{ id: number; x: number; y: number; t: number }[]>([]);
  const trailIdRef = useRef(0);

  const TRAIL_MS = 300;
  const MIN_FONT_SCALE = 0.7;
  const MAX_FONT_SCALE = 1.6;

  const changeFontScale = useCallback((delta: number) => {
    setFontScale((prev) =>
      Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, Math.round((prev + delta) * 10) / 10)),
    );
  }, []);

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

  // ── Show the exit button on any mouse move (auto-hide); show the bottom
  // toolbar only when the mouse is near the bottom edge of the screen ──
  const BOTTOM_ZONE = 100;
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    // Exit button: appear on any move, then auto-hide.
    setShowExit(true);
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    exitTimerRef.current = setTimeout(() => setShowExit(false), 2500);
    // Bottom toolbar: only when the pointer is in the bottom zone.
    setShowControls(e.clientY > window.innerHeight - BOTTOM_ZONE);
  }, []);

  // ── Pointer mode: track the mouse position ──
  useEffect(() => {
    if (!pointerActive) return;
    const handler = (e: MouseEvent) => {
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
      setPointerPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, [pointerActive]);

  // ── Pointer trail: sample at ~60fps for a smooth continuous line ──
  useEffect(() => {
    if (!pointerActive) return;
    let raf: number;
    const loop = () => {
      const now = Date.now();
      const pts = trailRef.current;
      // Prune points older than the trail window.
      while (pts.length && now - pts[0].t > TRAIL_MS) pts.shift();
      // Sample the current pointer position each frame so fast mouse moves
      // still produce a dense, smooth path (not sparse dots).
      const cur = pointerPosRef.current;
      // Don't draw a trail until the mouse has actually moved, so the trail
      // starts where the pointer is (not at the top-left (0,0) corner).
      if (!cur) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const last = pts[pts.length - 1];
      if (!last || Math.abs(last.x - cur.x) > 1 || Math.abs(last.y - cur.y) > 1) {
        pts.push({ id: trailIdRef.current++, x: cur.x, y: cur.y, t: now });
      }
      setTrail([...pts]);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      trailRef.current = [];
      setTrail([]);
    };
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
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        changeFontScale(0.1);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        changeFontScale(-0.1);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigate, goToSlide, onExit, slides.length, changeFontScale]);

  // ── Cleanup ──
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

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
      style={{ ...style, "--present-font-scale": fontScale } as React.CSSProperties}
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

      {/* ── Pointer indicator (hollow ring) ── */}
      {pointerActive && pointerPos && (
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

      {/* ── Pointer trail (smooth fading line) ── */}
      {pointerActive && trail.length > 1 && (
        <svg
          className="pointer-events-none fixed inset-0 z-[59]"
          width="100%"
          height="100%"
        >
          {trail.slice(1).map((p, i) => {
            const prev = trail[i];
            const age = (Date.now() - p.t) / TRAIL_MS; // 0 (new) → 1 (old)
            const opacity = (1 - age) * 0.5;
            const width = 4 + (1 - age) * 4;
            return (
              <line
                key={p.id}
                x1={prev.x}
                y1={prev.y}
                x2={p.x}
                y2={p.y}
                stroke="var(--accent)"
                strokeWidth={width}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={opacity}
              />
            );
          })}
        </svg>
      )}

      {/* ── Exit button (top-right, always visible briefly) ── */}
      <button
        onClick={onExit}
        className={`fixed top-4 right-4 z-[60] p-2 rounded-lg text-text-muted hover:bg-black/10 hover:text-text-primary transition-opacity duration-300 ${showExit ? "opacity-100" : "opacity-0"}`}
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

        {/* Font size controls */}
        <button
          onClick={() => changeFontScale(-0.1)}
          disabled={fontScale <= MIN_FONT_SCALE}
          className="p-1.5 rounded-full text-text-primary hover:bg-black/10 disabled:opacity-20 disabled:cursor-default transition-colors active:scale-95"
          title="Decrease font size (−)"
        >
          <span className="text-sm font-semibold leading-none">A−</span>
        </button>
        <span className="text-xs text-text-muted tabular-nums w-8 text-center select-none">
          {Math.round(fontScale * 100)}%
        </span>
        <button
          onClick={() => changeFontScale(0.1)}
          disabled={fontScale >= MAX_FONT_SCALE}
          className="p-1.5 rounded-full text-text-primary hover:bg-black/10 disabled:opacity-20 disabled:cursor-default transition-colors active:scale-95"
          title="Increase font size (+)"
        >
          <span className="text-base font-semibold leading-none">A+</span>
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