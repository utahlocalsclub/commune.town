import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Send, Loader2, FileText, AlertCircle } from "lucide-react";
import RichTextEditor from "@/components/RichTextEditor";
import AttachmentUploader from "@/components/email/AttachmentUploader";
import { markContactTasksReplied } from "@/lib/taskReplied";
import { loadEmailSignature, appendSignature } from "@/lib/emailSignature";

export default function ComposeEmail({ templates, onSent, initialTemplateId, prefill, onPrefillConsumed }) {
  const navigate = useNavigate();
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [recipientContact, setRecipientContact] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [templateId, setTemplateId] = useState(null);
  const [signature, setSignature] = useState("");

  useEffect(() => { loadEmailSignature().then(setSignature); }, []);

  useEffect(() => {
    if (initialTemplateId) applyTemplate(initialTemplateId);
  }, [initialTemplateId]);

  // Pre-fill the composer for "edit & resend" of a failed/sent email.
  useEffect(() => {
    if (!prefill) return;
    if (prefill.to) setTo(prefill.to);
    if (prefill.subject) setSubject(prefill.subject);
    if (prefill.body) setBody(prefill.body);
    setError("");
    onPrefillConsumed?.();
  }, [prefill]);

  // Look up the recipient contact by email so the AI can use their context.
  useEffect(() => {
    const email = to.trim().toLowerCase();
    if (!email) { setRecipientContact(null); return; }
    let active = true;
    base44.entities.Contact.filter({ email }).then(r => { if (active) setRecipientContact(r?.[0] || null); }).catch(() => setRecipientContact(null));
    return () => { active = false; };
  }, [to]);

  const applyTemplate = (tplId) => {
    const tpl = templates.find(t => t.id === tplId);
    if (!tpl) return;
    setSubject(tpl.subject || "");
    setBody(tpl.body || "");
    setTemplateId(tpl.id);
    setAttachments(tpl.attachments || []);
  };

  const send = async () => {
    if (!to.trim() || !subject.trim() || !body.trim()) {
      setError("To, subject, and body are required");
      return;
    }
    setSending(true);
    setError("");
    setSuccess(false);
    let contactId = null;
    let contactName = to.trim();
    try {
      const matches = await base44.entities.Contact.filter({ email: to.trim().toLowerCase() });
      if (matches?.[0]) { contactId = matches[0].id; contactName = matches[0].name || contactName; }
    } catch (e) { /* non-critical */ }
    try {
      const res = await base44.functions.invoke("sendGmail", { to: to.trim(), subject: subject.trim(), html: appendSignature(body.trim(), signature), attachments, templateId });
      if (res.data?.error) throw new Error(res.data.error);
      await base44.entities.Activity.create({
        type: "email",
        subject: subject.trim(),
        description: body.trim().replace(/<[^>]+>/g, "").slice(0, 200),
        status: "completed",
        contact_id: contactId,
        contact_name: contactName,
        owner: "me",
        delivery_status: "sent",
      });
      if (contactId) {
        try {
          const c = await base44.entities.Contact.get(contactId);
          if (c) {
            const log = [...(c.activity_log || []), { type: "email", timestamp: new Date().toISOString(), note: `Email sent: ${subject.trim()}` }];
            await base44.entities.Contact.update(contactId, { activity_log: log, emails_count: (c.emails_count || 0) + 1, last_activity: new Date().toISOString() });
          }
        } catch (e) { console.error("Contact log error:", e); }
      }
      setSuccess(true);
      if (contactId) { try { await markContactTasksReplied(contactId); } catch (e) { /* non-critical */ } }
      setTo(""); setSubject(""); setBody(""); setAttachments([]); setTemplateId(null);
      onSent?.(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err?.message || "Failed to send email. Make sure Gmail is connected.");
      try {
        await base44.entities.Activity.create({
          type: "email",
          subject: subject.trim(),
          description: body.trim().replace(/<[^>]+>/g, "").slice(0, 200),
          status: "completed",
          contact_id: contactId,
          contact_name: contactName,
          owner: "me",
          delivery_status: "failed",
          error_message: String(err?.message || err).slice(0, 300),
        });
      } catch (e) { /* non-critical */ }
      onSent?.(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3">
      {success && <div className="flex items-center gap-2 p-2.5 bg-green-50 dark:bg-green-950/20 text-green-700 dark:text-green-400 rounded-lg text-xs font-medium">✓ Email sent successfully!</div>}
      {error && <div className="flex items-start gap-2 p-2.5 bg-destructive/10 text-destructive rounded-lg text-xs"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{error}</div>}
      <div className="flex gap-2 items-center">
        <select onChange={e => applyTemplate(e.target.value)} defaultValue="" className="px-2 py-2 bg-background border border-border rounded-lg text-xs flex-1 focus:outline-none">
          <option value="" disabled>Load template...</option>
          {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <button onClick={() => navigate("/email-templates")} className="p-2 border border-border rounded-lg text-muted-foreground hover:bg-muted" title="Manage templates"><FileText className="w-4 h-4" /></button>
      </div>
      <input value={to} onChange={e => setTo(e.target.value)} placeholder="To: recipient@email.com" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
      <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
      <RichTextEditor value={body} onChange={setBody} placeholder="Email body..." minHeight={140} className="border border-border rounded-lg overflow-hidden" aiContext={recipientContact} aiKind="email" />
      <AttachmentUploader attachments={attachments} onChange={setAttachments} />
      <button onClick={send} disabled={sending} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        {sending ? "Sending..." : "Send Email"}
      </button>
    </div>
  );
}