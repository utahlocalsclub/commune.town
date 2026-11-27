import { useState } from "react";
import { X, Copy, Check, Loader2, Phone, Mail } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function CallReminderModal({ contact, onClose, onSave }) {
  const [reminderDate, setReminderDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyPhone = () => {
    navigator.clipboard.writeText(contact.phone || "");
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(contact.email || "");
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  const handleSave = async () => {
    if (!reminderDate) return;
    setSaving(true);
    try {
      await base44.entities.Activity.create({
        type: "call",
        subject: `Call reminder for ${contact.name}`,
        due_date: reminderDate,
        contact_id: contact.id,
        contact_name: contact.name,
        status: "planned",
        description: notes.trim() || "Call reminder"
      });
      onSave?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl border border-border w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Call Reminder</h2>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="bg-muted/30 rounded-lg p-3 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase">Contact Info</p>
            {contact.phone && (
              <button onClick={handleCopyPhone} className="w-full flex items-center justify-between px-3 py-2 bg-card border border-border rounded-lg hover:bg-muted/50 transition-colors group">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium">{contact.phone}</span>
                </div>
                {copiedPhone ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />}
              </button>
            )}
            {contact.email && (
              <button onClick={handleCopyEmail} className="w-full flex items-center justify-between px-3 py-2 bg-card border border-border rounded-lg hover:bg-muted/50 transition-colors group">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium truncate">{contact.email}</span>
                </div>
                {copiedEmail ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />}
              </button>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Remind On Date</label>
            <input type="datetime-local" value={reminderDate} onChange={e => setReminderDate(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Call Notes</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Topics to discuss..." rows={2} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none resize-none" />
          </div>

          <div className="flex gap-2 pt-3 border-t border-border">
            <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Cancel</button>
            <button onClick={handleSave} disabled={!reminderDate || saving} className="flex-1 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Set Reminder
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}