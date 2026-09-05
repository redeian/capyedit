import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AIChatSidebar, type AIChatSidebarProps } from "./AIChatSidebar";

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
});
