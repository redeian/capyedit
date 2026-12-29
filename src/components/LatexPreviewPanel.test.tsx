import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LatexPreviewPanel } from "./LatexPreviewPanel";

describe("LatexPreviewPanel", () => {
  it("renders PDF preview controls directly with no Instant mode and prompts to save when unsaved", () => {
    render(
      <LatexPreviewPanel
        filePath={null}
        onCompilePdf={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByTestId("latex-engine-select")).toBeInTheDocument();
    expect(screen.getByTestId("latex-compile-pdf-btn")).toHaveTextContent(
      "Compile PDF",
    );
    expect(screen.queryByTestId("latex-preview-mode-instant")).toBeNull();
    expect(screen.queryByTestId("latex-full-preview-sheet")).toBeNull();
    expect(
      screen.getByText("Save this .tex file first, then click Compile PDF."),
    ).toBeInTheDocument();
  });

  it("compiles with the selected engine, renders the PDF iframe, and switches button to Recompile", async () => {
    const onCompilePdf = vi.fn().mockResolvedValue({
      ok: true,
      pdfUrl: "blob:mock-pdf-url",
      pdfPath: "/paper/main.pdf",
      engineUsed: "xelatex",
      log: "Output written on main.pdf.",
      errors: [],
      warnings: [],
    });

    render(
      <LatexPreviewPanel
        filePath="/paper/main.tex"
        onCompilePdf={onCompilePdf}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByTestId("latex-engine-select"), {
      target: { value: "xelatex" },
    });
    fireEvent.click(screen.getByTestId("latex-compile-pdf-btn"));

    await waitFor(() => {
      expect(onCompilePdf).toHaveBeenCalledWith("xelatex");
      expect(screen.getByTestId("latex-pdf-iframe")).toHaveAttribute(
        "src",
        "blob:mock-pdf-url",
      );
      expect(screen.getByTestId("latex-compile-pdf-btn")).toHaveTextContent(
        "Recompile",
      );
    });
  });

  it("automatically opens the log drawer and displays errors and warnings on compile failure", async () => {
    const onCompilePdf = vi.fn().mockResolvedValue({
      ok: false,
      pdfUrl: null,
      pdfPath: "/paper/main.pdf",
      engineUsed: "xelatex",
      log: "! Missing $ inserted.",
      errors: ["! Missing $ inserted."],
      warnings: ["LaTeX Warning: Reference undefined"],
    });

    render(
      <LatexPreviewPanel
        filePath="/paper/main.tex"
        onCompilePdf={onCompilePdf}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("latex-compile-pdf-btn"));

    await waitFor(() => {
      expect(onCompilePdf).toHaveBeenCalledWith("auto");
      expect(
        screen.getAllByText("! Missing $ inserted.").length,
      ).toBeGreaterThanOrEqual(1);
      expect(
        screen.getByText("LaTeX Warning: Reference undefined"),
      ).toBeInTheDocument();
    });
  });
});
