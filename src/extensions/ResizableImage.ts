import Image from "@tiptap/extension-image";

/**
 * Escape a string for safe inclusion as an HTML attribute value (double-quoted).
 */
function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Custom Image extension with built-in resize support.
 *
 * When a user drags a resize handle, the `width` and `height` attributes are
 * stored on the ProseMirror node.  The default TipTap Image extension's
 * `renderMarkdown` ignores those attributes and only emits `![alt](src)`,
 * so resized dimensions would be lost on save.
 *
 * This extension overrides `renderMarkdown` to emit an HTML `<img>` tag with
 * `width` and `height` attributes whenever the node has explicit dimensions,
 * and falls back to the standard markdown image syntax otherwise.
 *
 * The HTML `<img>` tag round-trips correctly because `@tiptap/markdown` uses
 * marked.js (which preserves raw HTML), and the Image node's `parseHTML` rule
 * matches `img[src]` and extracts `width`/`height` from the attributes.
 */
export const ResizableImage = Image.extend({
  addOptions() {
    return {
      inline: false,
      allowBase64: false,
      HTMLAttributes: {},
      resize: {
        enabled: true,
        minWidth: 50,
        minHeight: 50,
        alwaysPreserveAspectRatio: true,
      },
    };
  },

  renderMarkdown(node) {
    const src = node.attrs?.src ?? "";
    const alt = node.attrs?.alt ?? "";
    const title = node.attrs?.title ?? "";
    const width = node.attrs?.width;
    const height = node.attrs?.height;

    // When dimensions are explicitly set, use an HTML <img> tag to preserve them
    if (width != null && height != null) {
      const parts = [`<img src="${escapeHtmlAttr(src)}"`];
      if (alt) parts.push(`alt="${escapeHtmlAttr(alt)}"`);
      if (title) parts.push(`title="${escapeHtmlAttr(title)}"`);
      parts.push(`width="${width}"`, `height="${height}"`, `/>`);
      return parts.join(" ");
    }

    // Otherwise use standard markdown image syntax
    return title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`;
  },
});

export default ResizableImage;