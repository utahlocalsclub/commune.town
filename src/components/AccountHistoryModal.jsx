import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
  X, Phone, Mail, Calendar, Clock, ListTodo, MessageSquare, Voicemail,
  Zap, Tag, FileText, CheckCircle2, ExternalLink, Search, Building2, User,
  Phone as PhoneIcon, Globe, MapPin, Loader2, Check, Ban, Trash2
} from "lucide-react";
import { getGoogleSearchUrl } from "@/lib/businessSettings";

const ICON_MAP = {
  meeting: { icon: Calendar, color: "text-green-600", label: "Meetings" },
  email: { icon: Mail, color: "text-blue-600", label: "Emails" },
  todo: { icon: ListTodo, color: "text-purple-600", label: "To-Dos" },
  call_back: { icon: Clock, color: "text-amber-600", label: "Follow-Ups" },
  sequence: { icon: Zap, color: "text-pink-600", label: "Sequences" },
  left_vm: { icon: Voicemail, color: "text-slate-600", label: "Voicemails" },
  left_message: { icon: MessageSquare, color: "text-teal-600", label: "Messages" },
  call: { icon: Phone, color: "text-primary", label: "Calls" },
  phase: { icon: Tag, color: "text-indigo-600", label: "Phase Changes" },
  priority: { icon: Tag, color: "text-orange-600", label: "Priority Changes" },
  tag: { icon: Tag, color: "text-muted-foreground", label: "Tags" },
  note: { icon: FileText, color: "text-muted-foreground", label: "Notes" },
  won: { icon: CheckCircle2, color: "text-yellow-600", label: "Won" },
  lost: { icon: FileText, color: "text-red-600", label: "Lost" },
};

const TABS = ["all", "call", "meeting", "email", "todo", "call_back", "note", "tag", "sequence"];

