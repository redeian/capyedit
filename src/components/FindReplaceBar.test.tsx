import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FindReplaceBar } from "./FindReplaceBar";

function textSourceMock() {
  return {
    selectRange: vi.fn(),
    scrollTo: vi.fn(),
    focus: vi.fn(),
  };
}

function renderBar(overrides: Partial<Parameters<typeof FindReplaceBar>[0]> = {}) {
  const textSource = textSourceMock();
  const onTextChange = vi.fn();
  const onClose = vi.fn();
  render(
    <FindReplaceBar
      open
      editor={null as any}
      textContent="foo bar foo"
      onTextChange={onTextChange}
      textSource={textSource as any}
      onClose={onClose}
      {...overrides}
    />,
  );
  return { textSource, onTextChange, onClose };
}

describe("FindReplaceBar (code/data source mode)", () => {
  it("focuses the search box when opened", async () => {
    renderBar();
    const find = screen.getByPlaceholderText("Find");
    await waitFor(() => expect(document.activeElement).toBe(find));
  });

  it("keeps focus in the search box while typing", async () => {
    renderBar();
    const find = screen.getByPlaceholderText("Find");
    fireEvent.change(find, { target: { value: "foo" } });
    // selecting the current match must not move focus to the source editor
    await waitFor(() => expect(document.activeElement).toBe(find));
  });

  it("searches plain text and reports match count", async () => {
    const { textSource } = renderBar();
    fireEvent.change(screen.getByPlaceholderText("Find"), { target: { value: "foo" } });

    await waitFor(() => expect(screen.getByText("1/2")).toBeTruthy());
    // current match (index 0) is selected in the source editor
    await waitFor(() => expect(textSource.selectRange).toHaveBeenCalledWith(0, 3));
  });

  it("replaces the current match", async () => {
    const { onTextChange } = renderBar();
    fireEvent.change(screen.getByPlaceholderText("Find"), { target: { value: "foo" } });
    fireEvent.change(screen.getByPlaceholderText("Replace"), { target: { value: "X" } });
    await waitFor(() => expect(screen.getByText("1/2")).toBeTruthy());

    fireEvent.click(screen.getByTitle("Replace current (Enter)"));
    expect(onTextChange).toHaveBeenCalledWith("X bar foo");
  });

  it("replaces all matches", async () => {
    const { onTextChange } = renderBar();
    fireEvent.change(screen.getByPlaceholderText("Find"), { target: { value: "foo" } });
    fireEvent.change(screen.getByPlaceholderText("Replace"), { target: { value: "X" } });
    await waitFor(() => expect(screen.getByText("1/2")).toBeTruthy());

    fireEvent.click(screen.getByTitle("Replace all"));
    expect(onTextChange).toHaveBeenCalledWith("X bar X");
  });

  it("toggles case sensitivity", async () => {
    renderBar();
    // case-insensitive by default: "Foo" matches both "foo" occurrences
    fireEvent.change(screen.getByPlaceholderText("Find"), { target: { value: "Foo" } });
    await waitFor(() => expect(screen.getByText("1/2")).toBeTruthy());

    fireEvent.click(screen.getByTitle("Match case"));
    await waitFor(() => expect(screen.getByText("0/0")).toBeTruthy());
  });
});
