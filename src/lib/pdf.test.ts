import { describe, it, expect, vi, beforeEach } from "vitest";

// Capture the doc definition passed to pdfmake so we can assert on the
// rendered checkbox structure without producing a real PDF.
let capturedDoc: any;

vi.mock("pdfmake/build/vfs_fonts", () => ({ default: {} }));

vi.mock("pdfmake/build/pdfmake", () => {
  return {
    default: {
      addVirtualFileSystem: vi.fn(),
      fonts: {},
      createPdf: vi.fn((docDefinition: any) => ({
        getBlob: async () => {
          capturedDoc = docDefinition;
          return new Blob(["x"], { type: "application/pdf" });
        },
      })),
    },
  };
});

vi.mock("./fonts.data", () => ({
  Sarabun_Regular_B64: "AAAA",
  Sarabun_Bold_B64: "BBBB",
}));

import { exportToPdf } from "./pdf";

const taskListHtml = (items: { checked: boolean; text: string }[]) =>
  `<ul data-type="taskList">${items
    .map(
      (it) =>
        `<li data-type="taskItem" data-checked="${it.checked}"><label><input type="checkbox"${
          it.checked ? ' checked="checked"' : ""
        }><span></span></label><div><p>${it.text}</p></div></li>`,
    )
    .join("")}</ul>`;

function findCanvasNodes(content: any[], acc: any[] = []): any[] {
  for (const node of content) {
    if (node && node.canvas) acc.push(node);
    if (node && Array.isArray(node.columns)) findCanvasNodes(node.columns, acc);
    if (node && Array.isArray(node.stack)) findCanvasNodes(node.stack, acc);
  }
  return acc;
}

/** Collect the task-item row nodes (columns whose first cell is a canvas). */
function findTaskRows(content: any[], acc: any[] = []): any[] {
  for (const node of content) {
    if (
      node &&
      Array.isArray(node.columns) &&
      node.columns[0] &&
      node.columns[0].canvas
    ) {
      acc.push(node);
    }
    if (node && Array.isArray(node.stack)) findTaskRows(node.stack, acc);
  }
  return acc;
}

describe("exportToPdf checkbox rendering", () => {
  beforeEach(() => {
    capturedDoc = null;
  });

  it("renders unchecked and checked items as vector checkboxes", async () => {
    const html = `<h2>Shopping</h2>${taskListHtml([
      { checked: false, text: "Buy milk" },
      { checked: true, text: "Bake bread" },
    ])}`;

    await exportToPdf(html, { title: "test" });

    expect(capturedDoc).toBeTruthy();
    const content = capturedDoc.content as any[];

    // No sentinel placeholders should remain.
    const serialized = JSON.stringify(content);
    expect(serialized).not.toContain("%%CAPYEDIT_TASKLIST");

    const canvases = findCanvasNodes(content);
    // Two task items -> two checkbox canvases.
    expect(canvases.length).toBe(2);

    // Unchecked: only the square (rect), no checkmark polyline.
    const unchecked = canvases[0].canvas;
    expect(unchecked.some((v: any) => v.type === "rect")).toBe(true);
    expect(unchecked.some((v: any) => v.type === "polyline")).toBe(false);

    // Checked: square + checkmark polyline.
    const checked = canvases[1].canvas;
    expect(checked.some((v: any) => v.type === "rect")).toBe(true);
    expect(checked.some((v: any) => v.type === "polyline")).toBe(true);
  });

  it("keeps the item text and applies dimmed style for checked items", async () => {
    const html = taskListHtml([
      { checked: false, text: "Todo" },
      { checked: true, text: "Done" },
    ]);
    await exportToPdf(html);

    const content = capturedDoc.content as any[];
    const flat = JSON.stringify(content);
    expect(flat).toContain("Todo");
    expect(flat).toContain("Done");
    // Checked item should carry the dimmed/strike style.
    const checkedColumn = content.find(
      (n: any) =>
        n.columns &&
        n.columns[1] &&
        n.columns[1].decoration === "lineThrough",
    );
    expect(checkedColumn).toBeTruthy();
    expect(checkedColumn.columns[1].color).toBe("#9ca3af");
  });

  it("renders nested task lists as checkboxes (not bullets) with indentation", async () => {
    // Real TipTap structure: nested task list lives INSIDE the content <div>.
    const html = `<ul data-type="taskList"><li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>Parent</p><ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Child</p><ul data-type="taskList"><li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>Grandchild</p></div></li></ul></div></li></ul></div></li></ul>`;
    await exportToPdf(html);

    const content = capturedDoc.content as any[];

    // Every task item (parent, child, grandchild) must render as a vector
    // checkbox canvas — none should fall back to a bullet list (`ul`).
    const canvases = findCanvasNodes(content);
    expect(canvases.length).toBe(3);
    const flat = JSON.stringify(content);
    expect(flat).toContain("Parent");
    expect(flat).toContain("Child");
    expect(flat).toContain("Grandchild");
    expect(flat).not.toContain('"ul"');

    // Nested rows live inside the parent's content stack, so each level is
    // indented by the checkbox column (13pt + 6pt gap).
    const parentRow = findTaskRows(content)[0];
    const parentStack = parentRow.columns[1].stack;
    const nestedRow = parentStack.find((n: any) => n.columns);
    expect(nestedRow).toBeTruthy();
  });
});