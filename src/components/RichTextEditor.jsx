import { useMemo, useRef, useState } from "react";
import ReactQuill from "react-quill";
import VoiceInput from "./VoiceInput";
import AIAssistBar from "./ai/AIAssistBar";
import { Smile } from "lucide-react";

const EMOJIS = [
  "😀","😄","😁","😂","🤣","😊","😍","🤩","😎","🤔","😉","🙂","👍","👎","👏","🙏",
  "💪","✅","❌","⚠️","💡","🔥","⭐","📈","📉","💰","🎯","📅","📞","📧","✉️","💬",
  "📌","📋","✨","🎉","🤝","💯","🚀","❤️","🙌","😴","😮","🤝","📆","🔔","💼","🏆"
];

/**
 * RichTextEditor — a formatted text editor (bold, italic, underline, lists,
 * alignment, color, links, blockquotes) with an emoji palette and a voice
 * (speech-to-text) button built in. Spacing, paragraphs and emoji all work
 * natively. Use anywhere a lot of text + formatting is wanted (notes,
 * descriptions, message bodies).
 *
 * Props:
 *   value       — HTML string
 *   onChange    — (html) => void
 *   placeholder — placeholder text
 *   minHeight   — editor min height (px)
 */
export default function RichTextEditor({ value, onChange, placeholder, minHeight = 120, className = "", aiContext, aiKind }) {
  const quillRef = useRef(null);
  const [showEmoji, setShowEmoji] = useState(false);

  const modules = useMemo(() => ({
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      ["bold", "italic", "underline", "strike"],
      [{ list: "ordered" }, { list: "bullet" }],
      [{ align: [] }],
      ["blockquote"],
      [{ color: [] }, { background: [] }],
      ["link"],
      ["clean"],
    ],
  }), []);

  const getQuill = () => quillRef.current?.getEditor?.();

  const insertAtCursor = (text) => {
    const quill = getQuill();
    if (quill) {
      const range = quill.getSelection() || { index: quill.getLength(), length: 0 };
      quill.insertText(range.index, text, "user");
      quill.setSelection(range.index + text.length, 0);
    } else {
      onChange((value || "") + text);
    }
  };

  const insertEmoji = (emoji) => {
    insertAtCursor(emoji);
    setShowEmoji(false);
  };

  return (
    <div className={`rich-text-editor-wrap ${className}`}>
      {/* Voice + emoji controls, floating top-right over the toolbar */}
      <div className="flex items-center gap-0.5 absolute right-2 top-1.5 z-10">
        <div className="relative">
          <button type="button" onClick={() => setShowEmoji(s => !s)} className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-primary" title="Emoji">
            <Smile className="w-4 h-4" />
          </button>
          {showEmoji && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setShowEmoji(false)} />
              <div className="absolute right-0 mt-1 z-40 bg-card border border-border rounded-xl shadow-2xl p-2 grid grid-cols-8 gap-0.5 w-64 max-h-52 overflow-y-auto">
                {EMOJIS.map(e => (
                  <button key={e} type="button" onClick={() => insertEmoji(e)} className="text-lg hover:bg-muted rounded p-1 leading-none">{e}</button>
                ))}
              </div>
            </>
          )}
        </div>
        <VoiceInput onTranscript={insertAtCursor} />
      </div>

      <ReactQuill
        ref={quillRef}
        theme="snow"
        value={value || ""}
        onChange={onChange}
        modules={modules}
        placeholder={placeholder}
        style={{ minHeight }}
      />
      {aiContext && (
        <div className="mt-1.5">
          <AIAssistBar value={value} onApply={onChange} context={aiContext} format="html" kind={aiKind || "email"} />
        </div>
      )}
    </div>
  );
}