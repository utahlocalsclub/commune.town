import { useState } from "react";
import { X, Clock3, Loader2, Calendar } from "lucide-react";
import { base44 } from "@/api/base44Client";

const METHODS = [
  { value: "call", label: "Call" },
  { value: "text", label: "Text" },
  { value: "other", label: "Other" },
];

export default function CallLaterModal({ contact, onClose, onSave, initialMethod }) {
  const [datetime, setDatetime] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState(initialMethod || "call");
  const [customMethod, setCustomMethod] = useState("");
  const [syncToCalendar, setSyncToCalendar] = useState(true);
  const [saving, setSaving] = useState(false);

  const methodLabel = method === "other" ? (customMethod.trim() || "Other") : (METHODS.find(m => m.value === method)?.label || "Follow-up");

  const handleSave = async () => {
    if (!datetime) return;
    setSaving(true);

    const startISO = new Date(datetime).toISOString();
    const endISO = new Date(new Date(datetime).getTime() + 15 * 60000).toISOString();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const dateOnly = datetime.split("T")[0];
    const timeOnly = datetime.split("T")[1]?.substring(0, 5) || "";
    const finalMethod = method === "other" ? (customMethod.trim() || "other") : method;

    // Sync to Google Calendar first so we can store the event ID
    let googleEventId = null;
    if (syncToCalendar) {
      try {
        const gcRes = await base44.functions.invoke("googleCalendar", {
          action: "create",
          summary: `📋 Task: ${methodLabel} - ${contact.name}`,
          description: note || "",
          start: startISO, end: endISO, timeZone,
        });
        googleEventId = gcRes.data?.event?.id || null;
      } catch (e) { console.error("Google Calendar sync failed:", e); }
    }

    // Create CalendarEvent entity — store google_event_id
    let calendarEventId = null;
    try {
      const calEvent = await base44.entities.CalendarEvent.create({
        title: `Task: ${methodLabel} - ${contact.name}`,
        type: "Task",
        date: dateOnly,
        time: timeOnly,
        duration_minutes: 15,
        description: note || `Follow-up (${methodLabel})`,
        contact_id: contact.id,
        status: "scheduled",
        location: "",
        google_event_id: googleEventId,
      });
      calendarEventId = calEvent?.id || null;
    } catch (e) { console.error("Error creating calendar event:", e); }

    // Create Activity record as a task — store google_event_id
    let activityId = null;
    try {
      const activity = await base44.entities.Activity.create({
        type: "task",
        subject: `Follow-Up (${methodLabel}): ${contact.name}`,
        description: note || "",
        status: "planned",
        due_date: startISO,
        contact_id: contact.id,
        contact_name: contact.name,
        outcome: "",
        google_event_id: googleEventId,
      });
      activityId = activity?.id || null;
    } catch (e) { console.error("Error creating activity:", e); }

    onSave?.(datetime, note, finalMethod, { calendarEventId, activityId });
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-sm w-full border border-border">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2"><Clock3 className="w-5 h-5" /> Follow-Up</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-muted-foreground">Schedule a follow-up with <span className="font-medium text-foreground">{contact.name}</span> — a call, text, or anything else.</p>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Follow-Up Method</label>
            <div className="flex flex-wrap gap-1.5">
              {METHODS.map(m => (
                <button key={m.value} onClick={() => setMethod(m.value)} className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${method === m.value ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{m.label}</button>
              ))}
            </div>
            {method === "other" && (
              <input value={customMethod} onChange={e => setCustomMethod(e.target.value)} placeholder="What kind of follow-up? (e.g. LinkedIn, drop-in...)" className="w-full mt-2 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            )}
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Follow-Up Date & Time *</label>
            <input type="datetime-local" value={datetime} onChange={e => setDatetime(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Note (optional)</label>
            <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="What's the follow-up about?" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none resize-none" />
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={syncToCalendar} onChange={e => setSyncToCalendar(e.target.checked)} className="w-4 h-4" />
            <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-primary" /> Add to Google Calendar</span>
          </label>
        </div>
        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={!datetime || saving} className="flex-1 px-4 py-2 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock3 className="w-4 h-4" />} Schedule
          </button>
        </div>
      </div>
    </div>
  );
}