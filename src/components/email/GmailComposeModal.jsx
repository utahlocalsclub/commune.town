import { useState, useMemo, useRef } from "react";
import ReactQuill from "react-quill";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { useAuth } from "@/lib/AuthContext";
import { X, Minus, Square, Sparkles, Send, Tag, TestTube, Loader2, FileText } from "lucide-react";
import MergeTagPicker from "./MergeTagPicker";
import AttachmentUploader from "./AttachmentUploader";
import VoiceInput from "@/components/VoiceInput";

const QUILL_MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link", "blockquote"],
    [{ align: [] }],
    ["clean"],
  ],
};

function extractPlaceholders(html) {
  const matches = (html || "").match(/\{\{(\w+)\}\}/g) || [];
  return [...new Set(matches.map(m => m.replace(/\{\{|}}/g, "")))];
}

export default function GmailComposeModal({ template, onSave, onClose }) {
  const { user } = useAuth();
  const [name, setName] = useState(template?.name || "");
  const [subject, setSubject] = useState(template?.subject || "");
  const [body, setBody] = useState(template?.body || "");
  const [tags, setTags] = useState(template?.tags || []);
  const [tagInput, setTagInput] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [attachments, setAttachments] = useState(template?.attachments || []);
  const quillRef = useRef(null);
  const backdropDown = useRef(false);

  const placeholders = useMemo(() => extractPlaceholders(body), [body]);

  const addTag = (e) => {
    if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) {
      e.preventDefault();
      const t = tagInput.trim().toLowerCase().replace(/,/g, "");
      if (!tags.includes(t)) setTags(prev => [...prev, t]);
      setTagInput("");
    }
  };

  const handleAI = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    try {
      const res = await invokeAi({
        prompt: `Write a professional email. Context: ${aiPrompt}. Use {{name}} for recipient name and {{sender}} for sender name. Return ONLY the HTML email body, no subject.`,
        response_json_schema: { type: "object", properties: { html: { type: "string" } } },
      });
      if (res.html) setBody(res.html);
      setAiPrompt("");
    } catch { /* ignore */ }
    finally { setAiLoading(false); }
  };

  const handleTest = async () => {
    if (!user?.email) return alert("No user email found for testing");
    setTesting(true);
    try {
      const res = await base44.functions.invoke("sendGmail", {
        to: user.email,
        subject: subject || "(no subject)",
        html: body,
        attachments,
        isTest: true,
        testUserEmail: user.email,
        placeholders: { name: user.full_name || "Test", sender: user.full_name || "Test" },
      });
      if (res.data?.success) alert(`Test email sent to ${user.email}`);
      else alert("Failed to send test: " + (res.data?.error || "unknown"));
    } catch (e) { alert("Error: " + e.message); }
    finally { setTesting(false); }
  };

  const handleSave = async () => {
    if (!name.trim() || !subject.trim() || !body.trim()) return;
    setSaving(true);
    try {
      await onSave({ ...template, name, subject, body, tags, attachments, automation_names: template?.automation_names || [] });
    } finally { setSaving(false); }
  };

  if (minimized) {
    return (
      <div className="fixed bottom-0 right-6 z-50 w-80 bg-card border border-border rounded-t-xl shadow-2xl">
        <div className="flex items-center justify-between px-4 py-2.5 bg-muted/50 cursor-pointer" onClick={() => setMinimized(false)}>
          <span className="text-sm font-medium truncate">{name || "New Message"}</span>
          <div className="flex items-center gap-1">
            <button onClick={(e) => { e.stopPropagation(); setMinimized(false); }}><Square className="w-3.5 h-3.5 text-muted-foreground" /></button>
            <button onClick={(e) => { e.stopPropagation(); onClose(); }}><X className="w-3.5 h-3.5 text-muted-foreground" /></button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onMouseDown={(e) => { backdropDown.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (e.target === e.currentTarget && backdropDown.current) onClose(); backdropDown.current = false; }}>
      <div className="bg-card rounded-xl shadow-2xl w-full max-w-3xl border border-border flex flex-col max-h-[92vh]" onMouseDown={(e) => e.stopPropagation()}>
        {/* Gmail header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-muted/50 rounded-t-xl flex-shrink-0">
          <span className="text-sm font-medium text-foreground">{template?.id ? "Edit Template" : "New Message"}</span>
          <div className="flex items-center gap-1">
            <button onClick={() => setMinimized(true)} className="p-1.5 hover:bg-muted rounded"><Minus className="w-4 h-4 text-muted-foreground" /></button>
            <button onClick={onClose} className="p-1.5 hover:bg-muted rounded"><X className="w-4 h-4 text-muted-foreground" /></button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1">
          {/* Template Name (web-specific) */}
          <div className="px-4 pt-3 pb-1">
            <div className="flex items-center gap-2 border-b border-border pb-2">
              <FileText className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Template Name (required)"
                className="flex-1 text-sm bg-transparent focus:outline-none"
              />
            </div>
          </div>

          {/* Subject */}
          <div className="px-4 py-1">
            <div className="flex items-center gap-2 border-b border-border py-2">
              <span className="text-xs text-muted-foreground w-12 flex-shrink-0">Subject</span>
              <input
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="Subject"
                className="flex-1 text-sm bg-transparent focus:outline-none"
              />
            </div>
          </div>

          {/* Rich text body */}
          <div className="px-4 py-2">
            <ReactQuill
              ref={quillRef}
              theme="snow"
              value={body}
              onChange={setBody}
              modules={QUILL_MODULES}
              placeholder="Write your email..."
              className="gmail-editor"
              style={{ minHeight: "250px" }}
            />
            <div className="flex items-center gap-2 mt-1.5">
              <MergeTagPicker quillRef={quillRef} />
              <span className="text-[10px] text-muted-foreground">{"Tip: use {{first_name}} to personalize per recipient."}</span>
            </div>
          </div>

          {/* Attachments */}
          <div className="px-4 pb-2">
            <AttachmentUploader attachments={attachments} onChange={setAttachments} />
          </div>

          {/* AI prompt footer */}
          <div className="mx-4 mb-3 bg-muted/40 rounded-full flex items-center gap-2 px-3 py-2">
            <Sparkles className="w-4 h-4 text-primary flex-shrink-0" />
            <input
              value={aiPrompt}
              onChange={e => setAiPrompt(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleAI(); } }}
              placeholder={aiLoading ? "Generating..." : "Describe your message and press Enter"}
              disabled={aiLoading}
              className="flex-1 text-sm bg-transparent focus:outline-none placeholder:text-muted-foreground"
            />
            <VoiceInput onTranscript={t => setAiPrompt(p => (p ? p + " " : "") + t)} className="p-1" title="Dictate AI instruction" />
            {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
          </div>

          {/* Tags + Placeholders (web-specific) */}
          <div className="px-4 pb-3 space-y-2">
            <div className="flex items-start gap-2">
              <Tag className="w-3.5 h-3.5 text-muted-foreground mt-1.5 flex-shrink-0" />
              <div className="flex flex-wrap gap-1 items-center flex-1">
                {tags.map(t => (
                  <span key={t} className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full flex items-center gap-1">
                    #{t}
                    <button onClick={() => setTags(tags.filter(x => x !== t))} className="hover:text-destructive">×</button>
                  </span>
                ))}
                <input
                  value={tagInput}
                  onChange={e => setTagInput(e.target.value)}
                  onKeyDown={addTag}
                  placeholder={tags.length === 0 ? "Add tags..." : ""}
                  className="text-xs bg-transparent focus:outline-none flex-1 min-w-24"
                />
              </div>
            </div>
            {placeholders.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-muted-foreground">Placeholders:</span>
                {placeholders.map(p => (
                  <span key={p} className="text-xs bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded font-mono">{`{{${p}}}`}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer toolbar */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border flex-shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={handleTest}
              disabled={testing || !subject.trim() || !body.trim()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-lg hover:bg-muted disabled:opacity-50"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <TestTube className="w-3.5 h-3.5" />}
              Test
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="px-4 py-1.5 text-sm border border-border rounded-lg hover:bg-muted">Cancel</button>
            <button
              onClick={handleSave}
              disabled={saving || !name.trim() || !subject.trim() || !body.trim()}
              className="flex items-center gap-1.5 px-5 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : template?.id ? <Send className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
              {template?.id ? "Save Changes" : "Save Template"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}