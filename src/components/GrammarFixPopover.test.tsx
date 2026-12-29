import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GrammarFixPopover } from "./GrammarFixPopover";

function makeMockEditor(
  coords = { top: 100, bottom: 120, left: 80, right: 120 },
) {
  return {
    isDestroyed: false,
    state: { doc: { content: { size: 100 } } },
    view: {
      coordsAtPos: vi.fn(() => coords),
    },
  } as any;
}

describe("GrammarFixPopover", () => {
  it("renders category badge, full non-truncated diff, reason, Fix/Fix All, and preserves editor focus", () => {
    const onApply = vi.fn();
    const onApplyAll = vi.fn();
    const onDismiss = vi.fn();
    const editor = makeMockEditor();

    render(
      <GrammarFixPopover
        editor={editor}
        suggestion={{
          id: "10:15:at every:throughout every",
          from: 10,
          to: 18,
          category: "style",
          original: "at every",
          replacement: "throughout every",
          reason: "More consistent academic preposition across organizations",
          sentenceText: "A trusted partner for organizations at every stage.",
        }}
        activeIndex={0}
        totalCount={2}
        onApply={onApply}
        onApplyAll={onApplyAll}
        onDismiss={onDismiss}
      />,
    );

    const popover = screen.getByTestId("grammar-fix-popover");
    expect(popover).toHaveTextContent("Style");
    expect(popover).toHaveTextContent("at every");
    expect(popover).toHaveTextContent("throughout every");
    expect(popover).toHaveTextContent(
      "More consistent academic preposition across organizations",
    );
    expect(popover).toHaveTextContent("1/2");

    const mouseDownEvent = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    popover.dispatchEvent(mouseDownEvent);
    expect(mouseDownEvent.defaultPrevented).toBe(true);

    fireEvent.click(screen.getByTestId("grammar-fix-apply-btn"));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith();

    fireEvent.click(screen.getByTestId("grammar-fix-all-popover-btn"));
    expect(onApplyAll).toHaveBeenCalledTimes(1);
    expect(onApplyAll).toHaveBeenCalledWith();

    fireEvent.click(screen.getByTestId("grammar-fix-dismiss-btn"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledWith();
  });

  it("clamps strictly within the editor scroll container bounds and flips above when near bottom", () => {
    const scrollEl = {
      getBoundingClientRect: () => ({
        left: 20,
        right: 420,
        top: 60,
        bottom: 500,
        width: 400,
        height: 440,
        x: 20,
        y: 60,
        toJSON: () => ({}),
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as HTMLDivElement;

    const scrollRef = { current: scrollEl };
    const editor = makeMockEditor({
      top: 460,
      bottom: 480,
      left: 390,
      right: 410,
    });

    render(
      <GrammarFixPopover
        editor={editor}
        scrollRef={scrollRef}
        suggestion={{
          id: "10:15:shows:show",
          from: 10,
          to: 15,
          category: "grammar",
          original: "shows",
          replacement: "show",
          reason: "Subject-verb agreement",
          sentenceText: "Results shows gains.",
        }}
        activeIndex={0}
        totalCount={1}
        onApply={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    const popover = screen.getByTestId("grammar-fix-popover");
    const left = parseFloat(popover.style.left);
    const top = parseFloat(popover.style.top);
    const maxWidth = parseFloat(popover.style.maxWidth);

    // boundsLeft = 32, boundsRight = 420 - 12 - 14 = 394, maxWidth = 360
    expect(maxWidth).toBe(360);
    // Clamped so left + maxWidth <= boundsRight (394)
    expect(left).toBeLessThanOrEqual(394 - maxWidth);
    expect(left).toBeGreaterThanOrEqual(32);
    // Flipped above rect.top (460) since near bottom (480)
    expect(top).toBeLessThan(460);
    expect(top).toBeGreaterThanOrEqual(72);
  });

  it("renders nothing when suggestion is null", () => {
    render(
      <GrammarFixPopover
        editor={makeMockEditor()}
        suggestion={null}
        activeIndex={0}
        totalCount={0}
        onApply={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("grammar-fix-popover")).not.toBeInTheDocument();
  });

  it("renders Prev/Next controls and handles pure insertion and reorder suggestions", () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();

    const { rerender } = render(
      <GrammarFixPopover
        editor={makeMockEditor()}
        suggestion={{
          id: "ins:10:10",
          from: 10,
          to: 10,
          category: "style",
          kind: "inline",
          original: "",
          replacement: "clearly",
          reason: "Clarify adverb",
          sentenceText: "The model shows gains.",
        }}
        activeIndex={1}
        totalCount={3}
        onApply={vi.fn()}
        onDismiss={vi.fn()}
        onPrev={onPrev}
        onNext={onNext}
      />,
    );

    const popover = screen.getByTestId("grammar-fix-popover");
    expect(popover).toHaveTextContent("Insert:");
    expect(popover).toHaveTextContent("clearly");
    fireEvent.click(screen.getByTestId("grammar-fix-prev-btn"));
    fireEvent.click(screen.getByTestId("grammar-fix-next-btn"));
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);

    rerender(
      <GrammarFixPopover
        editor={makeMockEditor()}
        suggestion={{
          id: "reorder:0:40",
          from: 0,
          to: 40,
          category: "reorder",
          kind: "reorder",
          original: "P1 → P2",
          replacement: "P2 → P1",
          reason: "Reorder paragraphs",
          sentenceText: "",
        }}
        activeIndex={0}
        totalCount={1}
        onApply={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(screen.getByTestId("grammar-fix-apply-btn")).toHaveTextContent(
      "Accept Order",
    );
  });
});
