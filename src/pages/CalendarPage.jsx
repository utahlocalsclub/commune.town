import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { ChevronLeft, ChevronRight, Plus, X, Calendar, CheckCircle2, AlertCircle, Phone, Mail, Clock, ListTodo, Users, MessageSquare, Building2, User, Video, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import ItemEditModal from "@/components/calendar/ItemEditModal";
import ActivityDetailModal from "@/components/ActivityDetailModal";
import ScheduleMeetModal from "@/components/meet/ScheduleMeetModal";
import WeekPlanner from "./WeekPlanner";
import { getItemStatus as getSharedItemStatus } from "@/lib/taskStats";

const EVENT_COLORS = {
  Meeting: "bg-[#7ae7bf] text-[#1d1d1d] border-[#33b679]",
  Demo: "bg-[#ff887c] text-[#1d1d1d] border-[#e67c73]",
  Task: "bg-[#c0ca33] text-[#1d1d1d] border-[#7cb342]",
  Call: "bg-[#c0ca33] text-[#1d1d1d] border-[#7cb342]",
  Sequence: "bg-[#dbadff] text-[#1d1d1d] border-[#8e44ad]",
  Reminder: "bg-[#fbd75b] text-[#1d1d1d] border-[#f09300]",
  Appointment: "bg-[#a4bdfc] text-[#1d1d1d] border-[#5484ed]",
};

const ACTIVITY_ICONS = {
  call: Phone, email: Mail, meeting: Users, task: ListTodo, whatsapp: MessageSquare, note: Calendar,
};

const TYPES = ["Meeting", "Task", "Sequence", "Demo", "Reminder", "Call", "Appointment"];
const FILTER_TYPES = ["Meeting", "Task", "Sequence"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// Format ISO to local YYYY-MM-DD — avoids UTC offset shifting the date
const formatLocalDate = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function EventModal({ event, onSave, onDelete, onClose }) {
  const today = formatLocalDate(new Date());
  const [form, setForm] = useState({ title: "", type: "Meeting", date: today, time: "09:00", duration_minutes: 60, description: "", location: "", status: "scheduled", isDemo: false, ...(event || {}) });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const handleTypeChange = (t) => {
    const defaultDur = t === "Meeting" ? 60 : t === "Task" ? 5 : 60;
    setForm(f => ({ ...f, type: t, duration_minutes: f.duration_minutes || defaultDur }));
  };
  const getGCColorId = (type) => {
    if (type === "Demo") return "4";       // Flamingo
    if (type === "Meeting") return "2";    // Sage
    if (type === "Task") return "10";      // Basil (closest to Avocado)
    if (type === "Sequence") return "3";   // Grape
    return "2";
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h3 className="font-syne font-bold text-lg">{event?.id ? "Edit Event" : "New Event"}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div><label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Title *</label><input value={form.title} onChange={e => set("title", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Type</label><select value={form.type} onChange={e => handleTypeChange(e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none">{TYPES.map(t => <option key={t} value={t}>{t}</option>)}</select></div>
            <div><label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Status</label><select value={form.status} onChange={e => set("status", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none">{["scheduled", "completed", "cancelled"].map(s => <option key={s} value={s}>{s}</option>)}</select></div>
            <div><label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Date</label><input type="date" value={form.date} onChange={e => set("date", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" /></div>
            <div><label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Time</label><input type="time" value={form.time || ""} onChange={e => set("time", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" /></div>
            <div><label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Duration (min)</label><input type="number" value={form.duration_minutes || 60} onChange={e => set("duration_minutes", +e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" /></div>
            <div><label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Location</label><input value={form.location || ""} onChange={e => set("location", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" /></div>
          </div>
          {(form.type === "Meeting") && (
            <label className="flex items-center gap-2 p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-900 cursor-pointer">
              <input type="checkbox" checked={form.isDemo || false} onChange={e => set("isDemo", e.target.checked)} className="w-4 h-4" />
              <span className="text-sm font-medium text-purple-700 dark:text-purple-400">This is a Demo meeting</span>
            </label>
          )}
          <div><label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Description</label><textarea value={form.description || ""} onChange={e => set("description", e.target.value)} rows={2} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none resize-none" /></div>
        </div>
        <div className="flex items-center justify-between p-6 border-t border-border">
          {event?.id ? <button onClick={() => onDelete(event.id)} className="text-sm text-destructive hover:underline">Delete</button> : <div />}
          <div className="flex gap-3">
            <button onClick={onClose} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted">Cancel</button>
            <button onClick={() => onSave(form)} disabled={!form.title?.trim()} className="px-5 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">{event?.id ? "Save" : "Create"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Normalize functions — use LOCAL date formatting, look up contact company
function normalizeCalendarEvent(ev, contactMap) {
  const contact = ev.contact_id ? contactMap.get(ev.contact_id) : null;
  return { id: `ce-${ev.id}`, title: ev.title, type: ev.type, date: ev.date, time: ev.time || "", status: ev.status, source: "calendar", description: ev.description, contact_id: ev.contact_id, contact_name: contact?.name || "", company_name: contact?.company || contact?.name || "", _raw: ev };
}

function normalizeActivity(act, contactMap) {
  const dateStr = formatLocalDate(act.due_date);
  const timeStr = act.due_date ? `${String(new Date(act.due_date).getHours()).padStart(2, "0")}:${String(new Date(act.due_date).getMinutes()).padStart(2, "0")}` : "";
  const contact = act.contact_id ? contactMap.get(act.contact_id) : null;
  const Ic = ACTIVITY_ICONS[act.type] || Calendar;
  return { id: `act-${act.id}`, title: act.subject || act.description || "Activity", type: act.type === "meeting" ? "Meeting" : act.type === "call" ? "Call" : "Task", date: dateStr, time: timeStr, status: act.status, source: "activity", description: act.description, contact_id: act.contact_id, contact_name: act.contact_name || contact?.name || "", company_name: contact?.company || contact?.name || act.contact_name || "", _icon: Ic, _raw: act };
}

function normalizeTodoItem(todo, contactMap) {
  const dateStr = formatLocalDate(todo.due_date);
  const timeStr = todo.due_date ? `${String(new Date(todo.due_date).getHours()).padStart(2, "0")}:${String(new Date(todo.due_date).getMinutes()).padStart(2, "0")}` : "";
  const contact = todo.contact_id ? contactMap.get(todo.contact_id) : null;
  return { id: `todo-${todo.id}`, title: todo.title, type: "Task", date: dateStr, time: timeStr, status: todo.status === "completed" ? "completed" : "scheduled", source: "todo", description: todo.description, contact_id: todo.contact_id, contact_name: todo.contact_name || contact?.name || "", company_name: contact?.company || contact?.name || todo.contact_name || "", _raw: todo };
}

function normalizeContactFollowup(c) {
  if (!c.followup_date) return null;
  const dateStr = formatLocalDate(c.followup_date);
  const timeStr = `${String(new Date(c.followup_date).getHours()).padStart(2, "0")}:${String(new Date(c.followup_date).getMinutes()).padStart(2, "0")}`;
  return { id: `fu-${c.id}`, title: `Follow-up: ${c.name}`, type: "Call", date: dateStr, time: timeStr, status: "scheduled", source: "followup", description: c.followup_notes || "", contact_id: c.id, contact_name: c.name, company_name: c.company || c.name, _raw: c };
}

function normalizeOpportunityFollowup(opp, contactMap) {
  if (!opp.followup_date) return null;
  const dateStr = formatLocalDate(opp.followup_date);
  const contact = opp.contact_id ? contactMap.get(opp.contact_id) : null;
  return { id: `opp-${opp.id}`, title: `Follow-up: ${opp.name}`, type: "Call", date: dateStr, status: "scheduled", source: "opportunity", description: opp.followup_notes || opp.next_step || "", contact_id: opp.contact_id, contact_name: contact?.name || opp.contact_name || "", company_name: contact?.company || opp.contact_name || contact?.name || opp.name || "", _raw: opp };
}

export default function CalendarPage() {
  const ws = useWorkspaceEntities();
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [activities, setActivities] = useState([]);
  const [todos, setTodos] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  // Deep-link: /calendar?date=YYYY-MM-DD opens directly on that date's month
  // (Naomi navigates here after creating an event so the user sees it at once).
  const [currentDate, setCurrentDate] = useState(() => {
    try {
      const d = new URLSearchParams(window.location.search).get("date");
      if (d) { const dt = new Date(d + "T00:00:00"); if (!isNaN(dt)) return dt; }
    } catch {}
    return new Date();
  });
  const [modal, setModal] = useState(null);
  const [editItem, setEditItem] = useState(null);
  const [filterTypes, setFilterTypes] = useState([]);
  const [dayView, setDayView] = useState(null);
  const [newMenu, setNewMenu] = useState(false);
  const [meetOpen, setMeetOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [calendarView, setCalendarView] = useState("calendar");

  const load = async () => {
    setLoading(true);
    try {
      const [evs, acts, allTodos, allContacts, allOpps] = await Promise.all([
        ws.list("CalendarEvent", "date", 2000),
        ws.filter("Activity", {}),
        ws.list("TodoItem", "-updated_date", 2000),
        ws.list("Contact", "-updated_date", 10000),
        ws.list("Opportunity", "-updated_date", 500)
      ]);
      setEvents(evs || []);
      setActivities(acts || []);
      setTodos(allTodos || []);
      setContacts(allContacts || []);
      setOpportunities(allOpps || []);
      setLoadError(false);
    } catch (e) { console.error(e); setLoadError(true); }
    setLoading(false);
  };
  useEffect(() => { load(); }, [ws.isTeamMode]);

  // Auto-import: events created directly in the Google Calendar app appear on
  // the site without clicking anything. Throttled to once every 10 minutes so
  // revisiting the page doesn't spam the sync.
  useEffect(() => {
    let cancelled = false;
    try {
      const last = Number(localStorage.getItem("cal_last_auto_sync") || 0);
      if (Date.now() - last < 10 * 60 * 1000) return;
      localStorage.setItem("cal_last_auto_sync", String(Date.now()));
      base44.functions.invoke("syncGoogleCalendar", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
        .then(() => { if (!cancelled) load(); })
        .catch(() => {});
    } catch {}
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.isTeamMode]);

  const contactMap = new Map(contacts.map(c => [c.id, c]));
  // Find the best opportunity for a contact (non-lost, most recently updated)
  const findOppForContact = (contactId) => {
    if (!contactId) return null;
    const oppsForContact = opportunities.filter(o => o.contact_id === contactId && o.status !== "lost" && !/lost/i.test(o.pipeline_stage || ""));
    if (oppsForContact.length === 0) return null;
    return oppsForContact.sort((a, b) => new Date(b.updated_date || 0) - new Date(a.updated_date || 0))[0];
  };
  const navToContact = (ev) => {
    const contactId = ev.contact_id;
    if (!contactId) return;
    const oppId = ev._raw?.opportunity_id || findOppForContact(contactId)?.id;
    navigate(oppId ? `/add-lead?id=${contactId}&opp=${oppId}` : `/add-lead?id=${contactId}`);
  };

  // Cross-source deduplication. The same upcoming task often exists as several
  // records — a CalendarEvent, an Activity, a TodoItem, a contact followup_date,
  // and an opportunity followup_date — which inflated overdue to 386. Keep one
  // per contact+date, preferring the most specific source.
  const keyFor = (contactId, date) => `${contactId || ""}_${date || ""}`;
  const seenKeys = new Set();
  events.forEach(e => seenKeys.add(keyFor(e.contact_id, e.date)));

  const dedupedActivities = activities.filter(a => {
    const dateStr = formatLocalDate(a.due_date);
    const k = keyFor(a.contact_id, dateStr);
    if (seenKeys.has(k)) return false;
    seenKeys.add(k);
    return true;
  });

  const dedupedTodos = todos.filter(t => {
    const dateStr = formatLocalDate(t.due_date);
    const k = keyFor(t.contact_id, dateStr);
    if (seenKeys.has(k)) return false;
    seenKeys.add(k);
    return true;
  });

  const dedupedContactFollowups = contacts
    .map(normalizeContactFollowup).filter(Boolean)
    .filter(f => { const k = keyFor(f.contact_id, f.date); if (seenKeys.has(k)) return false; seenKeys.add(k); return true; });

  const dedupedOppFollowups = opportunities
    .map(o => normalizeOpportunityFollowup(o, contactMap)).filter(Boolean)
    .filter(f => { const k = keyFor(f.contact_id, f.date); if (seenKeys.has(k)) return false; seenKeys.add(k); return true; });

  const allItems = [
    ...events.map(ev => normalizeCalendarEvent(ev, contactMap)),
    ...dedupedActivities.map(act => normalizeActivity(act, contactMap)),
    ...dedupedTodos.map(t => normalizeTodoItem(t, contactMap)),
    ...dedupedContactFollowups,
    ...dedupedOppFollowups,
  ];

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const today = formatLocalDate(new Date());

  const itemsForDate = (dateStr) => allItems.filter(e => e.date === dateStr && (filterTypes.length === 0 || filterTypes.includes(e.type)));

  const getItemStatus = (item) => {
    // Delegate to the shared utility so Calendar, Activities, and Dashboard
    // all report identical counts. Map the Calendar's item shape to the
    // shared utility's expected shape.
    const sharedItem = {
      status: item.status,
      date: item.date,
      _entity: item.source === "followup" ? "Contact" : item.source === "opportunity" ? "Opportunity" : "CalendarEvent",
      contact_id: item.contact_id,
    };
    return getSharedItemStatus(sharedItem, today, contacts);
  };

  const STATUS_STYLES = {
    completed: "bg-green-100 text-green-700 border-green-300",
    overdue: "bg-red-100 text-red-700 border-red-300",
    upcoming: "bg-blue-50 text-blue-700 border-blue-200",
    cancelled: "bg-gray-100 text-gray-500 border-gray-200 line-through",
    nodate: "bg-gray-100 text-gray-400 border-gray-200",
  };

  const completedCount = allItems.filter(i => getItemStatus(i) === "completed").length;
  const overdueCount = allItems.filter(i => getItemStatus(i) === "overdue").length;
  const upcomingCount = allItems.filter(i => getItemStatus(i) === "upcoming").length;

  const getGCColorId = (type, isDemo) => {
    if (isDemo || type === "Demo") return "4";  // Flamingo
    if (type === "Meeting") return "2";         // Sage
    if (type === "Task") return "10";           // Basil (closest to Avocado)
    if (type === "Sequence") return "3";        // Grape
    return "2";
  };

  const onSave = async (form) => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const actualType = form.isDemo ? "Demo" : form.type;
    const startISO = form.time ? new Date(`${form.date}T${form.time}`).toISOString() : new Date(`${form.date}T09:00`).toISOString();
    const endISO = new Date(new Date(startISO).getTime() + (form.duration_minutes || 60) * 60000).toISOString();
    const colorId = getGCColorId(form.type, form.isDemo);
    const title = form.isDemo ? `[DEMO] ${form.title}` : form.title;

    if (form.id) {
      const existing = events.find(e => e.id === form.id);
      const u = await ws.update("CalendarEvent", form.id, { ...form, type: actualType, title });
      try {
        if (existing?.google_event_id) {
          await base44.functions.invoke("googleCalendar", { action: "update", eventId: existing.google_event_id, summary: title, description: form.description, start: startISO, end: endISO, location: form.location, timeZone, colorId });
        } else {
          const gcRes = await base44.functions.invoke("googleCalendar", { action: "create", summary: title, description: form.description, start: startISO, end: endISO, location: form.location, timeZone, colorId });
          if (gcRes.data?.event?.id) { await ws.update("CalendarEvent", form.id, { google_event_id: gcRes.data.event.id }); u.google_event_id = gcRes.data.event.id; }
        }
      } catch (e) { console.error("GC sync failed:", e); }
      setEvents(ev => ev.map(x => x.id === form.id ? u : x));
    } else {
      let googleEventId = null;
      try {
        const gcRes = await base44.functions.invoke("googleCalendar", { action: "create", summary: title, description: form.description, start: startISO, end: endISO, location: form.location, timeZone, colorId });
        googleEventId = gcRes.data?.event?.id;
      } catch (e) { console.error("GC sync failed:", e); }
      const c = await ws.create("CalendarEvent", { ...form, type: actualType, title, google_event_id: googleEventId });
      setEvents(ev => [...ev, c]);
    }
    setModal(null);
  };

  const onDelete = async (id) => {
    const existing = events.find(e => e.id === id);
    if (existing?.google_event_id) {
      try { await base44.functions.invoke("googleCalendar", { action: "delete", eventId: existing.google_event_id }); }
      catch (e) { console.error("GC delete failed:", e); }
    }
    await ws.delete("CalendarEvent", id);
    setEvents(ev => ev.filter(x => x.id !== id));
    setModal(null);
  };

  const openEditItem = (item) => setEditItem(item);

  const markActivityDone = async (item) => {
    if (item.source === "activity") {
      const actId = item.id.replace("act-", "");
      await ws.update("Activity", actId, { status: "completed" });
      setActivities(prev => prev.map(a => a.id === actId ? { ...a, status: "completed" } : a));
    } else if (item.source === "todo") {
      const todoId = item.id.replace("todo-", "");
      await ws.update("TodoItem", todoId, { status: "completed" });
      setTodos(prev => prev.map(t => t.id === todoId ? { ...t, status: "completed" } : t));
    } else if (item.source === "followup") {
      const contactId = item.id.replace("fu-", "");
      await ws.update("Contact", contactId, { last_activity: new Date().toISOString() });
      setContacts(prev => prev.map(c => c.id === contactId ? { ...c, last_activity: new Date().toISOString() } : c));
    } else if (item.source === "opportunity") {
      const oppId = item.id.replace("opp-", "");
      await ws.update("Opportunity", oppId, { followup_date: null });
      setOpportunities(prev => prev.map(o => o.id === oppId ? { ...o, followup_date: null } : o));
    } else if (item.source === "calendar") {
      const evId = item.id.replace("ce-", "");
      await ws.update("CalendarEvent", evId, { status: "completed" });
      setEvents(prev => prev.map(e => e.id === evId ? { ...e, status: "completed" } : e));
    }
  };

  const syncFromGoogle = async () => {
    setSyncing(true);
    try {
      const res = await base44.functions.invoke("syncGoogleCalendar", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      if (res.data?.error) console.error("Sync error:", res.data.error);
    } catch (e) { console.error("Sync failed:", e); }
    setSyncing(false);
    await load();
  };

  const prevMonth = () => setCurrentDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const nextMonth = () => setCurrentDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  const goToday = () => setCurrentDate(new Date());
  const toggleType = (t) => setFilterTypes(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);

  const upcomingItems = allItems
    .filter(e => e.date && e.date >= today && getItemStatus(e) === "upcoming" && (filterTypes.length === 0 || filterTypes.includes(e.type)))
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
    .slice(0, 20);

  const overdueItems = allItems
    .filter(e => getItemStatus(e) === "overdue" && (filterTypes.length === 0 || filterTypes.includes(e.type)))
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
    .slice(0, 20);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex gap-1 p-1 bg-muted rounded-xl w-fit">
        <button onClick={() => setCalendarView("calendar")} className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${calendarView === "calendar" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Calendar</button>
        <button onClick={() => setCalendarView("time-management")} className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${calendarView === "time-management" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Time Management</button>
      </div>
      {calendarView === "calendar" ? (
      <>
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-syne font-bold">Calendar</h1><p className="text-muted-foreground mt-1">All activities, meetings, calls & follow-ups</p></div>
        <div className="flex items-center gap-2">
          <button onClick={() => setModal({ date: today, type: "Meeting", duration_minutes: 60 })} className="flex items-center gap-2 bg-[#7ae7bf] text-[#1d1d1d] border border-[#33b679] px-5 py-2.5 rounded-xl font-medium hover:opacity-90 shadow-lg shadow-[#7ae7bf]/20"><Users className="w-4 h-4" /> New Meeting</button>
          <button onClick={() => setModal({ date: today, type: "Task", duration_minutes: 5 })} className="flex items-center gap-2 bg-[#c0ca33] text-[#1d1d1d] border border-[#7cb342] px-5 py-2.5 rounded-xl font-medium hover:opacity-90 shadow-lg shadow-[#c0ca33]/20"><ListTodo className="w-4 h-4" /> New Task</button>
          <button onClick={() => setMeetOpen(true)} className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-medium hover:bg-primary/90 shadow-lg shadow-primary/20"><Video className="w-4 h-4" /> Schedule Meet</button>
          <button onClick={syncFromGoogle} disabled={syncing} title="Pull changes made in Google Calendar back to the website" className="flex items-center gap-2 bg-card border border-border text-foreground px-4 py-2.5 rounded-xl font-medium hover:bg-muted disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} /> {syncing ? "Syncing…" : "Sync from Google"}
          </button>
        </div>
      </div>

      {loadError && !loading && (
        <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-2xl px-4 py-3">
          <p className="text-sm text-red-700 dark:text-red-300">Some calendar data couldn't load just now — your events and tasks are safe. Try again in a moment.</p>
          <button onClick={() => load()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 shrink-0">
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Completed", val: completedCount, color: "text-green-600", icon: CheckCircle2 },
          { label: "Overdue", val: overdueCount, color: "text-red-600", icon: AlertCircle },
          { label: "Upcoming", val: upcomingCount, color: "text-blue-600", icon: Clock },
          { label: "Total", val: allItems.length, color: "text-foreground", icon: Calendar },
        ].map(({ label, val, color, icon: Icon }) => (
          <div key={label} className="bg-card rounded-2xl p-5 border border-border shadow-sm">
            <div className="flex items-center justify-between"><p className={`text-2xl font-syne font-bold ${color}`}>{loading ? "—" : val}</p><Icon className={`w-5 h-5 ${color}`} /></div>
            <p className="text-sm text-muted-foreground mt-1">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h2 className="font-syne font-bold text-lg">{MONTHS[month]} {year}</h2>
            <div className="flex items-center gap-2">
              <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-muted"><ChevronLeft className="w-4 h-4" /></button>
              <button onClick={goToday} className="px-3 py-1.5 text-xs rounded-lg border border-border hover:bg-muted font-medium">Today</button>
              <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-muted"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="grid grid-cols-7 border-b border-border">{DAYS.map(d => <div key={d} className="text-center text-xs font-semibold text-muted-foreground py-2">{d}</div>)}</div>
          <div className="grid grid-cols-7">
            {Array.from({ length: firstDay }).map((_, i) => <div key={`empty-${i}`} className="min-h-[80px] border-b border-r border-border bg-muted/10" />)}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const dayItems = itemsForDate(dateStr);
              const isToday = dateStr === today;
              return (
                <div key={day} onClick={() => setDayView(dateStr)} className="min-h-[80px] border-b border-r border-border p-1.5 cursor-pointer hover:bg-accent/30 transition-colors">
                  <span className={`text-xs font-medium w-6 h-6 flex items-center justify-center rounded-full ${isToday ? "bg-primary text-white" : "text-foreground"}`}>{day}</span>
                  <div className="mt-0.5 space-y-0.5">
                    {dayItems.slice(0, 3).map(ev => {
                      const st = getItemStatus(ev);
                      return (
                        <div key={ev.id} onClick={e => { e.stopPropagation(); openEditItem(ev); }} className={`text-xs px-1 py-0.5 rounded truncate border ${EVENT_COLORS[ev.type] || STATUS_STYLES[st]} ${st === "completed" ? "opacity-60" : st === "cancelled" ? "line-through opacity-50" : ""}`}>
                          {st === "completed" && <CheckCircle2 className="w-2.5 h-2.5 inline mr-0.5" />}
                          {st === "overdue" && <AlertCircle className="w-2.5 h-2.5 inline mr-0.5" />}
                          {ev.time && <span className="font-semibold mr-0.5">{ev.time}</span>}
                          {ev.company_name || ev.contact_name || ev.title}
                        </div>
                      );
                    })}
                    {dayItems.length > 3 && <div className="text-xs text-muted-foreground pl-1">+{dayItems.length - 3} more</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-card rounded-2xl border border-border p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-sm">Filters</h3>
              {filterTypes.length > 0 && <button onClick={() => setFilterTypes([])} className="text-xs text-primary hover:underline">Clear</button>}
            </div>
            <div className="space-y-2">
              {FILTER_TYPES.map(t => (
                <label key={t} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={filterTypes.includes(t)} onChange={() => toggleType(t)} className="rounded" />
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${EVENT_COLORS[t]}`}>{t}</span>
                </label>
              ))}
            </div>
          </div>

          {overdueItems.length > 0 && (
            <div className="bg-card rounded-2xl border border-border p-4 shadow-sm">
              <h3 className="font-semibold text-sm mb-3 flex items-center gap-1.5 text-red-600"><AlertCircle className="w-4 h-4" /> Overdue ({overdueCount})</h3>
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {overdueItems.map(ev => (
                  <div key={ev.id} className="p-2 rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/20 cursor-pointer hover:bg-red-100 dark:hover:bg-red-950/30" onClick={() => openEditItem(ev)}>
                    {ev._raw?.created_date && <p className="text-[9px] text-muted-foreground/60 leading-none mb-0.5">{new Date(ev._raw.created_date).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>}
                    <div className="flex items-start justify-between gap-1">
                      {ev.contact_id ? <button onClick={(e) => { e.stopPropagation(); navToContact(ev); }} className="text-xs font-medium truncate flex-1 text-left text-primary hover:underline">{ev.company_name || ev.contact_name || ev.title}</button> : <p className="text-xs font-medium truncate flex-1">{ev.company_name || ev.contact_name || ev.title}</p>}
                      <button onClick={(e) => { e.stopPropagation(); markActivityDone(ev); }} className="p-0.5 text-green-600 hover:bg-green-100 rounded flex-shrink-0" title="Mark done"><CheckCircle2 className="w-3.5 h-3.5" /></button>
                    </div>
                    <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">Due: {ev.date ? new Date(ev.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—"}{ev.time ? ` ${ev.time}` : ""} · <span className="capitalize">{ev.source}</span></p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-card rounded-2xl border border-border p-4 shadow-sm">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-1.5 text-blue-600"><Clock className="w-4 h-4" /> Upcoming ({upcomingCount})</h3>
            {upcomingItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">No upcoming items</p>
            ) : (
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {upcomingItems.map(ev => {
                   const st = getItemStatus(ev);
                   return (
                     <div key={ev.id} className="p-2 rounded-lg border border-border bg-muted/30 cursor-pointer hover:bg-muted/50" onClick={() => openEditItem(ev)}>
                       {ev._raw?.created_date && <p className="text-[9px] text-muted-foreground/60 leading-none mb-0.5">{new Date(ev._raw.created_date).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>}
                       <div className="flex items-start justify-between gap-1">
                         {ev.contact_id ? <button onClick={(e) => { e.stopPropagation(); navToContact(ev); }} className="text-xs font-medium truncate flex-1 text-left text-primary hover:underline">{ev.company_name || ev.contact_name || ev.title}</button> : <p className="text-xs font-medium truncate flex-1">{ev.company_name || ev.contact_name || ev.title}</p>}
                         {st === "completed" && <CheckCircle2 className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />}
                       </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`text-xs px-1.5 py-0.5 rounded-full border ${STATUS_STYLES[st]}`}>{ev.type}</span>
                        <span className="text-xs text-muted-foreground">{ev.date ? new Date(ev.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—"}{ev.time ? ` ${ev.time}` : ""}</span>
                        <span className="text-xs text-muted-foreground capitalize">· {ev.source}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {dayView && (() => {
        const dayItems = itemsForDate(dayView);
        return (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setDayView(null)}>
            <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between p-5 border-b border-border">
                <div>
                  <h2 className="font-syne font-bold text-lg">{new Date(dayView + "T00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</h2>
                  <p className="text-xs text-muted-foreground">{dayItems.length} item{dayItems.length !== 1 ? "s" : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <button onClick={() => setNewMenu(v => !v)} className="flex items-center gap-1 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90"><Plus className="w-3.5 h-3.5" /> New</button>
                    {newMenu && (<>
                      <div className="fixed inset-0 z-40" onClick={() => setNewMenu(false)} />
                      <div className="absolute right-0 top-9 z-50 bg-card border border-border rounded-lg shadow-xl py-1 w-44">
                        <button onClick={() => { setModal({ date: dayView, type: "Meeting", duration_minutes: 60 }); setDayView(null); setNewMenu(false); }} className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"><Users className="w-3.5 h-3.5" /> Event / Meeting</button>
                        <button onClick={() => { setModal({ date: dayView, type: "Task", duration_minutes: 5 }); setDayView(null); setNewMenu(false); }} className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"><ListTodo className="w-3.5 h-3.5" /> Task</button>
                        <button onClick={() => { setModal({ date: dayView, type: "Appointment", duration_minutes: 60 }); setDayView(null); setNewMenu(false); }} className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"><Calendar className="w-3.5 h-3.5" /> Appointment</button>
                      </div>
                    </>)}
                  </div>
                  <button onClick={() => setDayView(null)} className="p-1.5 text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {dayItems.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No items scheduled for this day</p>
                ) : dayItems.map(ev => {
                  const st = getItemStatus(ev);
                  const contact = contacts.find(c => c.id === ev.contact_id);
                  return (
                    <div key={ev.id} className="p-3 rounded-lg border border-border bg-muted/20 hover:bg-muted/40 cursor-pointer" onClick={() => { setDayView(null); openEditItem(ev); }}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            {ev.time && <span className="text-xs font-semibold text-primary">{ev.time}</span>}
                            <span className={`text-xs px-1.5 py-0.5 rounded-full border ${EVENT_COLORS[ev.type] || STATUS_STYLES[st]}`}>{ev.type}</span>
                          </div>
                          <p className="text-sm font-medium mt-1 truncate">{ev.company_name || ev.contact_name || ev.title}</p>
                          {contact && (
                            <button onClick={(e) => { e.stopPropagation(); setDayView(null); navToContact(ev); }} className="text-xs text-primary hover:underline mt-1 flex items-center gap-1">
                              {contact.is_company ? <Building2 className="w-3 h-3" /> : <User className="w-3 h-3" />}
                              {contact.name} →
                            </button>
                          )}
                        </div>
                        {st === "completed" && <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />}
                        {st === "overdue" && <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
      {modal !== null && <EventModal event={modal?.id ? modal : (modal?.date ? { date: modal.date } : null)} onSave={onSave} onDelete={onDelete} onClose={() => setModal(null)} />}
      {meetOpen && <ScheduleMeetModal onClose={() => setMeetOpen(false)} onCreated={() => { setMeetOpen(false); load(); }} />}
      {editItem && editItem._raw && (() => {
        const entity = editItem._raw;
        let activity;
        if (editItem.source === "calendar") activity = { ...entity, _type: "meeting", _entity: "CalendarEvent" };
        else if (editItem.source === "activity") activity = { ...entity, _type: entity.type === "email" ? "email" : entity.type === "call" ? "call" : "task", _entity: "Activity" };
        else if (editItem.source === "todo") activity = { ...entity, _type: "task", _entity: "TodoItem" };
        else if (editItem.source === "followup") activity = { ...entity, _type: "followup", _entity: "Contact" };
        else if (editItem.source === "opportunity") activity = { ...entity, _type: "followup", _entity: "Contact", id: editItem.contact_id };
        else return null;
        return <ActivityDetailModal activity={activity} contactId={editItem.contact_id} contactName={editItem.contact_name} onClose={() => setEditItem(null)} onUpdated={() => { setEditItem(null); load(); }} />;
      })()}
      </>
      ) : (
        <WeekPlanner embedded />
      )}
    </div>
  );
}