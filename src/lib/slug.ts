/**
 * Build a GitHub-style heading slug (lowercase, spaces→dashes, drop punctuation).
 * Keeps letters, combining marks (so Thai vowels survive), numbers, spaces and
 * hyphens.
 */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}
