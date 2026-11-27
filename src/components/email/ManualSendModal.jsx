import { useState, useEffect } from "react";
import ReactQuill from "react-quill";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { X, Send, TestTube, Loader2, Eye, Edit3, Mail } from "lucide-react";
import { buildPlaceholders } from "@/lib/mergeTags";
import AIAssistBar from "@/components/ai/AIAssistBar";
import VoiceInput from "@/components/VoiceInput";

const QUILL_MODULES = {
  toolbar: [
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link"],
    ["clean"],
  ],
};

export default function ManualSendModal({ template, onClose }) {
  const { user } = useAuth();
  const [to, setTo] = useState("");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(template?.subject || "");
  const [body, setBody] = useState(template?.body || "");
  const [previewMode, setPreviewMode] = useState(true);
  const [sending, setSending] = useState(false);
  const [testing, setTesting] = useState(false);
  const [recipientContact, setRecipientContact] = useState(null);

  useEffect(() => {
    const email = to.trim().toLowerCase();
    if (!email) { setRecipientContact(null); return; }
    let active = true;
    base44.entities.Contact.filter({ email }).then(r => { if (active) setRecipientContact(r?.[0] || null); }).catch(() => setRecipientContact(null));
    return () => { active = false; };
  }, [to]);

  const placeholders = buildPlaceholders({ email: to, name: to?.split("@")[0] || "there" }, user);

  const fillPlaceholders = (text) => {
    if (!text) return text;
    return text.replace(/\{\{(\w+)\}\}/g, (m, k) => placeholders[k] !== undefined ? placeholders[k] : m);
  };

  const handleSend = async () => {
    if (!to.trim()) return alert("Enter a recipient email");
    setSending(true);
    try {
      const res = await base44.functions.invoke("sendGmail", {
        to, cc,
        subject: fillPlaceholders(subject),
        html: fillPlaceholders(body),
        attachments: template?.attachments || [],
        placeholders,
        templateId: template?.id,
      });
      if (res.data?.success) {
        try {
          let contactId = null, contactName = to.trim();
          const matches = await base44.entities.Contact.filter({ email: to.trim().toLowerCase() }).catch(() => []);
          if (matches?.[0]) { contactId = matches[0].id; contactName = matches[0].name || contactName; }
          await base44.entities.Activity.create({ type: "email", subject: fillPlaceholders(subject), description: fillPlaceholders(body).replace(/<[^>]+>/g, "").slice(0, 200), status: "completed", contact_id: contactId, contact_name: contactName, owner: user?.email });
          if (contactId) {
            const c = await base44.entities.Contact.get(contactId);
            if (c) { const log = [...(c.activity_log || []), { type: "email", timestamp: new Date().toISOString(), note: `Email sent: ${fillPlaceholders(subject)}` }]; await base44.entities.Contact.update(contactId, { activity_log: log, emails_count: (c.emails_count || 0) + 1, last_activity: new Date().toISOString() }); }
          }
        } catch (e) { console.error("Email track error:", e); }
        alert(`Email sent to ${to}`);
        onClose();
      } else alert("Failed: " + (res.data?.error || "unknown"));
    } catch (e) { alert("Error: " + e.message); }
    finally { setSending(false); }
  };

  const handleTest = async () => {
    if (!user?.email) return alert("No user email found");
    setTesting(true);
    try {
      const res = await base44.functions.invoke("sendGmail", {
        to: user.email,
        subject: fillPlaceholders(subject),
        html: fillPlaceholders(body),
        attachments: template?.attachments || [],
        isTest: true,
        testUserEmail: user.email,
        placeholders: buildPlaceholders(null, user),
      });
      if (res.data?.success) alert(`Test email sent to ${user.email}`);
      else alert("Failed: " + (res.data?.error || "unknown"));
    } catch (e) { alert("Error: " + e.message); }
    finally { setTesting(false); }
  };

  const displaySubject = previewMode ? fillPlaceholders(subject) : subject;
  const displayBody = previewMode ? fillPlaceholders(body) : body;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-xl shadow-2xl w-full max-w-3xl border border-border flex flex-col max-h-[92vh]" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-muted/50 rounded-t-xl flex-shrink-0">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium">Send: {template?.name || "Email"}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPreviewMode(!previewMode)}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${previewMode ? "bg-primary/10 text-primary" : "hover:bg-muted text-muted-foreground"}`}
            >
              {previewMode ? <><Edit3 className="w-3 h-3" /> Edit</> : <><Eye className="w-3 h-3" /> Preview</>}
            </button>
            <button onClick={onClose} className="p-1.5 hover:bg-muted rounded"><X className="w-4 h-4 text-muted-foreground" /></button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1">
          {/* Recipient fields */}
          <div className="px-4 py-2 space-y-1 border-b border-border">
            <div className="flex items-center gap-2 border-b border-border/50 py-1.5">
              <span className="text-xs text-muted-foreground w-10 flex-shrink-0">To</span>
              <input value={to} onChange={e => setTo(e.target.value)} placeholder="recipient@email.com" className="flex-1 text-sm bg-transparent focus:outline-none" />
            </div>
            <div className="flex items-center gap-2 py-1.5">
              <span className="text-xs text-muted-foreground w-10 flex-shrink-0">Cc</span>
              <input value={cc} onChange={e => setCc(e.target.value)} placeholder="cc@email.com (optional)" className="flex-1 text-sm bg-transparent focus:outline-none" />
            </div>
          </div>

          {/* Subject */}
          <div className="px-4 py-2 border-b border-border">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground w-12 flex-shrink-0">Subject</span>
              <input
                value={displaySubject}
                onChange={e => setSubject(e.target.value)}
                disabled={previewMode}
                className="flex-1 text-sm bg-transparent focus:outline-none disabled:cursor-default"
              />
            </div>
          </div>

          {/* Body */}
          <div className="px-4 py-2">
            {previewMode ? (
              <div className="prose prose-sm max-w-none min-h-[250px]" dangerouslySetInnerHTML={{ __html: displayBody }} />
            ) : (
              <ReactQuill
                theme="snow"
                value={body}
                onChange={setBody}
                modules={QUILL_MODULES}
                style={{ minHeight: "250px" }}
              />
            )}
            <div className="mt-1.5">
              <AIAssistBar value={body} onApply={setBody} context={recipientContact} format="html" kind="email" />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border flex-shrink-0">
          <button
            onClick={handleTest}
            disabled={testing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-lg hover:bg-muted disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <TestTube className="w-3.5 h-3.5" />}
            Test (send to me)
          </button>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="px-4 py-1.5 text-sm border border-border rounded-lg hover:bg-muted">Cancel</button>
            <button
              onClick={handleSend}
              disabled={sending || !to.trim()}
              className="flex items-center gap-1.5 px-5 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Email
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}