// Markdown serialization helpers for TipTap
// TipTap's @tiptap/markdown extension handles the editor ↔ markdown round-trip.
// This module provides initial markdown → HTML conversion for loading content.

export function markdownToHtml(markdown: string): string {
  if (!markdown) return "";

  let html = markdown;

  // Escape HTML tags in the markdown source
  html = html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Headings
  html = html.replace(/^###### (.+)$/gm, "<h6>$1</h6>");
  html = html.replace(/^##### (.+)$/gm, "<h5>$1</h5>");
  html = html.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");

  // Bold and italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");

  // Inline code
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // Images
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');

  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  // Blockquotes
  html = html.replace(/^> (.+)$/gm, "<blockquote><p>$1</p></blockquote>");

  // Code blocks
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, "<pre><code>$2</code></pre>");

  // Horizontal rules
  html = html.replace(/^---$/gm, "<hr />");

  // Paragraphs and lists
  const lines = html.split("\n");
  let result = "";
  let inList = false;
  let listType = "";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      if (inList) { result += `</${listType}>\n`; inList = false; }
      continue;
    }

    // Unordered list
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      if (!inList || listType !== "ul") {
        if (inList) result += `</${listType}>\n`;
        result += "<ul>\n";
        inList = true;
        listType = "ul";
      }
      result += `<li>${trimmed.slice(2)}</li>\n`;
      continue;
    }

    // Ordered list
    if (/^\d+\.\s/.test(trimmed)) {
      if (!inList || listType !== "ol") {
        if (inList) result += `</${listType}>\n`;
        result += "<ol>\n";
        inList = true;
        listType = "ol";
      }
      result += `<li>${trimmed.replace(/^\d+\.\s/, "")}</li>\n`;
      continue;
    }

    if (inList) { result += `</${listType}>\n`; inList = false; }

    // Skip if already wrapped in block-level HTML
    if (trimmed.startsWith("<h") || trimmed.startsWith("<blockquote") ||
        trimmed.startsWith("<pre") || trimmed.startsWith("<hr") ||
        trimmed.startsWith("<ul") || trimmed.startsWith("<ol") ||
        trimmed.startsWith("</")) {
      result += trimmed + "\n";
    } else {
      result += `<p>${trimmed}</p>\n`;
    }
  }

  if (inList) result += `</${listType}>\n`;

  return result.trim();
}
