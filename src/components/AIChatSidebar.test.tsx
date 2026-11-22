import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AIChatSidebar,
  type AIChatSidebarProps,
  SLASH_COMMANDS,
  MENTION_COMMANDS,
  QUICK_TRANSFORM_PILLS,
  QUICK_ACTION_PILLS,
} from "./AIChatSidebar";

describe("AIChatSidebar", () => {
  let defaultProps: AIChatSidebarProps;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    if (!window.HTMLElement.prototype.scrollIntoView) {
      window.HTMLElement.prototype.scrollIntoView = vi.fn();
    }

    if (!navigator.clipboard) {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: vi.fn().mockResolvedValue(undefined) },
        writable: true,
        configurable: true,
      });
    } else {
      vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    }

    defaultProps = {
      backend: "ollama",
      onSelectBackend: vi.fn(),
      ollamaModel: "llama3.2",
      ollamaModels: ["llama3.2", "qwen2.5"],
      onSelectOllamaModel: vi.fn(),
      ollamaStatus: "connected",
      ollamaError: null,
      webSearchEnabled: false,
      onToggleWebSearch: vi.fn(),
      onOllamaGenerate: vi.fn().mockResolvedValue("Generated answer from Ollama"),
      hermesModel: "hermes-3",
      hermesModels: ["hermes-3", "hermes-pro"],
      onSelectHermesModel: vi.fn(),
      hermesStatus: "connected",
      hermesError: null,
      onHermesGenerate: vi.fn().mockResolvedValue("Generated answer from Hermes"),
      isGenerating: false,
      onCancel: vi.fn(),
      selectedText: "Sample selected text",
      documentContent: "# Document Heading\n\nContent here",
      onInsertAtCursor: vi.fn(),
      onReplaceSelection: vi.fn(),
      onOpenSettings: vi.fn(),
      onClose: vi.fn(),
    };
  });

  it("renders backend switcher and active model selector", () => {
    render(<AIChatSidebar {...defaultProps} />);
    expect(screen.getByText("Ollama")).toBeInTheDocument();
    expect(screen.getByText("Hermes")).toBeInTheDocument();
    expect(screen.getByDisplayValue("llama3.2")).toBeInTheDocument();
  });

  it("switches backend when clicking Hermes tab", () => {
    render(<AIChatSidebar {...defaultProps} />);
    const hermesTab = screen.getByText("Hermes");
    fireEvent.click(hermesTab);
    expect(defaultProps.onSelectBackend).toHaveBeenCalledWith("hermes");
  });

  it("switches model when dropdown selection changes", () => {
    render(<AIChatSidebar {...defaultProps} />);
    const select = screen.getByRole("combobox");
    fireEvent.change(select, { target: { value: "qwen2.5" } });
    expect(defaultProps.onSelectOllamaModel).toHaveBeenCalledWith("qwen2.5");
  });

  it("switches Hermes model when backend is hermes", () => {
    render(<AIChatSidebar {...defaultProps} backend="hermes" />);
    const select = screen.getByRole("combobox");
    fireEvent.change(select, { target: { value: "hermes-pro" } });
    expect(defaultProps.onSelectHermesModel).toHaveBeenCalledWith("hermes-pro");
  });

  it("shows selection context pill when text is selected", () => {
    render(<AIChatSidebar {...defaultProps} />);
    expect(screen.getByText(/Selection/i)).toBeInTheDocument();
    expect(screen.getByText(/20 chars/i)).toBeInTheDocument();
  });

  it("toggles context attachments for full document", () => {
    render(<AIChatSidebar {...defaultProps} />);
    const fullDocBtn = screen.getByTitle(/Attach entire document/i);
    expect(fullDocBtn).toBeInTheDocument();
    fireEvent.click(fullDocBtn);
  });

  it("submits prompt and displays assistant response (Ollama)", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Explain quantum computing");
    const sendBtn = screen.getByTitle(/Send/i);
    await user.click(sendBtn);

    expect(defaultProps.onOllamaGenerate).toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });
  });

  it("submits prompt with Hermes backend and passes messages history", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} backend="hermes" />);
    const textarea = screen.getByPlaceholderText(/Give Hermes a task/i);
    await user.type(textarea, "Generate test cases");
    const sendBtn = screen.getByTitle(/Send/i);
    await user.click(sendBtn);

    expect(defaultProps.onHermesGenerate).toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByText("Generated answer from Hermes")).toBeInTheDocument();
    });
  });

  it("displays streaming output during generation", async () => {
    let tokenCallback: ((token: string) => void) | undefined;
    (defaultProps.onOllamaGenerate as any).mockImplementation(
      ({ onToken }: { onToken?: (t: string) => void }) => {
        tokenCallback = onToken;
        return new Promise((resolve) => {
          setTimeout(() => {
            resolve("Final complete text");
          }, 50);
        });
      },
    );

    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Stream test");
    await user.click(screen.getByTitle(/Send/i));

    act(() => {
      tokenCallback?.("Streamed token piece");
    });

    await waitFor(() => {
      expect(screen.getByText(/Streamed token piece/i)).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText("Final complete text")).toBeInTheDocument();
    });
  });

  it("calls onInsertAtCursor when clicking Insert action", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Draft an intro");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });

    const insertBtn = screen.getByTitle(/Insert at cursor/i);
    await user.click(insertBtn);
    expect(defaultProps.onInsertAtCursor).toHaveBeenCalledWith("Generated answer from Ollama");
  });

  it("calls onReplaceSelection when clicking Replace action", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} selectedText="Old text to replace" />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Reword this");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });

    const replaceBtn = screen.getByTitle(/Replace selection/i);
    await user.click(replaceBtn);
    expect(defaultProps.onReplaceSelection).toHaveBeenCalledWith("Generated answer from Ollama");
  });

  it("copies assistant response to clipboard", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Draft content");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });

    const copyBtn = screen.getByTitle(/Copy to clipboard/i);
    await user.click(copyBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Generated answer from Ollama");
  });

  it("renders assistant markdown response as rich formatted HTML and copies raw markdown", async () => {
    const markdownResponse = "### Suggested Summary\n- Item **one**\n- Item *two*";
    const user = userEvent.setup();
    const onOllamaGenerate = vi.fn().mockResolvedValue(markdownResponse);
    render(<AIChatSidebar {...defaultProps} onOllamaGenerate={onOllamaGenerate} />);

    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Summarize please");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 3, name: "Suggested Summary" })).toBeInTheDocument();
    });

    // Check list and strong/em are rendered
    expect(screen.getByText("one").tagName.toLowerCase()).toBe("strong");
    expect(screen.getByText("two").tagName.toLowerCase()).toBe("em");

    // Copying must still copy the original raw Markdown
    const copyBtn = screen.getByTitle(/Copy to clipboard/i);
    await user.click(copyBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(markdownResponse);
  });

  it("retries generation when clicking retry button", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Retry test prompt");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });

    expect(defaultProps.onOllamaGenerate).toHaveBeenCalledTimes(1);

    const retryBtn = screen.getByTitle(/Retry/i);
    await user.click(retryBtn);

    expect(defaultProps.onOllamaGenerate).toHaveBeenCalledTimes(2);
  });

  it("calls onCancel when stop button is clicked while generating", () => {
    render(<AIChatSidebar {...defaultProps} isGenerating={true} />);
    const stopBtn = screen.getByTitle(/Stop generation/i);
    fireEvent.click(stopBtn);
    expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);
  });

  it("toggles web search when globe button is clicked in Ollama mode", () => {
    render(<AIChatSidebar {...defaultProps} webSearchEnabled={false} />);
    const globeBtn = screen.getByTitle(/Web search/i);
    fireEvent.click(globeBtn);
    expect(defaultProps.onToggleWebSearch).toHaveBeenCalled();
  });

  it("calls onOpenSettings and onClose", () => {
    render(<AIChatSidebar {...defaultProps} />);
    const settingsBtn = screen.getByTitle(/AI Settings/i);
    fireEvent.click(settingsBtn);
    expect(defaultProps.onOpenSettings).toHaveBeenCalled();

    const closeBtn = screen.getByTitle(/Close sidebar/i);
    fireEvent.click(closeBtn);
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it("displays connection error banner if present", () => {
    render(
      <AIChatSidebar
        {...defaultProps}
        ollamaStatus="error"
        ollamaError="Connection to Ollama failed"
      />,
    );
    expect(screen.getByText("Connection to Ollama failed")).toBeInTheDocument();
  });

  it("sends quick prompt when clicked in empty state", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const quickPromptBtn = screen.getByText("Summarize this document");
    await user.click(quickPromptBtn);

    expect(defaultProps.onOllamaGenerate).toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });
  });

  it("passes full multi-turn conversation history on follow-up messages", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);

    // Turn 1
    await user.type(textarea, "First question");
    await user.click(screen.getByTitle(/Send/i));
    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });

    // Turn 2 (follow up)
    await user.type(textarea, "Second follow-up question");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(defaultProps.onOllamaGenerate).toHaveBeenCalledTimes(2);
      const secondCallArgs = (defaultProps.onOllamaGenerate as any).mock.calls[1][0];
      expect(secondCallArgs.messages).toBeDefined();
      expect(secondCallArgs.messages.length).toBeGreaterThanOrEqual(3);
      expect(secondCallArgs.messages[0].content).toContain("First question");
      expect(secondCallArgs.messages[1].content).toBe("Generated answer from Ollama");
      expect(secondCallArgs.messages[2].content).toContain("Second follow-up question");
    });
  });

  it("clears chat history when clicking New chat / Clear button", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Hello world");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(screen.getByText("Hello world")).toBeInTheDocument();
    });

    const newChatBtn = screen.getByTitle(/New chat/i);
    await user.click(newChatBtn);

    expect(screen.queryByText("Hello world")).not.toBeInTheDocument();
    expect(screen.getByText("Ask questions, generate ideas, or request edits without interrupting your writing.")).toBeInTheDocument();
  });

  it("deletes a single message when clicking delete action", async () => {
    const user = userEvent.setup();
    render(<AIChatSidebar {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i);
    await user.type(textarea, "Test single delete");
    await user.click(screen.getByTitle(/Send/i));

    await waitFor(() => {
      expect(screen.getByText("Generated answer from Ollama")).toBeInTheDocument();
    });

    const deleteBtns = screen.getAllByTitle(/Delete message/i);
    await user.click(deleteBtns[0]);

    expect(screen.queryByText("Generated answer from Ollama")).not.toBeInTheDocument();
  });

  describe("Command Constants & Quick Transform Pills", () => {
    it("exports SLASH_COMMANDS with all 8 specified commands and valid prompt templates", () => {
      expect(SLASH_COMMANDS).toHaveLength(8);
      const commands = SLASH_COMMANDS.map((c) => c.command);
      expect(commands).toEqual([
        "/mermaid",
        "/translate",
        "/improve",
        "/fix",
        "/concise",
        "/expand",
        "/organize",
        "/summarize",
      ]);

      const mermaid = SLASH_COMMANDS.find((c) => c.command === "/mermaid");
      expect(mermaid?.label).toBe("Mermaid Diagram");
      expect(mermaid?.description).toBe("Convert into Mermaid flowchart");
      expect(mermaid?.prompt).toContain("flowchart TD");
      expect(mermaid?.prompt).toContain("```mermaid");

      const translate = SLASH_COMMANDS.find((c) => c.command === "/translate");
      expect(translate?.label).toBe("Translate");
      expect(translate?.description).toBe("Translate between EN & TH");
      expect(translate?.prompt).toContain("Translate the following text");

      const improve = SLASH_COMMANDS.find((c) => c.command === "/improve");
      expect(improve?.label).toBe("Improve Writing");
      expect(improve?.description).toBe("Enhance tone, clarity, and flow");
      expect(improve?.prompt).toContain("Improve the writing quality");

      const fix = SLASH_COMMANDS.find((c) => c.command === "/fix");
      expect(fix?.label).toBe("Fix Grammar");
      expect(fix?.description).toBe("Fix grammar, spelling, punctuation");
      expect(fix?.prompt).toContain("Fix grammar, spelling, and punctuation errors");

      const concise = SLASH_COMMANDS.find((c) => c.command === "/concise");
      expect(concise?.label).toBe("Make Concise");
      expect(concise?.description).toBe("Remove redundancy and tighten");
      expect(concise?.prompt).toContain("Make the following text concise");

      const expand = SLASH_COMMANDS.find((c) => c.command === "/expand");
      expect(expand?.label).toBe("Expand");
      expect(expand?.description).toBe("Elaborate and add detail");
      expect(expand?.prompt).toContain("Expand and elaborate");

      const organize = SLASH_COMMANDS.find((c) => c.command === "/organize");
      expect(organize?.label).toBe("Organize");
      expect(organize?.description).toBe("Structure into headings & lists");
      expect(organize?.prompt).toContain("Organize and restructure the following ideas");

      const summarize = SLASH_COMMANDS.find((c) => c.command === "/summarize");
      expect(summarize?.label).toBe("Summarize");
      expect(summarize?.description).toBe("Create structured summary");
      expect(summarize?.prompt).toContain("Provide a clear, structured summary");
    });

    it("exports MENTION_COMMANDS with all 4 specified mention items", () => {
      expect(MENTION_COMMANDS).toHaveLength(4);
      const commands = MENTION_COMMANDS.map((m) => m.command);
      expect(commands).toEqual(["@selection", "@document", "@hermes", "@ollama"]);

      const selection = MENTION_COMMANDS.find((m) => m.command === "@selection");
      expect(selection?.label).toBe("Editor Selection");
      expect(selection?.description).toBe("Attach highlighted text as context");

      const doc = MENTION_COMMANDS.find((m) => m.command === "@document");
      expect(doc?.label).toBe("Active Document");
      expect(doc?.description).toBe("Attach full document markdown as context");

      const hermes = MENTION_COMMANDS.find((m) => m.command === "@hermes");
      expect(hermes?.label).toBe("Hermes Agent");
      expect(hermes?.description).toBe("Switch active backend to Hermes Agent");

      const ollama = MENTION_COMMANDS.find((m) => m.command === "@ollama");
      expect(ollama?.label).toBe("Ollama Model");
      expect(ollama?.description).toBe("Switch active backend to local Ollama");
    });

    it("exports QUICK_TRANSFORM_PILLS and QUICK_ACTION_PILLS with 6 pills and icons", () => {
      expect(QUICK_TRANSFORM_PILLS).toBeDefined();
      expect(QUICK_ACTION_PILLS).toBe(QUICK_TRANSFORM_PILLS);
      expect(QUICK_TRANSFORM_PILLS).toHaveLength(6);

      const labels = QUICK_TRANSFORM_PILLS.map((p) => p.label);
      expect(labels).toEqual(["Improve", "Fix Grammar", "Mermaid", "Translate", "Organize", "Summarize"]);

      QUICK_TRANSFORM_PILLS.forEach((pill) => {
        expect(pill.id).toBeTruthy();
        expect(pill.icon).toBeDefined();
        expect(pill.command).toBeTruthy();
        expect(pill.prompt).toBeTruthy();
      });
    });

    it("renders quick action transform pills above input", () => {
      render(<AIChatSidebar {...defaultProps} selectedText="Sample selected text" />);
      const pillsContainer = screen.getByTestId("quick-transform-pills");
      expect(within(pillsContainer).getByRole("button", { name: /^improve$/i })).toBeInTheDocument();
      expect(within(pillsContainer).getByRole("button", { name: /^fix grammar$/i })).toBeInTheDocument();
      expect(within(pillsContainer).getByRole("button", { name: /^mermaid$/i })).toBeInTheDocument();
      expect(within(pillsContainer).getByRole("button", { name: /^translate$/i })).toBeInTheDocument();
      expect(within(pillsContainer).getByRole("button", { name: /^organize$/i })).toBeInTheDocument();
      expect(within(pillsContainer).getByRole("button", { name: /^summarize$/i })).toBeInTheDocument();
    });

    it("clicking a quick transform pill with selected text triggers generation immediately with selection context", async () => {
      const onOllamaGenerate = vi.fn().mockResolvedValue("Translated output text");
      render(
        <AIChatSidebar
          {...defaultProps}
          selectedText="Important paragraph to translate"
          onOllamaGenerate={onOllamaGenerate}
        />,
      );

      const translateBtn = screen.getByTestId("quick-pill-translate");
      fireEvent.click(translateBtn);

      expect(onOllamaGenerate).toHaveBeenCalledTimes(1);
      const callArgs = onOllamaGenerate.mock.calls[0][0];
      expect(callArgs.prompt).toContain("Important paragraph to translate");
      expect(callArgs.prompt).toContain("Translate the following text");

      await waitFor(() => {
        expect(screen.getByText("Translated output text")).toBeInTheDocument();
      });
    });

    it("clicking a quick transform pill with selected text triggers Hermes generation when backend is hermes", async () => {
      const onHermesGenerate = vi.fn().mockResolvedValue("```mermaid\nflowchart TD\n```");
      render(
        <AIChatSidebar
          {...defaultProps}
          backend="hermes"
          selectedText="Flowchart description here"
          onHermesGenerate={onHermesGenerate}
        />,
      );

      const mermaidBtn = screen.getByTestId("quick-pill-mermaid");
      fireEvent.click(mermaidBtn);

      expect(onHermesGenerate).toHaveBeenCalledTimes(1);
      const callArgs = onHermesGenerate.mock.calls[0][0];
      expect(callArgs.prompt).toContain("Flowchart description here");
      expect(callArgs.prompt).toContain("Mermaid flowchart diagram");

      await waitFor(() => {
        expect(screen.getByText(/flowchart TD/)).toBeInTheDocument();
      });
    });

    it("clicking a quick transform pill without selected text fills chat input and focuses textarea without generating", async () => {
      const onOllamaGenerate = vi.fn().mockResolvedValue("Should not run");
      render(
        <AIChatSidebar
          {...defaultProps}
          selectedText=""
          onOllamaGenerate={onOllamaGenerate}
        />,
      );

      const improveBtn = screen.getByTestId("quick-pill-improve");
      fireEvent.click(improveBtn);

      expect(onOllamaGenerate).not.toHaveBeenCalled();

      const textarea = screen.getByPlaceholderText(/Ask AI or give instructions/i) as HTMLTextAreaElement;
      const improvePrompt = SLASH_COMMANDS.find((c) => c.command === "/improve")!.prompt;
      expect(textarea.value).toBe(improvePrompt);
      expect(document.activeElement).toBe(textarea);
    });

    it("disables quick transform pill buttons when generating", () => {
      render(<AIChatSidebar {...defaultProps} isGenerating={true} />);
      const improveBtn = screen.getByTestId("quick-pill-improve");
      const translateBtn = screen.getByTestId("quick-pill-translate");
      expect(improveBtn).toBeDisabled();
      expect(translateBtn).toBeDisabled();
    });
  });

  describe("Slash and Mention Autocomplete Popover", () => {
    it("opens slash command autocomplete popover when typing '/' and lists all slash commands", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "/" } });

      const popover = screen.getByTestId("autocomplete-popover");
      expect(popover).toBeInTheDocument();
      expect(within(popover).getByText("/mermaid")).toBeInTheDocument();
      expect(within(popover).getByText("/translate")).toBeInTheDocument();
      expect(within(popover).getByText("/improve")).toBeInTheDocument();
      expect(within(popover).getByText("/fix")).toBeInTheDocument();
      expect(within(popover).getByText("/concise")).toBeInTheDocument();
      expect(within(popover).getByText("/expand")).toBeInTheDocument();
      expect(within(popover).getByText("/organize")).toBeInTheDocument();
      expect(within(popover).getByText("/summarize")).toBeInTheDocument();
    });

    it("opens mention autocomplete popover when typing '@' and lists all mention items", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "@" } });

      const popover = screen.getByTestId("autocomplete-popover");
      expect(popover).toBeInTheDocument();
      expect(within(popover).getByText("@selection")).toBeInTheDocument();
      expect(within(popover).getByText("@document")).toBeInTheDocument();
      expect(within(popover).getByText("@hermes")).toBeInTheDocument();
      expect(within(popover).getByText("@ollama")).toBeInTheDocument();
    });

    it("dynamically filters slash commands based on query", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "/tra" } });

      const popover = screen.getByTestId("autocomplete-popover");
      expect(within(popover).getByText("/translate")).toBeInTheDocument();
      expect(within(popover).queryByText("/mermaid")).not.toBeInTheDocument();
    });

    it("dynamically filters mentions based on query", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "@her" } });

      const popover = screen.getByTestId("autocomplete-popover");
      expect(within(popover).getByText("@hermes")).toBeInTheDocument();
      expect(within(popover).queryByText("@ollama")).not.toBeInTheDocument();
    });

    it("navigates commands with ArrowDown and ArrowUp and circular wraps", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "/" } });

      const popover = screen.getByTestId("autocomplete-popover");
      const items = within(popover).getAllByRole("option");
      expect(items[0]).toHaveAttribute("aria-selected", "true");
      expect(items[1]).toHaveAttribute("aria-selected", "false");

      fireEvent.keyDown(textarea, { key: "ArrowDown" });
      const itemsAfterDown = within(popover).getAllByRole("option");
      expect(itemsAfterDown[0]).toHaveAttribute("aria-selected", "false");
      expect(itemsAfterDown[1]).toHaveAttribute("aria-selected", "true");

      fireEvent.keyDown(textarea, { key: "ArrowUp" });
      const itemsAfterUp = within(popover).getAllByRole("option");
      expect(itemsAfterUp[0]).toHaveAttribute("aria-selected", "true");
      expect(itemsAfterUp[1]).toHaveAttribute("aria-selected", "false");

      // Circular wrap backwards
      fireEvent.keyDown(textarea, { key: "ArrowUp" });
      const itemsAfterWrapUp = within(popover).getAllByRole("option");
      expect(itemsAfterWrapUp[itemsAfterWrapUp.length - 1]).toHaveAttribute("aria-selected", "true");

      // Circular wrap forwards
      fireEvent.keyDown(textarea, { key: "ArrowDown" });
      const itemsAfterWrapDown = within(popover).getAllByRole("option");
      expect(itemsAfterWrapDown[0]).toHaveAttribute("aria-selected", "true");
    });

    it("closes popover when pressing Escape", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "/" } });
      expect(screen.getByTestId("autocomplete-popover")).toBeInTheDocument();

      fireEvent.keyDown(textarea, { key: "Escape" });
      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
    });

    it("closes popover when space is pressed after command", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "/mermaid" } });
      expect(screen.getByTestId("autocomplete-popover")).toBeInTheDocument();

      fireEvent.change(textarea, { target: { value: "/mermaid " } });
      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
    });

    it("executes slash command immediately when text is selected in editor (Enter key)", async () => {
      const onOllamaGenerate = vi.fn().mockResolvedValue("Mermaid graph result");
      render(
        <AIChatSidebar
          {...defaultProps}
          selectedText="User workflow steps"
          onOllamaGenerate={onOllamaGenerate}
        />,
      );
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "/mer" } });
      fireEvent.keyDown(textarea, { key: "Enter" });

      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
      expect(onOllamaGenerate).toHaveBeenCalledTimes(1);
      const callArgs = onOllamaGenerate.mock.calls[0][0];
      expect(callArgs.prompt).toContain("User workflow steps");
      expect(callArgs.prompt).toContain("Mermaid flowchart");

      await waitFor(() => {
        expect(screen.getByText("Mermaid graph result")).toBeInTheDocument();
      });
    });

    it("executes slash command immediately when clicked with selected text", async () => {
      const onOllamaGenerate = vi.fn().mockResolvedValue("Mermaid graph result");
      render(
        <AIChatSidebar
          {...defaultProps}
          selectedText="User workflow steps"
          onOllamaGenerate={onOllamaGenerate}
        />,
      );
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "/" } });

      const mermaidItem = screen.getByTestId("autocomplete-item-mermaid");
      fireEvent.click(mermaidItem);

      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
      expect(onOllamaGenerate).toHaveBeenCalledTimes(1);

      await waitFor(() => {
        expect(screen.getByText("Mermaid graph result")).toBeInTheDocument();
      });
    });

    it("populates input with command prompt and focuses textarea when no text is selected", () => {
      render(
        <AIChatSidebar
          {...defaultProps}
          selectedText=""
        />,
      );
      const textarea = screen.getByPlaceholderText(/Ask AI/i) as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "/trans" } });
      fireEvent.keyDown(textarea, { key: "Enter" });

      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
      const translatePrompt = SLASH_COMMANDS.find((c) => c.command === "/translate")!.prompt;
      expect(textarea.value).toBe(translatePrompt);
      expect(document.activeElement).toBe(textarea);
    });

    it("handles @selection mention: enables selection chip, removes @query from input, and closes popover", () => {
      render(<AIChatSidebar {...defaultProps} selectedText="Selected content" />);
      const selectionChip = screen.getByTitle(/Attach highlighted editor text/i);
      fireEvent.click(selectionChip);
      expect(selectionChip.className).not.toContain("bg-accent/10");

      const textarea = screen.getByPlaceholderText(/Ask AI/i) as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "@sel" } });
      fireEvent.keyDown(textarea, { key: "Enter" });

      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
      expect(textarea.value).toBe("");
      expect(document.activeElement).toBe(textarea);
      expect(selectionChip.className).toContain("bg-accent/10");
    });

    it("handles @document mention: enables document context chip, removes @query from input, and closes popover", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const docChip = screen.getByTitle(/Attach entire document/i);
      expect(docChip.className).not.toContain("bg-accent/10");

      const textarea = screen.getByPlaceholderText(/Ask AI/i) as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "@doc" } });
      fireEvent.keyDown(textarea, { key: "Tab" });

      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
      expect(textarea.value).toBe("");
      expect(document.activeElement).toBe(textarea);
      expect(docChip.className).toContain("bg-accent/10");
    });

    it("handles @hermes mention: switches backend to hermes, removes @query from input, and closes popover", () => {
      const onSelectBackend = vi.fn();
      render(<AIChatSidebar {...defaultProps} backend="ollama" onSelectBackend={onSelectBackend} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i) as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "@her" } });
      fireEvent.keyDown(textarea, { key: "Enter" });

      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
      expect(onSelectBackend).toHaveBeenCalledWith("hermes");
      expect(textarea.value).toBe("");
      expect(document.activeElement).toBe(textarea);
    });

    it("handles @ollama mention: switches backend to ollama, removes @query from input, and closes popover", () => {
      const onSelectBackend = vi.fn();
      render(<AIChatSidebar {...defaultProps} backend="hermes" onSelectBackend={onSelectBackend} />);
      const textarea = screen.getByPlaceholderText(/Give Hermes/i) as HTMLTextAreaElement;
      fireEvent.change(textarea, { target: { value: "@oll" } });
      fireEvent.keyDown(textarea, { key: "Enter" });

      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
      expect(onSelectBackend).toHaveBeenCalledWith("ollama");
      expect(textarea.value).toBe("");
      expect(document.activeElement).toBe(textarea);
    });

    it("closes popover on outside click", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/Ask AI/i);
      fireEvent.change(textarea, { target: { value: "/" } });
      expect(screen.getByTestId("autocomplete-popover")).toBeInTheDocument();

      fireEvent.mouseDown(document.body);
      expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
    });
  });

  describe("Dia Browser Layout & Thinking Motion", () => {
    it("renders compact two-row header so model picker and Web toggle do not crowd the switcher row", () => {
      render(<AIChatSidebar {...defaultProps} />);
      const select = screen.getByRole("combobox");
      const webBtn = screen.getByRole("button", { name: /^Web$/i });
      const ollamaBtn = screen.getByRole("button", { name: /^Ollama$/i });

      expect(select).toHaveClass("flex-1", "min-w-0");
      expect(webBtn.closest("div")).toContainElement(select);
      expect(ollamaBtn.closest("div")).not.toContainElement(select);
    });

    it("renders bouncing Dia thinking dots when generating before tokens stream", () => {
      const { rerender } = render(<AIChatSidebar {...defaultProps} isGenerating={false} />);
      expect(screen.queryByTestId("ai-thinking-indicator")).not.toBeInTheDocument();

      rerender(<AIChatSidebar {...defaultProps} isGenerating={true} />);
      const indicator = screen.getByTestId("ai-thinking-indicator");
      expect(indicator).toBeInTheDocument();
      expect(indicator.querySelectorAll(".animate-dia-dot")).toHaveLength(3);
    });
  });
});

