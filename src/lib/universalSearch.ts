import { compareNotesByName, type WorkspaceNote } from "./workspaceFs";

export type UniversalSearchScope = "all" | "notes" | "content" | "settings";

export type UniversalSearchNote = WorkspaceNote & {
  profileId?: string;
  profileName?: string;
  profileEmoji?: string;
};

export interface ContentSnippet {
  before: string;
  match: string;
  after: string;
  lineNumber: number;
  query: string;
}

export type SettingIconId =
  | "settings"
  | "folder"
  | "sun"
  | "moon"
  | "leaf"
  | "sparkles"
  | "bot"
  | "export"
  | "keyboard"
  | "zen"
  | "status"
  | "search";

export interface SettingSearchEntry {
  id: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  keywords: string[];
  icon: SettingIconId;
  badge?: string;
  onSelect: () => void;
}

export interface NoteTitleResult {
  kind: "note";
  id: string;
  note: UniversalSearchNote;
  score: number;
  snippet: ContentSnippet | null;
}

export interface NoteContentResult {
  kind: "content";
  id: string;
  note: UniversalSearchNote;
  score: number;
  snippet: ContentSnippet;
  matchCount: number;
}

export interface SettingResult {
  kind: "setting";
  id: string;
  entry: SettingSearchEntry;
  score: number;
}

export type UniversalSearchResult = NoteTitleResult | NoteContentResult | SettingResult;

export interface UniversalSearchOptions {
  query: string;
  scope: UniversalSearchScope;
  notes: UniversalSearchNote[];
  contentByPath: ReadonlyMap<string, string>;
  settings: SettingSearchEntry[];
  currentFilePath: string | null;
  limitPerSection?: number;
}

export interface UniversalSearchResponse {
  notes: NoteTitleResult[];
  content: NoteContentResult[];
  settings: SettingResult[];
  counts: {
    all: number;
    notes: number;
    content: number;
    settings: number;
  };
  flat: UniversalSearchResult[];
}

const WORD_BOUNDARY_RE = /[\s\-_./:#()[\]]/;

function normalizePathKey(rawPath: string): string {
  return rawPath.replace(/\\/g, "/").trim().replace(/\/+$/, "");
}

/**
 * Score a candidate text string against a user search query.
 * Higher is a stronger match: exact (1000) > prefix (800) > word-boundary (620)
 * > substring (350..450) > multi-token (260..340) > subsequence fuzzy (40..180) > 0.
 */
export function scoreTextMatch(text: string, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  const hay = text.toLowerCase();
  if (!query || !hay) return 0;

  if (hay === query) return 1000;
  if (hay.startsWith(query)) return 800;

  let searchFrom = 0;
  let firstSubstringIdx = -1;
  while (searchFrom < hay.length) {
    const idx = hay.indexOf(query, searchFrom);
    if (idx === -1) break;
    if (firstSubstringIdx === -1) firstSubstringIdx = idx;
    if (idx > 0 && WORD_BOUNDARY_RE.test(hay[idx - 1])) {
      return 620;
    }
    searchFrom = idx + 1;
  }

  if (firstSubstringIdx !== -1) {
    return 450 - Math.min(100, firstSubstringIdx);
  }

  const tokens = query.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((t) => hay.includes(t))) {
    const firstSum = tokens.reduce((sum, token) => sum + hay.indexOf(token), 0);
    return Math.max(260, 340 - Math.min(80, Math.floor(firstSum / tokens.length)));
  }

  // Fuzzy subsequence match for non-whitespace characters
  const compactQuery = tokens.join("");
  if (compactQuery.length < 2) return 0;

  let qi = 0;
  let gaps = 0;
  let lastMatchedIdx = -1;
  for (let hi = 0; hi < hay.length && qi < compactQuery.length; hi += 1) {
    if (hay[hi] === compactQuery[qi]) {
      if (lastMatchedIdx !== -1 && hi - lastMatchedIdx > 1) {
        gaps += hi - lastMatchedIdx - 1;
      }
      lastMatchedIdx = hi;
      qi += 1;
    }
  }

  if (qi < compactQuery.length) return 0;
  return Math.max(40, 180 - Math.min(140, gaps * 6));
}

function countOccurrences(hayLower: string, needleLower: string): number {
  if (!needleLower) return 0;
  let count = 0;
  let from = 0;
  while (from < hayLower.length) {
    const idx = hayLower.indexOf(needleLower, from);
    if (idx === -1) break;
    count += 1;
    from = idx + Math.max(1, needleLower.length);
  }
  return count;
}

