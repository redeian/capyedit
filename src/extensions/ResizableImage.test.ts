import { describe, it, expect, afterEach } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { ResizableImage } from "./ResizableImage";

describe("ResizableImage extension", () => {
  let editor: Editor | null = null;

  afterEach(() => {
    editor?.destroy();
    editor = null;
  });

  it("serializes standard markdown images without dataSize", () => {
    const renderMarkdown = ResizableImage.config.renderMarkdown as (node: {
      attrs?: Record<string, unknown>;
    }) => string;

    expect(
      renderMarkdown({ attrs: { src: "img/a.png", alt: "diagram", title: "" } }),
    ).toBe("![diagram](img/a.png)");

    expect(
      renderMarkdown({ attrs: { src: "img/a.png", alt: "diagram", title: "Fig 1" } }),
    ).toBe('![diagram](img/a.png "Fig 1")');
  });

  it("serializes sized images as HTML img tags and escapes attributes", () => {
    const renderMarkdown = ResizableImage.config.renderMarkdown as (node: {
      attrs?: Record<string, unknown>;
    }) => string;

    expect(
      renderMarkdown({
        attrs: { src: "img/a.png", alt: "diagram", title: "", dataSize: "mid" },
      }),
    ).toBe('<img src="img/a.png" alt="diagram" data-size="mid" />');

    const escaped = renderMarkdown({
      attrs: {
        src: 'a.png" onerror="alert(1)',
        alt: "<b>x & y</b>",
        title: '"quote"',
        dataSize: "small",
      },
    });
    expect(escaped).toContain('src="a.png&quot; onerror=&quot;alert(1)"');
    expect(escaped).toContain('alt="&lt;b&gt;x &amp; y&lt;/b&gt;"');
    expect(escaped).toContain('title="&quot;quote&quot;"');
    expect(escaped).toContain('data-size="small"');
  });

  it("preserves data-size attribute across parseHTML and renderHTML", () => {
    editor = new Editor({
      extensions: [StarterKit, ResizableImage],
      content: '<img src="assets/pic.png" alt="pic" data-size="large" />',
    });

    const html = editor.getHTML();
    expect(html).toContain('data-size="large"');
    expect(editor.getJSON().content?.[0]?.attrs?.dataSize).toBe("large");
  });
});
