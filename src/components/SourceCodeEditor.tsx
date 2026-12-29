import { useMemo, useCallback, useEffect, useRef, forwardRef, useImperativeHandle } from "react";
import hljs from "highlight.js/lib/common";
import latex from "highlight.js/lib/languages/latex";
import { mapTextPosition } from "../lib/cursor";

hljs.registerLanguage("latex", latex);

export interface SourceCodeHandle {
  /** Select a character range in the textarea and focus it. */
  selectRange(from: number, to: number): void;
  focus(): void;
  /** Scroll so the character offset is visible. */
  scrollTo(offset: number): void;
  /** Undo using shared plain-text history while preserving caret mapping. */
  undo(): void;
  /** Redo using shared plain-text history while preserving caret mapping. */
  redo(): void;
}

/** A character range to highlight (find/replace matches). */
export interface FindMatch {
  from: number;
  to: number;
}

interface SourceCodeEditorProps {
  content: string;
  onUpdate: (text: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  /** highlight.js language id (e.g. "yaml", "json"). */
  language: string;
  /** Find/replace matches to highlight (code/data mode). */
  findMatches?: FindMatch[];
  /** Index into findMatches for the current match (highlighted stronger). */
  findCurrentIndex?: number;
  zoom?: number;
  /** Soft-wrap long lines without altering source text. Defaults to true. */
  wordWrap?: boolean;
}

const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Syntax-highlighted, dependency-light source editor for code/data files
 * (YAML, JSON, TOML, shell, ...). Uses the classic "highlighted textarea":
 * a transparent-text <textarea> sits on top of a highlighted <pre>, scroll
 * positions are kept in sync, and the caret stays native (fast, no IME
 * issues) while the colors come from highlight.js.
 *
 * Undo/redo is routed to the shared document-level history (onUndo/onRedo) so
 * it stays consistent with the rest of the app; native textarea undo is
 * suppressed so the two never fight.
 */
export const SourceCodeEditor = forwardRef<SourceCodeHandle, SourceCodeEditorProps>(
  function SourceCodeEditor(
    { content, onUpdate, onUndo, onRedo, language, findMatches, findCurrentIndex, zoom = 100, wordWrap = true },
    ref,
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const highlightRef = useRef<HTMLDivElement>(null);
    const matchHighlightRef = useRef<HTMLDivElement>(null);
    const pendingSelectionRef = useRef<{ from: number; to: number; before: string } | null>(null);

    const html = useMemo(() => {
      try {
        if (language && language !== "plaintext" && hljs.getLanguage(language)) {
          return hljs.highlight(content, { language, ignoreIllegals: true }).value;
        }
        // highlight.js "plaintext" just HTML-escapes the content for display.
        return hljs.highlight(content, { language: "plaintext" }).value;
      } catch {
        return content
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
      }
    }, [content, language]);

    // Second layer: plain text with find-match <mark> highlights (transparent
    // text, only backgrounds draw) so found text is visibly highlighted over
    // the syntax-colored layer.
    const matchHtml = useMemo(() => {
      if (!findMatches || findMatches.length === 0) return "";
      let html = "";
      let cursor = 0;
      findMatches.forEach((m, i) => {
        const from = Math.max(0, m.from);
        const to = Math.min(content.length, m.to);
        if (to <= from || from < cursor) return;
        html += escapeHtml(content.slice(cursor, from));
        const cls = i === findCurrentIndex ? "find-current" : "find-match";
        html += `<mark class="${cls}">${escapeHtml(content.slice(from, to))}</mark>`;
        cursor = to;
      });
      html += escapeHtml(content.slice(cursor));
      return html;
    }, [content, findMatches, findCurrentIndex]);

    // Keep both highlight layers scroll-locked to the textarea's scroll.
    const handleScroll = useCallback(() => {
      const ta = textareaRef.current;
      const pre = highlightRef.current;
      const mpre = matchHighlightRef.current;
      if (!ta) return;
      if (pre) {
        pre.scrollTop = ta.scrollTop;
        pre.scrollLeft = ta.scrollLeft;
      }
      if (mpre) {
        mpre.scrollTop = ta.scrollTop;
        mpre.scrollLeft = ta.scrollLeft;
      }
    }, []);

    // Sync once on mount (in case the browser restores a scroll position).
    useEffect(() => {
      handleScroll();
    }, [handleScroll]);

    // Undo/redo replace the whole content, which resets the caret. Capture the
    // selection (and the pre-undo text) first, then restore the caret once the
    // new content has rendered — mapping it through the change so it stays
    // anchored to the same logical spot rather than jumping to the end.
    const captureAndUndo = useCallback(() => {
      const ta = textareaRef.current;
      if (ta) pendingSelectionRef.current = { from: ta.selectionStart, to: ta.selectionEnd, before: ta.value };
      onUndo();
    }, [onUndo]);
    const captureAndRedo = useCallback(() => {
      const ta = textareaRef.current;
      if (ta) pendingSelectionRef.current = { from: ta.selectionStart, to: ta.selectionEnd, before: ta.value };
      onRedo();
    }, [onRedo]);

    useImperativeHandle(
      ref,
      (): SourceCodeHandle => ({
        selectRange: (from, to) => {
          const ta = textareaRef.current;
          if (!ta) return;
          // Do NOT focus here: find/replace drives selection and must keep
          // focus in its own search box while the user types.
          ta.setSelectionRange(from, to);
        },
        focus: () => textareaRef.current?.focus(),
        scrollTo: (offset) => {
          const ta = textareaRef.current;
          if (!ta) return;
          const line = (ta.value.slice(0, offset).match(/\n/g) || []).length;
          const lineHeight = 19.5; // 13px * 1.5 relaxed line-height
          ta.scrollTop = Math.max(0, line * lineHeight - 40);
          ta.scrollLeft = 0;
        },
        undo: captureAndUndo,
        redo: captureAndRedo,
      }),
      [captureAndUndo, captureAndRedo],
    );

    useEffect(() => {
      const sel = pendingSelectionRef.current;
      if (!sel) return;
      pendingSelectionRef.current = null;
      const ta = textareaRef.current;
      if (!ta) return;
      // If the content didn't actually change, the caret is already correct.
      if (sel.before === content) return;
      const from = mapTextPosition(sel.before, content, sel.from);
      const to = mapTextPosition(sel.before, content, sel.to);
      const len = content.length;
      ta.setSelectionRange(Math.min(from, len), Math.min(to, len));
    }, [content]);

    // If an undo/redo didn't actually change the content (nothing to undo),
    // drop the stale pending selection so it can't override the caret on a
    // later, unrelated edit.
    useEffect(() => {
      const sel = pendingSelectionRef.current;
      if (sel && sel.before === content) {
        pendingSelectionRef.current = null;
      }
    });

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        const mod = e.metaKey || e.ctrlKey;
        if (mod && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")) {
          e.preventDefault();
          const isRedo =
            (e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y";
          if (isRedo) captureAndRedo();
          else captureAndUndo();
          return;
        }
        // Tab inserts two spaces (matches the markdown editor's indent size).
        if (e.key === "Tab") {
          e.preventDefault();
          const ta = e.currentTarget;
          const { selectionStart, selectionEnd, value } = ta;
          if (e.shiftKey) {
            // Outdent: remove up to two leading spaces on the current line.
            const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
            const line = value.slice(lineStart);
            const removed = (line.match(/^ +/) || [""])[0].length;
            const removedN = Math.min(removed, 2);
            const next = value.slice(0, lineStart) + line.slice(removedN);
            onUpdate(next);
            requestAnimationFrame(() => {
              ta.selectionStart = ta.selectionEnd = Math.max(selectionStart - removedN, lineStart);
            });
          } else {
            const next = value.slice(0, selectionStart) + "  " + value.slice(selectionEnd);
            onUpdate(next);
            requestAnimationFrame(() => {
              ta.selectionStart = ta.selectionEnd = selectionStart + 2;
            });
          }
        }
      },
      [captureAndUndo, captureAndRedo, onUpdate],
    );

    const sharedClasses = `absolute inset-0 w-full h-full px-6 py-5 font-mono text-[13px] leading-relaxed ${
      wordWrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
    }`;

    return (
      <div className="flex-1 overflow-hidden bg-bg-editor relative">
        <div
          data-testid="source-zoom-wrapper"
          data-word-wrap={wordWrap ? "true" : "false"}
          className="absolute inset-0 w-full h-full"
          style={{ zoom: zoom / 100 }}
        >
          <div
            ref={highlightRef}
            aria-hidden
            className={`${sharedClasses} overflow-hidden pointer-events-none`}
          >
            <code
              className="hljs block"
              style={{ fontFamily: MONO }}
              dangerouslySetInnerHTML={{ __html: html + "\n" }}
            />
          </div>
          {matchHtml && (
            <div
              ref={matchHighlightRef}
              aria-hidden
              className={`${sharedClasses} overflow-hidden pointer-events-none`}
            >
              <code
                className="find-highlight-layer block"
                style={{ fontFamily: MONO }}
                dangerouslySetInnerHTML={{ __html: matchHtml + "\n" }}
              />
            </div>
          )}
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => onUpdate(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            wrap={wordWrap ? "soft" : "off"}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className={`${sharedClasses} source-code-textarea resize-none bg-transparent text-transparent caret-[color:var(--text-primary)] outline-none overflow-auto`}
            style={{ fontFamily: MONO }}
          />
        </div>
      </div>
    );
  },
);