/** Extract a single-line highlighted snippet and total match count from note body content. */
export function extractContentSnippet(
  content: string,
  rawQuery: string,
  radius = 44,
): { snippet: ContentSnippet; matchCount: number } | null {
  const trimmed = rawQuery.trim();
  if (!trimmed || !content) return null;

  const lowerContent = content.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();

  let matchIdx = lowerContent.indexOf(lowerQuery);
  let matchLen = trimmed.length;
  let matchedTerm = trimmed;
  let matchCount = 0;

  if (matchIdx !== -1) {
    matchCount = countOccurrences(lowerContent, lowerQuery);
  } else {
    const tokens = lowerQuery.split(/\s+/).filter(Boolean);
    if (tokens.length <= 1 || !tokens.every((t) => lowerContent.includes(t))) {
      return null;
    }
    let earliestIdx = Number.POSITIVE_INFINITY;
    let earliestToken = tokens[0];
    for (const token of tokens) {
      const idx = lowerContent.indexOf(token);
      matchCount += countOccurrences(lowerContent, token);
      if (idx !== -1 && idx < earliestIdx) {
        earliestIdx = idx;
        earliestToken = token;
      }
    }
    if (!Number.isFinite(earliestIdx)) return null;
    matchIdx = earliestIdx;
    matchLen = earliestToken.length;
    matchedTerm = earliestToken;
  }

  let lineNumber = 1;
  for (let i = 0; i < matchIdx; i += 1) {
    if (content.charCodeAt(i) === 10) {
      lineNumber += 1;
    }
  }

  const sliceStart = Math.max(0, matchIdx - radius);
  const sliceEnd = Math.min(content.length, matchIdx + matchLen + radius);

  const rawBefore = content.slice(sliceStart, matchIdx).replace(/\s+/g, " ");
  const rawMatch = content.slice(matchIdx, matchIdx + matchLen).replace(/\s+/g, " ");
  const rawAfter = content.slice(matchIdx + matchLen, sliceEnd).replace(/\s+/g, " ");

  const before =
    sliceStart > 0 ? `…${rawBefore.replace(/^\s+/, "")}` : rawBefore.replace(/^\s+/, "");
  const after =
    sliceEnd < content.length ? `${rawAfter.replace(/\s+$/, "")}…` : rawAfter.replace(/\s+$/, "");

  return {
    snippet: {
      before,
      match: rawMatch,
      after,
      lineNumber,
      query: matchedTerm,
    },
    matchCount: Math.max(1, matchCount),
  };
}

function getBodyForNote(
  note: UniversalSearchNote,
  contentByPath: ReadonlyMap<string, string>,
): string | undefined {
  const direct = contentByPath.get(note.path);
  if (direct !== undefined) return direct;
  const targetKey = normalizePathKey(note.path);
  for (const [key, value] of contentByPath.entries()) {
    if (normalizePathKey(key) === targetKey) {
      return value;
    }
  }
  return undefined;
}

