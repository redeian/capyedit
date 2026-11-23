import { describe, it, expect, vi, afterEach } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  extractRecentSentence,
  extractParagraphBlocks,
  extractDocumentSentences,
  buildGrammarMessages,
  parseGrammarResponse,
  resolveGrammarEdits,
  fetchGrammarFixes,
  makeIgnoreKey,
} from "./grammarAssist";

function createEditor(html: string) {
  return new Editor({
    extensions: [StarterKit],
    content: html,
  });
}

describe("extractRecentSentence", () => {
  it("extracts completed sentence and maps offsets accurately across inline marks", () => {
    const ed = createEditor(
      "<p>First sentence is ok. The <strong>results</strong> shows that it work.</p>",
    );

    const endPos = ed.state.doc.content.size - 1;
    const extracted = extractRecentSentence(ed.state.doc, endPos);

    expect(extracted).not.toBeNull();
    expect(extracted?.isComplete).toBe(true);
    expect(extracted?.sentence).toBe("The results shows that it work.");

    const showsIdx = extracted!.sentence.indexOf("shows");
    const from = extracted!.mapOffset(showsIdx);
    const to = extracted!.mapEndOffset(showsIdx + "shows".length);
    expect(ed.state.doc.textBetween(from, to, "\n")).toBe("shows");

    const resultsIdx = extracted!.sentence.indexOf("results");
    const rFrom = extracted!.mapOffset(resultsIdx);
    const rTo = extracted!.mapEndOffset(resultsIdx + "results".length);
    expect(ed.state.doc.textBetween(rFrom, rTo, "\n")).toBe("results");

    ed.destroy();
  });

  it("extracts previous paragraph sentence when cursor just pressed Enter onto empty paragraph", () => {
    const ed = createEditor("<p>The system work well today.</p><p></p>");
    const emptyParaPos = ed.state.doc.content.size - 1;

    const extracted = extractRecentSentence(ed.state.doc, emptyParaPos);
    expect(extracted).not.toBeNull();
    expect(extracted?.isComplete).toBe(true);
    expect(extracted?.sentence).toBe("The system work well today.");
    expect(ed.state.doc.textBetween(extracted!.from, extracted!.to, "\n")).toBe(
      "The system work well today.",
    );

    ed.destroy();
  });

  it("returns null in headings, code blocks, or fragments that are too short", () => {
    const ed = createEditor(
      "<h1>Heading text here.</h1><p>Hi.</p><pre><code>const x = 1;</code></pre>",
    );

    // Heading
    expect(extractRecentSentence(ed.state.doc, 10)).toBeNull();

    // Short paragraph ("Hi.")
    let shortEnd = 0;
    let codePos = 0;
    ed.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "Hi.") {
        shortEnd = pos + node.text.length;
      }
      if (node.type.name === "codeBlock") {
        codePos = pos + 2;
      }
      return true;
    });
    expect(extractRecentSentence(ed.state.doc, shortEnd)).toBeNull();
    expect(extractRecentSentence(ed.state.doc, codePos)).toBeNull();

    ed.destroy();
  });
});

describe("buildGrammarMessages & parseGrammarResponse", () => {
  it("builds categorized JSON instructions tailored to writingMode", () => {
    const { system, user } = buildGrammarMessages(
      "The results shows gains.",
      "academic",
    );
    expect(system).toContain("JSON");
    expect(system).toContain('"grammar"');
    expect(system).toContain('"style"');
    expect(system).toContain("native speaker");
    expect(system).toContain("formal scholarly prose");
    expect(user).toContain("The results shows gains.");
  });

  it("parses valid JSON, fenced JSON, normalizes categories to grammar or style, and filters no-op entries", () => {
    expect(
      parseGrammarResponse(
        '```json\n{"edits":[{"category":"tone","original":"good","replacement":"robust","reason":"natural academic style"},{"original":"shows","replacement":"show","reason":"subject-verb agreement"},{"original":"same","replacement":"same","reason":"noop"}]}\n```',
      ),
    ).toEqual([
      {
        category: "style",
        original: "good",
        replacement: "robust",
        reason: "natural academic style",
      },
      {
        category: "grammar",
        original: "shows",
        replacement: "show",
        reason: "subject-verb agreement",
      },
    ]);

    expect(parseGrammarResponse("not json at all")).toEqual([]);
  });
});

