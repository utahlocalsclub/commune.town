import { useState, useMemo, useRef, useEffect } from "react";
import ReactQuill from "react-quill";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { useAuth } from "@/lib/AuthContext";
import { X, Sparkles, Send, Tag, TestTube, Loader2, FileText, PenLine, Check, Upload, Link2 } from "lucide-react";
import MergeTagPicker from "@/components/email/MergeTagPicker";
import AttachmentUploader from "@/components/email/AttachmentUploader";
import VoiceInput from "@/components/VoiceInput";
import { loadEmailSignature, saveEmailSignature } from "@/lib/emailSignature";
import { buildPlaceholders } from "@/lib/mergeTags";

const QUILL_MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link", "blockquote"],
    [{ align: [] }],
    [{ color: [] }, { background: [] }],
    ["clean"],
  ],
};

function extractPlaceholders(html) {
  const matches = (html || "").match(/\{\{(\w+)\}\}/g) || [];
  return [...new Set(matches.map(m => m.replace(/\{\{|}}/g, "")))];
}

/**
 * Full-featured email editor for workflow email steps.
 * Opens from the workflow visual editor's "Open Full Editor" button.
 * On save: updates the step AND optionally saves as an EmailTemplate linked to the workflow.
 */
export default function WorkflowEmailEditor({ step, automationName, onChange, onClose }) {
  const { user } = useAuth();
  const [subject, setSubject] = useState(step?.subject || "");
  const [body, setBody] = useState(step?.body || "");
  const [tags, setTags] = useState(step?.tags || []);
  const [tagInput, setTagInput] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attachments, setAttachments] = useState(step?.attachments || []);
  const [saveAsTemplate, setSaveAsTemplate] = useState(true);
  const [signature, setSignature] = useState("");
  const [savedSignature, setSavedSignature] = useState("");
  // Drives step.append_signature — the signature is attached below the email at
  // send time from your profile, so it never has to be pasted into the body.
  const [includeSignature, setIncludeSignature] = useState(!!step?.append_signature);
  const [sigSaving, setSigSaving] = useState(false);
  const [sigSaved, setSigSaved] = useState(false);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const quillRef = useRef(null);

  const placeholders = useMemo(() => extractPlaceholders(body), [body]);

  useEffect(() => {
    loadEmailSignature().then(sig => {
      setSignature(sig || "");
      setSavedSignature(sig || "");
    });
  }, []);

  const loadTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const tpls = await base44.entities.EmailTemplate.list("-updated_date", 100);
      setTemplates(tpls || []);
    } catch (e) { console.error("Error loading templates:", e); }
    finally { setLoadingTemplates(false); }
  };

  const importTemplate = (tpl) => {
    setSubject(tpl.subject || "");
    setBody(tpl.body || "");
    setTags(tpl.tags || []);
    setAttachments(tpl.attachments || []);
    setShowTemplatePicker(false);
  };

  const addTag = (e) => {
    if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) {
      e.preventDefault();
      const t = tagInput.trim().toLowerCase().replace(/,/g, "");
      if (!tags.includes(t)) setTags(prev => [...prev, t]);
      setTagInput("");
    }
  };

  const saveSignatureAsDefault = async () => {
    if (!signature.trim()) return;
    setSigSaving(true);
    const ok = await saveEmailSignature(signature.trim());
    setSigSaving(false);
    if (ok) {
      setSavedSignature(signature.trim());
      setSigSaved(true);
      setTimeout(() => setSigSaved(false), 3000);
    }
  };

  // Adds a link without relying on Quill's built-in tooltip: wraps the selected
  // text, or inserts the URL itself as the link text when nothing is selected.
  const insertLink = () => {
    const quill = quillRef.current?.getEditor?.();
    const raw = window.prompt("Link URL", "https://");
    const url = (raw || "").trim();
    if (!url || url === "https://") return;
    if (!quill) {
      setBody(prev => `${prev || ""}<p><a href="${url}">${url}</a></p>`);
      return;
    }
    const range = quill.getSelection(true) || { index: Math.max(0, quill.getLength() - 1), length: 0 };
    if (range.length > 0) {
      quill.formatText(range.index, range.length, "link", url, "user");
      quill.setSelection(range.index + range.length, 0);
    } else {
      quill.insertText(range.index, url, { link: url }, "user");
      quill.setSelection(range.index + url.length, 0);
    }
  };

  const handleAI = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    try {
      const res = await invokeAi({
        prompt: `Write a professional email for a sales workflow${automationName ? ` called "${automationName}"` : ""}. Context: ${aiPrompt}. Use {{first_name}} for recipient name and {{sender_name}} for sender name. Return ONLY the HTML email body, no subject. Format as clean HTML with <p> tags for paragraphs.`,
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
        placeholders: buildPlaceholders(null, user),
      });
      if (res.data?.success) alert(`Test email sent to ${user.email}`);
      else alert("Failed to send test: " + (res.data?.error || "unknown"));
    } catch (e) { alert("Error: " + e.message); }
    finally { setTesting(false); }
  };

  const handleSave = async () => {
    if (!subject.trim() || !body.trim()) return;
    setSaving(true);
    try {
      // Keep the profile signature in sync so the automatic append at send time
      // uses what the user just typed here.
      if (includeSignature && signature.trim() && signature.trim() !== savedSignature.trim()) {
        await saveEmailSignature(signature.trim());
        setSavedSignature(signature.trim());
      }

      // Update the workflow step
      const updatedStep = { ...step, subject, body, tags, attachments, append_signature: includeSignature };
      onChange(updatedStep);

      // Optionally save as a template linked to this workflow
      if (saveAsTemplate && automationName) {
        const tplName = `${automationName} — ${subject.slice(0, 40) || "Email"}`;
        // Check if a template already exists for this step
        const existing = step?.template_id
          ? await base44.entities.EmailTemplate.get(step.template_id).catch(() => null)
          : null;

        const autoNames = existing?.automation_names || [];
        if (!autoNames.includes(automationName)) autoNames.push(automationName);

        const tplData = {
          name: existing?.name || tplName,
          subject,
          body,
          tags,
          attachments: attachments || [],
          automation_names: autoNames,
          channel: "email",
        };

        let savedTpl;
        if (existing) {
          savedTpl = await base44.entities.EmailTemplate.update(existing.id, tplData);
        } else {
          savedTpl = await base44.entities.EmailTemplate.create({ ...tplData, use_count: 0 });
        }
        // Link the template back to the step
        onChange({ ...updatedStep, template_id: savedTpl.id, template_name: savedTpl.name });
      }

      onClose();
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
      <div className="bg-card rounded-xl shadow-2xl w-full max-w-3xl border border-border flex flex-col max-h-[92vh]" onMouseDown={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-muted/50 rounded-t-xl flex-shrink-0">
          <span className="text-sm font-medium text-foreground flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            {automationName ? `${automationName} — Email Editor` : "Workflow Email Editor"}
          </span>
          <button onClick={onClose} className="p-1.5 hover:bg-muted rounded"><X className="w-4 h-4 text-muted-foreground" /></button>
        </div>

        <div className="overflow-y-auto flex-1">
          {/* Import from Template */}
          {!showTemplatePicker ? (
            <button
              onClick={() => { setShowTemplatePicker(true); if (!templates.length) loadTemplates(); }}
              className="mx-4 mt-3 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-primary/30 text-primary rounded-lg hover:bg-primary/5 w-fit"
            >
              <Upload className="w-3.5 h-3.5" /> Import from Template
            </button>
          ) : (
            <div className="mx-4 mt-3 border border-border rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 bg-muted/50">
                <span className="text-xs font-medium">Pick a template to start from</span>
                <button onClick={() => setShowTemplatePicker(false)} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
              </div>
              {loadingTemplates ? (
                <div className="p-3 text-center"><Loader2 className="w-4 h-4 animate-spin mx-auto text-primary" /></div>
              ) : templates.length === 0 ? (
                <p className="p-3 text-xs text-muted-foreground text-center">No templates found.</p>
              ) : (
                <div className="max-h-48 overflow-y-auto divide-y divide-border">
                  {templates.map(t => (
                    <button key={t.id} onClick={() => importTemplate(t)} className="w-full text-left px-3 py-2 hover:bg-primary/5 flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{t.name}</p>
                        {t.subject && <p className="text-[10px] text-muted-foreground truncate">{t.subject}</p>}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Subject */}
          <div className="px-4 py-1">
            <div className="flex items-center gap-2 border-b border-border py-2">
              <span className="text-xs text-muted-foreground w-12 flex-shrink-0">Subject</span>
              <input
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="Email subject — use {{first_name}}, {{company}} as merge tags"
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
              className="gmail-editor wf-email-editor"
              style={{ minHeight: "280px" }}
            />
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <button
                type="button"
                onClick={insertLink}
                title="Select text, then add a link — or click with nothing selected to insert a URL as the link"
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-border rounded-lg hover:bg-muted"
              >
                <Link2 className="w-3 h-3" /> Insert Link
              </button>
              <MergeTagPicker quillRef={quillRef} />
              <span className="text-[10px] text-muted-foreground">{"Tip: use {{first_name}} to personalize per recipient."}</span>
            </div>
          </div>

          {/* Signature section */}
          <div className="px-4 pb-2">
            <div className="p-2.5 bg-primary/5 border border-primary/20 rounded-lg space-y-2">
              <div className="flex items-center gap-2">
                <PenLine className="w-4 h-4 text-primary flex-shrink-0" />
                <p className="text-xs font-medium flex-1">Email Signature</p>
                <label className="flex items-center gap-1.5 text-[11px] cursor-pointer flex-shrink-0">
                  <input type="checkbox" checked={includeSignature} onChange={e => setIncludeSignature(e.target.checked)} className="w-3.5 h-3.5" />
                  Include in this email
                </label>
              </div>
              <textarea
                value={signature}
                onChange={e => setSignature(e.target.value)}
                rows={3}
                placeholder={"Your name, title, phone, website…\ne.g. Jane Doe · Commune.Town · (555) 123-4567"}
                className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs resize focus:outline-none focus:ring-1 focus:ring-primary/30"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={saveSignatureAsDefault}
                  disabled={!signature.trim() || sigSaving}
                  className="flex items-center gap-1 text-[11px] px-2.5 py-1 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  {sigSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save as my signature
                </button>
                {sigSaved && <span className="text-[10px] text-green-600">Saved to your profile</span>}
                <span className="text-[10px] text-muted-foreground flex-1 text-right">
                  {includeSignature
                    ? (signature.trim() ? "Attached below your email automatically when it sends." : "Type your signature above so it can be attached.")
                    : "Not included in this email."}
                </span>
              </div>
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

          {/* Tags + Save-as-template toggle */}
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
            <label className="flex items-center gap-2 p-2 bg-purple-50 dark:bg-purple-950/20 rounded-lg cursor-pointer">
              <input type="checkbox" checked={saveAsTemplate} onChange={e => setSaveAsTemplate(e.target.checked)} className="w-4 h-4" />
              <span className="text-xs font-medium text-purple-700 dark:text-purple-400">
                Save to Templates{automationName ? ` under "${automationName}"` : ""} — so it appears in the Templates section too
              </span>
            </label>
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
              disabled={saving || !subject.trim() || !body.trim()}
              className="flex items-center gap-1.5 px-5 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}