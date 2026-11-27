import { useState } from "react";
import { X, Loader2, Calendar } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function TodoModal({ contactId, contactName, opportunityId, onClose, onSave }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState("medium");
  const [syncToCalendar, setSyncToCalendar] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      let googleEventId = null;
      if (dueDate && syncToCalendar) {
        try {
          const start = new Date(dueDate).toISOString();
          const end = new Date(new Date(dueDate).getTime() + 30 * 60000).toISOString();
          const gcRes = await base44.functions.invoke("googleCalendar", {
            action: "create",
            summary: `To-Do: ${title.trim()}`,
            description: description.trim(),
            start, end,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
          });
          googleEventId = gcRes.data?.event?.id || null;
        } catch (e) { console.error("Google Calendar sync failed:", e); }
      }
      const created = await base44.entities.TodoItem.create({
        title: title.trim(),
        description: description.trim(),
        due_date: dueDate || null,
        priority,
        contact_id: contactId,
        contact_name: contactName,
        opportunity_id: opportunityId || null,
        status: "pending",
        google_event_id: googleEventId,
      });
      onSave?.(created);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl border border-border w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-syne font-bold text-lg">Create To-Do</h2>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Task Title</label>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g., Follow up call" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Description</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Additional notes..." rows={2} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none resize-none" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Due Date</label>
              <input type="datetime-local" value={dueDate} onChange={e => setDueDate(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Priority</label>
              <select value={priority} onChange={e => setPriority(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={syncToCalendar} onChange={e => setSyncToCalendar(e.target.checked)} className="w-4 h-4" />
            <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-primary" /> Add to Google Calendar</span>
          </label>

          <div className="flex gap-2 pt-3 border-t border-border">
            <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Cancel</button>
            <button onClick={handleSave} disabled={!title.trim() || saving} className="flex-1 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}