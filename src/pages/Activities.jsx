import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Phone, Mail, Users, MessageSquare, FileText, CheckCircle, Clock, AlertCircle, Plus, X, ExternalLink, RotateCcw, Trash2, CheckSquare, Square, Sparkles, Shield, Loader2, CircleCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TodoPanel from "../components/Activities/TodoPanel";
import ActivitiesCalendar from "../components/Activities/ActivitiesCalendar";
import CalendarPage from "./CalendarPage";
import EmailRulesModal from "@/components/Activities/EmailRulesModal";
import { openHubTab } from "@/lib/hubControl";
import SendMessageModal from "@/components/SendMessageModal";
import Today from "./Today";
import MyDayView from "@/components/Activities/MyDayView";
import { computeTaskStats, getItemStatus, formatLocalDate as fmtLocal } from "@/lib/taskStats";

const TYPE_ICONS = { call: Phone, email: Mail, meeting: Users, whatsapp: MessageSquare, note: FileText, task: CheckCircle };
const TYPE_COLORS = { call: "bg-green-100 text-green-700", email: "bg-blue-100 text-blue-700", meeting: "bg-purple-100 text-purple-700", whatsapp: "bg-emerald-100 text-emerald-700", note: "bg-gray-100 text-gray-600", task: "bg-yellow-100 text-yellow-700" };
const STATUS_COLORS = { completed: "bg-green-100 text-green-700", planned: "bg-blue-100 text-blue-700", overdue: "bg-red-100 text-red-700", cancelled: "bg-gray-100 text-gray-600" };
const COMM_TYPES = ["email", "text", "whatsapp"];

