import { describe, it, expect, vi, afterEach } from "vitest";
import StarterKit from "@tiptap/starter-kit";
import { getSchema } from "@tiptap/core";
import { extractTrackableParagraphs } from "./revisionDiff";
import {
  REFINE_PRESETS,
  buildRefineMessages,
  chunkParagraphs,
  fetchAiRefinement,
} from "./aiRefine";

const schema = getSchema([StarterKit]);

function makeParagraphs(texts: string[]) {
  const doc = schema.nodeFromJSON({
    type: "doc",
    content: texts.map((text) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    })),
  });
  return extractTrackableParagraphs(doc);
}

describe("aiRefine", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("chunks paragraphs by maxParagraphs and maxChars", () => {
    const paras = makeParagraphs([
      "One.",
      "Two.",
      "Three.",
      "Four.",
      "Five.",
    ]);
    const chunks = chunkParagraphs(paras, 2, 100);
    expect(chunks.map((c) => c.length)).toEqual([2, 2, 1]);

    const charChunks = chunkParagraphs(
      makeParagraphs(["a".repeat(60), "b".repeat(60), "c".repeat(50)]),
      10,
      100,
    );
    expect(charChunks.map((c) => c.length)).toEqual([1, 1, 1]);
  });

  it("builds tagged [Pn] prompts respecting allowReorder and writingMode", () => {
    const paras = makeParagraphs(["First paragraph.", "Second paragraph."]);
    const messages = buildRefineMessages({
      paragraphs: paras,
      instruction: REFINE_PRESETS.find((p) => p.id === "restructure")!.instruction,
      writingMode: "academic",
      allowReorder: true,
    });

    expect(messages.system).toContain("MAY reorder");
    expect(messages.system).toContain("formal scholarly prose");
    expect(messages.user).toContain("[P1] First paragraph.");
    expect(messages.user).toContain("[P2] Second paragraph.");
  });

  it("calls Ollama /api/chat and returns text, handles abort, and surfaces HTTP errors", async () => {
    const paras = makeParagraphs(["Hello world."]);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: { content: "[P1] Hello everyone." } }),
    } as Response);

    const out = await fetchAiRefinement({
      url: "http://localhost:11434/",
      model: "llama3.2",
      paragraphs: paras,
      instruction: "Polish",
    });
    expect(out).toBe("[P1] Hello everyone.");
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://localhost:11434/api/chat",
      expect.objectContaining({ method: "POST" }),
    );

    const controller = new AbortController();
    controller.abort();
    const aborted = await fetchAiRefinement({
      url: "http://localhost:11434",
      model: "llama3.2",
      paragraphs: paras,
      instruction: "Polish",
      signal: controller.signal,
    });
    expect(aborted).toBe("");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => "boom",
    } as Response);
    await expect(
      fetchAiRefinement({
        url: "http://localhost:11434",
        model: "llama3.2",
        paragraphs: paras,
        instruction: "Polish",
      }),
    ).rejects.toThrow("Ollama refine error: 500 boom");
  });
});
