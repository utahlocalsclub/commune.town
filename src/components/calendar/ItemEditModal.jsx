import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { X, Loader2, AlertCircle, Trash2, ExternalLink } from "lucide-react";

const formatLocalDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const formatLocalTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const EVENT_TYPES = ["Appointment", "Call", "Meeting", "Task", "Reminder", "Demo"];
const ACTIVITY_TYPES = ["call", "email", "meeting", "whatsapp", "note", "task"];
const TODO_STATUSES = ["pending", "in_progress", "completed"];
const EVENT_STATUSES = ["scheduled", "completed", "cancelled"];
const ACTIVITY_STATUSES = ["planned", "completed", "overdue", "cancelled"];

export default function ItemEditModal({ item, entity, contacts, onSaved, onClose }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => {
    if (item.source === "calendar") {
      return {
        title: entity.title || "",
        type: entity.type || "Meeting",
        date: entity.date || "",
        time: entity.time || "",
        duration_minutes: entity.duration_minutes || 60,
        status: entity.status || "scheduled",
        location: entity.location || "",
        description: entity.description || "",
        priority: entity.priority || "medium",
      };
    }
    if (item.source === "activity") {
      return {
        subject: entity.subject || "",
        type: entity.type || "call",
        date: formatLocalDate(entity.due_date),
        time: formatLocalTime(entity.due_date),
        status: entity.status || "planned",
        description: entity.description || "",
      };
    }
    if (item.source === "todo") {
      return {
        title: entity.title || "",
        date: formatLocalDate(entity.due_date),
        time: formatLocalTime(entity.due_date),
        status: entity.status || "pending",
        priority: entity.priority || "medium",
        description: entity.description || "",
      };
    }
    if (item.source === "followup") {
      return {
        date: formatLocalDate(entity.followup_date),
        time: formatLocalTime(entity.followup_date),
        notes: entity.followup_notes || "",
      };
    }
    return {};
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const buildISO = (date, time) => {
    if (!date) return null;
    const t = time || "09:00";
    return new Date(`${date}T${t}`).toISOString();
  };

  const handleSave = async () => {
    setLoading(true);
    setError("");
    try {
      if (item.source === "calendar") {
        const updates = {
          title: form.title,
          type: form.type,
          date: form.date,
          time: form.time,
          duration_minutes: Number(form.duration_minutes) || 60,
          status: form.status,
          location: form.location,
          description: form.description,
          priority: form.priority,
        };
        await base44.entities.CalendarEvent.update(entity.id, updates);

        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        const startISO = buildISO(form.date, form.time);
        const endISO = new Date(new Date(startISO).getTime() + (Number(form.duration_minutes) || 60) * 60000).toISOString();

        try {
          if (entity.google_event_id) {
            await base44.functions.invoke("googleCalendar", {
              action: "update", eventId: entity.google_event_id,
              summary: form.title, description: form.description,
              start: startISO, end: endISO, location: form.location, timeZone,
            });
          } else {
            const gcRes = await base44.functions.invoke("googleCalendar", {
              action: "create", summary: form.title, description: form.description,
              start: startISO, end: endISO, location: form.location, timeZone,
            });
            if (gcRes.data?.event?.id) {
              await base44.entities.CalendarEvent.update(entity.id, { google_event_id: gcRes.data.event.id });
            }
          }
        } catch (gcErr) { console.error("Google Calendar sync failed:", gcErr); }
      } else if (item.source === "activity") {
        const dueDate = buildISO(form.date, form.time);
        const updates = {
          subject: form.subject,
          type: form.type,
          due_date: dueDate,
          status: form.status,
          description: form.description,
        };

        // Sync meeting activities to Google Calendar
        if (form.type === "meeting" && dueDate) {
          const endISO = new Date(new Date(dueDate).getTime() + (Number(entity.duration_minutes) || 30) * 60000).toISOString();
          const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
          try {
            if (entity.google_event_id) {
              await base44.functions.invoke("googleCalendar", {
                action: "update", eventId: entity.google_event_id,
                summary: form.subject, description: form.description || "",
                start: dueDate, end: endISO, timeZone,
              });
            } else {
              const gcRes = await base44.functions.invoke("googleCalendar", {
                action: "create", summary: form.subject, description: form.description || "",
                start: dueDate, end: endISO, timeZone,
              });
              if (gcRes.data?.event?.id) { updates.google_event_id = gcRes.data.event.id; }
            }
          } catch (gcErr) { console.error("Google Calendar sync failed:", gcErr); }
        }

        await base44.entities.Activity.update(entity.id, updates);
      } else if (item.source === "todo") {
        const dueDate = buildISO(form.date, form.time);
        const updates = {
          title: form.title,
          due_date: dueDate,
          status: form.status,
          priority: form.priority,
          description: form.description,
        };

        // Sync tasks with a due date to Google Calendar
        if (dueDate) {
          const endISO = new Date(new Date(dueDate).getTime() + 30 * 60000).toISOString();
          const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
          try {
            if (entity.google_event_id) {
              await base44.functions.invoke("googleCalendar", {
                action: "update", eventId: entity.google_event_id,
                summary: `📋 ${form.title}`, description: form.description || "",
                start: dueDate, end: endISO, timeZone,
              });
            } else {
              const gcRes = await base44.functions.invoke("googleCalendar", {
                action: "create", summary: `📋 ${form.title}`, description: form.description || "",
                start: dueDate, end: endISO, timeZone,
              });
              if (gcRes.data?.event?.id) { updates.google_event_id = gcRes.data.event.id; }
            }
          } catch (gcErr) { console.error("Google Calendar sync failed:", gcErr); }
        }

        await base44.entities.TodoItem.update(entity.id, updates);
      } else if (item.source === "followup") {
        const dueDate = buildISO(form.date, form.time);
        await base44.entities.Contact.update(entity.id, {
          followup_date: dueDate,
          followup_notes: form.notes,
        });

        // Sync follow-up to Google Calendar
        if (dueDate) {
          const endISO = new Date(new Date(dueDate).getTime() + 15 * 60000).toISOString();
          const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
          const summary = `Follow-up: ${contact?.name || entity.name}`;
          try {
            // Check for existing CalendarEvent with google_event_id for this contact
            const existingEvents = await base44.entities.CalendarEvent.filter({ contact_id: entity.id, type: "Task" });
            const withGoogle = (existingEvents || []).find(e => e.google_event_id);
            if (withGoogle?.google_event_id) {
              await base44.functions.invoke("googleCalendar", {
                action: "update", eventId: withGoogle.google_event_id,
                summary, description: form.notes || "",
                start: dueDate, end: endISO, timeZone,
              });
            } else {
              const gcRes = await base44.functions.invoke("googleCalendar", {
                action: "create", summary, description: form.notes || "",
                start: dueDate, end: endISO, timeZone,
              });
              if (gcRes.data?.event?.id) {
                // Store on a CalendarEvent for future updates
                await base44.entities.CalendarEvent.create({
                  title: summary, type: "Task", date: form.date, time: form.time || "",
                  duration_minutes: 15, description: form.notes || "",
                  contact_id: entity.id, status: "scheduled",
                  google_event_id: gcRes.data.event.id,
                });
              }
            }
          } catch (gcErr) { console.error("Google Calendar sync failed:", gcErr); }
        }
      }
      onSaved();
    } catch (err) {
      setError(err?.message || "Failed to save");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete this item?")) return;
    setLoading(true);
    setError("");
    try {
      if (item.source === "calendar") {
        if (entity.google_event_id) {
          try { await base44.functions.invoke("googleCalendar", { action: "delete", eventId: entity.google_event_id }); }
          catch (e) { console.error("Google Calendar delete failed:", e); }
        }
        await base44.entities.CalendarEvent.delete(entity.id);
      } else if (item.source === "activity") {
        if (entity.google_event_id) {
          try { await base44.functions.invoke("googleCalendar", { action: "delete", eventId: entity.google_event_id }); }
          catch (e) { console.error("Google Calendar delete failed:", e); }
        }
        await base44.entities.Activity.delete(entity.id);
      } else if (item.source === "todo") {
        if (entity.google_event_id) {
          try { await base44.functions.invoke("googleCalendar", { action: "delete", eventId: entity.google_event_id }); }
          catch (e) { console.error("Google Calendar delete failed:", e); }
        }
        await base44.entities.TodoItem.delete(entity.id);
      } else if (item.source === "followup") {
        await base44.entities.Contact.update(entity.id, { followup_date: null, followup_notes: null });
      }
      onSaved();
    } catch (err) {
      setError(err?.message || "Failed to delete");
    } finally {
      setLoading(false);
    }
  };

  const contact = item.contact_id ? contacts.find(c => c.id === item.contact_id) : null;
  const displayName = contact?.company || contact?.name || item.contact_name || item.company_name || "";

  const inputCls = "w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";
  const labelCls = "text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1";

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="min-w-0">
            <h3 className="font-syne font-bold text-lg truncate">{displayName || "Edit Item"}</h3>
            <p className="text-xs text-muted-foreground capitalize">{item.source} · {item.type}</p>
            {contact && (
              <div className="flex items-center gap-2 mt-1">
                <button onClick={() => navigate(`/add-lead?id=${contact.id}`)} className="text-xs text-primary hover:underline flex items-center gap-0.5">
                  <ExternalLink className="w-3 h-3" /> Main Contact Card
                </button>
                {entity.opportunity_id && (
                  <button onClick={() => navigate(`/add-lead?id=${contact.id}&opp=${entity.opportunity_id}`)} className="text-xs text-indigo-600 hover:underline flex items-center gap-0.5">
                    <ExternalLink className="w-3 h-3" /> Opportunity Card
                  </button>
                )}
              </div>
            )}
          </div>
          <button onClick={onClose} className="flex-shrink-0"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {item.source === "calendar" && (
            <>
              <div><label className={labelCls}>Title</label><input value={form.title} onChange={e => set("title", e.target.value)} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Type</label><select value={form.type} onChange={e => set("type", e.target.value)} className={inputCls}>{EVENT_TYPES.map(t => <option key={t}>{t}</option>)}</select></div>
                <div><label className={labelCls}>Status</label><select value={form.status} onChange={e => set("status", e.target.value)} className={inputCls}>{EVENT_STATUSES.map(s => <option key={s}>{s}</option>)}</select></div>
                <div><label className={labelCls}>Date</label><input type="date" value={form.date} onChange={e => set("date", e.target.value)} className={inputCls} /></div>
                <div><label className={labelCls}>Time</label><input type="time" value={form.time} onChange={e => set("time", e.target.value)} className={inputCls} /></div>
                <div><label className={labelCls}>Duration (min)</label><input type="number" value={form.duration_minutes} onChange={e => set("duration_minutes", e.target.value)} className={inputCls} /></div>
                <div><label className={labelCls}>Location</label><input value={form.location} onChange={e => set("location", e.target.value)} className={inputCls} /></div>
                <div><label className={labelCls}>Priority</label><select value={form.priority} onChange={e => set("priority", e.target.value)} className={inputCls}>{["low", "medium", "high"].map(p => <option key={p} value={p}>{p}</option>)}</select></div>
              </div>
              <div><label className={labelCls}>Description</label><textarea value={form.description} onChange={e => set("description", e.target.value)} rows={2} className={inputCls + " resize-none"} /></div>
            </>
          )}

          {item.source === "activity" && (
            <>
              <div><label className={labelCls}>Subject</label><input value={form.subject} onChange={e => set("subject", e.target.value)} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Type</label><select value={form.type} onChange={e => set("type", e.target.value)} className={inputCls}>{ACTIVITY_TYPES.map(t => <option key={t} value={t} className="capitalize">{t}</option>)}</select></div>
                <div><label className={labelCls}>Status</label><select value={form.status} onChange={e => set("status", e.target.value)} className={inputCls}>{ACTIVITY_STATUSES.map(s => <option key={s}>{s}</option>)}</select></div>
                <div><label className={labelCls}>Date</label><input type="date" value={form.date} onChange={e => set("date", e.target.value)} className={inputCls} /></div>
                <div><label className={labelCls}>Time</label><input type="time" value={form.time} onChange={e => set("time", e.target.value)} className={inputCls} /></div>
              </div>
              <div><label className={labelCls}>Description</label><textarea value={form.description} onChange={e => set("description", e.target.value)} rows={2} className={inputCls + " resize-none"} /></div>
            </>
          )}

          {item.source === "todo" && (
            <>
              <div><label className={labelCls}>Title</label><input value={form.title} onChange={e => set("title", e.target.value)} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Status</label><select value={form.status} onChange={e => set("status", e.target.value)} className={inputCls}>{TODO_STATUSES.map(s => <option key={s}>{s}</option>)}</select></div>
                <div><label className={labelCls}>Priority</label><select value={form.priority} onChange={e => set("priority", e.target.value)} className={inputCls}>{["low", "medium", "high"].map(p => <option key={p}>{p}</option>)}</select></div>
                <div><label className={labelCls}>Date</label><input type="date" value={form.date} onChange={e => set("date", e.target.value)} className={inputCls} /></div>
                <div><label className={labelCls}>Time</label><input type="time" value={form.time} onChange={e => set("time", e.target.value)} className={inputCls} /></div>
              </div>
              <div><label className={labelCls}>Description</label><textarea value={form.description} onChange={e => set("description", e.target.value)} rows={2} className={inputCls + " resize-none"} /></div>
            </>
          )}

          {item.source === "followup" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Date</label><input type="date" value={form.date} onChange={e => set("date", e.target.value)} className={inputCls} /></div>
                <div><label className={labelCls}>Time</label><input type="time" value={form.time} onChange={e => set("time", e.target.value)} className={inputCls} /></div>
              </div>
              <div><label className={labelCls}>Notes</label><textarea value={form.notes} onChange={e => set("notes", e.target.value)} rows={3} className={inputCls + " resize-none"} /></div>
            </>
          )}

          {error && <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg"><AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{error}</div>}
        </div>

        <div className="flex items-center justify-between p-5 border-t border-border">
          <div className="flex gap-2">
            <button onClick={handleDelete} disabled={loading} className="text-sm text-destructive hover:underline flex items-center gap-1 disabled:opacity-50"><Trash2 className="w-4 h-4" /> Delete</button>
            {item.contact_id && <button onClick={() => navigate(`/add-lead?id=${item.contact_id}`)} className="text-sm text-primary hover:underline flex items-center gap-1"><ExternalLink className="w-4 h-4" /> Contact</button>}
          </div>
          <div className="flex gap-3">
            <button onClick={onClose} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted">Cancel</button>
            <button onClick={handleSave} disabled={loading} className="px-5 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />} Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}