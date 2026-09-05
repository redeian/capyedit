# Design Spec: AI Chat Slash Commands, Context Mentions, and Quick Transforms

- **Date:** 2026-09-05
- **Status:** Approved
- **Target Component:** `AIChatSidebar.tsx`, `App.tsx`

---

## 1. Overview & Objectives

Provide fast, intuitive ways for users to execute predefined text transformations (such as Mermaid diagrams, translations, grammar fixes, and summarization) and attach document context or switch AI agents via:
1. **Slash Commands (`/`)**: Autocompletion menu in chat input for prompt templates (`/mermaid`, `/translate`, `/improve`, `/fix`, `/concise`, `/expand`, `/organize`, `/summarize`).
2. **Mentions (`@`)**: Autocompletion menu for context and agent routing (`@selection`, `@document`, `@hermes`, `@ollama`).
3. **Quick Action Pills**: Horizontal scrolling pill bar above the chat input to execute common transformations on selected text with a single click.

---

## 2. Command Specifications

### 2.1 Slash Commands (`/`)
Triggered when typing `/` at start of input or after a whitespace.

| Command | Label | Description | Prompt Template |
|---|---|---|---|
| `/mermaid` | Mermaid Diagram | Convert into Mermaid flowchart | `Convert the following description into a valid Mermaid flowchart diagram. Use flowchart TD or flowchart LR. Always wrap every node label in double quotes. Respond with ONLY the mermaid code block.` |
| `/translate` | Translate | Translate between EN & TH | `Translate the following text. If it is in Thai, translate it to English. If it is in English (or any other language), translate it to Thai. Keep the meaning and tone the same. Respond with ONLY the translated text.` |
| `/improve` | Improve Writing | Enhance tone, clarity, and flow | `Improve the writing quality, clarity, and flow of the following text while keeping the meaning the same.` |
| `/fix` | Fix Grammar | Fix grammar, spelling, punctuation | `Fix grammar, spelling, and punctuation errors in the following text. Keep the meaning and style identical.` |
| `/concise` | Make Concise | Remove redundancy and tighten | `Make the following text concise and to the point. Remove redundancy while retaining key details.` |
| `/expand` | Expand | Elaborate and add detail | `Expand and elaborate on the following text, adding clear explanations and detail.` |
| `/organize` | Organize | Structure into headings & lists | `Organize and restructure the following ideas into a clear, logical format with headings and bullet points in markdown.` |
| `/summarize` | Summarize | Create structured summary | `Provide a clear, structured summary with key takeaways from the following text.` |

### 2.2 Mentions (`@`)
Triggered when typing `@` at start of input or after a whitespace.

| Mention | Type | Effect |
|---|---|---|
| `@selection` | Context | Enables the selection context chip and includes highlighted editor text |
| `@document` | Context | Enables the full document context chip and includes entire document markdown |
| `@hermes` | Agent | Switches active backend to Hermes Agent |
| `@ollama` | Agent | Switches active backend to local Ollama |

---

## 3. UI & Interaction Design

### 3.1 Autocomplete Popover
- Renders directly above the chat textarea when `/` or `@` is typed.
- Supports keyboard navigation:
  - `ArrowDown` / `ArrowUp` to navigate list items.
  - `Enter` / `Tab` to select item.
  - `Escape` to close the popover.
- Filtering: Characters typed after `/` or `@` filter matching items in real time.
- Clicking an item selects it immediately.

### 3.2 Quick Action Pills
- Positioned above the textarea in a scrollable bar.
- Shows icons + labels: `✨ Improve`, `🪄 Fix Grammar`, `📊 Mermaid`, `🌐 Translate`, `📝 Organize`, `📋 Summarize`.
- Behavior:
  - If text is selected in the editor, clicking a pill executes the transform on the selection immediately.
  - If no text is selected, clicking a pill populates the chat input with the command and prompts the user to add text or attach `@document`.

---

## 4. Architecture & Data Flow

```
[User Types in AIChatSidebar Textarea]
        │
        ├─ Typing '/' ──► Opens Slash Commands Popover ──► User selects command ──► Sets prompt / executes
        ├─ Typing '@' ──► Opens Mentions Popover ───────► User selects context ──► Toggles chip / sets backend
        └─ Regular Text ──► Standard user message
```

1. **State Management in `AIChatSidebar.tsx`**:
   - `autocompleteType: null | "/" | "@"`
   - `autocompleteQuery: string`
   - `selectedIndex: number`
   - `handleKeyDown` intercepting navigation keys before default textarea behavior.
2. **Context Passing**:
   - Context is cleanly appended and injected according to active `@selection` / `@document` chips or mentions.
   - Message payloads sent to Ollama or Hermes include context blocks with formatted markdown wrappers.

---

## 5. Testing & Validation

- Unit tests in `src/components/AIChatSidebar.test.tsx`:
  - Verify `/` popover opens and displays all predefined commands.
  - Verify `@` popover displays `@selection`, `@document`, `@hermes`, `@ollama`.
  - Verify keyboard navigation (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`).
  - Verify quick action pills trigger generation with correct prompt templates.
- Full test suite verification (`npm run test:unit`) and build verification (`npm run build`).
