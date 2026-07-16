// Markdown serialization helpers for TipTap
// TipTap's @tiptap/markdown extension handles the editor ↔ markdown round-trip.
// This module provides initial markdown → HTML conversion for loading content.

export function markdownToHtml(markdown: string): string {
  if (!markdown) return "";

  let html = markdown;

  // Extract HTML <img> tags before escaping so they survive the
  // escape step and can be restored as real HTML elements later.
  // This handles <img src="..." data-size="small" /> produced by
  // the ResizableImage extension's renderMarkdown.
  const imgPlaceholders: string[] = [];
  html = html.replace(/<img\b[^>]*\/?>/gi, (match) => {
    const idx = imgPlaceholders.length;
    imgPlaceholders.push(match);
    return `\x00IMG${idx}\x00`;
  });

  // Escape HTML tags in the markdown source
  html = html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Restore extracted <img> tags as real HTML
  html = html.replace(/\x00IMG(\d+)\x00/g, (_, i) => imgPlaceholders[parseInt(i, 10)]);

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

  // Tables (before line-by-line paragraph/list processing)
  html = parseTables(html);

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
        trimmed.startsWith("<table") ||
        trimmed.startsWith("</")) {
      result += trimmed + "\n";
    } else {
      result += `<p>${trimmed}</p>\n`;
    }
  }

  if (inList) result += `</${listType}>\n`;

  return result.trim();
}

// ── Table parsing helpers ──

/**
 * Scan content for markdown table blocks and replace them with HTML.
 * A table block is a line starting with `|` followed by a separator line
 * (containing only `|`, `-`, `:`, and whitespace), then one or more body rows.
 */
function parseTables(content: string): string {
  const lines = content.split("\n");
  const result: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    // Detect table: line starts with | and next line is a separator
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1].trim())
    ) {
      // Collect header + separator + body rows
      const tableLines = [lines[i], lines[i + 1]];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i]);
        i++;
      }
      result.push(parseTableBlock(tableLines));
    } else {
      result.push(lines[i]);
      i++;
    }
  }

  return result.join("\n");
}

/**
 * Check if a line is a table separator (contains only `|`, `-`, `:`, whitespace).
 */
function isTableSeparator(line: string): boolean {
  return /^\|?[\s:|-]+$/.test(line) && line.includes("-") && line.includes("|");
}

/**
 * Parse a block of table lines into a single-line HTML string.
 * Line 0 is the header, line 1 is the separator, lines 2+ are body rows.
 */
function parseTableBlock(lines: string[]): string {
  const headerCells = parseTableRow(lines[0]);
  const bodyRows = lines.slice(2).map(parseTableRow);

  let html = "<table><thead><tr>";
  for (const cell of headerCells) {
    html += `<th>${cell}</th>`;
  }
  html += "</tr></thead><tbody>";
  for (const row of bodyRows) {
    html += "<tr>";
    for (const cell of row) {
      html += `<td>${cell}</td>`;
    }
    html += "</tr>";
  }
  html += "</tbody></table>";
  return html;
}

/**
 * Parse a single table row into an array of cell contents.
 * Splits by `|`, removes empty leading/trailing elements from pipes.
 */
function parseTableRow(line: string): string[] {
  const cells = line.split("|");
  if (cells.length > 0 && cells[0].trim() === "") cells.shift();
  if (cells.length > 0 && cells[cells.length - 1].trim() === "") cells.pop();
  return cells.map((c) => c.trim());
}
