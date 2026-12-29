import { describe, it, expect, vi, afterEach } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  extractCompletionContext,
  buildCompletionMessages,
  sanitizeCompletion,
  takeNextWord,
  fetchInlineCompletion,
  MAX_PREFIX_CHARS,
  MAX_SUFFIX_CHARS,
} from "./writingAutocomplete";

function createTestDoc(html: string) {
  const ed = new Editor({
    extensions: [StarterKit],
    content: html,
  });
  return ed;
}

describe("extractCompletionContext", () => {
  it("extracts nested heading hierarchy up to cursor and excludes later headings", () => {
    const ed = createTestDoc(
      "<h1>Paper Title</h1>" +
        "<h2>1. Introduction</h2>" +
        "<p>Background context.</p>" +
        "<h2>2. Methods</h2>" +
        "<h3>2.1 Dataset</h3>" +
        "<p>We evaluate our model on</p>" +
        "<h3>2.2 Future Section</h3>" +
        "<p>Later text here.</p>",
    );

    const targetOffset = ed.state.doc.textBetween(0, ed.state.doc.content.size, "\n").indexOf("Later text");
    // Find exact pos right after "We evaluate our model on"
    let cursorPos = 0;
    ed.state.doc.descendants((node, pos) => {
      if (node.isText && node.text?.includes("We evaluate our model on")) {
        cursorPos = pos + "We evaluate our model on".length;
        return false;
      }
      return true;
    });
    expect(targetOffset).toBeGreaterThan(0);

    const ctx = extractCompletionContext(ed.state.doc, cursorPos);
    expect(ctx.headingTrail).toEqual([
      "Paper Title",
      "2. Methods",
      "2.1 Dataset",
    ]);
    expect(ctx.prefix).toContain("We evaluate our model on");
    expect(ctx.suffix).toContain("2.2 Future Section");
    ed.destroy();
  });

  it("caps prefix to MAX_PREFIX_CHARS and suffix to MAX_SUFFIX_CHARS", () => {
    const longPrefix = "a".repeat(MAX_PREFIX_CHARS + 500);
    const longSuffix = "b".repeat(MAX_SUFFIX_CHARS + 200);
    const ed = createTestDoc(`<p>${longPrefix}${longSuffix}</p>`);

    const cursorPos = 1 + longPrefix.length;
    const ctx = extractCompletionContext(ed.state.doc, cursorPos);

    expect(ctx.prefix.length).toBe(MAX_PREFIX_CHARS);
    expect(ctx.suffix.length).toBe(MAX_SUFFIX_CHARS);
    ed.destroy();
  });
});

describe("buildCompletionMessages", () => {
  it("includes section outline when headingTrail is present", () => {
    const { system, user } = buildCompletionMessages(
      {
        headingTrail: ["Paper", "Methods"],
        prefix: "The baseline relies on",
        suffix: "",
      },
      "academic",
    );

    expect(system).toContain("NEVER fabricate citations");
    expect(system).toContain("DOIs");
    expect(user).toContain("Section outline: Paper > Methods");
    expect(user).toContain("The baseline relies on<CURSOR>");
  });

  it("omits outline when headingTrail is empty and adapts mode instructions", () => {
    const concise = buildCompletionMessages(
      { headingTrail: [], prefix: "Write less", suffix: "end." },
      "concise",
    );
    expect(concise.user).toBe("Write less<CURSOR>end.");
    expect(concise.system).toContain("tight, direct");

    const creative = buildCompletionMessages(
      { headingTrail: [], prefix: "Rain fell", suffix: "" },
      "creative",
    );
    expect(creative.system).toContain("narrative voice");
  });
});

describe("sanitizeCompletion", () => {
  it("strips code fences, echoed <CURSOR>, newlines, and outer quotes", () => {
    const cleaned = sanitizeCompletion(
      '```markdown\n"a noticeable improvement\nin accuracy."```<CURSOR>',
      "These results demonstrate ",
    );
    expect(cleaned).toBe("a noticeable improvement in accuracy.");
  });

  it("trims overlapping trailing words repeated from prefix", () => {
    const cleaned = sanitizeCompletion(
      "significantly improve the model accuracy on noisy benchmarks.",
      "Our experiments significantly improve the",
    );
    expect(cleaned).toBe(" model accuracy on noisy benchmarks.");
  });

  it("normalizes leading whitespace after space, punctuation, and mid-word", () => {
    expect(sanitizeCompletion("   next phrase", "Hello ")).toBe("next phrase");
    expect(sanitizeCompletion("however, it fails.", "First,")).toBe(
      " however, it fails.",
    );
    expect(sanitizeCompletion("ment shows gains.", "The experi")).toBe(
      "ment shows gains.",
    );
  });
});

describe("takeNextWord", () => {
  it("extracts leading whitespace plus the first English word", () => {
    expect(takeNextWord(" hello world today")).toEqual({
      chunk: " hello",
      rest: " world today",
    });
    expect(takeNextWord("single")).toEqual({ chunk: "single", rest: "" });
  });

  it("segments Thai text by word boundary instead of swallowing the whole sentence", () => {
    const first = takeNextWord("การทดสอบระบบเขียน");
    expect(first.chunk.length).toBeGreaterThan(0);
    expect(first.chunk.length).toBeLessThan("การทดสอบระบบเขียน".length);
    expect(first.chunk + first.rest).toBe("การทดสอบระบบเขียน");
  });
});

describe("fetchInlineCompletion", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("streams NDJSON chunks, disables thinking, and invokes incremental onUpdate", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      JSON.stringify({ message: { content: "robust " } }) + "\n",
      JSON.stringify({ message: { content: "generalization " } }) + "\n",
      JSON.stringify({ message: { content: "across tasks." } }) + "\n",
    ];
    let index = 0;
    const stream = new ReadableStream({
      pull(controller) {
        if (index < chunks.length) {
          controller.enqueue(encoder.encode(chunks[index++]));
        } else {
          controller.close();
        }
      },
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "application/x-ndjson" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const updates: string[] = [];
    const result = await fetchInlineCompletion({
      url: "http://localhost:11434/",
      model: "qwen2.5:1.5b",
      context: {
        headingTrail: ["Results"],
        prefix: "Our approach achieves ",
        suffix: "",
      },
      writingMode: "academic",
      onUpdate: (txt) => updates.push(txt),
    });

    expect(result).toBe("robust generalization across tasks.");
    expect(updates.length).toBeGreaterThanOrEqual(2);
    expect(updates[updates.length - 1]).toBe(result);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:11434/api/chat");
    const parsedBody = JSON.parse(init.body as string);
    expect(parsedBody.think).toBe(false);
    expect(parsedBody.stream).toBe(true);
    expect(parsedBody.options.num_predict).toBe(45);
  });

  it("returns empty string cleanly when aborted", async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await fetchInlineCompletion({
      url: "http://localhost:11434",
      model: "llama3.2",
      context: { headingTrail: [], prefix: "Hello ", suffix: "" },
      writingMode: "auto",
      signal: controller.signal,
    });

    expect(result).toBe("");
  });

  it("throws on non-OK HTTP responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Model not found", { status: 404 })),
    );

    await expect(
      fetchInlineCompletion({
        url: "http://localhost:11434",
        model: "missing-model",
        context: { headingTrail: [], prefix: "Hello ", suffix: "" },
        writingMode: "auto",
      }),
    ).rejects.toThrow("404");
  });
});
