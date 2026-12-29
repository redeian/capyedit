import { describe, it, expect } from "vitest";
import StarterKit from "@tiptap/starter-kit";
import { getSchema } from "@tiptap/core";
import {
  computeRevisionsFromParagraphs,
  computeRevisionsFromSelectionRewrite,
  diffTokens,
  extractTrackableParagraphs,
  hasMarkdownBlockSyntax,
  parseRevisedBlocks,
  tokenizeWithOffsets,
} from "./revisionDiff";

const schema = getSchema([StarterKit]);

function makeDoc(paragraphs: string[]) {
  return schema.nodeFromJSON({
    type: "doc",
    content: paragraphs.map((text) => ({
      type: "paragraph",
      content: text ? [{ type: "text", text }] : [],
    })),
  });
}

describe("revisionDiff", () => {
  it("tokenizes English and spaceless Thai text losslessly with exact offsets", () => {
    const en = "The quick brown fox.";
    const enTokens = tokenizeWithOffsets(en);
    expect(enTokens.map((t) => t.text).join("")).toBe(en);

    const th = "ระบบช่วยปรับคำภาษาไทยได้แม่นยำ";
    const thTokens = tokenizeWithOffsets(th);
    expect(thTokens.map((t) => t.text).join("")).toBe(th);
    // Should segment into multiple words rather than one giant token when Intl.Segmenter is present
    expect(thTokens.length).toBeGreaterThan(2);
    for (const token of thTokens) {
      expect(th.slice(token.start, token.end)).toBe(token.text);
    }
  });

  it("produces clean inline word diffs for English and Thai and coalesces nearby edits", () => {
    const enHunks = diffTokens(
      "The system produce a very good result quickly.",
      "The system produces an excellent result swiftly.",
    );
    expect(enHunks.length).toBeGreaterThanOrEqual(1);
    expect(enHunks.some((h) => h.original.includes("produce") && h.replacement.includes("produces"))).toBe(true);
    expect(enHunks.some((h) => h.original.includes("quickly") && h.replacement.includes("swiftly"))).toBe(true);

    // Adjacent word changes separated by <= 2 short words coalesce into one hunk
    const coalesced = diffTokens(
      "We saw a big and bad bug today in production.",
      "We observed a major and critical bug today in production.",
    );
    expect(coalesced).toHaveLength(1);
    expect(coalesced[0].original).toBe("saw a big and bad");
    expect(coalesced[0].replacement).toBe("observed a major and critical");

    // Thai spaceless diff replaces only the changed words
    const thHunks = diffTokens(
      "ระบบนี้ทำงานดีมากสำหรับผู้ใช้",
      "ระบบนี้ทำงานเร็วขึ้นสำหรับผู้ใช้",
    );
    expect(thHunks).toHaveLength(1);
    expect(thHunks[0].replacement).toContain("เร็ว");
  });

  it("emits pure insertion and pure deletion hunks with exact offsets", () => {
    const doc = makeDoc([
      "The model performs well.",
      "This sentence contains a very redundant extra phrase in the draft.",
    ]);
    const paragraphs = extractTrackableParagraphs(doc);

    const revisions = computeRevisionsFromParagraphs(
      paragraphs,
      "[P1] The model consistently performs well.\n\n[P2] This sentence contains a phrase in the draft.",
    );

    const insertion = revisions.find((r) => r.original === "" && r.replacement.length > 0);
    expect(insertion).toBeDefined();
    expect(insertion!.from).toBe(insertion!.to);
    expect(insertion!.replacement).toContain("consistently");

    const deletion = revisions.find((r) => r.replacement === "" && r.original.length > 0);
    expect(deletion).toBeDefined();
    expect(deletion!.from).toBeLessThan(deletion!.to);
    expect(doc.textBetween(deletion!.from, deletion!.to)).toBe(deletion!.original);
  });

  it("promotes heavy rewrites (>= 55%) and Markdown structure to block suggestions", () => {
    const doc = makeDoc([
      "Short draft note.",
      "First item second item third item.",
    ]);
    const paragraphs = extractTrackableParagraphs(doc);

    const heavy = computeRevisionsFromParagraphs(
      [paragraphs[0]],
      "[P1] This comprehensive summary explains the entire quarterly architecture migration roadmap in detail.",
    );
    expect(heavy).toHaveLength(1);
    expect(heavy[0].kind).toBe("block");
    expect(heavy[0].category).toBe("rewrite");
    expect(heavy[0].isMarkdownBlock).toBe(false);

    expect(hasMarkdownBlockSyntax("- item one\n- item two")).toBe(true);
    const md = computeRevisionsFromParagraphs(
      [paragraphs[1]],
      "[P1] - First item\n- Second item\n- Third item",
    );
    expect(md).toHaveLength(1);
    expect(md[0].kind).toBe("block");
    expect(md[0].isMarkdownBlock).toBe(true);
    expect(md[0].from).toBe(paragraphs[1].nodeFrom);
    expect(md[0].to).toBe(paragraphs[1].nodeTo);
  });

  it("detects paragraph reorder from explicit [Pn] tags and combines with inner inline edits", () => {
    const doc = makeDoc([
      "Background explains the motivation for the study.",
      "Conclusion summarizes the key findings clearly.",
    ]);
    const paragraphs = extractTrackableParagraphs(doc);

    const revisions = computeRevisionsFromParagraphs(
      paragraphs,
      "[P2] Conclusion summarizes the key findings concisely.\n\n[P1] Background explains the motivation for the study.",
    );

    const reorder = revisions.find((r) => r.kind === "reorder");
    expect(reorder).toBeDefined();
    expect(reorder!.category).toBe("reorder");
    expect(reorder!.original).toBe("P1 → P2");
    expect(reorder!.replacement).toBe("P2 → P1");
    expect(reorder!.reorderItems).toHaveLength(2);
    expect(reorder!.reorderItems![0].originalIndex).toBe(1);
    expect(reorder!.reorderItems![0].newIndex).toBe(0);
    expect(reorder!.reorderItems![1].originalIndex).toBe(0);
    expect(reorder!.reorderItems![1].newIndex).toBe(1);

    const inlineEdit = revisions.find((r) => r.kind === "inline");
    expect(inlineEdit).toBeDefined();
    expect(inlineEdit!.original).toBe("clearly");
    expect(inlineEdit!.replacement).toBe("concisely");
  });

  it("falls back to similarity-based matching when [Pn] tags are omitted", () => {
    const doc = makeDoc([
      "Introduction presents the research problem and scope carefully.",
      "Results demonstrate significant accuracy gains across every benchmark.",
    ]);
    const paragraphs = extractTrackableParagraphs(doc);

    const untagged =
      "Results demonstrate substantial accuracy gains across every benchmark.\n\nIntroduction presents the research problem and scope carefully.";
    const parsed = parseRevisedBlocks(untagged);
    expect(parsed.every((b) => b.tagIndex === null)).toBe(true);

    const revisions = computeRevisionsFromParagraphs(paragraphs, untagged);
    expect(revisions.some((r) => r.kind === "reorder")).toBe(true);
    expect(
      revisions.some(
        (r) => r.kind === "inline" && r.original === "significant" && r.replacement === "substantial",
      ),
    ).toBe(true);
  });

  it("supports single-paragraph partial selection rewrites accurately", () => {
    const doc = makeDoc(["Alpha beta gamma delta epsilon."]);
    // Select "beta gamma" inside paragraph (pos 1 is start of "Alpha")
    const from = 1 + "Alpha ".length;
    const to = from + "beta gamma".length;

    const revisions = computeRevisionsFromSelectionRewrite(
      doc,
      { from, to },
      "beta strong gamma",
    );

    expect(revisions).toHaveLength(1);
    expect(revisions[0].kind).toBe("inline");
    expect(revisions[0].original).toBe("");
    expect(revisions[0].replacement.trim()).toBe("strong");
    expect(revisions[0].from).toBeGreaterThanOrEqual(from);
    expect(revisions[0].to).toBeLessThanOrEqual(to);
  });

  it("skips code blocks when extracting trackable paragraphs", () => {
    const doc = schema.nodeFromJSON({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "First prose paragraph." }] },
        { type: "codeBlock", content: [{ type: "text", text: "const x = 1;" }] },
        { type: "paragraph", content: [{ type: "text", text: "Second prose paragraph." }] },
      ],
    });

    const paragraphs = extractTrackableParagraphs(doc);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].text).toBe("First prose paragraph.");
    expect(paragraphs[1].text).toBe("Second prose paragraph.");
  });

  it("only emits reorder when gaps between paragraphs are empty blank lines", () => {
    const docWithGap = schema.nodeFromJSON({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "First prose paragraph." }] },
        { type: "paragraph", content: [] },
        { type: "paragraph", content: [{ type: "text", text: "Second prose paragraph." }] },
      ],
    });
    const gapParas = extractTrackableParagraphs(docWithGap);
    const gapRevs = computeRevisionsFromParagraphs(
      gapParas,
      "[P2] Second prose paragraph.\n\n[P1] First prose paragraph.",
      { allowBlankLineSeparators: true, doc: docWithGap },
    );
    expect(gapRevs.some((r) => r.kind === "reorder")).toBe(true);

    const docWithDivider = schema.nodeFromJSON({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "First prose paragraph." }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Results" }] },
        { type: "paragraph", content: [{ type: "text", text: "Second prose paragraph." }] },
      ],
    });
    const divParas = extractTrackableParagraphs(docWithDivider);
    const divRevs = computeRevisionsFromParagraphs(
      divParas,
      "[P2] Second prose paragraph.\n\n[P1] First prose paragraph.",
      { allowBlankLineSeparators: true, doc: docWithDivider },
    );
    expect(divRevs.some((r) => r.kind === "reorder")).toBe(false);
  });
});
