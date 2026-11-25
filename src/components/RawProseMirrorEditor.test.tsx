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
});
