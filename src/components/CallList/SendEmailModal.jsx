import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { invokeSendEmail } from "@/lib/aiBackend";
import { X, Loader2, Mail, Send } from "lucide-react";

export default function SendEmailModal({ contact, templates, onClose, onSent }) {
  const [mode, setMode] = useState(templates?.length ? "template" : "new");
  const [selectedId, setSelectedId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const replaceVars = (text) => (text || "")
    .replace(/{{name}}/g, contact.name || "")
    .replace(/{{company}}/g, contact.company || "")
    .replace(/{{sender}}/g, "Your Team");

  const handleSelectTemplate = (id) => {
    setSelectedId(id);
    const tpl = templates.find(t => t.id === id);
    if (tpl) {
      setSubject(replaceVars(tpl.subject));
      setBody(replaceVars(tpl.body));
    }
  };

  const handleSend = async () => {
    if (!contact.email) { setError("This contact has no email address."); return; }
    if (!subject.trim() || !body.trim()) { setError("Subject and body are required."); return; }
    setSending(true);
    setError("");
    try {
      await invokeSendEmail({ to: contact.email, subject, body });
      const tpl = templates.find(t => t.id === selectedId);
      onSent?.(tpl?.name || "Custom");
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to send email.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2"><Mail className="w-5 h-5" /> Send Email</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="text-sm text-muted-foreground">To: <span className="font-medium text-foreground">{contact.email || "No email"}</span></div>

          <div className="flex gap-1 bg-muted rounded-lg p-1">
            <button onClick={() => setMode("template")} className={`flex-1 py-1.5 rounded text-xs font-medium ${mode === "template" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Template</button>
            <button onClick={() => setMode("new")} className={`flex-1 py-1.5 rounded text-xs font-medium ${mode === "new" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>New Message</button>
          </div>

          {mode === "template" && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Choose Template</label>
              <select value={selectedId} onChange={e => handleSelectTemplate(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none">
                <option value="">Select a template...</option>
                {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Subject</label>
            <input value={subject} onChange={e => setSubject(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Body</label>
            <textarea value={body} onChange={e => setBody(e.target.value)} rows={6} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
          </div>

          {error && <p className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</p>}
        </div>

        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSend} disabled={sending} className="flex-1 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send
          </button>
        </div>
      </div>
    </div>
  );
}