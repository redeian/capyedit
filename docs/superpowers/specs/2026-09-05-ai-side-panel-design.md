# Design Specification: Unified AI Right-Side Panel

**Date:** 2026-09-05  
**Feature:** Unified AI Right-Side Panel (Ollama & Hermes)  
**Status:** Approved by User  

---

## 1. Problem Statement & Motivation
Previously, AI operations in CapyEdit operated via modal dialogs (`HermesTaskDialog`) or floating popups (`AIEditToolbar` expanded modal). These modal popups blocked user interaction with the document editor during generation, preventing users from reading other sections of their notes, drafting text, or navigating while the AI streamed responses.

## 2. Goals & Success Criteria
1. **Non-Blocking Multitasking:** The user can freely write, edit, and navigate the document while AI generates responses in the side panel.
2. **Unified Backend Support:** Seamlessly supports both **Ollama** (local models with optional web search) and **Hermes** (autonomous agent with tool calling) within a single side panel.
3. **Rich Editor Integration:** One-click actions to *Insert at Cursor*, *Replace Selection*, and *Copy Response*, plus automatic attachment of selected text or full document context.
4. **Responsive Layout & Persistence:** Collapsible right sidebar (w-80 / w-96) toggled via TitleBar button or keyboard shortcuts (`⌘J` / `⌘⇧/`), with open/closed state persisted in `localStorage`.
5. **Clean Deprecation:** Replace modal-blocking `HermesTaskDialog` with this unified panel and simplify `AIEditToolbar`.

---

## 3. Architecture & Component Design

### 3.1 Layout & Component Placement
The workspace in `src/App.tsx` adopts a three-column flexible layout:
```tsx
<div className="flex flex-1 overflow-hidden">
  {/* Left Outline & Structure Sidebar */}
  {!zenMode && sidebarVisible && (
    <aside className="w-56 border-r border-border bg-bg-sidebar overflow-y-auto flex flex-col shrink-0">
      <Sidebar editor={editor} ... />
    </aside>
  )}

  {/* Center Document Editor Canvas */}
  <main className="flex-1 overflow-auto bg-bg-editor relative">
    {activeEditor}
  </main>

  {/* Right AI Chat Sidebar */}
  {!zenMode && aiPanelVisible && (
    <aside
      data-testid="ai-chat-sidebar-container"
      className="w-80 lg:w-96 border-l border-border bg-bg-sidebar flex flex-col shrink-0 h-full overflow-hidden"
    >
      <AIChatSidebar
        backend={aiBackend}
        onSelectBackend={setAiBackend}
        ollama={ollama}
        hermes={hermes}
        editor={editor}
        selectedText={selectedText}
        documentContent={fileState.content}
        onInsertAtCursor={handleInsertAtCursor}
        onReplaceSelection={handleReplaceSelection}
        onOpenSettings={() => setAiSettingsOpen(true)}
        onClose={() => setAiPanelVisible(false)}
      />
    </aside>
  )}
</div>
```

---

## 4. Detailed Component Breakdown (`AIChatSidebar.tsx`)

### 4.1 Header Bar
- **Backend Switcher:** Segmented tabs for `Ollama` and `Hermes`.
- **Model Selector:** Dropdown populated from the active backend's loaded models.
- **Web Search Toggle:** `Globe` button (in Ollama mode) to toggle web grounding.
- **Settings & Close Actions:**
  - Connection status indicator dot (green = connected, yellow = connecting, red = error).
  - Settings shortcut gear (`⌘,` / General/AI settings).
  - Close button (`X` icon).

### 4.2 Message List & Thread View
- Multi-turn chronological conversation history.
- Real-time token streaming with smooth auto-scrolling to bottom.
- Markdown rendering for assistant messages (code blocks with syntax highlighting and copy buttons).
- Empty state with quick suggestion chips (e.g., "Summarize document", "Fix grammar & style", "Explain concept", "Generate outline").

### 4.3 Context System & Editor Actions
- **Selection Context Pill:** When text is highlighted in the active editor, a dismissable badge displays `Selection: "<text snippet>" (N chars)`.
- **Full Document Pill:** Toggle button to attach full document content as background context.
- **Message Action Bar:**
  - `Insert at Cursor`: Appends or inserts text directly at current cursor anchor.
  - `Replace Selection`: Replaces currently selected text in the editor.
  - `Copy`: Copies formatted response text to system clipboard.
  - `Retry`: Re-executes the user's prompt.

### 4.4 Input Composer
- Textarea with auto-expansion (up to 180px).
- Submit on `Enter` (newline on `Shift+Enter`).
- When generating: Send button morphs into a red `Stop` button (`Square` icon) to cancel the stream.

---

## 5. Keyboard Shortcuts & Controls
- **Toggle AI Side Panel:** `⌘J` / `Ctrl+J` and `⌘⇧/` (`Cmd+Shift+/`).
- **TitleBar Button:** `Sparkles` icon next to Present and Settings buttons.
- **Escape Key:** Closes AI panel if open and editor is not focused, or closes settings modal.
- **Persistence:**
  - `capyedit_ai_panel_visible`: boolean (default `false`).
  - `capyedit_ai_panel_backend`: `"ollama" | "hermes"` (default `"ollama"`).

---

## 6. Testing & Quality Assurance Plan
1. **Unit Tests for `AIChatSidebar.test.tsx`:**
   - Render header with backend switcher and model selection.
   - Send message and verify streaming response rendered.
   - Test "Insert at Cursor" and "Replace Selection" callbacks.
   - Test "Web Search" toggle and context chip attachments.
   - Test cancel/stop generation button.
2. **Integration Tests in `App.test.tsx`:**
   - Verify toggling AI sidebar via TitleBar button and keyboard shortcut `Cmd+J`.
   - Verify editor typing remains active while AI is streaming in the sidebar.
   - Verify sidebar hides in Zen mode and restores on exit.
3. **Regression Tests:**
   - Verify all 44 test suites (401+ tests) pass with `npm run test:unit`.
   - Verify production build with `npm run build`.
