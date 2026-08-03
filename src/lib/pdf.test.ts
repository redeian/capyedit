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
  NotoSansThai_Regular_B64: "CCCC",
  NotoSansThai_Bold_B64: "DDDD",
  NotoSerifThai_Regular_B64: "EEEE",
  NotoSerifThai_Bold_B64: "FFFF",
  NotoEmoji_Regular_B64: "GGGG",
}));

import { exportToPdf, getThemeStylesWithCustom } from "./pdf";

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

/** Find the layout object attached to the first real table node. */
function firstTableLayout(): any {
  const tableNode = (capturedDoc.content as any[]).find(
    (n) => n && n.table && n.layout,
  );
  return tableNode?.layout;
}

const simpleTableHtml =
  "<table><tr><th>H</th></tr><tr><td>a</td></tr></table>";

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

describe("exportToPdf theme selection", () => {
  beforeEach(() => {
    capturedDoc = null;
  });

  it("uses the Modern Clean theme by default", async () => {
    await exportToPdf("<p>Hello</p>");
    expect(capturedDoc.defaultStyle.font).toBe("Sarabun");
    expect(capturedDoc.defaultStyle.color).toBe("#333333");
  });

  it("applies the Classic Book theme when requested", async () => {
    await exportToPdf("<p>Hello</p>", { theme: "classic" });
    expect(capturedDoc.defaultStyle.font).toBe("Sarabun");
    expect(capturedDoc.defaultStyle.lineHeight).toBe(1.5);
  });

  it("applies the Minimal theme with a wider margin and relaxed line height", async () => {
    await exportToPdf("<p>Hello</p>", { theme: "minimal" });
    expect(capturedDoc.defaultStyle.font).toBe("Sarabun");
    expect(capturedDoc.defaultStyle.lineHeight).toBe(1.55);
    expect(capturedDoc.pageMargins).toEqual([72, 80, 72, 80]);
  });

  it("renders emoji using the embedded NotoEmoji font", async () => {
    await exportToPdf("<p>Hello 🌍</p>", { theme: "modern" });
    const flat = JSON.stringify(capturedDoc.content);
    expect(flat).toContain("NotoEmoji");
    expect(flat).toContain("🌍");
  });
});

describe("exportToPdf custom theme overrides", () => {
  beforeEach(() => {
    capturedDoc = null;
  });

  it("applies font family, size, line height and body colour overrides", async () => {
    await exportToPdf("<p>Hello</p>", {
      theme: "modern",
      custom: {
        fontFamily: "NotoSerifThai",
        fontSize: 13,
        lineHeight: 1.8,
        fontColor: "#123456",
      },
    });
    expect(capturedDoc.defaultStyle.font).toBe("NotoSerifThai");
    expect(capturedDoc.defaultStyle.fontSize).toBe(13);
    expect(capturedDoc.defaultStyle.lineHeight).toBe(1.8);
    expect(capturedDoc.defaultStyle.color).toBe("#123456");
    expect(capturedDoc.styles.body.font).toBe("NotoSerifThai");
  });

  it("applies heading, blockquote, code and pre colours", async () => {
    await exportToPdf("<h2>Title</h2>", {
      theme: "modern",
      custom: {
        headingColor: "#aa0000",
        blockquoteColor: "#bb0000",
        blockquoteFill: "#cc0000",
        codeColor: "#dd0000",
        preFill: "#ee0000",
      },
    });
    expect(capturedDoc.styles.h2.color).toBe("#aa0000");
    expect(capturedDoc.styles.blockquote.color).toBe("#bb0000");
    expect(capturedDoc.styles.blockquote.fillColor).toBe("#cc0000");
    expect(capturedDoc.styles.code.color).toBe("#dd0000");
    expect(capturedDoc.styles.pre.fillColor).toBe("#ee0000");
  });

  it("applies link, footer and table border overrides", async () => {
    await exportToPdf("<p>Hello</p>", {
      theme: "modern",
      custom: { linkColor: "#010101", footerColor: "#020202", tableBorder: "#030303" },
    });
    const themed = getThemeStylesWithCustom("modern", {
      linkColor: "#010101",
      footerColor: "#020202",
      tableBorder: "#030303",
    });
    expect(capturedDoc.styles.a.color).toBe("#010101");
    expect(themed.footerColor).toBe("#020202");
    await exportToPdf(simpleTableHtml, {
      theme: "modern",
      custom: { tableBorder: "#030303" },
    });
    expect(firstTableLayout()?.vLineColor()).toBe("#030303");
  });

  it("leaves a preset theme untouched when no custom overrides are given", async () => {
    await exportToPdf("<p>Hello</p>", { theme: "classic" });
    expect(capturedDoc.defaultStyle.lineHeight).toBe(1.5);
    expect(capturedDoc.defaultStyle.font).toBe("Sarabun");
  });
});

