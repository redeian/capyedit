import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SourceCodeEditor } from "./SourceCodeEditor";

describe("SourceCodeEditor", () => {
  it("renders content in the textarea", () => {
    render(
      <SourceCodeEditor
        content={"name: capy\nversion: 1.0"}
        onUpdate={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        language="yaml"
      />,
    );
    const ta = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(ta.value).toBe("name: capy\nversion: 1.0");
  });

  it("calls onUpdate when the user types", () => {
    const onUpdate = vi.fn();
    render(
      <SourceCodeEditor content="a" onUpdate={onUpdate} onUndo={vi.fn()} onRedo={vi.fn()} language="yaml" />,
    );
    const ta = screen.getByRole("textbox") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "ab" } });
    expect(onUpdate).toHaveBeenCalledWith("ab");
  });

  it("routes Cmd+Z to onUndo and Cmd+Shift+Z to onRedo", () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    render(
      <SourceCodeEditor content="a" onUpdate={vi.fn()} onUndo={onUndo} onRedo={onRedo} language="json" />,
    );
    const ta = screen.getByRole("textbox") as HTMLTextAreaElement;

    fireEvent.keyDown(ta, { key: "z", metaKey: true });
    expect(onUndo).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(ta, { key: "z", metaKey: true, shiftKey: true });
    expect(onRedo).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(ta, { key: "y", metaKey: true });
    expect(onRedo).toHaveBeenCalledTimes(2);
  });

  it("renders a highlighted code layer", () => {
    render(
      <SourceCodeEditor content={"key: value"} onUpdate={vi.fn()} onUndo={vi.fn()} onRedo={vi.fn()} language="yaml" />,
    );
    // highlight.js emits token spans; the hidden highlight layer should
    // contain syntax-token markup rather than plain text.
    const code = document.querySelector(".hljs");
    expect(code).not.toBeNull();
    expect(code?.innerHTML).toContain("hljs");
  });

  it("highlights find matches with a dedicated layer", () => {
    render(
      <SourceCodeEditor
        content="foo bar foo"
        onUpdate={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        language="yaml"
        findMatches={[{ from: 0, to: 3 }, { from: 8, to: 11 }]}
        findCurrentIndex={0}
      />,
    );
    const layer = document.querySelector(".find-highlight-layer");
    expect(layer).not.toBeNull();
    expect(layer?.innerHTML).toContain("find-match");
    expect(layer?.innerHTML).toContain("find-current");
  });
});