/** Run real-time universal search across note titles, note body content, and settings. */
export function runUniversalSearch({
  query,
  scope,
  notes,
  contentByPath,
  settings,
  currentFilePath,
  limitPerSection = 12,
}: UniversalSearchOptions): UniversalSearchResponse {
  const trimmed = query.trim();
  const normalizedCurrent = currentFilePath ? normalizePathKey(currentFilePath) : null;

  if (!trimmed) {
    const orderedNotes = [...notes].sort((a, b) => {
      const aCurrent = normalizedCurrent !== null && normalizePathKey(a.path) === normalizedCurrent;
      const bCurrent = normalizedCurrent !== null && normalizePathKey(b.path) === normalizedCurrent;
      if (aCurrent !== bCurrent) return aCurrent ? -1 : 1;
      return compareNotesByName(a, b);
    });

    const noteLimit = scope === "notes" ? limitPerSection : 6;
    const quickNotes: NoteTitleResult[] = orderedNotes.slice(0, noteLimit).map((note) => ({
      kind: "note",
      id: `note:${note.path}`,
      note,
      score: 0,
      snippet: null,
    }));

    const settingLimit = scope === "settings" ? settings.length : 6;
    const quickSettings: SettingResult[] = settings.slice(0, settingLimit).map((entry) => ({
      kind: "setting",
      id: `setting:${entry.id}`,
      entry,
      score: 0,
    }));

    const counts = {
      all: notes.length + settings.length,
      notes: notes.length,
      content: 0,
      settings: settings.length,
    };

    const flat: UniversalSearchResult[] =
      scope === "notes"
        ? quickNotes
        : scope === "content"
          ? []
          : scope === "settings"
            ? quickSettings
            : [...quickNotes, ...quickSettings];

    return {
      notes: scope === "settings" || scope === "content" ? [] : quickNotes,
      content: [],
      settings: scope === "notes" || scope === "content" ? [] : quickSettings,
      counts,
      flat,
    };
  }

  // 1. Score Note titles & project names
  const scoredNotes: NoteTitleResult[] = [];
  for (const note of notes) {
    const titleScore = scoreTextMatch(note.title, trimmed);
    const projectScore = Math.round(scoreTextMatch(note.projectName, trimmed) * 0.65);
    const bestScore = Math.max(titleScore, projectScore);
    if (bestScore <= 0) continue;

    const body = getBodyForNote(note, contentByPath);
    const extracted = body ? extractContentSnippet(body, trimmed) : null;
    scoredNotes.push({
      kind: "note",
      id: `note:${note.path}`,
      note,
      score: bestScore + (extracted ? 40 : 0),
      snippet: extracted ? extracted.snippet : null,
    });
  }

  scoredNotes.sort((a, b) => b.score - a.score || compareNotesByName(a.note, b.note));
  const topNotes = scoredNotes.slice(0, limitPerSection);
  const topNotePathSet = new Set(topNotes.map((r) => normalizePathKey(r.note.path)));

  // 2. Scan Note body content across all notes
  const allContentMatches: NoteContentResult[] = [];
  for (const note of notes) {
    const body = getBodyForNote(note, contentByPath);
    if (!body) continue;
    const extracted = extractContentSnippet(body, trimmed);
    if (!extracted) continue;

    allContentMatches.push({
      kind: "content",
      id: `content:${note.path}`,
      note,
      score: 300 + Math.min(200, extracted.matchCount * 25),
      snippet: extracted.snippet,
      matchCount: extracted.matchCount,
    });
  }

  allContentMatches.sort(
    (a, b) =>
      b.matchCount - a.matchCount ||
      b.score - a.score ||
      compareNotesByName(a.note, b.note),
  );

  const contentTabResults = allContentMatches.slice(0, limitPerSection);
  const dedupedContentResults = allContentMatches
    .filter((item) => !topNotePathSet.has(normalizePathKey(item.note.path)))
    .slice(0, limitPerSection);

  // 3. Score Settings
  const scoredSettings: SettingResult[] = [];
  for (const entry of settings) {
    const titleScore = scoreTextMatch(entry.title, trimmed);
    const subtitleScore = Math.round(scoreTextMatch(entry.subtitle, trimmed) * 0.72);
    const categoryScore = Math.round(scoreTextMatch(entry.categoryLabel, trimmed) * 0.68);
    let keywordScore = 0;
    for (const kw of entry.keywords) {
      keywordScore = Math.max(keywordScore, Math.round(scoreTextMatch(kw, trimmed) * 0.85));
    }
    const bestScore = Math.max(titleScore, subtitleScore, categoryScore, keywordScore);
    if (bestScore <= 0) continue;

    scoredSettings.push({
      kind: "setting",
      id: `setting:${entry.id}`,
      entry,
      score: bestScore,
    });
  }

  scoredSettings.sort(
    (a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title),
  );
  const topSettings = scoredSettings.slice(0, limitPerSection);

  const activeContent = scope === "content" ? contentTabResults : dedupedContentResults;
  const counts = {
    all: topNotes.length + dedupedContentResults.length + topSettings.length,
    notes: topNotes.length,
    content: contentTabResults.length,
    settings: topSettings.length,
  };

  let flat: UniversalSearchResult[];
  if (scope === "notes") {
    flat = topNotes;
  } else if (scope === "content") {
    flat = contentTabResults;
  } else if (scope === "settings") {
    flat = topSettings;
  } else {
    flat = [...topNotes, ...dedupedContentResults, ...topSettings];
  }

  return {
    notes: scope === "all" || scope === "notes" ? topNotes : [],
    content: scope === "all" || scope === "content" ? activeContent : [],
    settings: scope === "all" || scope === "settings" ? topSettings : [],
    counts,
    flat,
  };
}
