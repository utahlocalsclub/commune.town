import { useState } from "react";
import { X, Send, Loader2, AlertCircle, Mail, MessageCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import RichTextEditor from "@/components/RichTextEditor";
import AttachmentUploader from "@/components/email/AttachmentUploader";
import { socialDraftCall, socialReviewState } from "@/lib/socialDraftReview";

// Edit + send a single draft held in the Today review queue.
export default function ReviewSendModal({ item, onClose, onDone }) {
  const [subject, setSubject] = useState(item.subject || "");
  const [body, setBody] = useState(item.body || "");
  const [attachments, setAttachments] = useState(item.attachments || []);
  const [hashtags, setHashtags] = useState(item.hashtags || "");
  const [mediaText, setMediaText] = useState(item.media_text || "");
  const [mediaAlt, setMediaAlt] = useState(item.media_alt || "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState("");
  const isEmail = item.channel !== "text" && item.channel !== "social" && item.channel !== "ad";
  const isSocial = item.channel === "social";
  const baseReview = socialReviewState({ ...item, body, hashtags, media_text: mediaText, media_alt: mediaAlt });
  const dirty = isSocial && (body !== (item.body || "") || hashtags !== (item.hashtags || "") || mediaText !== (item.media_text || "") || mediaAlt !== (item.media_alt || ""));
  const review = baseReview && dirty ? { ...baseReview, approved: false } : baseReview;

  const socialPayload = () => ({ id: item.id, subject: subject.trim(), body, hashtags, media_text: mediaText, media_alt: mediaAlt });

  const beginConfirm = async () => {
    setSending(true);
    setError("");
    try {
      const data = await socialDraftCall("issue_confirm", socialPayload());
      if (data.needed === false) { setNonce(""); return; }
      setNonce(data.nonce || "");
    } catch (err) {
      setError(err?.message || "Could not start the confirm step.");
    } finally { setSending(false); }
  };

  const confirmApproval = async () => {
    setSending(true);
    setError("");
    try {
      await socialDraftCall("approve", { ...socialPayload(), confirm_nonce: nonce });
      setNonce("");
      onDone?.("approved");
    } catch (err) {
      setError(err?.message || "Approval was not saved.");
    } finally { setSending(false); }
  };

  const send = async () => {
    if (isEmail && !subject.trim()) { setError("Subject is required"); return; }
    if (!body.trim()) { setError("Message body is required"); return; }
    setSending(true);
    setError("");
    try {
      if (isSocial) {
        const data = await socialDraftCall("send", socialPayload());
        if (data.needs_human_review || data.error) throw new Error(data.error || "This medical draft needs a human confirm first.");
      } else if (isEmail) {
        const res = await base44.functions.invoke("sendGmail", { to: item.to, subject: subject.trim(), html: body, attachments });
        if (res.data?.error) throw new Error(res.data.error);
      }
      // Log the outgoing communication as a completed Activity (so Sent / Activities reflect it).
      try {
        await base44.entities.Activity.create({
          type: isEmail ? "email" : "whatsapp",
          subject: subject || item.subject || (isEmail ? "Email sent" : "Message sent"),
          description: body.replace(/<[^>]+>/g, "").slice(0, 200),
          status: "completed",
          contact_id: item.contact_id || null,
          contact_name: item.contact_name || item.to || "",
          owner: "me",
          delivery_status: "sent",
        });
      } catch (e) { /* non-critical */ }
      // Bump the contact's counter + last activity.
      if (item.contact_id) {
        try {
          const c = await base44.entities.Contact.get(item.contact_id);
          if (c) {
            const log = [...(c.activity_log || []), { type: isEmail ? "email" : "text", timestamp: new Date().toISOString(), note: `Reviewed & sent: ${subject || item.subject || ""}` }];
            await base44.entities.Contact.update(item.contact_id, { activity_log: log, last_activity: new Date().toISOString(), emails_count: (c.emails_count || 0) + (isEmail ? 1 : 0) });
          }
        } catch (e) { /* non-critical */ }
      }
      if (!isSocial) {
        await base44.entities.PendingMessage.update(item.id, { status: "sent", subject: subject.trim(), body, attachments, sent_date: new Date().toISOString() });
      }
      // Teach the AI how the user actually writes: whenever an AI-drafted
      // email was edited before sending, feed the diff back so the next
      // draft sounds even more like them.
      if (item.source === "ai_task" && (body !== item.body || subject.trim() !== (item.subject || ""))) {
        base44.functions.invoke("autonomyEngine", {
          action: "learn_from_email_edit",
          original_subject: item.subject || "",
          original_body: item.body || "",
          final_subject: subject.trim(),
          final_body: body,
          contact_name: item.contact_name || "",
          task_title: item.task_title || ""
        }).catch(() => {});
      }
      onDone?.("sent");
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to send. Make sure Gmail is connected.");
      if (!isSocial) {
        try { await base44.entities.PendingMessage.update(item.id, { status: "failed", error_message: String(err?.message || err).slice(0, 300) }); } catch (e) {}
      }
    } finally {
      setSending(false);
    }
  };

  const skip = async () => {
    await base44.entities.PendingMessage.update(item.id, { status: "skipped" }).catch(() => {});
    onDone?.("skipped");
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg flex items-center gap-2">
            {isEmail ? <Mail className="w-5 h-5 text-primary" /> : <MessageCircle className="w-5 h-5 text-green-600" />}
            Review &amp; Send
          </h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-3 overflow-y-auto flex-1">
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {item.automation_name && <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full">⚡ {item.automation_name}</span>}
            <span className="px-2 py-0.5 bg-muted text-muted-foreground rounded-full">To: {item.to || item.contact_name || "—"}</span>
            {item.contact_name && <span className="px-2 py-0.5 bg-muted text-muted-foreground rounded-full">{item.contact_name}</span>}
          </div>
          {error && <div className="flex items-start gap-2 p-2.5 bg-destructive/10 text-destructive rounded-lg text-xs"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{error}</div>}
          {isEmail && (
            <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          )}
          {isSocial && review?.medical && (
            <div className="text-xs rounded-lg bg-red-50 text-red-800 p-2.5 space-y-1">
              <p className="font-semibold">Medical - needs human review</p>
              {review.reasons.length > 0 && <p>{review.reasons.join("; ")}</p>}
              <p>An assistant, automation, or score cannot approve this. Confirm it here, then post.</p>
            </div>
          )}
          {isSocial && review && !review.medical && (
            <p className="text-[11px] font-semibold text-emerald-700">Auto — no medical review</p>
          )}
          {isEmail ? (
            <RichTextEditor value={body} onChange={setBody} placeholder="Email body..." minHeight={160} className="border border-border rounded-lg overflow-hidden" aiContext={{ name: item.contact_name, email: item.to }} aiKind="email" />
          ) : (
            <textarea value={body} onChange={e => { setBody(e.target.value); setNonce(""); }} rows={5} placeholder="Message..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
          )}
          {isSocial && (
            <>
              <input value={hashtags} onChange={e => { setHashtags(e.target.value); setNonce(""); }} placeholder="Hashtags" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm" />
              <input value={mediaAlt} onChange={e => { setMediaAlt(e.target.value); setNonce(""); }} placeholder="Image alt text" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm" />
              <textarea value={mediaText} onChange={e => { setMediaText(e.target.value); setNonce(""); }} rows={2} placeholder="Text in the image or video" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm resize-none" />
            </>
          )}
          {isEmail && <AttachmentUploader attachments={attachments} onChange={setAttachments} />}
        </div>
        <div className="flex gap-3 p-5 border-t border-border bg-muted/30">
          <button onClick={skip} disabled={sending} className="px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Skip</button>
          {isSocial && review?.medical && !review.approved && !nonce && (
            <button onClick={beginConfirm} disabled={sending} className="flex-1 px-4 py-2.5 rounded-xl bg-red-700 text-white text-sm font-medium disabled:opacity-50">Approve</button>
          )}
          {isSocial && review?.medical && nonce && (
            <button onClick={confirmApproval} disabled={sending} className="flex-1 px-4 py-2.5 rounded-xl bg-red-700 text-white text-sm font-medium disabled:opacity-50">Confirm approval</button>
          )}
          {(!isSocial || !review?.medical || review.approved) && (
            <button onClick={send} disabled={sending} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {isSocial ? "Post" : "Send"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}