function ActivityModal({ activity, onSave, onDelete, onClose }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => {
    const base = { type: "call", subject: "", description: "", status: "completed", due_date: "", contact_name: "", owner: "", duration_minutes: "", outcome: "", ...activity };
    if (base.due_date) {
      const d = new Date(base.due_date);
      base.due_date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }
    return base;
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="min-w-0">
            <h3 className="font-syne font-bold text-lg">{activity?.id ? "Edit Activity" : "Log Activity"}</h3>
            {activity?.contact_id && (
              <div className="flex items-center gap-2 mt-1">
                <button onClick={() => navigate(`/add-lead?id=${activity.contact_id}`)} className="text-xs text-primary hover:underline flex items-center gap-0.5">
                  <ExternalLink className="w-3 h-3" /> Main Contact Card
                </button>
                {activity.opportunity_id && (
                  <button onClick={() => navigate(`/add-lead?id=${activity.contact_id}&opp=${activity.opportunity_id}`)} className="text-xs text-indigo-600 hover:underline flex items-center gap-0.5">
                    <ExternalLink className="w-3 h-3" /> Opportunity Card
                  </button>
                )}
              </div>
            )}
          </div>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Type</label>
            <div className="flex flex-wrap gap-2">
              {Object.keys(TYPE_ICONS).map(t => {
                const Icon = TYPE_ICONS[t];
                return (
                  <button key={t} onClick={() => set("type", t)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border capitalize transition-all ${form.type === t ? "bg-primary text-white border-primary" : "border-border hover:bg-muted"}`}>
                    <Icon className="w-3 h-3" />{t}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Subject *</label>
            <input value={form.subject} onChange={e => set("subject", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Contact</label>
              <input value={form.contact_name || ""} onChange={e => set("contact_name", e.target.value)} placeholder="Name..." className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Owner</label>
              <input value={form.owner || ""} onChange={e => set("owner", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Status</label>
              <select value={form.status} onChange={e => set("status", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none">
                {["completed", "planned", "overdue", "cancelled"].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Duration (min)</label>
              <input type="number" value={form.duration_minutes || ""} onChange={e => set("duration_minutes", e.target.value ? +e.target.value : "")} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Due Date</label>
              <input type="datetime-local" value={form.due_date || ""} onChange={e => set("due_date", e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Notes / Outcome</label>
            <textarea value={form.description || ""} onChange={e => set("description", e.target.value)} rows={2} className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none resize-none" />
          </div>
        </div>
        <div className="flex items-center justify-between p-6 border-t border-border">
          {activity?.id ? <button onClick={() => onDelete(activity.id)} className="text-sm text-destructive hover:underline">Delete</button> : <div />}
          <div className="flex gap-3">
            <button onClick={onClose} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted">Cancel</button>
            <button onClick={() => onSave(form)} disabled={!form.subject.trim()} className="px-5 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {activity?.id ? "Save" : "Log"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Activities() {
  const ws = useWorkspaceEntities();
  const navigate = useNavigate();
  const [activities, setActivities] = useState([]);
  const [todos, setTodos] = useState([]);
  const [events, setEvents] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [activeTab, setActiveTab] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [view, setView] = useState("myday");
  const [selected, setSelected] = useState(new Set());
  const [cleanupLoading, setCleanupLoading] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [selectMode, setSelectMode] = useState(false);

  const load = async () => {
    const [acts, allTodos, allEvents, allContacts, allOpps] = await Promise.all([
      ws.list("Activity", "-created_date", 10000).catch(() => []),
      ws.list("TodoItem", "-created_date", 2000).catch(() => []),
      ws.list("CalendarEvent", "-created_date", 2000).catch(() => []),
      ws.list("Contact", "-updated_date", 10000).catch(() => []),
      ws.list("Opportunity", "-updated_date", 500).catch(() => []),
    ]);
    setActivities(acts || []);
    setTodos(allTodos || []);
    setEvents(allEvents || []);
    setContacts(allContacts || []);
    setOpportunities(allOpps || []);
    setLoading(false);
  };

  // Auto-run email cleanup on first load so replied/duplicate tasks are
  // pruned before the user sees a stale list.
  const autoCleanedRef = useRef(false);
  useEffect(() => {
    load();
    if (!autoCleanedRef.current) {
      autoCleanedRef.current = true;
      base44.functions.invoke("cleanupEmailActivities", {}).then(() => {
        // Re-load after cleanup so the list reflects the cleaned state
        load();
      }).catch(() => {});
    }
  }, [ws.isTeamMode]);

  // Use the shared counting utility so Activities, Calendar, Dashboard, and
  // Today all report identical numbers. This fixes the previous discrepancy
  // where each page used different data sources, different dedup, and a buggy
  // overdue filter (a._status === "planned" && a._status === "pending" is
  // always false).
  const today = fmtLocal(new Date());
  const { allItems: unifiedItems } = computeTaskStats({ events, activities, todos, contacts, opportunities });

  // Map unified items to the shape this page's UI expects
  const allItems = unifiedItems.map(item => {
    const status = getItemStatus(item, today, contacts);
    return {
      ...item._raw,
      _kind: item._entity === "CalendarEvent" ? "event" : item._entity === "Activity" ? "activity" : item._entity === "TodoItem" ? "todo" : "followup",
      _type: item.type,
      _title: item.title,
      _date: item._entity === "CalendarEvent"
        ? (item.date ? `${item.date}T${item.time || "09:00"}` : null)
        : (item._raw?.due_date || (item.date ? `${item.date}T${item.time || "00:00"}` : null)),
      _status: status === "completed" ? "completed" : status === "overdue" ? "overdue" : "planned",
      _contact: item.contact_name,
      _id: item._rawId,
      _entity: item._entity,
    };
  });

  const now = new Date();
  const formatLocalDate = fmtLocal;
  const overdue = allItems.filter(a => a._status === "overdue");
  const dueToday = allItems.filter(a => a._status === "planned" && a._date && formatLocalDate(a._date) === today);
  const upcoming = allItems.filter(a => a._status === "planned" && a._date && new Date(a._date) > now);
  const completed = allItems.filter(a => a._status === "completed");

  const TABS = [
    { key: "all", label: "All", count: allItems.length },
    { key: "overdue", label: "Overdue", count: overdue.length },
    { key: "today", label: "Due Today", count: dueToday.length },
    { key: "upcoming", label: "Upcoming", count: upcoming.length },
    { key: "completed", label: "Completed", count: completed.length },
  ];

  const tabData = { all: allItems, overdue, today: dueToday, upcoming, completed };
  const displayed = (filterType === "all" ? tabData[activeTab] : tabData[activeTab].filter(a => a._type === filterType));

  const todayCount = allItems.filter(a => a.created_date?.startsWith(today)).length;
  const calls = allItems.filter(a => a._type === "call").length;
  const emails = allItems.filter(a => a._type === "email").length;
  const meetings = allItems.filter(a => a._type === "meeting").length;
  const taskCount = allItems.filter(a => a._type === "task").length;
  const failedCount = activities.filter(a => a.delivery_status === "failed").length;

  const onSave = async (form) => {
    const data = { ...form };
    if (data.due_date) { data.due_date = new Date(data.due_date).toISOString(); }
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const isMeeting = data.type === "meeting" && data.due_date;
    let googleEventId = form.google_event_id || null;

    // Sync meeting activities to Google Calendar
    if (isMeeting) {
      const startISO = data.due_date;
      const endISO = new Date(new Date(startISO).getTime() + (Number(data.duration_minutes) || 30) * 60000).toISOString();
      try {
        if (googleEventId) {
          await base44.functions.invoke("googleCalendar", {
            action: "update", eventId: googleEventId,
            summary: data.subject, description: data.description || "",
            start: startISO, end: endISO, timeZone,
          });
        } else {
          const gcRes = await base44.functions.invoke("googleCalendar", {
            action: "create", summary: data.subject, description: data.description || "",
            start: startISO, end: endISO, timeZone,
          });
          if (gcRes.data?.event?.id) { googleEventId = gcRes.data.event.id; data.google_event_id = googleEventId; }
        }
      } catch (e) { console.error("Google Calendar sync failed:", e); }
    }

    if (form.id) {
      const u = await ws.update("Activity", form.id, data);
      setActivities(a => a.map(x => x.id === form.id ? u : x));
    } else {
      const c = await ws.create("Activity", data);
      setActivities(a => [c, ...a]);
    }
    setModal(null);
  };

  const onDelete = async (id) => {
    const activity = activities.find(a => a.id === id);
    if (activity?.google_event_id) {
      try { await base44.functions.invoke("googleCalendar", { action: "delete", eventId: activity.google_event_id }); }
      catch (e) { console.error("Google Calendar delete failed:", e); }
    }
    await ws.delete("Activity", id);
    setActivities(a => a.filter(x => x.id !== id));
    setModal(null);
  };

  const openComm = (a) => {
    if (a._type === "email") openHubTab("email", a.contact_id);
    else if (a._type === "text" || a._type === "whatsapp") openHubTab("text", a.contact_id);
  };
  const handleRowClick = (a) => {
    if (selectMode) { toggleSelect(a._kind + "-" + a._id); return; }
    if (COMM_TYPES.includes(a._type)) openComm(a);
    else if (a._kind === "followup" && a.contact_id) navigate(`/add-lead?id=${a.contact_id}`);
    else setModal(a._kind === "todo" ? { ...a, type: "task", subject: a._title } : a);
  };

  const toggleSelect = (key) => {
    setSelected(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  };
  const selectAll = () => {
    if (selected.size === displayed.length) setSelected(new Set());
    else setSelected(new Set(displayed.map(a => a._kind + "-" + a._id)));
  };
  const bulkDelete = async () => {
    if (!selected.size || !confirm(`Delete ${selected.size} selected item${selected.size === 1 ? "" : "s"}?`)) return;
    for (const key of selected) {
      const [kind, id] = key.split("-");
      if (kind === "followup") continue; // followups are Contact fields, not deletable records
      const entity = kind === "todo" ? "TodoItem" : kind === "event" ? "CalendarEvent" : "Activity";
      try { await ws.delete(entity, id); } catch (e) {}
    }
    setSelected(new Set());
    setSelectMode(false);
    load();
  };

  const runCleanup = async () => {
    setCleanupLoading(true);
    try {
      const res = await base44.functions.invoke("cleanupEmailActivities", {});
      const d = res?.data || res;
      if (d?.message) alert(d.message);
      load();
    } catch (e) { alert("Cleanup failed: " + (e?.message || "")); }
    finally { setCleanupLoading(false); }
  };

  const [resend, setResend] = useState(null);
  const handleResend = async (a) => {
    let contact = null;
    if (a.contact_id) { try { contact = await base44.entities.Contact.get(a.contact_id); } catch (e) {} }
    const pseudoEmail = (a.contact_name || "").includes("@") ? a.contact_name : "";
    setResend({ activity: a, contact: contact || (pseudoEmail ? { email: pseudoEmail, name: a.contact_name } : { name: a.contact_name || "" }) });
  };
  const onResendSent = async () => {
    if (resend?.activity) {
      try { await ws.delete("Activity", resend.activity._id); } catch (e) {}
      setResend(null);
      load();
    } else { setResend(null); }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-3xl font-syne font-bold">My Daily Tasks</h1>
        <div className="sticky top-0 z-20 -mx-6 px-6 py-2 bg-background/90 backdrop-blur">
          <div className="flex gap-1 p-1 bg-muted rounded-xl w-fit ml-auto">
            <button onClick={() => setView("myday")} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${view === "myday" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>My Day</button>
            <button onClick={() => setView("today")} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${view === "today" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Today</button>
            <button onClick={() => setView("activities")} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${view === "activities" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Activities</button>
            <button onClick={() => setView("todos")} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${view === "todos" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>To-Do List</button>
            <button onClick={() => setView("calendar")} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${view === "calendar" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Calendar</button>
          </div>
        </div>
      </div>

      {view === "myday" ? (
        <MyDayView />
      ) : view === "today" ? (
        <Today />
      ) : view === "todos" ? (
        <TodoPanel />
      ) : view === "calendar" ? (
        <CalendarPage />
      ) : (
        <>
          {failedCount > 0 && (
            <div className="flex items-center gap-3 p-4 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded-2xl">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-red-700 dark:text-red-400">{failedCount} failed communication{failedCount === 1 ? "" : "s"}</p>
                <p className="text-xs text-red-600/70 dark:text-red-400/70">Click Resend on any failed email/text below to edit & retry.</p>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[["Activities Today", todayCount], ["Calls Logged", calls], ["Emails Sent", emails], ["Meetings Scheduled", meetings], ["Tasks", taskCount]].map(([label, val]) => (
              <div key={label} className="bg-card rounded-2xl p-5 border border-border shadow-sm">
                <p className="text-2xl font-syne font-bold">{loading ? "—" : val}</p>
                <p className="text-sm text-muted-foreground mt-1">{label}</p>
              </div>
            ))}
          </div>

          <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-border flex-wrap gap-3">
              <div className="flex gap-1">
                {TABS.map(t => (
                  <button key={t.key} onClick={() => setActiveTab(t.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${activeTab === t.key ? "bg-primary text-white" : "hover:bg-muted text-muted-foreground"}`}>
                    {t.label}
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${activeTab === t.key ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"}`}>{t.count}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2 items-center flex-wrap">
                <select value={filterType} onChange={e => setFilterType(e.target.value)} className="px-3 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none">
                  <option value="all">All Types</option>
                  {Object.keys(TYPE_ICONS).map(t => <option key={t} value={t} className="capitalize">{t}</option>)}
                </select>
                <button onClick={() => setSelectMode(!selectMode)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${selectMode ? "bg-primary text-white border-primary" : "border-border hover:bg-muted"}`}>
                  <CheckSquare className="w-3 h-3" /> {selectMode ? "Done" : "Select"}
                </button>
                <button onClick={runCleanup} disabled={cleanupLoading} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border hover:bg-muted disabled:opacity-50">
                  {cleanupLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} Cleanup Email Tasks
                </button>
                <button onClick={() => setShowRules(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border hover:bg-muted">
                  <Shield className="w-3 h-3" /> Email Rules
                </button>
                <button onClick={() => setModal({})} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">
                  <Plus className="w-3 h-3" /> Log Activity
                </button>
              </div>
            </div>

            {loading ? (
              <div className="p-6 space-y-3">{[1,2,3,4].map(i => <div key={i} className="h-16 bg-muted rounded-xl animate-pulse" />)}</div>
            ) : displayed.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">No activities found</div>
            ) : (
              <div className="divide-y divide-border">
                {selectMode && (
                  <div className="flex items-center gap-3 p-3 bg-primary/5 border-b border-border">
                    <button onClick={selectAll} className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                      {selected.size === displayed.length ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                      {selected.size === displayed.length ? "Deselect All" : "Select All"}
                    </button>
                    <span className="text-xs text-muted-foreground">{selected.size} selected</span>
                    {selected.size > 0 && (
                      <button onClick={bulkDelete} className="flex items-center gap-1.5 px-3 py-1 bg-destructive text-white rounded-lg text-xs font-medium hover:bg-destructive/90 ml-auto">
                        <Trash2 className="w-3 h-3" /> Delete Selected ({selected.size})
                      </button>
                    )}
                  </div>
                )}
                {displayed.map(a => {
                   const Icon = TYPE_ICONS[a._type] || FileText;
                   const isOverdue = (a._status === "planned" || a._status === "pending") && a._date && new Date(a._date) < now;
                   const isFailed = a._kind === "activity" && a.delivery_status === "failed";
                   const itemKey = a._kind + "-" + a._id;
                   const isSelected = selected.has(itemKey);
                   return (
                      <div key={itemKey} onClick={() => handleRowClick(a)} className={`flex items-start gap-4 p-4 hover:bg-muted/30 ${selectMode ? "cursor-pointer" : "cursor-pointer"} transition-colors ${isFailed ? "bg-red-50/60 dark:bg-red-950/20 border-l-4 border-red-500" : ""} ${isSelected ? "bg-primary/5" : ""}`}>
                        {selectMode && (
                          <button onClick={(e) => { e.stopPropagation(); toggleSelect(itemKey); }} className="mt-1 flex-shrink-0">
                            {isSelected ? <CheckSquare className="w-5 h-5 text-primary" /> : <Square className="w-5 h-5 text-muted-foreground" />}
                          </button>
                        )}
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${TYPE_COLORS[a._type] || "bg-gray-100"}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] text-muted-foreground/70 leading-none mb-1">{new Date(a.created_date).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-medium">{a._title}</p>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${STATUS_COLORS[isOverdue ? "overdue" : a._status] || ""}`}>{isOverdue ? "overdue" : a._status}</span>
                            {a._kind === "todo" && <span className="text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">Task</span>}
                            {COMM_TYPES.includes(a._type) && <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary flex items-center gap-1"><ExternalLink className="w-3 h-3" /> Open in Hub</span>}
                            {isFailed && <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Failed</span>}
                            </div>
                          <div className="flex items-center gap-3 mt-1 flex-wrap">
                            {a._contact && <button onClick={(e) => { e.stopPropagation(); navigate(a.opportunity_id ? `/add-lead?id=${a.contact_id}&opp=${a.opportunity_id}` : `/add-lead?id=${a.contact_id}`); }} className="text-xs text-primary hover:underline">{a._contact}</button>}
                            {a._date && <span className={`text-xs flex items-center gap-1 ${isOverdue ? "text-red-500" : "text-muted-foreground"}`}><Clock className="w-3 h-3" />{new Date(a._date).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
                            {a.duration_minutes && <span className="text-xs text-muted-foreground">{a.duration_minutes}min</span>}
                          </div>
                          {(a.description || a.description === "") && a._kind === "activity" && <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{a.description}</p>}
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {isFailed && COMM_TYPES.includes(a._type) && (
                            <button onClick={(e) => { e.stopPropagation(); handleResend(a); }} className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-red-600 text-white hover:bg-red-700" title="Edit & resend"><RotateCcw className="w-3 h-3" /> Resend</button>
                          )}
                          {(a._status === "planned" || a._status === "pending" || a._status === "overdue") && (
                            <button onClick={async (e) => {
                              e.stopPropagation();
                              if (a._kind === "followup") {
                                // Followups are Contact/Opportunity fields — clear the date, don't delete
                                try {
                                  if (a._entity === "Contact") await ws.update("Contact", a._id, { followup_date: null, last_activity: new Date().toISOString() });
                                  else if (a._entity === "Opportunity") await ws.update("Opportunity", a._id, { followup_date: null });
                                } catch (err) { console.error("Followup complete error:", err); }
                              } else {
                                const entity = a._kind === "todo" ? "TodoItem" : a._kind === "event" ? "CalendarEvent" : "Activity";
                                try {
                                  await ws.update(entity, a._id, { status: "completed" });
                                  if (a._kind === "todo") setTodos(prev => prev.map(t => t.id === a._id ? { ...t, status: "completed" } : t));
                                  else setActivities(prev => prev.map(act => act.id === a._id ? { ...act, status: "completed" } : act));
                                } catch (err) { console.error("Quick complete error:", err); }
                              }
                              load();
                            }} className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-green-600 text-white hover:bg-green-700" title="Mark complete">
                              <CircleCheck className="w-3 h-3" /> Done
                            </button>
                          )}
                          <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(a.created_date).toLocaleDateString()}</span>
                        </div>
                        </div>
                        );
                        })}
              </div>
            )}
          </div>
        </>
      )}

      {modal !== null && <ActivityModal activity={modal?.id ? modal : (modal?.type ? modal : null)} onSave={onSave} onDelete={onDelete} onClose={() => setModal(null)} />}
      {showRules && <EmailRulesModal onClose={() => setShowRules(false)} />}
      {resend && (
        <SendMessageModal
          contact={resend.contact}
          initialSubject={resend.activity.subject || resend.activity._title}
          initialBody={resend.activity.description || ""}
          onClose={() => setResend(null)}
          onSent={onResendSent}
        />
      )}
    </div>
  );
}