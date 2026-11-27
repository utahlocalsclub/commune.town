import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, Video, Calendar, Users, Clock } from "lucide-react";

export default function ScheduleMeetModal({ contact, onClose, onCreated }) {
  const [title, setTitle] = useState(contact ? `Meeting with ${contact.name}` : "Google Meet");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("10:00");
  const [duration, setDuration] = useState(30);
  const [attendees, setAttendees] = useState(contact?.email || "");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const submit = async () => {
    setSaving(true); setError(""); setResult(null);
    try {
      const start = new Date(`${date}T${time}:00`);
      const end = new Date(start.getTime() + duration * 60000);
      const res = await base44.functions.invoke("googleCalendar", {
        action: "create",
        summary: title,
        description: notes ? `${notes}${contact ? `\n\nContact: ${contact.name}` : ""}` : (contact ? `Contact: ${contact.name}` : ""),
        start: start.toISOString(),
        end: end.toISOString(),
        attendees: attendees.split(",").map(e => e.trim()).filter(Boolean),
        addMeet: true,
      });
      const event = res.data?.event;
      const meetLink = res.data?.meetLink;
      if (!event) throw new Error(res.data?.error || "Failed to create meeting");

      // Sync the invite to the client record (CalendarEvent entity)
      try {
        await base44.entities.CalendarEvent.create({
          title,
          type: "Meeting",
          date,
          time,
          duration_minutes: duration,
          description: notes,
          contact_id: contact?.id || undefined,
          contact_name: contact?.name || undefined,
          status: "scheduled",
          location: meetLink || "Google Meet",
          google_event_id: event.id,
        });
      } catch (e) { console.error("CalendarEvent sync failed", e); }

      setResult({ meetLink, eventId: event.id });
      if (onCreated) onCreated({ event, meetLink });
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not schedule meeting");
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border overflow-hidden" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2"><div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center"><Video className="w-4 h-4 text-primary" /></div><h2 className="font-semibold">Schedule Google Meet</h2></div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        {result ? (
          <div className="p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center mx-auto"><Video className="w-6 h-6 text-emerald-600" /></div>
            <p className="font-semibold">Meeting created & synced to {contact?.name || "your calendar"}</p>
            {result.meetLink && <a href={result.meetLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline break-all">{result.meetLink}</a>}
            <div className="flex gap-2 justify-center pt-2">
              <button onClick={onClose} className="px-4 py-2 border border-border rounded-lg text-sm hover:bg-muted">Done</button>
              {result.meetLink && <a href={result.meetLink} target="_blank" rel="noreferrer" className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium">Join Meet</a>}
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Title</label>
              <input value={title} onChange={e => setTitle(e.target.value)} className="w-full mt-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1"><Calendar className="w-3 h-3" /> Date</label>
                <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full mt-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1"><Clock className="w-3 h-3" /> Time</label>
                <input type="time" value={time} onChange={e => setTime(e.target.value)} className="w-full mt-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Duration (min)</label>
                <input type="number" min="5" value={duration} onChange={e => setDuration(parseInt(e.target.value) || 30)} className="w-full mt-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1"><Users className="w-3 h-3" /> Attendees</label>
                <input value={attendees} onChange={e => setAttendees(e.target.value)} placeholder="comma-separated emails" className="w-full mt-1 px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none" />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Notes</label>
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Agenda / context..." className="w-full mt-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none resize-none" />
            </div>
            {error && <p className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</p>}
            <button onClick={submit} disabled={saving || !title} className="w-full flex items-center justify-center gap-2 bg-primary text-white py-2.5 rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />} Create Meet & invite
            </button>
          </div>
        )}
      </div>
    </div>
  );
}