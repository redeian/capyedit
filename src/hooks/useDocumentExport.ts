import { useState, useCallback, type MutableRefObject } from "react";
import type { Editor } from "@tiptap/react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { stripExtension } from "../lib/fileFormat";
import type { PdfThemeId, PdfCustomSettings } from "../lib/pdfThemes";

export type ExportFormat = "pdf" | "word" | "pptx";

export interface UseDocumentExportOptions {
  editorRef: MutableRefObject<Editor | null>;
  fileName: string;
  pdfTheme: PdfThemeId;
  pdfCustomSettings: PdfCustomSettings;
  onNotify: (notification: { message: string; kind: "error" | "info" } | null) => void;
}

/**
 * Lazy-loaded document export actions for PDF, Word (.docx), and PowerPoint (.pptx).
 */
export function useDocumentExport({
  editorRef,
  fileName,
  pdfTheme,
  pdfCustomSettings,
  onNotify,
}: UseDocumentExportOptions) {
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  const runExport = useCallback(
    async (format: ExportFormat) => {
      if (!editorRef.current) return;
      setExporting(format);
      try {
        const html = editorRef.current.getHTML();
        const markdown =
          format === "pptx"
            ? (editorRef.current as unknown as { getMarkdown?: () => string }).getMarkdown?.() || ""
            : "";
        const baseName = stripExtension(fileName);
        const options = {
          title: baseName,
          pageNumbers: true,
          theme: pdfTheme,
          custom: pdfCustomSettings,
        };
        let blob: Blob;
        let filter: { name: string; extensions: string[] };
        if (format === "pdf") {
          const { exportToPdf } = await import("../lib/pdf");
          blob = await exportToPdf(html, options);
          filter = { name: "PDF", extensions: ["pdf"] };
        } else if (format === "word") {
          const { exportToWord } = await import("../lib/word");
          blob = await exportToWord(html, options);
          filter = { name: "Word Document", extensions: ["docx"] };
        } else {
          const { exportToPptx } = await import("../lib/pptx");
          blob = await exportToPptx(markdown, options);
          filter = { name: "PowerPoint Presentation", extensions: ["pptx"] };
        }
        const path = await save({
          filters: [filter],
          defaultPath: `${baseName}.${filter.extensions[0]}`,
        });
        if (!path) {
          return;
        }
        const arrayBuffer = await blob.arrayBuffer();
        await writeFile(path, new Uint8Array(arrayBuffer));
        onNotify(null);
      } catch (err) {
        onNotify({
          message: `${format === "pdf" ? "PDF" : format === "word" ? "Word" : "PowerPoint"} export failed: ${err}`,
          kind: "error",
        });
      } finally {
        setExporting(null);
      }
    },
    [editorRef, fileName, pdfTheme, pdfCustomSettings, onNotify],
  );

  const handleExportPdf = useCallback(() => runExport("pdf"), [runExport]);
  const handleExportWord = useCallback(() => runExport("word"), [runExport]);
  const handleExportPptx = useCallback(() => runExport("pptx"), [runExport]);

  return {
    exporting,
    handleExportPdf,
    handleExportWord,
    handleExportPptx,
  };
}
