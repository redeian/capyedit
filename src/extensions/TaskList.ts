import { TaskList } from "@tiptap/extension-task-list";
import { parseIndentedBlocks } from "@tiptap/core";

/**
 * Custom task list that accepts both standard `- [x]` and compact `-[x]`
 * checkbox syntax. The official TaskList tokenizer requires a space after
 * the list marker; this variant allows optional whitespace so both forms
 * round-trip cleanly.
 */
const itemPattern = /^(\s*)([-+*])\s*\[([ xX])\]\s+(.*)$/;
const startPattern = /^\s*[-+*]\s*\[([ xX])\]\s+/;

export const CheckboxTaskList = TaskList.extend({
  markdownTokenizer: {
    name: "taskList",
    level: "block",
    start(src) {
      const match = src.match(startPattern);
      return match ? (match.index ?? -1) : -1;
    },
    tokenize(src, _tokens, lexer) {
      const parseTaskListContent = (content: string) => {
        const nestedResult = parseIndentedBlocks(
          content,
          {
            itemPattern,
            extractItemData: (match) => ({
              indentLevel: match[1].length,
              mainContent: match[4],
              checked: match[3].toLowerCase() === "x",
            }),
            createToken: (data, nestedTokens) => ({
              type: "taskItem",
              raw: "",
              mainContent: data.mainContent,
              indentLevel: data.indentLevel,
              checked: data.checked,
              text: data.mainContent,
              tokens: lexer.inlineTokens(data.mainContent),
              nestedTokens,
            }),
            customNestedParser: parseTaskListContent,
          },
          lexer,
        );
        if (nestedResult) {
          return [
            {
              type: "taskList",
              raw: nestedResult.raw,
              items: nestedResult.items,
            },
          ];
        }
        return lexer.blockTokens(content);
      };

      const result = parseIndentedBlocks(
        src,
        {
          itemPattern,
          extractItemData: (match) => ({
            indentLevel: match[1].length,
            mainContent: match[4],
            checked: match[3].toLowerCase() === "x",
          }),
          createToken: (data, nestedTokens) => ({
            type: "taskItem",
            raw: "",
            mainContent: data.mainContent,
            indentLevel: data.indentLevel,
            checked: data.checked,
            text: data.mainContent,
            tokens: lexer.inlineTokens(data.mainContent),
            nestedTokens,
          }),
          customNestedParser: parseTaskListContent,
        },
        lexer,
      );

      if (!result) {
        return undefined;
      }

      return {
        type: "taskList",
        raw: result.raw,
        items: result.items,
      };
    },
  },
});

export default CheckboxTaskList;
