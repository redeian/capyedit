import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { LinkMenu } from "./LinkMenu";

function makeEditor(content: string) {
  return new Editor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] } }),
      Markdown,
    ],
    content,
    contentType: "markdown" as any,
  });
}

describe("LinkMenu", () => {
  it("lists internal headings when the Internal tab is selected", () => {
    const editor = makeEditor("# Intro\n\n## Section Two\n\nSome text");
    render(<LinkMenu editor={editor} onClose={() => {}} />);
    fireEvent.click(screen.getByText("Internal"));
    expect(screen.getByText("Section Two")).toBeInTheDocument();
    expect(screen.getByText("Intro")).toBeInTheDocument();
    editor.destroy();
  });

  it("applies an external link to the selection", () => {
    const editor = makeEditor("Hello world");
    editor.commands.selectAll();
    render(<LinkMenu editor={editor} onClose={() => {}} />);
    const input = screen.getByPlaceholderText("https://example.com");
    fireEvent.change(input, { target: { value: "example.com" } });
    fireEvent.click(screen.getByTitle("Apply link"));
    expect(editor.isActive("link")).toBe(true);
    // Missing scheme is normalised to https://
    expect(editor.getAttributes("link").href).toBe("https://example.com");
    editor.destroy();
  });

  it("applies an internal link to the selection", () => {
    const editor = makeEditor("# Intro\n\n## Section Two\n\nSome text");
    editor.commands.selectAll();
    render(<LinkMenu editor={editor} onClose={() => {}} />);
    fireEvent.click(screen.getByText("Internal"));
    fireEvent.click(screen.getByText("Section Two"));
    expect(editor.isActive("link")).toBe(true);
    expect(editor.getAttributes("link").href).toBe("#section-two");
    editor.destroy();
  });

  it("removes an existing link", () => {
    const editor = makeEditor("Hello world");
    editor.commands.selectAll();
    editor.chain().focus().setLink({ href: "https://example.com" }).run();
    render(<LinkMenu editor={editor} onClose={() => {}} />);
    fireEvent.click(screen.getByText("Remove link"));
    expect(editor.isActive("link")).toBe(false);
    editor.destroy();
  });
});
