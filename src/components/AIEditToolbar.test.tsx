import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AIEditToolbar } from "./AIEditToolbar";
import type { Editor } from "@tiptap/react";

describe("AIEditToolbar proximity fading", () => {
  const mockEditor = {
    state: {
      selection: { from: 1, to: 10 },
      doc: {
        textBetween: vi.fn().mockReturnValue("Hello World"),
      },
    },
    view: {
      coordsAtPos: vi.fn().mockReturnValue({ top: 100, bottom: 120, left: 150, right: 200 }),
      dom: {
        closest: vi.fn().mockReturnValue(null),
      },
    },
    on: vi.fn(),
    off: vi.fn(),
    isActive: vi.fn().mockReturnValue(false),
    getAttributes: vi.fn().mockReturnValue({}),
    chain: vi.fn().mockReturnValue({
      focus: vi.fn().mockReturnThis(),
      run: vi.fn(),
    }),
  } as unknown as Editor;

  const defaultProps = {
    editor: mockEditor,
    isVisible: true,
    expanded: false,
    onSetExpanded: vi.fn(),
    selectedText: "Hello World",
    model: "llama3.2",
    models: ["llama3.2"],
    onSelectModel: vi.fn(),
    isGenerating: false,
    onGenerate: vi.fn(),
    onReplaceSelection: vi.fn(),
    onInsertAtCursor: vi.fn(),
    onCancel: vi.fn(),
    onClose: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders collapsed toolbar initially transparent with pointer-events: none", () => {
    render(<AIEditToolbar {...defaultProps} />);

    const toolbar = screen.getByTestId("ai-edit-collapsed-toolbar");
    expect(toolbar).toBeInTheDocument();
    expect(toolbar.style.opacity).toBe("0");
    expect(toolbar.style.pointerEvents).toBe("none");
  });

  it("becomes fully opaque when hovered directly", () => {
    render(<AIEditToolbar {...defaultProps} />);

    const toolbar = screen.getByTestId("ai-edit-collapsed-toolbar");
    expect(toolbar.style.opacity).toBe("0");

    fireEvent.mouseEnter(toolbar);
    expect(toolbar.style.opacity).toBe("1");
    expect(toolbar.style.pointerEvents).toBe("auto");

    fireEvent.mouseLeave(toolbar);
    expect(toolbar.style.opacity).toBe("0");
  });

  it("adjusts opacity based on mouse distance from the toolbar", () => {
    render(<AIEditToolbar {...defaultProps} />);

    const toolbar = screen.getByTestId("ai-edit-collapsed-toolbar");

    // Mock getBoundingClientRect on toolbar
    vi.spyOn(toolbar, "getBoundingClientRect").mockReturnValue({
      top: 100,
      bottom: 136,
      left: 100,
      right: 300,
      width: 200,
      height: 36,
      x: 100,
      y: 100,
      toJSON: () => {},
    });

    // Cursor far away (>10px) -> opacity 0
    fireEvent.mouseMove(window, { clientX: 500, clientY: 500 });
    expect(toolbar.style.opacity).toBe("0");
    expect(toolbar.style.pointerEvents).toBe("none");

    // Cursor right at the edge (dist = 0) -> opacity 1
    fireEvent.mouseMove(window, { clientX: 105, clientY: 100 });
    expect(toolbar.style.opacity).toBe("1");
    expect(toolbar.style.pointerEvents).toBe("auto");
  });

  it("shows Review Changes button in expanded dialog and sends result to onReviewChanges", async () => {
    const onReviewChanges = vi.fn();
    const onGenerate = vi.fn().mockResolvedValue("Improved Hello World");

    render(
      <AIEditToolbar
        {...defaultProps}
        expanded={true}
        onGenerate={onGenerate}
        onReviewChanges={onReviewChanges}
      />,
    );

    const improveBtn = screen.getByRole("button", { name: "Improve" });
    fireEvent.click(improveBtn);

    const reviewBtn = await screen.findByTestId("ai-toolbar-review-changes-btn");
    expect(reviewBtn).toHaveTextContent("Review Changes");
    fireEvent.click(reviewBtn);

    expect(onReviewChanges).toHaveBeenCalledWith("Improved Hello World");
    expect(defaultProps.onSetExpanded).toHaveBeenCalledWith(false);
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it("renders LaTeX formatting actions and appends LaTeX preservation guidance in AI Edit", async () => {
    const dispatch = vi.fn();
    const tr = { insertText: vi.fn().mockReturnThis() };
    const latexEditor = {
      ...mockEditor,
      isDestroyed: false,
      state: {
        selection: { from: 1, to: 12 },
        doc: { textBetween: vi.fn().mockReturnValue("Hello World") },
        tr,
      },
      view: {
        ...mockEditor.view,
        dispatch,
      },
      commands: { focus: vi.fn() },
    } as unknown as Editor;

    const { rerender } = render(
      <AIEditToolbar {...defaultProps} editor={latexEditor} isLatex={true} />,
    );

    fireEvent.click(screen.getByTitle("Bold (\\textbf{})"));
    expect(tr.insertText).toHaveBeenCalledWith("\\textbf{Hello World}", 1, 12);
    expect(dispatch).toHaveBeenCalledWith(tr);

    const onGenerate = vi.fn().mockResolvedValue("Improved \\cite{smith2024}");
    rerender(
      <AIEditToolbar
        {...defaultProps}
        editor={latexEditor}
        isLatex={true}
        expanded={true}
        onGenerate={onGenerate}
      />,
    );

    expect(screen.queryByRole("button", { name: "Mermaid" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Improve" }));
    expect(onGenerate).toHaveBeenCalledWith(
      expect.objectContaining({
        system: expect.stringContaining("LaTeX (.tex) source"),
      }),
    );
  });
});
