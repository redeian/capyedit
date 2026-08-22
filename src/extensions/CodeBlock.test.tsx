import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { CodeBlockView } from "../components/CodeBlockView";

function createMockNode(text: string, language: string | null = null) {
  return {
    attrs: { language },
    textContent: text,
  } as any;
}

function createMockProps(text: string, language: string | null = null) {
  return {
    node: createMockNode(text, language),
    editor: {} as any,
    getPos: () => 0,
    updateAttributes: vi.fn(),
    deleteNode: vi.fn(),
  } as any;
}

describe("CodeBlockView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders a copy icon button", () => {
    render(<CodeBlockView {...createMockProps("console.log('hi');", "js")} />);
    const button = screen.getByRole("button", { name: /copy/i });
    expect(button).toBeInTheDocument();
    expect(button.querySelector("svg")).not.toBeNull();
  });

  it("shows the language selector with the current language selected", () => {
    render(<CodeBlockView {...createMockProps("print('hi')", "python")} />);
    const select = screen.getByRole("combobox") as HTMLSelectElement;
    expect(select.value).toBe("python");
  });

  it("changes the language via the selector", () => {
    const props = createMockProps("print('hi')", "python");
    render(<CodeBlockView {...props} />);
    const select = screen.getByRole("combobox") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "json" } });
    expect(props.updateAttributes).toHaveBeenCalledWith({ language: "json" });
  });

  it("copies code text and shows a check icon when clicked", async () => {
    render(<CodeBlockView {...createMockProps("hello world")} />);
    const button = screen.getByRole("button", { name: /copy/i });

    fireEvent.click(button);

    expect(writeText).toHaveBeenCalledWith("hello world");
    await waitFor(() => expect(button.getAttribute("title")).toBe("Copied"));
  });

  it("handles clipboard write failures gracefully", () => {
    vi.mocked(writeText).mockRejectedValueOnce(new Error("denied"));
    render(<CodeBlockView {...createMockProps("secret")} />);
    const button = screen.getByRole("button", { name: /copy/i });

    fireEvent.click(button);

    expect(writeText).toHaveBeenCalledWith("secret");
    expect(button).toBeInTheDocument();
  });
});
