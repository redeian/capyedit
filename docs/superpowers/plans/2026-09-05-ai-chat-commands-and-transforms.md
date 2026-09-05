# AI Chat Slash Commands, Mentions, and Quick Transforms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement slash commands (`/`), mention context & agent selectors (`@`), and one-click quick transform pill buttons inside `AIChatSidebar` for streamlined AI prompt execution and selection transformation.

**Architecture:**
- Create modular constants and types for `SLASH_COMMANDS`, `MENTION_ITEMS`, and `QUICK_ACTION_PILLS`.
- Implement an autocompletion overlay in `AIChatSidebar.tsx` that triggers dynamically on `/` or `@` keystrokes in the textarea.
- Support full keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Tab`, `Escape`) and click selection.
- Render a horizontal scrollable quick action pill bar above the input that immediately executes transforms on selected text or populates the input.

**Tech Stack:** React 19, TypeScript, Vitest, Lucide React, Tailwind CSS

## Global Constraints
- React 19 compatible hooks and components.
- Do not block editor interactivity during AI generation.
- Full keyboard accessibility and auto-focus retention.
- All unit tests must pass with `npm run test:unit` and `npm run build` must succeed without errors.

---

### Task 1: Add Command Constants & Quick Transform Pills to AIChatSidebar

**Files:**
- Modify: `src/components/AIChatSidebar.tsx`
- Test: `src/components/AIChatSidebar.test.tsx`

**Interfaces:**
- Consumes: `selectedText`, `documentContent`, `onOllamaGenerate`, `onHermesGenerate`
- Produces: `SLASH_COMMANDS`, `MENTION_COMMANDS`, `QUICK_ACTION_PILLS`, quick pill click handlers

- [ ] **Step 1: Write failing tests for Quick Transform Pills**

Add tests in `src/components/AIChatSidebar.test.tsx`:
```tsx
it("renders quick action transform pills above input", () => {
  renderSidebar({ selectedText: "Sample selected text" });
  expect(screen.getByRole("button", { name: /improve/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /fix grammar/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /mermaid/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /translate/i })).toBeInTheDocument();
});

it("clicking a quick transform pill with selected text triggers generation immediately", async () => {
  const onOllamaGenerate = vi.fn().mockResolvedValue("Generated output");
  renderSidebar({
    selectedText: "Important paragraph to translate",
    onOllamaGenerate,
  });

  const translateBtn = screen.getByRole("button", { name: /translate/i });
  fireEvent.click(translateBtn);

  expect(onOllamaGenerate).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/AIChatSidebar.test.tsx`
Expected: FAIL with missing elements or buttons.

- [ ] **Step 3: Implement Command Definitions & Quick Action Pills in AIChatSidebar.tsx**

Add `SLASH_COMMANDS`, `MENTIONS`, and `QUICK_TRANSFORM_PILLS` to `src/components/AIChatSidebar.tsx` and render them in a horizontal scrollable bar above the chat input box.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/AIChatSidebar.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/AIChatSidebar.tsx src/components/AIChatSidebar.test.tsx
git commit -m "feat(ai): add quick transform pill actions to AIChatSidebar"
```

---

### Task 2: Implement Slash (`/`) and Mention (`@`) Autocomplete Popover with Keyboard Navigation

**Files:**
- Modify: `src/components/AIChatSidebar.tsx`
- Test: `src/components/AIChatSidebar.test.tsx`

**Interfaces:**
- Consumes: Textarea input state and keystroke events (`onKeyDown`, `onChange`)
- Produces: Autocomplete popover overlay, selection filter logic, insert / execute handler

- [ ] **Step 1: Write failing tests for Slash and Mention autocompletion**

Add tests in `src/components/AIChatSidebar.test.tsx`:
```tsx
it("opens slash command autocomplete popover when typing '/'", async () => {
  renderSidebar();
  const input = screen.getByPlaceholderText(/Ask AI/i);
  fireEvent.change(input, { target: { value: "/" } });

  expect(screen.getByTestId("autocomplete-popover")).toBeInTheDocument();
  expect(screen.getByText("/mermaid")).toBeInTheDocument();
  expect(screen.getByText("/translate")).toBeInTheDocument();
});

it("opens mention autocomplete popover when typing '@'", async () => {
  renderSidebar();
  const input = screen.getByPlaceholderText(/Ask AI/i);
  fireEvent.change(input, { target: { value: "@" } });

  expect(screen.getByTestId("autocomplete-popover")).toBeInTheDocument();
  expect(screen.getByText("@selection")).toBeInTheDocument();
  expect(screen.getByText("@document")).toBeInTheDocument();
});

it("selects command via Enter key and fills prompt or toggles context", async () => {
  renderSidebar();
  const input = screen.getByPlaceholderText(/Ask AI/i);
  fireEvent.change(input, { target: { value: "/tra" } });
  fireEvent.keyDown(input, { key: "Enter" });

  expect(screen.queryByTestId("autocomplete-popover")).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/AIChatSidebar.test.tsx`
Expected: FAIL with `autocomplete-popover` not found.

- [ ] **Step 3: Implement Autocomplete Popover & Keyboard Navigation in AIChatSidebar.tsx**

1. Track `triggerType` (`"/" | "@" | null`), `triggerQuery`, and `highlightedIndex`.
2. Inspect input value / cursor position on `onChange`.
3. Handle `ArrowUp`, `ArrowDown`, `Enter`, `Tab`, and `Escape` in `onKeyDown`.
4. Implement `handleSelectCommand`:
   - For `/`: Insert prompt template or execute directly if text is selected.
   - For `@selection` / `@document`: Toggle selection or document context chip.
   - For `@hermes` / `@ollama`: Switch active backend.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/AIChatSidebar.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/AIChatSidebar.tsx src/components/AIChatSidebar.test.tsx
git commit -m "feat(ai): add slash commands and mentions autocompletion to AIChatSidebar"
```

---

### Task 3: Full Integration Verification and End-to-End Test Suite

**Files:**
- Modify: `src/components/AIChatSidebar.test.tsx`
- Test: All suites (`npm run test:unit`) and production build (`npm run build`)

- [ ] **Step 1: Run complete test suite**

Run: `npm run test:unit`
Expected: 46+ test suites passing with 0 errors.

- [ ] **Step 2: Run production build**

Run: `npm run build`
Expected: Clean build (`tsc -b && vite build`) with no TypeScript or bundle errors.

- [ ] **Step 3: Final Commit**

```bash
git add -A
git commit -m "feat(ai): complete slash commands, mentions, and quick transform pill bar"
```
