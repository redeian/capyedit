import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { MermaidNodeView } from "../components/MermaidNodeView";

export const MermaidBlock = Node.create({
  name: "mermaidBlock",

  // Priority 101 ensures this extension's parseMarkdown runs before
  // the default codeBlock extension (priority 100) for the "code" token.
  priority: 101,

  group: "block",

  content: "text*",

  marks: "",

  code: true,

  defining: true,

  addAttributes() {
    return {
      language: {
        default: "mermaid",
        parseHTML: (el) => el.getAttribute("data-language") || "mermaid",
        renderHTML: (attrs) => {
          if (!attrs.language) return {};
          return { "data-language": attrs.language };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-language='mermaid']",
        priority: 100,
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-language": "mermaid" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MermaidNodeView);
  },

  addCommands() {
    return {
      setMermaidBlock:
        (attributes?: Record<string, string>) =>
        ({ commands }: { commands: any }) => {
          return commands.setNode(this.name, attributes);
        },
    } as any;
  },

  // ── Markdown token name ──
  // Register for the "code" token type (same as codeBlock).
  // Our handler runs first (priority 101) and only matches when lang === "mermaid".
  markdownTokenName: "code",

  // ── Markdown parsing ──
  // Called when a "code" token is encountered during markdown → ProseMirror parsing.
  // Return our node only when token.lang === "mermaid".
  // Return undefined for all other code blocks so the codeBlock handler takes them.
  parseMarkdown: (token: any, helpers: any) => {
    if (token.lang !== "mermaid") {
      return undefined; // let the next handler (codeBlock) try
    }
    return helpers.createNode(
      "mermaidBlock",
      { language: "mermaid" },
      token.text ? [helpers.createTextNode(token.text)] : [],
    );
  },

  // ── Markdown serialization ──
  // Called when a mermaidBlock node is serialized to markdown.
  renderMarkdown: (node: any, helpers: any) => {
    const lines = ["```mermaid"];
    if (node.content) {
      lines.push(helpers.renderChildren(node.content));
    }
    lines.push("```");
    return lines.join("\n");
  },
});
