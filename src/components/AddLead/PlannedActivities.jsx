import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { CheckCircle2, X, Calendar, Phone, PhoneOff, Mail, ListTodo, Clock, Users, Loader2, Pencil } from "lucide-react";
import ActivityDetailModal from "../ActivityDetailModal";

const TYPE_META = {
  meeting: { label: "Meeting", icon: Users, color: "text-green-600" },
  call: { label: "Call", icon: Phone, color: "text-blue-600" },
  email: { label: "Email", icon: Mail, color: "text-cyan-600" },
  task: { label: "To-Do", icon: ListTodo, color: "text-purple-600" },
  followup: { label: "Follow-Up", icon: Clock, color: "text-amber-600" },
};

function getActivityDate(activity) {
  if (activity._type === "meeting") return activity.time ? `${activity.date}T${activity.time}` : activity.date;
  if (activity._type === "followup") return activity.followup_date;
  return activity.due_date;
}

export default function PlannedActivities({ contactId, contactName, opportunityId, refreshKey, onActivityStatusChange, onFeedRefresh, onNoAnswer }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [editActivity, setEditActivity] = useState(null);
  const [autoComplete, setAutoComplete] = useState(false);

  const load = async () => {
    if (!contactId) { setItems([]); setLoading(false); return; }
    setLoading(true);
    try {
      const [events, activities, todos] = await Promise.all([
        base44.entities.CalendarEvent.filter({ contact_id: contactId }).catch(() => []),
        base44.entities.Activity.filter({ contact_id: contactId }).catch(() => []),
        base44.entities.TodoItem.filter({ contact_id: contactId }).catch(() => []),
      ]);
      // Filter by opportunity if scoped to one
      const filterByOpp = (list) => opportunityId ? (list || []).filter(r => r.opportunity_id === opportunityId) : (list || []);
      const planned = [
        ...filterByOpp(events).filter(e => e.status === "scheduled").map(e => ({ ...e, _type: "meeting", _entity: "CalendarEvent" })),
        ...filterByOpp(activities).filter(a => a.status === "planned").map(a => ({ ...a, _type: a.type === "email" ? "email" : a.type === "call" ? "call" : "task", _entity: "Activity" })),
        ...filterByOpp(todos).filter(t => t.status === "pending" || t.status === "in_progress").map(t => ({ ...t, _type: "task", _entity: "TodoItem" })),
      ];
      planned.sort((a, b) => {
        const aDate = getActivityDate(a);
        const bDate = getActivityDate(b);
        if (!aDate && !bDate) return 0;
        if (!aDate) return 1;
        if (!bDate) return -1;
        return new Date(aDate) - new Date(bDate);
      });
      setItems(planned);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [contactId, opportunityId, refreshKey]);

  const handleAction = async (item, action) => {
    if (action === "edit") {
      setAutoComplete(false);
      setEditActivity(item);
      return;
    }
    if (action === "done") {
      // Open the completion notes popup directly (notes + objection tracking)
      setAutoComplete(true);
      setEditActivity(item);
      return;
    }
    if (action === "no_answer") {
      // "Called, no answer" — keep this same task and push it to the next
      // business day at 9 AM. Every press also records a missed-call entry
      // (via onNoAnswer) so the history shows every attempt with its date.
      setActionLoading(item.id + "no_answer");
      try {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
        d.setHours(9, 0, 0, 0);
        const iso = d.toISOString();
        if (item._entity === "CalendarEvent") await base44.entities.CalendarEvent.update(item.id, { date: iso.slice(0, 10), time: "09:00" });
        else if (item._entity === "TodoItem") await base44.entities.TodoItem.update(item.id, { due_date: iso });
        else await base44.entities.Activity.update(item.id, { due_date: iso });
        if (item.google_event_id) {
          base44.functions.invoke("googleCalendar", {
            action: "update", eventId: item.google_event_id,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
            summary: item.title || item.subject,
            start: iso, end: new Date(new Date(iso).getTime() + (item.duration_minutes || 30) * 60000).toISOString(),
          }).catch(() => {});
        }
        onNoAnswer?.(item, iso);
        load();
      } finally { setActionLoading(null); }
      return;
    }
    setActionLoading(item.id + action);
    try {
      if (action === "cancel") {
        if (item._entity === "CalendarEvent") await base44.entities.CalendarEvent.update(item.id, { status: "cancelled" });
        else if (item._entity === "TodoItem") await base44.entities.TodoItem.update(item.id, { status: "cancelled" });
        else await base44.entities.Activity.update(item.id, { status: "cancelled" });
        // Sync to Google
        if (item.google_event_id) {
          if (item.type === "Task" || item._type === "task") base44.functions.invoke("googleCalendar", { action: "delete_task", eventId: item.google_event_id }).catch(() => {});
          else base44.functions.invoke("googleCalendar", { action: "delete", eventId: item.google_event_id }).catch(() => {});
        }
        // Update activity feed entries
        if (onActivityStatusChange) onActivityStatusChange(item.id, "cancelled");
      }
      load();
    } finally { setActionLoading(null); }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-xs text-muted-foreground p-2"><Loader2 className="w-3 h-3 animate-spin" /> Loading activities...</div>;
  }

  if (items.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1"><Calendar className="w-3 h-3" /> In Progress</p>
      {items.map(item => {
        const meta = TYPE_META[item._type] || TYPE_META.task;
        const Icon = meta.icon;
        const date = getActivityDate(item);
        const isOverdue = date && new Date(date) < new Date();
        const dateLabel = date ? `${new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${new Date(date).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}` : "";
        const isDone = actionLoading === item.id + "done";
        const isCancel = actionLoading === item.id + "cancel";
        const isNoAns = actionLoading === item.id + "no_answer";
        const title = item.title || item.subject || meta.label;

        return (
          <div key={item.id} className="border border-border rounded-lg p-2 bg-muted/30 hover:border-primary/30 transition-colors">
            <div className="flex items-start gap-1.5">
              <Icon className={`w-3.5 h-3.5 ${meta.color} flex-shrink-0 mt-0.5`} />
              <button onClick={() => handleAction(item, "edit")} className="flex-1 min-w-0 text-left group">
                <p className="text-xs font-medium truncate group-hover:text-primary flex items-center gap-1">
                  {title}
                  <Pencil className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground" />
                </p>
                {dateLabel && <p className={`text-[10px] ${isOverdue ? "text-red-500 font-medium" : "text-muted-foreground"}`}>{isOverdue ? "Overdue · " : ""}{dateLabel}</p>}
                {(item.description || item.notes) && (
                  <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5 whitespace-pre-wrap">{String(item.description || item.notes).replace(/\s+/g, " ").slice(0, 140)}</p>
                )}
              </button>
            </div>
            <div className="flex gap-1 mt-1.5">
              <button onClick={() => handleAction(item, "done")} disabled={isDone || isCancel} className="flex-1 flex items-center justify-center gap-1 px-1.5 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded text-[10px] font-medium hover:bg-green-200 dark:hover:bg-green-900/50 disabled:opacity-50">
                {isDone ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <CheckCircle2 className="w-2.5 h-2.5" />} Done
              </button>
              <button onClick={() => handleAction(item, "no_answer")} disabled={isDone || isCancel || isNoAns} title="Called, no answer — logs a missed call and moves this to the next business day at 9 AM" className="flex-1 flex items-center justify-center gap-1 px-1.5 py-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 rounded text-[10px] font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 disabled:opacity-50">
                {isNoAns ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <PhoneOff className="w-2.5 h-2.5" />} No Answer
              </button>
              <button onClick={() => handleAction(item, "edit")} disabled={isDone || isCancel} className="flex-1 flex items-center justify-center gap-1 px-1.5 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 rounded text-[10px] font-medium hover:bg-blue-200 dark:hover:bg-blue-900/50 disabled:opacity-50">
                <Pencil className="w-2.5 h-2.5" /> Edit
              </button>
              <button onClick={() => handleAction(item, "cancel")} disabled={isDone || isCancel} className="flex-1 flex items-center justify-center gap-1 px-1.5 py-1 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded text-[10px] font-medium hover:bg-red-200 dark:hover:bg-red-900/50 disabled:opacity-50">
                {isCancel ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <X className="w-2.5 h-2.5" />} Cancel
              </button>
            </div>
          </div>
        );
      })}

      {editActivity && (
        <ActivityDetailModal
          activity={editActivity}
          contactId={contactId}
          contactName={contactName}
          autoComplete={autoComplete}
          onClose={() => { setEditActivity(null); setAutoComplete(false); }}
          onUpdated={() => { setEditActivity(null); setAutoComplete(false); load(); onFeedRefresh?.(); }}
        />
      )}
    </div>
  );
}