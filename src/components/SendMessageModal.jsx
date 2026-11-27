import { useState } from "react";
import { X, Mail, MessageCircle, Plus, Trash2, AlertCircle, Clock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import RichTextEditor from "./RichTextEditor";
import AttachmentUploader from "./email/AttachmentUploader";
import { markContactTasksReplied } from "@/lib/taskReplied";

const FOLLOWUP_PRESETS = { "1d": 1, "2d": 2, "3d": 3, "7d": 7 };

export default function SendMessageModal({ contact, onClose, onSent, initialSubject, initialBody, associatedContacts = [] }) {
  const [type, setType] = useState("email");
  const [subject, setSubject] = useState(initialSubject || "");
  const [body, setBody] = useState(initialBody || "");
  const [recipients, setRecipients] = useState(contact?.email ? [contact.email] : []);
  const [emailInput, setEmailInput] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [followUpPreset, setFollowUpPreset] = useState("");
  const [followUpDate, setFollowUpDate] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });

  const computeFollowUp = () => {
    if (followUpPreset === "custom") return followUpDate ? new Date(followUpDate) : null;
    if (!followUpPreset) return null;
    const days = FOLLOWUP_PRESETS[followUpPreset];
    if (!days) return null;
    const d = new Date(); d.setDate(d.getDate() + days); d.setHours(8, 0, 0, 0);
    return d;
  };

  const addRecipient = (email) => {
    const clean = email.trim().toLowerCase();
    if (clean && !recipients.includes(clean)) setRecipients([...recipients, clean]);
    setEmailInput("");
  };

  const removeRecipient = (email) => setRecipients(recipients.filter(r => r !== email));

  const associatedEmails = associatedContacts
    .map(c => c.email)
    .filter(e => e && !recipients.includes(e.toLowerCase()));

  const handleSend = async () => {
    if (!body.trim()) return;
    if (type === "email" && recipients.length === 0) return;
    setSending(true);
    setError("");
    try {
      if (type === "email") {
        const subj = subject || "Message from Sales";
        for (const r of recipients) {
          const res = await base44.functions.invoke("sendGmail", { to: r, subject: subj, html: body, attachments });
          if (res.data?.error) throw new Error(res.data.error);
        }
        // Track on the Activities master list + link to the contact
        try {
          await base44.entities.Activity.create({
            type: "email",
            subject: subj,
            description: body.replace(/<[^>]+>/g, "").slice(0, 200),
            status: "completed",
            contact_id: contact?.id,
            contact_name: contact?.name,
            owner: "me",
            delivery_status: "sent",
          });
        } catch (e) { console.error("Activity track error:", e); }
        onSent?.(subj);
        if (contact?.id) { try { await markContactTasksReplied(contact.id); } catch (e) { /* non-critical */ } }
        // Optional follow-up task — create a scheduled task for the chosen date/time
        const fu = computeFollowUp();
        if (fu) {
          try {
            await base44.entities.CalendarEvent.create({
              title: `Follow up: ${subj}`,
              type: "Task",
              date: fu.toISOString().split("T")[0],
              time: fu.toTimeString().slice(0, 5),
              duration_minutes: 5,
              description: `Follow up on email "${subj}" sent to ${recipients.join(", ")}.\n\n${body.replace(/<[^>]+>/g, "").slice(0, 300)}`,
              contact_id: contact?.id,
              contact_name: contact?.name,
              status: "scheduled",
              priority: "medium",
            });
          } catch (e) { console.error("Follow-up task error:", e); }
        }
      } else {
        await base44.entities.Activity.create({
          type: "whatsapp",
          subject: `Text Message to ${contact?.name || ""}`,
          description: body,
          status: "completed",
          contact_id: contact?.id,
          delivery_status: "sent",
        });
        onSent?.();
      }
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to send email. Make sure Gmail is connected in Settings.");
      if (type === "email") {
        try {
          await base44.entities.Activity.create({
            type: "email",
            subject: subject || "Message from Sales",
            description: body.replace(/<[^>]+>/g, "").slice(0, 200),
            status: "completed",
            contact_id: contact?.id,
            contact_name: contact?.name,
            owner: "me",
            delivery_status: "failed",
            error_message: String(err?.message || err).slice(0, 300),
          });
        } catch (e) { /* non-critical */ }
        onSent?.();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Send Message</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {error && <div className="flex items-start gap-2 p-2.5 bg-destructive/10 text-destructive rounded-lg text-xs"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{error}</div>}
          <div className="flex gap-2">
            <button
              onClick={() => setType("email")}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                type === "email"
                  ? "bg-primary text-white"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              Email
            </button>
            <button
              onClick={() => setType("sms")}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                type === "sms"
                  ? "bg-primary text-white"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Text Message
            </button>
          </div>

          <div>
            {type === "email" && (
              <div className="mb-3">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">To</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {recipients.map(r => (
                    <span key={r} className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-lg text-xs font-medium">
                      {r}
                      <button onClick={() => removeRecipient(r)} className="hover:text-destructive"><Trash2 className="w-2.5 h-2.5" /></button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={emailInput}
                    onChange={e => setEmailInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addRecipient(emailInput); } }}
                    placeholder="Add email address..."
                    className="flex-1 px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <button onClick={() => addRecipient(emailInput)} disabled={!emailInput.trim()} className="px-3 py-2 bg-muted border border-border rounded-xl text-xs font-medium hover:bg-muted/80 disabled:opacity-50"><Plus className="w-3.5 h-3.5" /></button>
                </div>
                {associatedEmails.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-[10px] text-muted-foreground self-center">From associated contacts:</span>
                    {associatedEmails.map(e => (
                      <button key={e} onClick={() => addRecipient(e)} className="px-2 py-0.5 bg-muted text-muted-foreground rounded text-[10px] hover:bg-primary/10 hover:text-primary transition-colors">{e}</button>
                    ))}
                  </div>
                )}
                <div className="mt-3">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Subject</label>
                  <input
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    placeholder="Message subject..."
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>
            )}

            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Message</label>
            <RichTextEditor value={body} onChange={setBody} placeholder="Type your message..." minHeight={120} className="rounded-xl overflow-hidden border border-border" aiContext={contact} aiKind={type === "email" ? "email" : "text message"} />
            {type === "email" && (
              <div className="mt-2"><AttachmentUploader attachments={attachments} onChange={setAttachments} /></div>
            )}
          </div>

          {type === "email" && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary" /> Follow up
              </label>
              <div className="flex gap-2 items-center flex-1">
                <select
                  value={followUpPreset}
                  onChange={e => { setFollowUpPreset(e.target.value); if (e.target.value !== "custom") setFollowUpDate(""); }}
                  className="px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">No follow-up</option>
                  <option value="1d">Tomorrow · 8 AM</option>
                  <option value="2d">In 2 days · 8 AM</option>
                  <option value="3d">In 3 days · 8 AM</option>
                  <option value="7d">Next week · 8 AM</option>
                  <option value="custom">Pick date &amp; time…</option>
                </select>
                {followUpPreset === "custom" && (
                  <input
                    type="datetime-local"
                    value={followUpDate}
                    onChange={e => setFollowUpDate(e.target.value)}
                    className="flex-1 px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted transition-colors">
            Cancel
          </button>
          <button
            onClick={handleSend}
            disabled={!body.trim() || sending || (type === "email" && recipients.length === 0)}
            className="flex-1 px-4 py-2 bg-primary text-white rounded-xl text-xs font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}