import { describe, it, expect, vi } from "vitest";
import {
  scoreTextMatch,
  extractContentSnippet,
  runUniversalSearch,
  type UniversalSearchNote,
  type SettingSearchEntry,
} from "./universalSearch";

const sampleNotes: UniversalSearchNote[] = [
  {
    path: "/CapyEditHome/General/Alpha Guide.md",
    name: "Alpha Guide.md",
    title: "Alpha Guide",
    projectName: "General",
    updatedAt: 1000,
    profileId: "personal",
    profileName: "Personal",
    profileEmoji: "🌿",
  },
  {
    path: "/CapyEditHome/Work/Ollama Notes.md",
    name: "Ollama Notes.md",
    title: "Ollama Notes",
    projectName: "Work",
    updatedAt: 2000,
    profileId: "work",
    profileName: "Work",
    profileEmoji: "💼",
  },
  {
    path: "/CapyEditHome/Work/Sprint Plan.md",
    name: "Sprint Plan.md",
    title: "Sprint Plan",
    projectName: "Work",
    updatedAt: 3000,
    profileId: "work",
    profileName: "Work",
    profileEmoji: "💼",
  },
];

const sampleSettings: SettingSearchEntry[] = [
  {
    id: "ollama",
    title: "Ollama AI & Web Search",
    subtitle: "Configure local server URL, model selection, and web search API",
    categoryLabel: "Ollama",
    keywords: ["ai", "llm", "model", "server"],
    icon: "sparkles",
    onSelect: vi.fn(),
  },
  {
    id: "dark-theme",
    title: "Dark Theme",
    subtitle: "Switch appearance to Obsidian Graphite dark mode",
    categoryLabel: "Appearance",
    keywords: ["night", "obsidian", "mode"],
    icon: "moon",
    onSelect: vi.fn(),
  },
  {
    id: "home-folder",
    title: "Workspace Home Folder",
    subtitle: "Choose where CapyEditHome stores projects and markdown notes",
    categoryLabel: "General",
    keywords: ["directory", "storage", "path"],
    icon: "folder",
    onSelect: vi.fn(),
  },
];

describe("scoreTextMatch", () => {
  it("ranks exact > prefix > word boundary > substring > multi-token > fuzzy > unmatched", () => {
    const exact = scoreTextMatch("Dark Theme", "dark theme");
    const prefix = scoreTextMatch("Dark Theme Mode", "dark theme");
    const boundary = scoreTextMatch("Switch Dark Theme", "dark");
    const substring = scoreTextMatch("Superdark", "dark");
    const multiToken = scoreTextMatch("Dark Obsidian Mode", "obsidian dark");
    const fuzzy = scoreTextMatch("Digital Architecture", "dar");
    const exactDar = scoreTextMatch("Dark", "dark");
    const unmatched = scoreTextMatch("Light Paper", "dark");

    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(boundary);
    expect(boundary).toBeGreaterThan(substring);
    expect(substring).toBeGreaterThan(multiToken);
    expect(multiToken).toBeGreaterThan(fuzzy);
    expect(fuzzy).toBeGreaterThan(0);
    expect(exactDar).toBe(1000);
    expect(unmatched).toBe(0);
  });
});

describe("extractContentSnippet", () => {
  it("extracts highlighted snippet with line number, ellipses, and match count", () => {
    const body = [
      "# Title",
      "Introductory paragraph before anything interesting happens here in this long document.",
      "Line three mentions quantum liquid glass interfaces and quantum animations cleanly at the end of a very long sentence.",
      "Another quantum mention.",
    ].join("\n");

    const extracted = extractContentSnippet(body, "quantum", 22);
    expect(extracted).not.toBeNull();
    expect(extracted?.matchCount).toBe(3);
    expect(extracted?.snippet.lineNumber).toBe(3);
    expect(extracted?.snippet.match).toBe("quantum");
    expect(extracted?.snippet.before.startsWith("…")).toBe(true);
    expect(extracted?.snippet.after.endsWith("…")).toBe(true);
  });

  it("supports multi-word content queries across separated words", () => {
    const body = "Setting up workspace folders\nEverything lives inside CapyEditHome cleanly.";
    const extracted = extractContentSnippet(body, "workspace capyedithome", 25);
    expect(extracted).not.toBeNull();
    expect(extracted?.snippet.lineNumber).toBe(1);
    expect(extracted?.matchCount).toBe(2);
  });
});

