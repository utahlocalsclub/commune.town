import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { X, Calendar, AlertCircle, Loader2, Clock } from "lucide-react";
import { logAction } from "@/lib/auditLog";
import AIAssistBar from "@/components/ai/AIAssistBar";
import VoiceInput from "@/components/VoiceInput";
import LastNoteChip from "@/components/LastNoteChip";
import MileageTracker from "@/components/calendar/MileageTracker";

const buildMeetingTexts = (location, company) => {
  const l = (location || "").toLowerCase();
  const prefix = l.includes("virtual") || l.includes("zoom") || l.includes("meet") || l.includes("online") || l.includes("video") ? "Virtual Meeting"
    : l.includes("phone") || l.includes("call") ? "Phone Call Meeting"
    : "Meeting";
  return { title: `${prefix} with ${company}`, description: `${prefix} with ${company}` };
};

export default function MeetingBookingModal({ lead, onClose, onSave, opportunityId, initialValues }) {
  const company = lead.company || lead.name;
  const initialTexts = buildMeetingTexts(lead.city || "", company);
  const [form, setForm] = useState({
    title: initialValues?.title ?? initialTexts.title,
    date: initialValues?.date ?? new Date().toISOString().split('T')[0],
    time: initialValues?.time ?? "08:00",
    duration: initialValues?.duration ?? 60,
    location: initialValues?.location ?? lead.city ?? "",
    description: initialValues?.description ?? initialTexts.description,
    isDemo: initialValues?.isDemo ?? false,
    priority: initialValues?.priority ?? "medium",
    traveled: true,
    miles: null,
  });
  const customTitleRef = useRef(false);
  const customDescRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  // Recompute title/description from location unless the user customized them.
  useEffect(() => {
    const t = buildMeetingTexts(form.location, company);
    setForm(f => ({
      ...f,
      title: customTitleRef.current ? f.title : t.title,
      description: customDescRef.current ? f.description : t.description,
    }));
  }, [form.location]);

  const fetchEvents = async () => {
    try {
      const res = await base44.functions.invoke("googleCalendar", {
        action: "list",
        timeMin: new Date().toISOString(),
        timeMax: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      });
      setEvents(res.data?.events || []);
    } catch (err) {
      setEvents([]);
    } finally {
      setLoadingEvents(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const handleSave = async () => {
    if (!form.title.trim() || !form.date || !form.time) {
      setError("Please fill in all required fields");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const startISO = new Date(`${form.date}T${form.time}`).toISOString();
      const endISO = new Date(new Date(`${form.date}T${form.time}`).getTime() + form.duration * 60000).toISOString();

      // Build contact details for calendar notes
      const contactLink = opportunityId
        ? `${window.location.origin}/add-lead?id=${lead.id}&opp=${opportunityId}`
        : `${window.location.origin}/add-lead?id=${lead.id}`;
      const addr = [lead.street, lead.city, lead.state, lead.zip].filter(Boolean).join(", ");
      const notesLink = `${window.location.origin}/add-lead?id=${lead.id}#notes`;
      const contactDetails = `Contact: ${lead.name}\nPhone: ${lead.phone || "N/A"}\nEmail: ${lead.email || "N/A"}${addr ? `\nAddress: ${addr}` : ""}\nNotes: ${notesLink}\nLink: ${contactLink}\nCreated: ${new Date().toLocaleString()}`;
      const fullDescription = `${contactDetails}\n\n${form.description}`;

      // Sync to Google Calendar — Sage color (colorId 2), Demo type if toggled
      let googleEventId = null;
      const meetingTitle = form.isDemo ? `[DEMO] ${form.title}` : form.title;
      try {
        const gcRes = await base44.functions.invoke("googleCalendar", {
          action: "create",
          summary: meetingTitle,
          description: fullDescription,
          start: startISO,
          end: endISO,
          timeZone,
          location: form.location,
          attendees: lead.email ? [lead.email] : [],
          colorId: "2", // Sage
        });
        googleEventId = gcRes.data?.event?.id || null;
      } catch (calErr) {
        console.error("Google Calendar sync failed:", calErr);
      }

      const event = await base44.entities.CalendarEvent.create({
        title: meetingTitle,
        date: form.date,
        time: form.time,
        duration_minutes: form.duration,
        location: form.location,
        description: fullDescription,
        contact_id: lead.id,
        opportunity_id: opportunityId || null,
        type: form.isDemo ? "Demo" : "Meeting",
        status: "scheduled",
        priority: form.priority,
        google_event_id: googleEventId,
        traveled: form.traveled,
        ...(form.traveled && form.miles != null ? { miles: form.miles } : {}),
      });

      logAction("meeting_booked", "Contact", lead.id, lead.name, `Booked meeting: ${form.title} on ${form.date} at ${form.time}`);
      onSave(event);
    } catch (err) {
      setError(err?.message || "Failed to book meeting");
    } finally {
      setLoading(false);
    }
  };

  const busyTimes = events.filter(e => {
    const evDate = (e.start?.dateTime || e.start?.date || "").split("T")[0];
    return evDate === form.date;
  });

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border bg-gradient-to-r from-blue-50 to-blue-50/50 dark:from-blue-950/20 dark:to-blue-950/10">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2">📅 Book Meeting</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Google Calendar status */}
          <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-900">
            <Calendar className="w-4 h-4 text-green-600" />
            <div>
              <p className="text-sm font-medium text-green-700 dark:text-green-400">Google Calendar synced</p>
              <p className="text-xs text-muted-foreground">Meetings are added to your calendar automatically</p>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Contact</label>
            <div className="px-3 py-2 bg-muted/50 rounded-lg text-sm font-medium">{lead.name}</div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Meeting Title</label>
            <input value={form.title} onChange={e => { customTitleRef.current = true; setForm(f => ({ ...f, title: e.target.value })); }} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Date</label>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Time</label>
              <input type="time" value={form.time} onChange={e => setForm(f => ({ ...f, time: e.target.value }))} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Duration (min)</label>
              <input type="number" min="15" step="15" value={form.duration} onChange={e => setForm(f => ({ ...f, duration: parseInt(e.target.value) }))} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Location</label>
              <input value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} placeholder="Virtual or location" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
          </div>

          <MileageTracker
            traveled={form.traveled}
            onTraveledChange={v => setForm(f => ({ ...f, traveled: v }))}
            location={form.location}
            onMiles={m => setForm(f => ({ ...f, miles: m }))}
          />

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Priority</label>
            <div className="flex gap-1.5">
              {["low", "medium", "high"].map(p => (
                <button key={p} type="button" onClick={() => setForm(f => ({ ...f, priority: p }))} className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize ${form.priority === p ? p === "high" ? "bg-red-600 text-white" : p === "medium" ? "bg-amber-500 text-white" : "bg-green-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{p}</button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Notes</label>
            {lead && <div className="mb-1.5"><LastNoteChip contact={lead} onInsert={t => { customDescRef.current = true; setForm(f => ({ ...f, description: (f.description ? f.description + "\n" : "") + t })); }} /></div>}
            <div className="relative">
              <textarea
                value={form.description}
                onChange={e => { customDescRef.current = true; setForm(f => ({ ...f, description: e.target.value })); }}
                onDrop={e => { e.preventDefault(); const t = e.dataTransfer.getData("text/plain"); if (t) { customDescRef.current = true; setForm(f => ({ ...f, description: (f.description ? f.description + "\n" : "") + t })); } }}
                onDragOver={e => e.preventDefault()}
                rows={3}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none resize-none pr-8"
              />
              <VoiceInput smartFormat onTranscript={t => setForm(f => ({ ...f, description: (f.description || "") + (f.description && !f.description.endsWith("\n") ? "\n" : "") + t }))} className="absolute right-1.5 bottom-1.5 bg-card/80 rounded-lg p-1" title="Dictate notes — auto bulletized with emojis" />
            </div>
            <div className="mt-1.5"><AIAssistBar value={form.description} onApply={(t) => setForm(f => ({ ...f, description: t }))} context={lead} format="plain" kind="meeting notes" compact /></div>
          </div>

          <label className="flex items-center gap-2 p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-900 cursor-pointer">
            <input type="checkbox" checked={form.isDemo} onChange={e => setForm(f => ({ ...f, isDemo: e.target.checked }))} className="w-4 h-4" />
            <span className="text-sm font-medium text-purple-700 dark:text-purple-400">This is a Demo meeting</span>
          </label>

          {/* Busy times on selected date */}
          {loadingEvents ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking your calendar...</div>
          ) : busyTimes.length > 0 && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-900">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1 mb-2"><Clock className="w-3.5 h-3.5" /> Busy on {form.date}</p>
              <div className="space-y-1">
                {busyTimes.map((e, i) => (
                  <p key={i} className="text-xs text-amber-700 dark:text-amber-400">
                    {new Date(e.start.dateTime || e.start.date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                    {" – "}
                    {new Date(e.end.dateTime || e.end.date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                    {e.summary ? ` · ${e.summary}` : ""}
                  </p>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              {error}
            </div>
          )}
        </div>

        <div className="flex gap-3 p-6 border-t border-border bg-muted/30">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-colors">Cancel</button>
          <button onClick={handleSave} disabled={loading} className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
            Book Meeting
          </button>
        </div>
      </div>
    </div>
  );
}