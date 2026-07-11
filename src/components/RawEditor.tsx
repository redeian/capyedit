import { useState, useRef, useEffect, forwardRef } from "react";

interface RawEditorProps {
  content: string;
  onUpdate: (markdown: string) => void;
}

export const RawEditor = forwardRef<HTMLTextAreaElement, RawEditorProps>(
  function RawEditor({ content, onUpdate }, textareaRef) {
  // Use a ref to track if this is the first mount vs external change
  const isFirstMount = useRef(true);

  const [text, setText] = useState(content);

  // Sync from parent only when content changes externally (not from our own edits)
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    setText(content);
  }, [content]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newText = e.target.value;
    setText(newText);
    onUpdate(newText);
  };

  return (
    <div className="flex-1 flex flex-col bg-bg-editor min-h-0">
      <textarea
        ref={textareaRef}
        value={text}
        onChange={handleChange}
        className="flex-1 resize-none border-none outline-none bg-transparent text-text-primary font-mono text-sm leading-relaxed p-8 min-h-0 whitespace-pre"
        spellCheck={false}
        placeholder="Start typing markdown..."
      />
    </div>
  );
});
