import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import PdfPreview from "./PdfPreview";
import { getThemeStylesWithCustom } from "../lib/pdfThemeStyles";

describe("PdfPreview", () => {
  it("renders a live preview reflecting the merged theme styles", () => {
    const themeStyles = getThemeStylesWithCustom("modern");
    const { container } = render(<PdfPreview themeStyles={themeStyles} />);
    expect(screen.getByLabelText("Live PDF export preview")).toBeInTheDocument();
    expect(container.textContent).toContain("Product Overview");
    expect(container.textContent).toContain("const theme = require");
    // Body colour from the Modern preset is applied to the page body.
    const body = container.querySelector('[style*="color"]');
    expect(body).toBeTruthy();
  });

  it("reflects custom overrides for font size and colours", () => {
    const themeStyles = getThemeStylesWithCustom("modern", {
      fontFamily: "NotoSerifThai",
      fontSize: 15,
      headingColor: "#ff0000",
      blockquoteFill: "#eeeeee",
      preFill: "#dddddd",
    });
    const { container } = render(<PdfPreview themeStyles={themeStyles} />);
    const html = container.innerHTML;
    // Font stack for Noto Serif Thai is used.
    expect(html).toContain("Noto Serif Thai");
    // Heading colour applied.
    expect(html).toContain("rgb(255, 0, 0)");
    // Blockquote and code fills applied.
    expect(html).toContain("rgb(238, 238, 238)");
    expect(html).toContain("rgb(221, 221, 221)");
  });

  it("renders the footer page number in the footer colour", () => {
    const themeStyles = getThemeStylesWithCustom("modern", { footerColor: "#123456" });
    const { container } = render(<PdfPreview themeStyles={themeStyles} />);
    const footer = container.querySelector('[style*="rgb(18, 52, 86)"]');
    expect(footer).toBeTruthy();
    expect(footer?.textContent).toBe("1");
  });

  it("injects @font-face rules for the embedded Thai fonts", () => {
    const { container } = render(
      <PdfPreview themeStyles={getThemeStylesWithCustom("modern")} />,
    );
    const style = container.querySelector("style");
    expect(style?.textContent).toContain("@font-face");
    expect(style?.textContent).toContain("Sarabun");
    expect(style?.textContent).toContain("Noto Sans Thai");
    expect(style?.textContent).toContain("Noto Serif Thai");
    // The Thai sample text is shown so the font is actually visible.
    expect(container.textContent).toContain("สวัสดีครับ");
  });

  it("reflects the striped table style with a zebra row fill", () => {
    const { container } = render(
      <PdfPreview
        themeStyles={getThemeStylesWithCustom("modern", { tableStyle: "striped" })}
      />,
    );
    const bodyRows = container.querySelectorAll("tbody tr");
    expect(bodyRows.length).toBeGreaterThan(1);
    expect(bodyRows[1].querySelector("td")?.style.backgroundColor).toBeTruthy();
  });

  it("reflects the minimal table style without vertical borders", () => {
    const { container } = render(
      <PdfPreview
        themeStyles={getThemeStylesWithCustom("modern", { tableStyle: "minimal" })}
      />,
    );
    const cell = container.querySelector("th");
    expect(cell?.style.borderRight).toBe("");
    expect(cell?.style.borderBottom).toBeTruthy();
  });
});
