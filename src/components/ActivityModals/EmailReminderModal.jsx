import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function EmailReminderModal({ contact, templates, onClose, onSave }) {
  const [subject, setSubject] = useState("");
  const [reminderDate, setReminderDate] = useState("");
  const [useTemplate, setUseTemplate] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!subject.trim() || !reminderDate) return;
    setSaving(true);
    try {
      await base44.entities.Activity.create({
        type: "email",
        subject: subject.trim(),
        due_date: reminderDate,
        contact_id: contact.id,
        contact_name: contact.name,
        status: "planned",
        description: useTemplate ? `Template: ${useTemplate}` : "Email reminder"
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
          <h2 className="font-syne font-bold text-lg">Email Reminder</h2>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Email Subject</label>
            <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g., Follow-up email" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Remind On Date</label>
            <input type="datetime-local" value={reminderDate} onChange={e => setReminderDate(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none" />
          </div>

          {templates && templates.length > 0 && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Use Template (Optional)</label>
              <select value={useTemplate} onChange={e => setUseTemplate(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none">
                <option value="">None</option>
                {templates.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
              </select>
            </div>
          )}

          <div className="flex gap-2 pt-3 border-t border-border">
            <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Cancel</button>
            <button onClick={handleSave} disabled={!subject.trim() || !reminderDate || saving} className="flex-1 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Set Reminder
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}