describe("exportToPdf table styling", () => {
  beforeEach(() => {
    capturedDoc = null;
  });

  it("applies a custom table border weight to the layout", async () => {
    await exportToPdf(simpleTableHtml, { theme: "modern", custom: { tableBorderWeight: 1.5 } });
    expect(firstTableLayout()?.hLineWidth()).toBe(1.5);
    expect(firstTableLayout()?.vLineWidth()).toBe(1.5);
  });

  it("drops vertical lines for the minimal table style", async () => {
    await exportToPdf(simpleTableHtml, { theme: "modern", custom: { tableStyle: "minimal" } });
    expect(firstTableLayout()?.vLineWidth()).toBe(0);
    expect(firstTableLayout()?.hLineWidth()).toBeGreaterThan(0);
  });

  it("applies a zebra fill for the striped table style", async () => {
    await exportToPdf(simpleTableHtml, { theme: "modern", custom: { tableStyle: "striped" } });
    expect(firstTableLayout()?.fillColor(0)).toBeNull();
    expect(firstTableLayout()?.fillColor(1)).toBeTruthy();
    expect(firstTableLayout()?.fillColor(2)).toBeNull();
  });

  it("applies header and body colour overrides", async () => {
    await exportToPdf("<p>x</p>", {
      theme: "modern",
      custom: { thFill: "#111111", thText: "#222222", tdText: "#333333" },
    });
    expect(capturedDoc.styles.th.fillColor).toBe("#111111");
    expect(capturedDoc.styles.th.color).toBe("#222222");
    expect(capturedDoc.styles.td.color).toBe("#333333");
  });
});

describe("exportToPdf Thai line breaking", () => {
  beforeEach(() => {
    capturedDoc = null;
  });

  it("splits Thai text into pdfmake text fragments for line breaking", async () => {
    await exportToPdf("<p>วันนี้อากาศดี</p>");
    const flat = JSON.stringify(capturedDoc.content);
    expect(flat).not.toContain("\u200B");
    expect(flat).toContain('"text":["วัน","นี้","อากาศ","ดี"]');
  });

  it("does not alter non-Thai text", async () => {
    await exportToPdf("<p>Hello world</p>");
    const flat = JSON.stringify(capturedDoc.content);
    expect(flat).not.toContain("\u200B");
  });

  it("does not insert zero-width spaces inside code blocks", async () => {
    await exportToPdf('<pre><code class="language-ts">const x = วันนี้;</code></pre>');
    const flat = JSON.stringify(capturedDoc.content);
    expect(flat).toContain("วันนี้;");
    expect(flat).not.toContain("\u200B");
  });

  it("wraps <pre> block code in a single-cell table so fillColor/padding work", async () => {
    await exportToPdf('<pre><code class="language-ts">const x = 1;</code></pre>');
    const preNode = (capturedDoc.content as any[]).find(
      (n) => n && n.table && n.table.body?.[0]?.[0]?.text === "const x = 1;",
    );
    expect(preNode).toBeTruthy();
    expect(preNode.table.body[0][0].fillColor).toBeTruthy();
  });

  it("wraps <blockquote> in a single-cell table with a left border", async () => {
    await exportToPdf("<blockquote><p>quote</p></blockquote>");
    const bqNode = (capturedDoc.content as any[]).find(
      (n) =>
        n &&
        n.table &&
        n.table.body?.[0]?.[0]?.stack?.some((c: any) => c.text === "quote"),
    );
    expect(bqNode).toBeTruthy();
    expect(bqNode.table.body[0][0].fillColor).toBeTruthy();
    expect(bqNode.layout.vLineWidth(0)).toBe(1);
    expect(bqNode.layout.vLineWidth(1)).toBe(0);
  });
});

describe("exportToPdf tables", () => {
  beforeEach(() => {
    capturedDoc = null;
  });

  it("expands tables to full page width with thin borders", async () => {
    await exportToPdf(
      "<table><tr><th>Name</th><th>Value</th></tr><tr><td>A</td><td>1</td></tr></table>",
    );
    const tableNode = (capturedDoc.content as any[]).find((n) => n && n.table);
    expect(tableNode).toBeTruthy();
    expect(tableNode.table.widths).toEqual(["*", "*"]);
    // The theme table layout is attached directly to the table node.
    expect(tableNode.layout.hLineWidth()).toBe(0.25);
    expect(tableNode.layout.vLineWidth()).toBe(0.25);
  });
});
