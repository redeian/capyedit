import Image from "@tiptap/extension-image";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { ImageView } from "../components/ImageView";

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
 * Custom Image extension with size selection support.
 *
 * Adds a `dataSize` attribute ("small", "mid", "large", "full") that controls
 * the rendered width of the image.  When a size is set, the markdown is
 * serialized as an HTML `<img>` tag with a `data-size` attribute so the size
 * persists across save/load cycles.
 *
 * Uses a React NodeView (`ImageView`) that shows a hover overlay with size
 * buttons (S / M / L / Full).
 */
export const ResizableImage = Image.extend({
  addOptions() {
    return {
      ...this.parent?.(),
      inline: false,
      allowBase64: false,
      HTMLAttributes: {},
      resize: false as const,
    };
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      dataSize: {
        default: null,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-size") || null,
        renderHTML: (attributes: Record<string, unknown>) => {
          if (!attributes.dataSize) return null;
          return { "data-size": attributes.dataSize as string };
        },
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },

  renderMarkdown(node) {
    const src = node.attrs?.src ?? "";
    const alt = node.attrs?.alt ?? "";
    const title = node.attrs?.title ?? "";
    const dataSize = node.attrs?.dataSize;

    // When a size is explicitly set, use an HTML <img> tag with data-size
    if (dataSize) {
      const parts = [`<img src="${escapeHtmlAttr(src)}"`];
      if (alt) parts.push(`alt="${escapeHtmlAttr(alt)}"`);
      if (title) parts.push(`title="${escapeHtmlAttr(title)}"`);
      parts.push(`data-size="${dataSize}"`, `/>`);
      return parts.join(" ");
    }

    // Otherwise use standard markdown image syntax
    return title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`;
  },
});

export default ResizableImage;