describe("resolveGrammarEdits", () => {
  it("maps verbatim non-overlapping spans, guards word boundaries, and skips ignored keys", () => {
    const ed = createEditor("<p>This is a good results.</p>");
    const endPos = ed.state.doc.content.size - 1;
    const extracted = extractRecentSentence(ed.state.doc, endPos)!;

    const ignored = new Set([makeIgnoreKey("is", "are")]);
    const suggestions = resolveGrammarEdits(
      extracted,
      [
        { original: "is", replacement: "are", reason: "ignored" },
        { original: "results", replacement: "result", reason: "singular noun" },
      ],
      ignored,
    );

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].original).toBe("results");
    expect(
      ed.state.doc.textBetween(suggestions[0].from, suggestions[0].to, "\n"),
    ).toBe("results");

    // Verify "is" does not falsely match inside "This"
    const boundaryOnly = resolveGrammarEdits(extracted, [
      { original: "is", replacement: "are", reason: "agreement" },
    ]);
    expect(
      ed.state.doc.textBetween(boundaryOnly[0].from, boundaryOnly[0].to, "\n"),
    ).toBe("is");
    expect(boundaryOnly[0].from).toBeGreaterThan(5);

    ed.destroy();
  });
});

describe("fetchGrammarFixes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("queries Ollama /api/chat with json format and parses edits", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: {
            content: JSON.stringify({
              edits: [
                {
                  original: "work",
                  replacement: "works",
                  reason: "subject-verb agreement",
                },
              ],
            }),
          },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const edits = await fetchGrammarFixes({
      url: "http://localhost:11434/",
      model: "qwen2.5:1.5b",
      sentence: "It work well.",
    });

    expect(edits).toEqual([
      {
        category: "grammar",
        original: "work",
        replacement: "works",
        reason: "subject-verb agreement",
      },
    ]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:11434/api/chat");
    const body = JSON.parse(init.body as string);
    expect(body.stream).toBe(false);
    expect(body.think).toBe(false);
    expect(body.format).toBe("json");
  });

  it("returns empty array cleanly when aborted", async () => {
    const controller = new AbortController();
    controller.abort();

    const edits = await fetchGrammarFixes({
      url: "http://localhost:11434",
      model: "llama3.2",
      sentence: "It work well.",
      signal: controller.signal,
    });
    expect(edits).toEqual([]);
  });
});

describe("extractParagraphBlocks", () => {
  it("extracts prose paragraphs skipping headings and code blocks, and supports selection scoping", () => {
    const ed = createEditor(
      "<h1>Paper Title</h1>" +
        "<p>First <em>paragraph</em> has an error.</p>" +
        "<pre><code>const x = 1;</code></pre>" +
        "<p>Second paragraph also need review.</p>",
    );

    const allBlocks = extractParagraphBlocks(ed.state.doc);
    expect(allBlocks).toHaveLength(2);
    expect(allBlocks[0].sentence).toBe("First paragraph has an error.");
    expect(allBlocks[1].sentence).toBe("Second paragraph also need review.");

    const paraIdx = allBlocks[0].sentence.indexOf("paragraph");
    const pFrom = allBlocks[0].mapOffset(paraIdx);
    const pTo = allBlocks[0].mapEndOffset(paraIdx + "paragraph".length);
    expect(ed.state.doc.textBetween(pFrom, pTo, "\n")).toBe("paragraph");

    // Selection scoped to second paragraph only returns second paragraph
    const scoped = extractParagraphBlocks(ed.state.doc, {
      from: allBlocks[1].from,
      to: allBlocks[1].from + 5,
    });
    expect(scoped).toHaveLength(1);
    expect(scoped[0].sentence).toBe("Second paragraph also need review.");

    ed.destroy();
  });
});

describe("extractDocumentSentences", () => {
  it("splits paragraphs sentence by sentence while preserving academic abbreviations and mark offsets", () => {
    const ed = createEditor(
      "<h1>Title</h1>" +
        "<p>We used <strong>several</strong> methods, e.g. transformers, to test this. Results shows strong gains!</p>" +
        "<pre><code>skip();</code></pre>" +
        "<p>Final sentence needs polish.</p>",
    );

    const sentences = extractDocumentSentences(ed.state.doc);
    expect(sentences).toHaveLength(3);
    expect(sentences[0].sentence).toBe(
      "We used several methods, e.g. transformers, to test this.",
    );
    expect(sentences[1].sentence).toBe("Results shows strong gains!");
    expect(sentences[2].sentence).toBe("Final sentence needs polish.");

    const showsIdx = sentences[1].sentence.indexOf("shows");
    const from = sentences[1].mapOffset(showsIdx);
    const to = sentences[1].mapEndOffset(showsIdx + "shows".length);
    expect(ed.state.doc.textBetween(from, to, "\n")).toBe("shows");

    ed.destroy();
  });
});
