import { useState, useRef } from "react";
import { X, ListTodo, Loader2, Calendar } from "lucide-react";
import { base44 } from "@/api/base44Client";
import AIAssistBar from "@/components/ai/AIAssistBar";
import VoiceInput from "@/components/VoiceInput";
import LastNoteChip from "@/components/LastNoteChip";

const METHODS = [
  { value: "call", label: "Call" },
  { value: "text", label: "Text" },
  { value: "other", label: "Other" },
];

const DEFAULT_TITLES = { call: "Follow-Up Call", text: "Follow-Up Text", other: "Other Task" };

export default function TaskModal({ contact, onClose, onSave, initialTitle, initialMethod, opportunityId }) {
  const [title, setTitle] = useState(initialTitle || DEFAULT_TITLES[initialMethod || "call"] || "Follow-Up Call");
  const customTitleRef = useRef(!!initialTitle);
  const [datetime, setDatetime] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0); // 8:00 AM local (MDT for this workspace) — default task time
    const pad = (n) => String(n).padStart(2, "0");
    // Build the datetime-local string in LOCAL time (not UTC) so the input
    // shows 08:00 and the saved Google Task due aligns to 8 AM Mountain time.
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [note, setNote] = useState("");
  const [method, setMethod] = useState(initialMethod || "call");
  const [customMethod, setCustomMethod] = useState("");
  const [priority, setPriority] = useState("medium");
  const [syncToCalendar, setSyncToCalendar] = useState(true);
  const [saving, setSaving] = useState(false);

  const methodLabel = method === "other" ? (customMethod.trim() || "Other") : (METHODS.find(m => m.value === method)?.label || "Task");

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);

    const finalTitle = title.trim();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    let googleEventId = null;
    let calendarEventId = null;

    // Build contact details for task notes
    const contactLink = opportunityId
      ? `${window.location.origin}/add-lead?id=${contact.id}&opp=${opportunityId}`
      : `${window.location.origin}/add-lead?id=${contact.id}`;
    const addr = [contact.street, contact.city, contact.state, contact.zip].filter(Boolean).join(", ");
    const contactDetails = `Contact: ${contact.name}\nPhone: ${contact.phone || "N/A"}\nEmail: ${contact.email || "N/A"}${addr ? `\nAddress: ${addr}` : ""}\nLink: ${contactLink}\nCreated: ${new Date().toLocaleString()}`;
    const fullNotes = note ? `${contactDetails}\n\n${note}` : contactDetails;

    // Duration based on method: Call/Text = 5 min, Other = 20 min
    const taskDuration = method === "other" ? 20 : 5;

    if (datetime) {
      const startISO = new Date(datetime).toISOString();
      const endISO = new Date(new Date(datetime).getTime() + taskDuration * 60000).toISOString();
      const dateOnly = datetime.split("T")[0];
      const timeOnly = datetime.split("T")[1]?.substring(0, 5) || "";

      // Create ONE Google Task (not a calendar event)
      if (syncToCalendar) {
        try {
          const gcRes = await base44.functions.invoke("googleCalendar", {
            action: "create_task",
            title: `📋 ${finalTitle} - ${contact.name}`,
            notes: fullNotes,
            due: startISO,
          });
          googleEventId = gcRes.data?.event?.id || null;
        } catch (e) { console.error("Google Tasks sync failed:", e); }
      }

      // Create ONE TodoItem so the task shows as a Task (not a Meeting) across
      // Commune.town — the Today task panel, the calendar, and the pipeline board.
      try {
        const todo = await base44.entities.TodoItem.create({
          title: finalTitle,
          description: fullNotes,
          due_date: startISO,
          status: "pending",
          priority,
          contact_id: contact.id,
          contact_name: contact.name,
          opportunity_id: opportunityId || null,
          google_event_id: googleEventId,
        });
        calendarEventId = todo?.id || null;
      } catch (e) { console.error("Error creating task:", e); }
    }

    onSave?.({ calendarEventId, title: finalTitle, method: methodLabel, datetime: datetime || null, note, googleEventId });
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-sm w-full border border-border">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2"><ListTodo className="w-5 h-5" /> Task</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-muted-foreground">Create a task for <span className="font-medium text-foreground">{contact.name}</span> — a follow-up, call, or anything.</p>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Title *</label>
            <input value={title} onChange={e => { customTitleRef.current = true; setTitle(e.target.value); }} placeholder="e.g. Follow-up call" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Method</label>
            <div className="flex flex-wrap gap-1.5">
              {METHODS.map(m => (
                <button key={m.value} onClick={() => { setMethod(m.value); if (!customTitleRef.current) setTitle(DEFAULT_TITLES[m.value]); }} className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${method === m.value ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{m.label}</button>
              ))}
            </div>
            {method === "other" && (
              <input value={customMethod} onChange={e => setCustomMethod(e.target.value)} placeholder="What kind of task? (e.g. LinkedIn, drop-in...)" className="w-full mt-2 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Priority</label>
            <div className="flex gap-1.5">
              {["low", "medium", "high"].map(p => (
                <button key={p} onClick={() => setPriority(p)} className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize ${priority === p ? p === "high" ? "bg-red-600 text-white" : p === "medium" ? "bg-amber-500 text-white" : "bg-green-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{p}</button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Deadline (optional)</label>
            <input type="datetime-local" value={datetime} onChange={e => setDatetime(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Note (optional)</label>
            {contact && <div className="mb-1.5"><LastNoteChip contact={contact} onInsert={t => setNote(n => (n ? n + "\n" : "") + t)} /></div>}
            <div className="relative">
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                onDrop={e => { e.preventDefault(); const t = e.dataTransfer.getData("text/plain"); if (t) setNote(n => (n ? n + "\n" : "") + t); }}
                onDragOver={e => e.preventDefault()}
                rows={3}
                placeholder="What's the task about? Drag in a note, or dictate (auto-bulletized)…"
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none resize-none pr-8"
              />
              <VoiceInput smartFormat onTranscript={t => setNote(n => (n ? n + "\n" : "") + t)} className="absolute right-1.5 bottom-1.5 bg-card/80 rounded-lg p-1" title="Dictate notes — auto bulletized with emojis" />
            </div>
            <div className="mt-1.5"><AIAssistBar value={note} onApply={setNote} context={contact} format="plain" kind="task note" compact /></div>
          </div>

          {datetime && (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={syncToCalendar} onChange={e => setSyncToCalendar(e.target.checked)} className="w-4 h-4" />
              <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-primary" /> Add to Google Tasks</span>
            </label>
          )}
        </div>
        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={!title.trim() || saving} className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListTodo className="w-4 h-4" />} Save Task
          </button>
        </div>
      </div>
    </div>
  );
}