import { useMemo, useRef, useState } from "react";
import ReactQuill from "react-quill";
import { Maximize2, Minimize2, Link2 } from "lucide-react";
import MergeTagPicker from "@/components/email/MergeTagPicker";

// A real email composer, inline in the workflow card: type normally (a single
// space works, paragraphs keep their spacing), links stay editable text, and a
// long link or word wraps instead of stretching the card.
const MODULES = {
  toolbar: [
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link"],
    ["clean"],
  ],
};

const looksLikeHtml = (s) => /<\/?[a-z][\s\S]*>/i.test(s || "");

// Older steps stored the body as plain text — wrap it in paragraphs once so the
// editor shows the same lines the sender meant.
const toEditorHtml = (value) => {
  if (looksLikeHtml(value)) return value || "";
  return String(value || "")
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/\n/g, "<br>")}</p>`)
    .join("");
};

export default function WorkflowEmailBodyField({ value, onChange, onOpenEditor, placeholder }) {
  const quillRef = useRef(null);
  const [tall, setTall] = useState(false);
  const editorValue = useMemo(() => toEditorHtml(value), [value]);

  return (
    <div className="space-y-1 min-w-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] text-muted-foreground">Email body</span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => setTall((t) => !t)}
            title={tall ? "Shrink the editor" : "Make the editor taller"}
            className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-foreground"
          >
            {tall ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {tall ? "Shrink" : "Expand"}
          </button>
          <button
            type="button"
            onClick={onOpenEditor}
            title="Open the full editor — signature, templates, attachments, merge tags"
            className="flex items-center gap-1 text-[10px] font-medium text-primary hover:underline"
          >
            <Link2 className="w-3 h-3" /> Full editor
          </button>
        </div>
      </div>
      <div className={`wf-inline-editor rounded-lg border border-border bg-background ${tall ? "wf-tall" : ""}`}>
        <ReactQuill
          ref={quillRef}
          theme="snow"
          value={editorValue}
          onChange={(html) => onChange(html)}
          modules={MODULES}
          placeholder={placeholder}
        />
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        <MergeTagPicker quillRef={quillRef} />
        <span className="text-[10px] text-muted-foreground">Tags fill in per recipient.</span>
      </div>
    </div>
  );
}