describe("runUniversalSearch", () => {
  const contentByPath = new Map<string, string>([
    [
      "/CapyEditHome/General/Alpha Guide.md",
      "# Alpha Guide\nWelcome to CapyEdit!\nUse Cmd+F for universal search across Ollama and notes.",
    ],
    [
      "/CapyEditHome/Work/Sprint Plan.md",
      "# Q4 Goals\nMigrate ollama pipeline into streaming worker.",
    ],
  ]);

  it("shows quick notes (current note first) and quick settings when query is empty", () => {
    const result = runUniversalSearch({
      query: "",
      scope: "all",
      notes: sampleNotes,
      contentByPath,
      settings: sampleSettings,
      currentFilePath: "/CapyEditHome/Work/Sprint Plan.md",
    });

    expect(result.notes[0].note.title).toBe("Sprint Plan");
    expect(result.notes.slice(1).map((r) => r.note.title)).toEqual([
      "Alpha Guide",
      "Ollama Notes",
    ]);
    expect(result.content).toEqual([]);
    expect(result.settings).toHaveLength(3);
    expect(result.counts.notes).toBe(3);
    expect(result.counts.settings).toBe(3);
  });

  it("searches notes, content, and settings simultaneously and deduplicates in 'all' scope", () => {
    // Also put body match inside Ollama Notes so it matches both title and content
    const fullContent = new Map(contentByPath);
    fullContent.set("/CapyEditHome/Work/Ollama Notes.md", "Running ollama serve locally.");

    const allResult = runUniversalSearch({
      query: "ollama",
      scope: "all",
      notes: sampleNotes,
      contentByPath: fullContent,
      settings: sampleSettings,
      currentFilePath: null,
    });

    // Title hit "Ollama Notes" appears under notes with its snippet, not duplicated in content
    expect(allResult.notes.map((n) => n.note.title)).toEqual(["Ollama Notes"]);
    expect(allResult.notes[0].snippet?.match.toLowerCase()).toBe("ollama");
    expect(allResult.content.map((c) => c.note.title)).toEqual([
      "Alpha Guide",
      "Sprint Plan",
    ]);
    expect(allResult.settings.map((s) => s.entry.id)).toEqual(["ollama"]);
    expect(allResult.counts.all).toBe(4);
    expect(allResult.counts.content).toBe(3);

    // Content scope includes ALL 3 content-matching notes (including title match)
    const contentOnly = runUniversalSearch({
      query: "ollama",
      scope: "content",
      notes: sampleNotes,
      contentByPath: fullContent,
      settings: sampleSettings,
      currentFilePath: null,
    });
    expect(contentOnly.content.map((c) => c.note.title)).toEqual([
      "Alpha Guide",
      "Ollama Notes",
      "Sprint Plan",
    ]);
    expect(contentOnly.flat.every((r) => r.kind === "content")).toBe(true);
  });

  it("matches settings by keyword and restricts flat results to active scope", () => {
    const result = runUniversalSearch({
      query: "obsidian",
      scope: "settings",
      notes: sampleNotes,
      contentByPath,
      settings: sampleSettings,
      currentFilePath: null,
    });

    expect(result.settings).toHaveLength(1);
    expect(result.settings[0].entry.title).toBe("Dark Theme");
    expect(result.flat).toEqual(result.settings);
    expect(result.notes).toEqual([]);
    expect(result.content).toEqual([]);
  });
});
