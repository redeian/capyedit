// Markdown → HTML conversion for presentation mode.
// Uses TipTap's MarkdownManager (the same parser the editor uses) so every
// element supported by the editor is rendered identically in slides.

import type { Extensions, JSONContent } from "@tiptap/core";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { MarkdownManager } from "@tiptap/markdown";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TaskItem } from "@tiptap/extension-task-item";
import { DOMSerializer, Node as ProseMirrorNode, type Schema } from "@tiptap/pm/model";
import { ResizableImage } from "../extensions/ResizableImage";
import { CheckboxTaskList } from "../extensions/TaskList";
import { CopyableCodeBlock } from "../extensions/CodeBlock";
import { MermaidBlock } from "../extensions/MermaidBlock";

// Same extension stack used by the editor so markdown round-trips cleanly.
const markdownExtensions: Extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] }, codeBlock: false }),
  CopyableCodeBlock,
  ResizableImage.configure({ inline: false, allowBase64: false }),
  Table.configure({ resizable: true }),
  TableRow,
  TableCell,
  TableHeader,
  CheckboxTaskList,
  TaskItem.configure({ nested: true }),
  MermaidBlock,
];

let schema: Schema | null = null;
let manager: MarkdownManager | null = null;
let serializer: DOMSerializer | null = null;

function getMarkdownHelpers() {
  if (!schema) schema = getSchema(markdownExtensions);
  if (!manager) manager = new MarkdownManager({ extensions: markdownExtensions });
  if (!serializer) serializer = DOMSerializer.fromSchema(schema);
  return { schema, manager, serializer };
}

/**
 * Convert markdown to HTML using the editor's own markdown parser.
 * Supports every element the editor can produce: headings, paragraphs,
 * bold/italic/strikethrough, inline/fenced code, blockquotes, lists (nested),
 * links, images (including sized HTML img tags), tables, horizontal rules,
 * hard breaks, and mermaid diagrams.
 */
export function markdownToHtml(markdown: string): string {
  if (!markdown || !markdown.trim()) return "";

  const { schema: pmSchema, manager: mdManager, serializer: domSerializer } = getMarkdownHelpers();

  const json = mdManager.parse(markdown);
  const doc = ProseMirrorNode.fromJSON(pmSchema, json);
  const fragment = domSerializer.serializeFragment(doc.content);

  const wrapper = document.createElement("div");
  wrapper.appendChild(fragment);

  // Trim leading/trailing whitespace while preserving internal structure.
  return wrapper.innerHTML.trim();
}

/**
 * Check whether parsed markdown contains a mermaid diagram block.
 */
export function hasMermaidDiagram(markdown: string): boolean {
  if (!markdown) return false;
  const { manager: mdManager } = getMarkdownHelpers();
  const json = mdManager.parse(markdown);
  return hasNodeType(json, "mermaidBlock");
}

function hasNodeType(content: JSONContent | JSONContent[], type: string): boolean {
  const nodes = Array.isArray(content) ? content : [content];
  for (const node of nodes) {
    if (node.type === type) return true;
    if (node.content && hasNodeType(node.content, type)) return true;
  }
  return false;
}
