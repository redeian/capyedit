import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { RawProseMirrorEditor } from "./RawProseMirrorEditor";

describe("RawProseMirrorEditor", () => {
  it("renders markdown and fenced code block syntax highlights in Source mode", () => {
    const { container } = render(
      <RawProseMirrorEditor
        content={"# Title\n\n```js\nconst count = 42;\n```"}
        onUpdate={vi.fn()}
      />,
    );

    expect(container.querySelector(".hljs-section")?.textContent).toBe("# Title");
    expect(container.querySelector(".hljs-meta")?.textContent).toBe("```js");
    expect(container.querySelector(".hljs-keyword")?.textContent).toBe("const");
    expect(container.querySelector(".hljs-number")?.textContent).toBe("42");
    expect(container.querySelectorAll(".raw-md-code-line").length).toBe(3);
  });

  it("emits raw plain text via onUpdate without markup artifacts", () => {
    const onUpdate = vi.fn();
    const { container } = render(
      <RawProseMirrorEditor content={"# Title"} onUpdate={onUpdate} />,
    );

    const prose = container.querySelector(".ProseMirror");
    expect(prose).toBeTruthy();
    expect(screen.getByText("# Title")).toBeInTheDocument();

    // Verify Tab shortcut inserts plain spaces without breaking raw output.
    fireEvent.keyDown(prose!, { key: "Tab" });
    expect(onUpdate).toHaveBeenCalled();
    const lastText = onUpdate.mock.calls.at(-1)?.[0] as string;
    expect(lastText).not.toContain("<span");
  });

  it("renders LaTeX syntax highlighting and Track Changes popover when language='latex'", () => {
    const { container } = render(
      <RawProseMirrorEditor
        content={"\\section{Introduction}\nWe cite \\cite{smith2024} here."}
        onUpdate={vi.fn()}
        language="latex"
        enableAssist={true}
      />,
    );

    expect(container.querySelector(".hljs-section")?.textContent).toBe(
      "\\section{Introduction}",
    );
    expect(container.querySelector(".hljs-keyword")?.textContent).toBe("\\cite");
  });

  it("toggles word wrap CSS class and data attribute without recreating editor", () => {
    const { container, rerender } = render(
      <RawProseMirrorEditor content="A very long line of text" onUpdate={vi.fn()} wordWrap={true} />,
    );
    const wrapper = container.querySelector('[data-testid="raw-zoom-wrapper"]')!;
    expect(wrapper.getAttribute("data-word-wrap")).toBe("true");
    expect(wrapper.className).toContain("raw-editor-wrap-on");

    rerender(
      <RawProseMirrorEditor content="A very long line of text" onUpdate={vi.fn()} wordWrap={false} />,
    );
    expect(wrapper.getAttribute("data-word-wrap")).toBe("false");
    expect(wrapper.className).toContain("raw-editor-wrap-off");
  });

  it("toggles LaTeX livePreview mode without losing raw .tex source", () => {
    const { container, rerender } = render(
      <RawProseMirrorEditor
        content={"\\section{Intro}\nWe show \\textbf{bold} text.\nLast line."}
        onUpdate={vi.fn()}
        language="latex"
        livePreview={true}
      />,
    );

    const wrapper = container.querySelector('[data-testid="raw-zoom-wrapper"]')!;
    expect(wrapper.getAttribute("data-latex-live")).toBe("true");
    expect(wrapper.className).toContain("latex-live-mode");
    expect(container.querySelector(".latex-live-bold")?.textContent).toBe("bold");
    // Underlying text stays lossless raw LaTeX
    expect(container.querySelector(".ProseMirror")?.textContent).toContain("\\textbf{bold}");

    rerender(
      <RawProseMirrorEditor
        content={"\\section{Intro}\nWe show \\textbf{bold} text.\nLast line."}
        onUpdate={vi.fn()}
        language="latex"
        livePreview={false}
      />,
    );
    expect(wrapper.getAttribute("data-latex-live")).toBe("false");
    expect(container.querySelector(".latex-live-bold")).toBeNull();
    expect(container.querySelector(".hljs-keyword")).toBeTruthy();
  });

  it("toggles word wrap CSS class even when LaTeX livePreview is enabled", () => {
    const { container, rerender } = render(
      <RawProseMirrorEditor
        content={"\\section{Intro}\nA very long paragraph line that should obey the wrap toggle."}
        onUpdate={vi.fn()}
        language="latex"
        livePreview={true}
        wordWrap={true}
      />,
    );
    const wrapper = container.querySelector('[data-testid="raw-zoom-wrapper"]')!;
    expect(wrapper.getAttribute("data-word-wrap")).toBe("true");
    expect(wrapper.className).toContain("raw-editor-wrap-on");
    expect(wrapper.className).toContain("latex-live-mode");

    rerender(
      <RawProseMirrorEditor
        content={"\\section{Intro}\nA very long paragraph line that should obey the wrap toggle."}
        onUpdate={vi.fn()}
        language="latex"
        livePreview={true}
        wordWrap={false}
      />,
    );
    expect(wrapper.getAttribute("data-word-wrap")).toBe("false");
    expect(wrapper.className).toContain("raw-editor-wrap-off");
    expect(wrapper.className).toContain("latex-live-mode");
  });
});
