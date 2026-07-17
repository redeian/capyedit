import { describe, it, expect } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem } from "@tiptap/extension-task-item";
import { Markdown } from "@tiptap/markdown";
import { CheckboxTaskList } from "./TaskList";

// Minimal extension stack matching the app so markdown task lists parse.
function createEditor(content: string) {
  return new Editor({
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      CheckboxTaskList,
      TaskItem.configure({ nested: true }),
      Markdown,
    ],
    content,
    contentType: "markdown",
  });
}

describe("TaskItem rendered layout", () => {
  it("parses markdown task lists into taskItem nodes", () => {
    const editor = createEditor("- [ ] Buy milk");
    const html = editor.getHTML();
    expect(html).toContain('data-type="taskItem"');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("Buy milk");
    editor.destroy();
  });

  it("renders the task item DOM with checkbox and text on the same line", () => {
    const editor = createEditor("- [ ] Buy milk");
    const editorElement = editor.view.dom as HTMLElement;
    console.log("EDITOR DOM:", editorElement.innerHTML);
    const taskItem = editorElement.querySelector('li[data-checked]') as HTMLElement;
    expect(taskItem).not.toBeNull();

    const label = taskItem.querySelector("label");
    const contentDiv = taskItem.querySelector("div");
    expect(label).not.toBeNull();
    expect(contentDiv).not.toBeNull();

    // Both the label and the content div should be direct children of the li.
    expect(label?.parentElement).toBe(taskItem);
    expect(contentDiv?.parentElement).toBe(taskItem);

    editor.destroy();
  });
});