export default function AccountHistoryModal({ contact, onClose }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState("all");
  const [activities, setActivities] = useState([]);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [todoItems, setTodoItems] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!contact?.id) { setLoading(false); return; }
    Promise.all([
      base44.entities.Activity.filter({ contact_id: contact.id }).catch(() => []),
      base44.entities.CalendarEvent.filter({ contact_id: contact.id }).catch(() => []),
      base44.entities.TodoItem.filter({ contact_id: contact.id }).catch(() => []),
      base44.entities.Opportunity.list("-updated_date", 500).then(opps => (opps || []).filter(o => o.contact_id === contact.id || o.lead_id === contact.id)).catch(() => []),
    ]).then(([acts, events, todos, opps]) => {
      setActivities(acts || []);
      setCalendarEvents(events || []);
      setTodoItems(todos || []);
      setOpportunities(opps || []);
      setLoading(false);
    });
  }, [contact?.id]);

  // Build unified feed from contact.activity_log + contact.call_history + activities + calendar events + todos
  const feed = (() => {
    const items = [];
    const seen = new Set();

    // Activity log entries
    (contact.activity_log || []).forEach((e, i) => {
      const key = `log-${i}-${e.timestamp}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ ...e, _key: key, _source: "activity_log", _idx: i });
      }
    });

    // Call history entries
    (contact.call_history || []).forEach((e, i) => {
      const key = `ch-${i}-${e.timestamp}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ ...e, type: e.type || "call", note: e.note || "Call logged", _key: key, _source: "call_history", _idx: i });
      }
    });

    // Activity records
    activities.forEach(a => {
      const key = `act-${a.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({
          type: a.type,
          timestamp: a.due_date || a.created_date,
          note: a.subject || a.description || "Activity",
          _key: key,
          _source: "activity",
          _activity: a,
          _status: a.status,
        });
      }
    });

    // Calendar events
    calendarEvents.forEach(e => {
      const key = `ce-${e.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({
          type: e.type === "Meeting" ? "meeting" : e.type === "Call" ? "call" : "note",
          timestamp: new Date(e.date + (e.time ? `T${e.time}` : "")).toISOString(),
          note: `${e.title}${e.status === "completed" ? " (completed)" : e.status === "cancelled" ? " (cancelled)" : ""}`,
          _key: key,
          _source: "calendar",
          _status: e.status,
          _gEventId: e.google_event_id,
          _ceId: e.id,
        });
      }
    });

    // Todo items
    todoItems.forEach(t => {
      const key = `todo-${t.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({
          type: "todo",
          timestamp: t.due_date || t.created_date,
          note: `${t.title}${t.status === "completed" ? " ✓" : ""}`,
          _key: key,
          _source: "todo",
          _status: t.status,
          _todo: t,
        });
      }
    });

    return items.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
  })();

  const filteredFeed = tab === "all" ? feed : feed.filter(e => e.type === tab);

  const fmtTs = (ts) => {
    if (!ts) return "—";
    return new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const upcomingCount = feed.filter(e => {
    if (e._status === "completed") return false;
    if (e._source === "todo" && e._todo?.status === "completed") return false;
    return e.type === "call_back" || e.type === "meeting" || e.type === "todo";
  }).length;

  const handleComplete = async (entry) => {
    try {
      if (entry._source === "activity" && entry._activity?.id) {
        await base44.entities.Activity.update(entry._activity.id, { status: "completed" });
        setActivities(prev => prev.map(a => a.id === entry._activity.id ? { ...a, status: "completed" } : a));
      } else if (entry._source === "calendar") {
        const evId = entry._key.replace("ce-", "");
        await base44.entities.CalendarEvent.update(evId, { status: "completed" });
        setCalendarEvents(prev => prev.map(e => e.id === evId ? { ...e, status: "completed" } : e));
        if (entry._gEventId) base44.functions.invoke("googleCalendar", { action: "update", eventId: entry._gEventId, description: `✅ Completed ${new Date().toLocaleString()}` }).catch(() => {});
      } else if (entry._source === "todo" && entry._todo?.id) {
        await base44.entities.TodoItem.update(entry._todo.id, { status: "completed" });
        setTodoItems(prev => prev.map(t => t.id === entry._todo.id ? { ...t, status: "completed" } : t));
      }
    } catch (err) { console.error("Error completing:", err); }
  };

  const handleCancel = async (entry) => {
    try {
      if (entry._source === "activity" && entry._activity?.id) {
        await base44.entities.Activity.update(entry._activity.id, { status: "cancelled" });
        setActivities(prev => prev.map(a => a.id === entry._activity.id ? { ...a, status: "cancelled" } : a));
      } else if (entry._source === "calendar") {
        const evId = entry._key.replace("ce-", "");
        await base44.entities.CalendarEvent.update(evId, { status: "cancelled" });
        setCalendarEvents(prev => prev.map(e => e.id === evId ? { ...e, status: "cancelled" } : e));
        // Preserve Google notes — append a "Cancelled" note instead of deleting the event
        if (entry._gEventId) base44.functions.invoke("googleCalendar", { action: "update", eventId: entry._gEventId, description: `❌ Cancelled ${new Date().toLocaleString()}` }).catch(() => {});
      }
    } catch (err) { console.error("Error cancelling:", err); }
  };

  const handleRemove = async (entry) => {
    try {
      if (entry._source === "activity_log" || entry._source === "call_history") {
        // Soft-remove a note/log entry (hides it from active feeds but keeps the record)
        const fresh = await base44.entities.Contact.get(contact.id).catch(() => null);
        if (!fresh) return;
        const field = entry._source;
        const list = [...(fresh[field] || [])];
        if (typeof entry._idx === "number" && list[entry._idx]) {
          list[entry._idx] = { ...list[entry._idx], removed: true };
          await base44.entities.Contact.update(contact.id, { [field]: list, last_activity: new Date().toISOString() });
        }
      } else if (entry._source === "activity" && entry._activity?.id) {
        await base44.entities.Activity.delete(entry._activity.id);
        setActivities(prev => prev.filter(a => a.id !== entry._activity.id));
      } else if (entry._source === "todo" && entry._todo?.id) {
        await base44.entities.TodoItem.delete(entry._todo.id);
        setTodoItems(prev => prev.filter(t => t.id !== entry._todo.id));
      } else if (entry._source === "calendar") {
        const evId = entry._key.replace("ce-", "");
        await base44.entities.CalendarEvent.delete(evId);
        setCalendarEvents(prev => prev.filter(e => e.id !== evId));
      }
    } catch (err) { console.error("Error removing:", err); }
  };

  const googleSearchUrl = getGoogleSearchUrl(contact || {});

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-4xl border border-border max-h-[92vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-muted border border-border flex items-center justify-center flex-shrink-0 overflow-hidden">
              {contact?.photo_url ? <img src={contact.photo_url} alt={contact.name} className="w-full h-full object-cover" /> : contact?.is_company ? <Building2 className="w-6 h-6 text-muted-foreground" /> : <User className="w-6 h-6 text-muted-foreground" />}
            </div>
            <div>
              <h3 className="font-syne font-bold text-lg">{contact?.name || "Account History"}</h3>
              {contact?.company && <p className="text-xs text-muted-foreground">{contact.company}</p>}
              <div className="flex flex-wrap gap-2 mt-0.5 text-xs">
                {contact?.phone && <span className="flex items-center gap-1 text-muted-foreground"><PhoneIcon className="w-3 h-3" /> {contact.phone}</span>}
                {contact?.email && <span className="flex items-center gap-1 text-muted-foreground"><Mail className="w-3 h-3" /> {contact.email}</span>}
                {upcomingCount > 0 && <span className="flex items-center gap-1 text-amber-600 font-medium"><Calendar className="w-3 h-3" /> {upcomingCount} scheduled</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a href={googleSearchUrl} target="_blank" rel="noreferrer" className="p-2 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/20 rounded-lg" title="Google Search">
              <Search className="w-4 h-4" />
            </a>
            <button onClick={() => navigate(`/add-lead?id=${contact.id}`)} className="p-2 text-primary hover:bg-primary/10 rounded-lg" title="Open Contact Card">
              <ExternalLink className="w-4 h-4" />
            </button>
            <button onClick={onClose} className="p-2 text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
          </div>
        </div>

        {/* Quick info grid */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 p-4 border-b border-border bg-muted/20">
          {[
            { label: "Meetings", val: contact?.meetings_count || 0, icon: Calendar, color: "text-green-600" },
            { label: "Emails", val: contact?.emails_count || 0, icon: Mail, color: "text-blue-600" },
            { label: "Calls", val: contact?.call_count || 0, icon: Phone, color: "text-primary" },
            { label: "VMs", val: contact?.left_vm_count || 0, icon: Voicemail, color: "text-slate-600" },
            { label: "Msgs", val: contact?.left_message_count || 0, icon: MessageSquare, color: "text-teal-600" },
            { label: "Todos", val: todoItems.filter(t => t.status !== "completed").length, icon: ListTodo, color: "text-purple-600" },
          ].map(s => (
            <div key={s.label} className="bg-card rounded-lg p-2 border border-border text-center">
              <s.icon className={`w-4 h-4 mx-auto ${s.color}`} />
              <p className="text-lg font-bold mt-0.5">{s.val}</p>
              <p className="text-[10px] text-muted-foreground uppercase">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Opportunities */}
        {opportunities.length > 0 && (
          <div className="px-4 py-2 border-b border-border bg-muted/10">
            <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Pipeline</p>
            <div className="flex flex-wrap gap-1.5">
              {opportunities.map(o => (
                <button key={o.id} onClick={() => navigate(`/opportunity?id=${o.id}`)} className="text-xs px-2 py-1 bg-primary/10 text-primary rounded-lg flex items-center gap-1 hover:bg-primary/20">
                  {o.name} <span className="text-muted-foreground">· {o.pipeline_stage || o.status}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 p-3 border-b border-border overflow-x-auto">
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${tab === t ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
              {t === "all" ? "All" : ICON_MAP[t]?.label || t}
              {t !== "all" && <span className="ml-1 opacity-60">({feed.filter(e => e.type === t).length})</span>}
            </button>
          ))}
        </div>

        {/* Feed */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : filteredFeed.length === 0 ? (
            <p className="text-sm text-muted-foreground italic text-center py-8">No activity recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {filteredFeed.map(entry => {
                const cfg = ICON_MAP[entry.type] || { icon: FileText, color: "text-muted-foreground", label: entry.type };
                const Ic = cfg.icon;
                const isCompleted = entry._status === "completed" || (entry._source === "todo" && entry._todo?.status === "completed");
                const isCancelled = entry._status === "cancelled";
                const canComplete = ["activity", "calendar", "todo"].includes(entry._source) && !isCompleted && !isCancelled && (entry.type === "meeting" || entry.type === "todo" || entry.type === "call_back" || entry.type === "call");
                const canCancel = ["activity", "calendar"].includes(entry._source) && !isCompleted && !isCancelled && (entry.type === "meeting" || entry.type === "call" || entry.type === "call_back");
                const canRemove = true;
                return (
                  <div key={entry._key} className={`flex items-start gap-2.5 p-2.5 rounded-lg border ${isCompleted ? "bg-green-50/50 dark:bg-green-950/10 border-green-200/50" : isCancelled ? "bg-red-50/50 dark:bg-red-950/10 border-red-200/50" : "bg-muted/20 border-border/50"}`}>
                    <Ic className={`w-4 h-4 ${cfg.color} flex-shrink-0 mt-0.5`} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm break-words whitespace-pre-wrap ${isCompleted ? "line-through opacity-70" : ""} ${isCancelled ? "line-through opacity-60 text-red-600" : ""}`}>{entry.note}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-muted-foreground">{cfg.label}</span>
                        <span className="text-xs text-muted-foreground">·</span>
                        <span className="text-xs text-muted-foreground">{fmtTs(entry.timestamp)}</span>
                        {isCancelled && <span className="text-xs text-red-600 font-medium">· Cancelled</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {canComplete && (
                        <button onClick={() => handleComplete(entry)} className="p-1 text-green-600 hover:bg-green-100 dark:hover:bg-green-950/30 rounded" title="Mark complete">
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                      {canCancel && (
                        <button onClick={() => handleCancel(entry)} className="p-1 text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-950/30 rounded" title="Cancel">
                          <Ban className="w-4 h-4" />
                        </button>
                      )}
                      {canRemove && (
                        <button onClick={() => handleRemove(entry)} className="p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded" title="Remove">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      {isCompleted && <CheckCircle2 className="w-4 h-4 text-green-600" />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer with follow-up info */}
        {contact?.followup_date && (
          <div className="p-3 border-t border-border bg-amber-50 dark:bg-amber-950/20">
            <p className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Follow-up scheduled: {new Date(contact.followup_date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              {contact.followup_notes && <span className="ml-1">— {contact.followup_notes}</span>}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}