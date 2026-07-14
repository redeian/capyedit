import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { MermaidNodeView } from "../components/MermaidNodeView";

export const MermaidBlock = Node.create({
  name: "mermaidBlock",

  // Priority 101 ensures this extension's parseMarkdown runs before
  // the default codeBlock extension (priority 100) for the "code" token.
  priority: 101,

  group: "block",

  // No inline content — source is stored in the `source` attribute.
  // This prevents the cursor from entering the node, so backspace
  // deletes the entire block instead of nibbling at text inside it.
  content: "",

  marks: "",

  code: true,

  defining: true,

  atom: true,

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
      source: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-source") || "",
        renderHTML: (attrs) => {
          if (!attrs.source) return {};
          return { "data-source": attrs.source };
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
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MermaidNodeView);
  },

  addCommands() {
    return {
      setMermaidBlock:
        (options?: { source?: string } & Record<string, string>) =>
        ({ commands, editor }: { commands: any; editor: any }) => {
          const { source, ...attrs } = options || {};
          const src =
            source ||
            `graph TD\n    A[Start] --> B{Is it working?}\n    B -->|Yes| C[Great!]\n    B -->|No| D[Fix it]\n    D --> A`;
          const node = editor.schema.nodes.mermaidBlock.create({
            language: "mermaid",
            source: src,
            ...attrs,
          });
          return commands.replaceSelectionWith(node);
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
      { language: "mermaid", source: token.text || "" },
      [],
    );
  },

  // ── Markdown serialization ──
  // Called when a mermaidBlock node is serialized to markdown.
  renderMarkdown: (node: any, _helpers: any) => {
    const source = node.attrs?.source || "";
    return "```mermaid\n" + source + "\n```";
  },
});
